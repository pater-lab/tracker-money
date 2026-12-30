// Le schermate. Ognuna riceve i dati già calcolati e restituisce elementi; nessuna modifica i dati da sola.
import { h, button, wide } from './dom.js';
import { icon, look, glyph } from './icons.js';
import { slide } from './slide.js';
import { spendChart, yearChart } from './chart.js';
import { money, sum, dayLabel, longDate, periodName, periodYear, savings, spentBy, today, totals } from './calc.js';

const KINDS = { Fisse: 'fissa', Entrate: 'entrata' };
// Ogni schermata: campo blu con il dato principale, e sotto il foglio scuro con il resto.
const field = (...c) => h('div', { class: 'field' }, ...c);
const sheet = (...c) => h('div', { class: 'sheet' }, ...c);
export const badge = (name) => h('i', { class: 'badge', style: { '--c': look(name).color } }, icon(name));
// La moneta gigante: davanti il numero che conta, dietro le altre due. Più hai speso, più la scia si allunga.
const coin = ({ top, n, under, foot, ratio = 0.5, over, attrs, swipe, onSwipe, onTap, color }) => {
  const el = h('div', { class: `coin${over ? ' over' : ''}${swipe ? ` from${swipe}` : ''}`, style: { '--k': String(Math.max(0, Math.min(1, ratio))), ...(color && { '--face': color }) } }, h('i'), h('i'),
    h('div', { class: 'face' }, h('span', { class: 'small' }, top), big(n, attrs), under ? h('span', { class: 'small' }, under) : null, foot ? h(onTap ? 'button' : 'span', { class: 'foot', ...(onTap && { type: 'button', onclick: onTap }) }, foot) : null));
  if (onSwipe) slide(el, onSwipe);
  return el;
};
// Tre dischi in fila: l'area di ognuno segue il suo importo.
const trio = (list) => { const d = list.map(([v]) => Math.sqrt(Math.max(0, v))), t = d.reduce((a, b) => a + b, 0) || 1; return h('div', { class: 'trio', 'aria-hidden': 'true' }, list.map(([, k], i) => (d[i] ? h('i', { class: k, style: { '--s': (d[i] / t).toFixed(3) } }) : null))); };
// Una corsia: la moneta della categoria corre tanto quanto hai speso.
const lane = (c, most, on, onclick) => { const p = most ? c.spent / most : 0;
  return h('button', { type: 'button', class: `lane${p > 0.55 ? ' far' : ''}${c.budget && c.left < 0 ? ' over' : ''}`, 'aria-pressed': String(on), 'aria-label': `${c.name}, ${money(Math.round(c.spent))} franchi`, onclick, style: { '--p': String(p) } },
    h('span', { class: 'path' }, h('i', { class: 'far2' }), h('i', { class: 'far1' }), badge(c.name), h('span', { class: 'name' }, c.name)), h('b', {}, chf(Math.round(c.spent)))); };
const pill = (name, on, onclick) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick, ...(name && !(name in KINDS) && { style: { '--c': look(name).color } }) }, name && !(name in KINDS) ? badge(name) : h('i', { class: 'badge plain' }, glyph(!name ? 'list' : name === 'Fisse' ? 'repeat' : 'note')), name ?? 'Tutti');
const chf = (n) => [money(n), h('i', { class: 'cur' }, 'CHF')];
const big = (n, attrs = {}) => h('div', { class: 'big', style: { '--w': wide(money(n)) } }, h('span', attrs, money(n)), h('i', { class: 'unit' }, 'CHF'));
const title = (text, ...rest) => h('header', {}, h('h1', { class: 'where' }, text), ...rest);
export const label = (key) => `${periodName(key)} ${periodYear(key)}`;
export const daysText = (S) => (S.daysLeft > 1 ? `${S.daysLeft} giorni allo stipendio` : S.daysLeft === 1 ? 'Domani lo stipendio' : 'Stipendio atteso');
// Un movimento con una nota si apre a tendina: nota intera e Modifica. Senza nota si va subito alla modifica.
const opens = (m, ui, act) => ({ onclick: () => (m.commento ? act.note(m.id) : act.edit(m)), ...(m.commento && { 'aria-expanded': String(ui.note === m.id) }) });
const noteBox = (m, ui, act) => (m.commento && ui.note === m.id ? h('div', { class: 'note' }, h('p', {}, m.commento), button('Modifica', () => act.edit(m), { class: 'chip' })) : null);
const newest = (a, b) => (a.modificato < b.modificato ? 1 : -1);
const lead = (strong, soft, onclick) => h(onclick ? 'button' : 'p', { class: 'lead', ...(onclick && { type: 'button', onclick }) }, strong, ' ', h('br', { class: 'phone' }), h('span', { class: 'dim' }, soft));

