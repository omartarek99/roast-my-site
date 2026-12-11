import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { contextWithIp, formReady } from "./helpers";

/** Dev mode keeps a socket open, so "networkidle" never comes; wait for load and hydration instead. */
async function settle(page: Page) {
  await page.waitForLoadState("load");
  await page.waitForFunction(() => document.querySelectorAll("[data-roast-line] [class*=animate-blink]").length === 0, null, { timeout: 30_000 });
}

/** Only the visible page: Next keeps the previous route mounted but hidden after a client navigation. */
async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
  expect(summary, summary.join("\n")).toEqual([]);
}

for (const path of ["/", "/ar", "/privacy", "/ar/privacy", "/admin"]) {
  test(`no axe violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await settle(page);
    await axe(page);
  });
}

test("no axe violations on a result page (EN and AR)", async ({ browser }) => {
  const ctx = await contextWithIp(browser);
  const page = await ctx.newPage();
  for (const [home, url, submit] of [["/", "https://example.com", "Roast it"], ["/ar", "https://example.net", "حمّصه"]] as const) {
    await page.goto(home);
    await formReady(page);
    await page.locator("#roast-url").fill(url);
    await page.getByRole("button", { name: submit }).click();
    await page.waitForURL(/\/r\/[a-z0-9]+$/, { timeout: 30_000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator("#headline").waitFor();
    await settle(page);
    await axe(page);
  }
  await ctx.close();
});

test("text zoomed to 200% causes no horizontal scrolling", async ({ page }) => {
  for (const path of ["/", "/ar"]) {
    await page.goto(path);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("reduced motion shows roast lines without typing", async ({ browser }) => {
  const ctx = await contextWithIp(browser);
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await formReady(page);
  await page.locator("#roast-url").fill("https://example.com");
  await page.getByRole("button", { name: "Roast it" }).click();
  await page.waitForURL(/\/r\/[a-z0-9]+$/, { timeout: 30_000 });
  const first = page.locator("[data-roast-line]").first();
  const text = await first.textContent();
  await page.waitForTimeout(300);
  expect(await first.textContent()).toBe(text);
  await ctx.close();
});
