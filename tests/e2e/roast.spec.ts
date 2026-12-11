import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { contextWithIp, formReady, freshIp, roastApi } from "./helpers";

test("roast example.com end to end: score, roasts, fixes, share link, unlock, admin lead, WhatsApp CTA", async ({ browser }) => {
  const ctx = await contextWithIp(browser);
  const page = await ctx.newPage();
  await page.goto("/");
  await formReady(page);
  await page.getByLabel("Website address").fill("https://example.com");
  await page.getByText("Brutal", { exact: false }).first().click();
  // A cached roast may answer instantly; a fresh one streams terminal lines first.
  const started = Date.now();
  await page.getByRole("button", { name: "Roast it" }).click();
  await page.waitForURL(/\/r\/[a-z0-9]+$/, { timeout: 30_000 });
  expect(Date.now() - started).toBeLessThan(30_000);

  await expect(page.locator("#headline")).toBeVisible();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow", /^\d+$/);
  const roastLines = page.locator("[data-roast-line]");
  await expect(roastLines.first()).toBeVisible();
  expect(await roastLines.count()).toBeGreaterThanOrEqual(5);
  await expect(page.locator("[data-fix]").first()).toBeVisible();

  const id = page.url().split("/r/")[1];
  // Share link to the result page.
  const share = await page.locator('a[href^="https://wa.me/?text="]').getAttribute("href");
  expect(decodeURIComponent(share ?? "")).toContain(`/r/${id}`);

  // Vizo CTA: wa.me with the URL and score pre-filled.
  const score = await page.getByRole("meter").getAttribute("aria-valuenow");
  const cta = page.locator('a[href^="https://wa.me/97400000000"]');
  const href = decodeURIComponent((await cta.getAttribute("href")) ?? "");
  expect(href).toContain("example.com");
  expect(href).toContain(`${score}`);

  // Unlock the fix list with an email (contact opt-in stays unticked by default).
  await expect(page.locator('input[name="contactOptIn"]')).not.toBeChecked();
  const email = `e2e-${randomUUID().slice(0, 8)}@example.com`;
  await formReady(page);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Unlock all fixes" }).click();
  await expect(page.getByText("Unlocked. Here is the full list.")).toBeVisible();

  // The lead shows up in admin.
  await page.goto("/admin");
  await page.getByLabel(/password/i).fill("e2e-admin-password");
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await expect(page.getByRole("cell", { name: email })).toBeVisible();
  await ctx.close();
});

test("Arabic page is RTL and roasts in Arabic", async ({ browser }) => {
  const ctx = await contextWithIp(browser);
  const page = await ctx.newPage();
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await page.locator("#roast-url").fill("https://example.org");
  await page.getByRole("button", { name: "حمّصه" }).click();
  await page.waitForURL(/\/r\/[a-z0-9]+$/, { timeout: 30_000 });
  await expect(page.locator('[dir="rtl"][lang="ar"]').first()).toBeVisible();
  await ctx.close();
});

test.describe("blocks unsafe targets", () => {
  for (const url of ["http://127.0.0.1", "http://169.254.169.254/latest/meta-data/", "http://localhost:3300", "http://[::1]/"]) {
    test(url, async ({ request }) => {
      const res = await roastApi(request, { url });
      expect(res.status()).toBe(400);
    });
  }
});

test("rejects a roast without a Turnstile token", async ({ request }) => {
  const res = await request.post("/api/roast", {
    data: { url: "https://example.com", lang: "en", tone: "mild" },
    headers: { "x-forwarded-for": freshIp() },
  });
  expect(res.status()).toBe(403);
});

test("4th new roast within an hour from one IP gets the friendly limit", async ({ request }) => {
  const ip = freshIp();
  // Cache hits don't count, so use distinct (re-roast) requests that skip the cache.
  for (const url of ["https://example.com", "https://example.org", "https://example.net"]) {
    const res = await roastApi(request, { url, previousRoastId: "aaaaaaaa" }, ip);
    expect(res.status(), url).toBe(200);
    await res.body();
  }
  const fourth = await roastApi(request, { url: "https://www.iana.org", previousRoastId: "aaaaaaaa" }, ip);
  expect(fourth.status()).toBe(429);
  const body = await fourth.json();
  expect(body.error).toBe("rate_hour");
  expect(body.retryAfterSec).toBeGreaterThan(0);
});
