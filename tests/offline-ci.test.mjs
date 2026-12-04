import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../"+path, import.meta.url), "utf8");
test("offline pages never replace uncached guide routes with the homepage", () => {
  const sw=read("public/sw.js");
  assert.ok(sw.includes('url.pathname === "/" && !url.search'));
  assert.ok(sw.includes('caches.match("/offline.html")'));
  assert.ok(!sw.includes('if (request.mode === "navigate") return caches.match("/")'));
  assert.ok(sw.includes("url.searchParams.has(\"shared-trip\")"));
});
test("offline guidance is noindexed and does not claim data synchronization", () => {
  const html=read("public/offline.html");
  assert.match(html,/noindex,nofollow/);
  assert.match(html,/ブラウザに残っています/);
  assert.match(html,/href="\/"/);
});
test("automatic regression and scheduled performance audits are configured", () => {
  const yml=read(".github/workflows/site-integrity.yml");
  assert.match(yml,/pull_request:/);
  assert.match(yml,/npm run build/);
  const pkg=read("package.json");
  assert.match(pkg,/tests\/trip-\*\.test\.mjs/);
  assert.match(yml,/pagespeed-audit\.mjs/);
});
