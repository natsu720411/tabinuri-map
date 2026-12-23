import { colors } from "./atlas.mjs";
import { countVisited } from "./v2-visit-store.mjs";
const escapeXml = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));

export function buildMapSvg(prefectures, records, result) {
  const count=countVisited(records);
  const shapes=prefectures.map(({id,name,d}) => {
    const color=result ? colors[result.values[id]] : records[id]?.visited===true?"#3f8867":"#dce7dd";
    return `<path d="${escapeXml(d)}" fill="${color}" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"><title>${escapeXml(name)}</title></path>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1040" viewBox="0 0 1200 1040">
    <rect width="1200" height="1040" fill="#f7faf6"/>
    <g font-family="Arial,sans-serif">
      <text x="95" y="83" font-size="28" font-weight="700" fill="#59715d">旅図帳 · ${result ? escapeXml(result.type)+"　"+result.points+" / 235 点　"+result.rate+"%" : "MY JAPAN TRAVEL MAP"}</text>
      <text x="95" y="158" font-size="57" font-weight="700" fill="#214c38">行った都道府県 ${count} / 47</text>
      <rect x="95" y="182" width="1010" height="14" rx="7" fill="#dbe8dd"/>
      <rect x="95" y="182" width="${Math.round(count/47*1010)}" height="14" rx="7" fill="#3f8867"/>
      <g transform="translate(160 220)">${shapes}</g>
      <path d="M210 510h210l35-35V320" fill="none" stroke="#afc1b1" stroke-width="2"/>
      <text x="210" y="325" font-size="24" fill="#52745a">沖縄</text>
      <text x="96" y="1010" font-size="22" fill="#63806d">tabinuri-map.vercel.app</text>
      ${result ? colors.slice(1).map((c,i)=>`<circle cx="${495+i*130}" cy="1002" r="10" fill="${c}"/><text x="${512+i*130}" y="1010" font-size="20">${["1点","立寄","観光","宿泊","居住"][i]}</text>`).join("") : ""}
    </g></svg>`;
}

export async function createMapPng(prefectures, records, result) {
  const svgBlob=new Blob([buildMapSvg(prefectures,records,result)],{type:"image/svg+xml;charset=utf-8"});
  const svgUrl=URL.createObjectURL(svgBlob);
  try {
    const image=new Image();
    await new Promise((resolve,reject)=>{ image.onload=resolve;image.onerror=()=>reject(Error("地図の描画に失敗"));image.src=svgUrl; });
    const canvas=document.createElement("canvas");
    canvas.width=1200;canvas.height=1040;
    const ctx=canvas.getContext("2d");
    if (!ctx) throw Error("Canvasが利用できません");
    ctx.drawImage(image,0,0,1200,1040);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("画像の保存に失敗")),"image/png"));
  } finally {URL.revokeObjectURL(svgUrl);}
}

export function downloadPng(blob) {
  const url=URL.createObjectURL(blob);
  try {
    const a=document.createElement("a");
    a.href=url;a.download="tabizucho-my-japan-map.png";
    document.body.append(a);a.click();a.remove();
  } finally {setTimeout(()=>URL.revokeObjectURL(url),3000);}
}
export async function shareMapPng(blob,count) {
  const file=new File([blob],"tabizucho-my-japan-map.png",{type:"image/png"});
  if (navigator.share && navigator.canShare?.({files:[file]})) {
    await navigator.share({files:[file],text:`旅図帳で日本の${count}/47都道府県を記録しました！`});
    return true;
  }
  downloadPng(blob);
  return false;
}
