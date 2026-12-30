// Tiene una copia dell'app sul dispositivo: si apre subito, anche senza rete.
// VERSION cambia a ogni pubblicazione (node tools/versione.mjs): così arriva l'aggiornamento. I dati non passano da qui.
const VERSION = 'spese-0e2b12ced5';
const FILES = ["./","style.css","manifest.webmanifest","icon-192.png","icon-512.png","fonts/host-grotesk.woff2","js/app.js","js/auth.js","js/calc.js","js/config.js","js/dom.js","js/entry.js","js/fibre.js","js/sheet.js","js/store.js","js/sync.js","js/views.js"];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION)
  .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
