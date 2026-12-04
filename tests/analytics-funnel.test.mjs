import {test} from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const r=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("GA4 calls are limited to safe fields and do not break site when telemetry fails",()=>{
 const js=r("src/analytics.js");
 assert.match(js,/SAFE_KEYS = new Set\(\["source", "action", "result"\]\)/);
 assert.match(js,/try \{ window.gtag\("event", name, safe\); \} catch/);
 const app=r("src/main.jsx");assert.match(app,/app_tab_view/);assert.match(app,/demo_opened/);
 const checklist=r("public/prefecture-check.js");assert.match(checklist,/prefecture_search_used/);
 assert.ok(!checklist.includes("gtag?.(\"event\", \"prefecture_search_used\", {query"));
});
test("GSC instruction separates indexing from HTTP crawlability",()=>{
 const doc=r("docs/seo-gsc-triage.md");assert.match(doc,/0表示からクロール失敗と決めつけない/);
 assert.match(doc,/Googleが選択した正規URL/);
});
