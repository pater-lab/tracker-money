// Legge un file di movimenti (JSON) e decide cosa aggiungere. Il file resta sul dispositivo: va solo nel foglio privato.
// { "categorie": [{ nome, tipo, budget }], "movimenti": [{ id, data, tipo, categoria, importo, commento }] }
import { DEFAULT_CATEGORIES, SALARY } from './config.js';
import { isDate, parseAmount, periodOpenedBy } from './calc.js';

const low = (s) => s.toLowerCase(), isSalary = (m) => m.tipo === 'entrata' && m.categoria === SALARY;

export function readFile(text) {
  let file; try { file = JSON.parse(text); } catch { file = null; }
  const str = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');
  const movimenti = file?.movimenti?.map?.((m) => ({ id: str(m.id), data: str(m.data), tipo: str(m.tipo), categoria: str(m.categoria), importo: parseAmount(m.importo), commento: str(m.commento) }));
  const categorie = (file?.categorie ?? []).map?.((c) => ({ nome: str(c.nome), tipo: c.tipo === 'fissa' ? 'fissa' : 'variabile', budget: parseAmount(c.budget ?? 0) }));
  const good = movimenti?.length && categorie && categorie.every((c) => c.nome && c.budget >= 0)
    && movimenti.every((m) => m.id && isDate(m.data) && m.importo > 0 && m.categoria && ['uscita', 'entrata', 'fissa'].includes(m.tipo));
  if (!good) throw new Error('Questo file non è un import valido.');
  return { movimenti, categorie };
}

// state: { movimenti, categorie } per id, comprese le righe eliminate. Restituisce solo le righe da salvare.
export function planImport(file, state) {
  const alive = (t) => Object.values(state[t]).filter((r) => !r.eliminato), present = alive('movimenti');
  const movimenti = []; let skipped = 0, salary = null;
  const twins = [...present];
  for (const m of file.movimenti) {
    if (state.movimenti[m.id]) { skipped++; continue; }              // già importato: non si tocca, anche se poi cambiato o eliminato
    const i = twins.findIndex((p) => p.tipo === m.tipo && p.data === m.data && p.importo === m.importo);
    if (i >= 0) { twins.splice(i, 1); skipped++; continue; }         // già scritto a mano
    const old = isSalary(m) && present.find((p) => isSalary(p) && periodOpenedBy(p.data) === periodOpenedBy(m.data));
    if (old) { salary = old; movimenti.push({ ...old, data: m.data, importo: m.importo, commento: old.commento || m.commento }); } // uno stipendio solo per mese
    else movimenti.push(m);
  }
  const cats = alive('categorie'), categorie = [], wanted = new Set(file.categorie.map((c) => low(c.nome)));
  for (const c of file.categorie) {
    const mine = cats.find((x) => low(x.nome) === low(c.nome));
    if (!mine) categorie.push({ id: crypto.randomUUID(), ...c });
    else if (!mine.budget && c.budget && mine.tipo === c.tipo) categorie.push({ ...mine, budget: c.budget });
  }
  // Le categorie di partenza mai usate lasciano il posto a quelle del file.
  const used = new Set([...present, ...movimenti].map((m) => m.categoria));
  const removed = wanted.size ? cats.filter((c) => DEFAULT_CATEGORIES.includes(c.nome) && !wanted.has(low(c.nome)) && !c.budget && !used.has(c.nome)) : [];
  categorie.push(...removed.map((c) => ({ ...c, eliminato: true })));
  return { movimenti, categorie, skipped, salary, removed: removed.length };
}
