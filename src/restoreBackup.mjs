export async function restoreBackupSafely({photos, memories, tripPlans, storage, photosKey, plansKey, readPhotos, writePhotos, additionalState = []}) {
  // Snapshot all existing records before attempting the first destructive write.
  const beforeMemories = storage.getItem(photosKey);
  const beforePlans = storage.getItem(plansKey);
  const beforePhotos = await readPhotos();
  const additionalSnapshot = additionalState.map(({key}) => ({key, value: storage.getItem(key)}));
  let touchedPhotos = false;
  try {
    touchedPhotos = true;
    await writePhotos(photos);
    storage.setItem(photosKey, JSON.stringify(memories));
    storage.setItem(plansKey, JSON.stringify(tripPlans));
    for (const {key, value} of additionalState) storage.setItem(key, value);
  } catch (error) {
    const failures = [];
    const restoreKey = (key, original) => {
      try {
        if (original === null) storage.removeItem(key);
        else storage.setItem(key, original);
      } catch (restoreError) { failures.push(restoreError); }
    };
    restoreKey(photosKey, beforeMemories);
    restoreKey(plansKey, beforePlans);
    for (const item of additionalSnapshot) restoreKey(item.key, item.value);
    if (touchedPhotos) {
      try { await writePhotos(beforePhotos); }
      catch (restoreError) { failures.push(restoreError); }
    }
    if (failures.length) {
      throw new AggregateError([error, ...failures], "復元失敗後の巻き戻しも完了できませんでした。");
    }
    throw error;
  }
}
