// Le schermate. Ognuna riceve i dati già calcolati e restituisce elementi; nessuna modifica i dati da sola.
import { h, button, wide } from './dom.js';
import { icon, look } from './icons.js';
import { spendChart } from './chart.js';
import { money, sum, dayLabel, longDate, periodName, periodYear, today, totals } from './calc.js';

const KINDS = { Fisse: 'fissa', Entrate: 'entrata' };
const pct = (n) => `${Math.max(0, Math.min(100, n * 100))}%`;
const bar = (ratio, over) => h('span', { class: 'bar' }, h('i', { class: over ? 'over' : '', style: { width: pct(ratio) } }));
const badge = (name) => h('i', { class: 'badge', style: { '--c': look(name).color } }, icon(name));
const pill = (name, on, onclick) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick, ...(name && !(name in KINDS) && { style: { '--c': look(name).color } }) }, name && !(name in KINDS) ? icon(name) : null, name ?? 'Tutti');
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
  return [ui.orbs, h('p', { class: 'lead' }, 'Le tue spese, nel tuo foglio Google.', h('br'), h('span', { class: 'dim' }, 'Le vedi solo tu.')),
    h('p', { class: 'small dim' }, 'L’app crea un foglio nuovo nel tuo Drive e vede solo quello.'),
    button(ui.busy ? 'Collegamento…' : 'Accedi con Google', act.sync, { class: 'main', disabled: ui.busy })];
}

export function mese(S, ui, act) {
  const sel = S.cats.find((c) => c.name === ui.selected), hasBudget = S.budget > 0;
  const [top, value, under] = sel ? (sel.budget ? [sel.name, sel.left, `di ${money(sel.budget)} CHF`] : [sel.name, sel.spent, `spesi dal ${longDate(S.start)}`])
    : hasBudget ? [S.left < 0 ? 'Oltre il budget' : 'Restano', S.left, `di ${money(S.budget)} CHF`] : ['Spesi', S.spent, `dal ${longDate(S.start)}`];
  return [
    title(label(S.current), h('span', { class: 'small dim' }, daysText(S))),
    h('div', {}, h('div', { class: 'row small dim' }, h('span', {}, top), act.syncButton('phone')), big(value, { 'data-value': String(value) }), h('span', { class: 'small dim' }, under)),
    ui.orbs,
    sel ? lead(sel.moves === 1 ? 'Vedi il movimento' : sel.moves ? `Vedi i ${sel.moves} movimenti` : 'Ancora nessuna spesa', sel.moves ? `di ${sel.name}.` : `in ${sel.name}.`, sel.moves ? () => act.showCategory(sel.name) : null)
      : !S.periods.hasSalary ? lead('Registra l’ultimo stipendio', 'per far partire il mese dal giorno giusto.', act.addSalary)
      : !hasBudget ? lead('Imposta il budget', 'per sapere quanto puoi spendere al giorno.', () => act.go('budget'))
        : S.daysLeft < 1 ? lead('È arrivato lo stipendio?', `Registralo e parte ${periodName(S.current + 1).toLowerCase()}.`, act.addSalary)
          : lead(`${money(S.daily)} CHF al giorno`, `fino al ${longDate(S.next)}.`),
    S.due.length ? h('div', {}, S.due.map((d) => h('button', { type: 'button', class: 'move small', onclick: () => act.showDue(d.key) },
      h('span', {}, `${d.items.length === 1 ? 'Una spesa fissa' : `${d.items.length} spese fisse`} da confermare${d.key === S.current ? '' : ` di ${label(d.key).toLowerCase()}`}`), h('span', { class: 'dim', 'aria-hidden': 'true' }, '›')))) : null,
    h('section', {}, h('div', { class: 'row small' }, h('h2', { class: 'small' }, 'Categorie'), button('Budget', () => act.go('budget'), { class: 'text phone' })),
      h('div', { class: 'cats' }, S.cats.map((c) => h('button', { type: 'button', class: `cat${sel && sel !== c ? ' off' : ''}`, 'aria-pressed': String(sel === c), onclick: () => act.select(c.name) },
        h('span', { class: 'row' }, h('span', { class: 'who' }, badge(c.name), c.name), h('span', { class: 'small dim' }, h('b', {}, money(c.budget ? c.left : c.spent)), c.budget ? ` di ${money(c.budget)} CHF` : ' CHF')),
        bar(c.budget ? c.spent / c.budget : 0, c.spent > c.budget))))),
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
    h('header', { class: 'keep' }, h('h1', {}, 'Movimenti'), h('div', { class: 'row', style: { gap: '4px' } }, step(-1, '‹', 'Mese precedente'), h('span', { class: 'small' }, label(key)), step(1, '›', 'Mese successivo'))),
    h('div', { class: 'scroller' }, filters.map((n) => pill(n, ui.filter === n, () => act.filter(n)))),
    one ? h('p', { class: 'small dim' }, rows.length ? `${money(t.spent)} CHF in ${rows.length === 1 ? 'una spesa' : `${rows.length} spese, in media ${money(t.spent / rows.length)}`}` : '0 CHF')
      : h('p', { class: 'small dim' }, ui.filter === 'Entrate' ? `${money(t.income)} CHF entrati` : ui.filter === 'Fisse' ? `${money(t.fixed)} CHF di fisse`
      : `${money(t.spent)} CHF spesi${t.fixed ? `, più ${money(t.fixed)} CHF di fisse` : ''}`),
    due ? h('section', { class: 'due' }, h('div', { class: 'day small dim' }, h('h2', { class: 'small' }, 'Fisse da confermare'), h('span', {}, chf(sum(due.items.map((c) => c.budget))))),
      due.items.map((c) => h('div', { class: 'move' },
        h('button', { type: 'button', 'aria-label': `Cambia o salta ${c.nome}`, onclick: () => act.editFixed(c, due) }, badge(c.nome), h('span', {}, c.nome, h('small', {}, 'Cambia o salta')), h('span', {}, c.budget ? chf(c.budget) : '')),
        button('Pagata', () => act.payFixed(c, due), { class: 'chip', 'aria-label': `Pagata ${c.nome}` })))) : null,
    // Dentro una categoria il nome si sa già: al suo posto il giorno, scritto una volta sola. Con più spese, accanto c'è il totale del giorno.
    one ? h('div', { class: 'plainlist' }, days.map((d) => {
      const list = rows.filter((m) => m.data === d).sort(newest), many = list.length > 1, name = dayLabel(d, now);
      return [many ? h('div', { class: 'daysum' }, h('span', {}, name), h('span', {}, chf(totals(list).spent))) : null,
        list.map((m) => [h('button', { type: 'button', class: `move${many ? ' same' : ''}`, 'aria-label': `${name}, ${m.commento ? `${m.commento}, ` : ''}${money(m.importo)} franchi`, ...opens(m, ui, act) },
          many ? null : h('span', { class: 'when' }, name), h('span', { class: 'dim' }, m.commento), h('span', {}, chf(m.importo))), noteBox(m, ui, act)])];
    }).flat(3), rows.length ? null : h('p', { class: 'dim', style: { padding: '24px 0' } }, 'Nessun movimento qui.'))
    : h('div', {}, days.map((d) => {
      const list = rows.filter((m) => m.data === d).sort(newest), day = totals(list), spent = sum([day.spent, day.fixed]);
      return [h('div', { class: 'day small dim' }, h('span', {}, dayLabel(d, now)), h('span', {}, spent ? chf(spent) : '')),
        list.map((m) => [h('button', { type: 'button', class: 'move', ...opens(m, ui, act) }, badge(m.categoria), h('span', {}, m.categoria, m.commento ? h('small', {}, m.commento) : null),
          h('span', { class: m.tipo === 'entrata' ? 'in' : m.importo ? '' : 'dim' }, m.importo ? [m.tipo === 'entrata' ? '+' : '', chf(m.importo)].flat() : 'Saltata')), noteBox(m, ui, act)])];
    }).flat(3), rows.length || due ? null : h('p', { class: 'dim', style: { padding: '24px 0' } }, 'Nessun movimento qui.')),
  ];
}

