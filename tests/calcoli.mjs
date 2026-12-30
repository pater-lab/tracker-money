// Uso: node tests/calcoli.mjs
import assert from 'node:assert/strict';
import * as c from '../js/calc.js';

const eq = assert.deepEqual, K = (y, m) => y * 12 + m - 1;
const out = (data, importo, categoria = 'Spesa') => ({ data, importo, categoria, tipo: 'uscita' });
const pay = (data, importo = 5000) => ({ data, importo, categoria: 'Stipendio', tipo: 'entrata' });

// Giorno di paga: 25, o il venerdì prima
eq([c.payday(K(2026, 12)), c.payday(K(2027, 1)), c.payday(K(2026, 7)), c.payday(K(2026, 10))], ['2026-12-25', '2027-01-25', '2026-07-24', '2026-10-23']);

// Il periodo parte dal giorno dello stipendio e prende il nome del mese dopo
let p = c.makePeriods([pay('2026-12-16'), pay('2027-01-23'), pay('2027-02-25')]);
eq(['2026-12-15', '2026-12-16', '2027-01-22', '2027-01-23', '2027-02-24', '2027-02-25'].map(p.periodOf),
  [K(2026, 12), K(2027, 1), K(2027, 1), K(2027, 2), K(2027, 2), K(2027, 3)]);
eq(c.periodName(K(2027, 1)) + c.periodYear(K(2027, 1)), 'Gennaio2027');
eq(c.periodName(K(2026, 12)) + c.periodYear(K(2026, 12)), 'Dicembre2026');

// Stipendio non ancora registrato: il mese resta aperto, anche a lungo
eq([p.periodOf('2027-03-26'), p.periodOf('2027-06-01')], [K(2027, 3), K(2027, 3)]);
// Mese dimenticato in mezzo: vale il giorno previsto
p = c.makePeriods([pay('2026-12-16'), pay('2027-02-25')]);
eq([p.periodOf('2027-01-24'), p.periodOf('2027-01-25')], [K(2027, 1), K(2027, 2)]);
// Nessuno stipendio: date previste. Tredicesima nello stesso mese: conta il primo. Ritardo a inizio mese.
eq(c.makePeriods([]).periodOf('2026-12-30'), K(2027, 1));
eq(c.makePeriods([pay('2026-12-16'), pay('2026-12-22')]).startOf(K(2027, 1)), '2026-12-16');
eq(c.makePeriods([pay('2027-02-01')]).periodOf('2027-02-05'), K(2027, 2));

