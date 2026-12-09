// Read-only PageSpeed Insights audit. No account, secret, or paid service is required.
// If the anonymous API is rate-limited, the scheduled job reports the failure without publishing fictitious scores.
const targets = [
  "https://tabinuri-map.vercel.app/",
  "https://tabinuri-map.vercel.app/prefecture-check.html",
  "https://tabinuri-map.vercel.app/japan-map.html"
];
const labels = {
  "largest-contentful-paint": "LCP",
  "cumulative-layout-shift": "CLS",
  "total-blocking-time": "TBT",
  "first-contentful-paint": "FCP",
};
const lines = ["# 旅図帳 PageSpeed Insights", "", "Google Lighthouse / CrUX を用いた外部測定。実測値がない項目は未取得と表示します。", ""];
for (const url of targets) {
  for (const strategy of ["mobile", "desktop"]) {
    const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
    endpoint.searchParams.set("url", url);
    endpoint.searchParams.set("strategy", strategy);
    endpoint.searchParams.set("category", "performance");
    if (process.env.PAGESPEED_API_KEY) endpoint.searchParams.set("key", process.env.PAGESPEED_API_KEY);
    lines.push(`## ${url} / ${strategy}`);
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(75000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const report = await response.json();
      const perf = report.lighthouseResult?.categories?.performance;
      const audits = report.lighthouseResult?.audits || {};
      if (!perf) throw new Error("Lighthouse report missing");
      lines.push(`- Lighthouse performance: ${Math.round(perf.score * 100)} / 100`);
      for (const [key, label] of Object.entries(labels)) {
        lines.push(`- ${label}: ${audits[key]?.displayValue || "未取得"}`);
      }
      const field = report.loadingExperience?.metrics || report.originLoadingExperience?.metrics || {};
      const inp = field.INTERACTION_TO_NEXT_PAINT;
      lines.push(`- CrUX INP（実ユーザー）: ${inp?.percentile != null ? inp.percentile + " ms" : "未取得（サンプル不足など）"}`);
    } catch (error) {
      lines.push(`- 測定できませんでした: ${String(error.message).slice(0,120)}（無料API制限・接続状態などを確認）`);
    }
    lines.push("");
  }
}
const summary = lines.join("\n");
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFile } = await import("node:fs/promises");
  await appendFile(process.env.GITHUB_STEP_SUMMARY, summary + "\n");
}
