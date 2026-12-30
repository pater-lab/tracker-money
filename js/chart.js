// Quanto hai speso, giorno per giorno: la linea sale quando spendi e resta piatta quando non spendi.
import { h, svg } from './dom.js';
import { MONTHS, money, shortDate, longDate, periodName } from './calc.js';

// Tacche tonde: 1, 2 o 5 seguito da zeri, al massimo quattro.
function ticks(top) {
  const raw = top / 4, unit = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((n) => n * unit).find((s) => s >= raw);
  return [1, 2, 3, 4].map((n) => n * step).filter((v) => v <= top);
}

// Sopra ogni grafico, due importi con sotto la loro spiegazione: due righe fisse, che non si spostano con cifre più lunghe.
export const reading = (...pairs) => pairs.map(([value, text]) => h('span', {}, h('b', {}, value), text));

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
    dot.style.left = rule.style.left = x; dot.style.top = rule.style.top = `${Y(d.total)}%`; // la linea scende dal punto, senza coprire le etichette
    rule.hidden = i === last;
    pick.setAttribute('aria-valuetext', `${longDate(d.date)}: ${money(d.total)} franchi in tutto, ${money(d.spent)} quel giorno`);
    read.replaceChildren(...reading([`${money(d.total)} CHF`, `al ${longDate(d.date)}`], [d.spent ? `+${money(d.spent)} CHF` : 'niente', 'quel giorno']));
  }
  show(last);
  return h('div', { class: 'chart' }, read, plot, h('div', { class: 'row small dim' }, h('span', {}, shortDate(days[0].date)), h('span', {}, shortDate(end))));
}

// Il totale dell'anno mese per mese: in ogni colonna, sotto quello che c'era già e sopra quello che il mese ha aggiunto (o tolto).
export function yearChart(months, chosen, onpick) {
  const totals = months.map((m) => m.total), hi = Math.max(0, ...totals), lo = Math.min(0, ...totals), span = hi - lo || 1;
  const block = (a, b, kind) => (a === b ? null : h('i', { class: kind, style: { bottom: `${(Math.min(a, b) - lo) / span * 100}%`, height: `${Math.abs(a - b) / span * 100}%` } }));
  return h('div', { class: 'year' }, MONTHS.map((name, i) => {
    const m = months.find((x) => x.key % 12 === i), text = name.slice(0, 3).toLowerCase();
    if (!m) return h('div', { class: 'col' }, h('span', { class: 'stack' }), text);
    const from = m.total - m.saved, same = from * m.total <= 0 ? 0 : Math.abs(from) < Math.abs(m.total) ? from : m.total;
    return h('button', { type: 'button', class: 'col', 'data-key': `mese-${m.key}`, 'aria-pressed': String(m === chosen), onclick: () => onpick(m.key),
      'aria-label': `${periodName(m.key)}${m.now ? ', in corso' : ''}: ${money(m.saved)} franchi, totale ${money(m.total)}` },
    h('span', { class: 'stack' }, lo < 0 ? h('i', { class: 'zero', style: { bottom: `${-lo / span * 100}%` } }) : null, block(0, same, 'base'), block(from, m.total, m.saved < 0 ? 'less' : m.now ? 'now' : 'more')), text);
  }));
}
