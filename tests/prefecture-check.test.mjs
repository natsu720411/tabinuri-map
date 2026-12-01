import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STORAGE_KEY, LEGACY_KEY, readChecklist, countVisited, saveChecklistVisit } from "../public/prefecture-check-data.mjs";

function fakeStorage(seed = {}, options = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (key) => data.has(key) ? data.get(key) : null,
    setItem(key, value) {
      if (options.failWrites) throw new Error("Storage full");
      data.set(key, String(value));
    },
  };
}

test("all 47 prefectures exist as crawlable, labeled checkboxes", () => {
  const html = readFileSync(new URL("../public/prefecture-check.html", import.meta.url), "utf8");
  const ids = [...html.matchAll(/data-prefecture-id="(\d+)"/g)].map((item) => Number(item[1]));
  assert.deepEqual(ids, Array.from({ length: 47 }, (_, index) => index + 1));
  assert.match(html, /<fieldset[^>]+disabled>/);
  assert.match(html, /<script type="module" src="\/prefecture-check.js">/);
});

test("new visit can be shared with the app storage", () => {
  const storage = fakeStorage();
  const records = saveChecklistVisit(storage, 18, true);
  assert.equal(records[18].visited, true);
  assert.equal(countVisited(readChecklist(storage)), 1);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY))[18].visited, true);
});

test("toggling never removes photos metadata, imported plans, or other prefectures", () => {
  const previous = { 18: { visited: true, memory: "福井の旅", importedTripPlanIds: ["trip-a"], travelLogs: [{ text: "記録" }], favorite: true }, 23: { visited: true, memory: "愛知" } };
  const storage = fakeStorage({ [STORAGE_KEY]: JSON.stringify(previous) });
  const records = saveChecklistVisit(storage, 18, false);
  assert.deepEqual(records[18], { ...previous[18], visited: false });
  assert.deepEqual(records[23], previous[23]);
  assert.equal(countVisited(records), 1);
});

test("legacy visits are preserved if the user first checks from this page", () => {
  const storage = fakeStorage({ [LEGACY_KEY]: JSON.stringify([1, 13, "23", 999]) });
  assert.equal(countVisited(readChecklist(storage)), 3);
  saveChecklistVisit(storage, 18, true);
  const saved = readChecklist(storage);
  for (const id of [1, 13, 18, 23]) assert.equal(saved[id].visited, true);
  assert.equal(countVisited(saved), 4);
});

test("malformed records block writes instead of destroying existing data", () => {
  const bad = "{broken";
  const storage = fakeStorage({ [STORAGE_KEY]: bad });
  assert.throws(() => saveChecklistVisit(storage, 13, true));
  assert.equal(storage.getItem(STORAGE_KEY), bad);
});

test("failed save does not change records; invalid province IDs are rejected", () => {
  const seed = JSON.stringify({ 13: { visited: true } });
  const storage = fakeStorage({ [STORAGE_KEY]: seed }, { failWrites: true });
  assert.throws(() => saveChecklistVisit(storage, 18, true), /Storage full/);
  assert.equal(storage.getItem(STORAGE_KEY), seed);
  assert.throws(() => saveChecklistVisit(storage, 0, true));
  assert.throws(() => saveChecklistVisit(storage, 48, true));
});
