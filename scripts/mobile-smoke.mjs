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
  // Verify the redesigned UI at a smaller phone width and a compact tablet width.
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 812 });
    await page.locator(".intro-primary").waitFor({state:"visible"});
    const bounds=await page.locator(".intro-primary").boundingBox();
    assert.ok(bounds && bounds.x >= -1 && bounds.x + bounds.width <= width + 1, "CTA overflow at " + width);
    const fullWidth=await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(fullWidth <= width + 3, "Horizontal page overflow at " + width);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator(".intro-fast-links a[href='/demo.html']").click();
  await page.locator("#demo-count").waitFor({state:"visible"});
  assert.ok((await page.locator("#demo-count").innerText()).includes("4 / 47"));
  const demoStorage=await page.evaluate(()=>Object.keys(localStorage));
  await page.locator('input[data-id="1"]').check();
  assert.ok((await page.locator("#demo-count").innerText()).includes("5 / 47"));
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),demoStorage,"Demo must not alter stored browser records");
  await page.reload();
  assert.ok((await page.locator("#demo-count").innerText()).includes("4 / 47"));
  await page.goto(base + "/");
  await page.locator(".achievement-share").waitFor({state:"visible"});
  assert.deepEqual(errors, [], "Browser runtime errors were detected");
  console.log("Mobile browser smoke passed: home, planning, filtered checklist, persistence, and map.");
} catch (error) {
  await page.screenshot({ path: "/tmp/tabizucho-mobile-failure.png", fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
