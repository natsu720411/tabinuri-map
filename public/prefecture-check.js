import { STORAGE_KEY, LEGACY_KEY, readChecklist, countVisited, saveChecklistVisit } from "./prefecture-check-data.mjs";

const fieldset = document.getElementById("prefecture-fields");
const inputs = [...fieldset.querySelectorAll("input[data-prefecture-id]")];
const status = document.getElementById("checklist-status");
const total = document.getElementById("visited-count");
const percent = document.getElementById("visited-percent");
const progress = document.getElementById("visited-progress");
const regionalCounts = [...document.querySelectorAll("[data-region-count]")];

function showRecords(records, message = "チェックを変更すると自動で保存されます。") {
  inputs.forEach((input) => {
    input.checked = records[Number(input.dataset.prefectureId)]?.visited === true;
  });
  const visited = countVisited(records);
  total.textContent = String(visited);
  percent.textContent = String(Math.round((visited / 47) * 100));
  progress.value = visited;
  regionalCounts.forEach((element) => {
    const ids = element.dataset.regionCount.split(",").map(Number);
    element.textContent = countVisited(records, ids) + " / " + ids.length + "県";
  });
  fieldset.disabled = false;
  status.classList.remove("checklist-error");
  status.textContent = message;
}

function refresh() {
  try {
    showRecords(readChecklist(window.localStorage));
  } catch {
    fieldset.disabled = true; // Never overwrite corrupt or inaccessible saved data.
    status.classList.add("checklist-error");
    status.textContent = "記録を読み込めませんでした。既存データを保護するためチェック機能を停止しました。ブラウザの保存設定をご確認ください。";
  }
}

fieldset.addEventListener("change", (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.matches("input[data-prefecture-id]")) return;
  try {
    const records = saveChecklistVisit(window.localStorage, Number(input.dataset.prefectureId), input.checked);
    const name = input.closest("label")?.textContent?.trim() || "都道府県";
    showRecords(records, name + "を" + (input.checked ? "訪問済み" : "未訪問") + "として保存しました。");
  } catch {
    refresh(); // Restore controls from the last successfully saved state.
    status.classList.add("checklist-error");
    status.textContent = "保存できませんでした。既存の記録は変更していません。ブラウザの空き容量や保存設定を確認してください。";
  }
});

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY || event.key === LEGACY_KEY || event.key === null) refresh();
});
window.addEventListener("pageshow", refresh);
window.addEventListener("focus", refresh);
refresh();
