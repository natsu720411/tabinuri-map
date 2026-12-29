import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import prefectures from "../src/prefectures.json" with {type:"json"};
import {buildMapSvg} from "../src/mapImage.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("new map-first homepage runs existing GA4 and permits offline worker registration",()=>{
 const home=read("index.html"),js=read("src/v2-home.js"),sw=read("public/sw.js");
 assert.match(home,/G-TLPNKXBB7T/);assert.match(home,/googletagmanager\.com\/gtag\/js/);
 assert.match(home,/params\.has\("shared-trip"\)/);
 assert.match(js,/serviceWorker\.register\("\/sw\.js"\)/);
 assert.match(sw,/tabizucho-offline-v3/);
 assert.match(sw,/"\/prefecture-check\.html"/);
});
test("full map PNG renders 47 prefectures, no private notes or photos",()=>{
 const records={18:{visited:true,memory:"private travel note"},23:{visited:true},13:{visited:true}};
 const svg=buildMapSvg(prefectures,records);
 assert.equal([...svg.matchAll(/<path d="[^"]+" fill="#(?:3f8867|dce7dd)"/g)].length,47);
 assert.match(svg,/行った都道府県 3 \/ 47/);
 assert.equal([...svg.matchAll(/fill="#3f8867" stroke="#ffffff"/g)].length,3);
 assert.ok(!svg.includes("private travel note"));
 assert.match(svg,/width="1200" height="1040"/);
});
test("map controls and backup deep link work without changing storage keys",()=>{
 const home=read("index.html"),js=read("src/v2-home.js"),main=read("src/main.jsx");
 for(const id of ["v2-map-download","v2-map-share","v2-map-zoom-in","v2-map-zoom-out","v2-backup-cta","v2-export-status"])
  assert.ok(home.includes('id="'+id+'"'),id);
 assert.match(home,/href="\/app\.html\?start=backup"/);
 assert.match(main,/requestedStart === "backup" \? "backup"/);
 assert.match(js,/createMapPng/);
 assert.match(js,/mapZoom/);
});
test("new SEO audit checks links and truthful sitemap timestamps",()=>{
 const audit=read("scripts/check-seo-pages.mjs"),sitemap=read("public/sitemap.xml");
 assert.match(audit,/内部リンク切れ/);
 assert.match(audit,/Google Search Consoleのインデックス登録/);
 assert.match(audit,/canonical不一致/);
 for(const p of ["/","/japan-map.html","/47-prefectures.html"]){
  const escaped=p.replace(/[.*+?^${}()|\[\]\\]/g,"\\$&");
  const changedDate=p==="/"?"2026-12-30":"2026-12-24";
  assert.match(sitemap,new RegExp('<loc>https://tabinuri-map.vercel.app'+escaped+'</loc>\\s*<lastmod>'+changedDate+'</lastmod>'));
 }
 assert.match(read("scripts/pagespeed-audit.mjs"),/japan-map\.html/);
});
test("new homepage remains small and still offers all 47 checkboxes",()=>{
 const js=read("src/v2-home.js"),css=read("src/v2-home.css"),home=read("index.html");
 assert.ok(Buffer.byteLength(js)<14000,"main map JS should remain <14kB");
 assert.ok(Buffer.byteLength(css)<20000,"map CSS should remain <20kB");
 assert.equal([...home.matchAll(/data-prefecture-id="\d+"/g)].length,47);
 assert.match(home,/<h1>[^]*?日本地図に塗ろう。[^]*?<\/h1>/);
});

import { diagnose } from "../src/atlas.mjs";
test("atlas scores one level per prefecture without inferring journeys",()=>{
 const places=JSON.parse(read("src/prefectures.json"));
 const records=Object.fromEntries(places.map(p=>[p.id,{visited:true,memo:"secret"}]));
 const levels=Object.fromEntries(places.map(p=>[p.id,5]));
 assert.equal(diagnose(places,records,levels).points,235);
 assert.equal(diagnose(places,records,{}).points,47);
 assert.equal(diagnose(places,{},levels).points,0);
 const sample=diagnose(places,{16:records[16],17:records[17],18:records[18]},{16:4,17:3,18:4});
 assert.equal(sample.points,11);
 assert.equal(sample.rate,"6.4");
 assert.equal(sample.remaining.length,44);
 assert.equal(JSON.stringify(sample).includes("secret"),false);
 assert.equal(read("public/japan-outline.svg").match(/<path /g).length,47);
});

test("trip calculator divides the exact total and handles invalid input",async()=>{
 const {runInNewContext}=await import("node:vm");
 const output={},handlers={},values=[3,10000,8000];
 const form={querySelector:()=>output,querySelectorAll:()=>values.map(valueAsNumber=>({valueAsNumber})),checkValidity:()=>values[0]>0,addEventListener:(k,f)=>handlers[k]=f};
 runInNewContext(read("public/trip-budget.js"),{document:{getElementById:()=>form}});
 assert.match(output.textContent,/34,000円.*11,334円.*11,333円/);
 values[0]=2;handlers.input();assert.match(output.textContent,/13,000円/);
 values[0]=0;handlers.input();assert.match(output.textContent,/1人以上/);
});
