/**
 * HMAC signing for small cookie values (fix unlock, admin session).
 * SESSION_SECRET is required in production; development uses a fixed dev key.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set (at least 32 characters).");
  return "dev-only-session-secret-not-for-production";
}

export function sign(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  // Compare fixed-length digests so neither content nor length leaks through timing.
  const da = createHmac("sha256", "cmp").update(a).digest();
  const db = createHmac("sha256", "cmp").update(b).digest();
  return timingSafeEqual(da, db);
}

export function verify(value: string, signature: string | undefined): boolean {
  return !!signature && safeEqual(sign(value), signature);
}

/** Unlock token for one roast's full fix list; the cookie is scoped to that result page. */
export const UNLOCK_COOKIE = "rms_unlock";
export const unlockToken = (roastId: string) => sign(`unlock:${roastId}`);
export const isUnlocked = (roastId: string, cookie: string | undefined) => verify(`unlock:${roastId}`, cookie);

/** Admin session: "<expiresAtMs>.<signature>". */
export const ADMIN_COOKIE = "rms_admin";
export const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;

export function adminToken(now = Date.now()): string {
  const exp = String(now + ADMIN_SESSION_MS);
  return `${exp}.${sign(`admin:${exp}`)}`;
}

export function isAdminToken(token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !/^\d+$/.test(exp) || Number(exp) < now) return false;
  return verify(`admin:${exp}`, sig);
}

export function checkAdminPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  return safeEqual(input, expected);
}
