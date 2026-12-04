import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("home load defers planner, shared trips and data management chunks", () => {
 const app=read("src/main.jsx"),plans=read("src/TripPlans.jsx");
 for(const file of ["TripPlans.jsx","SharedTrip.jsx","DataBackup.jsx"]) assert.ok(app.includes('import("./'+file+'")'),file);
 for(const file of ["TripAI.jsx","TravelMode.jsx"]) assert.ok(plans.includes('import("./'+file+'")'),file);
 assert.ok(app.includes("React.Suspense"));
 assert.ok(plans.includes("React.Suspense"));
});

test("all 5 photo index views use revocable cover URLs", () => {
 const app=read("src/main.jsx");
 assert.equal([...app.matchAll(/const covers = usePrefectureCovers\(entries,/g)].length,5);
 assert.ok(app.includes("generated.forEach(url => URL.revokeObjectURL(url))"));
 assert.ok(app.includes("return () => URL.revokeObjectURL(created)"));
 assert.ok(!app.includes("URL.createObjectURL(photo.blob)"));
 assert.ok(!app.includes("URL.createObjectURL(preview.blob)"));
});

test("the original backup and sharing workflows still mount", () => {
 const app=read("src/main.jsx");
 assert.ok(app.includes("onRestored={() => { setVisits(readVisits());"));
 assert.ok(app.includes("setVisitGoal(VISIT_GOALS.includes(saved) ? saved : 47)"));
 assert.ok(app.includes("new URLSearchParams(location.search).has(\"shared-trip\")"));
 assert.ok(app.includes('createRoot(document.getElementById("root"))'));
 const plans=read("src/TripPlans.jsx");
 assert.ok(plans.includes("persistTravelPlan"));
 assert.ok(app.includes("<TripPlans onImport={importTrip}"));
});

test("mobile checklist can search without replacing existing visit checkboxes", () => {
 const html=read("public/prefecture-check.html"), css=read("src/style.css");
 assert.ok(html.includes('type="search"'));
 assert.ok(html.includes('aria-controls="prefecture-fields"'));
 assert.equal([...html.matchAll(/data-prefecture-id="\d+"/g)].length,47);
 assert.ok(css.includes("@media (max-width: 600px)"));
});
