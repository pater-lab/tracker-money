// Quattro riassunti da provare in cima a Mese. Ricevono i dati già calcolati e restituiscono elementi.
// d: { top, value, under, used, goal, sel } come nel riassunto attuale.
import { h, button, wide } from './dom.js';
import { icon } from './icons.js';
import { money, sum, daysBetween, dayNumber, fromDayNumber, longDate } from './calc.js';

export const LOOKS = ['Insieme', 'Mosaico', 'Livello', 'Giorni'];
const pc = matchMedia('(min-width: 960px)');
const cur = () => h('i', { class: 'cur' }, 'CHF');
const mark = (name) => h('i', { class: 'badge' }, icon(name));
const figure = (n) => h('div', { class: 'big', style: { '--w': wide(money(n)) } }, h('span', { 'data-value': String(n) }, money(n)), h('i', { class: 'unit' }, 'CHF'));
const used = (d) => (d.goal ? `${money(d.used)} spesi di ${money(d.goal)} CHF` : d.under);

// Divide un rettangolo in riquadri con l'area proporzionale al peso. Misure in percentuale; ratio: larghezza / altezza.
export function mosaic(items, ratio, box = { x: 0, y: 0, w: 100, h: 100 }) {
  if (items.length < 2) return items.map((i) => ({ ...i, ...box }));
  const all = items.reduce((t, i) => t + i.weight, 0);
  let n = 1, first = items[0].weight;
  while (n < items.length - 1 && Math.abs(all / 2 - first - items[n].weight) < Math.abs(all / 2 - first)) first += items[n++].weight;
  const part = first / all, side = box.w * ratio >= box.h;
  const a = side ? { ...box, w: box.w * part } : { ...box, h: box.h * part };
  const b = side ? { ...box, x: box.x + a.w, w: box.w - a.w } : { ...box, y: box.y + a.h, h: box.h - a.h };
  return [...mosaic(items.slice(0, n), ratio, a), ...mosaic(items.slice(n), ratio, b)];
}

// Quanto dovrebbe restare oggi spendendo la stessa cifra ogni giorno, e di quanto sei sopra o sotto.
export function pace(S, goal, spent) {
  const ideal = Math.max(0, goal * (1 - Math.min(S.elapsed, S.length) / S.length));
  return { ideal, ahead: Math.round(sum([goal, -spent]) - ideal) };
}

