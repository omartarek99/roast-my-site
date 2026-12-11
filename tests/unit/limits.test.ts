import { afterEach, describe, expect, it, vi } from "vitest";
import { cacheKey, checkRoastLimits, clientIp, ipKey, memoryLimits, MemoryKv } from "@/lib/limits";
import { verifyTurnstile } from "@/lib/turnstile";

describe("roast limits (acceptance test 4)", () => {
  it("allows 3 roasts an hour per IP; the 4th is refused with a retry time", async () => {
    let now = 1_800_000_000_000;
    const l = memoryLimits(() => now);
    for (let i = 0; i < 3; i++) expect(await checkRoastLimits(l, "203.0.113.7", now)).toEqual({ ok: true });
    const fourth = await checkRoastLimits(l, "203.0.113.7", now);
    expect(fourth).toMatchObject({ ok: false, code: "rate_hour" });
    expect(fourth.ok === false && fourth.retryAfterSec).toBe(3600);
    // another visitor is unaffected
    expect(await checkRoastLimits(l, "198.51.100.9", now)).toEqual({ ok: true });
    // an hour later the first visitor can roast again
    now += 60 * 60 * 1000 + 1;
    expect(await checkRoastLimits(l, "203.0.113.7", now)).toEqual({ ok: true });
  });

  it("caps a visitor at 10 a day", async () => {
    let now = 1_800_000_000_000;
    const l = memoryLimits(() => now);
    let refused = 0;
    for (let hour = 0; hour < 5; hour++) {
      for (let i = 0; i < 3; i++) if (!(await checkRoastLimits(l, "203.0.113.7", now)).ok) refused++;
      now += 60 * 60 * 1000 + 1;
    }
    expect(refused).toBe(5);
    expect(await checkRoastLimits(l, "203.0.113.7", now)).toMatchObject({ ok: false, code: "rate_day" });
  });

  describe("global daily cap", () => {
    afterEach(() => vi.unstubAllEnvs());
    it("refuses everyone once MAX_DAILY_ROASTS is reached", async () => {
      vi.stubEnv("MAX_DAILY_ROASTS", "2");
      const l = memoryLimits(() => 0);
      expect((await checkRoastLimits(l, "a", 0)).ok).toBe(true);
      expect((await checkRoastLimits(l, "b", 0)).ok).toBe(true);
      expect(await checkRoastLimits(l, "c", 0)).toMatchObject({ ok: false, code: "daily_cap" });
    });
    it("isn't used up by visitors who are already over their own limit", async () => {
      vi.stubEnv("MAX_DAILY_ROASTS", "3");
      const l = memoryLimits(() => 0);
      for (let i = 0; i < 6; i++) await checkRoastLimits(l, "busy", 0);
      expect((await checkRoastLimits(l, "someone-else", 0)).ok).toBe(false); // busy used 3 of 3
      vi.stubEnv("MAX_DAILY_ROASTS", "4");
      const l2 = memoryLimits(() => 0);
      for (let i = 0; i < 6; i++) await checkRoastLimits(l2, "busy", 0);
      expect((await checkRoastLimits(l2, "someone-else", 0)).ok).toBe(true);
    });
  });
});

describe("keys", () => {
  it("hashes IPs and never contains them", () => {
    const k = ipKey("203.0.113.7");
    expect(k).not.toContain("203");
    expect(k).toBe(ipKey("203.0.113.7"));
    expect(k).not.toBe(ipKey("203.0.113.8"));
  });
  it("reads the first forwarded IP", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.9" }))).toBe("198.51.100.9");
    expect(clientIp(new Headers())).toBe("unknown");
  });
  it("cache keys separate language and tone", () => {
    const u = "https://shop.example/";
    expect(cacheKey(u, "en", "spicy")).not.toBe(cacheKey(u, "ar", "spicy"));
    expect(cacheKey(u, "en", "spicy")).not.toBe(cacheKey(u, "en", "brutal"));
    expect(cacheKey(u, "en", "spicy")).toBe(cacheKey(u, "en", "spicy"));
  });
  it("memory cache entries expire", async () => {
    let now = 0;
    const kv = new MemoryKv(() => now);
    await kv.set("k", "v", 10);
    expect(await kv.get("k")).toBe("v");
    now = 10_001;
    expect(await kv.get("k")).toBeNull();
  });
});

describe("Turnstile verification", () => {
  afterEach(() => vi.unstubAllEnvs());
  const reply = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body)));

  it("posts the token form-encoded and accepts success", async () => {
    const f = reply({ success: true });
    expect(await verifyTurnstile("tok", "203.0.113.7", { secret: "s", fetchImpl: f as unknown as typeof fetch })).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const form = init.body as URLSearchParams;
    expect([form.get("secret"), form.get("response"), form.get("remoteip")]).toEqual(["s", "tok", "203.0.113.7"]);
  });
  it("rejects failures, missing tokens and network errors", async () => {
    const f = reply({ success: false, "error-codes": ["timeout-or-duplicate"] });
    expect(await verifyTurnstile("tok", null, { secret: "s", fetchImpl: f as unknown as typeof fetch })).toEqual({ ok: false, reason: "timeout-or-duplicate" });
    expect(await verifyTurnstile("", null, { secret: "s" })).toMatchObject({ ok: false });
    const broken = vi.fn(async () => {
      throw new Error("down");
    });
    expect(await verifyTurnstile("tok", null, { secret: "s", fetchImpl: broken as unknown as typeof fetch })).toEqual({ ok: false, reason: "siteverify_unreachable" });
  });
  it("is skipped without a secret in development but refused in production", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(await verifyTurnstile(undefined, null)).toEqual({ ok: true, skipped: true });
    vi.stubEnv("NODE_ENV", "production");
    expect(await verifyTurnstile(undefined, null)).toEqual({ ok: false, reason: "not_configured" });
  });
});
