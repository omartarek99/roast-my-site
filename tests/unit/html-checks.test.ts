import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { analyzeHtml } from "@/lib/html-checks";

const NOW = new Date("2026-12-10T12:00:00Z");
const fixture = (name: string) => readFileSync(`tests/fixtures/${name}`, "utf8");
const run = (html: string, url = "https://acme.qa/", bytes = html.length, truncated = false) => {
  const r = analyzeHtml({ html, finalUrl: new URL(url), bytes, truncated }, NOW);
  return { ...r, byId: Object.fromEntries(r.findings.map((f) => [f.id, f])) };
};

describe("analyzeHtml: neglected site", () => {
  const { byId, facts } = run(fixture("bad-site.html"), "http://acme.qa/");

  it.each([
    ["html.https", "fail"],
    ["html.meta_description", "fail"],
    ["html.og_tags", "fail"],
    ["html.viewport", "fail"],
    ["html.lang", "fail"],
    ["html.arabic", "fail"],
    ["html.favicon", "warn"],
    ["html.h1", "fail"],
    ["html.img_alt", "fail"],
    ["html.whatsapp", "warn"],
    ["html.contact", "fail"],
    ["html.social", "info"],
    ["html.copyright", "fail"],
    ["html.lorem", "fail"],
    ["html.placeholder_links", "warn"],
    ["html.title", "warn"],
  ])("%s is %s", (id, status) => expect(byId[id]?.status).toBe(status));

  it("counts placeholder links (#, javascript:, missing href, localhost, example.com)", () => {
    expect(byId["html.placeholder_links"].params?.count).toBe(6);
  });

  it("reports the stale copyright year", () => {
    expect(byId["html.copyright"].params).toMatchObject({ year: 2019, age: 7 });
    expect(facts.latestCopyrightYear).toBe(2019);
  });

  it("ignores lorem ipsum inside scripts", () => {
    expect(byId["html.lorem"].params?.count).toBe(2); // "Lorem ipsum" + "dolor sit amet" in one <p>
  });

  it("reports alt coverage", () => {
    expect(byId["html.img_alt"].params).toMatchObject({ total: 3, withAlt: 1, percent: 33 });
  });

  it("counts scripts", () => {
    expect(byId["html.scripts"].params).toMatchObject({ scripts: 3, externalScripts: 2 });
  });

  it("does not add the RTL check to a non-Arabic page", () => {
    expect(byId["html.rtl"]).toBeUndefined();
  });
});

describe("analyzeHtml: well-kept site", () => {
  const { findings, byId, facts } = run(fixture("good-site.html"));

  it("passes every check", () => {
    const notPass = findings.filter((f) => f.status !== "pass").map((f) => `${f.id}:${f.status}`);
    expect(notPass).toEqual([]);
  });

  it("finds the Arabic version, WhatsApp and social links", () => {
    expect(byId["html.arabic"].params).toMatchObject({ hreflangAr: true, arabicLink: true, isArabicPage: false });
    expect(byId["html.social"].params?.networks).toBe("instagram.com,linkedin.com");
  });

  it("treats empty alt as decorative (covered)", () => {
    expect(byId["html.img_alt"].params).toMatchObject({ total: 2, withAlt: 2 });
  });

  it("takes the latest year of a range", () => {
    expect(facts.latestCopyrightYear).toBe(2026);
  });

  it("extracts short facts", () => {
    expect(facts.title).toBe("Acme Trading | Office supplies in Doha");
    expect(facts.firstH1).toBe("Office supplies, delivered today");
    expect(facts.lang).toBe("en");
  });
});

