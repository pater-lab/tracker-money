// Le sfere delle categorie: più grande = più speso. Stanno ferme: si muovono solo se le trascini con il dito,
// spingono le vicine e restano dove le lasci. Quella bianca al centro (main) è il riassunto del mese.
import { h, button, wide } from './dom.js';
import { icon, look } from './icons.js';

const GAP = 13, EDGE = 7, STEP = 1 / 60;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Raggi: l'area segue la spesa e tutte insieme occupano circa metà dello spazio.
export function radii(values, w, h, main = false, fill = 1) {
  const min = clamp(Math.min(w, h) * 0.085, 26, 30), max = Math.min(w * 0.3, h * 0.36), room = w * h * (w > h * 2 ? 0.3 : 0.47) * fill;
  if (!values.some((v) => v > 0)) return values.map(() => min * 1.2);
  // Con main la prima sfera tiene il riassunto: mai più piccola del suo testo.
  const size = (k) => values.map((v, i) => (main && !i ? clamp(Math.sqrt(v) * k, 84, Math.max(84, Math.min(w * 0.32, h * 0.34))) : clamp(Math.sqrt(Math.max(0, v)) * k, min, max)));
  let lo = 0, hi = 100;
  for (let i = 0; i < 30; i++) { const k = (lo + hi) / 2; if (size(k).reduce((t, r) => t + Math.PI * (r + GAP / 2) ** 2, 0) > room) hi = k; else lo = k; }
  return size(lo);
}
// A spirale: la prima al centro, poi in senso orario ognuna tocca la precedente e gira intorno, dalla più grande alla più piccola.
// Prova diversi punti di partenza e tiene quello che sta meglio nello spazio; over: di quanto esce, 0 se ci sta tutta.
export function spiral(radii, w, h) {
  let best = null;
  for (let turn = 0; turn < 72; turn++) {
    const start = turn * Math.PI / 36, put = [{ x: 0, y: 0, r: radii[0] }];
    for (const r of radii.slice(1)) {
      const prev = put.at(-1), spots = [];
      if (put.length === 1) spots.push({ x: Math.cos(start) * (prev.r + r + GAP), y: Math.sin(start) * (prev.r + r + GAP) });
      // I posti che toccano la precedente e un'altra: due per coppia, si prende quello libero più vicino al centro.
      else for (const o of put.slice(0, -1)) {
        const a = prev.r + r + GAP, b = o.r + r + GAP, dx = o.x - prev.x, dy = o.y - prev.y, d = Math.hypot(dx, dy);
        if (d > a + b || d < Math.abs(a - b)) continue;
        const m = (a * a - b * b + d * d) / (2 * d), k = Math.sqrt(Math.max(0, a * a - m * m)), x = prev.x + m * dx / d, y = prev.y + m * dy / d;
        spots.push({ x: x - k * dy / d, y: y + k * dx / d }, { x: x + k * dy / d, y: y - k * dx / d });
      }
      const free = spots.filter((s) => put.every((o) => Math.hypot(s.x - o.x, s.y - o.y) > o.r + r + GAP - 0.01) && (put.length === 1 || prev.x * s.y - prev.y * s.x > 0)); // solo avanti, in senso orario
      const next = free.sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y))[0];
      if (!next) break;
      put.push({ ...next, r });
    }
    if (put.length < radii.length) continue;
    const side = (k, s) => (s < 0 ? Math.min : Math.max)(...put.map((o) => o[k] + s * o.r)), left = side('x', -1), right = side('x', 1), top = side('y', -1), bottom = side('y', 1);
    const over = Math.max(0, right - left + 2 * EDGE - w, bottom - top + 2 * EDGE - h);
    // A parità di spazio, meglio quando la sfera grande resta vicina al centro.
    const score = over * 1000 + Math.hypot((left + right) / 2, (top + bottom) / 2);
    if (!best || score < best.score) best = { score, over, spots: put.map((o) => ({ x: o.x + (w - left - right) / 2, y: o.y + (h - top - bottom) / 2 })) };
  }
  return best;
}
// Carattere dell'importo: il più grande che sta nella sfera insieme a "CHF".
export const fontFor = (text, r) => clamp(Math.min(1.36 * r / (text.length * 0.56 + 1.4), r * 0.48), 10, 26);

