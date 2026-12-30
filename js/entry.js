// Inserimento e modifica di un movimento. Su telefono copre lo schermo, su PC è sempre a destra.
import { h, button, wide } from './dom.js';
import { icon, look } from './icons.js';
import { badge } from './views.js';
import { INCOME, SALARY } from './config.js';
import { today, parseAmount, periodName, periodOpenedBy } from './calc.js';

const phone = matchMedia('(max-width: 959px)');

export function createEntry(form, { categories, onSave, onDelete, onClose }) {
  let e;
  const blank = (cat) => ({ id: null, tipo: 'uscita', categoria: cat ?? categories()[0] ?? 'Extra', importo: '', data: today(), commento: '' });

  const set = (change) => { Object.assign(e, change); draw(); };
  const kinds = [['uscita', 'Spesa'], ['entrata', 'Entrata']].map(([tipo, label]) => {
    const b = button(label, () => { set({ tipo, categoria: tipo === 'entrata' ? SALARY : categories()[0] ?? 'Extra' }); if (!e.id) amount.focus(); }, { class: 'text' });
    return { tipo, b };
  });
  const amount = h('input', { class: 'sum', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', 'aria-label': 'Importo in CHF',
    enterkeyhint: 'done', oninput: () => { type(amount.value); },
    onkeydown: (ev) => { if (ev.key === 'Enter' && phone.matches) { ev.preventDefault(); amount.blur(); } } }); // su telefono il tasto Fine chiude solo la tastiera
  const under = h('p', { class: 'small' }), sign = h('span', { class: 'sign' });
  // L'importo si scrive dentro la moneta, che prende il colore della categoria.
  const figure = h('label', { class: 'face figure' }, sign, h('span', { class: 'line' }, amount, h('i', { class: 'unit' }, 'CHF')), under), money = h('div', { class: 'coin' }, h('i'), h('i'), figure);
  const date = h('input', { type: 'date', 'aria-label': 'Data', required: true, onchange: () => set({ data: date.value && date.value <= today() ? date.value : e.data }) });
  // La nota cresce con il testo, così si legge sempre tutta. Su PC Invio salva, Maiusc+Invio va a capo.
  const note = h('textarea', { 'aria-label': 'Nota', placeholder: 'Nota', maxlength: '500', rows: '1', autocomplete: 'off', oninput: () => { e.commento = note.value; grow(); },
    onkeydown: (ev) => { if (ev.key === 'Enter' && !ev.shiftKey && !phone.matches) { ev.preventDefault(); form.requestSubmit(); } } });
  const grow = () => { note.style.height = 'auto'; note.style.height = `${note.scrollHeight}px`; };
  const chips = h('div', { class: 'chips' });
  const fixed = h('span', { class: 'text on' }, 'Spesa fissa');
  // Una fissa ancora da confermare si può saltare: resta segnata a zero per quel mese.
  const remove = button('Elimina', () => (e.fresh ? onSave({ ...e, importo: 0, commento: e.commento.trim() }) : onDelete(e.id)), { class: 'ghost' });
  const save = h('button', { type: 'submit', class: 'main' }, 'Salva');
  const close = button('Chiudi', () => onClose(), { class: 'text' });

  // Accetta virgola o punto, al massimo due decimali.
  function type(raw) {
    const text = raw.replace(',', '.').replace(/^0+(?=\d)/, '');
    if (/^\d{0,6}(\.\d{0,2})?$/.test(text)) e.importo = text;
    draw();
  }

  form.append(
    h('div', { class: 'row' }, h('div', { class: 'kind', role: 'group', 'aria-label': 'Tipo' }, kinds.map((k) => k.b), fixed), close),
    money, h('div', { class: 'row when' }, h('span', { class: 'small dim' }, 'Data'), date), chips, note,
    h('div', { class: 'actions' }, remove, save));

  const value = () => parseAmount(e.importo.replace(/\.$/, ''));
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!(value() > 0)) return;
    onSave({ ...(e.id && { id: e.id }), data: e.data, tipo: e.tipo, categoria: e.categoria, importo: value(), commento: e.commento.trim() });
  });

  function draw() {
    const isFixed = e.tipo === 'fissa', edit = e.id && !e.fresh;
    kinds.forEach(({ tipo, b }) => { b.hidden = isFixed; b.setAttribute('aria-pressed', String(tipo === e.tipo)); });
    fixed.hidden = !isFixed; chips.hidden = isFixed;
    if (amount.value !== e.importo) amount.value = e.importo;
    figure.style.setProperty('--w', wide(e.importo || '0'));
    under.textContent = e.tipo === 'entrata' && e.categoria === SALARY ? `Apre ${periodName(periodOpenedBy(e.data)).toLowerCase()}` : e.categoria;
    date.max = today(); date.value = e.data;
    if (note.value !== e.commento) note.value = e.commento;
    grow();
    const names = e.tipo === 'entrata' ? INCOME : categories();
    chips.replaceChildren(...[...names, ...(names.includes(e.categoria) ? [] : [e.categoria])].map((n) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(n === e.categoria), style: { '--c': look(n).color }, onclick: () => set({ categoria: n }) }, badge(n), n)));
    if (sign.dataset.name !== e.categoria) { sign.dataset.name = e.categoria; sign.replaceChildren(icon(e.categoria)); }
    money.style.setProperty('--face', look(e.categoria).color);
    money.style.setProperty('--k', String(Math.min(1, Math.sqrt(value() || 0) / 20)));
    remove.hidden = !e.id;
    remove.textContent = e.fresh ? 'Salta' : 'Elimina';
    close.classList.toggle('phone', !e.id);
    close.textContent = 'Chiudi';
    save.textContent = e.fresh ? 'Conferma' : edit ? 'Salva modifica' : 'Salva';
    save.disabled = !(value() > 0);
  }

  e = blank(); draw();
  return {
    reset(cat, tipo) { e = blank(cat); if (tipo === 'entrata') Object.assign(e, { tipo, categoria: SALARY }); draw(); },
    load(m) { e = { ...m, importo: m.importo ? String(m.importo) : '' }; draw(); },
    refresh() { if (!e.id && e.tipo === 'uscita' && !categories().includes(e.categoria)) e.categoria = categories()[0] ?? 'Extra'; draw(); },
    focus() { amount.focus(); },
    get dirty() { return Boolean(e.id || e.importo || e.commento); },
  };
}
