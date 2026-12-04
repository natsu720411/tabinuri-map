const esc = text => String(text).replace(/[&<>"']/g, x => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[x]));
export function achievementShareText(count, goal) {
 const current=Math.max(0,Math.min(47,Math.floor(Number(count)||0)));
 const target=[5,10,20,30,47].includes(Number(goal))?Number(goal):47;
 return `旅図帳で${current}/47都道府県を訪問！ 次の目標は${target}県。 #旅図帳 #旅行記録`;
}
export function achievementCardSvg(count, title, goal) {
 const current=Math.max(0,Math.min(47,Math.floor(Number(count)||0)));
 const target=[5,10,20,30,47].includes(Number(goal))?Number(goal):47;
 const titleText=esc(String(title||"旅の記録").slice(0,45));
 const percent=Math.round(current/47*100);
 const barWidth=Math.round(910*current/47);
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#214b3b"/><stop offset="1" stop-color="#568c64"/></linearGradient></defs>
  <rect width="1200" height="630" fill="url(#bg)" rx="36"/>
  <g fill="#ffffff" font-family="sans-serif">
   <text x="100" y="112" font-size="30" letter-spacing="3">TABIZUCHO · 旅図帳</text>
   <text x="100" y="208" font-size="36" font-weight="600">私の旅の足あと</text>
   <text x="100" y="385" font-size="156" font-weight="700">${current}<tspan font-size="55" dx="20">/ 47 県</tspan></text>
   <text x="100" y="458" font-size="32">${titleText} · 目標 ${target}県</text>
   <text x="1100" y="552" font-size="29" text-anchor="end">${percent}% 達成</text>
  </g>
  <rect x="100" y="520" width="910" height="22" rx="11" fill="#ffffff" opacity=".26"/>
  <rect x="100" y="520" width="${barWidth}" height="22" rx="11" fill="#d1f0bf"/>
  </svg>`;
}
export async function downloadAchievementCard({count,title,goal}) {
 const markup=achievementCardSvg(count,title,goal);
 const svgUrl=URL.createObjectURL(new Blob([markup],{type:"image/svg+xml;charset=utf-8"}));
 try {
   const img=new Image();
   await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=svgUrl;});
   const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=630;
   const context=canvas.getContext("2d");if(!context)throw Error("Canvas unavailable");
   context.drawImage(img,0,0,canvas.width,canvas.height);
   const png=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("No image data")),"image/png"));
   const downloadUrl=URL.createObjectURL(png);
   try {
     const link=document.createElement("a");link.href=downloadUrl;link.download="tabizucho-achievement.png";
     document.body.appendChild(link);link.click();link.remove();
   } finally {setTimeout(()=>URL.revokeObjectURL(downloadUrl),3000);}
 } finally {URL.revokeObjectURL(svgUrl);}
}
