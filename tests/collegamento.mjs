// Prova il flusso completo con un Google simulato. Uso: node tests/collegamento.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');

const root = new URL('..', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const server = http.createServer(async (req, res) => {
  const path = req.url === '/' ? 'index.html' : req.url.slice(1);
  try {
    let body = await readFile(new URL(path, root));
    if (path === 'js/config.js') body = String(body).replace(/CLIENT_ID = '.*'/, "CLIENT_ID = 'test-id'");
    res.writeHead(200, { 'Content-Type': types[path.split('.').pop()] }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise((r) => server.once('listening', r));
const url = `http://localhost:${server.address().port}/`;

const drive = { rows: null, created: 0, logins: 0 };       // "Google" condiviso tra dispositivi
const gsi = `window.google={accounts:{oauth2:{
  hasGrantedAllScopes:(r,s)=>r.scope.includes(s),
  initTokenClient:(c)=>({...c,requestAccessToken(){fetch('https://www.googleapis.com/test-login',{method:'POST'}).then(r=>r.json()).then(r=>r.type?this.error_callback(r):this.callback(r))}})}}}`;

async function device(browser, login = () => ({ access_token: 't', expires_in: 3599, scope: 'https://www.googleapis.com/auth/drive.file' }), hook = () => null) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.problems = [];
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) page.problems.push(m.text()); });
  await ctx.route('https://accounts.google.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: gsi }));
  await ctx.route(/googleapis\.com/, async (r) => {
    const q = r.request(), u = decodeURIComponent(q.url()), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const json = (o, status = 200) => r.fulfill({ status, headers: cors, json: o });
    if (u.endsWith('test-login')) { drive.logins++; return json(login()); }
    const forced = hook(u, q); if (forced) return json(...forced);
    if (u.includes('/drive/v3/files')) return json({ files: drive.rows ? [{ id: 'S1' }] : [] });
    if (u.includes(':append')) { drive.rows.push(q.postDataJSON().values[0]); return json({ updates: { updatedRange: `Movimenti!A${drive.rows.length + 1}:F${drive.rows.length + 1}` } }); }
    if (u.includes('/values/')) return json(drive.rows.length ? { values: drive.rows.map((x) => [x[0]]) } : {});
    drive.created++; drive.rows = []; drive.body = q.postDataJSON(); return json({ spreadsheetId: 'S1' });
  });
  await page.goto(url);
  await page.locator('#login').waitFor();
  return page;
}
const status = (p, re) => p.waitForFunction((s) => new RegExp(s).test(document.getElementById('status').textContent), re.source);

const browser = await chromium.launch();
try {
  const phone = await device(browser);
  await phone.click('#login'); await status(phone, /foglio: 0/);
  await phone.click('#save'); await status(phone, /Salvata ✓.*riga 2\..*foglio: 1/);
  await phone.click('#save'); await status(phone, /foglio: 2/);
  assert.equal(drive.created, 1);
  assert.equal(drive.logins, 1, 'un solo accesso per sessione');
  assert.equal(drive.rows[0][4], 1, 'importo salvato come numero');
  assert.match(drive.rows[0][1], /^\d{4}-\d\d-\d\d$/);
  assert.notEqual(drive.rows[0][0], drive.rows[1][0]);
  const stored = await phone.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  assert.equal(stored, '[{},{},""]', 'niente token salvati');
  console.log('ok  telefono: accesso, creazione foglio, 2 spese, nessun token su disco');

  const pc = await device(browser);
  await pc.click('#login'); await status(pc, /foglio: 2/);
  assert.equal(drive.created, 1, 'il PC riusa lo stesso foglio');
  console.log('ok  PC: ritrova lo stesso foglio');

  const denied = await device(browser, () => ({ access_token: 't', expires_in: 3599, scope: 'openid' }));
  await denied.click('#login'); await status(denied, /Manca il permesso/);
  const closed = await device(browser, () => ({ type: 'popup_closed' }));
  await closed.click('#login'); await status(closed, /chiusa prima/);
  assert.equal(await closed.locator('#login').isEnabled(), true, 'si può riprovare');
  console.log('ok  permesso negato e finestra chiusa');

  let expired = false; const before = drive.logins;
  const late = await device(browser, undefined, (u) => (expired && u.includes(':append') ? (expired = false, [{ error: { message: 'x' } }, 401]) : null));
  await late.click('#login'); await status(late, /foglio: 2/);
  expired = true;
  await late.click('#save'); await status(late, /Accesso scaduto/);
  await late.click('#save'); await status(late, /foglio: 3/);
  assert.equal(drive.logins - before, 2, 'dopo la scadenza chiede un nuovo accesso');
  console.log('ok  accesso scaduto e rinnovato');

  await late.context().route(/:append/, (r) => r.abort());
  await late.click('#save'); await status(late, /Connessione assente/);
  assert.equal(drive.rows.length, 3);
  console.log('ok  senza rete: avvisa e non salva');

  const off = await device(browser, undefined, () => [{ error: { message: 'Google Drive API has not been used' } }, 403]);
  await off.click('#login'); await status(off, /403: Google Drive API/);
  for (const p of [phone, pc, denied, closed, late, off]) assert.deepEqual(p.problems, []);
  console.log('ok  API spenta segnalata, nessun errore o blocco di sicurezza');
} finally { await browser.close(); server.close(); }
