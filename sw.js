// Tiene una copia dell'app sul dispositivo: si apre subito, anche senza rete.
// VERSION cambia a ogni pubblicazione (node tools/versione.mjs): così arriva l'aggiornamento. I dati non passano da qui.
const VERSION = 'spese-d4f7c234bd';
const FILES = ["./","style.css","manifest.webmanifest","icon-192.png","icon-512.png","fonts/big-shoulders.woff2","fonts/instrument-sans.woff2","js/app.js","js/auth.js","js/calc.js","js/chart.js","js/config.js","js/dom.js","js/entry.js","js/icons.js","js/import.js","js/orbs.js","js/sheet.js","js/store.js","js/sync.js","js/views.js"];

const OLD = ['spese-0e2b12ced5', 'spese-97a84b4faa'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION)
  .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Le prime due versioni non sapevano ricaricarsi da sole: lo fa questa, una volta.
let old = false;
const refreshOld = async () => { if (old) for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url.split('#')[0]).catch(() => {}); };
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => { old = keys.some((k) => OLD.includes(k)); return keys; })
  .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()).then(refreshOld)));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
