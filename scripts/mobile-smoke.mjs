import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = "http://127.0.0.1:4173";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));

try {
  let ready = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const response = await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 3500 });
      if (response?.ok()) { ready = true; break; }
    } catch {}
    await page.waitForTimeout(300);
  }
  assert.ok(ready, "Vite preview server did not start");
  await page.locator(".intro-primary").waitFor({ state: "visible", timeout: 20000 });
  const rect = await page.locator(".intro-primary").boundingBox();
  assert.ok(rect && rect.x >= -1 && rect.x + rect.width <= 376, "Home action leaves the mobile viewport");
  await page.locator(".intro-primary").click();
  await page.locator("#trip-plans-title").waitFor({ state: "visible", timeout: 20000 });
  await page.goto(base + "/prefecture-check.html");
  await page.locator("#prefecture-fields:not([disabled])").waitFor({ timeout: 15000 });
  assert.equal(await page.locator("input[data-prefecture-id]").count(), 47);
  await page.locator("#prefecture-search-input").fill("福井");
  assert.ok(await page.locator('input[data-prefecture-id="18"]').isVisible());
  assert.ok(!await page.locator('input[data-prefecture-id="23"]').isVisible());
  await page.locator("#prefecture-search-clear").click();
  assert.ok(await page.locator('input[data-prefecture-id="23"]').isVisible());
  await page.locator('input[data-prefecture-id="18"]').check();
  await page.getByText("1 / 47県", { exact: false }).first().waitFor({ timeout: 8000 });
  await page.reload();
  await page.locator("#prefecture-fields:not([disabled])").waitFor({ timeout: 15000 });
  assert.ok(await page.locator('input[data-prefecture-id="18"]').isChecked(), "Saved visit did not persist");
  await page.goto(base + "/");
  await page.locator(".intro-primary").waitFor({ state: "visible", timeout: 15000 });
  const current = await page.locator(".progress-total").innerText();
  assert.ok(current.includes("1"), "Visit count did not synchronize with the map");
  assert.deepEqual(errors, [], "Browser runtime errors were detected");
  console.log("Mobile browser smoke passed: home, planning, filtered checklist, persistence, and map.");
} catch (error) {
  await page.screenshot({ path: "/tmp/tabizucho-mobile-failure.png", fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
