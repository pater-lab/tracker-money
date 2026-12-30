// Collega dati, schermate e azioni.
import * as store from './store.js';
import * as views from './views.js';
import { sync, forgetSheet } from './sync.js';
import { loadGoogle, hasToken, forgetToken } from './auth.js';
import { summarize, today, money, parseAmount, inOrder } from './calc.js';
import { createOrbs } from './orbs.js';
import { glyph } from './icons.js';
import { createEntry } from './entry.js';
import { readFile, planImport } from './import.js';
import { h, button } from './dom.js';

const $ = (id) => document.getElementById(id);
const wide = matchMedia('(min-width: 960px)');
const orbs = createOrbs({ onTap: (name) => act.select(name) }), calm = matchMedia('(prefers-reduced-motion: reduce)');
const ui = { orbs: orbs.el, busy: false, selected: null, filter: null, period: null, year: null, open: null, editing: null, leaving: false, draft: null, note: null };
const SCREENS = { '': 'mese', movimenti: 'movimenti', andamento: 'andamento', storico: 'storico', budget: 'budget', impostazioni: 'impostazioni' };
const TABS = [['', 'Mese', 'month'], ['movimenti', 'Movimenti', 'list'], ['andamento', 'Andamento', 'trend'], ['storico', 'Storico', 'trend', 'wide'], ['budget', 'Budget', 'goal']];

let screen = '', openedHere = false, S;
const route = () => location.hash.slice(1);
const go = (to) => { location.hash = to; };
const linked = () => Boolean(store.state.sheetId);
const names = () => inOrder(store.alive('categorie')).filter((c) => c.tipo !== 'fissa').map((c) => c.nome);

// --- Avvisi, con "Annulla" quando si può tornare indietro
let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  const close = () => $('toast').replaceChildren();
  $('toast').replaceChildren(h('span', {}, text), ...(undo ? [button('Annulla', () => { close(); undo(); })] : []));
  toastTimer = setTimeout(close, undo ? 6000 : 5000);
}

// Salva righe e prepara il ritorno alla versione precedente.
function change(table, rows, text) {
  const list = [rows].flat(), before = list.map((r) => store.state[table][r.id] ?? { ...r, eliminato: true });
  try { store.put(table, list); } catch (e) { toast(e.message); return false; }
  if (text) toast(text, () => { store.put(table, before); send(); });
  return true;
}

// Le prime versioni creavano una categoria "Nuova" appena toccavi Aggiungi: quelle rimaste vuote si tolgono da sole.
function tidy() {
  const used = new Set(store.alive('movimenti').map((m) => m.categoria));
  const left = store.alive('categorie').filter((c) => /^Nuova( \d+)?$/.test(c.nome) && !c.budget && !used.has(c.nome) && c.modificato < '2027-01-03');
  if (left.length) store.put('categorie', left.map((c) => ({ ...c, eliminato: true })));
  return left.length;
}

// --- Invio al foglio. Dentro un tocco può aprire la finestra di Google; altrimenti parte solo se l'accesso è ancora valido.
async function send({ loud = false, tap = true } = {}) {
  if (!navigator.onLine) { if (loud) toast('Sei senza rete. I dati sono al sicuro qui e partiranno dopo.'); return; }
  if (!tap && !hasToken()) return;
  const first = !linked();
  ui.busy = true; schedule();
  try {
    let { unreadable } = await sync();
    if (tidy()) ({ unreadable } = await sync());
    if (unreadable && (loud || unreadable !== ui.unreadable)) toast(unreadable === 1 ? 'Una riga del foglio ha data o importo non validi: non è contata.' : `${unreadable} righe del foglio hanno data o importo non validi: non sono contate.`);
    else if (loud && !first) toast('Tutto aggiornato.');
    ui.unreadable = unreadable;
  } catch (e) {
    if (loud || !linked()) toast(e.message);
  } finally { ui.busy = false; schedule(); }
}
function syncButton(extra = '') {
  const n = store.pendingCount();
  // Aggiorna i dati e, se c'è, prende anche la versione nuova dell'app.
  const b = button(ui.busy ? 'Aggiorno…' : n ? `Invia ${n}` : 'Aggiorna', () => { checkUpdate(); send({ loud: true }); }, { class: `chip sync ${extra}${n && !ui.busy ? ' warn' : ''}${ui.busy ? ' busy' : ''}`, disabled: ui.busy });
  b.prepend(glyph('refresh'));
  return b;
}

