import { VISIT_GOALS, VISIT_GOAL_KEY } from "./travelGoals.mjs";
export const BACKUP_SETTINGS_KEY = VISIT_GOAL_KEY;
export function exportBackupSettings(storage) {
  const value = Number(storage.getItem(VISIT_GOAL_KEY));
  return { visitGoal: VISIT_GOALS.includes(value) ? value : 47 };
}
export function validateBackupSettings(settings) {
  if (settings === undefined) return null; // Backward compatible: leave user's newer goal unchanged.
  if (!settings || typeof settings !== "object" || Array.isArray(settings) ||
      !Number.isInteger(settings.visitGoal) || !VISIT_GOALS.includes(settings.visitGoal)) {
    throw new Error("Invalid backup settings");
  }
  return [{ key: VISIT_GOAL_KEY, value: String(settings.visitGoal) }];
}
