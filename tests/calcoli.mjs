// Uso: node tests/calcoli.mjs
import assert from 'node:assert/strict';
import * as c from '../js/calc.js';
import { radii, spiral } from '../js/orbs.js';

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
eq([s.spent, s.income, s.fixed, s.saved], [845, 5000, 1400, 2755]);
assert.ok(['budget', 'left', 'daily', 'planned'].every((k) => !(k in s)), 'nessun budget totale: valgono solo quelli delle categorie');
eq(s.projection, 1347);
eq(s.cats.map((x) => x.left), [180, 190, 815]);
eq(s.closed.map((x) => [x.key, x.spent]), [[K(2026, 12), 99]]);
eq(s.byPeriod.get(s.current).length, 4);
// Spese giorno per giorno: cresce o resta piatta, e l'ultimo giorno è uguale al totale speso
let ch = s.chart(s.current);
eq([ch.days.length, ch.length, ch.end], [15, 40, '2027-01-24']);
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
eq([s.fixed, s.saved, s.spent, s.cats.map((x) => x.left), s.due.length], [1500.5, 2654.5, 845, [180, 190, 815], 1], 'non toccano il budget delle categorie');
s = c.summarize([...rows, fix('2026-12-28', 1450.5), fix('2026-12-28', 0, 'Telefono')], cats, '2026-12-30');
eq([s.fixed, s.due], [1450.5, []]);
// Mese nuovo: gennaio tiene i suoi importi anche se poi cambia il previsto, e ricorda la fissa dimenticata
s = c.summarize([...rows, fix('2026-12-28', 1450.5), pay('2027-01-25')], cats.map((x) => ({ ...x, budget: x.budget * 2 })), '2027-01-26');
eq([s.fixed, s.closed.at(-1).fixed, s.closed.at(-1).saved, s.closed[0].fixed], [2900, 1550.5, 2604.5, 0], 'la fissa dimenticata resta contata finché si può confermare');
eq(s.due.map((d) => [d.key, d.date, d.items.map((x) => x.nome)]), [[K(2027, 1), '2027-01-24', ['Telefono']], [K(2027, 2), '2027-01-26', ['Affitto', 'Telefono']]]);
cats.pop();
// Totale dell'anno: mesi chiusi più quello in corso con la cifra di adesso. Un mese in perdita lo fa scendere.
const sv = [[K(2026, 12), 50], [K(2027, 1), 1000.1], [K(2027, 2), -300.2], [K(2027, 3), 200.3]].map(([key, saved]) => ({ key, saved }));
let y = c.savings(sv, 2027); eq([y.total, y.months.map((m) => m.total)], [900.2, [1000.1, 699.9, 900.2]]);
eq(c.savings(sv, 2026).total, 50); eq(c.savings([], 2027), { year: 2027, total: 0, months: [] });
// La cifra segue le spese, e al nuovo stipendio si blocca: stesso valore prima e dopo, con le fisse confermate o no
for (const extra of [[], [fix('2026-12-28', 1450.5)]]) {
  const jan = [...rows, ...extra], a = c.summarize(jan, cats, '2027-01-24'), b = c.summarize([...jan, out('2027-01-24', 55.5)], cats, '2027-01-24');
  eq([a.months.at(-1).now, a.months.at(-1).saved, c.sum([a.saved, -b.saved])], [true, a.saved, 55.5]);
  const feb = c.summarize([...jan, out('2027-01-24', 55.5), pay('2027-01-25', 4000), out('2027-01-26', 100)], cats, '2027-01-26'); y = c.savings(feb.months, 2027);
  eq([y.months[0].saved, y.months[0].now, y.total], [b.saved, undefined, c.sum([b.saved, 4000, -100, -1400])]);
}
s = c.summarize([...rows, pay('2027-01-25', 4000), out('2027-01-26', 100)], cats, '2027-02-10');
eq([s.pace('Spesa'), s.usual('Spesa'), s.usual('Auto')], [Math.round(100 / 17 * 31), 120, 210]);
s = c.summarize([pay('2026-12-29')], cats, '2026-12-30'); eq([s.pace('Spesa'), s.usual('Spesa'), s.projection], [null, null, null], 'nei primi giorni nessun ritmo');
eq(c.summarize([out('2026-12-30', 5)], cats, '2026-12-30').months, [], 'senza stipendio il mese non entra nel totale');
// Categoria tolta ma usata, budget superato, stipendio in ritardo
s = c.summarize([pay('2026-12-16'), out('2026-12-20', 50.1, 'Vecchia'), out('2026-12-21', 50.2, 'Vecchia')], [cats[0]], '2027-01-27');
eq([s.cats[1], s.cats[0].left, s.daysLeft], [{ name: 'Vecchia', budget: 0, spent: 100.3, left: -100.3, moves: 2 }, 300, -2], 'le altre spese non toccano il budget di Spesa');
eq(c.summarize([out('2026-12-30', 500)], [cats[0]], '2026-12-30').cats[0].left, -200);

// Ordine delle categorie: quello scelto, le sconosciute prima di Extra
eq(c.inOrder(['Extra', 'Barca', 'Salute', 'Regali', 'Attività generali', 'Cibo lavoro', 'cibo fuori', 'Macchina', 'Spesa'].map((nome) => ({ nome }))).map((x) => x.nome), ['Spesa', 'Macchina', 'cibo fuori', 'Cibo lavoro', 'Attività generali', 'Regali', 'Salute', 'Barca', 'Extra']);

// Importi e date
eq(c.sum([0.1, 0.2]), 0.3);
eq([0, 5, 9.5, 1185, 1234567.891, -3.2, -0.001].map(c.money), ['0', '5', '9.50', '1’185', '1’234’567.89', '−3.20', '0']);
eq([12, '12,50', '1’200.5', "1'000"].map(c.parseAmount), [12, 12.5, 1200.5, 1000]);
assert.ok(['', 'abc', null, NaN, '1.2.3'].every((x) => Number.isNaN(c.parseAmount(x))));
eq(['2026-02-28', '2026-02-30', '30/12/2026', ''].map(c.isDate), [true, false, false, false]);
eq([c.dayLabel('2026-12-30', '2026-12-30'), c.dayLabel('2026-12-29', '2026-12-30'), c.dayLabel('2026-12-24', '2026-12-30')], ['Oggi', 'Ieri', 'gio 24 dic']);
// Sfere: in ordine attorno alla prima, senza toccarsi né uscire, su ogni schermo
for (const [w, h] of [[320, 370], [393, 451], [820, 504]]) for (const v of [[917, 272, 166, 125, 78, 49, 45, 30, 28], [0, 1571, 166, 125, 78, 0, 0, 0, 0], [1710, 0, 0, 0, 0, 0, 0, 0, 0]]) {
  let r, s; for (let fill = 1.3; fill > 0.2 && s?.over !== 0; fill -= 0.05) { r = radii(v, w, h, true, fill); s = spiral(r, w, h); }
  assert.equal(s.over, 0); s.spots.forEach((a, i) => s.spots.slice(0, i).forEach((b, j) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > r[i] + r[j] + 12)));
}
console.log('ok  calcoli');