export function welcome(ui, act) {
  return [field(h('div', { class: 'coin art', style: { '--k': '1' } }, h('i'), h('i'), h('div', { class: 'face' }, glyph('note'))), h('p', { class: 'lead' }, 'Le tue spese, nel tuo foglio Google.', h('br'), h('span', { class: 'dim' }, 'Le vedi solo tu.')),
    h('p', { class: 'small dim' }, 'L’app crea un foglio nuovo nel tuo Drive e vede solo quello.'),
    button(ui.busy ? 'Collegamento…' : 'Accedi con Google', act.sync, { class: 'main', disabled: ui.busy }))];
}

export function mese(S, ui, act) {
  const sel = S.cats.find((c) => c.name === ui.selected), hasBudget = S.budget > 0, now = today();
  const recent = S.byPeriod.get(S.current).filter((m) => m.tipo === 'uscita' && (!sel || m.categoria === sel.name)).sort((a, b) => (a.data === b.data ? newest(a, b) : a.data < b.data ? 1 : -1)).slice(0, 3);
  const [used, goal] = sel ? [sel.spent, sel.budget] : [S.spent, S.budget];
  const [top, value, under] = sel ? (sel.budget ? [sel.name, sel.left, `di ${money(sel.budget)} CHF`] : [sel.name, sel.spent, `spesi dal ${longDate(S.start)}`])
    : hasBudget ? [S.left < 0 ? 'Oltre il budget' : 'Restano', S.left, `di ${money(S.budget)} CHF`] : ['Spesi', S.spent, `dal ${longDate(S.start)}`];
  return [
    field(title(label(S.current), h('span', { class: 'tools phone' }, act.syncButton(), act.settingsButton())),
      coin({ top, n: value, under, ratio: goal ? used / goal : 0.5, over: goal && used > goal, attrs: { 'data-value': String(value) }, swipe: ui.swipe, onSwipe: act.swipe, color: sel ? look(sel.name).color : null,
        foot: sel ? (sel.moves ? `${sel.moves === 1 ? '1 movimento' : `${sel.moves} movimenti`} ›` : 'Nessuna spesa') : hasBudget && S.daysLeft >= 1 ? `${money(S.daily)} CHF al giorno` : S.spent && !hasBudget ? `${money(S.spent / S.elapsed)} CHF al giorno` : null, onTap: sel?.moves ? () => act.showCategory(sel.name) : null }),
      h('p', { class: 'small dim days' }, daysText(S))),
    sheet(!S.periods.hasSalary ? lead('Registra l’ultimo stipendio', 'per far partire il mese dal giorno giusto.', act.addSalary)
      : S.daysLeft < 1 ? lead('È arrivato lo stipendio?', `Registralo e parte ${periodName(S.current + 1).toLowerCase()}.`, act.addSalary) : null,
    h('div', { class: 'lanes' }, S.cats.map((c) => lane(c, Math.max(...S.cats.map((x) => x.spent)), sel === c, () => act.select(c.name)))),
    S.due.length ? h('div', { class: 'card' }, S.due.map((d) => h('button', { type: 'button', class: 'move small', onclick: () => act.showDue(d.key) }, h('span', { class: 'stack', 'aria-hidden': 'true' }, d.items.slice(0, 3).map((c) => badge(c.nome))),
      h('span', {}, `${d.items.length === 1 ? 'Una spesa fissa' : `${d.items.length} spese fisse`} da confermare${d.key === S.current ? '' : ` di ${label(d.key).toLowerCase()}`}`), h('span', { class: 'dim', 'aria-hidden': 'true' }, '›')))) : null,
    recent.length ? h('section', {}, h('div', { class: 'row' }, h('h2', { class: 'small' }, 'Ultime spese'), button('Vedi tutte', () => (sel ? act.showCategory(sel.name) : act.showAll()), { class: 'text' })),
      h('div', { class: 'card' }, recent.map((m) => [h('button', { type: 'button', class: 'move', ...opens(m, ui, act) }, badge(m.categoria), h('span', {}, m.categoria, h('small', {}, [dayLabel(m.data, now), m.commento].filter(Boolean).join(', '))), h('span', {}, chf(m.importo))), noteBox(m, ui, act)]).flat())) : null),
  ];
}

