/**
 * PageSpeed Insights v5 client (mobile).
 *
 * Response paths verified against the PSI v5 reference and Lighthouse audit
 * sources (2026-12): lighthouseResult.categories.<id>.score (0–1, nullable),
 * audits "largest-contentful-paint" | "cumulative-layout-shift" |
 * "total-blocking-time" | "first-contentful-paint" | "speed-index" |
 * "total-byte-weight" (numericValue), "final-screenshot" (details.data is a
 * data URI). INP is timespan-only in Lighthouse, so it only exists as field
 * data in loadingExperience.metrics.
 */
import type { Finding } from "./findings";

export const PSI_ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
export const PSI_TIMEOUT_MS = 25_000;

export type PsiErrorCode = "no_key" | "quota" | "timeout" | "http" | "lighthouse" | "bad_response";

export class PsiError extends Error {
  constructor(
    public readonly code: PsiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "PsiError";
  }
}

export type FieldCategory = "FAST" | "AVERAGE" | "SLOW" | "NONE";

export interface PsiResult {
  /** 0–100, null when Lighthouse couldn't score the category. */
  scores: {
    performance: number | null;
    accessibility: number | null;
    bestPractices: number | null;
    seo: number | null;
  };
  lab: {
    lcpMs: number | null;
    cls: number | null;
    tbtMs: number | null;
    fcpMs: number | null;
    speedIndexMs: number | null;
    totalBytes: number | null;
  };
  /** Real-user (CrUX) data; absent for low-traffic sites. */
  field: {
    lcpMs: number | null;
    inpMs: number | null;
    cls: number | null;
    inpCategory: FieldCategory | null;
    overall: FieldCategory | null;
  } | null;
  screenshot: { mimeType: string; base64: string } | null;
  lighthouseMs: number | null;
}

