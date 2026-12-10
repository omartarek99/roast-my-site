import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { AnalysisError, analyzeSite, type StepId } from "@/lib/analyze";
import { PsiError, mapPsiResponse, type runPsi } from "@/lib/psi";
import type { Resolver } from "@/lib/url-safety";

let server: http.Server;
let port: number;

beforeAll(async () => {
  const good = readFileSync("tests/fixtures/good-site.html", "utf8");
  server = http.createServer((req, res) => {
    if (req.url === "/to-private") {
      res.writeHead(302, { location: "http://internal.test/" });
      return res.end();
    }
    if (req.url === "/down") {
      res.writeHead(503);
      return res.end();
    }
    res.writeHead(200, { "content-type": "text/html" });
    res.end(good);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const resolve: Resolver = async (host) => {
  if (host === "site.test") return [{ address: "127.0.0.1", family: 4 }];
  if (host === "internal.test") return [{ address: "10.0.0.5", family: 4 }];
  throw new Error("ENOTFOUND");
};
const fetchOptions = { resolve, isAllowedAddress: (a: string) => a === "127.0.0.1", allowAnyPort: true, timeoutMs: 2000 };
const url = (p: string) => `http://site.test:${port}${p}`;

const psiOk = (async () =>
  mapPsiResponse({
    lighthouseResult: {
      categories: { performance: { score: 0.5 }, accessibility: { score: 1 }, "best-practices": { score: 1 }, seo: { score: 1 } },
      audits: { "largest-contentful-paint": { numericValue: 3000 } },
    },
  })) as typeof runPsi;
const psiFail = (async () => {
  throw new PsiError("timeout", "slow");
}) as typeof runPsi;

describe("analyzeSite", () => {
  it("merges HTML and PSI findings and reports progress in order", async () => {
    const steps: string[] = [];
    const r = await analyzeSite(url("/"), {
      fetchOptions,
      runPsiImpl: psiOk,
      onProgress: (s: StepId, st) => steps.push(`${s}:${st}`),
    });
    expect(r.domain).toBe("site.test");
    expect(r.score.speedUnknown).toBe(false);
    expect(r.findings.some((f) => f.id === "psi.lcp")).toBe(true);
    expect(r.findings.some((f) => f.id === "html.arabic")).toBe(true);
    // 0.25*50 + 0.15*100 + 0.15*100 + 0.10*100 + 0.35*(http, so https fails) → below 100
    expect(r.score.score).toBeGreaterThan(70);
    expect(steps[0]).toBe("validate:start");
    expect(steps.at(-1)).toBe("score:done");
  });

  it("roasts without PSI and flags speed unknown", async () => {
    const r = await analyzeSite(url("/"), { fetchOptions, runPsiImpl: psiFail });
    expect(r.psi).toBeNull();
    expect(r.psiError).toBe("timeout");
    expect(r.score.speedUnknown).toBe(true);
  });

  it("keeps going with PSI only when the HTML fetch fails softly", async () => {
    const r = await analyzeSite(url("/down"), { fetchOptions, runPsiImpl: psiOk });
    expect(r.htmlError).toBe("http_error");
    expect(r.facts).toBeNull();
    expect(r.findings.every((f) => f.id.startsWith("psi."))).toBe(true);
  });

  it("fails when neither HTML nor PSI is available", async () => {
    await expect(analyzeSite(url("/down"), { fetchOptions, runPsiImpl: psiFail })).rejects.toBeInstanceOf(AnalysisError);
  });

  it("hard-stops on a redirect to a private address", async () => {
    await expect(analyzeSite(url("/to-private"), { fetchOptions, runPsiImpl: psiOk })).rejects.toMatchObject({
      code: "blocked_ip",
    });
  });

  it("never calls PSI for a blocked URL", async () => {
    const spy = vi.fn(psiOk);
    await expect(analyzeSite("http://169.254.169.254/", { runPsiImpl: spy as typeof runPsi })).rejects.toMatchObject({
      code: "blocked_ip",
    });
    await expect(analyzeSite("http://127.0.0.1/", { runPsiImpl: spy as typeof runPsi })).rejects.toMatchObject({
      code: "blocked_ip",
    });
    expect(spy).not.toHaveBeenCalled();
  });
});
