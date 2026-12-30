// Aggiorna elenco dei file e versione in sw.js. Uso: node tools/versione.mjs   (--check controlla soltanto)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, root));
const files = ['index.html', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/big-shoulders.woff2', 'fonts/instrument-sans.woff2', ...readdirSync(new URL('js/', root)).sort().map((f) => `js/${f}`)];
const hash = createHash('sha256'); files.forEach((f) => hash.update(f).update(read(f)));
const before = String(read('sw.js'));
const after = before.replace(/const VERSION = .*;/, `const VERSION = 'spese-${hash.digest('hex').slice(0, 10)}';`).replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(['./', ...files.slice(1)])};`);
if (process.argv.includes('--check')) { if (before !== after) { console.error('sw.js non aggiornato: esegui node tools/versione.mjs'); process.exit(1); } console.log('ok  versione'); }
else writeFileSync(new URL('sw.js', root), after);
