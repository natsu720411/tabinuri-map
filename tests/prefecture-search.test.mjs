import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matchesPrefectureQuery } from "../public/prefecture-search.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("prefecture search accepts partial names and full-width input", () => {
  assert.equal(matchesPrefectureQuery("福井県", "福井"), true);
  assert.equal(matchesPrefectureQuery("愛知県", "  愛 知 "), true);
  assert.equal(matchesPrefectureQuery("北海道", "東京"), false);
  assert.equal(matchesPrefectureQuery("東京都", ""), true);
});

test("search only changes list visibility and never touches saved travel data", () => {
  const js = read("public/prefecture-check.js");
  const html = read("public/prefecture-check.html");
  assert.match(js, /matchesPrefectureQuery/);
  assert.match(js, /row.hidden = !visible/);
  assert.match(js, /region.hidden = regionMatches === 0/);
  assert.match(html, /id="prefecture-search-input"/);
  assert.equal([...html.matchAll(/data-prefecture-id="\d+"/g)].length, 47);
  assert.ok(js.includes("saveChecklistVisit(window.localStorage"));
});

test("SEO pages serve separate actions without duplicating the same tool", () => {
  const challenge = read("public/47-prefectures.html");
  const guide = read("public/japan-map.html");
  const checklist = read("public/prefecture-check.html");
  assert.ok(challenge.includes('href="/prefecture-check.html"'));
  assert.ok(guide.includes('href="/?start=check&from=japan_map"'));
  assert.ok(checklist.includes('id="prefecture-fields"'));
  const titles = [challenge, guide, checklist].map(text => text.match(/<title>([^<]+)<\/title>/)?.[1]);
  assert.equal(new Set(titles).size, 3);
});
