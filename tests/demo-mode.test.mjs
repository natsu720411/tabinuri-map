import {test} from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("demo is nonindexed and does not read or write personal storage",()=>{
 const html=read("public/demo.html");assert.match(html,/noindex,nofollow/);assert.ok(!/\b(?:localStorage|indexedDB|sessionStorage)\b/.test(html));
 assert.match(html,/お試しモード/);assert.match(html,/href="\/prefecture-check.html"/);
 assert.equal([...html.matchAll(/data-id="\d+"/g)].length,47);
});
test("demo has independent progress, reset and real-app CTA",()=>{
 const html=read("public/demo.html");for(const id of ["demo-count","demo-percent","demo-progress","demo-reset","demo-achievement"]) assert.ok(html.includes('id="'+id+'"'));
 assert.ok(html.includes('input.addEventListener("change",update)'));
});
