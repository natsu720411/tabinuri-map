import { atlas } from "./atlas.js";
import prefectures from "./prefectures.json";
import { readChecklist, saveChecklistVisit, countVisited, STORAGE_KEY, LEGACY_KEY } from "./v2-visit-store.mjs";

const svgNS = "http://www.w3.org/2000/svg";
const svg = document.getElementById("v2-map-svg");
const fields = document.getElementById("v2-prefecture-fields");
const mapSvg=document.getElementById("v2-map-svg");
const zoomIn=document.getElementById("v2-map-zoom-in");
const zoomOut=document.getElementById("v2-map-zoom-out");
const zoomLabel=document.getElementById("v2-map-zoom-status");
const exportStatus=document.getElementById("v2-export-status");
let mapZoom=1;
let baseMapWidth=0;
function zoomMap(delta) {
  if (!baseMapWidth) baseMapWidth=mapSvg.getBoundingClientRect().width;
  mapZoom=Math.min(2,Math.max(1,Math.round((mapZoom+delta)*4)/4));
  mapSvg.style.width=mapZoom===1?"":Math.round(baseMapWidth*mapZoom)+"px";
  mapSvg.style.minWidth=mapZoom===1?"":Math.round(baseMapWidth*mapZoom)+"px";
  zoomLabel.textContent=Math.round(mapZoom*100)+"%";
  zoomIn.disabled=mapZoom>=2;
  zoomOut.disabled=mapZoom<=1;
  try { window.gtag?.("event","map_zoom_changed",{source:"home"}); } catch {}
}
zoomIn.addEventListener("click",()=>zoomMap(.25));
zoomOut.addEventListener("click",()=>zoomMap(-.25));
window.addEventListener("resize",()=>{ if(mapZoom===1)baseMapWidth=0; });
if ("serviceWorker" in navigator) {
  window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
}

const inputs = [...fields.querySelectorAll("input[data-prefecture-id]")];
const search = document.getElementById("v2-prefecture-search");
const status = document.getElementById("v2-save-status");
const countEl = document.getElementById("v2-visited-count");
const percentEl = document.getElementById("v2-visited-percent");
const remainingEl = document.getElementById("v2-remaining");
const progressEl = document.getElementById("v2-visit-progress");
const filterStatus = document.getElementById("v2-filter-status");
const filters = [...document.querySelectorAll("[data-filter]")];
const shapes = new Map();
let currentRecords = {};
let isReady = false;
let filter = "all";

