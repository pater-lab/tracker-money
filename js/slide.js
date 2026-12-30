// La moneta grande segue il dito in orizzontale, con le altre due in ritardo. Se la porti abbastanza lontano si passa alla successiva.
export function slide(el, onSwipe) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let from = null, x = 0, raf = 0, moved = false;
  const at = [0, 0, 0]; // davanti, in mezzo, in fondo
  const paint = () => at.forEach((v, i) => el.style.setProperty(`--x${i}`, `${v.toFixed(1)}px`));
  function tick() {
    raf = 0;
    at[0] += (x - at[0]) * (from ? 1 : 0.2); at[1] += (at[0] - at[1]) * 0.17; at[2] += (at[1] - at[2]) * 0.2;
    paint();
    if (from || at.some((v) => Math.abs(v) > 0.3)) raf = requestAnimationFrame(tick); else { at.fill(0); paint(); }
  }
  el.addEventListener('pointerdown', (e) => { if (e.button === 0) { from = { id: e.pointerId, x: e.clientX }; moved = false; } });
  el.addEventListener('pointermove', (e) => {
    if (from?.id !== e.pointerId) return;
    const d = e.clientX - from.x;
    if (!moved && Math.abs(d) > 8) { moved = true; el.setPointerCapture(e.pointerId); }
    if (moved) { x = d * 0.75; if (!raf && !calm.matches) raf = requestAnimationFrame(tick); }
  });
  const end = (e, ok) => {
    if (from?.id !== e.pointerId) return;
    const d = e.clientX - from.x; from = null; x = 0;
    if (ok && moved && Math.abs(d) > 56) onSwipe(d < 0 ? 1 : -1);
  };
  el.addEventListener('pointerup', (e) => end(e, true)); el.addEventListener('pointercancel', (e) => end(e, false));
  el.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}
