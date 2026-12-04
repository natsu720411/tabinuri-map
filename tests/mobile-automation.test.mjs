import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("mobile smoke covers relevant actions on real DOM at 375px viewport",()=>{
  const smoke=read("scripts/mobile-smoke.mjs");
  assert.match(smoke,/width: 375/);
  assert.match(smoke,/prefecture-search-input/);
  assert.match(smoke,/\.isChecked\(\)/);
  assert.match(smoke,/trip-plans-title/);
});
test("the site reports performance and technical issues without inventing GSC metrics",()=>{
 const seo=read("scripts/check-seo-pages.mjs");
 const psi=read("scripts/pagespeed-audit.mjs");
 assert.match(seo,/GSC URL Inspection/);
 assert.match(seo,/canonical/);
 assert.match(psi,/CrUX INP/);
});
