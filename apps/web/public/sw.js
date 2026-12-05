/* Smart Expense Tracker service worker: offline shell + read-through cache for API GETs. */
const VERSION = "v1";
const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const API = `api-${VERSION}`;
const SHELL_URLS = ["/", "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png"];
const API_READ = /\/(transactions|reports|budgets|categories|accounts|recurring|notifications|rates)(\/|\?|$)/;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_URLS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, ASSETS, API].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "CLEAR_API") e.waitUntil(caches.delete(API)); // sent on logout: never leave one user's data for the next
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Navigations: network first, fall back to the cached SPA shell.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("/")));
    return;
  }

  // Same-origin static assets (hashed by Vite): stale-while-revalidate.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(req);
        const net = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }),
    );
    return;
  }

  // API reads (cross-origin): network first, cached copy when offline.
  if (API_READ.test(url.pathname + url.search) && req.headers.get("authorization")) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(API).then((c) => c.put(req.url, res.clone()));
          return res;
        })
        .catch(() => caches.match(req.url).then((hit) => hit || new Response(JSON.stringify({ error: "Offline", code: "offline" }), { status: 503, headers: { "Content-Type": "application/json" } }))),
    );
  }
});
