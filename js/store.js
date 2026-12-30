// Copia dei dati su questo dispositivo: si vede subito e funziona senza rete.
// Ogni riga ha: id, modificato (data e ora), eliminato. "pending" elenca quelle da inviare al foglio.
import { DEFAULT_CATEGORIES } from './config.js';

const KEY = 'tracker-spese';
export const SEED = '1970-01-01T00:00:00.000Z'; // categorie di partenza: cedono a quelle già nel foglio
const listeners = new Set();

function blank() {
  const categorie = {}, pending = { movimenti: {}, categorie: {} };
  DEFAULT_CATEGORIES.forEach((nome, i) => {
    const id = `base-${i + 1}`;
    categorie[id] = { id, nome, tipo: 'variabile', budget: 0, modificato: SEED, eliminato: false };
    pending.categorie[id] = true;
  });
  return { sheetId: null, email: null, syncedAt: null, movimenti: {}, categorie, pending };
}
function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? blank(); } catch { return blank(); }
}
export let state = read();

function write() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {
    state = read();
    throw new Error('Memoria del dispositivo piena o bloccata: non salvato.');
  }
  listeners.forEach((f) => f());
}
export const onChange = (f) => listeners.add(f);
// Un'altra scheda aperta ha salvato: si riparte dai suoi dati.
globalThis.addEventListener?.('storage', (e) => { if (e.key === KEY || e.key === null) { state = read(); listeners.forEach((f) => f()); } });

export const alive = (table) => Object.values(state[table]).filter((r) => !r.eliminato);
export const pendingCount = () => Object.entries(state.pending)
  .flatMap(([table, ids]) => Object.keys(ids).filter((id) => state[table][id]?.modificato !== SEED)).length;

// Salva una o più righe e le mette in coda per il foglio.
export function put(table, rows) {
  for (const row of [rows].flat()) {
    const before = state[table][row.id]?.modificato ?? '';
    let now = new Date().toISOString();
    if (now <= before) now = new Date(Date.parse(before) + 1).toISOString(); // orologio spostato indietro
    state[table][row.id] = { eliminato: false, ...row, modificato: now };
    state.pending[table][row.id] = true;
  }
  write();
}
export function update(change) { change(state); write(); }
export function clearDevice() { localStorage.removeItem(KEY); state = blank(); listeners.forEach((f) => f()); }
