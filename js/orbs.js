// Le sfere delle categorie: più grande = più speso. Stanno ferme: si muovono solo se le trascini con il dito,
// spingono le vicine e restano dove le lasci. Quella bianca al centro (main) è il riassunto del mese.
import { h, button, wide } from './dom.js';
import { icon, look } from './icons.js';

const GAP = 13, STEP = 1 / 60;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Raggi: l'area segue la spesa e tutte insieme occupano circa metà dello spazio.
export function radii(values, w, h, main = false) {
  const min = clamp(Math.min(w, h) * 0.085, 26, 30), max = Math.min(w * 0.3, h * 0.36), room = w * h * (w > h * 2 ? 0.3 : 0.47);
  if (!values.some((v) => v > 0)) return values.map(() => min * 1.2);
  // Con main la prima sfera tiene il riassunto: mai più piccola del suo testo.
  const size = (k) => values.map((v, i) => (main && !i ? clamp(Math.sqrt(v) * k, 84, Math.max(84, Math.min(w * 0.32, h * 0.34))) : clamp(Math.sqrt(Math.max(0, v)) * k, min, max)));
  let lo = 0, hi = 100;
  for (let i = 0; i < 30; i++) { const k = (lo + hi) / 2; if (size(k).reduce((t, r) => t + Math.PI * (r + GAP / 2) ** 2, 0) > room) hi = k; else lo = k; }
  return size(lo);
}
// Carattere dell'importo: il più grande che sta nella sfera insieme a "CHF".
export const fontFor = (text, r) => clamp(Math.min(1.36 * r / (text.length * 0.56 + 1.4), r * 0.48), 10, 26);

export function createOrbs({ onTap = () => {} } = {}) {
  const el = h('div', { class: 'orbs' }), orbs = new Map();
  const tail = [0, 1].map((i) => ({ el: h('i', { class: `ghost g${i}` }), x: 0, y: 0 })), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let lead = null; // la sfera che lascia la scia
  let W = 0, H = 0, raf = 0, quiet = 0, last = 0, spare = 0, drag = null, played = false;

  function make(name, i) {
    const b = button('', () => { if (o.moved) { o.moved = false; return; } navigator.vibrate?.(8); onTap(name); }, { class: 'orb', 'data-key': `sfera-${name}` });
    const o = { name, b, i, x: 0, y: 0, px: 0, py: 0, r: 0, placed: false, moved: false };
    b.style.setProperty('--c', look(name).color);
    b.addEventListener('pointerdown', (e) => {
      if (drag) return; // un dito alla volta
      // La sfera resta sotto il dito nel punto in cui l'hai presa.
      o.moved = false; drag = { o, id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - o.x, dy: e.clientY - o.y }; b.setPointerCapture(e.pointerId);
    });
    b.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      if (!o.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { o.moved = played = true; follow(o); }
      if (o.moved) { drag.tx = e.clientX - drag.dx; drag.ty = e.clientY - drag.dy; wake(); }
    });
    const drop = (e) => { if (drag?.id === e.pointerId) drag = null; };
    b.addEventListener('pointerup', drop); b.addEventListener('pointercancel', (e) => { drop(e); o.moved = false; });
    return o;
  }

  const held = (o) => drag?.o === o && o.moved; // quella sotto il dito: nessuna la sposta
  // Un passo di 1/60 di secondo. pull: quanto le sfere tendono al centro (solo mentre si dispongono, mai mentre giochi).
  function step(pull) {
    const list = [...orbs.values()], tall = list.some((o) => o.main) && H > W * 0.9, flat = clamp(H / W, 0.25, 1), keep = Math.exp(-(pull ? 5 : 9) * STEP);
    for (const o of list) {
      const vx = (o.x - o.px) * keep, vy = (o.y - o.py) * keep;
      o.px = o.x; o.py = o.y;
      if (held(o)) { o.x = drag.tx; o.y = drag.ty; }
      else { o.x += vx + (W / 2 - o.x) * (tall ? 40 : 32 * flat) * pull * STEP * STEP; o.y += vy + (H / 2 - o.y) * (tall ? 9 : 36) * pull * STEP * STEP; }
    }
    for (let n = 0; n < 5; n++) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], dx = b.x - a.x || 0.01, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, over = a.r + b.r + GAP - d;
        if (over <= 0) continue;
        const ma = held(a) ? 1e9 : a.r * a.r, mb = held(b) ? 1e9 : b.r * b.r, k = over * 0.6 / d / (ma + mb);
        a.x -= dx * k * mb; a.y -= dy * k * mb; b.x += dx * k * ma; b.y += dy * k * ma;
      }
      for (const o of list) { o.x = clamp(o.x, o.r + 7, W - o.r - 7); o.y = clamp(o.y, o.r + 7, H - o.r - 7); }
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

  // Trova il posto a tutte prima di mostrarle: sullo schermo non si vede nessun movimento.
  function arrange(again) {
    const list = [...orbs.values()].sort((a, b) => Boolean(b.main) - Boolean(a.main)), sizes = radii(list.map((o) => o.value), W, H, list[0]?.main);
    list.forEach((o, i) => {
      o.r = sizes[i];
      if (again || !o.placed) { o.placed = true; const a = o.i * 2.4; o.x = W / 2 + (o.main ? 0 : Math.cos(a) * W * 0.3); o.y = H / 2 + (o.main ? 0 : Math.sin(a) * H * 0.35); }
      o.px = o.x; o.py = o.y;
      o.b.style.width = o.b.style.height = `${o.r * 2}px`;
      if (o.main) o.b.style.setProperty('--d', `${o.r * 2}px`);
      o.b.style.setProperty('--fs', `${fontFor(o.text, o.r).toFixed(1)}px`);
      o.b.className = `orb${o.main ? ' rest' : ''}${o.r >= 50 ? ' large' : o.r < 34 ? ' small' : ''}${o.value ? '' : ' empty'}${o === lead ? ' lead' : ''}`;
    });
    // I colori dell'icona seguono la classifica: bianca chi pesa di più, poi celeste, poi azzurra; le altre blu.
    list.filter((o) => o.value > 0 && !o.main).sort((a, b) => b.value - a.value).slice(0, 3).forEach((o, i) => o.b.classList.add(`top${i + 1}`));
    for (let i = 0; i < 400; i++) step(played ? 0 : 1);
    for (const o of list) { o.px = o.x; o.py = o.y; }
    paint();
  }

  // Passi sempre uguali: stessa velocità anche sugli schermi a 90 o 120 Hz. Gira solo mentre trascini e poco dopo.
  function tick(now) {
    raf = 0;
    if (!el.isConnected || document.hidden) return;
    spare = Math.min(spare + (last ? (now - last) / 1000 : STEP), 0.06); last = now;
    for (; spare >= STEP - 1e-4; spare -= STEP) { const still = step(0) < 0.06, far = trail(); quiet = still && far < 0.3 && !drag ? quiet + 1 : 0; }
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
      W = w; H = t; if (resized) played = false;
      arrange(resized);
    },
    // Un lampo di luce, senza spostamenti: quando salvi una spesa.
    flash(name) { orbs.get(name)?.b.animate([{ outline: '0px solid rgba(255,255,255,.9)' }, { outline: '22px solid rgba(255,255,255,0)' }], { duration: 700, easing: 'ease-out' }); },
  };
}