export interface RunPsiOptions {
  apiKey?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export async function runPsi(url: string, opts: RunPsiOptions = {}): Promise<PsiResult> {
  const apiKey = opts.apiKey ?? process.env.PSI_API_KEY;
  // The keyless quota is shared by every PSI user and is often exhausted.
  if (!apiKey) throw new PsiError("no_key", "PSI_API_KEY is not set");
  const params = new URLSearchParams({ url, strategy: "mobile" });
  for (const c of ["performance", "accessibility", "best-practices", "seo"]) params.append("category", c);
  params.set("key", apiKey);

  const timeout = AbortSignal.timeout(opts.timeoutMs ?? PSI_TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
  let res: Response;
  try {
    res = await (opts.fetchImpl ?? fetch)(`${PSI_ENDPOINT}?${params}`, { signal });
  } catch {
    // Never include the request URL in errors: it carries the API key.
    if (timeout.aborted) throw new PsiError("timeout", "PageSpeed Insights timed out");
    throw new PsiError("http", "PageSpeed Insights request failed");
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new PsiError("bad_response", `PageSpeed Insights returned non-JSON (HTTP ${res.status})`);
  }
  if (!res.ok) {
    if (res.status === 429) throw new PsiError("quota", "PageSpeed Insights quota exceeded");
    const msg = (body as { error?: { message?: string } })?.error?.message ?? "";
    throw new PsiError("http", `PageSpeed Insights HTTP ${res.status}: ${msg.slice(0, 200)}`);
  }
  return mapPsiResponse(body);
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | undefined => (v && typeof v === "object" ? (v as Json) : undefined);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function mapPsiResponse(body: unknown): PsiResult {
  const lh = obj(obj(body)?.lighthouseResult);
  if (!lh) throw new PsiError("bad_response", "PSI response has no lighthouseResult");
  const runtimeError = obj(lh.runtimeError);
  if (runtimeError?.code && runtimeError.code !== "NO_ERROR") {
    throw new PsiError("lighthouse", `Lighthouse error: ${String(runtimeError.code)}`);
  }

  const cats = obj(lh.categories) ?? {};
  const score = (id: string) => {
    const s = num(obj(cats[id])?.score);
    return s === null ? null : Math.round(s * 100);
  };
  const audits = obj(lh.audits) ?? {};
  const nv = (id: string) => num(obj(audits[id])?.numericValue);

  return {
    scores: {
      performance: score("performance"),
      accessibility: score("accessibility"),
      bestPractices: score("best-practices"),
      seo: score("seo"),
    },
    lab: {
      lcpMs: nv("largest-contentful-paint"),
      cls: nv("cumulative-layout-shift"),
      tbtMs: nv("total-blocking-time"),
      fcpMs: nv("first-contentful-paint"),
      speedIndexMs: nv("speed-index"),
      totalBytes: nv("total-byte-weight"),
    },
    field: mapField(obj(obj(body)?.loadingExperience)),
    screenshot: parseDataUri(obj(obj(audits["final-screenshot"])?.details)?.data),
    lighthouseMs: num(obj(lh.timing)?.total),
  };
}

const CATEGORIES = new Set(["FAST", "AVERAGE", "SLOW", "NONE"]);
const asCategory = (v: unknown): FieldCategory | null =>
  typeof v === "string" && CATEGORIES.has(v) ? (v as FieldCategory) : null;

function mapField(le: Json | undefined): PsiResult["field"] {
  const metrics = obj(le?.metrics);
  if (!metrics || Object.keys(metrics).length === 0) return null;
  // Match by substring: the documented key names vary (e.g. INTERACTION_TO_NEXT_PAINT,
  // LARGEST_CONTENTFUL_PAINT_MS, CUMULATIVE_LAYOUT_SHIFT_SCORE).
  const find = (part: string) => {
    const key = Object.keys(metrics).find((k) => k.toUpperCase().includes(part));
    return key ? obj(metrics[key]) : undefined;
  };
  const lcp = find("LARGEST_CONTENTFUL_PAINT");
  const inp = find("INTERACTION_TO_NEXT_PAINT");
  const clsM = find("CUMULATIVE_LAYOUT_SHIFT");
  let cls = num(clsM?.percentile);
  // PSI reports field CLS multiplied by 100 (e.g. 5 = 0.05). Real CLS values above 1 are
  // vanishingly rare, so treat anything > 1 as scaled.
  if (cls !== null && cls > 1) cls = cls / 100;
  return {
    lcpMs: num(lcp?.percentile),
    inpMs: num(inp?.percentile),
    cls,
    inpCategory: asCategory(inp?.category),
    overall: asCategory(le?.overall_category),
  };
}

function parseDataUri(v: unknown): PsiResult["screenshot"] {
  if (typeof v !== "string") return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(v);
  return m ? { mimeType: m[1], base64: m[2] } : null;
}

/** Turn PSI numbers into findings. Thresholds follow web.dev Core Web Vitals guidance. */
export function psiFindings(r: PsiResult): Finding[] {
  const out: Finding[] = [];
  const band = (v: number, good: number, poor: number) => (v <= good ? "pass" : v > poor ? "fail" : "warn");
  const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

  const cat = (id: string, label: string, area: Finding["area"], s: number | null) => {
    if (s === null) return;
    out.push({
      id,
      area,
      status: s >= 90 ? "pass" : s < 50 ? "fail" : "warn",
      detail: `Lighthouse mobile ${label} score is ${s}/100.`,
      params: { score: s },
    });
  };
  cat("psi.performance", "performance", "speed", r.scores.performance);
  cat("psi.accessibility", "accessibility", "design", r.scores.accessibility);
  cat("psi.seo", "SEO", "seo", r.scores.seo);
  cat("psi.best_practices", "best practices", "trust", r.scores.bestPractices);

  if (r.lab.lcpMs !== null) {
    out.push({
      id: "psi.lcp",
      area: "speed",
      status: band(r.lab.lcpMs, 2500, 4000),
      detail: `Largest Contentful Paint on mobile is ${sec(r.lab.lcpMs)} (good is under 2.5 s).`,
      params: { ms: Math.round(r.lab.lcpMs) },
    });
  }
  if (r.lab.cls !== null) {
    out.push({
      id: "psi.cls",
      area: "mobile",
      status: band(r.lab.cls, 0.1, 0.25),
      detail: `Cumulative Layout Shift is ${r.lab.cls.toFixed(2)} (good is under 0.1).`,
      params: { cls: Number(r.lab.cls.toFixed(3)) },
    });
  }
  if (r.lab.tbtMs !== null) {
    out.push({
      id: "psi.tbt",
      area: "speed",
      status: band(r.lab.tbtMs, 200, 600),
      detail: `Total Blocking Time is ${Math.round(r.lab.tbtMs)} ms (good is under 200 ms).`,
      params: { ms: Math.round(r.lab.tbtMs) },
    });
  }
  if (r.field?.inpMs != null) {
    out.push({
      id: "psi.inp",
      area: "speed",
      status: band(r.field.inpMs, 200, 500),
      detail: `Real visitors wait ${r.field.inpMs} ms for the page to respond to taps (INP; good is under 200 ms).`,
      params: { ms: r.field.inpMs },
    });
  }
  if (r.lab.totalBytes !== null) {
    const mb = r.lab.totalBytes / 1024 / 1024;
    out.push({
      id: "psi.page_weight",
      area: "speed",
      status: mb <= 2 ? "pass" : mb > 4 ? "fail" : "warn",
      detail: `The homepage downloads ${mb.toFixed(1)} MB in total.`,
      params: { mb: Number(mb.toFixed(2)) },
    });
  }
  return out;
}
