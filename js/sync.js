// Tiene uguali dispositivo e foglio. Il foglio comanda; le righe in coda qui vengono inviate;
// se la stessa riga è cambiata in due posti vince la modifica più recente.
import * as store from './store.js';
import * as sheet from './sheet.js';
import { getToken } from './auth.js';

const NAMES = Object.keys(sheet.TABLES);
let running = null, again = false, checked = null;

// Chiamata dentro un tocco può aprire la finestra di Google (vedi auth.js).
export async function sync() {
  await getToken(store.state.email);
  again = true;
  running ??= (async () => {
    let result;
    while (again) { again = false; result = await locked(once); }
    return result;
  })().finally(() => { running = null; });
  return running;
}
const locked = (work) => (navigator.locks ? navigator.locks.request('tracker-spese-sync', work) : work());

async function once() {
  const { sheetId, titles } = await locate();
  const remote = await sheet.readTables(sheetId, titles);
  const changes = {}, merged = {}, sent = {};
  for (const name of NAMES) ({ changes: changes[name], merged: merged[name], sent: sent[name] } = plan(name, remote[name]));
  await sheet.writeRows(sheetId, changes);
  store.update((s) => {
    for (const name of NAMES) {
      const later = {}; // cambiate mentre si inviava: restano in coda
      for (const id of Object.keys(s.pending[name])) {
        const row = s[name][id];
        if (row && row.modificato !== sent[name].get(id)) { merged[name][id] = row; later[id] = true; }
      }
      s[name] = merged[name];
      s.pending[name] = later;
    }
    s.syncedAt = new Date().toISOString();
  });
  return { unreadable: remote.unreadable };
}

// Confronta la coda con il foglio e decide cosa scrivere.
export function plan(name, rows) {
  const local = store.state[name], pending = store.state.pending[name];
  const merged = {}, position = new Map(), updates = [], additions = [], sent = new Map();
  for (const { index, row } of rows) {
    const twin = merged[row.id];
    if (twin && JSON.stringify(twin) === JSON.stringify(row)) continue;   // stessa riga scritta due volte
    if (!row.id || twin) {                                                // aggiunta o copiata a mano nel foglio
      row.id = crypto.randomUUID();
      updates.push({ index, row });
    }
    merged[row.id] = row;
    position.set(row.id, index);
  }
  for (const id of Object.keys(pending)) {
    const mine = local[id], theirs = merged[id];
    if (!mine) continue;
    sent.set(id, mine.modificato);
    if (theirs ? theirs.modificato > mine.modificato || mine.modificato === store.SEED
      : mine.eliminato || (mine.modificato === store.SEED && rows.length)) continue;
    merged[id] = mine;
    if (theirs) updates.push({ index: position.get(id), row: mine }); else additions.push(mine);
  }
  return { changes: { updates, additions }, merged, sent };
}

async function locate() {
  const { sheetId } = store.state;
  if (checked && checked.sheetId === sheetId) return checked;
  let id = await sheet.findSheet();
  if (!id) id = await sheet.createSheet();
  const titles = await sheet.prepareTabs(id);
  const email = store.state.email ?? await sheet.accountEmail().catch(() => null);
  store.update((s) => {
    // Il foglio di prima non c'è più: quello nuovo riceve tutto ciò che è su questo dispositivo.
    if (sheetId && sheetId !== id) for (const n of NAMES) for (const r of Object.keys(s[n])) s.pending[n][r] = true;
    s.sheetId = id;
    s.email = email;
  });
  return (checked = { sheetId: id, titles });
}
export function forgetSheet() { checked = null; }