const settingsButton = (extra = '') => { const b = button('', () => go('impostazioni'), { class: `chip sync round ${extra}`, 'aria-label': 'Impostazioni', ...(screen === 'impostazioni' && { 'aria-current': 'page' }) }); b.append(glyph('sliders')); return b; };

// --- Fisse. L'id dice quale fissa e quale mese: confermarla da due dispositivi non crea doppioni.
const paidText = (m) => (m.importo ? `Pagata · ${m.categoria} ${money(m.importo)}` : `Saltata · ${m.categoria}`);
function fixedRow(c, { key, date }) {
  const id = `fissa-${key}-${c.id}`, old = store.state.movimenti[id];
  return { id: old && !old.eliminato ? crypto.randomUUID() : id, tipo: 'fissa', categoria: c.nome, importo: c.budget, data: date, commento: '' };
}

// --- Inserimento
const entry = createEntry($('entry'), {
  categories: names,
  onSave({ fresh, ...m }) {          // fresh: fissa da confermare, ha già il suo id
    const isNew = !m.id, row = { ...m, id: m.id ?? crypto.randomUUID() };
    if (!change('movimenti', row, fresh ? paidText(m) : `${isNew ? 'Salvata' : 'Modificata'} · ${m.categoria} ${money(m.importo)}`)) return;
    send();                       // prima di chiudere: il tocco deve essere ancora valido per Google
    closeEntry();
    navigator.vibrate?.([10, 40, 18]);
    if (m.tipo === 'uscita') setTimeout(() => orbs.flash(m.categoria), 60);
  },
  onDelete(id) {
    const m = store.state.movimenti[id];
    if (m) change('movimenti', { ...m, eliminato: true }, `Eliminata · ${m.categoria} ${money(m.importo)}`);
    send(); closeEntry();
  },
  onClose: () => closeEntry(),
});
// typing: apre subito la tastiera sull'importo. Android lo permette solo dentro il tocco, per questo si disegna senza aspettare.
function openEntry(typing = false) {
  if (!wide.matches) { $('toast').replaceChildren(); openedHere = true; go('nuova'); draw(); }
  if (typing) entry.focus();
}
function closeEntry() {
  entry.reset();
  if (route() !== 'nuova') return;
  if (openedHere) history.back(); else location.replace(`#${screen}`);
}

