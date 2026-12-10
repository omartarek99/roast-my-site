import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  UrlSafetyError,
  isPublicAddress,
  normalizeUrl,
  resolvePublic,
  safeFetchHtml,
  type Resolver,
} from "@/lib/url-safety";

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof UrlSafetyError ? e.code : `other:${String(e)}`;
  }
  return undefined;
}

async function asyncCodeOf(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    return e instanceof UrlSafetyError ? e.code : `other:${String(e)}`;
  }
  return undefined;
}

describe("isPublicAddress", () => {
  it.each([
    "127.0.0.1",
    "127.1.2.3",
    "10.0.0.1",
    "172.16.5.4",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:169.254.169.254",
    "224.0.0.1",
    "255.255.255.255",
  ])("blocks %s", (ip) => expect(isPublicAddress(ip)).toBe(false));

  it.each(["93.184.215.14", "8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])("allows %s", (ip) =>
    expect(isPublicAddress(ip)).toBe(true),
  );

  it("rejects non-IPs", () => expect(isPublicAddress("example.com")).toBe(false));
});

describe("normalizeUrl", () => {
  it("adds https and strips www for the domain", () => {
    const { url, domain } = normalizeUrl("  www.Example.com/path#frag ");
    expect(url.href).toBe("https://www.example.com/path");
    expect(domain).toBe("example.com");
  });

  it.each([
    ["http://127.0.0.1", "blocked_ip"],
    ["http://169.254.169.254/latest/meta-data/", "blocked_ip"],
    ["http://2130706433", "blocked_ip"], // decimal 127.0.0.1
    ["http://0x7f.0.0.1", "blocked_ip"], // hex
    ["http://0177.0.0.1", "blocked_ip"], // octal
    ["http://[::1]/", "blocked_ip"],
    ["http://[::ffff:7f00:1]/", "blocked_ip"],
    ["http://10.1.2.3:8080", "blocked_ip"],
    ["http://localhost:3000", "blocked_port"],
    ["http://localhost", "blocked_host"],
    ["http://app.localhost", "blocked_host"],
    ["http://metadata.google.internal", "blocked_host"],
    ["http://printer.local", "blocked_host"],
    ["http://intranet", "blocked_host"],
    ["ftp://example.com", "unsupported_protocol"],
    ["file:///etc/passwd", "unsupported_protocol"],
    ["javascript:alert(1)", "unsupported_protocol"],
    ["http://user:pass@example.com", "credentials_in_url"],
    ["http://example.com:22", "blocked_port"],
    ["https://instagram.com/somebrand", "social_profile"],
    ["https://www.facebook.com/somebrand", "social_profile"],
    ["https://m.facebook.com/somebrand", "social_profile"],
    ["https://www.linkedin.com/in/someone", "social_profile"],
    ["https://tiktok.com/@shop", "social_profile"],
    ["", "invalid_url"],
    ["http://", "invalid_url"],
  ])("%s → %s", (input, code) => expect(codeOf(() => normalizeUrl(input))).toBe(code));

  it("accepts normal sites", () => {
    expect(codeOf(() => normalizeUrl("https://example.com"))).toBeUndefined();
    expect(codeOf(() => normalizeUrl("vizo.qa"))).toBeUndefined();
    expect(codeOf(() => normalizeUrl("https://shop.example.qa:443/ar"))).toBeUndefined();
  });
});

describe("resolvePublic", () => {
  const fake =
    (map: Record<string, string[]>): Resolver =>
    async (host) => {
      const ips = map[host];
      if (!ips) throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
      return ips.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
    };

  it("blocks a hostname that resolves to a private IP", async () => {
    expect(await asyncCodeOf(resolvePublic("evil.test", fake({ "evil.test": ["10.0.0.5"] })))).toBe("blocked_ip");
  });

  it("blocks when any one record is private (mixed records)", async () => {
    expect(
      await asyncCodeOf(resolvePublic("mixed.test", fake({ "mixed.test": ["93.184.215.14", "127.0.0.1"] }))),
    ).toBe("blocked_ip");
  });

  it("blocks the metadata IP via DNS", async () => {
    expect(await asyncCodeOf(resolvePublic("meta.test", fake({ "meta.test": ["169.254.169.254"] })))).toBe(
      "blocked_ip",
    );
  });

  it("reports DNS failures", async () => {
    expect(await asyncCodeOf(resolvePublic("nope.test", fake({})))).toBe("dns_failed");
  });

  it("allows public addresses", async () => {
    const r = await resolvePublic("ok.test", fake({ "ok.test": ["93.184.215.14"] }));
    expect(r[0].address).toBe("93.184.215.14");
  });
});

describe("safeFetchHtml (against a local server)", () => {
  let server: http.Server;
  let port: number;
  let hits: string[] = [];

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits.push(req.url ?? "");
      const p = req.url ?? "/";
      if (p === "/ok") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<html><head><title>Hi</title></head><body>مرحبا</body></html>");
      } else if (p === "/to-private") {
        res.writeHead(302, { location: `http://internal.test:${port}/secret` });
        res.end();
      } else if (p === "/to-metadata") {
        res.writeHead(301, { location: "http://169.254.169.254/latest/meta-data/" });
        res.end();
      } else if (p === "/to-file") {
        res.writeHead(302, { location: "file:///etc/passwd" });
        res.end();
      } else if (p.startsWith("/loop")) {
        const n = Number(p.slice(5) || "0");
        res.writeHead(302, { location: `/loop${n + 1}` });
        res.end();
      } else if (p === "/hop2") {
        res.writeHead(302, { location: "/hop1" });
        res.end();
      } else if (p === "/hop1") {
        res.writeHead(302, { location: "/ok" });
        res.end();
      } else if (p === "/big") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end("<html>" + "a".repeat(5000) + "</html>");
      } else if (p === "/slow") {
        res.writeHead(200, { "content-type": "text/html" });
        res.write("<html>");
        // never finish
      } else if (p === "/pdf") {
        res.writeHead(200, { "content-type": "application/pdf" });
        res.end("%PDF");
      } else if (p === "/404") {
        res.writeHead(404, { "content-type": "text/html" });
        res.end("nope");
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  // "site.test" is our stand-in public site; it lives on 127.0.0.1, so the
  // policy allows exactly that address. "internal.test" maps to 10.0.0.5.
  const resolve: Resolver = async (host) => {
    if (host === "site.test") return [{ address: "127.0.0.1", family: 4 }];
    if (host === "internal.test") return [{ address: "10.0.0.5", family: 4 }];
    throw new Error("ENOTFOUND");
  };
  const isAllowedAddress = (a: string) => a === "127.0.0.1";
  const opts = { resolve, isAllowedAddress, timeoutMs: 2000, allowAnyPort: true };
  const u = (path: string) => {
    const url = new URL(`http://site.test${path}`);
    url.port = String(port);
    return url;
  };

  it("fetches HTML and decodes UTF-8", async () => {
    const page = await safeFetchHtml(u("/ok"), opts);
    expect(page.status).toBe(200);
    expect(page.html).toContain("مرحبا");
    expect(page.redirects).toBe(0);
  });

  it("follows up to 3 redirects", async () => {
    const page = await safeFetchHtml(u("/hop2"), opts);
    expect(page.finalUrl.pathname).toBe("/ok");
    expect(page.redirects).toBe(2);
  });

  it("stops after 3 redirects", async () => {
    expect(await asyncCodeOf(safeFetchHtml(u("/loop"), opts))).toBe("too_many_redirects");
  });

  it("blocks a redirect to a hostname that resolves to a private IP, without connecting", async () => {
    hits = [];
    expect(await asyncCodeOf(safeFetchHtml(u("/to-private"), opts))).toBe("blocked_ip");
    expect(hits).toEqual(["/to-private"]);
  });

  it("blocks a redirect to the cloud metadata IP", async () => {
    expect(await asyncCodeOf(safeFetchHtml(u("/to-metadata"), opts))).toBe("blocked_ip");
  });

  it("blocks a redirect to a non-http scheme", async () => {
    expect(await asyncCodeOf(safeFetchHtml(u("/to-file"), opts))).toBe(
      "unsupported_protocol",
    );
  });

  it("caps the body size", async () => {
    const page = await safeFetchHtml(u("/big"), { ...opts, maxBytes: 1000 });
    expect(page.bytes).toBe(1000);
    expect(page.truncated).toBe(true);
  });

  it("times out on a slow site", async () => {
    expect(await asyncCodeOf(safeFetchHtml(u("/slow"), { ...opts, timeoutMs: 300 }))).toBe(
      "timeout",
    );
  });

  it("rejects non-HTML responses", async () => {
    expect(await asyncCodeOf(safeFetchHtml(u("/pdf"), opts))).toBe("not_html");
  });

  it("reports HTTP errors", async () => {
    expect(await asyncCodeOf(safeFetchHtml(u("/404"), opts))).toBe("http_error");
  });

  it("blocks direct private targets with the default policy", async () => {
    expect(await asyncCodeOf(safeFetchHtml(new URL("http://127.0.0.1/"), { timeoutMs: 1000 }))).toBe("blocked_ip");
    expect(await asyncCodeOf(safeFetchHtml(new URL("http://169.254.169.254/"), { timeoutMs: 1000 }))).toBe(
      "blocked_ip",
    );
  });
});