// Riepilogo, stessi numeri del design approvato
const cats = [['Spesa', 300], ['Auto', 400], ['Fuori', 1330]].map(([nome, budget]) => ({ nome, budget, tipo: 'variabile' }));
cats.push({ nome: 'Affitto', budget: 1400, tipo: 'fissa' });
const rows = [pay('2026-12-16'), out('2026-12-17', 120), out('2026-12-23', 210, 'Auto'), out('2026-12-30', 515, 'Fuori'), out('2026-12-10', 99)];
let s = c.summarize(rows, cats, '2026-12-30');
eq([s.start, s.next, s.elapsed, s.length, s.daysLeft], ['2026-12-16', '2027-01-25', 15, 40, 26]);
eq([s.budget, s.spent, s.left, s.daily, s.income, s.fixed, s.saved], [2030, 845, 1185, 45.57, 5000, 1400, 2755]);
eq([Math.round(s.forecast), s.planned, s.early], [1347, 1570, false]);
eq(s.cats.map((x) => x.left), [180, 190, 815]);
eq(s.closed.map((x) => [x.key, x.spent]), [[K(2026, 12), 99]]);
eq(s.byPeriod.get(s.current).length, 4);
// Spese giorno per giorno: cresce o resta piatta, e l'ultimo giorno è uguale al totale speso
let ch = s.chart(s.current);
eq([ch.days.length, ch.length, ch.end, ch.budget], [15, 40, '2027-01-24', 2030]);
eq(ch.days.filter((d) => ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-23', '2026-12-30'].includes(d.date)).map((d) => d.total), [0, 120, 120, 330, 845]);
assert.ok(ch.days.every((d, i) => !i || d.total >= ch.days[i - 1].total) && ch.days.at(-1).total === s.spent);
ch = s.chart(K(2026, 12)); // mese chiuso: fino al giorno prima dello stipendio dopo
eq([ch.days[0].date, ch.end, ch.days.length === ch.length, ch.days.at(-1).total], ['2026-11-25', '2026-12-15', true, 99]);
ch = c.summarize([pay('2026-12-16')], [], '2027-01-27').chart(K(2027, 1)); eq([ch.end, ch.length, ch.days.at(-1).total], ['2027-01-27', 43, 0]); // stipendio in ritardo
ch = c.summarize([pay('2026-12-30')], [], '2026-12-30').chart(K(2027, 1)); eq([ch.days.length, ch.length], [1, 26]);
// Fisse: finché non sono confermate conta il previsto, poi l'importo vero. Saltata vale zero.
const fix = (data, importo, categoria = 'Affitto') => ({ data, importo, categoria, tipo: 'fissa' });
eq(s.due.map((d) => [d.key, d.date, d.items.map((x) => x.nome)]), [[K(2027, 1), '2026-12-30', ['Affitto']]]);
cats.push({ nome: 'Telefono', budget: 50, tipo: 'fissa' });
s = c.summarize([...rows, fix('2026-12-28', 1450.5)], cats, '2026-12-30');
eq([s.fixed, s.saved, s.spent, s.left, s.due.length], [1500.5, 2654.5, 845, 1185, 1], 'non toccano il budget delle categorie');
s = c.summarize([...rows, fix('2026-12-28', 1450.5), fix('2026-12-28', 0, 'Telefono')], cats, '2026-12-30');
eq([s.fixed, s.due], [1450.5, []]);
// Mese nuovo: gennaio tiene i suoi importi anche se poi cambia il previsto, e ricorda la fissa dimenticata
s = c.summarize([...rows, fix('2026-12-28', 1450.5), pay('2027-01-25')], cats.map((x) => ({ ...x, budget: x.budget * 2 })), '2027-01-26');
eq([s.fixed, s.closed.at(-1).fixed, s.closed.at(-1).saved, s.closed[0].fixed], [2900, 1450.5, 2704.5, 0]);
eq(s.due.map((d) => [d.key, d.date, d.items.map((x) => x.nome)]), [[K(2027, 1), '2027-01-24', ['Telefono']], [K(2027, 2), '2027-01-26', ['Affitto', 'Telefono']]]);
cats.pop();
// Totale dell'anno: si sommano solo i mesi chiusi; quello in corso entra come previsione. Un mese in perdita lo fa scendere.
const sv = [[K(2026, 12), 50], [K(2027, 1), 1000.1], [K(2027, 2), -300.2], [K(2027, 3), 200.3]].map(([key, saved]) => ({ key, saved }));
let y = c.savings(sv, 2027, { key: K(2027, 4), saved: 600 });
eq([y.total, y.months.map((m) => m.total), y.months.at(-1).next], [900.2, [1000.1, 699.9, 900.2, 1500.2], true]);
y = c.savings(sv, 2026, { key: K(2027, 4), saved: 600 }); eq([y.total, y.months.length], [50, 1], 'la previsione resta nel suo anno');
eq(c.savings([], 2027), { year: 2027, total: 0, months: [] });
s = c.summarize([...rows, fix('2026-12-28', 1450.5), pay('2027-01-25', 4000), out('2027-01-26', 100)], cats, '2027-02-10');
y = c.savings(s.closed, 2027, s.expected); eq([y.total, y.total], [s.closed.at(-1).saved, 2704.5]); eq(y.months.at(-1).saved, Math.round(s.forecast));
eq([s.pace('Spesa'), s.usual('Spesa'), s.usual('Auto')], [Math.round(100 / 17 * 31), 120, 210]);
s = c.summarize([pay('2026-12-29')], cats.map((x) => ({ ...x, budget: 0 })), '2026-12-30'); eq([s.expected, s.pace('Spesa'), s.usual('Spesa')], [null, null, null], 'primi giorni senza budget: nessuna previsione');
eq(c.summarize([out('2026-12-30', 5)], cats, '2026-12-30').expected, null, 'senza stipendio nessuna previsione');
// Categoria tolta ma usata, budget superato, stipendio in ritardo
s = c.summarize([pay('2026-12-16'), out('2026-12-20', 50.1, 'Vecchia'), out('2026-12-21', 50.2, 'Vecchia')], [cats[0]], '2027-01-27');
eq([s.cats[1], s.left, s.daysLeft], [{ name: 'Vecchia', budget: 0, spent: 100.3, left: -100.3, moves: 2 }, 199.7, -2]);
eq(s.daily, 199.7);
eq(c.summarize([out('2026-12-30', 500)], [cats[0]], '2026-12-30').daily, 0);
eq(c.summarize([pay('2026-12-29')], cats, '2026-12-30').early, true);

// Ordine delle categorie: quello scelto, le sconosciute prima di Extra
eq(c.inOrder(['Extra', 'Barca', 'Salute', 'Regali', 'Attività generali', 'Cibo lavoro', 'cibo fuori', 'Macchina', 'Spesa'].map((nome) => ({ nome }))).map((x) => x.nome), ['Spesa', 'Macchina', 'cibo fuori', 'Cibo lavoro', 'Attività generali', 'Regali', 'Salute', 'Barca', 'Extra']);

// Importi e date
eq(c.sum([0.1, 0.2]), 0.3);
eq([0, 5, 9.5, 1185, 1234567.891, -3.2, -0.001].map(c.money), ['0', '5', '9.50', '1’185', '1’234’567.89', '−3.20', '0']);
eq([12, '12,50', '1’200.5', "1'000"].map(c.parseAmount), [12, 12.5, 1200.5, 1000]);
assert.ok(['', 'abc', null, NaN, '1.2.3'].every((x) => Number.isNaN(c.parseAmount(x))));
eq(['2026-02-28', '2026-02-30', '30/12/2026', ''].map(c.isDate), [true, false, false, false]);
eq([c.dayLabel('2026-12-30', '2026-12-30'), c.dayLabel('2026-12-29', '2026-12-30'), c.dayLabel('2026-12-24', '2026-12-30')], ['Oggi', 'Ieri', 'gio 24 dic']);
console.log('ok  calcoli');