export function movimenti(S, ui, act) {
  const keys = [...S.byPeriod.keys()].filter((k) => k <= S.current).sort((a, b) => a - b);
  const key = keys.includes(ui.period) ? ui.period : S.current, i = keys.indexOf(key), all = S.byPeriod.get(key);
  const rows = all.filter((m) => !ui.filter || (ui.filter in KINDS ? m.tipo === KINDS[ui.filter] : m.tipo === 'uscita' && m.categoria === ui.filter));
  const names = [...new Set(all.filter((m) => m.tipo === 'uscita').map((m) => m.categoria))].sort((a, b) => S.cats.findIndex((c) => c.name === a) - S.cats.findIndex((c) => c.name === b));
  const filters = [null, ...names, ...Object.keys(KINDS).filter((k) => all.some((m) => m.tipo === KINDS[k]))], now = today();
  const due = !ui.filter || ui.filter === 'Fisse' ? S.due.find((d) => d.key === key) : null, t = totals(rows), one = ui.filter && !(ui.filter in KINDS);
  if (ui.filter && !filters.includes(ui.filter)) filters.push(ui.filter);
  const days = [...new Set(rows.map((m) => m.data))].sort().reverse();
  const step = (d, text, say) => button(text, () => act.period(keys[i + d]), { class: 'text', 'aria-label': say, disabled: !keys[i + d], style: { minWidth: '44px', textAlign: 'center', visibility: keys[i + d] ? 'visible' : 'hidden' } });
  return [
    field(h('header', { class: 'keep' }, h('h1', {}, 'Movimenti'), h('div', { class: 'row', style: { gap: '4px' } }, step(-1, '‹', 'Mese precedente'), h('span', { class: 'small' }, label(key)), step(1, '›', 'Mese successivo'))),
    big(ui.filter === 'Entrate' ? t.income : ui.filter === 'Fisse' ? t.fixed : t.spent), one ? h('p', { class: 'small dim' }, rows.length === 1 ? 'in una spesa' : rows.length ? `in ${rows.length} spese, in media ${money(t.spent / rows.length)} CHF` : 'Nessuna spesa')
      : h('p', { class: 'small dim' }, ui.filter === 'Entrate' ? 'entrati' : ui.filter === 'Fisse' ? 'di fisse'
      : `spesi${t.fixed ? `, più ${money(t.fixed)} CHF di fisse` : ''}`),
    h('div', { class: 'scroller' }, filters.map((n) => pill(n, ui.filter === n, () => act.filter(n))))),
    sheet(due ? h('section', { class: 'due' }, h('div', { class: 'day small dim' }, h('h2', { class: 'small' }, 'Fisse da confermare'), h('span', {}, chf(sum(due.items.map((c) => c.budget))))),
      h('div', { class: 'card' }, due.items.map((c) => h('div', { class: 'move' },
        h('button', { type: 'button', 'aria-label': `Cambia o salta ${c.nome}`, onclick: () => act.editFixed(c, due) }, badge(c.nome), h('span', {}, c.nome, h('small', {}, 'Cambia o salta')), h('span', {}, c.budget ? chf(c.budget) : '')),
        button('Pagata', () => act.payFixed(c, due), { class: 'chip', 'aria-label': `Pagata ${c.nome}` }))))) : null,
    // Dentro una categoria il nome si sa già: al suo posto il giorno, scritto una volta sola. Con più spese, accanto c'è il totale del giorno.
    one ? h('div', { class: `plainlist${rows.length ? ' card' : ''}` }, days.map((d) => {
      const list = rows.filter((m) => m.data === d).sort(newest), many = list.length > 1, name = dayLabel(d, now);
      return [many ? h('div', { class: 'daysum' }, h('span', {}, name), h('span', {}, chf(totals(list).spent))) : null,
        list.map((m) => [h('button', { type: 'button', class: `move${many ? ' same' : ''}`, 'aria-label': `${name}, ${m.commento ? `${m.commento}, ` : ''}${money(m.importo)} franchi`, ...opens(m, ui, act) },
          many ? null : h('span', { class: 'when' }, name), h('span', { class: 'dim' }, m.commento), h('span', {}, chf(m.importo))), noteBox(m, ui, act)])];
    }).flat(3), rows.length ? null : h('p', { class: 'dim', style: { padding: '24px 0' } }, 'Nessun movimento qui.'))
    : h('div', {}, days.map((d) => {
      const list = rows.filter((m) => m.data === d).sort(newest), day = totals(list), spent = sum([day.spent, day.fixed]);
      return [h('div', { class: 'day small dim' }, h('span', {}, dayLabel(d, now)), h('span', {}, spent ? chf(spent) : '')),
        h('div', { class: 'card' }, list.map((m) => [h('button', { type: 'button', class: 'move', ...opens(m, ui, act) }, badge(m.categoria), h('span', {}, m.categoria, m.commento ? h('small', {}, m.commento) : null),
          h('span', { class: m.tipo === 'entrata' ? 'in' : m.importo ? '' : 'dim' }, m.importo ? [m.tipo === 'entrata' ? '+' : '', chf(m.importo)].flat() : 'Saltata')), noteBox(m, ui, act)]).flat())];
    }).flat(3), rows.length || due ? null : h('p', { class: 'dim', style: { padding: '24px 0' } }, 'Nessun movimento qui.'))),
  ];
}

