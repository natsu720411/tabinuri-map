import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const app = readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("two task-first actions keep the map and planning workflows", () => {
  assert.match(app, /className="intro-primary"[\s\S]*?setView\("plans"\)/);
  assert.match(app, /className="intro-secondary"[\s\S]*?setQuickCheckMode\(true\)/);
  assert.match(app, /href="\/prefecture-check.html"/);
  assert.match(app, /href="\/how-to-use.html"/);
});

test("interactive map appears before secondary site information", () => {
  const positions = ['<section className="intro"', '<section className="progress-card"', '<section className="map-card"', '<section className="home-record-stats"', '<section className="home-share-card"'].map(marker => app.indexOf(marker));
  assert.ok(positions.every(index => index !== -1));
  assert.ok(positions.every((index,i) => i === 0 || positions[i-1] < index), JSON.stringify(positions));
});

test("journey guide explains two genuinely different routes", () => {
  assert.match(app, /id="past-trips-title"/);
  assert.match(app, /id="future-trips-title"/);
  assert.match(app, /都道府県チェックを始める/);
  assert.match(app, /旅行計画を作る/);
  assert.match(app, /訪問日・写真・思い出/);
});

test("responsive task cards and reduced-motion support exist", () => {
  assert.match(css, /\.home-journey-grid\s*\{[^}]*grid-template-columns: repeat\(2/);
  assert.match(css, /@media \(max-width: 600px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
