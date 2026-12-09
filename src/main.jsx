import { loadPlans, todayLocal } from "./tripPlans.js";
import { importedIds, mergeTripMemory, normalizeTravelLogs } from "./tripMemory.js";
import { getTravelAchievement } from "./achievement.js";
import { VISIT_GOALS, VISIT_GOAL_KEY, goalProgress, suggestDestinations } from "./travelGoals.mjs";
import { downloadAchievementCard, achievementShareText } from "./achievementCard.mjs";
import ShareTravel from "./ShareTravel.jsx";
import TravelLogShare from "./TravelLogShare.jsx";
import TravelSummary from "./TravelSummary.jsx";
import { trackEvent } from "./analytics.js";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import prefectures from "./prefectures.json";
const TripPlans = React.lazy(() => import("./TripPlans.jsx"));
const DataBackup = React.lazy(() => import("./DataBackup.jsx"));
const SharedTrip = React.lazy(() => import("./SharedTrip.jsx"));
function Icon({ name, ...props }) {
  const shapes = {
    pin: (
      <>
        <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    map: (
      <>
        <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Z" />
        <path d="M9 3v16M15 5v16" />
      </>
    ),
    camera: (
      <>
        <path d="M4 7h4l2-3h4l2 3h4v13H4Z" />
        <circle cx="12" cy="13" r="4" />
      </>
    ),
    pen: (
      <>
        <path d="m5 16-1 4 4-1L20 7l-3-3L5 16ZM14 7l3 3M12 20h8" />
      </>
    ),
    calendar: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16" />
      </>
    ),
    more: (
      <>
        <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {shapes[name]}
    </svg>
  );
}
const STORAGE_KEY = "tabinuri.prefectureMemories.v1";
const LEGACY_KEY = "tabinuri.visitedPrefectures.v1";
const validIds = new Set(prefectures.map(({ id }) => id));
const emptyMemory = { visited: false, visitDate: "", memory: "", favorite: false, wantToVisit: false, rating: 0, companions: "", municipalities: "", foods: "", recommendedSpots: "", wantToVisitReason: "", wantToVisitPlaces: "", travelLogs: [] };
const PHOTO_DB = "tabinuri-photos-v1";
const PHOTO_STORE = "photos";
const MAX_PHOTOS = 5;
const REGIONS = [
  ["北海道", [1]],
  ["東北", [2, 3, 4, 5, 6, 7]],
  ["関東", [8, 9, 10, 11, 12, 13, 14]],
  ["中部", [15, 16, 17, 18, 19, 20, 21, 22, 23]],
  ["近畿", [24, 25, 26, 27, 28, 29, 30]],
  ["中国", [31, 32, 33, 34, 35]],
  ["四国", [36, 37, 38, 39]],
  ["九州・沖縄", [40, 41, 42, 43, 44, 45, 46, 47]],
];
function openPhotoDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(PHOTO_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(PHOTO_STORE, { keyPath: "id", autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function photoRequest(mode, action) {
  const db = await openPhotoDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PHOTO_STORE, mode);
    const request = action(tx.objectStore(PHOTO_STORE));
    request.onsuccess = () => { resolve(request.result); db.close(); };
    request.onerror = () => { reject(request.error); db.close(); };
  });
}
const listPhotos = (prefectureId) => photoRequest("readonly", store => store.indexNames.contains("prefectureId") ? store.index("prefectureId").getAll(prefectureId) : store.getAll()).then(rows => rows.filter(row => row.prefectureId === prefectureId));
const savePhoto = photo => photoRequest("readwrite", store => store.add(photo));
const deletePhoto = id => photoRequest("readwrite", store => store.delete(id));
async function compressImage(file) {
  if (!file.type.startsWith("image/") || /heic|heif/i.test(file.type) || /.hei[cf]$/i.test(file.name)) throw new Error("この画像形式には対応していません。JPEG、PNG、WebPなどを選択してください。");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("画像を変換できませんでした。")), "image/webp", 0.84));
}
function readVisits() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const records = {};
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid records");
      for (const [id, entry] of Object.entries(data)) {
        if (!validIds.has(Number(id)) || !entry || typeof entry !== "object") continue;
        records[Number(id)] = {
          visited: entry.visited === true,
          importedTripPlanIds: importedIds(entry.importedTripPlanIds),
          visitDate: typeof entry.visitDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.visitDate) ? entry.visitDate : "",
          memory: typeof entry.memory === "string" ? entry.memory : "",
          favorite: entry.favorite === true,
          wantToVisit: entry.wantToVisit === true,
          rating: Number.isInteger(entry.rating) ? Math.min(5, Math.max(0, entry.rating)) : 0,
          companions: typeof entry.companions === "string" ? entry.companions : "",
          municipalities: typeof entry.municipalities === "string" ? entry.municipalities : "",
          foods: typeof entry.foods === "string" ? entry.foods : "",
          recommendedSpots: typeof entry.recommendedSpots === "string" ? entry.recommendedSpots : "",
          wantToVisitReason: typeof entry.wantToVisitReason === "string" ? entry.wantToVisitReason : "",
          wantToVisitPlaces: typeof entry.wantToVisitPlaces === "string" ? entry.wantToVisitPlaces : "",
          travelLogs: normalizeTravelLogs(entry.travelLogs),
        };
      }
    } else {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "[]");
      if (Array.isArray(legacy)) for (const id of legacy) {
        if (validIds.has(Number(id))) records[Number(id)] = { ...emptyMemory, visited: true };
      }
    }
    return { records, error: "" };
  } catch {
    return { records: {}, error: "保存データを読み込めませんでした。既存データを保護するため保存を停止しています。ブラウザーの保存データを確認して再読み込みしてください。" };
  }
}
function PhotoBlobImage({ blob, alt, ...rest }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) { setUrl(""); return; }
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [blob]);
  return url ? <img src={url} alt={alt} {...rest} /> : null;
}
function usePrefectureCovers(entries, dependencies) {
  const [covers, setCovers] = useState({});
  useEffect(() => {
    let active = true;
    const generated = new Set();
    setCovers({});
    Promise.all(entries.map(async ({ id }) => {
      try {
        const photos = await listPhotos(id);
        if (!active || !photos[0]?.blob) return [id, ""];
        const url = URL.createObjectURL(photos[0].blob);
        generated.add(url);
        return [id, url];
      } catch { return [id, ""]; }
    })).then(items => { if (active) setCovers(Object.fromEntries(items)); });
    return () => { active = false; generated.forEach(url => URL.revokeObjectURL(url)); };
  }, dependencies);
  return covers;
}
function MemoryPanel({ prefecture, record, onSave, onClose, readError }) {
  const dialog = useRef(null);
  const initialDraft = useRef({ ...emptyMemory, ...record });
  const [draft, setDraft] = useState(() => ({ ...initialDraft.current }));
  const [error, setError] = useState("");
  const [photos, setPhotos] = useState([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    let active = true;
    listPhotos(prefecture.id)
      .then(rows => { if (active) setPhotos(rows); })
      .catch(() => { if (active) setError("写真を読み込めませんでした。"); });
    return () => { active = false; };
  }, [prefecture.id]);
  async function addPhotos(event) {
    const files = [...event.target.files]; event.target.value = "";
    if (photos.length >= MAX_PHOTOS) return setError("この県には写真を5枚まで保存できます。");
    setPhotoBusy(true); setError("");
    try {
      for (const file of files.slice(0, MAX_PHOTOS - photos.length)) {
        const blob = await compressImage(file);
        await savePhoto({ prefectureId: prefecture.id, blob, createdAt: Date.now() });
      }
      const rows = await listPhotos(prefecture.id); setPhotos(rows);
      if (files.length > MAX_PHOTOS - rows.length) setError("保存できる写真は1県につき最大5枚です。");
    } catch (photoError) { setError(photoError.message || "写真を保存できませんでした。"); }
    finally { setPhotoBusy(false); }
  }
  async function removePhoto(id) { try { await deletePhoto(id); setPhotos(await listPhotos(prefecture.id)); setPreview(null); } catch { setError("写真を削除できませんでした。"); } }
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (opener instanceof Element && opener.isConnected) opener.focus?.();
    };
  }, []);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initialDraft.current);
  function requestClose() {
    if (dirty && !window.confirm("未保存の変更があります。保存せずに閉じますか？")) return;
    onClose();
  }
  function submit(event) {
    event.preventDefault();
    const result = onSave(prefecture.id, draft);
    if (result) setError(result);
    else onClose();
  }
  return <dialog ref={dialog} className="memory-dialog" aria-labelledby="memory-panel-title" aria-describedby="memory-panel-help" onCancel={event => { event.preventDefault(); requestClose(); }}>
    <form onSubmit={submit}>
      <div className="panel-heading"><div><p className="section-kicker">MY TRAVEL MEMORY</p><h2 id="memory-panel-title">{prefecture.name}の思い出</h2></div><button type="button" className="panel-close" onClick={requestClose} autoFocus>閉じる</button></div>
      <p id="memory-panel-help">訪問日や、忘れたくない出来事を残しましょう。
