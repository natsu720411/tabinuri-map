import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const guide = readFileSync(new URL("../public/how-to-use.html", import.meta.url), "utf8");
const checklist = readFileSync(new URL("../public/prefecture-check.html", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("guide offers two live workflow routes", () => {
  assert.ok(guide.includes('href="/prefecture-check.html"'));
  assert.ok(guide.includes('href="/?start=plan&amp;from=how_to_use"'));
  assert.ok(guide.includes('class="guide-choice-grid"'));
});

test("guide table of contents has real section targets", () => {
  const toc = guide.match(/<nav class="guide-toc"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(toc);
  const targets = [...toc.matchAll(/href="#([^"]+)"/g)].map(x => x[1]);
  assert.equal(targets.length, 7);
  for (const id of targets) assert.ok(guide.includes('id="' + id + '"'), id);
});

test("47-prefecture page has working jump anchors and unchanged inputs", () => {
  const nav = checklist.match(/<nav class="region-jumps"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(nav);
  const targets = [...nav.matchAll(/href="#([^"]+)"/g)].map(x => x[1]);
  assert.equal(targets.length, 7);
  for (const id of targets) assert.ok(checklist.includes('id="' + id + '"'), id);
  assert.equal([...checklist.matchAll(/data-prefecture-id="\d+"/g)].length, 47);
  assert.ok(checklist.includes('id="prefecture-fields"'));
});

test("photos in long lists decode and load lazily", () => {
  assert.equal([...main.matchAll(/<img loading="lazy" decoding="async" src=\{covers\[id\]\}/g)].length, 5);
});

test("offscreen guide optimization preserves all controls and site routes", () => {
  assert.ok(styles.includes('content-visibility: auto;'));
  assert.ok(styles.includes('contain-intrinsic-size: auto 560px;'));
  assert.ok(main.includes('className="intro-primary"'));
  assert.ok(main.includes('className="intro-secondary"'));
});