export function andamento(S, ui, act) {
  const waiting = S.due.some((d) => d.key === S.current), year = periodYear(S.current), saved = savings(S.months, year);
  const parts = [['Fisse', S.fixed], ['Spese', S.spent], ['Restano', S.saved]];
  return [
    field(title('Andamento', button('Storico', () => act.go('storico'), { class: 'text' })),
    !S.income ? lead('Registra lo stipendio', 'per vedere quanto metti da parte.', act.addSalary)
      : [coin({ top: `Messi da parte in ${periodName(S.current).toLowerCase()}`, n: S.saved, under: 'finora', ratio: 1 - S.saved / S.income, over: S.saved < 0 }),
        h('p', { class: 'small dim days' }, `Già tolte spese e fisse${waiting ? ', anche da confermare' : ''}.`, S.projection === null ? null : [h('br'), h('span', { class: 'guess' }, S.projection < 0 ? `Di questo passo, a fine mese sei sotto di ${money(-S.projection)} CHF` : `Di questo passo, a fine mese saranno ${money(S.projection)} CHF`)])]),
    sheet(h('button', { type: 'button', class: 'card move total', onclick: () => act.go('storico') }, h('span', {}, `Totale ${year}`, h('small', {}, saved.months.length > 1 ? `${saved.months.length} mesi sommati` : `Per ora solo ${periodName(S.current).toLowerCase()}`)), h('span', { class: 'value' }, chf(saved.total)), h('span', { class: 'dim', 'aria-hidden': 'true' }, '›')),
    h('section', {}, h('div', { class: 'row' }, h('h2', {}, 'Spese giorno per giorno'), h('span', { class: 'small dim' }, 'senza le fisse')), spendChart(S.chart(S.current))),
    h('section', { class: 'split' }, h('div', { class: 'row' }, h('h2', {}, 'Dove vanno le entrate'), h('span', { class: 'small dim' }, `${money(S.income)} CHF`)), trio(parts.map(([n, v]) => [v, n.toLowerCase()])),
      h('div', { class: 'keys3' }, parts.map(([n, v]) => h('div', { class: n.toLowerCase() }, h('span', { class: 'small dim' }, n), h('div', { class: 'value' }, money(v)), S.income ? h('span', { class: 'small dim' }, `${Math.round(v / S.income * 100)}%`) : null))))),
  ];
}

