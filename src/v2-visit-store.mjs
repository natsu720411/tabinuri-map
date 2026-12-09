// This checklist shares the exact localStorage key used by the React travel map.
export const STORAGE_KEY = "tabinuri.prefectureMemories.v1";
export const LEGACY_KEY = "tabinuri.visitedPrefectures.v1";
const validId = (id) => Number.isInteger(id) && id >= 1 && id <= 47;

export function readChecklist(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw !== null) {
    const records = JSON.parse(raw);
    if (!records || typeof records !== "object" || Array.isArray(records)) {
      throw new Error("Invalid travel records");
    }
    for (const [key, entry] of Object.entries(records)) {
      if (validId(Number(key)) && (!entry || typeof entry !== "object" || Array.isArray(entry))) {
        throw new Error("Invalid prefecture record");
      }
    }
    return records;
  }
  // Match the app's legacy fallback until the first change, without destroying old visits.
  const legacy = JSON.parse(storage.getItem(LEGACY_KEY) ?? "[]");
  if (!Array.isArray(legacy)) throw new Error("Invalid legacy records");
  const records = {};
  for (const item of legacy) {
    const id = Number(item);
    if (validId(id)) records[id] = { visited: true };
  }
  return records;
}

export function countVisited(records, ids = Array.from({ length: 47 }, (_, index) => index + 1)) {
  return ids.filter((id) => records[id]?.visited === true).length;
}

export function saveChecklistVisit(storage, id, visited) {
  if (!validId(id) || typeof visited !== "boolean") throw new Error("Invalid visit change");
  // Read immediately before writing so unrelated fields and newer changes remain intact.
  const records = readChecklist(storage);
  const original = records[id] || {};
  const updated = {
    ...records,
    [id]: { ...original, visited },
  };
  storage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return updated;
}
