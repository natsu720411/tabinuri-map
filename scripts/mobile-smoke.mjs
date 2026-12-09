import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = "http://127.0.0.1:4173";
const browser = await chromium.launch({headless:true, channel:"chrome"});
const context = await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const page = await context.newPage();
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
try {
  let started=false;
  for (let n=0;n<25;n++) {
    try { const response=await page.goto(base+"/",{waitUntil:"domcontentloaded",timeout:4500});if(response?.ok()){started=true;break;} } catch {}
    await page.waitForTimeout(400);
  }
  assert.ok(started,"Vite preview failed");
  await page.locator("#v2-prefecture-fields:not([disabled])").waitFor({timeout:22000});
  assert.equal(await page.locator('input[data-prefecture-id]').count(),47);
  assert.equal(await page.locator("#v2-visited-count").innerText(),"0");
  await page.locator('#v2-prefecture-search').fill('福井');
  assert.ok(await page.locator('input[data-prefecture-id="18"]').isVisible());
  assert.ok(!await page.locator('input[data-prefecture-id="23"]').isVisible());
  await page.locator('#v2-prefecture-search').fill('');
  await page.locator('input[data-prefecture-id="18"]').check();
  assert.equal(await page.locator("#v2-visited-count").innerText(),"1");
  assert.equal(await page.locator('[data-prefecture-id="18"].v2-map-shape').getAttribute("aria-pressed"),"true");
  await page.reload();
  await page.locator("#v2-prefecture-fields:not([disabled])").waitFor({timeout:15000});
  assert.ok(await page.locator('input[data-prefecture-id="18"]').isChecked());
  await page.goto(base+"/prefecture-check.html");
  await page.locator("#prefecture-fields:not([disabled])").waitFor({timeout:15000});
  assert.ok(await page.locator('input[data-prefecture-id="18"]').isChecked());
  await page.locator("#prefecture-search-input").fill("愛知");
  assert.ok(await page.locator('input[data-prefecture-id="23"]').isVisible());
  await page.locator("#prefecture-search-clear").click();
  await page.locator('input[data-prefecture-id="23"]').check();
  await page.goto(base+"/");
  await page.locator("#v2-prefecture-fields:not([disabled])").waitFor({timeout:15000});
  assert.equal(await page.locator("#v2-visited-count").innerText(),"2");
  // Verify map zoom and a real downloaded PNG image in the disposable browser.
  await page.locator("#v2-map-zoom-in").click();
  assert.equal(await page.locator("#v2-map-zoom-status").innerText(),"125%");
  await page.locator("#v2-map-zoom-out").click();
  assert.equal(await page.locator("#v2-map-zoom-status").innerText(),"100%");
  const downloadPromise=page.waitForEvent("download");
  await page.locator("#v2-map-download").click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),"tabizucho-my-japan-map.png");
  const {readFile}=await import("node:fs/promises");
  const png=await readFile(await download.path());
  assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
  await page.locator("#v2-backup-cta").click();
  await page.locator("#data-backup-title").waitFor({state:"visible",timeout:15000});
  await page.goto(base+"/");
  await page.locator("#v2-prefecture-fields:not([disabled])").waitFor({timeout:15000});
  for (const width of [320,375,768]) {
    await page.setViewportSize({width,height:812});
    const fullWidth=await page.evaluate(()=>document.documentElement.scrollWidth);
    assert.ok(fullWidth<=width+3,"horizontal overflow at width "+width+": "+fullWidth);
    const bounds=await page.locator(".v2-primary").boundingBox();
    assert.ok(bounds && bounds.x>=-1 && bounds.x+bounds.width<=width+1,"main action outside viewport "+width);
  }
  await page.setViewportSize({width:375,height:812});
  await page.locator('a[href="/app.html?start=plan"]').first().click();
  await page.locator("#trip-plans-title").waitFor({state:"visible",timeout:20000});
  await page.goto(base+"/?start=plan");
  await page.waitForURL(/\/app\.html\?start=plan/,{timeout:10000});
  await page.locator("#trip-plans-title").waitFor({state:"visible",timeout:20000});
  await page.goto(base+"/");
  await page.locator('a[href="/demo.html"]').first().click();
  await page.locator("#demo-count").waitFor({state:"visible"});
  assert.ok((await page.locator("#demo-count").innerText()).includes("4 / 47"));
  const beforeKeys=await page.evaluate(()=>Object.keys(localStorage));
  await page.locator('input[data-id="1"]').check();
  assert.ok((await page.locator("#demo-count").innerText()).includes("5 / 47"));
  assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),beforeKeys);
  await page.reload();
  assert.ok((await page.locator("#demo-count").innerText()).includes("4 / 47"));
  // A newly installed PWA must reload the map when the network is unavailable.
  await page.goto(base+"/");
  await page.locator("#v2-prefecture-fields:not([disabled])").waitFor({timeout:15000});
  await page.evaluate(async()=>navigator.serviceWorker?.ready);
  await context.setOffline(true);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#v2-prefecture-fields:not([disabled])").waitFor({timeout:15000});
  assert.equal(await page.locator("#v2-visited-count").innerText(),"2");
  await context.setOffline(false);
  assert.deepEqual(errors,[]);
  console.log("Mobile browser smoke passed: lightweight map-first homepage, shared checklist, legacy plan link, old deep link and demo.");
} catch(error) {
 await page.screenshot({path:"/tmp/tabizucho-mobile-failure.png",fullPage:true}).catch(()=>{});
 throw error;
} finally {await browser.close();}
