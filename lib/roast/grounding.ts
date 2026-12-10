/**
 * Grounding check: keeps only roasts and fixes tied to real findings, and
 * attaches evidence written by code (the finding's own detail), so nothing
 * shown as "evidence" comes from the model.
 */
import { isProblem, type Area, type Finding } from "../findings";
import { VISUAL_FINDING_ID, type RoastOutput } from "./schema";

export const MAX_ROASTS = 7;
export const MAX_FIXES = 8;
export const MAX_VISUAL_ROASTS = 2;

export interface GroundedRoastLine {
  area: Area;
  findingId: string;
  line: string;
  /** Rendered from the finding, never from the model. null for visual roasts. */
  evidence: string | null;
}

export interface GroundedFix {
  priority: "high" | "medium" | "low";
  findingIds: string[];
  title: string;
  why: string;
  how: string;
}

export interface GroundedRoast {
  headline: string;
  roasts: GroundedRoastLine[];
  fixes: GroundedFix[];
  compliment: { findingId: string; line: string };
}

export interface GroundingResult {
  roast: GroundedRoast;
  /** Human-readable reasons, also sent back to Claude on a retry. */
  problems: string[];
  /** True when the counts meet the minimums for this site. */
  ok: boolean;
  dropped: { roasts: number; fixes: number };
}

/** How many roasts/fixes we can fairly ask for, given how many problems exist. */
export function requiredCounts(findings: Finding[], hasScreenshot: boolean) {
  const problems = findings.filter(isProblem).length;
  return {
    roasts: Math.min(5, problems + (hasScreenshot ? MAX_VISUAL_ROASTS : 0)),
    fixes: Math.min(5, problems),
  };
}

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

export function groundRoast(output: RoastOutput, findings: Finding[], hasScreenshot: boolean): GroundingResult {
  const byId = new Map(findings.map((f) => [f.id, f]));
  const problems: string[] = [];
  const unknownIds = new Set<string>();

  // ---- roasts ----
  const roasts: GroundedRoastLine[] = [];
  const usedIds = new Set<string>();
  let visualCount = 0;
  let droppedRoasts = 0;
  for (const r of output.roasts) {
    const line = r.line.trim();
    if (!line) {
      droppedRoasts++;
      continue;
    }
    if (r.findingId === VISUAL_FINDING_ID) {
      if (!hasScreenshot || visualCount >= MAX_VISUAL_ROASTS) {
        droppedRoasts++;
        if (!hasScreenshot) problems.push("visual.screenshot was used but there is no screenshot");
        continue;
      }
      visualCount++;
      roasts.push({ area: r.area, findingId: r.findingId, line, evidence: null });
      continue;
    }
    const f = byId.get(r.findingId);
    if (!f) {
      unknownIds.add(r.findingId);
      droppedRoasts++;
      continue;
    }
    if (!isProblem(f)) {
      problems.push(`roasted ${f.id}, which is not a problem (status ${f.status})`);
      droppedRoasts++;
      continue;
    }
    if (usedIds.has(f.id)) {
      droppedRoasts++;
      continue;
    }
    usedIds.add(f.id);
    // The area shown comes from the finding, so icons always match the evidence.
    roasts.push({ area: f.area, findingId: f.id, line, evidence: f.detail });
  }
  if (roasts.length > MAX_ROASTS) {
    droppedRoasts += roasts.length - MAX_ROASTS;
    roasts.length = MAX_ROASTS;
  }

  // ---- fixes ----
  const fixes: GroundedFix[] = [];
  let droppedFixes = 0;
  for (const fx of output.fixes) {
    const ids = [...new Set(fx.findingIds)].filter((id) => {
      if (byId.has(id)) return true;
      if (id !== VISUAL_FINDING_ID) unknownIds.add(id);
      return false;
    });
    if (ids.length === 0 || !fx.title.trim() || !fx.how.trim()) {
      droppedFixes++;
      continue;
    }
    fixes.push({ priority: fx.priority, findingIds: ids, title: fx.title.trim(), why: fx.why.trim(), how: fx.how.trim() });
  }
  fixes.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  if (fixes.length > MAX_FIXES) {
    droppedFixes += fixes.length - MAX_FIXES;
    fixes.length = MAX_FIXES;
  }

  // ---- compliment ----
  let compliment = { findingId: output.compliment.findingId, line: output.compliment.line.trim() };
  const cf = byId.get(compliment.findingId);
  const complimentOk =
    compliment.line &&
    ((compliment.findingId === VISUAL_FINDING_ID && hasScreenshot) || (cf && cf.status === "pass"));
  if (!complimentOk) {
    problems.push(`the compliment must cite a passing finding or ${VISUAL_FINDING_ID}`);
    compliment = { findingId: "", line: compliment.line };
  }

  if (unknownIds.size) problems.push(`unknown finding ids: ${[...unknownIds].join(", ")}`);
  const need = requiredCounts(findings, hasScreenshot);
  if (roasts.length < need.roasts) problems.push(`only ${roasts.length} usable roasts, need at least ${need.roasts}`);
  if (fixes.length < need.fixes) problems.push(`only ${fixes.length} usable fixes, need at least ${need.fixes}`);
  const headline = output.headline.trim();
  if (!headline) problems.push("the headline is empty");

  return {
    roast: { headline, roasts, fixes, compliment },
    problems,
    ok: roasts.length >= need.roasts && fixes.length >= need.fixes && !!headline && !!complimentOk,
    dropped: { roasts: droppedRoasts, fixes: droppedFixes },
  };
}
