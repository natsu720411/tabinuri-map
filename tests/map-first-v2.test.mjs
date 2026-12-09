import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import prefectures from "../src/prefectures.json" with {type:"json"};
import {STORAGE_KEY,LEGACY_KEY,readChecklist,saveChecklistVisit} from "../src/v2-visit-store.mjs";
import {STORAGE_KEY as EXISTING_KEY,LEGACY_KEY as EXISTING_LEGACY} from "../public/prefecture-check-data.mjs";
const read = path => readFileSync(new URL("../"+path, import.meta.url),"utf8");
test("static home is indexable and contains exactly 47 accessible prefecture inputs",()=>{
  const html=read("index.html");
  assert.match(html,/<h1>行った都道府県を/);
  assert.match(html,/rel="canonical" href="https:\/\/tabinuri-map.vercel.app\/"/);
  assert.match(html,/id="v2-map-svg"/);
  assert.equal([...html.matchAll(/data-prefecture-id="\d+"/g)].length,47);
  assert.equal([...html.matchAll(/<input type="checkbox"[^>]+disabled/g)].length,0,"fieldset controls editability after loading");
  assert.ok(prefectures.every(p=>html.includes(">"+p.name+"</span>")));
  assert.equal([...html.matchAll(/<h1\b/g)].length,1);
  assert.match(html, /src="\/src\/v2-home\.js"/);
});
test("lightweight home preserves all historical data keys and detailed app routes",()=>{
  assert.equal(STORAGE_KEY,EXISTING_KEY);
  assert.equal(LEGACY_KEY,EXISTING_LEGACY);
  const home=read("index.html"),app=read("app.html"),vite=read("vite.config.js");
  assert.match(app,/src="\/src\/main\.jsx"/);
  assert.match(app,/noindex, follow/);
  assert.match(home,/params\.has\("shared-trip"\)/);
  assert.match(home,/params\.has\("start"\)/);
  assert.match(home,/location\.replace\("\/app\.html"/);
  assert.match(vite,/app: resolve/);
});
test("map-first visit toggles keep other memory fields and existing legacy visits",()=>{
  const store=new Map([[STORAGE_KEY,JSON.stringify({18:{visited:true,memory:"旅行の思い出",photos:["pic-id"]}})]]);
  const api={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,String(value))};
  saveChecklistVisit(api,18,false);
  assert.equal(readChecklist(api)[18].memory,"旅行の思い出");
  assert.deepEqual(readChecklist(api)[18].photos,["pic-id"]);
  store.delete(STORAGE_KEY);store.set(LEGACY_KEY,JSON.stringify([1,13,23]));
  saveChecklistVisit(api,18,true);
  for(const id of [1,13,18,23])assert.equal(readChecklist(api)[id].visited,true);
});
test("map UI has keyboard selection and protects corrupt data from being overwritten",()=>{
  const script=read("src/v2-home.js");
  assert.match(script,/path\.addEventListener\("keydown"/);
  assert.match(script,/if \(!isReady/);
  assert.match(script,/disableForSafety\(/);
  assert.match(script,/saveChecklistVisit\(localStorage/);
  assert.match(script,/window\.addEventListener\("storage"/);
});
test("existing checklist keeps same 47 actual inputs and shows the tool before its guide",()=>{
 const html=read("public/prefecture-check.html");
 assert.equal([...html.matchAll(/data-prefecture-id="\d+"/g)].length,47);
 assert.ok(html.indexOf('id="prefecture-list-title"')<html.indexOf("都道府県チェックリストで行った県を整理"));
});
