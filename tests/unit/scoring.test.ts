import { describe, expect, it } from "vitest";
import type { Finding } from "@/lib/findings";
import type { PsiResult } from "@/lib/psi";
import { CHECK_WEIGHTS, checksScore, computeScore, heatLevel } from "@/lib/scoring";

const f = (id: string, status: Finding["status"]): Finding => ({ id, area: "seo", status, detail: "" });

const psi = (scores: Partial<PsiResult["scores"]>): PsiResult => ({
  scores: { performance: null, accessibility: null, bestPractices: null, seo: null, ...scores },
  lab: { lcpMs: null, cls: null, tbtMs: null, fcpMs: null, speedIndexMs: null, totalBytes: null },
  field: null,
  screenshot: null,
  lighthouseMs: null,
});

describe("checksScore", () => {
  it("is 100 when everything passes and 0 when everything fails", () => {
    const ids = Object.keys(CHECK_WEIGHTS);
    expect(checksScore(ids.map((id) => f(id, "pass")))).toBe(100);
    expect(checksScore(ids.map((id) => f(id, "fail")))).toBe(0);
  });

  it("gives half credit for warnings and weights checks", () => {
    // https (4) pass, favicon (1) fail → 4/5 = 80
    expect(checksScore([f("html.https", "pass"), f("html.favicon", "fail")])).toBe(80);
    // https (4) warn → 50
    expect(checksScore([f("html.https", "warn")])).toBe(50);
  });

  it("ignores info findings and PSI findings", () => {
    expect(checksScore([f("html.https", "pass"), f("html.social", "info"), f("psi.lcp", "fail")])).toBe(100);
  });

  it("is null when nothing is scorable", () => {
    expect(checksScore([])).toBeNull();
  });
});

describe("computeScore", () => {
  const allPass = Object.keys(CHECK_WEIGHTS).map((id) => f(id, "pass"));
  const allFail = Object.keys(CHECK_WEIGHTS).map((id) => f(id, "fail"));

  it("weights PSI 65% and checks 35%", () => {
    const r = computeScore({
      psi: psi({ performance: 40, accessibility: 80, seo: 90, bestPractices: 100 }),
      findings: allPass,
    });
    // 0.25*40 + 0.15*80 + 0.15*90 + 0.10*100 + 0.35*100 = 10+12+13.5+10+35 = 80.5 → 81
    expect(r.score).toBe(81);
    expect(r.speedUnknown).toBe(false);
    expect(r.breakdown).toEqual({ performance: 40, accessibility: 80, seo: 90, bestPractices: 100, checks: 100 });
  });

  it("uses only the checks when PSI failed, and flags speed unknown", () => {
    const r = computeScore({ psi: null, findings: allFail });
    expect(r.score).toBe(0);
    expect(r.speedUnknown).toBe(true);
  });

  it("redistributes weight from an unscored category", () => {
    const r = computeScore({ psi: psi({ performance: 100, accessibility: 100, bestPractices: 100 }), findings: allFail });
    // seo null: (25+15+10)/(0.85) = 58.8 → 59
    expect(r.score).toBe(59);
  });

  it("stays within 0–100", () => {
    const r = computeScore({ psi: psi({ performance: 100, accessibility: 100, seo: 100, bestPractices: 100 }), findings: allPass });
    expect(r.score).toBe(100);
  });
});

describe("heatLevel", () => {
  it.each([
    [10, "inferno"],
    [45, "hot"],
    [70, "warm"],
    [95, "mild"],
  ])("%i → %s", (score, level) => expect(heatLevel(score)).toBe(level));
});
