import { CLIENT_ID } from './config.js';
import { loadGoogle } from './auth.js';
import { openSheet, addMovement, countMovements } from './sheet.js';

const $ = (id) => document.getElementById(id);
const say = (text) => { $('status').textContent = text; };
let sheetId;

// Data locale, non UTC: dopo mezzanotte il giorno deve essere quello giusto.
const today = () => new Date().toLocaleDateString('sv-SE');

async function run(button, work) {
  button.disabled = true;
  try { await work(); } catch (e) { say(e.message); } finally { button.disabled = false; }
}

async function showCount(prefix) {
  const n = await countMovements(sheetId);
  say(`${prefix} Spese di prova nel foglio: ${n}`);
}

$('login').onclick = () => run($('login'), async () => {
  say('Collegamento…');
  sheetId = await openSheet();
  $('open').href = `https://docs.google.com/spreadsheets/d/${sheetId}`;
  $('login').hidden = true;
  $('save').hidden = $('open').hidden = false;
  await showCount('Collegato.');
});

$('save').onclick = () => run($('save'), async () => {
  say('Salvataggio…');
  const row = await addMovement(sheetId, {
    id: crypto.randomUUID(), data: today(), tipo: 'uscita', categoria: 'Prova', importo: 1, commento: 'Spesa di prova',
  });
  const time = new Date().toLocaleTimeString('it-IT');
  await showCount(`Salvata ✓ alle ${time}, riga ${row}.`);
});

async function start() {
  navigator.serviceWorker?.register('sw.js');
  if (!CLIENT_ID) return say('App pronta. Manca il collegamento a Google.');
  await loadGoogle();
  say('Accedi per creare il tuo foglio privato.');
  $('login').hidden = false;
}
start().catch((e) => say(e.message));
