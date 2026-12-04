import {test} from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const get=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("CI browser tests cover goals, image downloads, photo recovery and small widths",()=>{
 const smoke=get("scripts/mobile-smoke.mjs");const backup=get("scripts/backup-smoke.mjs");const yml=get(".github/workflows/site-integrity.yml");
 for(const width of ["320","375","768"]) assert.ok(smoke.includes(width));
 for(const text of ['"test-plan"','backup.photos.length','backup.settings.visitGoal','input[type="file"','indexedDB.open'])assert.ok(backup.includes(text),text);
 assert.match(yml,/node scripts\/backup-smoke\.mjs/);
});