const diagnosis=atlas(prefectures,shapes,toggleVisit);
for (const prefecture of prefectures) {
  const path = document.createElementNS(svgNS, "path");
  path.setAttribute("d", prefecture.d);
  path.setAttribute("class", "v2-map-shape");
  path.setAttribute("data-prefecture-id", String(prefecture.id));
  path.setAttribute("tabindex", "0");
  path.setAttribute("role", "button");
  path.setAttribute("aria-label", prefecture.name + "を訪問済みに切り替える");
  const title = document.createElementNS(svgNS, "title");
  title.textContent = prefecture.name;
  path.append(title);
  path.addEventListener("click", () => diagnosis.paint(prefecture.id));
  path.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); diagnosis.paint(prefecture.id); }
  });
  svg.append(path);
  shapes.set(prefecture.id, path);
}
function normalize(text) {
  return String(text || "").normalize("NFKC").replace(/\s+/g, "").toLocaleLowerCase("ja-JP");
}
function renderFilters() {
  const term = normalize(search.value);
  let shown = 0;
  for (const region of document.querySelectorAll(".v2-region")) {
    let inRegion = 0;
    for (const row of region.querySelectorAll(".v2-item")) {
      const id = Number(row.dataset.rowId);
      const visited = currentRecords[id]?.visited === true;
      const matched = normalize(row.querySelector("span")?.textContent).includes(term)
        && (filter === "all" || (filter === "visited" ? visited : !visited));
      row.hidden = !matched;
      if (matched) { inRegion += 1; shown += 1; }
    }
    region.hidden = inRegion === 0;
  }
  filterStatus.textContent = shown + "県表示中";
}
function render(message = "県を選ぶと自動保存されます。") {
  const visited = countVisited(currentRecords);
  countEl.textContent = String(visited);
  percentEl.textContent = Math.round(visited / 47 * 100) + "%";
  remainingEl.textContent = "あと" + (47 - visited) + "県";
  progressEl.value = visited;
  for (const input of inputs) input.checked = currentRecords[Number(input.dataset.prefectureId)]?.visited === true;
  for (const [id, path] of shapes) {
    const isVisited = currentRecords[id]?.visited === true;
    path.classList.toggle("is-visited", isVisited);
    path.setAttribute("aria-pressed", String(isVisited));
    path.setAttribute("aria-disabled", "false");
  }
  for (const element of document.querySelectorAll("[data-region-ids]")) {
    const ids = element.dataset.regionIds.split(",").map(Number);
    element.textContent = countVisited(currentRecords, ids) + "/" + ids.length;
  }
  status.classList.remove("is-error");
  status.textContent = message;
  fields.disabled = false;
  isReady = true;
  diagnosis.render(currentRecords);
  document.getElementById("outline").style.display="none";
  renderFilters();
}
function disableForSafety(message) {
  document.getElementById("atlas-controls").disabled=true;
  isReady = false;
  fields.disabled = true;
  for (const path of shapes.values()) path.setAttribute("aria-disabled", "true");
  status.classList.add("is-error");
  status.textContent = message;
}
function refresh(message) {
  try {
    const records = readChecklist(localStorage);
    currentRecords = records;
    render(message);
  } catch {
    disableForSafety("保存データを読み込めません。既存データを保護するため編集を停止しました。ブラウザの保存設定をご確認ください。");
  }
}
function toggleVisit(id, explicit) {
  if (!isReady || !Number.isInteger(id) || id < 1 || id > 47) return;
  const next = typeof explicit === "boolean" ? explicit : currentRecords[id]?.visited !== true;
  try {
    currentRecords = saveChecklistVisit(localStorage, id, next);
    const name = prefectures.find(p => p.id === id)?.name || "都道府県";
    render(name + "を" + (next ? "訪問済み" : "未訪問") + "として保存しました。");
    try { window.gtag?.("event", "prefecture_toggle", { source: "home", result: next ? "visited" : "unvisited" }); } catch {}
  } catch {
    refresh();
    disableForSafety("記録を保存できませんでした。元の記録は変更していません。保存設定をご確認ください。");
  }
}
fields.addEventListener("change", event => {
  const element = event.target;
  if (!(element instanceof HTMLInputElement) || !element.matches("[data-prefecture-id]")) return;
  toggleVisit(Number(element.dataset.prefectureId), element.checked);
});
search.addEventListener("input", renderFilters);
document.getElementById("v2-search-clear").addEventListener("click", () => { search.value = ""; renderFilters(); search.focus(); });
for (const button of filters) button.addEventListener("click", () => {
  filter = button.dataset.filter;
  for (const item of filters) {
    const selected = item === button;
    item.classList.toggle("selected", selected);
    item.setAttribute("aria-pressed", String(selected));
  }
  renderFilters();
});
window.addEventListener("storage", event => { if (event.key === "tabinuri.levels.v1" || event.key === STORAGE_KEY || event.key === LEGACY_KEY || event.key === null) refresh(); });
window.addEventListener("pageshow", () => refresh());
window.addEventListener("focus", () => refresh());
refresh();

function safeEvent(name, values={}) { try { window.gtag?.("event",name,values); } catch {} }
let mapExportBusy=false;
async function exportMap(share) {
  if (!isReady || mapExportBusy) return;
  mapExportBusy=true;
  const download=document.getElementById("v2-map-download");
  const shareButton=document.getElementById("v2-map-share");
  download.disabled=true;shareButton.disabled=true;
  exportStatus.textContent="画像を作成しています…";
  try {
    const {createMapPng,downloadPng,shareMapPng}=await import("./mapImage.mjs");
    const png=await createMapPng(prefectures,currentRecords);
    if (share) {
      const native=await shareMapPng(png,countVisited(currentRecords));
      exportStatus.textContent=native?"共有画面を開きました。":"画像を保存しました。SNSに添付して共有できます。";
      safeEvent("map_image_shared",{source:"home",result:native?"native":"download"});
    } else {
      downloadPng(png);
      exportStatus.textContent="地図をPNG画像で保存しました。";
      safeEvent("map_image_saved",{source:"home"});
    }
  } catch(error) {
    exportStatus.textContent=error?.name==="AbortError"?"共有をキャンセルしました。":"画像を作成できませんでした。別のブラウザでお試しください。";
  } finally {mapExportBusy=false;download.disabled=false;shareButton.disabled=false;}
}
document.getElementById("v2-map-download").addEventListener("click",()=>exportMap(false));
document.getElementById("v2-map-share").addEventListener("click",()=>exportMap(true));
document.getElementById("v2-backup-cta").addEventListener("click",()=>safeEvent("home_backup_opened",{source:"home"}));
search.addEventListener("change",()=>{if(search.value.trim())safeEvent("prefecture_search_used",{source:"home"});});