変更は「保存する」で反映されます。閉じると未保存の変更は破棄されます。</p>
      <div className="panel-section"><h3 className="panel-section-title">基本情報</h3>
      <label className="visit-switch"><input type="checkbox" checked={draft.visited} onChange={event => setDraft(previous => ({ ...previous, visited: event.target.checked }))} />訪問済み<span>{draft.visited ? "訪問済み" : "未訪問"}</span></label>
      <button type="button" className={`favorite-toggle${draft.favorite ? " active" : ""}`} aria-pressed={draft.favorite} aria-label={`${prefecture.name}を${draft.favorite ? "お気に入りから外す" : "お気に入りに追加"}`} onClick={() => setDraft(previous => ({ ...previous, favorite: !previous.favorite }))}>★ <span>{draft.favorite ? "お気に入り" : "お気に入りに追加"}</span></button>
      <fieldset className="rating-field"><legend>お気に入り度</legend><div className="rating-stars">{[1,2,3,4,5].map(value => <button key={value} type="button" className={value <= draft.rating ? "selected" : ""} aria-label={`${value}つ星に設定`} aria-pressed={draft.rating === value} onClick={() => setDraft(previous => ({ ...previous, rating: value }))}>★</button>)}</div></fieldset>
      <label htmlFor="visit-date">訪問日</label>
      <div className="visit-date-row">
        <input id="visit-date" type="date" value={draft.visitDate} onChange={event => setDraft(previous => ({ ...previous, visitDate: event.target.value }))} />
        <button type="button" onClick={() => {
          setDraft(previous => ({ ...previous, visited: true, visitDate: todayLocal() }));
          trackEvent("memory_today_fill", { source: "memory_panel" });
        }}>今日を入力</button>
      </div>
      </div>
      <div className="panel-section"><h3 className="panel-section-title">思い出</h3>
      <label htmlFor="memory-text">思い出の文章</label>
      <textarea id="memory-text" rows="5" placeholder="出会った景色、おいしかったもの、旅の思い出…" value={draft.memory} onChange={event => setDraft(previous => ({ ...previous, memory: event.target.value }))} />
      <div className="photo-section"><div className="photo-section-heading"><label>旅の写真</label><span>{photos.length} / {MAX_PHOTOS}枚</span></div>
        <div className="photo-add-actions">
          <label className={`photo-add photo-camera${photoBusy || photos.length >= MAX_PHOTOS ? " disabled" : ""}`}>
            <input type="file" accept="image/*" capture="environment" disabled={photoBusy || photos.length >= MAX_PHOTOS} onChange={event => { trackEvent("memory_photo_camera_open", { source: "memory_panel" }); addPhotos(event); }} />
            {photoBusy ? "保存中…" : photos.length >= MAX_PHOTOS ? "5枚保存済み" : "📷 写真を撮る"}
          </label>
          <label className={`photo-add${photoBusy || photos.length >= MAX_PHOTOS ? " disabled" : ""}`}>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple disabled={photoBusy || photos.length >= MAX_PHOTOS} onChange={event => { trackEvent("memory_photo_library_open", { source: "memory_panel" }); addPhotos(event); }} />
            {photoBusy ? "保存中…" : photos.length >= MAX_PHOTOS ? "5枚保存済み" : "＋ 写真を選ぶ"}
          </label>
        </div>
        {photos.length > 0 && <div className="photo-grid">{photos.map(photo => <div className="photo-thumb" key={photo.id}><PhotoBlobImage blob={photo.blob} loading="lazy" decoding="async" alt={`${prefecture.name}の思い出`} role="button" tabIndex={0} aria-label="写真を拡大する" onClick={() => setPreview(photo)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setPreview(photo); } }} /><button type="button" onClick={() => removePhoto(photo.id)} aria-label="この写真を削除">×</button></div>)}</div>}
      </div></div>

      {draft.travelLogs?.length > 0 && <div className="panel-section travel-log-archive"><h3 className="panel-section-title">旅ログ</h3><p className="panel-note">旅行中モードで残したチェックイン・立ち寄りを時刻順で見返せます。</p>
        <div className="travel-log-archive-list">{draft.travelLogs.map(log => <details key={log.id} className="travel-log-trip">
          <summary><strong>{log.title || "旅行"}</strong><span>{log.startDate || "日程未定"}{log.endDate ? ` 〜 ${log.endDate}` : ""}</span></summary>
          <div className="travel-log-trip-body">{log.days.map((logDay, dayIndex) => <section key={`${log.id}:${logDay.date}:${dayIndex}`} className="travel-log-day">
            <h4>{logDay.date ? new Date(`${logDay.date}T00:00:00`).toLocaleDateString("ja-JP", { month: "long", day: "numeric" }) : logDay.label || `${dayIndex + 1}日目`}</h4>
            <ol>{logDay.entries.map(entry => <li key={entry.id}>
              <time dateTime={entry.at}>{entry.at ? new Date(entry.at).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }) : "--:--"}</time>
              <div><strong>{entry.name}</strong><span>{entry.kind}</span>{entry.memo && <p>「{entry.memo}」</p>}{entry.photoCount > 0 && <small>📷 写真 {entry.photoCount}枚</small>}</div>
            </li>)}</ol>
            <div className="memory-log-share">
              <TravelLogShare
                title={log.title}
                dayLabel={logDay.label || `${dayIndex + 1}日目の旅ログ`}
                dayDate={logDay.date}
                entries={logDay.entries}
                planId={log.id}
              />
            </div>
          </section>)}</div>
        </details>)}</div>
      </div>}
  <details className="panel-section panel-collapsible"><summary className="panel-section-title">旅の詳細</summary>
  <label htmlFor="companions">一緒に行った人</label>
  <input id="companions" type="text" placeholder="家族、友達、一人旅など" value={draft.companions} onChange={event => setDraft(previous => ({ ...previous, companions: event.target.value }))} />
  <label htmlFor="municipalities">行った市町村</label><input id="municipalities" type="text" placeholder="名古屋市、犬山市、常滑市" value={draft.municipalities} onChange={event => setDraft(previous => ({ ...previous, municipalities: event.target.value }))} />
  <label htmlFor="foods">食べたもの</label><input id="foods" type="text" placeholder="味噌カツ、手羽先、ひつまぶし" value={draft.foods} onChange={event => setDraft(previous => ({ ...previous, foods: event.target.value }))} />
  <label htmlFor="recommended-spots">おすすめスポット</label><input id="recommended-spots" type="text" placeholder="名古屋城、犬山城、熱田神宮" value={draft.recommendedSpots} onChange={event => setDraft(previous => ({ ...previous, recommendedSpots: event.target.value }))} />
  </details>
  <details className="panel-section panel-collapsible"><summary className="panel-section-title">行きたい</summary>
  <button type="button" className={`want-toggle${draft.wantToVisit ? " active" : ""}`} aria-pressed={draft.wantToVisit} aria-label={`${prefecture.name}の行きたい状態を切り替え`} onClick={() => setDraft(previous => ({ ...previous, wantToVisit: !previous.wantToVisit }))}>♡ 行きたい</button>
  <label htmlFor="want-reason">行きたい理由</label><textarea id="want-reason" rows="3" placeholder="いつか見たい景色や、旅したい理由" value={draft.wantToVisitReason} onChange={event => setDraft(previous => ({ ...previous, wantToVisitReason: event.target.value }))} />
  <label htmlFor="want-places">行きたい場所メモ</label><textarea id="want-places" rows="3" placeholder="札幌、小樽、富良野" value={draft.wantToVisitPlaces} onChange={event => setDraft(previous => ({ ...previous, wantToVisitPlaces: event.target.value }))} />
  </details>
  <p className="panel-note">未訪問に戻して保存しても、日付と文章は残ります。</p>
  {(error || readError) && <p role="alert" className="storage-error">{error || readError}</p>}
  <button type="submit" className="save-memory" disabled={Boolean(readError)}>{dirty ? "変更を保存する" : "保存する"}</button>
</form>
{preview && <div className="photo-preview" role="dialog" aria-label="写真の拡大表示" onClick={() => setPreview(null)}><PhotoBlobImage blob={preview.blob} decoding="async" alt={`${prefecture.name}の思い出`} /><button type="button" onClick={() => setPreview(null)}>閉じる</button></div>}
</dialog>;
}