export function andamento(S, ui, act) {
  const gap = Math.round(S.forecast - S.planned), bars = [...S.closed.slice(-5).map((p) => ({ key: p.key, v: p.saved })), { key: S.current, v: S.forecast, next: true }];
  const parts = [['Fisse', S.fixed], ['Spese', S.spent], ['Restano', S.saved]];
  const top = Math.max(1, ...bars.map((b) => b.v)), chosen = bars.find((b) => b.key === ui.bar) ?? bars.at(-1);
  return [
    title('Andamento', button('Storico', () => act.go('storico'), { class: 'text' })),
    !S.income ? lead('Registra lo stipendio', 'per vedere quanto metti da parte.', act.addSalary)
      : h('div', { class: 'hero' }, h('span', { class: 'small dim' }, `${S.early ? 'Se rispetti il budget' : 'Di questo passo'} metti da parte`), big(Math.round(S.forecast)),
        h('p', { class: 'small dim' }, S.early ? 'Tra qualche giorno vedrai la stima sul tuo ritmo' : !S.budget ? 'Imposta il budget per avere un confronto' : !gap ? 'In linea con il budget' : `${money(Math.abs(gap))} CHF in ${gap < 0 ? 'meno' : 'più'} del previsto`)),
    h('section', {}, h('div', { class: 'row' }, h('h2', {}, 'Spese giorno per giorno'), h('span', { class: 'small dim' }, 'senza le fisse')), spendChart(S.chart(S.current))),
    h('section', { class: 'split' }, h('div', { class: 'row' }, h('h2', {}, 'Dove vanno le entrate'), h('span', { class: 'small dim' }, `${money(S.income)} CHF`)), h('div', { class: 'parts', 'aria-hidden': 'true' }, parts.filter(([, v]) => v > 0).map(([n, v]) => h('i', { class: n.toLowerCase(), style: { flexGrow: String(v) } }))),
      h('div', { class: 'keys3' }, parts.map(([n, v]) => h('div', { class: n.toLowerCase() }, h('span', { class: 'small dim' }, n), h('div', { class: 'value' }, money(v)), S.income ? h('span', { class: 'small dim' }, `${Math.round(v / S.income * 100)}%`) : null)))),
    S.closed.length ? h('section', {}, h('h2', {}, 'Risparmio degli ultimi mesi'), h('p', { class: 'small dim' }, `${label(chosen.key)}: ${money(Math.round(chosen.v))} CHF${chosen.next ? ', previsione' : ''}`),
      h('div', { class: 'bars' }, bars.map((b) => h('button', { type: 'button', class: b.next ? 'next' : '', 'aria-pressed': String(b === chosen), 'aria-label': `${label(b.key)} ${money(Math.round(b.v))} franchi`, onclick: () => act.bar(b.key) },
        h('i', { style: { height: `${Math.max(2, Math.round(b.v / top * 104))}px` } }), periodName(b.key).slice(0, 3).toLowerCase())))) : null,
  ];
}

