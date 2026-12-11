/**
 * Cloudflare Turnstile server-side check (POST siteverify, form-encoded).
 * Without TURNSTILE_SECRET_KEY: skipped in development, refused in production.
 */
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = { ok: true; skipped?: boolean } | { ok: false; reason: string };

export async function verifyTurnstile(
  token: string | null | undefined,
  ip: string | null,
  opts: { secret?: string; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<TurnstileResult> {
  const secret = opts.secret ?? process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return process.env.NODE_ENV === "production" ? { ok: false, reason: "not_configured" } : { ok: true, skipped: true };
  }
  if (!token || token.length > 2048) return { ok: false, reason: "missing-input-response" };

  const form = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") form.set("remoteip", ip);
  try {
    const res = await (opts.fetchImpl ?? fetch)(SITEVERIFY, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
    });
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    return data.success === true ? { ok: true } : { ok: false, reason: (data["error-codes"] ?? ["failed"]).join(",") };
  } catch {
    // Fail closed: an unverifiable request is treated as unverified.
    return { ok: false, reason: "siteverify_unreachable" };
  }
}