// Il totale che cresce di mese in mese. Ogni mese si apre e mostra da dove viene il suo avanzo.
export function storico(S, ui, act) {
  const now = periodYear(S.current), years = [...new Set([now, ...S.closed.map((p) => periodYear(p.key))])].sort().reverse(), year = years.includes(ui.year) ? ui.year : now;
  const { total, months } = savings(S.months, year), chosen = months.find((m) => m.key === ui.open) ?? months.at(-1);
  const signed = (n) => `${n > 0 ? '+' : ''}${money(n)}`, line = (name, v, strong) => h('div', { class: `part${strong ? ' strong' : ''}` }, strong ? null : badge(name), h('span', {}, name), h('span', {}, chf(v)));
  return [
    field(title('Storico', button('Chiudi', () => act.go('andamento'), { class: 'text' })),
    years.length > 1 ? h('div', { class: 'row', style: { justifyContent: 'start', gap: '24px' } }, years.map((y) => button(String(y), () => act.year(y), { class: 'text', 'aria-pressed': String(y === year) }))) : null,
    coin({ top: `Messi da parte nel ${year}`, n: total, over: total < 0, ratio: 0.8 }),
    h('p', { class: 'small dim days' }, months.length ? `Entrate ${money(sum(months.map((p) => p.income)))}, uscite ${money(sum(months.map((p) => sum([p.spent, p.fixed]))))}` : 'Si parte dal prossimo stipendio che registri'),
    months.length ? h('section', { class: 'chart' }, h('p', { class: 'small dim read' }, h('b', {}, `${signed(chosen.saved)} CHF`), ` in ${periodName(chosen.key).toLowerCase()}${chosen.now ? ', finora' : ''}`, h('span', {}, `totale ${money(chosen.total)}`)), yearChart(months, chosen, act.month)) : null),
    sheet(months.length ? h('section', { class: 'section' }, h('h2', {}, 'Mese per mese'),
      h('div', { class: 'months' }, [...months].reverse().map((p) => h('div', {}, h('button', { type: 'button', class: 'move', 'aria-expanded': String(ui.open === p.key), onclick: () => act.open(p.key) },
        h('span', {}, periodName(p.key), h('small', {}, p.now ? 'In corso' : `Totale ${money(p.total)}`)), h('span', { class: p.saved < 0 ? 'minus' : 'in' }, signed(p.saved), h('i', { class: 'cur' }, 'CHF'))),
      ui.open === p.key ? h('div', { class: 'parts-list' }, line('Entrate', p.income, true), p.fixed ? line('Fisse', -p.fixed, true) : null, p.spent ? line('Spese', -p.spent, true) : null,
        [...spentBy(S.byPeriod.get(p.key))].sort((a, b) => b[1] - a[1]).map(([n, v]) => line(n, v)), p.spent ? spendChart(S.chart(p.key)) : null) : null)))) : null),
  ];
}

