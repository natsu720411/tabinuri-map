export const VISIT_GOALS = [5, 10, 20, 30, 47];
export const VISIT_GOAL_KEY = "tabizucho_visit_goal_v1";

export function goalProgress(visitedCount, target = 47) {
  const max = VISIT_GOALS.includes(Number(target)) ? Number(target) : 47;
  const current = Number.isFinite(visitedCount) ? Math.min(47, Math.max(0, Math.floor(visitedCount))) : 0;
  return {
    target: max,
    current,
    remaining: Math.max(0, max - current),
    percent: Math.round(Math.min(max, current) / max * 100),
    achieved: current >= max,
  };
}

// Deterministic suggestions based only on saved prefecture statuses; no invented points of interest.
export function suggestDestinations(prefectures, visitedIds, regions, wantToVisitIds = [], limit = 3) {
  const visited = new Set(visitedIds);
  const wanted = new Set(wantToVisitIds);
  const byId = new Map(prefectures.map(p => [p.id, p]));
  const candidates = regions.flatMap(([region, ids], index) => {
    const missing = ids.filter(id => byId.has(id) && !visited.has(id));
    if (!missing.length) return [];
    const done = ids.length - missing.length;
    return missing.map(id => ({
      id,
      name: byId.get(id).name,
      region,
      remainingInRegion: missing.length,
      visitedInRegion: done,
      wanted: wanted.has(id),
      regionIndex: index,
    }));
  });
  candidates.sort((a, b) =>
    Number(b.wanted) - Number(a.wanted) ||
    Number(b.visitedInRegion > 0) - Number(a.visitedInRegion > 0) ||
    a.remainingInRegion - b.remainingInRegion ||
    b.visitedInRegion - a.visitedInRegion ||
    a.regionIndex - b.regionIndex || a.id - b.id);
  const results = [];
  const usedRegions = new Set();
  for (const c of candidates) {
    if (results.length >= limit) break;
    if (usedRegions.has(c.region)) continue;
    usedRegions.add(c.region);
    results.push(c);
  }
  for (const c of candidates) {
    if (results.length >= limit) break;
    if (!results.some(p => p.id === c.id)) results.push(c);
  }
  return results;
}