export function storico(S, ui, act) {
  const years = [...new Set(S.closed.map((p) => periodYear(p.key)))].sort().reverse(), year = years.includes(ui.year) ? ui.year : years[0];
  const list = S.closed.filter((p) => periodYear(p.key) === year).reverse(), top = Math.max(1, ...list.map((p) => p.saved));
  const head = title('Storico', button('Chiudi', () => act.go('andamento'), { class: 'text' }));
  if (!years.length) return [head, lead('Ancora nessun mese chiuso.', 'Compariranno qui, uno dopo l’altro.')];
  return [head,
    h('div', { class: 'row', style: { justifyContent: 'start', gap: '24px' } }, years.map((y) => button(String(y), () => act.year(y), { class: 'text', 'aria-pressed': String(y === year) }))),
    h('div', {}, h('span', { class: 'small dim' }, `Messi da parte nel ${year}`), big(sum(list.map((p) => p.saved))),
      h('span', { class: 'small dim' }, `Entrate ${money(sum(list.map((p) => p.income)))}, uscite ${money(sum(list.map((p) => p.spent + p.fixed)))}`)),
    h('div', { class: 'months' }, list.map((p) => h('div', {}, h('button', { type: 'button', class: 'cat', 'aria-expanded': String(ui.open === p.key), onclick: () => act.open(p.key) },
      h('span', { class: 'row' }, h('span', {}, periodName(p.key)), h('b', {}, chf(p.saved))),
      ui.open === p.key ? h('span', { class: 'row small dim', style: { minHeight: '32px' } }, h('span', {}, `Entrate ${money(p.income)}`), h('span', {}, `Uscite ${money(sum([p.spent, p.fixed]))}`)) : null, bar(p.saved / top)), ui.open === p.key && p.spent ? spendChart(S.chart(p.key)) : null))),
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

export function budget(S, ui, act, categories) {
  const group = (tipo, name, note) => {
    const list = [...categories, ui.draft].filter((c) => c?.tipo === tipo);
    return h('section', { class: 'section' }, h('div', { class: 'row' }, h('h2', {}, name), h('span', { class: 'small dim' }, `${money(sum(list.map((c) => c.budget)))} CHF al mese`)),
      list.map((c) => h('div', { class: 'line' },
        h('input', { type: 'text', 'data-key': `${c.id}-nome`, value: c.nome, maxlength: '40', placeholder: 'Nome', autocomplete: 'off', 'aria-label': 'Nome', onchange: (e) => act.rename(c, e.target.value) }),
        h('input', { class: 'amount', type: 'text', inputmode: 'decimal', 'data-key': `${c.id}-budget`, value: c.budget ? (Number.isInteger(c.budget) ? String(c.budget) : c.budget.toFixed(2)) : '', placeholder: '0', autocomplete: 'off', 'aria-label': `Importo di ${c.nome || 'nuova voce'}`, onfocus: (e) => e.target.select(), onchange: (e) => act.amount(c, e.target.value) }),
        button('×', () => act.removeCategory(c), { 'aria-label': `Elimina ${c.nome || 'nuova voce'}` }))),
      button('Aggiungi', () => act.addCategory(tipo), { class: 'plain dim' }), note ? h('p', { class: 'small dim' }, note) : null);
  };
  return [
    title('Budget', button('Fatto', () => act.go(''), { class: 'text on' })),
    h('div', { class: 'columns' }, group('variabile', 'Categorie'), group('fissa', 'Spese fisse', 'L’importo previsto. Ogni mese le confermi in Movimenti quando le paghi.')),
    h('section', { class: 'section' }, h('div', { class: 'row' }, h('h2', {}, 'I tuoi dati'), act.syncButton()),
      ui.sheetUrl ? h('a', { href: ui.sheetUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Apri il foglio Google') : null,
      importBox(ui.plan, act),
      button(ui.leaving ? 'Tocca ancora per confermare' : 'Esci da questo dispositivo', act.leave, { class: 'plain' }),
      ui.leaving ? h('p', { class: 'small dim' }, ui.pending ? `Attenzione: ${ui.pending} modifiche non ancora inviate andranno perse.` : 'I dati vengono tolti da qui e restano nel foglio.') : null),
  ];
}
