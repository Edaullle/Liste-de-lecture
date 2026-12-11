// Service worker : garde les fichiers de l'appli en cache pour qu'elle s'ouvre sans réseau.
// Si tu modifies l'appli, change le numéro de version ci-dessous pour forcer la mise à jour.
const VERSION = "manhwa-v21"; // v21 = version 2.2 de l'appli (sauvegarde en ligne)
const FICHIERS = ["./", "index.html", "styles.css", "app.js", "cloud.js", "theme.js", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "fonts/caveat.woff2"];

self.addEventListener("install", (e) => {
  // cache: "reload" = on va chercher les fichiers sur GitHub, pas dans le cache du navigateur.
  // Sans ça, la nouvelle version pouvait enregistrer l'ancien app.js (GitHub garde les fichiers ~10 min).
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: "reload" })))));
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
  // Sauvegarde en ligne : jamais de cache, toujours le serveur
  if (url.pathname.includes("/api/")) return;
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
