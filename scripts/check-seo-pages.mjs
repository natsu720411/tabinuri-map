// A read-only public check; GSC URL Inspection data cannot be inferred from these HTTP checks.
const site = "https://tabinuri-map.vercel.app";
const summary = ["# 旅図帳 公開ページの技術的SEO点検", "", "これはHTTPアクセス、canonical、robots、sitemapの公開チェックです。Googleのインデックス登録可否を示すものではありません。", ""];
const issues = [];
async function getText(path) {
  const response = await fetch(site + path, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} at ${path}`);
  return response.text();
}
try {
  const [robots, sitemap] = await Promise.all([getText("/robots.txt"),getText("/sitemap.xml")]);
  if (!robots.includes("Sitemap: "+site+"/sitemap.xml")) issues.push("robots.txt の sitemap URL に不一致");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  if (new Set(urls).size !== urls.length || urls.length === 0) issues.push("サイトマップに重複または空のURL");
  for (const url of urls) {
    const path = new URL(url).pathname;
    if (!url.startsWith(site)) { issues.push(`対象外ホスト: ${url}`); continue; }
    try {
      const page = await getText(path);
      const canonical = page.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1];
      if (canonical !== url) issues.push(`canonical不一致: ${path}`);
      if (/<meta\b[^>]*name="robots"[^>]*content="noindex/i.test(page)) issues.push(`noindex: ${path}`);
    } catch (e) { issues.push(`${path}: ${String(e.message).slice(0,120)}`); }
  }
  summary.push(`- sitemap記載URL: ${urls.length}`, `- 検出した問題: ${issues.length}`);
} catch (error) {issues.push(String(error.message));}
for (const issue of issues) summary.push(`- ⚠️ ${issue}`);
if (!issues.length) summary.push("- HTTP・canonical・robots の基本検査では問題を検出しませんでした。");
summary.push("");
const body=summary.join("\n");
console.log(body);
if(process.env.GITHUB_STEP_SUMMARY){const {appendFile}=await import("node:fs/promises");await appendFile(process.env.GITHUB_STEP_SUMMARY,body);}
if (issues.length) process.exitCode=1;
