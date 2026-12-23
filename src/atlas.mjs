export const labels = ['未訪問','通過','立ち寄り','観光','宿泊','居住'];
export const colors = ['#e3e9e0','#8ac8df','#8270bb','#178577','#c57b19','#c04f63'];
export function diagnose(places, records, levels) {
  let points=0, visited=0;
  const values={}, remaining=[];
  for (const {id,name} of places) {
    const value=records[id]?.visited===true ?
      ([1,2,3,4,5].includes(levels[id]) ? levels[id] : 1) : 0;
    values[id]=value;
    points+=value;
    if(value) visited++;
    else remaining.push(name);
  }
  const type=visited===47?'全国制覇':visited>=30?'全国探索家':visited>=15?'地方をつなぐ旅人':visited?'旅の開拓者':'旅のはじまり';
  return {values,points,visited,type,remaining,rate:(100*visited/47).toFixed(1)};
}
