import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";

const browser=await chromium.launch({headless:true, channel:"chrome"});
const context=await browser.newContext({viewport:{width:375,height:812},acceptDownloads:true});
const page=await context.newPage();
const base="http://127.0.0.1:4173";
try {
 await page.goto(base+"/app.html",{waitUntil:"domcontentloaded"});
 await page.locator(".intro-primary").waitFor({timeout:20000});
 await page.evaluate(async ()=>{
  localStorage.setItem("tabinuri.prefectureMemories.v1",JSON.stringify({18:{visited:true,memory:"テストデータ"}}));
  localStorage.setItem("tabizucho_visit_goal_v1","20");
  await new Promise((resolve,reject)=>{
    const open=indexedDB.open("tabinuri-photos-v1",1);
    open.onupgradeneeded=()=>open.result.createObjectStore("photos",{keyPath:"id",autoIncrement:true});
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;const tx=db.transaction("photos","readwrite");
      const bytes=Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2hh0AAAAASUVORK5CYII="),x=>x.charCodeAt(0));
      tx.objectStore("photos").add({prefectureId:18,createdAt:1720000000,blob:new Blob([bytes],{type:"image/png"}),planId:"test-plan",dayId:"test-day",source:"travel-mode"});
      tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>reject(tx.error);
    };
  });
 });
 await page.locator("button").filter({hasText:"データ管理"}).last().evaluate(el=>el.click());
 await page.locator("#data-backup-title").waitFor({timeout:20000});
 const dlEvent=page.waitForEvent("download");
 await page.getByRole("button",{name:"バックアップを保存"}).click();
 const dl=await dlEvent;
 const backup=JSON.parse(await readFile(await dl.path(),"utf8"));
 assert.equal(backup.settings.visitGoal,20);
 assert.equal(backup.photos.length,1);
 assert.equal(backup.photos[0].planId,"test-plan");
 assert.equal(backup.memories[18].visited,true);
 // Confirm full restore without affecting anyone else's data: this is a disposable CI browser.
 await page.evaluate(()=>{
  localStorage.setItem("tabizucho_visit_goal_v1","47");
  localStorage.setItem("tabinuri.prefectureMemories.v1",JSON.stringify({23:{visited:true}}));
 });
 page.once("dialog",dialog=>dialog.accept());
 await page.locator('input[type="file"][accept*="json"]').setInputFiles({
  name:"tabizucho-sample.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))
 });
 // Successful restoration navigates to the map, so the transient backup status unmounts.
 await page.waitForFunction(() => {
   try {
     const goal=localStorage.getItem("tabizucho_visit_goal_v1");
     const memories=JSON.parse(localStorage.getItem("tabinuri.prefectureMemories.v1")||"{}");
     return goal==="20" && memories[18]?.visited===true;
   } catch { return false; }
 },null,{timeout:15000});
 const restored=await page.evaluate(async()=>{
  const goal=localStorage.getItem("tabizucho_visit_goal_v1");
  const record=JSON.parse(localStorage.getItem("tabinuri.prefectureMemories.v1")||"{}");
  const photos=await new Promise((resolve,reject)=>{
   const open=indexedDB.open("tabinuri-photos-v1",1);
   open.onsuccess=()=>{const db=open.result;const req=db.transaction("photos","readonly").objectStore("photos").getAll();req.onsuccess=()=>{resolve(req.result);db.close()};req.onerror=()=>reject(req.error)};
   open.onerror=()=>reject(open.error);
  });
  return {goal,visit:record[18]?.visited,photoCount:photos.length,planId:photos[0]?.planId};
 });
 assert.deepEqual(restored,{goal:"20",visit:true,photoCount:1,planId:"test-plan"});
 console.log("Backup browser restoration passed: photo Blob, goal and visit records.");
} catch(error) {
 await page.screenshot({path:"/tmp/tabizucho-backup-failure.png",fullPage:true}).catch(()=>{});
 throw error;
} finally { await browser.close(); }
