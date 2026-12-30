// Calcoli puri: nessun accesso a schermo, rete o memoria. Provati in tests/calcoli.mjs.
import { PAYDAY, SALARY, CATEGORY_ORDER } from './config.js';

export const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
const WEEKDAYS = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];

// --- Date: sempre testo "2026-12-30". Il numero di giorno serve per le differenze.
export const dayNumber = (iso) => Date.parse(iso) / 864e5;
export const fromDayNumber = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);
export const today = () => new Date().toLocaleDateString('sv-SE'); // data locale, non UTC
export const isDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && fromDayNumber(dayNumber(s)) === s;

export function dayLabel(iso, now) {
  const ago = daysBetween(iso, now);
  if (ago === 0) return 'Oggi';
  if (ago === 1) return 'Ieri';
  return `${WEEKDAYS[new Date(iso).getUTCDay()]} ${shortDate(iso)}`;
}
export const shortDate = (iso) => `${Number(iso.slice(8))} ${MONTHS[iso.slice(5, 7) - 1].slice(0, 3).toLowerCase()}`;
export const longDate = (iso) => `${Number(iso.slice(8))} ${MONTHS[iso.slice(5, 7) - 1].toLowerCase()}`;

// --- Importi: si somma in centesimi per non accumulare errori.
export const sum = (list) => list.reduce((t, n) => t + Math.round(n * 100), 0) / 100;
export function money(n) {
  const cents = Math.round(Math.abs(n) * 100);
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '’');
  const rest = cents % 100;
  return (n < 0 && cents ? '−' : '') + whole + (rest ? `.${String(rest).padStart(2, '0')}` : '');
}
export function parseAmount(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN;
  const s = String(v ?? '').trim().replace(/[’'\s]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 100) / 100 : NaN;
}

// --- Periodi. Un periodo è un mese "da stipendio a stipendio", indicato da un numero: anno * 12 + mese.
export const periodName = (key) => MONTHS[key % 12];
export const periodYear = (key) => Math.floor(key / 12);
const monthKey = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;

// Giorno di paga previsto nel mese: il 25, o il venerdì prima se cade di sabato o domenica.
export function payday(key) {
  const n = Date.UTC(periodYear(key), key % 12, PAYDAY) / 864e5;
  const weekday = new Date(n * 864e5).getUTCDay();
  return fromDayNumber(n - (weekday === 6 ? 1 : weekday === 0 ? 2 : 0));
}

// Lo stipendio di fine gennaio apre febbraio. Se arriva in ritardo, nei primi giorni del mese, apre quel mese.
export const periodOpenedBy = (iso) => monthKey(iso) + (Number(iso.slice(8)) > 10 ? 1 : 0);

export function makePeriods(movements) {
  const starts = new Map();
  for (const m of movements) {
    if (m.tipo !== 'entrata' || m.categoria !== SALARY) continue;
    const key = periodOpenedBy(m.data);
    if (!starts.has(key) || m.data < starts.get(key)) starts.set(key, m.data); // due stipendi nello stesso mese: conta il primo
  }
  const last = starts.size ? Math.max(...starts.keys()) : Infinity;
  // Dopo l'ultimo stipendio registrato non si inventa un mese nuovo: si aspetta il prossimo.
  const startOf = (key) => starts.get(key) ?? (key > last ? null : payday(key - 1));
  const periodOf = (iso) => {
    let key = monthKey(iso) + 1;
    for (;; key--) { const s = startOf(key); if (s && s <= iso) return key; }
  };
  return { startOf, periodOf, hasSalary: starts.size > 0 };
}

const place = CATEGORY_ORDER.map((n) => n.toLowerCase());
const rank = (c) => { const i = place.indexOf(c.nome.toLowerCase()); return i < 0 ? place.length - 1.5 : i; };
export const inOrder = (categories) => [...categories].sort((a, b) => rank(a) - rank(b));

export const spentBy = (rows) => {
  const by = new Map();
  for (const m of rows) if (m.tipo === 'uscita') by.set(m.categoria, [...(by.get(m.categoria) ?? []), m.importo]);
  return new Map([...by].map(([name, list]) => [name, sum(list)]));
};

// Fisse: valgono gli importi confermati, più quelle ancora da confermare (solo nel mese in corso).
export function totals(rows, due = 0) {
  const income = sum(rows.filter((m) => m.tipo === 'entrata').map((m) => m.importo));
  const spent = sum(rows.filter((m) => m.tipo === 'uscita').map((m) => m.importo));
  const fixed = sum([due, ...rows.filter((m) => m.tipo === 'fissa').map((m) => m.importo)]);
  return { income, spent, fixed, saved: sum([income, -spent, -fixed]) };
}

// Spese di ogni giorno del periodo, con il totale fino a quel giorno. Le fisse non contano.
export function dailySpend(rows, start, end) {
  const spent = rows.filter((m) => m.tipo === 'uscita'), days = [], until = spent.reduce((d, m) => (m.data > d ? m.data : d), end);
  for (let n = dayNumber(start), total = 0; n <= dayNumber(until); n++) {
    const date = fromDayNumber(n), day = sum(spent.filter((m) => m.data === date).map((m) => m.importo));
    total = sum([total, day]); days.push({ date, spent: day, total });
  }
  return days;
}

// Quanto avanza ogni mese di un anno, sommato. months: i mesi chiusi e quello in corso (now), con quello che c'è adesso: niente previsioni.
export function savings(months, year) {
  let total = 0;
  const list = months.filter((p) => periodYear(p.key) === year).map((p) => { total = sum([total, p.saved]); return { ...p, total }; });
  return { year, total, months: list };
}

// Tutto quello che serve alle schermate, da movimenti e categorie.
export function summarize(movements, categories, now) {
  const periods = makePeriods(movements);
  const current = periods.periodOf(now);
  const byPeriod = new Map([[current, []]]);
  for (const m of movements) {
    const key = periods.periodOf(m.data);
    if (!byPeriod.has(key)) byPeriod.set(key, []);
    byPeriod.get(key).push(m);
  }
  const variable = categories.filter((c) => c.tipo !== 'fissa');

  // Fisse da confermare: nel mese in corso, e in quello prima se era già seguito qui (uno stipendio o una fissa confermata).
  const paidIn = (key) => new Set((byPeriod.get(key) ?? []).filter((m) => m.tipo === 'fissa').map((m) => m.categoria));
  const dueIn = (key) => { const paid = paidIn(key); return categories.filter((c) => c.tipo === 'fissa' && !paid.has(c.nome)); };

  const rows = byPeriod.get(current);
  const start = periods.startOf(current), before = current - 1;
  const due = [paidIn(before).size || (byPeriod.get(before) ?? []).some((m) => m.categoria === SALARY) ? { key: before, date: fromDayNumber(dayNumber(start) - 1), items: dueIn(before) } : null,
    { key: current, date: now, items: dueIn(current) }].filter((d) => d?.items.length);
  const next = payday(current);
  const daysLeft = daysBetween(now, next);               // zero o meno: lo stipendio è in ritardo
  const elapsed = daysBetween(start, now) + 1;
  const length = Math.max(daysBetween(start, next), elapsed);
  const t = totals(rows, sum(dueIn(current).map((c) => c.budget))), { fixed } = t, by = spentBy(rows);
  const budget = sum(variable.map((c) => c.budget)), left = sum([budget, -t.spent]);

  const names = variable.map((c) => c.nome);
  const cats = [...variable.map((c) => ({ name: c.nome, budget: c.budget })),
    ...[...by.keys()].filter((n) => !names.includes(n)).map((name) => ({ name, budget: 0 }))] // categorie tolte ma usate
    .map((c) => ({ ...c, spent: by.get(c.name) ?? 0, left: sum([c.budget, -(by.get(c.name) ?? 0)]), moves: rows.filter((m) => m.tipo === 'uscita' && m.categoria === c.name).length }));

  const early = elapsed < 7;                              // nei primi giorni il ritmo non dice nulla
  const planned = sum([t.income, -fixed, -budget]);       // quanto resta se rispetti il budget
  // Quanto resterà a fine mese spendendo come finora: solo un'indicazione, non entra nei totali.
  const projection = early || daysLeft < 1 || !t.income ? null : Math.round(sum([t.income, -fixed, -(t.spent / elapsed) * length]));

  const closed = [...byPeriod.keys()].filter((k) => k < current).sort((a, b) => a - b)
    // Le fisse del mese appena chiuso ancora da confermare restano contate: così la cifra non salta quando il mese cambia.
    .map((key) => ({ key, ...totals(byPeriod.get(key), sum((due.find((d) => d.key === key)?.items ?? []).map((c) => c.budget))) }));
  const months = t.income ? [...closed, { key: current, ...t, now: true }] : closed;

  // Dati del grafico giornaliero di un mese, in corso o chiuso.
  const chart = (key) => {
    const from = periods.startOf(key), open = key === current, days = dailySpend(byPeriod.get(key) ?? [], from, open ? now : fromDayNumber(dayNumber(periods.startOf(key + 1)) - 1));
    const end = open && daysLeft > 0 ? fromDayNumber(dayNumber(next) - 1) : days.at(-1).date;
    return { days, end: end > days.at(-1).date ? end : days.at(-1).date, length: Math.max(days.length, daysBetween(from, end) + 1), budget: open ? budget : 0 };
  };

  return { chart, periods, byPeriod, current, start, next, daysLeft, elapsed, length, ...t, budget, left, cats, due,
    daily: Math.floor(Math.max(0, left) / Math.max(1, daysLeft) * 100) / 100, planned, projection, closed, months,
    // Per scegliere un budget: dove arriva la categoria di questo passo, e la media dei mesi chiusi.
    pace: (n) => (early ? null : Math.round((by.get(n) ?? 0) / elapsed * length)),
    usual: (n) => { const past = closed.filter((p) => p.income).slice(-6); return past.length ? Math.round(sum(past.map((p) => spentBy(byPeriod.get(p.key)).get(n) ?? 0)) / past.length) : null; } };
}
