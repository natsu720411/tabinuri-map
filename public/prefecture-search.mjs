export function matchesPrefectureQuery(name, query) {
  const normalizedName = String(name ?? "").normalize("NFKC").replace(/\s+/g, "").toLocaleLowerCase("ja-JP");
  const normalizedQuery = String(query ?? "").normalize("NFKC").trim().replace(/\s+/g, "").toLocaleLowerCase("ja-JP");
  return normalizedName.includes(normalizedQuery);
}