function MemoriesList({ visits, onSelect }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const entries = prefectures.filter(({ id }) => visits.records[id]);
  const covers = usePrefectureCovers(entries, [visits.records]);
  const filtered = entries.filter(({ id, name }) => {
    const record = visits.records[id];
    const needle = query.trim().toLocaleLowerCase();
    const matchesQuery = !needle || `${name} ${record.memory}`.toLocaleLowerCase().includes(needle);
    const hasPhoto = Boolean(covers[id]);
    const matchesFilter = filter === "all" || (filter === "visited" && record.visited) || (filter === "unvisited" && !record.visited) || (filter === "photo" && hasPhoto) || (filter === "no-photo" && !hasPhoto) || (filter === "favorite" && record.favorite === true) || (filter === "want" && record.wantToVisit === true);
    return matchesQuery && matchesFilter;
  }).sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, "ja");
    const aDate = visits.records[a.id].visitDate || "";
    const bDate = visits.records[b.id].visitDate || "";
    return sort === "oldest" ? aDate.localeCompare(bDate) : bDate.localeCompare(aDate);
  });
  return <section className="memories-page" aria-labelledby="memories-title"><div className="memories-header"><div><p className="section-kicker">YOUR MEMORIES</p><h1 id="memories-title">思い出一覧</h1></div><p>{filtered.length} / {entries.length}件</p></div><div className="memory-controls"><label className="memory-search">検索<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="都道府県名や思い出を検索" /><button type="button" aria-label="検索をクリア" onClick={() => setQuery("")} disabled={!query}>×</button></label><label>絞り込み<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">すべて</option><option value="visited">訪問済み</option><option value="unvisited">未訪問</option><option value="photo">写真あり</option><option value="no-photo">写真なし</option><option value="favorite">お気に入り</option><option value="want">行きたい</option></select></label><label>並び替え<select value={sort} onChange={event => setSort(event.target.value)}><option value="newest">訪問日の新しい順</option><option value="oldest">訪問日の古い順</option><option value="name">都道府県順</option></select></label></div>{!filtered.length ? <div className="memories-empty" aria-live="polite"><span>⌕</span><h2>{filter === "favorite" && !filtered.length ? "お気に入りの思い出はまだありません" : filter === "want" && !filtered.length ? "行きたい県はまだありません" : entries.length ? "条件に一致する思い出がありません" : "まだ思い出がありません。"}</h2><p>{entries.length ? "検索語や絞り込み条件を変えてみてください。" : "地図から旅の記録を追加してみましょう。"}</p>{!entries.length && <button type="button" onClick={() => onSelect(null)}>地図を見る</button>}</div> : <div className="memory-grid">{filtered.map(({ id, name }) => { const record = visits.records[id]; return <button type="button" className="memory-card" key={id} onClick={() => onSelect(id)}><div className="memory-card-photo">{covers[id] ? <img loading="lazy" decoding="async" src={covers[id]} alt={`${name}の代表写真`} /> : <span aria-hidden="true">⌁</span>}</div><div className="memory-card-body"><div className="memory-card-top"><h2>{name}{record.favorite === true && <span className="favorite-mark" role="img" aria-label="お気に入り">★</span>}</h2><span className={record.visited ? "visited-badge" : "unvisited-badge"}>{record.visited ? "訪問済み" : "未訪問"}</span>{record.wantToVisit === true && <span className="want-badge">行きたい</span>}</div><p className="memory-card-date">{record.visitDate || "訪問日未記録"}</p>{record.rating > 0 && <p className="rating-display" aria-label={`お気に入り度${record.rating}つ星`}>{"★".repeat(record.rating)}{"☆".repeat(5 - record.rating)}</p>}<p className="memory-card-text">{record.memory || "思い出の文章はまだありません。"}</p>{record.companions && <p className="companions-text">一緒に行った人：{record.companions}</p>}{record.municipalities && <p className="companions-text">行った市町村：{record.municipalities}</p>}{record.foods && <p className="companions-text">食べたもの：{record.foods}</p>}{record.recommendedSpots && <p className="companions-text">おすすめスポット：{record.recommendedSpots}</p>}</div></button>; })}</div>}</section>;
}
function WantList({ visits, onSelect, onPlan }) {
  const [region, setRegion] = useState("all");
  const [sort, setSort] = useState("name");
  const entries = prefectures.filter(({ id }) => visits.records[id]?.wantToVisit === true);
  const covers = usePrefectureCovers(entries, [visits.records]);
  const regionIds = region === "all" ? null : new Set((REGIONS.find(([name]) => name === region) || ["", []])[1]);
  const filtered = entries.filter(({ id }) => !regionIds || regionIds.has(id)).sort((a, b) => {
    const ra = visits.records[a.id], rb = visits.records[b.id];
    if (sort === "favorite") return Number(rb.favorite === true) - Number(ra.favorite === true) || a.name.localeCompare(b.name, "ja");
    return a.name.localeCompare(b.name, "ja");
  });
  return <section className="memories-page" aria-labelledby="want-title">
    <div className="memories-header">
      <div><p className="section-kicker">NEXT DESTINATIONS</p><h1 id="want-title">行きたい県</h1></div>
      <p>{filtered.length} / {entries.length}件</p>
    </div>
    <div className="want-plan-guide"><strong>「行きたい」をそのまま旅行計画へ</strong><span>登録した行きたい場所・理由を引き継いで、すぐに旅程作りを始められます。</span></div>
    <div className="memory-controls want-controls">
      <label>地方<select value={region} onChange={event => setRegion(event.target.value)}><option value="all">すべて</option>{REGIONS.map(([name]) => <option key={name} value={name}>{name}</option>)}</select></label>
      <label>並び替え<select value={sort} onChange={event => setSort(event.target.value)}><option value="name">都道府県順</option><option value="favorite">お気に入り優先</option></select></label>
    </div>
    {!filtered.length ? <div className="memories-empty" aria-live="polite"><span>♡</span><h2>行きたい県はまだありません。</h2><p>地図から気になる県を「行きたい」に追加してみましょう。</p></div> : <div className="memory-grid">
      {filtered.map(({ id, name }) => {
        const record = visits.records[id];
        return <article className="memory-card want-list-card" key={id}>
          <button type="button" className="want-list-open" onClick={() => onSelect(id)} aria-label={`${name}の行きたいメモを見る`}>
            <div className="memory-card-photo">{covers[id] ? <img loading="lazy" decoding="async" src={covers[id]} alt={`${name}の代表写真`} /> : <span aria-hidden="true">♡</span>}</div>
            <div className="memory-card-body">
              <div className="memory-card-top"><h2>{name}{record.favorite === true && <span className="favorite-mark" role="img" aria-label="お気に入り">★</span>}</h2><span className="want-badge">行きたい</span></div>
              {record.wantToVisitReason && <p className="want-note">行きたい理由：{record.wantToVisitReason}</p>}
              {record.wantToVisitPlaces && <p className="want-note">行きたい場所：{record.wantToVisitPlaces}</p>}
              {record.visited && <p className="memory-card-date"><span className="visited-badge">訪問済み</span></p>}
              <p className="memory-card-text">{record.memory || "思い出の文章はまだありません。"}</p>
            </div>
          </button>
          <div className="want-list-actions">
            <button type="button" className="want-plan-button" onClick={() => onPlan(id)}>このメモから旅の計画を作る</button>
          </div>
        </article>;
      })}
    </div>}
  </section>;
}
function YearTable({ visits, onSelect }) {
  const [yearFilter, setYearFilter] = useState("all");
  const entries = prefectures.filter(({ id }) => visits.records[id]?.visitDate).sort((a,b) => visits.records[b.id].visitDate.localeCompare(visits.records[a.id].visitDate));
  const years = [...new Set(entries.map(({ id }) => visits.records[id].visitDate.slice(0,4)))];
  const shown = yearFilter === "all" ? entries : entries.filter(({ id }) => visits.records[id].visitDate.startsWith(yearFilter));
  const groups = shown.reduce((out, entry) => { const y=visits.records[entry.id].visitDate.slice(0,4); (out[y] ||= []).push(entry); return out; }, {});
  const mostYear = years.map(y => [y, entries.filter(({id}) => visits.records[id].visitDate.startsWith(y)).length]).sort((a,b)=>b[1]-a[1])[0];
  const covers = usePrefectureCovers(entries, [visits.records]);
  return <section className="memories-page year-table-page" aria-labelledby="year-table-title"><div className="memories-header"><div><p className="section-kicker">YOUR TRAVEL YEARS</p><h1 id="year-table-title">旅行年表</h1></div><label>表示年<select value={yearFilter} onChange={e=>setYearFilter(e.target.value)}><option value="all">すべての年</option>{years.map(y=><option key={y} value={y}>{y}年</option>)}</select></label></div><div className="year-summary"><span>記録のある年数 <strong>{years.length}</strong></span><span>合計訪問県数 <strong>{entries.length}</strong></span>{mostYear && <span>最多記録 <strong>{mostYear[0]}年（{mostYear[1]}件）</strong></span>}</div>{!shown.length ? <div className="memories-empty"><span>⌁</span><h2>まだ旅行記録がありません。</h2><p>訪問日を登録すると、ここに年表が表示されます。</p></div> : <div className="year-groups">{Object.entries(groups).map(([year, items])=><section className="year-group" key={year}><h2>{year}年 <small>{items.length}県訪問</small></h2>{items.map(({id,name})=>{const r=visits.records[id]; return <button type="button" className="year-item" key={id} onClick={()=>onSelect(id)}><time dateTime={r.visitDate}>{new Date(`${r.visitDate}T00:00:00`).toLocaleDateString("ja-JP",{month:"long",day:"numeric"})}</time><div className="year-item-content"><h3>{name}</h3>{r.rating>0&&<p className="rating-display">{"★".repeat(r.rating)}{"☆".repeat(5-r.rating)}</p>}{r.companions&&<p className="companions-text">一緒に行った人：{r.companions}</p>}{r.municipalities&&<p className="companions-text">行った市町村：{r.municipalities}</p>}{r.foods&&<p className="companions-text">食べたもの：{r.foods}</p>}{r.recommendedSpots&&<p className="companions-text">おすすめスポット：{r.recommendedSpots}</p>}<p className="memory-card-text">{r.memory||"思い出の文章はまだありません。"}</p></div>{covers[id]&&<img loading="lazy" decoding="async" src={covers[id]} alt={`${name}の代表写真`} />}</button>;})}</section>)}</div>}</section>;
}
function Ranking({ visits, onSelect }) {
  const entries = prefectures.filter(({ id }) => visits.records[id]?.visited).sort((a, b) => {
    const ra = visits.records[a.id], rb = visits.records[b.id];
    return (rb.rating || 0) - (ra.rating || 0) || (rb.visitDate || "").localeCompare(ra.visitDate || "") || a.name.localeCompare(b.name, "ja");
  });
  const covers = usePrefectureCovers(entries, [visits.records]);
  return <section className="memories-page ranking-page" aria-labelledby="ranking-title"><div className="memories-header"><div><p className="section-kicker">YOUR FAVORITES</p><h1 id="ranking-title">訪問県ランキング</h1></div><p>{entries.length}県</p></div>{!entries.length ? <div className="memories-empty"><span>♧</span><h2>まだランキングに表示できる県がありません。</h2><p>旅の思い出を登録してみましょう。</p></div> : <div className="memory-grid">{entries.map(({ id, name }, index) => { const record = visits.records[id]; const rank = index + 1; return <button type="button" className={`memory-card ranking-card rank-${rank <= 3 ? rank : "other"}`} key={id} onClick={() => onSelect(id)}><div className="memory-card-photo">{covers[id] ? <img loading="lazy" decoding="async" src={covers[id]} alt={`${name}の代表写真`} /> : <span aria-hidden="true">⌁</span>}</div><div className="memory-card-body"><div className="ranking-rank"><strong>{rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `${rank}位`}</strong><span>{record.favorite === true ? "★" : ""}</span></div><div className="memory-card-top"><h2>{name}</h2><span className="visited-badge">訪問済み</span></div><p className="rating-display" aria-label={`お気に入り度${record.rating || 0}つ星`}>{"★".repeat(record.rating || 0)}{"☆".repeat(5 - (record.rating || 0))}</p><p className="memory-card-date">{record.visitDate || "訪問日未記録"}</p><p className="memory-card-text">{record.memory || "思い出の文章はまだありません。"}</p>{record.foods && <p className="companions-text">食べたもの：{record.foods}</p>}{record.recommendedSpots && <p className="companions-text">おすすめスポット：{record.recommendedSpots}</p>}</div></button>; })}</div>}</section>;
}
function Timeline({ visits, onSelect }) {
  const [order, setOrder] = useState("newest");
  const entries = prefectures.filter(({ id }) => visits.records[id]?.visitDate).sort((a, b) => { const diff = visits.records[b.id].visitDate.localeCompare(visits.records[a.id].visitDate); return order === "newest" ? diff : -diff; });
  const covers = usePrefectureCovers(entries, [visits.records]);
  const groups = entries.reduce((result, entry) => { const year = visits.records[entry.id].visitDate.slice(0, 4); (result[year] ||= []).push(entry); return result; }, {});
  return <section className="timeline-page" aria-labelledby="timeline-title"><div className="memories-header"><div><p className="section-kicker">YOUR TRAVEL STORY</p><h1 id="timeline-title">タイムライン</h1></div><label className="timeline-sort">並び順<select value={order} onChange={event => setOrder(event.target.value)}><option value="newest">新しい順</option><option value="oldest">古い順</option></select></label></div>{!entries.length ? <div className="memories-empty"><span>✦</span><h2>まだ日付のある思い出がありません。</h2><p>詳細パネルで訪問日を追加すると、ここに旅の記録が並びます。</p></div> : <div className="timeline-list">{Object.entries(groups).map(([year, yearEntries]) => <section className="timeline-year" key={year}><h2>{year}年</h2>{yearEntries.map(({ id, name }) => { const record = visits.records[id]; return <button type="button" className="timeline-item" key={id} onClick={() => onSelect(id)}><time dateTime={record.visitDate}>{new Date(`${record.visitDate}T00:00:00`).toLocaleDateString("ja-JP", { month: "long", day: "numeric" })}</time><span className="timeline-dot" aria-hidden="true" /><div className="timeline-content"><div className="memory-card-top"><h3>{name}{record.favorite === true && <span className="favorite-mark" role="img" aria-label="お気に入り">★</span>}</h3><span className={record.visited ? "visited-badge" : "unvisited-badge"}>{record.visited ? "訪問済み" : "未訪問"}</span></div><p className="memory-card-text">{record.memory || "思い出の文章はまだありません。"}</p>{record.companions && <p className="companions-text">一緒に行った人：{record.companions}</p>}{record.municipalities && <p className="companions-text">行った市町村：{record.municipalities}</p>}{record.foods && <p className="companions-text">食べたもの：{record.foods}</p>}{record.recommendedSpots && <p className="companions-text">おすすめスポット：{record.recommendedSpots}</p>}{record.rating > 0 && <p className="rating-display" aria-label={`お気に入り度${record.rating}つ星`}>{"★".repeat(record.rating)}{"☆".repeat(5 - record.rating)}</p>}</div>{covers[id] && <img loading="lazy" decoding="async" src={covers[id]} alt={`${name}の代表写真`} />}</button>; })}</section>)}</div>}</section>;

}

const MOBILE_MAP_HIT_IDS = new Set([13, 14, 23, 26, 27, 28, 37, 41, 42, 43, 46, 47]);

function JapanMap({ onSelect, visited, wantToVisitIds, mobileWidth = 680, quickCheckMode = false }) {
  const [activeId, setActiveId] = useState(null);
  const active = prefectures.find(({ id }) => id === activeId);
  return (
    <div className="map-shell" style={{ "--mobile-map-width": `${mobileWidth}px` }}>
    <svg
      className="japan-map"
      viewBox="0 0 800 760"
      role="group"
      aria-labelledby="map-title map-description"
    >
      <title id="map-title">47都道府県の訪問マップ</title>
      <desc id="map-description">
        現在の訪問数は{visited.length}県です。{quickCheckMode ? "かんたんチェック中は、都道府県を選ぶと訪問済みと未訪問を切り替えます。" : "都道府県を選ぶと思い出の詳細パネルを開きます。"}Tabで移動し、Enterまたはスペースで選択できます。沖縄県は左上の別枠に表示しています。
      </desc>
      <path className="inset-line" d="M50 290h210l35-35V100" />
      <text className="map-label" x="66" y="105">
        沖縄
      </text>
      {prefectures.map(({ id, d }) => MOBILE_MAP_HIT_IDS.has(id) && (
        <path
          key={`hit-${id}`}
          className="prefecture-hit-area"
          data-prefecture-id={id}
          d={d}
          aria-hidden="true"
          onPointerDown={() => setActiveId(id)}
          onClick={(event) => onSelect(Number(event.currentTarget.dataset.prefectureId))}
        />
      ))}
      {prefectures.map(({ id, name, d }) => (
        <path
          key={id}
          id={`prefecture-${id}`}
          data-prefecture-id={id}
          className={`prefecture interactive${visited.includes(id) ? " visited" : wantToVisitIds.includes(id) ? " want-to-visit" : ""}`}
          d={d}
          role="button"
          tabIndex={0}
          aria-label={quickCheckMode
            ? `${name}・現在${visited.includes(id) ? "訪問済み" : "未訪問"}。選択して${visited.includes(id) ? "未訪問" : "訪問済み"}に切り替える`
            : `${name}・${visited.includes(id) ? "訪問済み" : "未訪問"}の思い出を開く`}
          aria-haspopup={quickCheckMode ? undefined : "dialog"}
          onClick={(event) =>
            onSelect(Number(event.currentTarget.dataset.prefectureId))
          }
          onMouseEnter={() => setActiveId(id)}
          onMouseLeave={() => setActiveId(null)}
          onFocus={() => setActiveId(id)}
          onBlur={() => setActiveId(null)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              if (!event.repeat) {
                onSelect(Number(event.currentTarget.dataset.prefectureId));
              }
            }
          }}
        >
          <title>
            {name}・{visited.includes(id) ? "訪問済み" : "未訪問"}
          </title>
        </path>
      ))}
    </svg>
    {active && <div className="map-tooltip" role="status"><strong>{active.name}</strong><span>{visited.includes(active.id) ? "訪問済み" : wantToVisitIds.includes(active.id) ? "行きたい" : "未訪問"}</span></div>}
    </div>
  );
}

