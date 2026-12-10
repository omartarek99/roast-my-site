/**
 * Development-only stand-in for Claude, so the UI runs without an API key.
 * Enabled with ROAST_FAKE=1 outside production. Output is clearly canned
 * and still goes through the real grounding check.
 */
import { isProblem, type Finding } from "../findings";
import { groundRoast } from "./grounding";
import type { RoastResult } from "./claude";
import type { RoastPromptInput } from "./prompt";
import type { RoastOutput } from "./schema";

export function fakeRoastEnabled(): boolean {
  return process.env.ROAST_FAKE === "1" && process.env.NODE_ENV !== "production";
}

export async function generateFakeRoast(input: RoastPromptInput): Promise<RoastResult> {
  const ar = input.lang === "ar";
  const problems = input.findings.filter(isProblem).slice(0, 7);
  const pass = input.findings.find((f) => f.status === "pass");
  const line = (f: Finding) =>
    ar ? `[نص تجريبي] نقطة ضعف: ${f.id}. هنا سيكتب Claude سطر السخرية.` : `[Dev placeholder] Roast line for ${f.id}. Claude writes the joke here.`;
  const output: RoastOutput = {
    siteCategory: "ok",
    headline: ar ? `[نص تجريبي] ${input.domain} حصل على ${input.score}/100` : `[Dev placeholder] ${input.domain} scored ${input.score}/100`,
    roasts: problems.map((f) => ({ area: f.area, findingId: f.id, line: line(f) })),
    fixes: problems.slice(0, 8).map((f, i) => ({
      priority: i < 2 ? "high" : i < 5 ? "medium" : "low",
      findingIds: [f.id],
      title: ar ? `[تجريبي] أصلح ${f.id}` : `[Dev placeholder] Fix ${f.id}`,
      why: f.detail,
      how: ar ? "خطوات الإصلاح يكتبها Claude." : "Claude writes the concrete steps here.",
    })),
    compliment: pass
      ? { findingId: pass.id, line: ar ? `[تجريبي] شيء جيد: ${pass.id}` : `[Dev placeholder] Something good: ${pass.id}` }
      : { findingId: "visual.screenshot", line: "[Dev placeholder]" },
  };
  await new Promise((r) => setTimeout(r, 1200)); // feel like a real call in the UI
  const g = groundRoast(output, input.findings, input.screenshot !== null);
  return {
    kind: "roast",
    roast: g.roast,
    model: "dev-fake",
    attempts: 1,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    costUsd: 0,
    warnings: g.problems,
  };
}