// Un file scelto da qui viene letto sul dispositivo; prima di salvare si vede cosa cambia.
function importBox(plan, act) {
  if (!plan) return h('label', { class: 'plain pick' }, 'Importa da file', h('input', { type: 'file', accept: '.json,application/json', onchange: (e) => e.target.files[0] && act.readImport(e.target.files[0]) }));
  const count = (tipo, one, many) => { const n = plan.movimenti.filter((m) => m.tipo === tipo && m.id !== plan.salary?.id).length; return n ? `${n} ${n === 1 ? one : many}` : null; };
  const added = plan.categorie.filter((c) => !c.eliminato).length;
  const text = [count('uscita', 'spesa', 'spese'), count('entrata', 'entrata', 'entrate'), count('fissa', 'fissa', 'fisse'), added ? `${added} categorie nuove o completate` : null].filter(Boolean).join(', ');
  const spent = totals(plan.movimenti).spent;
  return h('div', { class: 'plan' }, h('p', {}, text ? `Da importare: ${text}.` : plan.salary ? 'Da aggiornare: lo stipendio.' : plan.removed ? 'Movimenti già tutti presenti.' : 'Niente di nuovo da importare.'),
    spent ? h('p', { class: 'small dim' }, `Le spese fanno ${money(spent)} CHF in tutto.`) : null,
    plan.salary ? h('p', { class: 'small dim' }, `Lo stipendio già registrato (${longDate(plan.salary.data)}, ${money(plan.salary.importo)} CHF) prende data e importo del file.`) : null,
    plan.skipped ? h('p', { class: 'small dim' }, `Già presenti, non ripetuti: ${plan.skipped}.`) : null,
    plan.removed ? h('p', { class: 'small dim' }, `Categorie di partenza mai usate, tolte: ${plan.removed}.`) : null,
    h('div', { class: 'row' }, button('Annulla', act.cancelImport, { class: 'ghost' }), plan.movimenti.length || plan.categorie.length ? button('Importa', act.doImport, { class: 'main' }) : null));
}

