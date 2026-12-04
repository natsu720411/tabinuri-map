import { test } from "node:test";
import assert from "node:assert/strict";
import { VISIT_GOALS, goalProgress, suggestDestinations } from "../src/travelGoals.mjs";
const prefectures = [{id:1,name:"北海道"},{id:2,name:"青森県"},{id:3,name:"岩手県"},{id:24,name:"三重県"},{id:25,name:"滋賀県"}];
const regions = [["北海道",[1]],["東北",[2,3]],["近畿",[24,25]]];
test("safe travel goal progression and milestone completion", () => {
  assert.deepEqual(VISIT_GOALS,[5,10,20,30,47]);
  assert.deepEqual(goalProgress(7,10),{target:10,current:7,remaining:3,percent:70,achieved:false});
  assert.equal(goalProgress(10,5).achieved,true);
  assert.equal(goalProgress(100,47).percent,100);
  assert.equal(goalProgress(-2,13).target,47);
});
test("never recommends a visited prefecture; flags one-remaining regions", () => {
  const results=suggestDestinations(prefectures,[2,24],regions,[],3);
  assert.ok(results.every(x=>![2,24].includes(x.id)));
  assert.ok(results.some(x=>x.id===3&&x.remainingInRegion===1));
  assert.ok(results.some(x=>x.id===25&&x.remainingInRegion===1));
  assert.equal(suggestDestinations(prefectures,[1,2,3,24,25],regions).length,0);
});
test("wishlisted missing prefecture takes precedence without duplicating locations", () => {
  const items=suggestDestinations(prefectures,[],regions,[3],3);
  assert.equal(items[0].id,3);
  assert.equal(new Set(items.map(x=>x.id)).size,items.length);
});
test("onboarding and suggestions retain the existing React navigation workflow", async () => {
  const {readFileSync}=await import("node:fs");
  const text=readFileSync(new URL("../src/main.jsx",import.meta.url),"utf8");
  assert.match(text,/setRequestedPrefectureId\(candidate.id\)/);
  assert.match(text,/setView\("plans"\)/);
  assert.match(text,/className="home-onboarding-steps"/);
  assert.match(text,/VISIT_GOAL_KEY/);
  assert.match(text,/"近畿", \[24, 25, 26, 27, 28, 29, 30\]/);
});
