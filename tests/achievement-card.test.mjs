import {test} from "node:test";import assert from "node:assert/strict";
import {achievementCardSvg,achievementShareText} from "../src/achievementCard.mjs";
test("achievement image uses sanitized, bounded counts and title",()=>{
 const svg=achievementCardSvg(55,"<script>alert(1)</script>",20);
 assert.match(svg,/47<tspan/);assert.ok(!svg.includes("<script>"));assert.match(svg,/&lt;script&gt;/);
 assert.match(svg,/width="1200" height="630"/);
});
test("share copy does not contain saved private itinerary data",()=>{
 const copy=achievementShareText(18,30);assert.match(copy,/18\/47/);assert.match(copy,/30県/);assert.ok(!copy.includes("localStorage"));
});
