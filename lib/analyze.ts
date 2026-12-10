/**
 * Analysis pipeline (M1): validate → [PSI ‖ safe HTML fetch → checks] → score.
 * The SSE route (M3) and the Claude step (M2) build on this.
 */
import type { Finding } from "./findings";
import { analyzeHtml, type PageFacts } from "./html-checks";
import { PsiError, psiFindings, runPsi, type PsiResult } from "./psi";
import { computeScore, type ScoreResult } from "./scoring";
import { UrlSafetyError, normalizeUrl, resolvePublic, safeFetchHtml, type SafeFetchOptions } from "./url-safety";

export type StepId = "validate" | "fetch" | "psi" | "checks" | "score";
export type StepStatus = "start" | "done" | "failed" | "skipped";
export type ProgressFn = (step: StepId, status: StepStatus, info?: Record<string, unknown>) => void;

export interface AnalysisResult {
  inputUrl: string;
  domain: string;
  finalUrl: string;
  findings: Finding[];
  facts: PageFacts | null;
  psi: PsiResult | null;
  psiError: string | null;
  htmlError: string | null;
  score: ScoreResult;
  timings: Partial<Record<StepId, number>>;
}

export interface AnalyzeOptions {
  onProgress?: ProgressFn;
  psiApiKey?: string;
  psiTimeoutMs?: number;
  fetchOptions?: SafeFetchOptions;
  /** Injectable for tests. */
  runPsiImpl?: typeof runPsi;
  now?: Date;
}

/** Thrown when the site can't be roasted at all (unsafe, unreachable, no data). */
export class AnalysisError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AnalysisError";
  }
}

/** Fetch errors that mean "don't touch this site", not "site is flaky". */
const HARD_STOP = new Set(["invalid_url", "unsupported_protocol", "credentials_in_url", "blocked_port", "blocked_host", "blocked_ip", "social_profile", "dns_failed"]);

export async function analyzeSite(input: string, opts: AnalyzeOptions = {}): Promise<AnalysisResult> {
  const progress: ProgressFn = opts.onProgress ?? (() => undefined);
  const timings: AnalysisResult["timings"] = {};
  const t0 = Date.now();
  const lap = (s: StepId, from: number) => (timings[s] = Date.now() - from);

  // 1. Validate (static rules + DNS) before spending any PSI quota.
  progress("validate", "start");
  let normalized;
  try {
    normalized = normalizeUrl(input, { allowAnyPort: opts.fetchOptions?.allowAnyPort });
    await resolvePublic(normalized.url.hostname, opts.fetchOptions?.resolve, opts.fetchOptions?.isAllowedAddress);
  } catch (e) {
    progress("validate", "failed");
    if (e instanceof UrlSafetyError) throw new AnalysisError(e.code, e.message);
    throw e;
  }
  lap("validate", t0);
  progress("validate", "done", { domain: normalized.domain });

  // 2. PSI and HTML in parallel.
  const tPsi = Date.now();
  progress("psi", "start");
  const psiPromise = (opts.runPsiImpl ?? runPsi)(normalized.url.href, {
    apiKey: opts.psiApiKey,
    timeoutMs: opts.psiTimeoutMs,
  }).then(
    (r) => {
      lap("psi", tPsi);
      progress("psi", "done", { performance: r.scores.performance });
      return { psi: r, error: null as string | null };
    },
    (e: unknown) => {
      lap("psi", tPsi);
      const code = e instanceof PsiError ? e.code : "unknown";
      progress("psi", "failed", { code });
      return { psi: null, error: code };
    },
  );

  const tFetch = Date.now();
  progress("fetch", "start");
  let htmlError: string | null = null;
  let page: Awaited<ReturnType<typeof safeFetchHtml>> | null = null;
  try {
    page = await safeFetchHtml(normalized.url, opts.fetchOptions);
    lap("fetch", tFetch);
    progress("fetch", "done", { kb: Math.round(page.bytes / 1024), redirects: page.redirects });
  } catch (e) {
    lap("fetch", tFetch);
    const code = e instanceof UrlSafetyError ? e.code : "fetch_failed";
    progress("fetch", "failed", { code });
    if (HARD_STOP.has(code)) {
      // A redirect led somewhere unsafe: stop, don't wait for PSI.
      throw new AnalysisError(code, e instanceof Error ? e.message : "Blocked");
    }
    htmlError = code;
  }

  let findings: Finding[] = [];
  let facts: PageFacts | null = null;
  if (page) {
    const tChecks = Date.now();
    progress("checks", "start");
    const html = analyzeHtml(page, opts.now);
    findings = html.findings;
    facts = html.facts;
    lap("checks", tChecks);
    progress("checks", "done", { count: findings.length });
  } else {
    progress("checks", "skipped");
  }

  const { psi, error: psiError } = await psiPromise;
  if (psi) findings = [...findings, ...psiFindings(psi)];
  if (!page && !psi) {
    throw new AnalysisError(htmlError ?? "fetch_failed", "We couldn't load that website, so there's nothing to roast.");
  }

  progress("score", "start");
  const score = computeScore({ psi, findings });
  progress("score", "done", { score: score.score });

  return {
    inputUrl: input,
    domain: normalized.domain,
    finalUrl: page?.finalUrl.href ?? normalized.url.href,
    findings,
    facts,
    psi,
    psiError,
    htmlError,
    score,
    timings: { ...timings, score: Date.now() - t0 },
  };
}
