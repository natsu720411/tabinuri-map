import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { photoBackupFields, validateBackupStructure } from "../src/backupPhotoFields.mjs";

const photo = { prefectureId: 18, createdAt: 100, type: "image/webp", dataUrl: "data:image/webp;base64,AAAA", planId: "plan-one", dayId: "day-one", itemId: "stop-one", source: "travel-mode" };
const backup = () => ({ app: "tabizucho", version: 1, memories: { 18: { visited: true } }, tripPlans: { version: 1, plans: [] }, photos: [{...photo}] });

test("preserves trip-specific links for travel-log photos", () => {
  assert.deepEqual(photoBackupFields(photo), { planId: "plan-one", dayId: "day-one", itemId: "stop-one", source: "travel-mode" });
  assert.deepEqual(validateBackupStructure(backup()), { memories: 1, plans: 0, photos: 1 });
});

test("older photo backups without metadata remain supported", () => {
  const old = backup();
  delete old.photos[0].planId; delete old.photos[0].dayId; delete old.photos[0].itemId; delete old.photos[0].source;
  assert.deepEqual(photoBackupFields(old.photos[0]), {});
  assert.equal(validateBackupStructure(old).photos, 1);
});

test("rejects corrupted backups before replacing local records", () => {
  for (const edit of [
    doc => { doc.app = "other-app"; },
    doc => { doc.memories = { 999: { visited: true } }; },
    doc => { doc.tripPlans.plans = [{}]; },
    doc => { doc.photos[0].dataUrl = "data:text/html;base64,AA=="; },
  ]) {
    const doc = backup(); edit(doc);
    assert.throws(() => validateBackupStructure(doc));
  }
});

test("backup restore keeps selective source fields without importing arbitrary keys", () => {
  const foreign = { ...photo, dangerous: "unrelated" };
  assert.equal(photoBackupFields(foreign).dangerous, undefined);
  assert.equal(photoBackupFields(foreign).itemId, "stop-one");
  const source = readFileSync(new URL("../src/DataBackup.jsx", import.meta.url), "utf8");
  assert.match(source, /\.\.\.photoBackupFields\(photo\)/);
  assert.match(source, /validateBackupStructure\(imported, BACKUP_VERSION\)/);
});