const act = {
  go, syncButton, settingsButton, sync: () => send({ loud: true }),
  select: (n) => { if (!linked()) return; ui.selected = !n || ui.selected === n ? null : n; schedule(); },
  showCategory: (n) => { ui.period = null; ui.filter = n; go('movimenti'); },
  showAll: () => { ui.period = null; ui.filter = null; go('movimenti'); },
  add: () => { entry.reset(names().includes(ui.selected ?? ui.filter) ? ui.selected ?? ui.filter : undefined); openEntry(true); },
  addSalary: () => { entry.reset(undefined, 'entrata'); openEntry(true); },
  edit: (m) => { entry.load(m); openEntry(); },
  payFixed(c, due) {
    if (!c.budget) return act.editFixed(c, due); // senza importo previsto: prima va scritto
    const row = fixedRow(c, due);
    if (change('movimenti', row, paidText(row))) send();
  },
  editFixed: (c, due) => { entry.load({ ...fixedRow(c, due), fresh: true }); openEntry(); },
  showDue: (key) => { ui.period = key; ui.filter = null; go('movimenti'); },
  note: (id) => { ui.note = ui.note === id ? null : id; schedule(); },
  filter: (n) => { ui.filter = n; ui.note = null; schedule(); },
  period: (k) => { ui.period = k; schedule(); },
  year: (y) => { ui.year = y; ui.open = null; schedule(); },
  month: (k) => { ui.open = k; schedule(); },
  open: (k) => { ui.open = ui.open === k ? null : k; schedule(); },
  rename(c, raw) {
    const nome = raw.trim(), taken = store.alive('categorie').some((o) => o.id !== c.id && o.nome.toLowerCase() === nome.toLowerCase());
    if (!nome || nome === c.nome || taken) { if (taken) toast(`"${nome}" esiste già.`); return schedule(true); }
    const kind = c.tipo === 'fissa' ? 'fissa' : 'uscita', moved = store.alive('movimenti').filter((m) => m.tipo === kind && m.categoria === c.nome).map((m) => ({ ...m, categoria: nome }));
    if (c.id === ui.draft?.id) ui.draft = null;
    if (change('categorie', { ...(store.state.categorie[c.id] ?? c), nome })) { if (moved.length) change('movimenti', moved); send({ tap: false }); }
  },
  amount(c, raw) {
    const budget = raw.trim() ? parseAmount(raw) : 0;
    if (!(budget >= 0)) { toast('Scrivi un importo, per esempio 300.'); return schedule(true); }
    if (c.id === ui.draft?.id) { ui.draft = { ...c, budget }; return schedule(); }
    if (change('categorie', { ...store.state.categorie[c.id], budget })) send({ tap: false });
  },
  // Più e Meno: di 10 in 10, di 50 in 50 dai 500 in su. L'invio aspetta che tu abbia finito di toccare.
  step(c, d, field) {
    const now = parseAmount(field.value) || 0, by = now + d >= 500 ? 50 : 10, budget = Math.max(0, d > 0 ? (Math.floor(now / by) + 1) * by : (Math.ceil(now / by) - 1) * by);
    field.value = budget || '';
    if (c.id === ui.draft?.id) { ui.draft = { ...ui.draft, budget }; return schedule(); }
    if (change('categorie', { ...store.state.categorie[c.id], budget })) { clearTimeout(sendLater); sendLater = setTimeout(() => send({ tap: false }), 800); }
  },
  editBudget(id) {
    document.activeElement?.blur?.(); // salva quello che stavi scrivendo
    ui.draft = null; ui.editing = id; schedule();
  },
  addCategory(tipo) {
    document.activeElement?.blur?.();
    ui.draft = { id: crypto.randomUUID(), nome: '', tipo, budget: 0 }; // si salva solo quando ha un nome
    ui.editing = ui.draft.id; focusKey = `${ui.draft.id}-nome`; schedule();
  },
  removeCategory(c) { ui.editing = null; if (c.id === ui.draft?.id) { ui.draft = null; return schedule(); } change('categorie', { ...store.state.categorie[c.id], eliminato: true }, `Tolta · ${c.nome}`); send({ tap: false }); },
  // Import: prima si legge il file e si mostra cosa succede, poi si conferma.
  async readImport(file) {
    try { ui.plan = planImport(readFile(await file.text()), store.state); } catch (e) { ui.plan = null; toast(e.message); }
    draw(); $('view').querySelector('.plan')?.scrollIntoView({ block: 'center' });
  },
  cancelImport() { ui.plan = null; schedule(); },
  doImport() {
    const { movimenti, categorie } = ui.plan, old = (t, list) => list.map((r) => store.state[t][r.id] ?? { ...r, eliminato: true });
    const before = { movimenti: old('movimenti', movimenti), categorie: old('categorie', categorie) };
    if (!change('categorie', categorie) || !change('movimenti', movimenti)) return;
    ui.plan = null;
    toast('Import fatto.', () => { store.put('movimenti', before.movimenti); store.put('categorie', before.categorie); send(); });
    send(); go('');
  },
  leave() {
    if (!ui.leaving) { ui.leaving = true; return schedule(); }
    ui.leaving = false; forgetToken(); forgetSheet(); store.clearDevice(); go('');
  },
};

// --- Ricarica dopo un aggiornamento dell'app, mai mentre scrivi.
let registration, fresh = false;
const checkUpdate = () => registration?.update().catch(() => {});
function renew() {
  const writing = route() === 'nuova' || entry.dirty || ui.plan || document.activeElement?.matches?.('#view input:not([type=range])');
  if (fresh && !ui.busy && !writing) { fresh = false; location.reload(); }
}

