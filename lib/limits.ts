/**
 * Abuse limits and the 24 h roast cache.
 * - Production: Upstash Redis (UPSTASH_REDIS_REST_URL / _TOKEN). Missing config fails closed.
 * - Development without Upstash: in-memory versions with the same rules.
 * IPs are never stored as-is: keys use an HMAC of the IP, and Redis keys expire.
 */
import { createHash, createHmac } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export interface LimitResult {
  success: boolean;
  /** Unix ms when the window resets (approximate for sliding windows). */
  reset: number;
}

export interface Limiter {
  limit(key: string): Promise<LimitResult>;
}

export interface Kv {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}

type Window = { tokens: number; seconds: number };

export const RULES = {
  roastHour: { tokens: 3, seconds: 60 * 60 },
  roastDay: { tokens: 10, seconds: 24 * 60 * 60 },
  lead: { tokens: 5, seconds: 60 * 60 },
  adminLogin: { tokens: 5, seconds: 15 * 60 },
} satisfies Record<string, Window>;

export const CACHE_TTL_SECONDS = 24 * 60 * 60;

export function maxDailyRoasts(): number {
  const n = Number(process.env.MAX_DAILY_ROASTS ?? 200);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 200;
}

/** Fixed-window counter in memory. Development and tests only. */
export class MemoryLimiter implements Limiter {
  private readonly hits = new Map<string, { count: number; reset: number }>();
  constructor(
    private readonly rule: Window,
    private readonly now: () => number = Date.now,
  ) {}

  async limit(key: string): Promise<LimitResult> {
    const t = this.now();
    let entry = this.hits.get(key);
    if (!entry || entry.reset <= t) {
      entry = { count: 0, reset: t + this.rule.seconds * 1000 };
      this.hits.set(key, entry);
    }
    entry.count++;
    return { success: entry.count <= this.rule.tokens, reset: entry.reset };
  }
}

export class MemoryKv implements Kv {
  private readonly data = new Map<string, { value: string; expires: number }>();
  constructor(private readonly now: () => number = Date.now) {}
  async get(key: string) {
    const e = this.data.get(key);
    if (!e || e.expires <= this.now()) return null;
    return e.value;
  }
  async set(key: string, value: string, ttlSeconds: number) {
    this.data.set(key, { value, expires: this.now() + ttlSeconds * 1000 });
  }
}

export interface Limits {
  roastHour: Limiter;
  roastDay: Limiter;
  roastGlobal: Limiter;
  lead: Limiter;
  adminLogin: Limiter;
  kv: Kv;
}

export class LimitsUnavailableError extends Error {}

function upstashLimits(redis: Redis): Limits {
  const make = (name: string, rule: Window, kind: "sliding" | "fixed" = "sliding") =>
    new Ratelimit({
      redis,
      prefix: `rms:rl:${name}`,
      limiter: kind === "sliding" ? Ratelimit.slidingWindow(rule.tokens, `${rule.seconds} s`) : Ratelimit.fixedWindow(rule.tokens, `${rule.seconds} s`),
    });
  return {
    roastHour: make("roast-h", RULES.roastHour),
    roastDay: make("roast-d", RULES.roastDay),
    roastGlobal: make("roast-global", { tokens: maxDailyRoasts(), seconds: 24 * 60 * 60 }, "fixed"),
    lead: make("lead", RULES.lead),
    adminLogin: make("admin", RULES.adminLogin),
    kv: {
      get: async (key) => {
        const v = await redis.get<string>(key);
        return v == null ? null : String(v);
      },
      set: async (key, value, ttlSeconds) => {
        await redis.set(key, value, { ex: ttlSeconds });
      },
    },
  };
}

export function memoryLimits(now: () => number = Date.now): Limits {
  return {
    roastHour: new MemoryLimiter(RULES.roastHour, now),
    roastDay: new MemoryLimiter(RULES.roastDay, now),
    roastGlobal: new MemoryLimiter({ tokens: maxDailyRoasts(), seconds: 24 * 60 * 60 }, now),
    lead: new MemoryLimiter(RULES.lead, now),
    adminLogin: new MemoryLimiter(RULES.adminLogin, now),
    kv: new MemoryKv(now),
  };
}

let limits: Limits | null = null;
export function getLimits(): Limits {
  if (limits) return limits;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    limits = upstashLimits(new Redis({ url, token }));
  } else if (process.env.NODE_ENV === "production") {
    // Fail closed: without shared limits, roasts could be run up without bound.
    throw new LimitsUnavailableError("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set.");
  } else {
    limits = memoryLimits();
  }
  return limits;
}

/** The client IP as Vercel reports it. Only ever used hashed. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || "unknown";
}

export function ipKey(ip: string): string {
  const secret = process.env.SESSION_SECRET || "dev-only-session-secret-not-for-production";
  return createHmac("sha256", secret).update(`ip:${ip}`).digest("base64url").slice(0, 22);
}

export function cacheKey(normalizedUrl: string, lang: string, tone: string): string {
  return `rms:cache:${createHash("sha256").update(normalizedUrl).digest("base64url").slice(0, 32)}:${lang}:${tone}`;
}

export type RoastGate = { ok: true } | { ok: false; code: "rate_hour" | "rate_day" | "daily_cap"; retryAfterSec: number };

/** Per-IP limits first (so a limited visitor doesn't use up the global budget), then the global daily cap. */
export async function checkRoastLimits(l: Limits, ip: string, now = Date.now()): Promise<RoastGate> {
  const key = ipKey(ip);
  const retry = (reset: number) => Math.max(60, Math.ceil((reset - now) / 1000));
  const hour = await l.roastHour.limit(key);
  if (!hour.success) return { ok: false, code: "rate_hour", retryAfterSec: retry(hour.reset) };
  const day = await l.roastDay.limit(key);
  if (!day.success) return { ok: false, code: "rate_day", retryAfterSec: retry(day.reset) };
  const global = await l.roastGlobal.limit("global");
  if (!global.success) return { ok: false, code: "daily_cap", retryAfterSec: retry(global.reset) };
  return { ok: true };
}