// Il piano del mese: quanto entra, quanto è già impegnato, quanto vuoi spendere. Una voce si apre e si regola lì.
const still = { onmousedown: (e) => e.preventDefault() }; // il campo aperto resta attivo finché il tocco non è finito
export function budget(S, ui, act, categories) {
  const plain = (n) => (n ? (Number.isInteger(n) ? String(n) : n.toFixed(2)) : ''), paid = S.byPeriod.get(S.current).filter((m) => m.tipo === 'fissa');
  const editor = (c, hint) => {
    const field = h('input', { class: 'amount', type: 'text', inputmode: 'decimal', 'data-key': `${c.id}-budget`, value: plain(c.budget), placeholder: '0', autocomplete: 'off', 'aria-label': `Importo di ${c.nome || 'nuova voce'}`, onfocus: (e) => e.target.select(), onchange: (e) => act.amount(c, e.target.value) });
    const step = (d, key, say) => h('button', { type: 'button', class: 'step', tabindex: '-1', 'data-key': `${c.id}-${say}`, 'aria-label': say, ...still, onclick: () => act.step(c, d, field) }, glyph(key));
    return h('div', { class: 'editor' },
      h('input', { class: 'name', type: 'text', 'data-key': `${c.id}-nome`, value: c.nome, maxlength: '40', placeholder: 'Nome', autocomplete: 'off', 'aria-label': 'Nome', onchange: (e) => act.rename(c, e.target.value) }),
      h('div', { class: 'stepper' }, step(-1, 'minus', 'Meno'), h('label', {}, field, h('i', { class: 'unit' }, 'CHF')), step(1, 'plus', 'Più')),
      hint ? h('p', { class: 'small dim' }, hint) : null,
      h('div', { class: 'row' }, button('Elimina', () => act.removeCategory(c), { class: 'text', 'aria-label': `Elimina ${c.nome || 'nuova voce'}`, ...still }), button('Fatto', () => act.editBudget(null), { class: 'chip', ...still })));
  };
  const row = (c, sub, extra, hint) => h('div', { class: `bud${extra ? ' lined' : ''}${ui.editing === c.id ? ' open' : ''}` },
    c === ui.draft ? null : h('button', { type: 'button', class: 'move', 'data-key': `${c.id}-riga`, 'aria-expanded': String(ui.editing === c.id), ...still, onclick: () => act.editBudget(ui.editing === c.id ? null : c.id) },
      badge(c.nome), h('span', {}, c.nome, sub ? h('small', {}, sub) : null), h('span', { class: c.budget ? '' : 'pickit' }, c.budget ? chf(c.budget) : 'Scegli')),
    extra, ui.editing === c.id ? editor(c, hint) : null);
  const variable = (c) => {
    const t = S.cats.find((x) => x.name === c.nome) ?? { spent: 0, left: c.budget }, pace = S.pace(c.nome), usual = S.usual(c.nome);
    const sub = c.budget ? null : t.spent ? `${money(t.spent)} spesi` : 'Nessuna spesa';
    return row(c, sub, c.budget ? h('div', { class: 'used', ...still, onclick: () => act.editBudget(ui.editing === c.id ? null : c.id) }, h('span', { class: `path${t.left < 0 ? ' over' : ''}`, 'aria-hidden': 'true', style: { '--p': String(Math.min(1, Math.max(0, t.spent / c.budget))) } }, h('i', { class: 'far2' }), h('i', { class: 'far1' }), badge(c.nome)), h('div', { class: 'row small dim' }, h('span', {}, `${money(t.spent)} spesi`), h('span', { class: t.left < 0 ? 'minus' : '' }, t.left < 0 ? `${money(-t.left)} di troppo` : `restano ${money(t.left)}`))) : null, usual !== null ? `Negli ultimi mesi: ${money(usual)} CHF in media.` : pace ? `Di questo passo arrivi a ${money(pace)} CHF a fine mese.` : null);
  };
  const fixed = (c) => {
    const done = paid.filter((m) => m.categoria === c.nome);
    return row(c, !done.length ? 'Da confermare' : done.some((m) => m.importo) ? `Pagata il ${longDate(done.at(-1).data)}` : 'Saltata questo mese', null, 'Ogni mese la confermi in Movimenti quando la paghi.');
  };
  const group = (tipo, name, add, draw) => { const list = [...categories, ui.draft].filter((c) => c?.tipo === tipo);
    return h('section', { class: 'section' }, h('div', { class: 'row' }, h('h2', {}, name), h('span', { class: 'small dim' }, `${money(sum(list.map((c) => c.budget)))} CHF al mese`)), list.map(draw),
      h('button', { type: 'button', class: 'move addit', onclick: () => act.addCategory(tipo) }, h('i', { class: 'badge' }, glyph('plus')), h('span', {}, add))); };
  const parts = [['Fisse', S.fixed, 'fisse'], ['Budget', S.budget, 'spese'], ['Da parte', S.planned, 'restano']];
  return [
    field(title('Budget', h('span', { class: 'small dim' }, label(S.current))),
    !S.budget ? lead('Quanto vuoi spendere al mese?', 'Tocca una categoria e scegli il suo limite.')
      : h('div', { class: 'hero' }, h('span', { class: 'small dim' }, 'Vuoi spendere al massimo'), big(S.budget),
        h('p', { class: S.income && S.planned < 0 ? 'small minus' : 'small dim' }, !S.income ? 'Senza contare le spese fisse' : S.planned < 0 ? `Con le fisse superi le entrate di ${money(-S.planned)} CHF` : `Se ci riesci metti da parte ${money(S.planned)} CHF`),
        S.income && S.planned >= 0 ? h('div', { class: 'split' }, trio(parts.map(([, v, k]) => [v, k])),
          h('div', { class: 'keys3' }, parts.map(([n, v, k]) => h('div', { class: k }, h('span', { class: 'small dim' }, n), h('div', { class: 'value' }, money(v)))))) : null)),
    sheet(h('div', { class: 'columns' }, group('variabile', 'Categorie', 'Aggiungi categoria', variable), group('fissa', 'Spese fisse', 'Aggiungi spesa fissa', fixed))),
  ];
}

export function impostazioni(S, ui, act) {
  return [
    field(title('Impostazioni', button('Chiudi', () => act.go(''), { class: 'text' }))),
    sheet(h('section', { class: 'section' }, h('div', { class: 'row' }, h('h2', {}, 'I tuoi dati'), act.syncButton()),
      ui.sheetUrl ? h('a', { href: ui.sheetUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Apri il foglio Google') : null,
      importBox(ui.plan, act),
      button(ui.leaving ? 'Tocca ancora per confermare' : 'Esci da questo dispositivo', act.leave, { class: 'plain' }),
      ui.leaving ? h('p', { class: 'small dim' }, ui.pending ? `Attenzione: ${ui.pending} modifiche non ancora inviate andranno perse.` : 'I dati vengono tolti da qui e restano nel foglio.') : null)),
  ];
}
