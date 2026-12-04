import {test} from "node:test";
import assert from "node:assert/strict";
import {exportBackupSettings,validateBackupSettings,BACKUP_SETTINGS_KEY} from "../src/backupSettings.mjs";
import {validateBackupStructure} from "../src/backupPhotoFields.mjs";
import {restoreBackupSafely} from "../src/restoreBackup.mjs";
const old=()=>({app:"tabizucho",version:1,memories:{18:{visited:true}},tripPlans:{version:1,plans:[]},photos:[{prefectureId:18,dataUrl:"data:image/png;base64,iVBORw0KGgo=",planId:"p1"}]});
test("goal setting is exported and restored without exposing other keys",()=>{
 const store={getItem:key=>key===BACKUP_SETTINGS_KEY?"20":"secret"};
 assert.deepEqual(exportBackupSettings(store),{visitGoal:20});
 assert.deepEqual(validateBackupSettings({visitGoal:20}),[{key:BACKUP_SETTINGS_KEY,value:"20"}]);
 assert.equal(validateBackupSettings(undefined),null);
 for(const settings of [{visitGoal:12},{visitGoal:"20"},null,[]])assert.throws(()=>validateBackupSettings(settings));
});
test("legacy backups remain supported and invalid new settings reject before restore",()=>{
 const backup=old();
 assert.equal(validateBackupStructure(backup).photos,1);
 backup.settings={visitGoal:10};
 assert.equal(validateBackupStructure(backup).memories,1);
 backup.settings={visitGoal:17};
 assert.throws(()=>validateBackupStructure(backup),/Invalid backup settings/);
});
test("goal changes are reverted together with photos and plans on save failure",async()=>{
 const records=new Map([["mem","OLD"],["plans","OLD"],[BACKUP_SETTINGS_KEY,"30"]]);
 let pictures=["old"];
 const storage={
 getItem:k=>records.has(k)?records.get(k):null,
 setItem(k,v){if(k==="plans"&&v!=="OLD")throw Error("no space");records.set(k,v)},
 removeItem:k=>records.delete(k)
 };
 await assert.rejects(()=>restoreBackupSafely({photos:["new"],memories:{},tripPlans:{version:1,plans:[]},storage,photosKey:"mem",plansKey:"plans",readPhotos:async()=>pictures.slice(),writePhotos:async rows=>{pictures=rows.slice()},additionalState:[{key:BACKUP_SETTINGS_KEY,value:"20"}]}));
 assert.equal(records.get(BACKUP_SETTINGS_KEY),"30");assert.equal(records.get("mem"),"OLD");assert.equal(records.get("plans"),"OLD");assert.deepEqual(pictures,["old"]);
});
test("successful restore migrates settings while old backups preserve existing preference",async()=>{
 const data=new Map([["mem","old"],["plans","old"],[BACKUP_SETTINGS_KEY,"30"]]),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const base={photos:[],memories:{},tripPlans:{version:1,plans:[]},storage,photosKey:"mem",plansKey:"plans",readPhotos:async()=>[],writePhotos:async()=>{}};
 await restoreBackupSafely({...base,additionalState:[]});assert.equal(data.get(BACKUP_SETTINGS_KEY),"30");
 await restoreBackupSafely({...base,additionalState:validateBackupSettings({visitGoal:10})});assert.equal(data.get(BACKUP_SETTINGS_KEY),"10");
});
