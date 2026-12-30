// Icona e colore di ogni categoria, riconosciuti dal nome. Per una categoria sconosciuta: etichetta e un colore fisso.
import { svg } from './dom.js';

const PATHS = {
  cart: 'M3 4h2.4l2.3 10.6h10.1L20 7.4H6.2M9.3 19h.01M16.6 19h.01',
  car: 'M4 12.2 6 6.8h12l2 5.4M3.6 12.2h16.8v4.6H3.6zM6 16.8V19M18 16.8V19M7 14.5h.01M17 14.5h.01',
  fork: 'M5 3v5.2a3 3 0 0 0 6 0V3M8 3v18M17 21v-7.2M17 13.8c-2.200 0-3-2.600-3-5.200C14 5.400 15.300 3 17 3z',
  cup: 'M5 8h11v5.500a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9.500h1.300a2.400 2.400 0 0 1 0 4.800H16M8.500 2.800v2.400M12.500 2.800v2.400',
  star: 'm12 3.600 2.600 5.300 5.800.8-4.200 4.100 1 5.800L12 16.900l-5.200 2.700 1-5.800-4.200-4.100 5.800-.8z',
  plane: 'M21 3 10.200 13.800M21 3l-6.800 18-4-7.200L3 9.800z',
  gift: 'M4.500 11.500h15V20h-15zM3.500 7.800h17v3.700h-17zM12 7.800V20M12 7.800C9.200 7.800 7 6.900 7.5 5c.6-2 3.900-1.300 4.500 2.800M12 7.800c2.800 0 5-.9 4.500-2.800-.6-2-3.900-1.300-4.500 2.800',
  heart: 'M12 20C7 16.400 3.800 13 3.800 9.300A4.300 4.300 0 0 1 12 7.600a4.300 4.300 0 0 1 8.200 1.700C20.200 13 17 16.400 12 20z',
  spark: 'M12 3.500v17M3.500 12h17M6.200 6.200l11.600 11.600M17.800 6.200 6.200 17.800',
  home: 'M4 11 12 4l8 7M6 9.500V20h12V9.500M10 20v-5.500h4V20',
  shield: 'M12 3.500 5 6v5.500c0 4.300 3 7.300 7 9 4-1.700 7-4.700 7-9V6zM9 12l2.200 2.200L15.200 10',
  repeat: 'M4 11V9.500a3 3 0 0 1 3-3h12M16 3.500l3 3-3 3M20 13v1.500a3 3 0 0 1-3 3H5M8 20.500l-3-3 3-3',
  note: 'M3 6.500h18v11H3zM12 14.400a2.400 2.400 0 1 0 0-4.800 2.400 2.400 0 0 0 0 4.800zM6 9.500h.01M18 14.500h.01',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4',
  month: 'M4.5 6.500h15v13h-15zM4.500 10.500h15M8.500 4v4M15.500 4v4',
  list: 'M9 7h11M9 12h11M9 17h11M4.500 7h.01M4.500 12h.01M4.500 17h.01',
  trend: 'M4 17l5.500-5.500 3.500 3.500L20 8M15 8h5v5',
  goal: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 15.800a3.800 3.800 0 1 0 0-7.600 3.800 3.800 0 0 0 0 7.600z',
  sliders: 'M4 7.500h9M18 7.500h2M4 16.500h2M11 16.500h9M15.500 5v5M8.500 14v5',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  tag: 'M4 4h7.5L20 12.500 12.500 20 4 11.500zM8 8h.01',
};
const KNOWN = [
  [/^spesa|supermerc/, 'cart', '#6FE08C'], [/macchin|^auto|trasport|benzin/, 'car', '#4FB6FF'], [/cibo.*lavor|pranz|mensa/, 'cup', '#FFC05C'],
  [/cibo|ristor|cena/, 'fork', '#FF8A66'], [/attivit|tempo libero|sport|svago/, 'star', '#B884FF'], [/viagg|vacanz/, 'plane', '#45D8C8'],
  [/regal/, 'gift', '#FF82C8'], [/salut|medic|farmac/, 'heart', '#FF6678'], [/^extra/, 'spark', '#7F8CFF'], [/casa|affit/, 'home', '#9FB0E8'],
  [/assicur/, 'shield', '#9FB0E8'], [/abbon|telefon|cellul/, 'repeat', '#9FB0E8'], [/stipend/, 'note', '#A6D4FF'], [/^altro/, 'note', '#A6D4FF'],
];
const SPARE = ['#45D8C8', '#FFC36B', '#FF82B4', '#4FB6FF', '#B884FF', '#7FE3A0'];

export function look(name) {
  const n = name.toLowerCase(), known = KNOWN.find(([re]) => re.test(n));
  if (known) return { icon: known[1], color: known[2] };
  return { icon: 'tag', color: SPARE[[...n].reduce((t, c) => (t * 31 + c.charCodeAt(0)) % 9973, 7) % SPARE.length] };
}
export const glyph = (key) => svg('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: PATHS[key] }));
export const icon = (name) => glyph(look(name).icon);
