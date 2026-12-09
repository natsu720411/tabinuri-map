const CACHE_NAME = "tabizucho-offline-v3";
const CACHE_PREFIX = "tabizucho-offline-";
const CORE_FILES = ["/", "/offline.html", "/prefecture-check.html", "/site.webmanifest", "/favicon.png", "/favicon-48.png"];

function cacheable(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      url.pathname.startsWith("/api/") || url.searchParams.has("shared-trip")) return false;
  // A copied itinerary may embed private trip details in the URL; never persist query URLs.
  if (request.mode === "navigate" && url.search) return false;
  return true;
}

async function populateCache() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.allSettled(CORE_FILES.map(path => cache.add(path)));
  try {
    const response = await fetch("/", { cache: "reload" });
    if (!response.ok) return;
    await cache.put("/", response.clone());
    const html = await response.text();
    const assets = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"'?#]+)["']/g)].map(match => match[1]);
    await Promise.allSettled([...new Set(assets)].map(path => cache.add(path)));
  } catch {}
}

self.addEventListener("install", event => {
  event.waitUntil(populateCache().then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Never intercept shared-trip links (their URLs can contain private itinerary details).
  if (url.searchParams.has("shared-trip")) return;

  event.respondWith(
    fetch(request).then(async response => {
      if (response.ok && cacheable(request)) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        if (url.pathname === "/" && !url.search) {
          const home = await caches.match("/");
          if (home) return home;
        }
        const offline = await caches.match("/offline.html");
        if (offline) return offline;
        return new Response("オフラインです。通信が回復してから再度お試しください。", {
          status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
      return Response.error();
    })
  );
});
