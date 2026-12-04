import { validateBackupSettings } from "./backupSettings.mjs";
const optionalPhotoFields = ["planId", "dayId", "itemId", "source"];

export function photoBackupFields(photo) {
  const result = {};
  for (const field of optionalPhotoFields) {
    if (typeof photo?.[field] === "string" && photo[field].length <= 500) {
      result[field] = photo[field];
    }
  }
  return result;
}

export function validateBackupStructure(value, version = 1) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      value.app !== "tabizucho" || value.version !== version ||
      !value.memories || typeof value.memories !== "object" || Array.isArray(value.memories) ||
      !value.tripPlans || typeof value.tripPlans !== "object" || Array.isArray(value.tripPlans) ||
      value.tripPlans.version !== 1 || !Array.isArray(value.tripPlans.plans) ||
      !Array.isArray(value.photos) || value.photos.length > 300) {
    throw new Error("Invalid backup structure");
  }
  for (const [id, record] of Object.entries(value.memories)) {
    if (!Number.isInteger(Number(id)) || Number(id) < 1 || Number(id) > 47 ||
        !record || typeof record !== "object" || Array.isArray(record)) {
      throw new Error("Invalid prefecture memory");
    }
  }
  // Reject incompatible trip plans before replacing any existing data.
  for (const plan of value.tripPlans.plans) {
    if (!plan || typeof plan !== "object" || typeof plan.id !== "string" || !plan.id ||
        typeof plan.title !== "string" || !Number.isInteger(plan.prefectureId) ||
        plan.prefectureId < 1 || plan.prefectureId > 47 || !Array.isArray(plan.days)) {
      throw new Error("Invalid trip plan");
    }
  }
  for (const photo of value.photos) {
    if (!photo || typeof photo !== "object" || !Number.isInteger(photo.prefectureId) ||
        photo.prefectureId < 1 || photo.prefectureId > 47 ||
        typeof photo.dataUrl !== "string" ||
        !/^data:image\/(?:png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/.test(photo.dataUrl)) {
      throw new Error("Invalid photo");
    }
  }
  validateBackupSettings(value.settings);
  return {
    memories: Object.keys(value.memories).length,
    plans: value.tripPlans.plans.length,
    photos: value.photos.length,
  };
}
