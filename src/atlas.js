import {labels, colors, diagnose} from './atlas.mjs';
const byId=id=>document.getElementById(id);
const key='tabinuri.levels.v1';
export function atlas(places, shapes, change) {
  const select=byId('atlas-level'), info=byId('atlas-info'), controls=byId('atlas-controls');
  let result, levels={}, writable=false;
  const buttons=[];
  const read=()=>{
    const data=JSON.parse(localStorage.getItem(key)??'{}');
    if(!data || typeof data!=='object'||Array.isArray(data)) throw Error();
    return data;
  };
  for (const [i,label] of labels.entries()){
    const b=document.createElement('button');
    b.type='button';
    b.textContent=label+' '+i;
    b.style.setProperty('--ink',colors[i]);
    b.onclick=()=>{
      select.value=String(i);
      activate();
    };
    buttons.push(b);
    byId('atlas-palette').append(b);
  }
  const activate=()=>{
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(select.value)&&select.value!=='')));
    byId('atlas-mode').textContent=select.value===''?'県を選ぶと訪問済みと未訪問が切り替わります。':labels[select.value]+'で塗るモードです。地図の県を選んでください。';
  };
  select.onchange=activate;
  activate();
  function paint(id) {
    if(!writable||controls.disabled) return;
    if(select.value==='') return change(id);
    const value=Number(select.value);
    try {
      levels=read();
      if(value) {
        levels[id]=value;
        localStorage.setItem(key,JSON.stringify(levels));
      }
      change(id,value>0);
    } catch {info.textContent='レベルを保存できません。ブラウザの保存設定を確認してください。';}
  }
  function render(records) {
    controls.disabled=false;
    try {levels=read();writable=true;}
    catch {levels={}; writable=false; controls.disabled=true; info.textContent='レベルを読み込めません。県名一覧から訪問記録を確認できます。';}
    result=diagnose(places,records,levels);
    const {values,points,visited,type,remaining,rate}=result;
    for(const {id,name} of places){
      const path=shapes.get(id), value=values[id];
      path.style.fill=colors[value];
      const description=name+'・'+(value&&!levels[id]?'訪問済み（仮1点）':labels[value]);
      path.setAttribute('aria-label',description);
      path.querySelector('title').textContent=description;
    }
    byId('atlas-type').textContent=type;
    byId('atlas-score').textContent=points+' / 235 点';
    byId('atlas-rate').textContent=visited+'県 ・ '+rate+'% 制覇';
    byId('atlas-next').textContent=remaining.length?'次の候補（未訪問から県番号順） '+remaining.slice(0,3).join('、'):'全県達成！ 次は思い出の県に再訪しませんか。';
  }
  for(const action of ['save','share']) byId('atlas-'+action).onclick=async()=>{
    if(!result)return;
    const snapshot=result;
    try{
      const {createMapPng,shareMapPng,downloadPng}=await import('./mapImage.mjs');
      const records=Object.fromEntries(places.map(({id})=>[id,{visited:!!snapshot.values[id]}]));
      const blob=await createMapPng(places,records,snapshot);
      if(action==='share'&&await shareMapPng(blob,snapshot.visited)){info.textContent='共有しました。';return;}
      if(action==='save') downloadPng(blob);
      info.textContent='診断画像を保存しました。';
    }catch(e){info.textContent=e.name==='AbortError'?'共有を中止しました。':'画像を作成できませんでした。もう一度お試しください。';}
  };
  byId('atlas-print').onclick=()=>window.print();
  return {render,paint};
}
