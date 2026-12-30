// Un Google finto, condiviso tra più dispositivi: Drive, Fogli e finestra di accesso.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
const root = new URL('..', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };

export async function serve(from = root) {
  const site = { root: from, change: {} }; // change: file sostituiti, per simulare una versione nuova
  const server = http.createServer(async (req, res) => {
    const path = req.url === '/' ? 'index.html' : req.url.slice(1).split('?')[0];
    try { const body = site.change[path] ?? await readFile(new URL(path, site.root)); res.writeHead(200, { 'Content-Type': types[path.split('.').pop()] ?? 'text/plain' }).end(body); } catch { res.writeHead(404).end(); }
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  return { site, url: `http://localhost:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

export function fakeGoogle() {
  const g = { files: [], logins: 0, hints: [], writes: 0, login: () => ({ access_token: 't', expires_in: 3599, scope: 'https://www.googleapis.com/auth/drive.file' }), hook: null };
  const val = (c) => c?.userEnteredValue ? Object.values(c.userEnteredValue)[0] : '';
  g.tab = (gid) => g.files.find((f) => !f.trashed)?.sheets.find((s) => s.id === gid)?.rows;
  const apply = (file, r) => {
    const sheet = (id) => { const s = file.sheets.find((x) => x.id === id); if (!s) throw new Error(`manca la scheda ${id}`); return s; };
    if (r.addSheet) file.sheets.push({ id: r.addSheet.properties.sheetId, title: r.addSheet.properties.title, rows: [] });
    else if (r.deleteSheet) file.sheets = file.sheets.filter((s) => s.id !== r.deleteSheet.sheetId);
    else if (r.updateCells) { const { sheetId, rowIndex } = r.updateCells.start; sheet(sheetId).rows[rowIndex] = r.updateCells.rows[0].values.map(val); }
    else if (r.appendCells) sheet(r.appendCells.sheetId).rows.push(...r.appendCells.rows.map((x) => x.values.map(val)));
    else if (!r.repeatCell) throw new Error(`richiesta sconosciuta ${Object.keys(r)}`);
  };
  const answer = (method, u, body) => {
    const file = (id) => g.files.find((f) => f.id === id);
    if (u.pathname.endsWith('/about')) return { user: { emailAddress: 'prova@example.com' } };
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      if (!/appProperties has .*tracker-spese-v1/.test(u.searchParams.get('q'))) throw new Error('ricerca errata');
      return { files: g.files.filter((f) => !f.trashed).slice(0, 1).map((f) => ({ id: f.id })) };
    }
    if (u.pathname === '/drive/v3/files') { const f = { id: `S${g.files.length + 1}`, body, sheets: [{ id: 0, title: 'Foglio1', rows: [] }] }; g.files.push(f); return { id: f.id }; }
    const [, id, op] = u.pathname.match(/spreadsheets\/([^/:]+)(.*)/), f = file(id);
    if (op === ':batchUpdate') { g.writes++; const copy = structuredClone(f.sheets); try { body.requests.forEach((r) => apply(f, r)); } catch (e) { f.sheets = copy; throw e; } return {}; }
    if (op === '/values:batchGet') return { valueRanges: u.searchParams.getAll('ranges').map((r) => ({ values: structuredClone(f.sheets.find((s) => `'${s.title}'` === r).rows) })) };
    return { sheets: f.sheets.map((s) => ({ properties: { sheetId: s.id, title: s.title } })) };
  };
  const gsi = `window.google={accounts:{oauth2:{hasGrantedAllScopes:(r,s)=>r.scope.includes(s),
    initTokenClient:(c)=>({...c,requestAccessToken(o){fetch('https://www.googleapis.com/test-login',{method:'POST',body:JSON.stringify({...o,tap:navigator.userActivation.isActive})}).then(r=>r.json()).then(r=>r.type?this.error_callback(r):this.callback(r))}})}}}`;
  g.connect = async (ctx) => {
    await ctx.route('https://accounts.google.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: gsi }));
    await ctx.route(/googleapis\.com/, async (r) => {
      const q = r.request(), u = new URL(q.url()), headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
      if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
      const json = (o, status = 200) => r.fulfill({ status, headers, json: o });
      if (u.pathname === '/test-login') { const o = q.postDataJSON(); g.logins++; g.hints.push(o.login_hint); return json(o.tap ? g.login() : { type: 'popup_failed_to_open' }); }
      const forced = await g.hook?.(q.method(), u);
      if (forced === 'abort') return r.abort();
      if (forced) return json(...forced);
      try { return json(answer(q.method(), u, q.postData() ? q.postDataJSON() : null)); } catch (e) { console.error('finto Google:', e.message); return json({ error: { message: e.message } }, 400); }
    });
  };
  return g;
}
