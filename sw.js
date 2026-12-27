const CACHE_NAME = "cluequire-v2-20261227";
const PRECACHE = [
  "/",
  "/printable-crossword-maker",
  "/crossword-maker-answer-key",
  "/crossword-maker-word-bank",
  "/name-crossword-puzzle-maker",
  "/crossword-maker-for-kids",
  "/large-print-crossword-maker",
  "/vocabulary-crossword-maker",
  "/crossword-generator",
  "/criss-cross-puzzle-maker",
  "/about",
  "/privacy",
  "/styles/site.css",
  "/js/engine.js",
  "/js/pdf.js",
  "/js/app.js",
  "/fonts/literata-latin-400-normal.woff2",
  "/fonts/literata-latin-700-normal.woff2",
  "/fonts/nunito-sans-latin-400-normal.woff2",
  "/fonts/nunito-sans-latin-500-normal.woff2",
  "/fonts/nunito-sans-latin-700-normal.woff2",
  "/favicon.svg",
  "/manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_vercel/")) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (response && response.status === 200 && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => caches.match("/"));
    })
  );
});
