// Quanto hai speso, giorno per giorno: la linea sale quando spendi e resta piatta quando non spendi.
import { h } from './dom.js';
import { money, shortDate, longDate } from './calc.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, ...children) => { const el = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); el.append(...children); return el; };
// Tacche tonde: 1, 2 o 5 seguito da zeri, al massimo quattro.
function ticks(top) {
  const raw = top / 4, unit = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((n) => n * unit).find((s) => s >= raw);
  return [1, 2, 3, 4].map((n) => n * step).filter((v) => v <= top * 1.02);
}

// days: [{ date, spent, total }] fino a oggi; length: giorni di tutto il mese; end: ultimo giorno del mese.
export function spendChart({ days, length, end, budget }) {
  const last = days.length - 1, span = Math.max(1, length - 1), top = Math.max(1, days[last].total, budget) * 1.08;
  const X = (i) => i / span * 100, Y = (v) => 100 - v / top * 100;
  const line = days.map((d, i) => `${X(i).toFixed(3)},${Y(d.total).toFixed(3)}`).join(' ');
  const drawing = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    ...ticks(top).map((v) => svg('line', { class: 'grid', x1: 0, x2: 100, y1: Y(v), y2: Y(v) })),
    ...(budget ? [svg('line', { class: 'limit', x1: 0, x2: 100, y1: Y(budget), y2: Y(budget) })] : []),
    svg('polygon', { class: 'area', points: `0,100 ${line} ${X(last)},100` }), svg('polyline', { class: 'line', points: line }));

  const read = h('p', { class: 'small dim read' }), dot = h('i', { class: 'dot' }), rule = h('i', { class: 'rule' });
  // Un cursore invisibile sopra il grafico: dito, mouse e frecce della tastiera scelgono il giorno.
  const pick = h('input', { type: 'range', min: '0', max: String(last), step: '1', value: String(last), 'aria-label': 'Giorno', style: { width: `${Math.max(X(last), 0.5)}%` }, oninput: () => show(Number(pick.value)) });
  const plot = h('div', { class: 'plot', onpointermove: (e) => { if (e.pointerType === 'mouse') at(e); }, onpointerleave: (e) => { if (e.pointerType === 'mouse') show(last); } }, drawing,
    ticks(top).filter((v) => !budget || Math.abs(Y(v) - Y(budget)) > 9).map((v) => h('span', { class: 'tick', style: { top: `${Y(v)}%` } }, money(v))),
    budget ? h('span', { class: 'tick limit', style: { top: `${Y(budget)}%` } }, `Budget ${money(budget)}`) : null, rule, dot, pick);
  function at(e) { const r = plot.getBoundingClientRect(); show(Math.max(0, Math.min(last, Math.round((e.clientX - r.left) / r.width * span)))); }
  function show(i) {
    const d = days[i], x = `${X(i)}%`;
    pick.value = String(i);
    dot.style.left = rule.style.left = x; dot.style.top = `${Y(d.total)}%`;
    rule.hidden = i === last;
    pick.setAttribute('aria-valuetext', `${longDate(d.date)}: ${money(d.total)} franchi in tutto, ${money(d.spent)} quel giorno`);
    read.replaceChildren(h('b', {}, `${money(d.total)} CHF`), ` al ${longDate(d.date)}`, h('span', {}, d.spent ? `+${money(d.spent)} quel giorno` : 'niente quel giorno'));
  }
  show(last);
  return h('div', { class: 'chart' }, read, plot, h('div', { class: 'row small dim' }, h('span', {}, shortDate(days[0].date)), h('span', {}, shortDate(end))));
}
