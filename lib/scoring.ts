/**
 * The roast score is computed here, in code. Claude never picks the number.
 *
 * score = 25% PSI performance + 15% accessibility + 15% SEO + 10% best practices
 *       + 35% HTML checks. Missing parts (PSI failed, a category unscored) have
 * their weight shared among the parts that exist. Without PSI the score is the
 * HTML checks alone and the result is flagged speedUnknown.
 */
import type { Finding } from "./findings";
import type { PsiResult } from "./psi";

export const PART_WEIGHTS = {
  performance: 0.25,
  accessibility: 0.15,
  seo: 0.15,
  bestPractices: 0.1,
  checks: 0.35,
} as const;

/** Importance of each HTML check inside the 35% "checks" part. Unlisted ids don't count. */
export const CHECK_WEIGHTS: Record<string, number> = {
  "html.https": 4,
  "html.viewport": 4,
  "html.arabic": 4,
  "html.rtl": 3,
  "html.contact": 3,
  "html.whatsapp": 3,
  "html.lorem": 3,
  "html.img_alt": 3,
  "html.title": 3,
  "html.meta_description": 3,
  "html.og_tags": 2,
  "html.h1": 2,
  "html.lang": 2,
  "html.copyright": 2,
  "html.placeholder_links": 2,
  "html.scripts": 2,
  "html.favicon": 1,
  "html.social": 1,
  "html.html_weight": 1,
};

const STATUS_CREDIT = { pass: 1, warn: 0.5, fail: 0 } as const;

export interface ScoreBreakdown {
  performance: number | null;
  accessibility: number | null;
  seo: number | null;
  bestPractices: number | null;
  checks: number | null;
}

export interface ScoreResult {
  score: number;
  breakdown: ScoreBreakdown;
  speedUnknown: boolean;
}

/** 0–100 from the weighted HTML checks; null when none are scorable. */
export function checksScore(findings: Finding[]): number | null {
  let earned = 0;
  let possible = 0;
  for (const f of findings) {
    const w = CHECK_WEIGHTS[f.id];
    if (!w || f.status === "info") continue;
    possible += w;
    earned += w * STATUS_CREDIT[f.status];
  }
  return possible === 0 ? null : (earned / possible) * 100;
}

export function computeScore(input: { psi: PsiResult | null; findings: Finding[] }): ScoreResult {
  const breakdown: ScoreBreakdown = {
    performance: input.psi?.scores.performance ?? null,
    accessibility: input.psi?.scores.accessibility ?? null,
    seo: input.psi?.scores.seo ?? null,
    bestPractices: input.psi?.scores.bestPractices ?? null,
    checks: checksScore(input.findings),
  };
  let total = 0;
  let weight = 0;
  for (const key of Object.keys(PART_WEIGHTS) as (keyof ScoreBreakdown)[]) {
    const v = breakdown[key];
    if (v === null) continue;
    total += v * PART_WEIGHTS[key];
    weight += PART_WEIGHTS[key];
  }
  const score = weight === 0 ? 0 : Math.round(clamp(total / weight, 0, 100));
  if (breakdown.checks !== null) breakdown.checks = Math.round(breakdown.checks);
  return { score, breakdown, speedUnknown: input.psi === null || input.psi.scores.performance === null };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** Heat label for the meter: low score = hotter roast. */
export function heatLevel(score: number): "inferno" | "hot" | "warm" | "mild" {
  if (score < 40) return "inferno";
  if (score < 60) return "hot";
  if (score < 80) return "warm";
  return "mild";
}
