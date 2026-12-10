/**
 * The Claude call. Primary: claude-sonnet-5-5 with server-side refusal
 * fallbacks. If Sonnet errors or times out, one try on claude-haiku-5-5
 * (which has no server-side fallback). If the answer fails the grounding
 * check, one retry with the problems spelled out.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { costUsd } from "./cost";
import { groundRoast, type GroundedRoast } from "./grounding";
import { SYSTEM_PROMPT, buildUserContent, retryNote, type RoastPromptInput } from "./prompt";
import { RoastOutputSchema, type RoastOutput } from "./schema";

export const PRIMARY_MODEL = process.env.ROAST_MODEL ?? "claude-sonnet-5-5";
export const FALLBACK_MODEL = process.env.ROAST_FALLBACK_MODEL ?? "claude-haiku-5-5";
/** Thinking counts toward max_tokens, so leave room beyond the ~1.5k-token answer. */
export const MAX_TOKENS = 6000;
export const CALL_TIMEOUT_MS = 30_000;

/** The slice of the SDK client we use, so tests can pass a fake. */
export interface ParseClient {
  beta: { messages: { parse: Anthropic["beta"]["messages"]["parse"] } };
}

export type RoastResult =
  | {
      kind: "roast";
      roast: GroundedRoast;
      model: string;
      attempts: number;
      usage: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
      costUsd: number;
      warnings: string[];
    }
  | { kind: "blocked_category"; category: "adult" | "gambling" | "hateful"; costUsd: number }
  | { kind: "refused"; costUsd: number }
  | { kind: "failed"; reason: string; costUsd: number };

interface Attempt {
  model: string;
  output: RoastOutput | null;
  stopReason: string | null;
  usage: Anthropic.Beta.BetaUsage;
}

let defaultClient: Anthropic | null = null;
function getClient(): Anthropic {
  defaultClient ??= new Anthropic({ timeout: CALL_TIMEOUT_MS, maxRetries: 1 });
  return defaultClient;
}

async function callModel(
  client: ParseClient,
  model: string,
  input: RoastPromptInput,
  extraNote: string | null,
): Promise<Attempt> {
  const content = buildUserContent(input);
  if (extraNote) content.push({ type: "text", text: extraNote });
  const isHaiku = model.includes("haiku");
  const res = await client.beta.messages.parse({
    model,
    max_tokens: MAX_TOKENS,
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content }],
    output_config: { effort: "low", format: betaZodOutputFormat(RoastOutputSchema) },
    // Haiku 5.5 has no server-side fallback; sending the param there would be a no-op or a 400.
    ...(isHaiku ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
  });
  return { model: res.model, output: res.parsed_output ?? null, stopReason: res.stop_reason, usage: res.usage };
}

function isRetryableOnFallback(err: unknown): boolean {
  return (
    err instanceof Anthropic.APIConnectionError || // includes APIConnectionTimeoutError
    err instanceof Anthropic.RateLimitError ||
    err instanceof Anthropic.InternalServerError ||
    (err instanceof Anthropic.APIError && (err.status === 529 || err.status === 503))
  );
}

export async function generateRoast(
  input: RoastPromptInput,
  opts: { client?: ParseClient; primaryModel?: string; fallbackModel?: string } = {},
): Promise<RoastResult> {
  const client = opts.client ?? getClient();
  const primary = opts.primaryModel ?? PRIMARY_MODEL;
  const fallback = opts.fallbackModel ?? FALLBACK_MODEL;
  const hasScreenshot = input.screenshot !== null;
  const attempts: Attempt[] = [];
  const totalCost = () => attempts.reduce((sum, a) => sum + costUsd(a.model, a.usage), 0);

  let model = primary;
  let note: string | null = null;
  let lastProblems: string[] = [];

  // At most: primary (or fallback after an error) + one grounding retry.
  for (let round = 0; round < 2; round++) {
    let attempt: Attempt;
    try {
      attempt = await callModel(client, model, input, note);
    } catch (err) {
      if (model !== fallback && isRetryableOnFallback(err)) {
        model = fallback;
        try {
          attempt = await callModel(client, model, input, note);
        } catch (err2) {
          return { kind: "failed", reason: describe(err2), costUsd: totalCost() };
        }
      } else {
        return { kind: "failed", reason: describe(err), costUsd: totalCost() };
      }
    }
    attempts.push(attempt);

    if (attempt.stopReason === "refusal") return { kind: "refused", costUsd: totalCost() };
    if (!attempt.output) {
      lastProblems = [attempt.stopReason === "max_tokens" ? "the answer was cut off" : "the answer didn't match the schema"];
      note = retryNote(lastProblems);
      continue;
    }
    if (attempt.output.siteCategory !== "ok") {
      return { kind: "blocked_category", category: attempt.output.siteCategory, costUsd: totalCost() };
    }

    const grounded = groundRoast(attempt.output, input.findings, hasScreenshot);
    if (grounded.ok || round === 1) {
      // On the last round, accept what survived grounding if it's at least non-empty.
      if (!grounded.ok && (grounded.roast.roasts.length === 0 || grounded.roast.fixes.length === 0)) {
        return { kind: "failed", reason: `grounding: ${grounded.problems.join("; ")}`, costUsd: totalCost() };
      }
      const u = attempts.reduce(
        (acc, a) => ({
          inputTokens: acc.inputTokens + a.usage.input_tokens,
          outputTokens: acc.outputTokens + a.usage.output_tokens,
          cacheReadTokens: acc.cacheReadTokens + (a.usage.cache_read_input_tokens ?? 0),
          cacheWriteTokens: acc.cacheWriteTokens + (a.usage.cache_creation_input_tokens ?? 0),
        }),
        { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
      );
      return {
        kind: "roast",
        roast: grounded.roast,
        model: attempt.model,
        attempts: attempts.length,
        usage: u,
        costUsd: totalCost(),
        warnings: grounded.problems,
      };
    }
    lastProblems = grounded.problems;
    note = retryNote(lastProblems);
  }
  return { kind: "failed", reason: lastProblems.join("; ") || "no usable answer", costUsd: totalCost() };
}

function describe(err: unknown): string {
  if (err instanceof Anthropic.APIError) return `${err.name} ${err.status ?? ""}`.trim();
  if (err instanceof Error) return err.name;
  return "unknown error";
}