function HomeTravelSummary({ plan, onClose, onOpenMemory }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (opener instanceof Element && opener.isConnected) opener.focus?.();
    };
  }, []);
  return <dialog ref={dialog} className="home-summary-dialog" aria-label="旅のまとめ" onCancel={event => { event.preventDefault(); onClose(); }}>
    <TravelSummary plan={plan} onClose={onClose} closeLabel="ホームに戻る" onOpenMemory={onOpenMemory} />
  </dialog>;
}

function App({ initialPlanId }) {
  const queryParams = new URLSearchParams(location.search);
  const requestedStart = queryParams.get("start");
  const requestedSource = queryParams.get("from");
  const fromMapShare = queryParams.get("utm_campaign") === "map_share";
  const [requestedPlanId, setRequestedPlanId] = useState(initialPlanId);
  const [requestedTravelMode, setRequestedTravelMode] = useState(false);
  const [requestedPrefectureId, setRequestedPrefectureId] = useState(null);
  const [visits, setVisits] = useState(readVisits);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mobileMapWidth, setMobileMapWidth] = useState(680);
  const [quickCheckMode, setQuickCheckMode] = useState(requestedStart === "check");
  const [quickCheckUndo, setQuickCheckUndo] = useState(null);
  const [lastQuickVisitedId, setLastQuickVisitedId] = useState(null);
  const mapCanvasRef = useRef(null);
  const mobileMapScrollRatio = useRef(0.48);
  const [selectedId, setSelectedId] = useState(null);
  const [homePhotoCount, setHomePhotoCount] = useState(0);
  const [homePhotoCounts, setHomePhotoCounts] = useState({});
  const [summaryPlan, setSummaryPlan] = useState(null);
  const [shareSiteMessage, setShareSiteMessage] = useState("");
  const [installPrompt, setInstallPrompt] = useState(null);
  const [view, setView] = useState(initialPlanId || requestedStart === "plan" ? "plans" : requestedStart === "backup" ? "backup" : "map");
  useEffect(() => {
    trackEvent("app_tab_view", { source: "navigation", action: view });
  }, [view]);
  const [visitGoal, setVisitGoal] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(VISIT_GOAL_KEY));
      return VISIT_GOALS.includes(saved) ? saved : 47;
    } catch { return 47; }
  });
  const [goalStorageError, setGoalStorageError] = useState("");
  const [achievementShareStatus, setAchievementShareStatus] = useState("");
  function changeVisitGoal(event) {
    const next = Number(event.target.value);
    if (!VISIT_GOALS.includes(next)) return;
    setVisitGoal(next);
    trackEvent("visit_goal_changed", { source: "goal" });
    try {
      localStorage.setItem(VISIT_GOAL_KEY, String(next));
      setGoalStorageError("");
    } catch {
      setGoalStorageError("このブラウザでは目標を保存できません。画面を閉じると初期値に戻る場合があります。");
    }
  }
  const visited = prefectures.filter(({ id }) => visits.records[id]?.visited).map(({ id }) => id);
  const count = visited.length;
  const wantToVisitIds = prefectures.filter(({ id }) => visits.records[id]?.wantToVisit && !visits.records[id]?.visited).map(({ id }) => id);
  const { percent, title: travelTitle } = getTravelAchievement(count);
  const completedRegions = REGIONS.filter(([, ids]) => ids.every(id => visited.includes(id)));
  const goal = goalProgress(count, visitGoal);
  const nextDestinations = suggestDestinations(prefectures, visited, REGIONS, wantToVisitIds, 3);
  async function saveAchievementCard() {
    try {
      await downloadAchievementCard({ count, title: travelTitle, goal: visitGoal });
      setAchievementShareStatus("達成カードをPNG画像で保存しました。");
      trackEvent("achievement_card_saved", { source: "goal" });
    } catch {
      setAchievementShareStatus("画像を保存できませんでした。別のブラウザでお試しください。");
    }
  }
  async function shareAchievementCard() {
    const text = achievementShareText(count, visitGoal);
    try {
      if (navigator.share) await navigator.share({ title: "旅図帳の旅の達成", text, url: "https://tabinuri-map.vercel.app/" });
      else await navigator.clipboard.writeText(text + "\nhttps://tabinuri-map.vercel.app/");
      setAchievementShareStatus(navigator.share ? "共有画面を開きました。" : "共有する文章をコピーしました。");
      trackEvent("achievement_card_shared", { source: "goal" });
    } catch (error) {
      if (error?.name !== "AbortError") setAchievementShareStatus("共有できませんでした。画像を保存してから投稿できます。");
    }
  }
  const today = todayLocal();
  const allPlans = loadPlans().plans;
  const lastBackupAt = localStorage.getItem("tabizucho_last_backup_at") || "";
  const backupAge = lastBackupAt ? Date.now() - new Date(lastBackupAt).getTime() : Infinity;
  const backupRecommended = (count >= 3 || homePhotoCount > 0 || allPlans.length > 0) && backupAge > 1000 * 60 * 60 * 24 * 30;
  const planningPlans = allPlans.filter(plan => plan.status === "planning");
  const nextTrip = [...planningPlans].sort((a, b) => {
    const aOngoing = a.startDate && a.startDate <= today && (!a.endDate || a.endDate >= today);
    const bOngoing = b.startDate && b.startDate <= today && (!b.endDate || b.endDate >= today);
    if (aOngoing !== bOngoing) return aOngoing ? -1 : 1;
    const aFuture = a.startDate && a.startDate >= today;
    const bFuture = b.startDate && b.startDate >= today;
    if (aFuture !== bFuture) return aFuture ? -1 : 1;
    if (aFuture && bFuture) return a.startDate.localeCompare(b.startDate);
    if (Boolean(a.startDate) !== Boolean(b.startDate)) return a.startDate ? -1 : 1;
    return (b.updatedAt || "").localeCompare(a.updatedAt || "");
  })[0] || null;
  const nextTripCountdown = (() => {
    if (!nextTrip?.startDate) return "出発日未定";
    const start = new Date(`${nextTrip.startDate}T00:00:00`);
    const current = new Date(`${today}T00:00:00`);
    const days = Math.round((start - current) / 86400000);
    if (days === 0) return "今日出発";
    if (days > 0) return `出発まであと${days}日`;
    if (!nextTrip.endDate || nextTrip.endDate >= today) return "旅行中";
    return "日程を確認";
  })();
  const nextTripIsOngoing = Boolean(nextTrip?.startDate && nextTrip.startDate <= today && (!nextTrip.endDate || nextTrip.endDate >= today));
  const nextTripTodayDay = nextTripIsOngoing ? (nextTrip?.days || []).find(day => day.date === today) || null : null;
  const nextTripTodayItems = nextTripTodayDay?.items || [];
  const nextTripTodayDoneCount = nextTripTodayItems.filter(item => item.completedAt || item.checkedInAt).length;
  const nextTripTodayNextItem = nextTripTodayItems.find(item => !item.completedAt && !item.checkedInAt) || null;

  const recentTrip = allPlans
    .filter(plan => plan.status === "completed" || plan.travelBookSavedAt)
    .sort((a, b) => (b.travelBookSavedAt || b.endDate || b.updatedAt || "").localeCompare(a.travelBookSavedAt || a.endDate || a.updatedAt || ""))[0] || null;
  const recentTripEntries = recentTrip ? (recentTrip.days || []).flatMap(day => [
    ...(day.items || []).filter(item => item.checkedInAt || item.completedAt).map(item => ({
      name: item.name || "",
      photoCount: Math.max(0, Number(item.travelPhotoCount) || 0),
    })),
    ...(day.extraStops || []).filter(stop => stop.visitedAt).map(stop => ({
      name: stop.name || "",
      photoCount: Math.max(0, Number(stop.travelPhotoCount) || 0),
    })),
  ]) : [];
  const recentTripPlaceCount = new Set(recentTripEntries.map(entry => entry.name.trim()).filter(Boolean)).size;
  const recentTripPhotoCount = recentTripEntries.reduce((sum, entry) => sum + entry.photoCount, 0);
  const travelLogCount = Object.values(visits.records).reduce((total, record) =>
    total + (record.travelLogs || []).reduce((tripTotal, log) =>
      tripTotal + (log.days || []).reduce((dayTotal, logDay) => dayTotal + (logDay.entries || []).length, 0), 0), 0);
  const currentYear = today.slice(0, 4);
  const currentMonth = today.slice(0, 7);
  const completedPlans = allPlans.filter(plan => plan.status === "completed" || plan.travelBookSavedAt);
  const planActivityDate = plan => plan.endDate || plan.startDate || (typeof plan.travelBookSavedAt === "string" ? plan.travelBookSavedAt.slice(0, 10) : "");
  const thisMonthTrips = completedPlans.filter(plan => planActivityDate(plan).startsWith(currentMonth)).length;
  const thisYearTrips = completedPlans.filter(plan => planActivityDate(plan).startsWith(currentYear)).length;
  const thisYearPrefectureIds = new Set([
    ...completedPlans.filter(plan => planActivityDate(plan).startsWith(currentYear) && validIds.has(plan.prefectureId)).map(plan => plan.prefectureId),
    ...Object.entries(visits.records)
      .filter(([, record]) => record.visited && typeof record.visitDate === "string" && record.visitDate.startsWith(currentYear))
      .map(([id]) => Number(id)),
  ]);
  const hasThisYearActivity = thisYearTrips > 0 || thisYearPrefectureIds.size > 0;
  const firstUse = Object.keys(visits.records).length === 0 && allPlans.length === 0;
  const wantedPreview = prefectures.filter(({ id }) => wantToVisitIds.includes(id)).slice(0, 3);
  const memorySuggestions = prefectures
    .filter(({ id }) => visits.records[id]?.visited)
    .map(prefecture => {
      const record = visits.records[prefecture.id] || {};
      const needsText = !record.memory?.trim();
      const needsPhoto = !homePhotoCounts[prefecture.id];
      return { ...prefecture, visitDate: record.visitDate || "", needsText, needsPhoto };
    })
    .filter(item => item.needsText || item.needsPhoto)
    .sort((a, b) => b.visitDate.localeCompare(a.visitDate) || a.id - b.id)
    .slice(0, 3);

  useEffect(() => {
    let active = true;
    photoRequest("readonly", store => store.getAll())
      .then(rows => {
        if (!active) return;
        setHomePhotoCount(rows.length);
        const counts = {};
        rows.forEach(row => {
          if (validIds.has(Number(row.prefectureId))) counts[row.prefectureId] = (counts[row.prefectureId] || 0) + 1;
        });
        setHomePhotoCounts(counts);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [visits.records]);

  useEffect(() => {
    if (view !== "map" || !window.matchMedia("(max-width: 600px)").matches) return;
    const element = mapCanvasRef.current;
    if (!element) return;
    const frame = requestAnimationFrame(() => {
      const max = Math.max(0, element.scrollWidth - element.clientWidth);
      if (max > 0) element.scrollLeft = max * mobileMapScrollRatio.current;
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);

  useEffect(() => {
    if (fromMapShare) trackEvent("share_landing_viewed", { source: "map_share" });
  }, [fromMapShare]);

  useEffect(() => {
    if (requestedStart !== "check") return;
    trackEvent("seo_quick_check_landing", { source: requestedSource || "seo" });
    const frame = requestAnimationFrame(() => {
      const heading = document.getElementById("map-heading");
      if (!heading) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [requestedStart, requestedSource]);

  useEffect(() => {
    if (!quickCheckUndo) return;
    const timer = window.setTimeout(() => setQuickCheckUndo(null), 5000);
    return () => window.clearTimeout(timer);
  }, [quickCheckUndo]);

  useEffect(() => {
    const captureInstallPrompt = event => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const installed = () => {
      setInstallPrompt(null);
      trackEvent("app_installed", { result: "success" });
    };
    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  function moveMobileMap(position) {
    const element = mapCanvasRef.current;
    if (!element) return;
    const max = Math.max(0, element.scrollWidth - element.clientWidth);
    const ratio = position === "west" ? 0 : position === "east" ? 1 : 0.48;
    mobileMapScrollRatio.current = ratio;
    element.scrollTo({ left: max * ratio, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function zoomMobileMap(direction) {
    const element = mapCanvasRef.current;
    const oldMax = element ? Math.max(0, element.scrollWidth - element.clientWidth) : 0;
    const positionRatio = element && oldMax > 0 ? element.scrollLeft / oldMax : 0.48;
    setMobileMapWidth(current => Math.max(680, Math.min(1020, current + direction * 170)));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const updated = mapCanvasRef.current;
      if (!updated) return;
      const newMax = Math.max(0, updated.scrollWidth - updated.clientWidth);
      updated.scrollLeft = newMax * positionRatio;
    }));
  }

  function toggleVisitedQuick(id) {
    const current = { ...emptyMemory, ...(visits.records[id] || {}) };
    const previousVisited = current.visited === true;
    const nextVisited = !previousVisited;
    const result = saveMemory(id, { ...current, visited: nextVisited });
    if (!result) {
      const name = prefectures.find(prefecture => prefecture.id === id)?.name || "この県";
      setQuickCheckUndo({ id, previousVisited, name });
      if (nextVisited) setLastQuickVisitedId(id);
      trackEvent("map_quick_check", { source: "map", result: nextVisited ? "visited" : "unvisited" });
    }
  }

  function undoQuickCheck() {
    if (!quickCheckUndo) return;
    const current = { ...emptyMemory, ...(visits.records[quickCheckUndo.id] || {}) };
    const result = saveMemory(quickCheckUndo.id, { ...current, visited: quickCheckUndo.previousVisited });
    if (!result) {
      trackEvent("map_quick_check_undo", { source: "map", result: "success" });
      setQuickCheckUndo(null);
    }
  }

  function saveMemory(id, draft, source = visits) {
    if (visits.error) return visits.error;
    if (!validIds.has(id)) return "都道府県を選び直してください。";
    const records = { ...source.records, [id]: { ...draft, importedTripPlanIds: importedIds([...(source.records[id]?.importedTripPlanIds || []), ...(draft.importedTripPlanIds || [])]) } };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      return "保存できませんでした。入力内容はこのパネルに残っています。空き容量やブラウザー設定を確認して、もう一度保存してください。";
    }
    setVisits({ records, error: "", announcement: `${prefectures.find(prefecture => prefecture.id === id).name}の思い出を保存しました。` });
    return "";
  }

  function importTrip(plan, values) {
    const source = readVisits();
    if (source.error) return { error: source.error };
    const previous = Object.entries(source.records).find(([, record]) => importedIds(record.importedTripPlanIds).includes(plan.id));
    if (previous) { setVisits(source); return { already: true, prefectureId: Number(previous[0]) }; }
    if (!validIds.has(plan.prefectureId)) return { error: "行き先を選んでください。" };
    const record = mergeTripMemory({ ...emptyMemory, ...source.records[plan.prefectureId] }, plan, values);
    const error = saveMemory(plan.prefectureId, record, source);
    return { error, prefectureId: plan.prefectureId };
  }

  async function installApp() {
    if (!installPrompt) return;
    trackEvent("app_install_prompt", { source: "home", action: "open" });
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice?.outcome === "accepted") {
      trackEvent("app_install_prompt", { source: "home", result: "accepted" });
      setInstallPrompt(null);
    } else {
      trackEvent("app_install_prompt", { source: "home", result: "dismissed" });
    }
  }

  async function shareSite() {
    const url = `${location.origin}/`;
    const data = {
      title: "旅図帳",
      text: "日本地図に旅の思い出を残せて、AIで旅行計画や旅のしおりも作れる無料の旅サービス「旅図帳」",
      url,
    };
    setShareSiteMessage("");
    try {
      if (navigator.share) {
        await navigator.share(data);
        setShareSiteMessage("共有メニューを開きました。");
        trackEvent("site_share_opened", { source: "home_share" });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareSiteMessage("旅図帳のURLをコピーしました。");
        trackEvent("site_share_copied", { source: "home_share" });
        return;
      }
      window.prompt("このURLをコピーして友達に送ってください。", url);
      trackEvent("site_share_opened", { source: "home_share" });
    } catch (shareError) {
      if (shareError?.name !== "AbortError") setShareSiteMessage("共有できませんでした。もう一度お試しください。");
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">
        メインコンテンツへ
      </a>
      <header className="site-header">
        <a className="brand" href="./" aria-label="旅図帳 ホーム">
          <span className="brand-icon">
  <Icon name="map" />
  </span>
  旅図帳<span className="brand-dot">.</span>
</a>
<span className="header-note">わたしだけの、旅の地図。</span>
</header>
<main id="main">
<nav className="view-tabs" aria-label="表示切り替え" onClickCapture={event => { if (view === "plans" && event.target.closest("button") && !window.dispatchEvent(new Event("trip-plan-leave", { cancelable: true }))) { event.preventDefault(); event.stopPropagation(); } }}>
  <button type="button" className={view === "map" ? "active" : ""} aria-current={view === "map" ? "page" : undefined} onClick={() => setView("map")}><Icon name="map" className="nav-icon" /><span>地図</span></button>
  <button type="button" className={view === "memories" ? "active" : ""} aria-current={view === "memories" ? "page" : undefined} onClick={() => setView("memories")}><Icon name="camera" className="nav-icon" /><span>思い出</span></button>
  <button type="button" className={view === "want" ? "active" : ""} aria-current={view === "want" ? "page" : undefined} onClick={() => setView("want")}><Icon name="pin" className="nav-icon" /><span>行きたい</span></button>
  <button type="button" className={view === "plans" ? "active" : ""} aria-current={view === "plans" ? "page" : undefined} onClick={() => { trackEvent("nav_trip_plans_open", { source: "main_nav" }); setView("plans"); }}><Icon name="calendar" className="nav-icon" /><span>旅の計画</span></button>
  <details className={["ranking", "year", "timeline", "backup"].includes(view) ? "view-more active" : "view-more"}>
    <summary aria-label="その他の表示を開く"><Icon name="more" className="nav-icon" /><span>その他</span></summary>
    <div className="view-more-menu">
      <button type="button" className={view === "ranking" ? "active" : ""} aria-current={view === "ranking" ? "page" : undefined} onClick={() => setView("ranking")}>ランキング</button>
      <button type="button" className={view === "year" ? "active" : ""} aria-current={view === "year" ? "page" : undefined} onClick={() => setView("year")}>旅行年表</button>
      <button type="button" className={view === "timeline" ? "active" : ""} aria-current={view === "timeline" ? "page" : undefined} onClick={() => setView("timeline")}>タイムライン</button>
      <button type="button" className={view === "backup" ? "active" : ""} aria-current={view === "backup" ? "page" : undefined} onClick={() => setView("backup")}>データ管理</button>
    </div>
  </details>
</nav>
{view === "plans" ? <React.Suspense fallback={<section className="route-loading" role="status">旅行計画を読み込んでいます…</section>}><TripPlans onImport={importTrip} onOpenMemory={setSelectedId} initialPlanId={requestedPlanId} onInitialPlanOpened={() => setRequestedPlanId(null)} initialTravelMode={requestedTravelMode} onInitialTravelModeOpened={() => setRequestedTravelMode(false)} initialPrefectureId={requestedPrefectureId} initialPrefecturePlaces={requestedPrefectureId ? visits.records[requestedPrefectureId]?.wantToVisitPlaces || "" : ""} initialPrefectureReason={requestedPrefectureId ? visits.records[requestedPrefectureId]?.wantToVisitReason || "" : ""} onInitialPrefectureOpened={() => setRequestedPrefectureId(null)} /></React.Suspense> : view === "backup" ? <React.Suspense fallback={<section className="route-loading" role="status">データ管理を読み込んでいます…</section>}><DataBackup onRestored={() => { setVisits(readVisits()); try { const saved = Number(localStorage.getItem(VISIT_GOAL_KEY)); setVisitGoal(VISIT_GOALS.includes(saved) ? saved : 47); } catch {} setView("map"); }} /></React.Suspense> : view === "year" ? <YearTable visits={visits} onSelect={setSelectedId} /> : view === "ranking" ? <Ranking visits={visits} onSelect={setSelectedId} /> : view === "timeline" ? <Timeline visits={visits} onSelect={setSelectedId} /> : view === "want" ? <WantList visits={visits} onSelect={setSelectedId} onPlan={id => { trackEvent("want_list_plan_start", { source: "want_list" }); setRequestedPrefectureId(id); setView("plans"); }} /> : view === "memories" ? <MemoriesList visits={visits} onSelect={(id) => { if (id === null) setView("map"); else setSelectedId(id); }} /> : <>
<section className="intro" aria-labelledby="home-title">
  <p className="eyebrow"><span /> TABIZUCHO · YOUR TRAVEL COMPANION</p>
  <h1 id="home-title">
    旅行の計画も、
    <wbr />
    <span>日本地図の旅の記録も。</span>
  </h1>
  <p className="intro-copy">これから行く場所を計画して、行った県や写真・思い出を地図に残す。<br />旅の前も、旅の後も。ひとつの無料Webアプリで。</p>
  <p className="intro-free">会員登録なし・スマホでもPCでも使えます</p>
  <p className="intro-choice-heading">何から始めますか？</p>
  <div className="intro-actions" aria-label="目的から始める">
    <button type="button" className="intro-primary" onClick={() => { trackEvent("home_plan_cta", { source: "hero" }); setView("plans"); }}>
      <span>PLAN YOUR TRIP</span>
      <strong>これからの旅を計画する</strong>
      <small>行き先・日程・旅のしおり</small>
    </button>
    <button type="button" className="intro-secondary" onClick={() => {
      setQuickCheckMode(true);
      trackEvent("home_quick_check_start", { source: "hero" });
      requestAnimationFrame(() => {
        const heading = document.getElementById("map-heading");
        if (!heading) return;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      });
    }}>
      <span>RECORD YOUR TRIP</span>
      <strong>日本地図に旅を残す</strong>
      <small>行った県・写真・思い出</small>
    </button>
  </div>
  <div className="intro-fast-links" aria-label="ほかの始め方">
    <a href="/demo.html" onClick={() => trackEvent("demo_opened", { source: "hero" })}>まずはお試しモードで体験する</a>
    <a href="/prefecture-check.html">47都道府県を一覧でチェックする</a>
    <a href="/how-to-use.html">初めての方へ・使い方を見る</a>
  </div>
  {count > 0 && <p className="intro-returning">すでに <strong>{count}県</strong> の訪問記録があります。<a href="#map-heading">旅の地図の続きを見る</a></p>}
  {installPrompt && <button type="button" className="home-install-button" onClick={installApp}>
    <span aria-hidden="true">＋</span> ホーム画面に追加してすぐ開く
  </button>}
</section>
{backupRecommended && <section className="backup-reminder" aria-labelledby="backup-reminder-title">
  <div>
    <p className="section-kicker">KEEP YOUR MEMORIES SAFE</p>
    <h2 id="backup-reminder-title">旅の記録をバックアップしておきましょう</h2>
    <p>旅図帳の記録や写真はこのブラウザに保存されています。端末の変更やサイトデータ削除に備えて、バックアップファイルを保管できます。</p>
  </div>
  <button type="button" onClick={() => { trackEvent("backup_reminder_opened", { source: "home" }); setView("backup"); }}>バックアップする</button>
</section>}
{fromMapShare && <section className="share-landing-card" aria-labelledby="share-landing-title">
  <div>
    <p className="section-kicker">YOUR TURN</p>
    <h2 id="share-landing-title">あなたは何県行った？</h2>
    <p>友達の旅マップを見たあとは、自分の訪問県もタップだけでチェックできます。</p>
  </div>
  <button type="button" onClick={() => {
    setQuickCheckMode(true);
    trackEvent("share_landing_cta", { source: "map_share", action: "quick_check" });
    requestAnimationFrame(() => document.getElementById("map-heading")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start"
    }));
  }}>自分も行った県をチェック</button>
</section>}
{nextTrip && <section className="next-trip-card" aria-labelledby="next-trip-title">
  <div className="next-trip-copy">
    <p className="section-kicker">NEXT TRIP</p>
    <div className="next-trip-heading">
      <div>
        <span className="next-trip-countdown">{nextTripCountdown}</span>
        <h2 id="next-trip-title">{nextTrip.title || "次の旅行"}</h2>
      </div>
      <span className="next-trip-prefecture">{prefectures.find(prefecture => prefecture.id === nextTrip.prefectureId)?.name || "行き先未設定"}</span>
    </div>
    <p>{nextTrip.startDate || "出発日未定"}{nextTrip.endDate ? ` 〜 ${nextTrip.endDate}` : ""}</p>
    {nextTripIsOngoing && nextTripTodayDay && <div className="next-trip-today" aria-label="今日の予定">
      <div className="next-trip-today-head">
        <strong>今日の予定</strong>
        <span>{nextTripTodayDoneCount} / {nextTripTodayItems.length} 完了</span>
      </div>
      {nextTripTodayNextItem
        ? <p><time>{nextTripTodayNextItem.time || "時刻未定"}</time><span>次：{nextTripTodayNextItem.name}</span></p>
        : <p className="complete"><span>✓ 今日の予定はすべて完了しました</span></p>}
    </div>}
  </div>
  <div className="next-trip-actions">
    {nextTripIsOngoing && <button type="button" className="next-trip-travel" onClick={() => {
      trackEvent("home_travel_mode_cta", { source: "next_trip" });
      setRequestedTravelMode(true);
      setRequestedPlanId(nextTrip.id);
      setView("plans");
    }}>旅行中モードを開く</button>}
    <button type="button" className={nextTripIsOngoing ? "next-trip-plan-secondary" : "next-trip-plan-primary"} onClick={() => {
      setRequestedTravelMode(false);
      setRequestedPlanId(nextTrip.id);
      setView("plans");
    }}>{nextTripIsOngoing ? "計画を見る" : "旅の計画を開く"}</button>
  </div>
</section>}
{recentTrip && <section className="recent-trip-card" aria-labelledby="recent-trip-title">
  <div>
    <p className="section-kicker">RECENT TRIP</p>
    <div className="recent-trip-heading">
      <h2 id="recent-trip-title">{recentTrip.title || "最近の旅"}</h2>
      <span>{prefectures.find(prefecture => prefecture.id === recentTrip.prefectureId)?.name || "旅行"}</span>
    </div>
    <p>{recentTrip.startDate || "日程未定"}{recentTrip.endDate ? ` 〜 ${recentTrip.endDate}` : ""}</p>
    <div className="recent-trip-mini-stats">
      <span><strong>{recentTripPlaceCount}</strong>か所</span>
      <span><strong>{recentTripPhotoCount}</strong>枚の写真</span>
      <span><strong>{recentTripEntries.length}</strong>件の旅ログ</span>
    </div>
  </div>
  <div className="recent-trip-actions">
    <button type="button" className="recent-trip-summary-button" onClick={() => { trackEvent("home_trip_summary_open", { source: "recent_trip" }); setSummaryPlan(recentTrip); }}>旅のまとめを見る</button>
    <button type="button" onClick={() => setSelectedId(recentTrip.prefectureId)}>思い出を見る</button>
  </div>
</section>}

{wantedPreview.length > 0 && <section className="home-wanted-card" aria-labelledby="home-wanted-title">
  <div className="home-wanted-heading">
    <div><p className="section-kicker">WANT TO VISIT</p><h2 id="home-wanted-title">次に行きたい場所</h2></div>
    <button type="button" onClick={() => setView("want")}>すべて見る</button>
  </div>
  <div className="home-wanted-list">{wantedPreview.map(prefecture => {
    const record = visits.records[prefecture.id] || {};
    return <article key={prefecture.id}>
      <button type="button" className="home-wanted-open" onClick={() => setSelectedId(prefecture.id)} aria-label={`${prefecture.name}の行きたいメモを見る`}>
        <strong>{prefecture.name}</strong>
        <span>{record.wantToVisitPlaces || record.wantToVisitReason || "次の旅の候補"}</span>
      </button>
      <button type="button" className="home-wanted-plan" onClick={() => {
        trackEvent("home_wanted_plan_start", { source: "wanted_card" });
        setRequestedPrefectureId(prefecture.id);
        setView("plans");
      }}>この県で旅を計画</button>
    </article>;
  })}</div>
</section>}

{memorySuggestions.length > 0 && <section className="home-memory-suggestions" aria-labelledby="home-memory-suggestions-title">
  <div className="home-memory-suggestions-heading">
    <div><p className="section-kicker">COMPLETE YOUR MEMORIES</p><h2 id="home-memory-suggestions-title">思い出をもう少し残しませんか？</h2></div>
    <span>{memorySuggestions.length}件</span>
  </div>
  <div className="home-memory-suggestions-list">{memorySuggestions.map(item => <article key={item.id}>
    <div>
      <strong>{item.name}</strong>
      {item.visitDate && <small>{item.visitDate}</small>}
      <p>{item.needsPhoto && <span>📷 写真を追加</span>}{item.needsText && <span>✍️ ひとことを書く</span>}</p>
    </div>
    <button type="button" onClick={() => { trackEvent("home_memory_finish_open", { source: "home_prompt" }); setSelectedId(item.id); }}>思い出を仕上げる</button>
  </article>)}</div>
</section>}

{hasThisYearActivity && <section className="home-period-stats" aria-labelledby="home-period-stats-title">
  <div className="home-period-heading">
    <div><p className="section-kicker">THIS YEAR</p><h2 id="home-period-stats-title">{currentYear}年の旅</h2></div>
    <button type="button" onClick={() => setView("year")}>旅行年表を見る</button>
  </div>
  <div className="home-period-grid">
    <div><span>今月の旅</span><strong>{thisMonthTrips}<small>回</small></strong></div>
    <div><span>今年の旅</span><strong>{thisYearTrips}<small>回</small></strong></div>
    <div><span>今年行った県</span><strong>{thisYearPrefectureIds.size}<small>県</small></strong></div>
  </div>
</section>}

<section className="progress-card" aria-label="旅の進捗">
  <div className="progress-heading">
    <span className="section-kicker">
      <Icon name="pin" />
      これまでの足あと
    </span>
    <span className="progress-total">
      47都道府県中{" "}
      <strong>
        {count}
        <span>県訪問</span>
      </strong>
    </span>
  </div>
  <p className={`national-goal${count === prefectures.length ? " complete" : ""}`}>{count === prefectures.length ? "日本全国制覇！" : `全国制覇まであと${prefectures.length - count}県`}</p>
  <div className="progress-bottom">
    <progress
      value={count}
      max={prefectures.length}
      aria-label={`全国の達成率 ${percent}%（47都道府県中${count}県訪問）`}
    />
    <span className="achievement-percent">達成率 {percent}%</span>
  </div>
  <p className="travel-title"><span>現在の称号</span><strong>{travelTitle}</strong></p>
  {completedRegions.length > 0 && <ul className="region-badges" aria-label="制覇した地方">
    {completedRegions.map(([name]) => <li key={name}>{name}{name === "北海道" ? "" : "地方"} 制覇</li>)}
  </ul>}
  <div className="region-progress" aria-label="地方別の進捗">
    {REGIONS.map(([name, ids]) => { const done = ids.filter(id => visited.includes(id)).length; const complete = done === ids.length; return <div className={`region-item${complete ? " complete" : ""}`} key={name}><div className="region-label"><span>{name}</span><strong>{complete ? "達成" : `${done} / ${ids.length}`}</strong></div><progress value={done} max={ids.length} aria-label={`${name}${done} / ${ids.length}`} /></div>; })}
  </div>

</section>
<p className="sr-only" role="status">
  {visits.announcement ?? ""}
</p>
{(visits.error) && (
  <p className="storage-error" role="alert">
    {visits.error}
  </p>
)}
<section className="map-card" aria-labelledby="map-heading">
  <div className="map-heading">
    <div>
      <p className="section-kicker">MY TRAVEL MAP</p>
      <h2 id="map-heading" tabIndex={-1}>あなたの旅の地図</h2>
    </div>
    <span className="legend">
      <i />
      未訪問
      <i className="visited-swatch" />
      訪問済み
    </span>
  </div>
  <p className="map-help">
    {quickCheckMode ? "かんたんチェック中：県をタップすると訪問済み／未訪問をすぐ切り替えられます。" : "県をタップ・クリックして、訪問状態や思い出を記録できます。"}
    <span className="map-mobile-tip">スマホでは地図を左右にスワイプできます。県を大きく表示してタップしてください。</span>
    <br />
    <a href="#prefecture-picker" onClick={() => setPickerOpen(true)}>
      小さな県は一覧から選択
    </a>{" "}
    · Tabで移動、Enter／スペースで詳細を開く
  </p>
  <div className="map-quick-check">
    <button type="button" className={quickCheckMode ? "active" : ""} aria-pressed={quickCheckMode} onClick={() => {
      setQuickCheckMode(current => !current);
      trackEvent("map_quick_check_mode", { source: "map", action: quickCheckMode ? "off" : "on" });
    }}>
      {quickCheckMode ? "✓ かんたんチェック中" : "✓ 訪問県をかんたんチェック"}
    </button>
    <span>{quickCheckMode ? "タップだけで地図を塗れます。もう一度押すと通常モードに戻ります。" : "思い出を書かず、まず行った県だけ登録したい人向けです。"}</span>
    {quickCheckMode && count > 0 && <div className="quick-check-next-actions" aria-label="チェック後にできること">
      <span>次にできること</span>
      <button type="button" onClick={() => {
        const targetId = lastQuickVisitedId || visited[visited.length - 1];
        if (!targetId) return;
        setQuickCheckMode(false);
        setSelectedId(targetId);
        trackEvent("quick_check_next_action", { source: "map", action: "memory" });
      }}>思い出・写真を追加</button>
      <button type="button" className="map-quick-share" onClick={() => {
        trackEvent("quick_check_share_cta", { source: "map" });
        setQuickCheckMode(false);
        setQuickCheckUndo(null);
        requestAnimationFrame(() => document.getElementById("travel-share")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
      }}>旅マップを共有</button>
    </div>}
  </div>
  <div className="map-mobile-jumps" aria-label="地図の表示位置">
    <button type="button" onClick={() => moveMobileMap("west")}>← 西側</button>
    <button type="button" onClick={() => moveMobileMap("center")}>中央</button>
    <button type="button" onClick={() => moveMobileMap("east")}>東側 →</button>
  </div>
  <div className="map-mobile-zoom" aria-label="地図の拡大縮小">
    <button type="button" disabled={mobileMapWidth <= 680} onClick={() => zoomMobileMap(-1)}>− 小さく</button>
    <span>{Math.round((mobileMapWidth / 680) * 100)}%</span>
    <button type="button" disabled={mobileMapWidth >= 1020} onClick={() => zoomMobileMap(1)}>＋ 大きく</button>
  </div>
  <label className="map-mobile-select">
    <span>押しにくい県は名前から選ぶ</span>
    <select defaultValue="" onChange={event => {
      const id = Number(event.target.value);
      if (!id) return;
      if (quickCheckMode) {
        toggleVisitedQuick(id);
      } else {
        trackEvent("mobile_prefecture_select", { source: "map" });
        setSelectedId(id);
      }
      event.target.value = "";
    }}>
      <option value="">都道府県を選択</option>
      {prefectures.map(prefecture => <option key={prefecture.id} value={prefecture.id}>{prefecture.name}{visited.includes(prefecture.id) ? "（訪問済み）" : wantToVisitIds.includes(prefecture.id) ? "（行きたい）" : ""}</option>)}
    </select>
  </label>
  <div className="map-canvas" ref={mapCanvasRef} onScroll={event => {
    if (!window.matchMedia("(max-width: 600px)").matches) return;
    const element = event.currentTarget;
    const max = Math.max(0, element.scrollWidth - element.clientWidth);
    if (max > 0) mobileMapScrollRatio.current = element.scrollLeft / max;
  }}>
    <JapanMap onSelect={id => {
      if (quickCheckMode) {
        toggleVisitedQuick(id);
        return;
      }
      trackEvent("map_prefecture_opened", { source: "map" });
      setSelectedId(id);
    }} visited={visited} wantToVisitIds={wantToVisitIds} mobileWidth={mobileMapWidth} quickCheckMode={quickCheckMode} />
    <div className="map-message">
      <span className="small-icon">
        <Icon name="map" />
      </span>
      <p>
        まだ見ぬ景色が、
        <br />
        あなたを待っています。
      </p>
      <span>次の旅は、どこにしよう。</span>
    </div>
    <span className="map-caption">ひとつの旅から、地図が色づく。</span>
  </div>
  <div className="map-footer">
    <span>
      <span className="green-dot" />
      ここから、あなたの旅がはじまります
    </span>
    <span>{count} / 47 PREFECTURES</span>
  </div>
</section>
<ShareTravel count={count} total={prefectures.length} visited={visited} records={visits.records} />
{quickCheckUndo && <div className="quick-check-undo" role="status" aria-live="polite">
  <span>{quickCheckUndo.name}を{quickCheckUndo.previousVisited ? "未訪問" : "訪問済み"}に変更しました。</span>
  <button type="button" onClick={undoQuickCheck}>元に戻す</button>
</div>}
<section className="travel-goal-zone" aria-labelledby="travel-goal-title">
  <div className="travel-goal-heading">
    <div>
      <p className="section-kicker">YOUR NEXT MILESTONE</p>
      <h2 id="travel-goal-title">次の旅行目標を決めよう</h2>
    </div>
    <label className="travel-goal-select">目標訪問県数
      <select value={visitGoal} onChange={changeVisitGoal} aria-label="目標にする訪問県数">
        {VISIT_GOALS.map(number => <option value={number} key={number}>{number}県</option>)}
      </select>
    </label>
  </div>
  <p className="travel-goal-message" role="status">{goal.achieved ? `目標の${goal.target}県を達成しました！ 次の目標に挑戦できます。` : `目標の${goal.target}県まで、あと${goal.remaining}県です。`}</p>
  <progress value={Math.min(goal.current, goal.target)} max={goal.target} aria-label={`設定した目標 ${goal.target}県の達成率 ${goal.percent}%`} />
  <p className="travel-goal-rate">目標達成率 {goal.percent}%（現在 {count} / 47県）</p>
  <div className="achievement-share" aria-label="旅行達成カードの共有">
    <div className="achievement-card-preview">
      <span>MY TRAVEL PROGRESS · 旅図帳</span>
      <strong>{count}<small> / 47 都道府県</small></strong>
      <span>{travelTitle} ｜ 次の目標 {visitGoal}県</span>
    </div>
    <div className="achievement-share-actions">
      <button type="button" onClick={saveAchievementCard}>達成カードを画像保存</button>
      <button type="button" className="achievement-share-secondary" onClick={shareAchievementCard}>達成状況を共有</button>
    </div>
    <p role="status" aria-live="polite">{achievementShareStatus}</p>
  </div>
  {goalStorageError && <p className="travel-goal-error" role="alert">{goalStorageError}</p>}
  <div className="travel-destinations">
    <h3>未訪問の県から、次の旅行先を探す</h3>
    <p>登録した訪問県・「行きたい」県を使い、未訪問の候補を表示します。観光スポットの自動推薦ではありません。</p>
    {nextDestinations.length ? <ul>
      {nextDestinations.map(candidate => <li key={candidate.id}>
        <div>
          <strong>{candidate.name}{candidate.wanted && <span className="wanted-tip">行きたい県</span>}</strong>
          <span>{candidate.region} / {candidate.remainingInRegion === 1 ? "あと1県で地方を制覇" : `この地方はあと${candidate.remainingInRegion}県`}</span>
        </div>
        <button type="button" onClick={() => {
          trackEvent("suggested_prefecture_plan_open", { source: "home" });
          setRequestedPrefectureId(candidate.id);
          setView("plans");
        }} aria-label={`${candidate.name}の旅行計画を作る`}>旅を計画</button>
      </li>)}
    </ul> : <p className="travel-goal-complete">すべての都道府県を訪問済みです。全国制覇おめでとうございます！</p>}
  </div>
</section>
{firstUse && <section className="home-start-guide home-start-guide-next" aria-labelledby="home-start-guide-title">
  <div className="home-start-guide-heading">
    <div><p className="section-kicker">START HERE</p><h2 id="home-start-guide-title">まずは1つ、行った県を登録してみよう</h2></div>
    <a href="/how-to-use.html">詳しい使い方</a>
  </div>
  <ol className="home-onboarding-steps">
    <li><strong>1. 行った県を選ぶ</strong><span>地図をタップ、または一覧からチェックします。</span></li>
    <li><strong>2. 思い出を残す</strong><span>県を開き、写真や訪問日・旅のメモを記録します。</span></li>
    <li><strong>3. 記録を守る</strong><span>データ管理からバックアップを保存します。別端末への自動同期はありません。</span></li>
  </ol>
  <a className="home-start-checklist" href="/prefecture-check.html">47都道府県チェックリストを開く</a>
  <p><a href="/demo.html" onClick={() => trackEvent("demo_opened", { source: "onboarding" })}>まだ迷っている方は、お試しモードから始める</a></p>
</section>}
<section className="home-record-stats" aria-label="旅図帳に保存した記録">
  <div><strong>{count}</strong><span>訪問県</span></div>
  <div><strong>{homePhotoCount}</strong><span>写真</span></div>
  <div><strong>{travelLogCount}</strong><span>旅ログ</span></div>
  <div><strong>{wantToVisitIds.length}</strong><span>行きたい県</span></div>
</section>

<section className="home-share-card" aria-labelledby="home-share-title">
  <div>
    <p className="section-kicker">SHARE TABIZUCHO</p>
    <h2 id="home-share-title">旅行好きの友達にも旅図帳を紹介</h2>
    <p>個人の旅行記録は共有せず、旅図帳のトップページだけを送ります。</p>
  </div>
  <button type="button" onClick={shareSite}>旅図帳を友達に送る</button>
  {shareSiteMessage && <p className="home-share-message" role="status">{shareSiteMessage}</p>}
</section>

<section className="memory-note" aria-labelledby="memory-title">
  <span className="memory-icons">
    <Icon name="camera" />
    <Icon name="pen" />
  </span>
  <div>
    <h2 id="memory-title">思い出が増えるたび、地図もカラフルに。</h2>
    <p>
      写真やことば、旅した日付を、訪れた場所と一緒に。
      <br className="mobile-break" />
      地図から県を選んで、旅の思い出を残しましょう。
    </p>
  </div>
</section>
<details
  className="prefecture-list"
  id="prefecture-picker"
  open={pickerOpen}
  onToggle={(event) => setPickerOpen(event.currentTarget.open)}
>
  <summary>{quickCheckMode ? "一覧から訪問県をかんたんチェック" : "都道府県の一覧から選ぶ"}（{count}県訪問済み）</summary>
  <ul>
    {prefectures.map(({ id, name }) => (
      <li key={id}>
        <button
          type="button"
          data-visited={visited.includes(id)}
          aria-haspopup={quickCheckMode ? undefined : "dialog"}
          onClick={() => {
            if (quickCheckMode) {
              toggleVisitedQuick(id);
              return;
            }
            setSelectedId(id);
          }}
        >
          <span>{name}</span>
          <span>{visited.includes(id) ? "✓ 訪問済み" : quickCheckMode ? "タップで訪問済み" : "未訪問"}</span>
        </button>
      </li>
    ))}
  </ul>
</details>
<section className="home-guide" aria-labelledby="about-tabinuri-title">
  <h2 id="about-tabinuri-title">旅図帳は、旅行前も旅行後も使える無料Webアプリ</h2>
  <p>会員登録やインストールなしで、これからの旅行計画と、これまでに訪れた場所の記録を一つにまとめられます。目的に合わせて、どちらか一方だけでも利用できます。</p>
  <div className="home-feature-grid">
    <div className="home-feature">
      <h3>これから旅行する人</h3>
      <p>行き先・日程・予算から予定を組み、AIの提案も参考に旅のしおりを作れます。<a href="/travel-itinerary.html">旅のしおりの使い方</a>を見る。</p>
    </div>
    <div className="home-feature">
      <h3>過去の旅行を残したい人</h3>
      <p>行った都道府県を日本地図でチェックし、訪問日・写真・思い出を県ごとに記録できます。<a href="/japan-map.html">日本地図の塗りつぶし方</a>を見る。</p>
    </div>
  </div>
  <p className="trip-storage-note">旅行記録と写真は利用中のブラウザに保存され、別の端末へは自動同期されません。大切な記録は「データ管理」からバックアップしてください。</p>
</section>
<section className="home-guide" aria-labelledby="home-features-title">
  <h2 id="home-features-title">旅図帳でできること</h2>
  <div className="home-feature-grid">
    <div className="home-feature"><h3>AIで旅の計画を作る</h3><p>行き先・日程・予算・やりたいことなどをもとに、AIが旅行日数に合わせた旅程を提案します。</p></div>
    <div className="home-feature"><h3>旅のしおりを作る</h3><p>日ごとの予定、時間、場所、メモをまとめて、旅行中にも見やすいしおりとして使えます。</p></div>
    <div className="home-feature"><h3>LINEやURLで共有</h3><p>しおりをLINEや共有リンクで友達に送れます。受け取った人は登録なしで閲覧できます。</p></div>
    <div className="home-feature"><h3>しおりを自分の計画にコピー</h3><p>友達から届いたしおりを自分の旅の計画へコピーし、日程や予定を自由に編集できます。</p></div>
    <div className="home-feature"><h3>旅行で行った場所を日本地図に記録</h3><p>旅行後に計画を旅図帳へ保存すると、行き先の都道府県を訪問済みにして、行った場所を地図に残せます。</p></div>
    <div className="home-feature"><h3>写真と思い出を記録</h3><p>訪問日・写真・一緒に行った人・食べたもの・おすすめスポットなどを都道府県ごとに保存できます。</p></div>
    <div className="home-feature"><h3>行きたい場所を管理</h3><p>気になる県や行きたい場所、行きたい理由をメモし、次の旅行候補として残せます。</p></div>
    <div className="home-feature"><h3>旅を振り返る</h3><p>旅行年表・タイムライン・ランキング・日本地図で振り返れます。旅マップを画像や文章で共有することもできます。</p></div>
  </div>
</section>
<section className="home-guide" aria-labelledby="travel-example-title"><h2 id="travel-example-title">旅行記録の作り方：北陸3県を訪れた例</h2><p>ここでは使い方を説明する架空の例です。過去の旅行を一度に思い出せなくても、訪問県から記録を始められます。</p><ol><li><strong>訪問県だけをまず残す</strong><p>例えば福井・石川・富山を旅行したときは、行った3県をチェックします。訪問日が思い出せない場合は、まず県だけを登録し、後から追記できます。</p></li><li><strong>思い出を県ごとに整理する</strong><p>福井で行った場所、石川で食べたものなど、県を開いて訪問日・写真・思い出を保存します。同じ県を再訪したときは以前の記録も確認してから追記します。</p></li><li><strong>次の旅行と振り返りにつなげる</strong><p>まだ行ったことのない県は「行きたい」に分け、候補として残します。旅行年表や訪問県数を見返せば、次に行きたい場所も考えやすくなります。</p></li></ol><p><a href="/prefecture-check.html">訪問県チェック</a> ／ <a href="/travel-record.html">写真付きの旅行記録</a> ／ <a href="/travel-timeline.html">旅行年表</a></p></section>
<section className="home-guide home-journeys" aria-labelledby="home-steps-title">
  <p className="section-kicker">TWO WAYS TO START</p>
  <h2 id="home-steps-title">目的別・旅図帳の2つの使い方</h2>
  <p>旅行をすでに終えた人も、これから旅行する人も、自分の目的から始められます。</p>
  <div className="home-journey-grid">
    <article className="home-journey-card" aria-labelledby="past-trips-title">
      <p className="section-kicker">記録したい人へ</p>
      <h3 id="past-trips-title">これまでの旅を日本地図に残す</h3>
      <ol>
        <li><strong>行った県を選ぶ</strong><span>47都道府県から訪問済みをチェックして自動保存。</span></li>
        <li><strong>訪問日・写真・思い出を追加</strong><span>日本地図で県を開き、あとから詳しい記録を残せます。</span></li>
        <li><strong>旅の地図を見返す</strong><span>訪問県数や地方別の進捗を確認できます。</span></li>
      </ol>
      <a className="home-journey-cta" href="/prefecture-check.html">都道府県チェックを始める</a>
    </article>
    <article className="home-journey-card" aria-labelledby="future-trips-title">
      <p className="section-kicker">計画したい人へ</p>
      <h3 id="future-trips-title">これからの旅のしおりを作る</h3>
      <ol>
        <li><strong>行き先と日程を決める</strong><span>手動でもAIの提案からでも旅行計画を作れます。</span></li>
        <li><strong>しおりを友達と共有</strong><span>日ごとの予定をまとめ、LINEやURLで共有できます。</span></li>
        <li><strong>旅が終わったら保存</strong><span>行った都道府県と旅ログを思い出として残せます。</span></li>
      </ol>
      <button type="button" className="home-journey-cta" onClick={() => { trackEvent("home_plan_cta", { source: "journey" }); setView("plans"); }}>旅行計画を作る</button>
    </article>
  </div>
  <p className="home-journey-support">データは利用中のブラウザに保存されます。端末変更前には「データ管理」からバックアップしてください。<a href="/how-to-use.html">詳しい使い方はこちら</a></p>
</section>
<section className="home-guide home-discover" aria-labelledby="home-discover-title">
  <p className="section-kicker">DISCOVER</p>
  <h2 id="home-discover-title">旅行の記録方法から探す</h2>
  <p>旅図帳では、日本地図で訪問県をチェックするだけでも、写真や旅ログまで残す使い方でも始められます。</p>
  <div className="home-discover-grid">
    <a href="/japan-map.html"><strong>行った県を日本地図で塗りつぶす</strong><span>行ったことのある都道府県を色分けして旅行記録を振り返る</span></a>
    <a href="/prefecture-check.html"><strong>47都道府県を直接チェックする</strong><span>行った県を一覧から選んで保存。訪問県数や達成率もすぐ確認</span></a>
    <a href="/travel-record.html"><strong>旅行の思い出を写真付きで残す</strong><span>訪問日・写真・食べたもの・旅のメモを記録する</span></a>
    <a href="/travel-itinerary.html"><strong>旅のしおりを作って共有する</strong><span>日程・時間・場所をまとめてLINEやURLで共有する</span></a>
    <a href="/ai-trip-planner.html"><strong>AIで旅行計画を作る</strong><span>行き先・日程・予算から旅行スケジュールを考える</span></a>
    <a href="/travel-wishlist.html"><strong>行きたい場所リストを作る</strong><span>行きたい県・理由・候補スポットを次の旅行候補として残す</span></a>
    <a href="/travel-timeline.html"><strong>旅行年表・タイムラインで振り返る</strong><span>訪問日をもとに、これまでの旅行履歴を時系列で見返す</span></a>
    <a href="/travel-map-share.html"><strong>旅マップを画像で共有する</strong><span>行った都道府県を塗った日本地図を保存・Xなどで共有する</span></a>
    <a href="/how-to-use.html"><strong>旅図帳の詳しい使い方</strong><span>旅行計画から旅行中モード、旅行後の保存まで確認する</span></a>
  </div>
</section>
<section className="home-guide home-faq" aria-labelledby="faq-title">
  <h2 id="faq-title">よくある質問</h2>
  <details>
    <summary>旅図帳は無料で使えますか？</summary>
  <p>はい。現在の旅図帳は無料で利用でき、会員登録も必要ありません。通信に必要な料金は利用者の負担となります。</p>
  </details>
  <details>
    <summary>会員登録やログインは必要ですか？</summary>
  <p>必要ありません。旅行計画や旅行記録は基本的に利用しているブラウザ内へ保存されます。別の端末やブラウザへ自動同期はされません。</p>
  </details>
  <details>
    <summary>AIでは何ができますか？</summary>
  <p>行き先・日程・予算・行きたい場所などをもとに、1〜14日間の旅行スケジュールを提案します。雰囲気やペースを選び、作成結果を確認して「この旅程を使う」を押した後、編集して「計画を保存」できます。AI旅程の作成にはインターネット接続が必要です。</p>
  </details>
  <details>
    <summary>AIが作った旅行プランは必ず正しいですか？</summary>
  <p>AIの提案には、営業時間・料金・休業日などの最新情報と異なる内容が含まれる場合があります。旅行前に施設や交通機関の公式情報をご確認ください。</p>
  </details>
  <details>
    <summary>友達に旅のしおりを送れますか？</summary>
  <p>はい。「しおりを共有」から、LINE、対応端末の共有メニュー、リンクコピーを利用できます。受け取った人は会員登録なしで閲覧できます。リンクは作成時点の内容なので、予定を変更したら作り直して送ってください。</p>
  </details>
  <details>
    <summary>共有されたしおりを編集できますか？</summary>
  <p>共有しおり自体は閲覧専用です。「このしおりを自分の旅の計画にコピー」で自分用の計画を作り、日程や予定を自由に編集できます。コピーを編集しても元のしおりには影響しません。</p>
  </details>
  <details>
    <summary>共有リンクには何が含まれますか？</summary>
  <p>旅行タイトル・行き先・日程・スケジュール（予定名とメモを含む）は必ず含まれます。行きたい場所・食べたいもの・やりたいことは初期状態で選択されています。同行者・予算・宿泊先メモ・移動メモ・その他メモは初期状態では共有しません。</p>
  <p>リンクを知っている人は内容を閲覧・再共有できます。予定内のメモも確認し、個人情報や公開したくない情報は含めないでください。送信済みリンクの内容変更・取り消しはできません。</p>
  </details>
  <details>
    <summary>旅行後に何ができますか？</summary>
  <p>旅行中モードの「旅行を終了して旅図帳に保存」から、旅ログ・旅行中に追加した写真やひとこと・旅行計画の内容を行き先の県の思い出へ保存できます。保存後は「旅のまとめ」で足あとを振り返り、旅行全体の記念カード画像も作れます。</p>
  </details>
  <details>
    <summary>写真はどこに保存されますか？</summary>
  <p>写真はブラウザ内でサイズを調整・圧縮し、お使いのブラウザのIndexedDBに保存します。1つの都道府県につき5枚まで保存できます。ブラウザのサイトデータを削除すると写真も失われるため、元の写真はご自身で保管してください。</p>
  </details>
  <details>
    <summary>スマートフォンでも使えますか？</summary>
  <p>はい。旅の計画・AI旅程・しおり共有・日本地図・思い出記録をスマートフォンのブラウザから利用できます。地図の小さな県は、都道府県名から選ぶこともできます。</p>
  </details>
  <details>
    <summary>スマホのホーム画面に追加できますか？</summary>
  <p>はい。対応ブラウザのメニューから「ホーム画面に追加」などを選ぶと、旅図帳をアプリのようにすぐ開けます。追加しても会員登録は不要です。</p>
  </details>
  <details>
    <summary>データはどこに保存されますか？</summary>
  <p>旅行計画や旅行記録は主にブラウザのlocalStorage、写真はIndexedDBに保存します。サイトデータの削除などで失われることがあり、端末間の自動同期はありません。「その他 → データ管理」から、写真を含むバックアップファイルを書き出して保管できます。</p>
  <p>AI旅程を作成する場合は、入力中の必要な計画情報を旅図帳のサーバー経由でGoogle Geminiへ送信します。共有しおりは選択したデータをURLに含める仕組みです。Google Analytics 4によるアクセス解析も含め、詳しくは<a href="/privacy.html">プライバシーポリシー</a>をご確認ください。</p>
  </details>
</section>
</>}
</main>
<nav className="mobile-bottom-nav" aria-label="スマホ用メニュー" onClickCapture={event => { if (view === "plans" && event.target.closest("button") && !window.dispatchEvent(new Event("trip-plan-leave", { cancelable: true }))) { event.preventDefault(); event.stopPropagation(); } }}>
  <button type="button" className={view === "map" ? "active" : ""} aria-current={view === "map" ? "page" : undefined} onClick={() => setView("map")}><Icon name="map" /><span>地図</span></button>
  <button type="button" className={view === "memories" ? "active" : ""} aria-current={view === "memories" ? "page" : undefined} onClick={() => setView("memories")}><Icon name="camera" /><span>思い出</span></button>
  <button type="button" className={view === "want" ? "active" : ""} aria-current={view === "want" ? "page" : undefined} onClick={() => setView("want")}><Icon name="pin" /><span>行きたい</span></button>
  <button type="button" className={view === "plans" ? "active" : ""} aria-current={view === "plans" ? "page" : undefined} onClick={() => { trackEvent("nav_trip_plans_open", { source: "mobile_bottom_nav" }); setView("plans"); }}><Icon name="calendar" /><span>計画</span></button>
  <details className={["ranking", "year", "timeline", "backup"].includes(view) ? "mobile-bottom-more active" : "mobile-bottom-more"}>
    <summary><Icon name="more" /><span>その他</span></summary>
    <div className="mobile-bottom-more-menu">
      <button type="button" onClick={() => setView("ranking")}>ランキング</button>
      <button type="button" onClick={() => setView("year")}>旅行年表</button>
      <button type="button" onClick={() => setView("timeline")}>タイムライン</button>
      <button type="button" onClick={() => setView("backup")}>データ管理</button>
    </div>
  </details>
</nav>
{selectedId !== null && <MemoryPanel key={selectedId} prefecture={prefectures.find(({ id }) => id === selectedId)} record={visits.records[selectedId]} readError={visits.error} onSave={(id, draft) => { const result = saveMemory(id, draft); if (!result) trackEvent("memory_saved", { source: view, result: "success" }); return result; }} onClose={() => setSelectedId(null)} />}
{summaryPlan && <HomeTravelSummary plan={summaryPlan} onClose={() => setSummaryPlan(null)} onOpenMemory={() => { const prefectureId = summaryPlan.prefectureId; setSummaryPlan(null); setSelectedId(prefectureId); }} />}
<footer className="site-footer">
<span className="footer-brand">
  旅図帳<span>.</span>
</span>
<span>旅の思い出を、日本地図に。</span>
<a href="/japan-map.html">日本地図で旅行記録</a>
<a href="/travel-record.html">旅行日記・旅ログ</a>
<a href="/travel-timeline.html">旅行年表</a>
<a href="/travel-wishlist.html">行きたい場所リスト</a>
<a href="/travel-map-share.html">旅マップ共有</a>
<a href="/how-to-use.html">旅図帳の使い方</a>
<a href="/privacy.html">プライバシーポリシー</a>
<a href="/contact.html">お問い合わせ</a>
<a href="/about.html">運営者情報</a>
<small>
  地図：
  <a href="https://www.gsi.go.jp/kankyochiri/gm_jpn.html">
    国土地理院「地球地図日本」
  </a>{" "}
  / <a href="https://github.com/dataofjapan/land">Data of Japan</a>
  （形状を簡略化・一部離島省略・沖縄を別枠表示）
</small>
</footer>
</>);
}
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

const initialCopiedPlanId = typeof history.state?.openCopiedPlan === "string" ? history.state.openCopiedPlan : null;
if (initialCopiedPlanId) history.replaceState(null, "", location.href);
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <React.Suspense fallback={<main className="route-loading" role="status">旅図帳を読み込んでいます…</main>}>
      {new URLSearchParams(location.search).has("shared-trip") ? <SharedTrip /> : <App initialPlanId={initialCopiedPlanId} />}
    </React.Suspense>
  </React.StrictMode>,
);