// 2. Mosaico: un riquadro bianco con quanto resta e uno per categoria, grande quanto la spesa (con un minimo e un massimo, per leggerli tutti).
function tiles(S, ui, act, d) {
  const list = [...S.cats].sort((a, b) => b.spent - a.spent), total = Math.max(1, S.spent);
  const boxes = mosaic(list.map((c) => ({ c, weight: Math.min(Math.max(c.spent, total * 0.065), total * 0.45) })), pc.matches ? 2.3 : 1.1);
  return [h('div', { class: 'tile rest' }, h('span', {}, d.top), figure(d.value), h('span', { class: 'small' }, used(d))),
    h('div', { class: `mosaic${d.sel ? ' picking' : ''}` }, boxes.map(({ c, x, y, w, h: t }, i) => h('div', { class: 'cell', style: { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${t}%` } },
      h('button', { type: 'button', class: `tile${i < 3 ? ' top' : ''}${t < 26 ? ' flat' : ''}${w < (pc.matches ? 13 : t < 26 ? 34 : 27) ? ' tiny' : ''}`, 'aria-pressed': String(d.sel?.name === c.name), 'aria-label': `${c.name}, ${money(Math.round(c.spent))} franchi`, onclick: () => act.select(c.name) },
        mark(c.name), h('span', { class: 'what' }, h('span', { class: 'name' }, c.name), h('b', {}, money(Math.round(c.spent)), cur()))))))];
}

// 3. Livello: il budget è pieno a inizio mese e scende. Il segno a lato è dove dovresti essere oggi.
function tank(S, ui, act, d) {
  const level = (left, goal) => `${goal ? Math.max(0, Math.min(1, left / goal)) * 100 : 0}%`, p = pace(S, d.goal, d.used);
  return [h('div', { class: 'level' },
    h('div', { class: 'tank' }, h('i', { class: 'full', style: { height: level(d.value, d.goal) } }),
      h('div', { class: 'spent' }, h('span', {}, d.sel ? d.sel.name : 'Spesi'), h('b', {}, money(d.used), cur())),
      h('div', { class: 'left' }, h('span', {}, !d.goal ? 'Senza budget' : d.value < 0 ? 'Oltre il budget' : 'Restano'), figure(d.value))),
    h('div', { class: 'scale' }, h('span', { class: `at${p.ideal < d.goal * 0.2 ? ' up' : ''}`, style: { bottom: level(p.ideal, d.goal) } }, h('i'), 'Ritmo', h('br'), 'giusto'))),
  h('p', { class: 'note-pace' }, !d.goal ? 'Questa categoria non ha un budget.' : p.ahead === 0 ? 'Sei in linea con il ritmo giusto per arrivare a fine mese.' : p.ahead > 0 ? `Stai andando bene: ${money(p.ahead)} CHF in meno del ritmo giusto.` : `Rallenta un po’: ${money(-p.ahead)} CHF oltre il ritmo giusto.`),
  h('div', { class: 'tubes' }, S.cats.map((c) => h('button', { type: 'button', 'aria-pressed': String(d.sel?.name === c.name), 'aria-label': c.budget ? `${c.name}, restano ${money(Math.round(c.left))} franchi` : `${c.name}, spesi ${money(Math.round(c.spent))} franchi`, onclick: () => act.select(c.name) },
    h('span', { class: `tube${c.budget && c.left < 0 ? ' over' : ''}` }, h('i', { style: { height: c.budget ? level(c.left, c.budget) : '0%' } })), mark(c.name))))];
}

// 4. Giorni: tutto il periodo a colpo d'occhio, un disco per giorno, grande quanto hai speso.
function calendar(S, ui, act, d, now) {
  const spent = new Map(S.chart(S.current).days.map((x) => [x.date, x.spent])), top = Math.max(1, ...spent.values());
  const from = dayNumber(S.start), length = Math.max(S.length, spent.size), blank = (new Date(from * 864e5).getUTCDay() + 6) % 7;
  const day = spent.has(ui.day) ? ui.day : null;
  const cells = Array.from({ length }, (_, i) => {
    const date = fromDayNumber(from + i), v = spent.get(date) ?? 0, n = String(Number(date.slice(8)));
    if (date > now && !v) return h('span', { class: 'next' }, n);
    return h('button', { type: 'button', class: `${v ? '' : 'none'}${v === top ? ' most' : ''}${date === now ? ' now' : ''}`, 'aria-pressed': String(day === date), 'aria-label': `${longDate(date)}, ${v ? `${money(v)} franchi` : 'nessuna spesa'}`, onclick: () => act.day(date) },
      v ? h('i', { style: { '--d': (0.56 + 0.44 * (v / top)).toFixed(3) } }) : null, h('span', {}, n));
  });
  return [h('div', { class: 'hero' }, h('div', { class: 'row small dim' }, h('span', {}, day ? `Spesi il ${longDate(day)}` : d.top), h('span', { class: 'phone' }, d.days)), figure(day ? spent.get(day) : d.value),
    h('div', { class: 'row small dim' }, h('span', {}, day ? `${Math.max(0, daysBetween(day, now))} giorni fa`.replace(/^0 giorni fa/, 'oggi').replace(/^1 giorni fa/, 'ieri') : used(d)))),
  h('div', { class: 'days7' }, ['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((x) => h('span', { class: 'week', 'aria-hidden': 'true' }, x)), Array.from({ length: blank }, () => h('span')), cells)];
}

export function summary(S, ui, act, d, now) {
  const intro = h('div', { class: 'row small dim phone' }, h('span', {}, d.days));
  if (ui.look === 1) return [intro, ui.orbs];
  if (ui.look === 2) return [intro, ...tiles(S, ui, act, d)];
  if (ui.look === 3) return [intro, ...tank(S, ui, act, d)];
  return calendar(S, ui, act, d, now);
}
export const picker = (ui, act) => h('div', { class: 'looks', role: 'group', 'aria-label': 'Riassunto da provare' }, LOOKS.map((name, i) => button(name, () => act.look(i + 1), { 'aria-pressed': String(ui.look === i + 1) })));
// La sfera di "Insieme": quanto resta, nella stessa scala delle categorie. I testi seguono la categoria scelta.
export const mainOrb = (S, sel) => { const [goal, left] = sel ? [sel.budget, sel.left] : [S.budget, S.left];
  return { name: '', main: true, value: Math.max(0, S.left), ratio: null, top: sel ? sel.name : S.left < 0 ? 'Oltre il budget' : 'Restano', text: money(goal ? left : sel.spent), under: goal ? `${sel ? 'restano ' : ''}di ${money(goal)} CHF` : 'spesi' }; };
