import { randomInt } from "node:crypto";
import type { APIRequestContext, Browser, BrowserContext } from "@playwright/test";

export const TURNSTILE_DUMMY = "XXXX.DUMMY.TOKEN.XXXX";

/** A fresh client IP per test, so per-IP limits don't leak between tests. */
export function freshIp(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

export async function contextWithIp(browser: Browser, ip = freshIp()): Promise<BrowserContext> {
  return browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
}

export async function roastApi(request: APIRequestContext, body: Record<string, unknown>, ip = freshIp()) {
  return request.post("/api/roast", {
    data: { lang: "en", tone: "spicy", turnstileToken: TURNSTILE_DUMMY, ...body },
    headers: { "x-forwarded-for": ip },
  });
}

/** The form is hydrated once Turnstile has issued its (test) token. */
export async function formReady(page: import("@playwright/test").Page): Promise<void> {
  await page.waitForFunction(() => (document.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')?.value ?? "") !== "", null, {
    timeout: 20_000,
  });
}
