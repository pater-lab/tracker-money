// Lettura e scrittura del foglio privato. Qui non si decide nulla: le regole sono in sync.js.
import { getToken, forgetToken } from './auth.js';
import { SHEET_TITLE, APP_TAG } from './config.js';
import { dayNumber, fromDayNumber, isDate, parseAmount } from './calc.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const EPOCH = 25569; // i fogli contano i giorni dal 30/12/1899

export const TABLES = {
  movimenti: { gid: 101, title: 'Movimenti', columns: ['data', 'tipo', 'categoria', 'importo', 'commento', 'id', 'modificato', 'eliminato'] },
  categorie: { gid: 102, title: 'Categorie', columns: ['nome', 'tipo', 'budget', 'id', 'modificato', 'eliminato'] },
};

async function api(url, method = 'GET', body) {
  const auth = await getToken();
  const res = await fetch(url, {
    method, cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${auth}`, ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  }).catch(() => { throw new Error('Connessione assente.'); });
  if (res.ok) return res.json();
  if (res.status === 401) { forgetToken(); throw new Error('Accesso scaduto.'); }
  const { error } = await res.json().catch(() => ({}));
  throw Object.assign(new Error(`Errore Google ${res.status}: ${error?.message ?? 'riprova'}`), { status: res.status });
}

export async function accountEmail() {
  return (await api(`${DRIVE}/about?fields=user(emailAddress)`)).user?.emailAddress ?? null;
}

// Ritrova il foglio dell'app da qualsiasi dispositivo, anche se è stato rinominato. null se non c'è.
export async function findSheet() {
  const q = `appProperties has { key='app' and value='${APP_TAG}' } and trashed=false`;
  const { files } = await api(`${DRIVE}/files?${new URLSearchParams({ q, orderBy: 'createdTime', pageSize: '1', fields: 'files(id)' })}`);
  return files[0]?.id ?? null;
}
export async function createSheet() {
  return (await api(`${DRIVE}/files?fields=id`, 'POST', {
    name: SHEET_TITLE, mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { app: APP_TAG },
  })).id;
}

// Crea le schede mancanti. Restituisce i nomi attuali: rinominarle non rompe nulla.
export async function prepareTabs(sheetId) {
  const { sheets } = await api(`${SHEETS}/${sheetId}?fields=sheets.properties(sheetId,title)`);
  const titles = new Map(sheets.map((s) => [s.properties.sheetId, s.properties.title]));
  const missing = Object.values(TABLES).filter((t) => !titles.has(t.gid));
  if (missing.length) {
    const format = (t, column, numberFormat) => ({ repeatCell: {
      range: { sheetId: t.gid, startRowIndex: 1, startColumnIndex: t.columns.indexOf(column), endColumnIndex: t.columns.indexOf(column) + 1 },
      cell: { userEnteredFormat: { numberFormat } }, fields: 'userEnteredFormat.numberFormat' } });
    const requests = missing.flatMap((t) => [
      { addSheet: { properties: { sheetId: t.gid, title: t.title, gridProperties: { rowCount: 1000, columnCount: t.columns.length, frozenRowCount: 1 } } } },
      { updateCells: { start: { sheetId: t.gid, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue,userEnteredFormat.textFormat',
        rows: [{ values: t.columns.map((c) => ({ userEnteredValue: { stringValue: c }, userEnteredFormat: { textFormat: { bold: true } } })) }] } },
      ...(t === TABLES.movimenti ? [format(t, 'data', DATE), format(t, 'importo', AMOUNT)] : [format(t, 'budget', AMOUNT)]),
    ]);
    // Solo nel foglio appena creato: via la scheda vuota iniziale.
    if (missing.length === Object.keys(TABLES).length && sheets.length === 1) requests.push({ deleteSheet: { sheetId: sheets[0].properties.sheetId } });
    await api(`${SHEETS}/${sheetId}:batchUpdate`, 'POST', { requests });
    missing.forEach((t) => titles.set(t.gid, t.title));
  }
  return Object.fromEntries(Object.entries(TABLES).map(([name, t]) => [name, titles.get(t.gid)]));
}
const DATE = { type: 'DATE', pattern: 'yyyy-mm-dd' }, AMOUNT = { type: 'NUMBER', pattern: '#,##0.00' };

const text = (v) => String(v ?? '').trim();
const truthy = (v) => v === true || !['', 'no', 'false', '0'].includes(text(v).toLowerCase());
function readDate(v) {
  if (typeof v === 'number') return fromDayNumber(Math.floor(v) - EPOCH);
  const s = text(v), it = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  return it ? `${it[3]}-${it[2].padStart(2, '0')}-${it[1].padStart(2, '0')}` : s;
}
const parse = {
  movimenti: (c) => ({ data: readDate(c.data), tipo: ['entrata', 'fissa'].find((t) => t === text(c.tipo).toLowerCase()) ?? 'uscita', categoria: text(c.categoria) || 'Extra', importo: parseAmount(c.importo), commento: text(c.commento) }),
  categorie: (c) => ({ nome: text(c.nome), tipo: text(c.tipo).toLowerCase() === 'fissa' ? 'fissa' : 'variabile', budget: parseAmount(c.budget || 0) }),
};
const valid = {
  movimenti: (r) => isDate(r.data) && (r.importo > 0 || (r.tipo === 'fissa' && r.importo === 0)), // fissa a zero: saltata quel mese
  categorie: (r) => r.nome !== '' && r.budget >= 0,
};

// Legge tutto. Ogni riga porta la sua posizione, per poterla aggiornare.
export async function readTables(sheetId, titles) {
  const names = Object.keys(TABLES);
  const params = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' });
  names.forEach((n) => params.append('ranges', `'${titles[n].replaceAll("'", "''")}'`));
  const { valueRanges } = await api(`${SHEETS}/${sheetId}/values:batchGet?${params}`);
  const result = { unreadable: 0 };
  names.forEach((name, i) => {
    const { columns, title } = TABLES[name], [head = [], ...body] = valueRanges[i].values ?? [];
    if (columns.some((c, j) => text(head[j]).toLowerCase() !== c)) {
      throw new Error(`Nel foglio le colonne di "${title}" sono cambiate. Rimettile così: ${columns.join(', ')}.`);
    }
    result[name] = [];
    body.forEach((values, j) => {
      if (values.every((v) => text(v) === '')) return;
      const cells = Object.fromEntries(columns.map((c, k) => [c, values[k]]));
      const row = { id: text(cells.id), ...parse[name](cells), modificato: text(cells.modificato), eliminato: truthy(cells.eliminato) };
      if (valid[name](row)) result[name].push({ index: j + 1, row });
      else if (!row.eliminato) result.unreadable++;
    });
  });
  return result;
}

// Scrive in un colpo solo: o tutto o niente. I testi restano testi, "=..." non diventa una formula.
const cell = (column, v) => (column === 'data' ? { userEnteredValue: { numberValue: dayNumber(v) + EPOCH }, userEnteredFormat: { numberFormat: DATE } }
  : column === 'importo' || column === 'budget' ? { userEnteredValue: { numberValue: v }, userEnteredFormat: { numberFormat: AMOUNT } }
    : { userEnteredValue: { stringValue: column === 'eliminato' ? (v ? 'sì' : '') : String(v ?? '') } });
export async function writeRows(sheetId, changes) {
  const requests = [];
  for (const [name, { gid, columns }] of Object.entries(TABLES)) {
    const cells = (row) => ({ values: columns.map((c) => cell(c, row[c])) });
    const { updates, additions } = changes[name], fields = 'userEnteredValue,userEnteredFormat.numberFormat';
    updates.forEach(({ index, row }) => requests.push({ updateCells: { start: { sheetId: gid, rowIndex: index, columnIndex: 0 }, rows: [cells(row)], fields } }));
    if (additions.length) requests.push({ appendCells: { sheetId: gid, rows: additions.map(cells), fields } });
  }
  if (requests.length) await api(`${SHEETS}/${sheetId}:batchUpdate`, 'POST', { requests });
}
