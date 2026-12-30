// La forma "Fibre": decorativa. Si muove per pochi secondi, poi resta ferma e non consuma nulla.
const SECONDS = 2.6;
const COOL = [124, 138, 255], ICE = [150, 196, 255], HOT = [255, 128, 82], GREY = [150, 160, 205], WHITE = [255, 255, 255];
const clamp = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c, a) => `rgba(${c.map(Math.round).join(',')},${a})`;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Sempre lo stesso fascio, generato da un numero fisso.
const THREADS = (() => {
  let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 190 }, (_, i) => ({ g: (Math.floor(i / 190 * 8) + 0.5) / 8 - 0.5, u: r() - 0.5, a: r(), b: r(), c: r(), lit: r() < 0.66 }));
})();
const tint = (f) => mix(COOL, ICE, clamp(f.g + 0.5 + (f.b - 0.5) * 0.5));

function prepare(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, q = Math.min(2, devicePixelRatio || 1);
  if (!w || !h) return null;
  if (canvas.width !== Math.round(w * q) || canvas.height !== Math.round(h * q)) { canvas.width = Math.round(w * q); canvas.height = Math.round(h * q); }
  const g = canvas.getContext('2d');
  g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, w, h);
  g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
  return { g, w, h, q };
}

function threadLines(w, h) {
  const cy = h * 0.52, z = Math.min(1, h / 290), X0 = -20, X1 = w * 0.4, X2 = w + 20, b = w * 0.23, half = 32;
  return THREADS.map((f) => {
    const y0 = cy + (34 + (f.a - 0.5) * 112) * z, y1 = cy + (8 + (f.b - 0.5) * 26 + f.g * 16) * z, y2 = cy + (-6 + f.g * 220 + f.u * 24 + (f.c - 0.5) * 4) * z;
    const x1 = X1 + (f.a - 0.5) * 26, points = [];
    const curve = (...p) => { for (let i = 0; i <= half; i++) { const u = i / half, v = 1 - u; points.push([0, 1].map((j) => v * v * v * p[0][j] + 3 * v * v * u * p[1][j] + 3 * v * u * u * p[2][j] + u * u * u * p[3][j])); } };
    curve([X0, y0], [X0 + b, y0], [x1 - b * 0.8, y1], [x1, y1]); points.pop();
    curve([x1, y1], [x1 + b, y1], [X2 - w * 0.38, y2], [X2, y2]);
    return points;
  });
}
const trace = (g, points) => { g.beginPath(); points.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };

// Il fascio si disegna una volta sola su due immagini (fredda e calda): poi si muovono solo i riflessi.
let base = {};
function baseImages(w, h, q) {
  const key = `${w}x${h}x${q}`;
  if (base.key === key) return base;
  const lines = threadLines(w, h);
  const paint = (hot) => {
    const o = document.createElement('canvas'); o.width = w * q; o.height = h * q;
    const g = o.getContext('2d'); g.scale(q, q); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    THREADS.forEach((f, i) => {
      if (hot && (!f.lit || f.b < 0.35)) return;
      g.strokeStyle = hot ? rgb(HOT, 0.5) : f.lit ? rgb(tint(f), 0.26) : rgb(GREY, 0.12);
      g.lineWidth = f.lit ? 0.9 : 0.7; trace(g, lines[i]);
    });
    return o;
  };
  return (base = { key, lines, cold: paint(false), hot: paint(true) });
}

export function drawBeam(canvas, time, light, flash) {
  const c = prepare(canvas); if (!c) return;
  const { g, w, h, q } = c, { lines, cold, hot } = baseImages(w, h, q);
  g.globalAlpha = light; g.drawImage(cold, 0, 0, w, h);
  if (flash > 0.01) { g.globalAlpha = light * flash; g.drawImage(hot, 0, 0, w, h); }
  g.globalAlpha = 1;
  THREADS.forEach((f, i) => {
    if (!f.lit) return;
    const p = lines[i], n = p.length, heat = flash * (f.b > 0.35 ? 1 : 0.3), from = ((f.c + time * (0.17 + f.a * 0.15)) % 1) * n, to = Math.min(from + 6, n - 1);
    const at = (x) => { const j = Math.max(0, Math.min(n - 2, Math.floor(x))), u = clamp(x - j); return [p[j][0] + (p[j + 1][0] - p[j][0]) * u, p[j][1] + (p[j + 1][1] - p[j][1]) * u]; };
    g.strokeStyle = rgb(mix(mix(tint(f), HOT, heat), WHITE, 0.55), 0.85 * light); g.lineWidth = 1.2 + heat * 0.6;
    trace(g, [at(from), ...p.slice(Math.floor(from) + 1, Math.ceil(to)), at(to)]);
  });
}

export function createBeam(canvas) {
  let raf = 0, time = 0, lit = 0, moving = false;
  const play = ({ flash = false } = {}) => {
    cancelAnimationFrame(raf);
    const t0 = performance.now(), from = time;
    moving = true;
    if (calm.matches) { lit = 1; moving = false; drawBeam(canvas, time, 1, 0); return; }
    const tick = (now) => {
      const p = clamp((now - t0) / 1000 / SECONDS);
      time = from + 2.4 * (1 - (1 - p) ** 3); lit = Math.max(lit, clamp(0.15 + p * 2.4));
      drawBeam(canvas, time, lit, flash ? Math.sin(Math.PI * Math.min(1, p * 1.25)) : 0);
      moving = p < 1 && !document.hidden;
      if (moving) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  const refresh = () => { if (!moving) drawBeam(canvas, time, lit || 1, 0); }; // dopo un cambio di misura o di posto
  return { play, refresh };
}

// Le entrate che si dividono in fisse, spese e resto. Immagine ferma.
export function drawFlow(canvas, parts) {
  const c = prepare(canvas); if (!c) return;
  const { g, w, h } = c, total = parts.reduce((a, b) => a + b, 0) || 1, ends = [36, 108, 180], colors = [GREY, HOT, ICE];
  let drawn = 0;
  parts.forEach((part, i) => {
    const k = part > 0 ? Math.max(2, Math.round(part / total * 130)) : 0;
    g.strokeStyle = rgb(colors[i], 0.55); g.lineWidth = 1;
    for (let j = 0; j < k; j++, drawn++) {
      const y0 = h / 2 + (drawn / 130 - 0.5) * 96, y2 = ends[i] + (j / (k - 1) - 0.5) * Math.min(56, k * 1.1);
      g.beginPath(); g.moveTo(0, y0); g.bezierCurveTo(w * 0.36, y0, w * 0.36, y2, w, y2); g.stroke();
    }
  });
}
