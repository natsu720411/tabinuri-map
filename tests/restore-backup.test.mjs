import { test } from "node:test";
import assert from "node:assert/strict";
import { restoreBackupSafely } from "../src/restoreBackup.mjs";

function setup({ failWriteKey = null, failPhotoWrite = false } = {}) {
  const data = new Map([["memories", '{"18":{"visited":true}}'],["plans", '{"version":1,"plans":[]}']]);
  let photos = [{prefectureId:18,blob:"old",planId:"prior"}];
  let photoCalls = 0;
  return {
    data,
    storage: {
      getItem:key => data.has(key) ? data.get(key) : null,
      setItem(key,value) { if (key===failWriteKey) throw new Error("disk full"); data.set(key,value); },
      removeItem:key=>data.delete(key),
    },
    readPhotos:async()=>structuredClone(photos),
    writePhotos:async rows=>{ photoCalls++; if (failPhotoWrite) throw new Error("photo store error"); photos=structuredClone(rows); },
    getPhotos:()=>photos,
    getPhotoCalls:()=>photoCalls,
  };
}
const request = env => ({ photos:[{prefectureId:23,blob:"new",planId:"next"}], memories:{23:{visited:true}}, tripPlans:{version:1,plans:[]}, photosKey:"memories", plansKey:"plans", ...env });

test("successful restoration preserves travel photo IDs and saved JSON", async () => {
  const env=setup();
  await restoreBackupSafely(request(env));
  assert.equal(env.getPhotos()[0].planId,"next");
  assert.equal(JSON.parse(env.data.get("memories"))[23].visited,true);
  assert.equal(env.getPhotoCalls(),1);
});
test("localStorage failure reverts both localStorage and all photos", async () => {
  const env=setup({failWriteKey:"plans"});
  const originalM=env.data.get("memories"),originalP=env.data.get("plans"), originalPhotos=env.getPhotos();
  await assert.rejects(restoreBackupSafely(request(env)));
  assert.equal(env.data.get("memories"),originalM);
  assert.equal(env.data.get("plans"),originalP);
  assert.deepEqual(env.getPhotos(),originalPhotos);
});
test("failed photo transaction leaves existing localStorage untouched", async () => {
  const env=setup({failPhotoWrite:true});
  const originalM=env.data.get("memories");
  await assert.rejects(restoreBackupSafely(request(env)));
  assert.equal(env.data.get("memories"),originalM);
});
test("no snapshot available means no destructive work may begin", async () => {
  const env=setup();
  const params=request(env);
  params.readPhotos=async()=>{throw new Error("read unavailable");};
  await assert.rejects(restoreBackupSafely(params));
  assert.equal(env.getPhotoCalls(),0);
});
