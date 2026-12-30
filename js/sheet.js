// Lettura e scrittura del foglio privato.
import { getToken, forgetToken } from './auth.js';
import { SHEET_TITLE, TAB, COLUMNS } from './config.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';

async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${await getToken()}`, ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  }).catch((e) => {
    throw new Error(e.name === 'TimeoutError' ? 'Google non risponde: controlla il foglio prima di riprovare.'
      : 'Connessione assente: non salvato.');
  });
  if (res.ok) return res.json();
  if (res.status === 401) { forgetToken(); throw new Error('Accesso scaduto: tocca di nuovo per rientrare.'); }
  const { error } = await res.json().catch(() => ({}));
  throw new Error(`Errore Google ${res.status}: ${error?.message ?? 'riprova'}`);
}

// L'app vede solo i file creati da lei: il primo foglio trovato è il suo, anche da un altro dispositivo.
export async function openSheet() {
  const q = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";
  const params = new URLSearchParams({ q, orderBy: 'createdTime', pageSize: '1', fields: 'files(id)' });
  const { files } = await api(`${DRIVE}?${params}`);
  if (files.length) return files[0].id;

  const created = await api(`${SHEETS}?fields=spreadsheetId`, 'POST', {
    properties: { title: SHEET_TITLE, locale: 'it_IT', timeZone: 'Europe/Zurich' },
    sheets: [{
      properties: { title: TAB, gridProperties: { frozenRowCount: 1 } },
      data: [{ rowData: [{ values: COLUMNS.map((c) => ({ userEnteredValue: { stringValue: c } })) }] }],
    }],
  });
  return created.spreadsheetId;
}

// RAW: il testo resta testo, un commento che inizia con "=" non diventa una formula.
// Restituisce la riga in cui Google conferma di aver scritto.
export async function addMovement(sheetId, m) {
  const { updates } = await api(`${SHEETS}/${sheetId}/values/${TAB}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    'POST', { values: [COLUMNS.map((c) => m[c] ?? '')] });
  return Number(updates.updatedRange.match(/!A(\d+)/)[1]);
}

export async function countMovements(sheetId) {
  const { values = [] } = await api(`${SHEETS}/${sheetId}/values/${TAB}!A2:A`);
  return values.length;
}
