import { describe, expect, it, vi } from "vitest";
import { PsiError, mapPsiResponse, psiFindings, runPsi } from "@/lib/psi";

// Synthetic response using only the paths confirmed in the PSI/Lighthouse docs.
// Replace with a recorded response once a PSI_API_KEY is available.
const sample = {
  lighthouseResult: {
    lighthouseVersion: "12.x",
    categories: {
      performance: { score: 0.42 },
      accessibility: { score: 0.91 },
      "best-practices": { score: 0.78 },
      seo: { score: null },
    },
    audits: {
      "largest-contentful-paint": { numericValue: 5234.6, numericUnit: "millisecond" },
      "cumulative-layout-shift": { numericValue: 0.07, numericUnit: "unitless" },
      "total-blocking-time": { numericValue: 350, numericUnit: "millisecond" },
      "first-contentful-paint": { numericValue: 1800 },
      "speed-index": { numericValue: 4100 },
      "total-byte-weight": { numericValue: 5 * 1024 * 1024 },
      "final-screenshot": {
        details: { type: "screenshot", timing: 3000, timestamp: 1, data: "data:image/jpeg;base64,/9j/4AAQSkZJRg==" },
      },
    },
    timing: { total: 14567 },
  },
  loadingExperience: {
    overall_category: "SLOW",
    metrics: {
      INTERACTION_TO_NEXT_PAINT: { percentile: 640, category: "SLOW" },
      LARGEST_CONTENTFUL_PAINT_MS: { percentile: 3900, category: "AVERAGE" },
      CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 12, category: "AVERAGE" },
    },
  },
};

describe("mapPsiResponse", () => {
  const r = mapPsiResponse(sample);

  it("maps category scores to 0–100 and keeps nulls", () => {
    expect(r.scores).toEqual({ performance: 42, accessibility: 91, bestPractices: 78, seo: null });
  });

  it("maps lab metrics", () => {
    expect(r.lab.lcpMs).toBeCloseTo(5234.6);
    expect(r.lab.cls).toBe(0.07);
    expect(r.lab.totalBytes).toBe(5 * 1024 * 1024);
    expect(r.lighthouseMs).toBe(14567);
  });

  it("maps field data and unscales field CLS", () => {
    expect(r.field).toEqual({ lcpMs: 3900, inpMs: 640, cls: 0.12, inpCategory: "SLOW", overall: "SLOW" });
  });

  it("extracts the screenshot from the data URI", () => {
    expect(r.screenshot).toEqual({ mimeType: "image/jpeg", base64: "/9j/4AAQSkZJRg==" });
  });

  it("returns null field data when CrUX has none", () => {
    expect(mapPsiResponse({ lighthouseResult: sample.lighthouseResult }).field).toBeNull();
  });

  it("rejects malformed screenshots", () => {
    const bad = structuredClone(sample);
    bad.lighthouseResult.audits["final-screenshot"].details.data = "data:text/html;base64,PHNjcmlwdD4=";
    expect(mapPsiResponse(bad).screenshot).toBeNull();
  });

  it("throws on a Lighthouse runtime error", () => {
    const bad = { lighthouseResult: { ...sample.lighthouseResult, runtimeError: { code: "FAILED_DOCUMENT_REQUEST" } } };
    expect(() => mapPsiResponse(bad)).toThrow(PsiError);
  });

  it("throws when lighthouseResult is missing", () => {
    expect(() => mapPsiResponse({})).toThrow(/lighthouseResult/);
  });
});

describe("psiFindings", () => {
  const f = Object.fromEntries(psiFindings(mapPsiResponse(sample)).map((x) => [x.id, x]));

  it("grades metrics with Core Web Vitals thresholds", () => {
    expect(f["psi.performance"].status).toBe("fail");
    expect(f["psi.accessibility"].status).toBe("pass");
    expect(f["psi.lcp"].status).toBe("fail");
    expect(f["psi.lcp"].detail).toContain("5.2 s");
    expect(f["psi.cls"].status).toBe("pass");
    expect(f["psi.tbt"].status).toBe("warn");
    expect(f["psi.inp"].status).toBe("fail");
    expect(f["psi.page_weight"].status).toBe("fail");
  });

  it("skips unscored categories", () => {
    expect(f["psi.seo"]).toBeUndefined();
  });
});

describe("runPsi", () => {
  const ok = (body: unknown, status = 200) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it("requires an API key", async () => {
    await expect(runPsi("https://example.com", { apiKey: "" })).rejects.toMatchObject({ code: "no_key" });
  });

  it("requests mobile with all four categories", async () => {
    const fetchImpl = ok(sample);
    await runPsi("https://example.com", { apiKey: "k", fetchImpl });
    const called = new URL((fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0] as string);
    expect(called.searchParams.get("strategy")).toBe("mobile");
    expect(called.searchParams.getAll("category")).toEqual(["performance", "accessibility", "best-practices", "seo"]);
    expect(called.searchParams.get("url")).toBe("https://example.com");
  });

  it("maps 429 to quota", async () => {
    await expect(
      runPsi("https://example.com", { apiKey: "k", fetchImpl: ok({ error: { code: 429, message: "Quota" } }, 429) }),
    ).rejects.toMatchObject({ code: "quota" });
  });

  it("times out and never leaks the key in the message", async () => {
    const hang = vi.fn(
      (_u: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("abort")))),
    ) as unknown as typeof fetch;
    const err = await runPsi("https://example.com", { apiKey: "SECRET", fetchImpl: hang, timeoutMs: 50 }).catch((e) => e);
    expect(err).toMatchObject({ code: "timeout" });
    expect(String(err.message)).not.toContain("SECRET");
  });
});
