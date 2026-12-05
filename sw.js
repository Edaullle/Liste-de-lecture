// Service worker : garde les fichiers de l'appli en cache pour qu'elle s'ouvre sans réseau.
// Si tu modifies l'appli, change le numéro de version ci-dessous pour forcer la mise à jour.
const VERSION = "manhwa-v10";
const FICHIERS = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((noms) => Promise.all(noms.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // Fichiers de l'appli : cache d'abord. Le reste (images de couvertures en ligne) : réseau normal.
  if (url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