export function createOrbs({ onTap = () => {} } = {}) {
  const el = h('div', { class: 'orbs' }), orbs = new Map();
  const tail = [0, 1].map((i) => ({ el: h('i', { class: `ghost g${i}` }), x: 0, y: 0 })), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let lead = null; // la sfera che lascia la scia
  let W = 0, H = 0, raf = 0, quiet = 0, last = 0, spare = 0, drag = null;

  function make(name, i) {
    const b = button('', () => { if (o.moved) { o.moved = false; return; } navigator.vibrate?.(8); onTap(name); }, { class: 'orb', 'data-key': `sfera-${name}` });
    const o = { name, b, i, x: 0, y: 0, px: 0, py: 0, r: 0, moved: false };
    b.style.setProperty('--c', look(name).color);
    b.addEventListener('pointerdown', (e) => {
      if (drag) return; // un dito alla volta
      // La sfera resta sotto il dito nel punto in cui l'hai presa.
      o.moved = false; drag = { o, id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - o.x, dy: e.clientY - o.y }; b.setPointerCapture(e.pointerId);
    });
    b.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      if (!o.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { o.moved = true; follow(o); }
      if (o.moved) { drag.tx = e.clientX - drag.dx; drag.ty = e.clientY - drag.dy; wake(); }
    });
    const drop = (e) => { if (drag?.id === e.pointerId) drag = null; };
    b.addEventListener('pointerup', drop); b.addEventListener('pointercancel', (e) => { drop(e); o.moved = false; });
    return o;
  }

  const held = (o) => drag?.o === o && o.moved; // quella sotto il dito: nessuna la sposta
  // Un passo di 1/60 di secondo, mentre trascini e poco dopo.
  function step() {
    const list = [...orbs.values()], keep = Math.exp(-9 * STEP);
    for (const o of list) {
      const vx = (o.x - o.px) * keep, vy = (o.y - o.py) * keep;
      o.px = o.x; o.py = o.y;
      if (held(o)) { o.x = drag.tx; o.y = drag.ty; } else { o.x += vx; o.y += vy; }
    }
    for (let n = 0; n < 5; n++) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], dx = b.x - a.x || 0.01, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, over = a.r + b.r + GAP - d;
        if (over <= 0) continue;
        const ma = held(a) ? 1e9 : a.r * a.r, mb = held(b) ? 1e9 : b.r * b.r, k = over * 0.6 / d / (ma + mb);
        a.x -= dx * k * mb; a.y -= dy * k * mb; b.x += dx * k * ma; b.y += dy * k * ma;
      }
      for (const o of list) { o.x = clamp(o.x, o.r + EDGE, W - o.r - EDGE); o.y = clamp(o.y, o.r + EDGE, H - o.r - EDGE); }
    }
    return Math.max(0, ...list.map((o) => Math.hypot(o.x - o.px, o.y - o.py)));
  }
  // La scia dell'icona: due monete seguono quella che trascini e la raggiungono quando ti fermi.
  function follow(o) {
    if (calm.matches) return;
    lead?.b.classList.remove('lead'); lead = o; o.b.classList.add('lead');
    for (const t of tail) { t.x = o.x; t.y = o.y; t.el.style.width = t.el.style.height = `${o.r * 2}px`; el.prepend(t.el); }
  }
  function trail() {
    if (!lead) return 0;
    let to = lead, far = 0;
    for (const t of tail) { t.x += (to.x - t.x) * 0.2; t.y += (to.y - t.y) * 0.2; far = Math.max(far, Math.hypot(to.x - t.x, to.y - t.y)); to = t; t.el.style.transform = `translate(${(t.x - lead.r).toFixed(2)}px,${(t.y - lead.r).toFixed(2)}px)`; }
    if (far < 0.3 && !drag) { for (const t of tail) t.el.remove(); lead.b.classList.remove('lead'); lead = null; }
    return far;
  }
  function paint() { for (const o of orbs.values()) o.b.style.transform = `translate(${(o.x - o.r).toFixed(2)}px,${(o.y - o.r).toFixed(2)}px)`; }

  // In ordine di spesa, a spirale: le misure scendono finché ci stanno tutte. Trova i posti prima di mostrarle: niente si muove da solo.
  function arrange() {
    const list = [...orbs.values()].sort((a, b) => Boolean(b.main) - Boolean(a.main) || b.value - a.value || a.i - b.i), values = list.map((o) => o.value);
    let sizes, place;
    for (let fill = 1.3; fill > 0.2 && !(place?.over === 0); fill -= 0.05) { sizes = radii(values, W, H, list[0]?.main, fill); place = spiral(sizes, W, H); }
    list.forEach((o, i) => {
      o.r = sizes[i];
      o.px = o.x = place.spots[i].x; o.py = o.y = place.spots[i].y;
      o.b.style.width = o.b.style.height = `${o.r * 2}px`;
      if (o.main) o.b.style.setProperty('--d', `${o.r * 2}px`);
      o.b.style.setProperty('--fs', `${fontFor(o.text, o.r).toFixed(1)}px`);
      o.b.className = `orb${o.main ? ' rest' : ''}${o.r >= 50 ? ' large' : o.r < 34 ? ' small' : ''}${o.value ? '' : ' empty'}${o === lead ? ' lead' : ''}`;
    });
    // I colori dell'icona seguono la classifica: bianca chi pesa di più, poi celeste, poi azzurra; le altre blu.
    list.filter((o) => o.value > 0 && !o.main).sort((a, b) => b.value - a.value).slice(0, 3).forEach((o, i) => o.b.classList.add(`top${i + 1}`));
    paint();
  }

  // Passi sempre uguali: stessa velocità anche sugli schermi a 90 o 120 Hz. Gira solo mentre trascini e poco dopo.
  function tick(now) {
    raf = 0;
    if (!el.isConnected || document.hidden) return;
    spare = Math.min(spare + (last ? (now - last) / 1000 : STEP), 0.06); last = now;
    for (; spare >= STEP - 1e-4; spare -= STEP) { const still = step() < 0.06, far = trail(); quiet = still && far < 0.3 && !drag ? quiet + 1 : 0; }
    paint();
    if (quiet < 6) raf = requestAnimationFrame(tick);
  }
  function wake() { quiet = 0; if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }

  return {
    el,
    // items: [{ name, value, text, ratio }]; ratio: parte del budget usata, o null.
    update(items, selected = null) {
      const names = new Set(items.map((i) => i.name));
      let changed = false;
      for (const [name, o] of orbs) if (!names.has(name)) { o.b.remove(); orbs.delete(name); changed = true; }
      items.forEach((item, i) => {
        const o = orbs.get(item.name) ?? make(item.name, i), key = JSON.stringify(item);
        orbs.set(item.name, o);
        if (o.key !== key) {
          changed ||= o.value !== item.value || !item.main; o.main = item.main;
          o.key = key; o.value = item.value; o.text = item.text;
          if (item.main) o.b.replaceChildren(h('span', {}, item.top), h('b', { style: { '--w': wide(item.text) } }, h('span', { 'data-value': String(item.amount) }, item.text), h('i', { class: 'cur' }, 'CHF')), h('small', {}, item.under));
          else o.b.replaceChildren(h('i', { class: 'badge', style: { '--c': look(item.name).color } }, icon(item.name)), ...(item.text ? [h('span', { class: 'name' }, item.name), item.value ? h('b', {}, item.text, h('i', { class: 'cur' }, 'CHF')) : ''] : []));
          o.b.setAttribute('aria-label', item.main ? `${item.top}, ${item.text} franchi` : item.text ? `${item.name}, ${item.text} franchi` : item.name);
          o.b.toggleAttribute('data-ring', item.ratio !== null && item.ratio !== undefined);
          o.b.style.setProperty('--p', `${clamp(item.ratio ?? 0, 0, 1) * 100}%`);
          o.b.toggleAttribute('data-over', (item.ratio ?? 0) > 1);
        }
        o.b.setAttribute('aria-pressed', String(selected === item.name));
        if (o.b.parentNode !== el) el.append(o.b);
      });
      el.classList.toggle('picking', selected !== null);
      const w = el.clientWidth, t = el.clientHeight, resized = w !== W || t !== H;
      if (!w || !t || !(changed || resized)) return;
      W = w; H = t;
      arrange();
    },
    // Un lampo di luce, senza spostamenti: quando salvi una spesa.
    flash(name) { orbs.get(name)?.b.animate([{ outline: '0px solid rgba(255,255,255,.9)' }, { outline: '22px solid rgba(255,255,255,0)' }], { duration: 700, easing: 'ease-out' }); },
  };
}
