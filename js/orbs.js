// Le sfere delle categorie: più grande = più speso. Si toccano, si trascinano, seguono l'inclinazione del telefono.
// Il movimento si ferma da solo quando tutto è a posto, così non consuma batteria.
import { h, button } from './dom.js';
import { icon, look } from './icons.js';

const GAP = 7, calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Raggi: l'area segue la spesa e tutte insieme occupano circa metà dello spazio.
export function radii(values, w, h) {
  const min = clamp(Math.min(w, h) * 0.075, 21, 27), max = Math.min(w * 0.3, h * 0.36), room = w * h * (w > h * 2 ? 0.3 : 0.47);
  if (!values.some((v) => v > 0)) return values.map(() => min * 1.35);
  const size = (k) => values.map((v) => clamp(Math.sqrt(Math.max(0, v)) * k, min, max));
  let lo = 0, hi = 100;
  for (let i = 0; i < 30; i++) { const k = (lo + hi) / 2; if (size(k).reduce((t, r) => t + Math.PI * (r + GAP / 2) ** 2, 0) > room) hi = k; else lo = k; }
  return size(lo);
}

export function createOrbs({ onTap = () => {} } = {}) {
  const el = h('div', { class: 'orbs' }), orbs = new Map();
  let W = 0, H = 0, raf = 0, quiet = 0, age = 0, last = 0, spare = 0, drag = null, lean = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };

  function make(name, i) {
    const b = button('', () => { if (o.moved) { o.moved = false; return; } navigator.vibrate?.(8); onTap(name); }, { class: 'orb', 'data-key': `sfera-${name}` });
    const o = { name, b, x: 0, y: 0, px: 0, py: 0, r: 0, v: 0, to: 0, i, born: false, moved: false };
    b.style.setProperty('--c', look(name).color);
    b.addEventListener('pointerdown', (e) => { o.moved = false; drag = { o, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y;
      if (!o.moved && Math.hypot(drag.dx, drag.dy) > 8) { o.moved = true; const box = el.getBoundingClientRect(); drag.left = box.left; drag.top = box.top; }
      if (o.moved) { drag.tx = e.clientX - drag.left; drag.ty = e.clientY - drag.top; wake(); }
    });
    const drop = (e) => { if (drag?.id === e.pointerId) { drag = null; wake(); } };
    b.addEventListener('pointerup', drop); b.addEventListener('pointercancel', (e) => { drop(e); o.moved = false; });
    return o;
  }

  function measure() {
    W = el.clientWidth; H = el.clientHeight;
    if (!W || !H) return false;
    const list = [...orbs.values()], sizes = radii(list.map((o) => o.value), W, H);
    list.forEach((o, i) => {
      o.to = sizes[i];
      o.b.style.width = o.b.style.height = `${o.to * 2}px`;
      o.b.className = `orb ${o.to >= 50 ? 'large' : o.to >= 34 ? 'medium' : 'small'}${o.value ? '' : ' empty'}`;
      if (!o.born) { o.born = true; const a = i * 2.4; o.x = o.px = W / 2 + Math.cos(a) * W * 0.3; o.y = o.py = H / 2 + Math.sin(a) * H * 0.35; }
    });
    return true;
  }

  function step(dt) {
    const list = [...orbs.values()], cx = W / 2 + lean.x * W * 0.32, cy = H / 2 + lean.y * H * 0.26, flat = clamp(H / W, 0.25, 1), keep = Math.exp(-(3.4 + age / 40) * dt); // più passa il tempo, più frena
    let speed = 0;
    for (const o of list) {
      o.v += ((o.to - o.r) * 170 - o.v * 15) * dt; o.r = Math.max(0, o.r + o.v * dt);
      const vx = (o.x - o.px) * keep, vy = (o.y - o.py) * keep;
      o.px = o.x; o.py = o.y;
      if (drag?.o === o && o.moved) { o.x += (drag.tx - o.x) * 0.35; o.y += (drag.ty - o.y) * 0.35; } else { o.x += vx + (cx - o.x) * 16 * flat * dt * dt * 2; o.y += vy + (cy - o.y) * 18 * dt * dt * 2; }
    }
    for (let n = 0; n < 5; n++) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], dx = b.x - a.x || 0.01, dy = b.y - a.y, d = Math.hypot(dx, dy), over = a.r + b.r + GAP - d;
        if (over <= 0) continue;
        const ma = a.r * a.r + 1, mb = b.r * b.r + 1, k = over * 0.6 / d / (ma + mb);
        a.x -= dx * k * mb; a.y -= dy * k * mb; b.x += dx * k * ma; b.y += dy * k * ma;
      }
      for (const o of list) { o.x = clamp(o.x, o.r + 4, W - o.r - 4); o.y = clamp(o.y, o.r + 4, H - o.r - 4); }
    }
    for (const o of list) speed = Math.max(speed, Math.hypot(o.x - o.px, o.y - o.py), Math.abs(o.v) * dt);
    return speed;
  }
  function paint() { for (const o of orbs.values()) o.b.style.transform = `translate(${(o.x - o.to).toFixed(2)}px,${(o.y - o.to).toFixed(2)}px) scale(${o.to ? (o.r / o.to).toFixed(4) : 0})`; }

  // Passi sempre di 1/60 di secondo: stessa velocità anche sugli schermi a 90 o 120 Hz.
  function tick(now) {
    raf = 0;
    if (!el.isConnected || document.hidden) return;
    spare = Math.min(spare + (last ? (now - last) / 1000 : 1 / 60), 0.06); last = now;
    for (; spare >= 1 / 60 - 1e-4; spare -= 1 / 60) {
      const speed = step(1 / 60);
      quiet = speed < 0.06 && !drag ? quiet + 1 : 0; age = drag ? 0 : age + 1;
    }
    paint();
    if (quiet < 12 && age < 240) raf = requestAnimationFrame(tick); // al massimo quattro secondi
  }
  function wake() {
    quiet = 0; age = 0;
    if (calm.matches) { for (let i = 0; i < 400; i++) step(1 / 60); paint(); return; }
    if (!raf && el.isConnected) { last = 0; raf = requestAnimationFrame(tick); }
  }

  // Un tocco nel vuoto allontana le sfere.
  el.addEventListener('pointerdown', (e) => {
    if (e.target !== el) return;
    const box = el.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    for (const o of orbs.values()) { const d = Math.hypot(o.x - x, o.y - y) || 1, push = clamp(9 - d / 26, 0, 9); o.px -= (o.x - x) / d * push; o.py -= (o.y - y) / d * push; }
    wake();
  });
  addEventListener('deviceorientation', (e) => {
    if (calm.matches || e.gamma === null || !el.isConnected) return;
    const x = clamp(e.gamma / 35, -1, 1), y = clamp((e.beta - 45) / 40, -1, 1);
    if (Math.hypot(x - tilt.x, y - tilt.y) < 0.12) return; // la mano non è mai ferma del tutto
    tilt = { x, y }; lean = tilt; wake();
  });

  return {
    el,
    // items: [{ name, value, text, ratio }]; ratio: parte del budget usata, o null.
    update(items, selected = null) {
      const names = new Set(items.map((i) => i.name));
      for (const [name, o] of orbs) if (!names.has(name)) { o.b.remove(); orbs.delete(name); }
      items.forEach((item, i) => {
        const o = orbs.get(item.name) ?? make(item.name, i);
        orbs.set(item.name, o); o.value = item.value;
        const key = JSON.stringify(item);
        if (o.key !== key) {
          o.key = key;
          o.b.replaceChildren(icon(item.name), ...(item.text ? [h('span', { class: 'name' }, item.name), h('b', {}, item.text)] : []));
          o.b.setAttribute('aria-label', item.text ? `${item.name}, ${item.text} franchi` : item.name);
          o.b.toggleAttribute('data-ring', item.ratio !== null && item.ratio !== undefined);
          o.b.style.setProperty('--p', `${clamp(item.ratio ?? 0, 0, 1) * 100}%`);
          o.b.toggleAttribute('data-over', (item.ratio ?? 0) > 1);
        }
        o.b.setAttribute('aria-pressed', String(selected === item.name));
        if (o.b.parentNode !== el) el.append(o.b);
      });
      el.classList.toggle('picking', selected !== null);
      if (measure()) wake();
    },
    // Un piccolo salto: quando salvi una spesa.
    bump(name) { const o = orbs.get(name); if (o && !calm.matches) { o.v += 260; wake(); } },
    refresh() { if (el.isConnected && (el.clientWidth !== W || el.clientHeight !== H) && measure()) wake(); },
    wake,
    get moving() { return raf !== 0; },
  };
}
