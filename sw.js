// Convivium Offline-Capable Service Worker (Stale-While-Revalidate)

const CACHE_NAME = "convivium-cache-v5";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/main.css?v=4.0",
  "./css/components.css?v=4.0",
  "./css/comparison.css?v=4.0",
  "./js/app.js?v=4.0",
  "./js/data/catalogManifest.js",
  "./js/data/authors.js",
  "./js/data/translators.js",
  "./js/services/utils.js",
  "./js/services/storage.js",
  "./js/services/corpusLoader.js",
  "./js/services/studioHelpers.js",
  "./js/services/diff.js",
  "./js/services/scansion.js",
  "./js/services/search.js",
  "./js/services/externalLinks.js",
  "./js/services/recommendation.js",
  "./js/services/audio.js",
  "./js/components/catalogView.js",
  "./js/components/parallelView.js",
  "./js/components/interlinearView.js",
  "./js/components/bookPreviewView.js",
  "./js/components/matchmakerView.js",
  "./js/components/readingListView.js",
  "./js/components/shareCardModal.js",
  "./js/components/detailView.js",
  "./js/components/commentaryDrawer.js",
  "./js/components/arenaView.js",
  "./js/components/searchModal.js",
  "./js/components/settingsModal.js",
  "./js/components/importModal.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first strategy: always serve fresh HTML/JS/CSS when online, fall back to cache when offline.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
