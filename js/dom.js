// Crea elementi senza innerHTML: quello che scrivi nelle note resta sempre testo.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k === 'style') for (const [p, x] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, x); else el.style[p] = x; }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
export function svg(tag, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}
export const button = (label, onclick, props = {}) => h('button', { type: 'button', onclick, ...props }, label);
export const chip = (label, on, onclick) => button(label, onclick, { class: 'chip', 'aria-pressed': String(on) });

// Quanto è largo un numero grande, in proporzione al carattere: così il CSS lo fa stare in una riga insieme a CHF.
export const wide = (text) => [...text].reduce((w, c) => w + (/\d/.test(c) ? 0.555 : 0.295), 0).toFixed(2);