// --- Disegno. Più richieste ravvicinate diventano un disegno solo; chi sta scrivendo non perde il cursore.
const SAMPLE = [['Spesa', 6], ['Macchina', 4], ['Cibo fuori', 9], ['Attività', 3], ['Viaggi', 7], ['Regali', 2], ['Salute', 2]].map(([name, value]) => ({ name, value, text: '' })); // schermata di benvenuto
let drawn = false, shown = 0, counting = 0, reveal = false;
// Il numero grande scorre verso il nuovo valore.
function countUp() {
  const big = $('view').querySelector('[data-value]');
  cancelAnimationFrame(counting);
  if (!big) return;
  const to = Number(big.dataset.value), from = shown, t0 = performance.now();
  if (calm.matches || from === to || document.hidden) { shown = to; big.textContent = money(to); return; }
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / 550); shown = p < 1 ? from + (to - from) * (1 - (1 - p) ** 4) : to;
    big.textContent = money(p < 1 ? Math.round(shown) : to);
    if (p < 1) counting = requestAnimationFrame(tick);
  };
  tick(t0);
}
let queued = false, focusKey = null, sendLater;
function schedule(discard = false) {
  if (discard === true) document.activeElement?.blur?.();
  if (!queued) { queued = true; setTimeout(() => { queued = false; draw(); }, 0); }
}
function draw() {
  const at = route(), entering = at === 'nuova' && linked() && !wide.matches;
  const next = at in SCREENS ? at : at === 'nuova' ? screen : '';
  const changed = next !== screen; screen = next;
  if (changed) { ui.selected = null; ui.leaving = false; ui.plan = null; ui.draft = null; ui.note = null; ui.editing = null; }

  Object.assign(ui, { pending: store.pendingCount(), sheetUrl: linked() ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(store.state.sheetId)}` : null });
  const categories = inOrder(store.alive('categorie'));
  S = summarize(store.alive('movimenti'), categories, today());

  const active = document.activeElement, key = focusKey ?? active?.dataset?.key, typed = !focusKey && key ? active.value : null;
  $('view').className = `${linked() ? '' : 'welcome'}${changed || !drawn ? ' enter' : ''}`; drawn = true;
  $('view').replaceChildren(...(linked() ? views[SCREENS[screen]](S, ui, act, categories) : views.welcome(ui, act)).filter(Boolean));
  if (key) {
    const field = $('view').querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (field) { field.focus(); if (typed !== null) field.value = typed; else field.select(); }
    focusKey = null;
  }

  $('nav').hidden = !linked();
  $('nav').replaceChildren(h('div', { class: 'tabs' }, TABS.map(([to, name, picture, extra]) => {
    const here = screen === to || (!wide.matches && ((to === 'andamento' && screen === 'storico') || (to === '' && screen === 'impostazioni')));
    return h('button', { type: 'button', onclick: () => go(to), class: `text ${extra ?? ''}`, ...(here && { 'aria-current': 'page' }) }, glyph(picture), name);
  })), h('span', { class: 'small dim wide days' }, `${views.label(S.current)}, ${views.daysText(S).toLowerCase()}`), syncButton('wide'), settingsButton('wide'), button('', act.add, { class: 'add', 'aria-label': 'Aggiungi movimento' }));

  $('entry').hidden = !linked();
  $('entry').classList.toggle('open', entering);
  $('view').inert = $('nav').inert = entering;
  document.documentElement.style.overflow = entering ? 'hidden' : '';
  entry.refresh();
  if (changed) scrollTo(0, 0);
  const row = $('view').querySelector('.scroller'), chosen = row?.querySelector('[aria-pressed=true]');
  if (chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  if (orbs.el.isConnected && !entering) orbs.update(linked() ? [views.mainOrb(S, S.cats.find((c) => c.name === ui.selected)), ...S.cats.map((c) => ({ name: c.name, value: c.spent, text: money(Math.round(c.spent)), ratio: c.budget ? c.spent / c.budget : null }))] : SAMPLE, ui.selected);
  if (reveal) { reveal = false; document.activeElement.scrollIntoView({ block: 'center' }); }
  countUp();
  renew();
}

addEventListener('hashchange', () => {
  if (route() !== 'nuova') { if (openedHere) { openedHere = false; entry.reset(); } }
  draw();
});
// Tastiera del telefono aperta su un campo della pagina: il menu si toglie e il campo torna al centro dello spazio rimasto.
let tallest = innerHeight, across = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== across) { across = innerWidth; tallest = 0; }
  tallest = Math.max(tallest, innerHeight);
  const typing = !wide.matches && innerHeight < tallest * 0.78 && Boolean(document.activeElement?.matches('#view input, #view textarea'));
  document.body.classList.toggle('typing', typing); reveal = typing;
  schedule();
});
addEventListener('online', () => { loadGoogle().catch(() => {}); send({ tap: false }); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUpdate(); schedule(); send({ tap: false }); } });
store.onChange(() => schedule());

if (linked()) tidy();
if (route() === 'nuova') history.replaceState(null, '', '#');
draw();
document.fonts?.ready.then(() => schedule());
loadGoogle().catch(() => {});       // pronto in anticipo, così la finestra si apre subito al tocco

// --- Aggiornamento dell'app: si cerca a ogni apertura e ritorno; la pagina si ricarica da sola, mai mentre scrivi.
if (navigator.serviceWorker) {
  const updating = Boolean(navigator.serviceWorker.controller); // alla prima installazione non serve ricaricare
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) { fresh = true; renew(); } });
  navigator.serviceWorker.register('sw.js').then((r) => { registration = r; }).catch(() => {});
  setInterval(checkUpdate, 36e5);
}
navigator.storage?.persist?.();     // chiede ad Android di non cancellare la copia locale
