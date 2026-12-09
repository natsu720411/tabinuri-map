// GSC URL Inspection is not available here. Public SEO and internal links, not an indexing report.
const origin="https://tabinuri-map.vercel.app";
const findings=[],warnings=[];
const summary=["# 旅図帳：公開ページの技術的SEO・リンク点検","","Google Search Consoleのインデックス登録・表示回数を示すものではありません。",""];
const pageContents=new Map(),links=new Set(),titles=new Map();
async function responseText(path) {
  const response=await fetch(origin+path,{signal:AbortSignal.timeout(13000)});
  if (!response.ok) throw Error(`HTTP ${response.status}: ${path}`);
  return await response.text();
}
try {
  const [robots,sitemap]=await Promise.all([responseText("/robots.txt"),responseText("/sitemap.xml")]);
  if(!robots.includes("Sitemap: "+origin+"/sitemap.xml")) findings.push("robots.txt内のSitemapが異なります");
  const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
  if(!urls.length||new Set(urls).size!==urls.length)findings.push("sitemapのURLが空または重複しています");
  for(const url of urls) {
    try {
      if(new URL(url).origin!==origin)throw Error("異なるドメインを指定");
      const path=new URL(url).pathname;
      const html=await responseText(path);
      pageContents.set(path,html);
      const canonical=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
      if(canonical!==url)findings.push(`canonical不一致: ${path}`);
      if(/<meta\b[^>]*name=["']robots["'][^>]*content=["']noindex/i.test(html))findings.push(`noindex: ${path}`);
      const title=html.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim();
      if(!title)findings.push(`title欠落: ${path}`);
      else if(titles.has(title))warnings.push(`title重複: ${titles.get(title)}, ${path}`);
      else titles.set(title,path);
      if(!/<h1\b/i.test(html))warnings.push(`h1なし: ${path}`);
      if(!/<meta\b[^>]*name=["']description["']/i.test(html))warnings.push(`descriptionなし: ${path}`);
      for(const match of html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)) {
        try {
          const target=new URL(match[1],origin+path);
          if(target.origin===origin&&!target.pathname.startsWith("/api/")) links.add(target.pathname);
        } catch {}
      }
    } catch(error){findings.push(`ページ取得失敗 ${url}: ${String(error.message).slice(0,120)}`);}
  }
  // All distinct same-site HTML targets are checked once; no third-party crawling.
  const checked=new Set([...pageContents.keys()]);
  for(const path of links) {
    if(checked.has(path))continue;
    try {await responseText(path);checked.add(path);}
    catch(error){findings.push(`内部リンク切れ ${path}: ${String(error.message).slice(0,100)}`);}
  }
  summary.push(`- sitemap登録URL: ${urls.length}`,`- 検証した内部リンク先: ${checked.size}`,`- 問題: ${findings.length}`,`- 確認を要する項目: ${warnings.length}`);
} catch(error){findings.push(`点検に失敗: ${String(error.message).slice(0,170)}`);}
summary.push("");
if(findings.length)for(const finding of findings)summary.push("- ❌ "+finding);
if(warnings.length)for(const warning of warnings)summary.push("- ⚠️ "+warning);
if(!findings.length)summary.push("- 公開ページの取得・正規URL・内部リンクでは重大な問題を検出しませんでした。");
summary.push("","**注意：クロール可能であることはGoogleへのインデックス登録を意味しません。**");
const text=summary.join("\n");
console.log(text);
if(process.env.GITHUB_STEP_SUMMARY){const {appendFile}=await import("node:fs/promises");await appendFile(process.env.GITHUB_STEP_SUMMARY,text+"\n");}
if(findings.length)process.exitCode=1;