describe("analyzeHtml: Arabic page", () => {
  const { byId, facts } = run(fixture("arabic-no-rtl.html"));

  it("detects an Arabic homepage", () => {
    expect(byId["html.arabic"].status).toBe("pass");
    expect(facts.arabicTextRatio).toBeGreaterThan(0.9);
  });

  it("flags a missing dir=rtl", () => {
    expect(byId["html.rtl"].status).toBe("fail");
  });

  it("flags zoom blocking", () => {
    expect(byId["html.viewport"].status).toBe("warn");
  });

  it("finds the Arabic phone link as contact and reads the Arabic copyright", () => {
    expect(byId["html.contact"].status).toBe("pass");
    expect(byId["html.copyright"]).toMatchObject({ status: "warn", params: { year: 2025, age: 1 } });
  });

  it("flags two H1s", () => {
    expect(byId["html.h1"]).toMatchObject({ status: "warn", params: { count: 2 } });
  });
});

describe("analyzeHtml: edge cases", () => {
  it("survives empty and broken HTML", () => {
    expect(() => run("")).not.toThrow();
    expect(() => run("<html><body><div><p>unclosed")).not.toThrow();
  });

  it("flags truncated (over 2 MB) HTML", () => {
    expect(run("<html></html>", "https://a.qa/", 2 * 1024 * 1024, true).byId["html.html_weight"].status).toBe("fail");
  });

  it("caps fact lengths", () => {
    const long = "x".repeat(5000);
    const { facts } = run(`<html><head><title>${long}</title></head><body><h1>${long}</h1>${long}</body></html>`);
    expect(facts.title!.length).toBeLessThanOrEqual(120);
    expect(facts.firstH1!.length).toBeLessThanOrEqual(160);
    expect(facts.heroText!.length).toBeLessThanOrEqual(280);
  });

  it("does not count example.com links as placeholders on example.com itself", () => {
    const { byId } = run('<a href="https://www.iana.org/domains/example">More</a><a href="https://example.com/x">x</a>', "https://example.com/");
    expect(byId["html.placeholder_links"].params?.count).toBe(0);
  });

  it("ignores future copyright years beyond next year", () => {
    expect(run("<footer>© 2099</footer>").facts.latestCopyrightYear).toBeNull();
  });

  it("detects Arabic via ?lang=ar and ar. subdomains", () => {
    expect(run('<a href="/?lang=ar">x</a>').byId["html.arabic"].status).toBe("pass");
    expect(run('<a href="https://ar.acme.qa/">x</a>').byId["html.arabic"].status).toBe("pass");
    expect(run('<a href="/about">x</a>').byId["html.arabic"].status).toBe("fail");
  });
});

describe("Arabic evidence templates", async () => {
  const { HAS_AR_TEMPLATE, evidenceText } = await import("@/lib/i18n/evidence");
  const { psiFindings, mapPsiResponse } = await import("@/lib/psi");

  it("cover every finding id the checks and PSI can produce", () => {
    const html = [fixture("bad-site.html"), fixture("good-site.html"), fixture("arabic-no-rtl.html")]
      .flatMap((h) => run(h).findings.map((f) => f.id));
    const psi = psiFindings(
      mapPsiResponse({
        lighthouseResult: {
          categories: { performance: { score: 0.5 }, accessibility: { score: 0.5 }, "best-practices": { score: 0.5 }, seo: { score: 0.5 } },
          audits: {
            "largest-contentful-paint": { numericValue: 1 },
            "cumulative-layout-shift": { numericValue: 1 },
            "total-blocking-time": { numericValue: 1 },
            "total-byte-weight": { numericValue: 1 },
          },
        },
        loadingExperience: { metrics: { INTERACTION_TO_NEXT_PAINT: { percentile: 300 } } },
      }),
    ).map((f) => f.id);
    const missing = [...new Set([...html, ...psi])].filter((id) => !HAS_AR_TEMPLATE(id));
    expect(missing).toEqual([]);
  });

  it("renders Arabic from params", () => {
    const f = run(fixture("bad-site.html")).byId["html.copyright"];
    expect(evidenceText(f, "ar")).toBe("الفوتر ما زال يقول © 2019، متأخر 7 سنوات.");
    expect(evidenceText(f, "en")).toBe(f.detail);
  });
});
