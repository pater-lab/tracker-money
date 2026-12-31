// Prova l'app vera in un browser, con un Google finto. Uso: node tests/app.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { serve, fakeGoogle } from './google.mjs';
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const { url, close, site } = await serve();
const browser = await chromium.launch(), shots = process.env.SHOTS;
const eq = assert.deepEqual, PHONE = { width: 412, height: 850 }, WIDE = { width: 1280, height: 800 };

async function device(g, { viewport = PHONE, time = '2026-12-30T15:00:00', sw = 'block', motion = false } = {}) {
  const ctx = await browser.newContext({ viewport, serviceWorkers: sw, locale: 'it-IT', timezoneId: 'Europe/Zurich', hasTouch: viewport === PHONE, deviceScaleFactor: shots ? 2 : 1, reducedMotion: motion ? 'no-preference' : 'reduce' });
  await g.connect(ctx);
  ctx.setDefaultTimeout(8000); const p = await ctx.newPage(); p.problems = [];
  p.on('pageerror', (e) => p.problems.push(e.message));
  p.on('console', (m) => { if (/Content Security Policy|Refused/.test(m.text())) p.problems.push(m.text()); });
  await p.clock.setFixedTime(new Date(time));
  await p.goto(url);
  p.has = (t) => p.getByText(t, { exact: false }).first().waitFor({ timeout: 5000 });
  p.login = async () => { await p.getByRole('button', { name: 'Accedi con Google' }).click(); await p.locator('#view .big, .orb.rest').first().waitFor(); await p.idle(); };
  p.idle = async () => { await p.waitForTimeout(60); await p.waitForFunction(() => !/Aggiorno|Collegamento/.test(document.body.innerText)); };
  p.add = async (amount, cat, { kind, note, date } = {}) => {
    const phone = viewport !== WIDE, f = p.locator('#entry');
    if (phone) await p.getByRole('button', { name: 'Aggiungi movimento' }).click();
    if (kind) await f.getByRole('button', { name: kind, exact: true }).click();
    if (phone) { assert.ok(await f.locator('.sum').evaluate((n) => n === document.activeElement || n.value !== ''), 'tastiera già sull’importo'); await f.locator('.sum').focus(); await p.keyboard.type(amount); await p.keyboard.press('Enter'); assert.ok(await f.isVisible(), 'Fine non salva'); }
    else await f.locator('.sum').fill(amount);
    if (cat) await f.locator('.chips').getByRole('button', { name: cat, exact: true }).click();
    if (note) await f.getByLabel('Nota').fill(note);
    if (date) await f.getByLabel('Data').fill(date);
    if (phone) await f.getByRole('button', { name: 'Salva', exact: true }).click(); else await f.locator('.sum').press('Enter');
    if (phone) await p.waitForFunction(() => !document.querySelector('#entry.open'));
    await p.idle();
  };
  p.tab = async (n) => { await p.locator('#nav').getByRole('button', { name: n, exact: true }).click(); await p.waitForTimeout(50); };
  p.big = () => p.locator('#view .big > span, .orb.rest b > span').innerText();
  p.shot = (n) => shots && p.waitForTimeout(900).then(() => p.screenshot({ path: `${shots}/${n}.png` }));
  return p;
}
const rows = (g) => g.tab(101).slice(1).filter((r) => r[7] !== 'sì').map((r) => [r[0], r[1], r[2], r[3], r[4]]);
const all = [];
// PARTE=1 la catena telefono e PC, PARTE=2 le prove indipendenti: si possono lanciare insieme.
let parte = 1; const test = async (name, f) => { if (process.env.PARTE && Number(process.env.PARTE) !== parte) return; await f(); console.log('ok ', name); };

try {
  const g = fakeGoogle();
  let phone, pc;
  await test('primo accesso: crea un foglio solo, con schede e categorie', async () => {
    phone = await device(g); all.push(phone);
    await phone.shot('1-benvenuto');
    await phone.login();
    eq(g.files.length, 1);
    eq(g.files[0].body.appProperties, { app: 'tracker-spese-v1' });
    eq(g.files[0].sheets.map((s) => s.title), ['Movimenti', 'Categorie']);
    eq(g.tab(102).slice(1).map((r) => r[0]), ['Spesa', 'Trasporti', 'Cibo fuori', 'Salute', 'Tempo libero', 'Extra']);
    await phone.has('Registra l’ultimo stipendio');
  });
  await test('stipendio e spese dal telefono, con data, nota e virgola', async () => {
    await phone.add('5000', 'Stipendio', { kind: 'Entrata', date: '2026-12-16' });
    await phone.add('42,50', 'Spesa');
    await phone.add('36', 'Cibo fuori', { note: '=1+1 <b>pizza</b>', date: '2026-12-28' });
    eq(rows(g), [[46372, 'entrata', 'Stipendio', 5000, ''], [46386, 'uscita', 'Spesa', 42.5, ''], [46384, 'uscita', 'Cibo fuori', 36, '=1+1 <b>pizza</b>']]);
    eq(g.logins, 1);
    eq(await phone.big(), '78.50');
    await phone.has('26 giorni allo stipendio');
  });
  await test('budget e categorie: si scrivono, si rinominano, si tolgono', async () => {
    assert.ok(!(await phone.locator('#view').getByText('budget').count()), 'in Mese nessun richiamo al budget');
    await phone.tab('Budget'); await phone.has('Nessun budget, per ora'); eq(await phone.locator('.editor').count(), 0);
    const open = (n) => phone.locator('.bud').getByRole('button', { name: new RegExp(`^${n}`) }).click().then(() => phone.locator('.editor').waitFor()), amount = (n) => phone.getByLabel(`Importo di ${n}`);
    await open('Spesa'); eq(await phone.locator('.editor').count(), 1); // Più e Meno: 10 alla volta, 50 dai 500
    for (const [say, v] of [['Meno', ''], ['Più', '10'], ['Più', '20'], ['Meno', '10']]) { await phone.getByRole('button', { name: say, exact: true }).click(); eq(await amount('Spesa').inputValue(), v); }
    await amount('Spesa').fill('495'); await phone.getByRole('button', { name: 'Più', exact: true }).click(); eq(await amount('Spesa').inputValue(), '500'); await phone.getByRole('button', { name: 'Più', exact: true }).click(); eq(await amount('Spesa').inputValue(), '550');
    { // + resta fermo sotto il dito anche quando il budget parte da zero e ci sono già delle spese
      const more = phone.getByRole('button', { name: 'Più' }); await amount('Spesa').fill(''); await phone.keyboard.press('Tab'); await phone.waitForTimeout(80); const r = await more.boundingBox();
      for (let i = 0; i < 6; i++) { await phone.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await phone.waitForTimeout(40); }
      eq(await amount('Spesa').inputValue(), '60'); eq((await more.boundingBox()).y, r.y, 'il tasto non si sposta');
    }
    await amount('Spesa').fill('300'); await phone.getByRole('button', { name: 'Fatto' }).click(); await phone.waitForTimeout(50); eq(await phone.locator('.editor').count(), 0); await phone.has('restano 257.50');
    await open('Cibo fuori'); await amount('Cibo fuori').fill('200,50'); await amount('Cibo fuori').press('Enter'); await phone.waitForTimeout(100);
    const name = phone.locator('.editor .name'); await name.fill('Ristoranti'); await name.press('Enter'); await phone.waitForTimeout(100);
    await phone.getByRole('button', { name: 'Aggiungi spesa fissa' }).click(); await phone.waitForTimeout(100);
    { // con la tastiera aperta il campo resta in vista e il menu non lo copre; chiusa la tastiera, il menu torna
      const covered = () => phone.evaluate(() => { const r = document.activeElement.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return `${document.activeElement.className} ${top === document.activeElement && r.bottom <= innerHeight && r.top >= 0}`; });
      await phone.setViewportSize({ width: PHONE.width, height: 440 }); await phone.waitForTimeout(150); eq(await covered(), 'name true'); eq(await phone.locator('#nav').isVisible(), false); await phone.keyboard.type('Pal'); await phone.shot('20-nuova-fissa');
      await phone.setViewportSize(PHONE); await phone.waitForTimeout(150); eq(await phone.locator('#nav').isVisible(), true); eq(await phone.evaluate(() => document.activeElement.value), 'Pal'); await phone.keyboard.press('ControlOrMeta+a');
    }
    eq(await phone.evaluate(() => document.activeElement.placeholder), 'Nome', 'il cursore è pronto sul nome'); assert.ok(!g.tab(102).some((r) => r[0] === '' || r[0] === 'Nuova'), 'senza nome non si salva');
    await phone.keyboard.type('Affitto'); await phone.keyboard.press('Tab'); await phone.waitForTimeout(100);
    eq(await phone.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Importo di Affitto', 'il cursore passa al campo dopo');
    await phone.keyboard.type('1400'); await phone.keyboard.press('Enter'); await phone.waitForTimeout(100);
    await open('Extra'); await phone.getByRole('button', { name: 'Elimina Extra' }).click(); await phone.idle(); await phone.has('2 categorie con un budget'); eq(await phone.locator('.field .big').count(), 0, 'nessun totale dei budget');
    await phone.shot('2-budget'); await phone.getByRole('button', { name: 'Elimina' }).count().then((n) => eq(n, 0));
    const cats = g.tab(102).slice(1);
    eq(cats.find((r) => r[0] === 'Affitto').slice(0, 3), ['Affitto', 'fissa', 1400]);
    eq(cats.find((r) => r[0] === 'Extra')[5], 'sì');
    eq(rows(g)[2][2], 'Ristoranti', 'i movimenti seguono il nuovo nome');
    await phone.tab('Mese');
    eq(await phone.big(), '78.50', 'al centro il totale speso, non quanto resta');
    await phone.has('5.23 CHF al giorno');
    await phone.shot('3-mese');
  });
  await test('PC: ritrova lo stesso foglio e i due si aggiornano', async () => {
    pc = await device(g, { viewport: WIDE, time: '2026-12-30T16:00:00' }); all.push(pc);
    await pc.login();
    eq(g.files.length, 1); eq(await pc.big(), '78.50'); eq(g.tab(102).length, 8, 'nessuna categoria doppia');
    await pc.add('12,50', 'Trasporti');
    eq(await pc.big(), '91');
    await phone.getByRole('button', { name: 'Aggiorna' }).first().click(); await phone.idle(); eq(await phone.big(), '91');
    await pc.shot('4-pc-mese');
  });
  await test('modifica, elimina e annulla', async () => {
    await phone.tab('Movimenti'); await phone.shot('5-movimenti');
    await phone.getByRole('button', { name: /Trasporti.*12\.50/ }).click();
    await phone.shot('6-modifica');
    await phone.locator('#entry .sum').focus(); await phone.keyboard.press('End'); await phone.keyboard.press('Backspace'); // 12.50 mostrato come 12.5
    await phone.locator('#entry').getByRole('button', { name: 'Salva modifica' }).click(); await phone.idle();
    await phone.has('Modificata · Trasporti 12'); eq(rows(g).at(-1)[3], 12); eq(rows(g).length, 4, 'nessuna riga in più');
    await phone.getByRole('button', { name: /Trasporti.*12/ }).last().click();
    await phone.locator('#entry').getByRole('button', { name: 'Elimina' }).click(); await phone.idle(); eq(rows(g).length, 3);
    await phone.locator('#toast').getByRole('button', { name: 'Annulla' }).click(); await phone.waitForTimeout(50); await phone.idle(); eq(rows(g).length, 4);
  });
  await test('senza rete: salva qui, poi invia una volta sola', async () => {
    await phone.context().setOffline(true); await phone.tab('Mese');
    await phone.add('10', 'Salute'); await phone.add('20', 'Salute');
    await phone.has('Invia 2'); eq(rows(g).length, 4); await phone.shot('7-senza-rete');
    await phone.context().setOffline(false); await phone.waitForFunction(() => !/Invia|Aggiorno/.test(document.body.innerText));
    eq(rows(g).length, 6);
    let cut = true; // la scrittura arriva a Google ma la risposta si perde
    g.hook = async (m, u) => { if (cut && u.pathname.endsWith(':batchUpdate')) { cut = false; const f = g.files[0].sheets.find((s) => s.id === 101); f.rows.push(await phone.evaluate(() => { const s = JSON.parse(localStorage['tracker-spese']); const m = s.movimenti[Object.keys(s.pending.movimenti)[0]]; return [46386, m.tipo, m.categoria, m.importo, m.commento, m.id, m.modificato, '']; })); return 'abort'; } return null; };
    await phone.add('30', 'Salute'); await phone.has('Invia 1');
    await phone.getByRole('button', { name: 'Invia 1' }).first().click(); await phone.idle(); g.hook = null;
    eq(rows(g).filter((r) => r[3] === 30).length, 1, 'nessun doppione');
  });
  await test('stessa riga cambiata in due posti: vince la più recente', async () => {
    await pc.locator('#nav').getByRole('button', { name: 'Aggiorna' }).click(); await pc.idle(); await pc.tab('Movimenti');
    await phone.context().setOffline(true); await phone.tab('Movimenti');
    await phone.clock.setFixedTime(new Date('2026-12-30T17:00:00')); await pc.clock.setFixedTime(new Date('2026-12-30T17:30:00'));
    const edit = async (p, v) => { await p.getByRole('button', { name: /Salute\s*30/ }).click(); const s = p.locator('#entry .sum'); await s.fill(v); await p.getByRole('button', { name: 'Salva modifica' }).click(); await p.idle(); };
    await edit(phone, '31'); await edit(pc, '33');
    await phone.context().setOffline(false); await phone.tab('Mese'); await phone.getByRole('button', { name: 'Invia 1' }).first().click(); await phone.idle();
    await phone.tab('Movimenti'); await phone.getByRole('button', { name: /Salute\s*33/ }).waitFor();
    eq(rows(g).filter((r) => [30, 31, 33].includes(r[3])).map((r) => r[3]), [33]);
  });
  await test('righe scritte a mano nel foglio: lette, con id, errori segnalati', async () => {
    g.tab(101).push([46387 - 2, 'uscita', 'Spesa', '7,90', 'a mano'], ['29/12/2026', '', 'Spesa', 5], ['boh', 'uscita', 'Spesa', 5]);
    await phone.locator('#nav').getByRole('button', { name: 'Mese' }).click();
    await phone.getByRole('button', { name: 'Aggiorna' }).first().click(); await phone.has('Una riga del foglio');
    const hand = g.tab(101).filter((r) => r[4] === 'a mano')[0]; eq(hand[3], 7.9); assert.match(hand[5], /^[0-9a-f-]{36}$/);
    await phone.tab('Movimenti'); await phone.has('a mano');
  });
  await test('sfere: si toccano, portano ai movimenti senza ripetere la categoria, si trascinano e poi stanno ferme', async () => {
    await phone.tab('Mese'); await phone.locator('.orbs').getByRole('button', { name: /^Salute, / }).click(); await phone.waitForTimeout(80);
    eq(await phone.locator('.orb[aria-pressed=true]').count(), 1); await phone.getByRole('button', { name: /^Vedi i \d+ movimenti/ }).click();
    const list = phone.locator('.plainlist .move'), n = rows(g).filter((r) => r[2] === 'Salute').length; await list.first().waitFor(); eq(await list.count(), n);
    assert.ok(!/Salute/.test(await phone.locator('.plainlist').innerText())); eq((await phone.locator('.plainlist').innerText()).match(/Oggi/g).length, 1, 'il giorno una volta sola');
    const total = rows(g).filter((r) => r[2] === 'Salute').reduce((t, r) => t + r[3], 0); if (n > 1) assert.match((await phone.locator('.daysum').first().innerText()).replace(/\s+/g, ' '), new RegExp(`^Oggi ?${total.toFixed(2).replace(/\.00$/, '')} ?CHF$`), 'totale del giorno'); await phone.has(`in ${n} spese, in media`); await phone.locator('.scroller').getByRole('button', { name: 'Tutti' }).click();
    const m = await device(g, { motion: true, time: '2026-12-30T18:00:00' }); all.push(m); await m.login(); await m.waitForTimeout(600);
    const at = () => m.evaluate(() => [...document.querySelectorAll('.orb')].map((o) => o.style.transform).join()), still = await at(); await m.waitForTimeout(400); eq(await at(), still, 'ferme'); await m.evaluate(() => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { gamma: 30, beta: 80 }))); await m.locator('.orbs').getByRole('button', { name: /^Salute, / }).click(); await m.waitForTimeout(300); eq(await at(), still, 'ferme anche quando inclini o tocchi'); await m.locator('.orb[aria-pressed=true]').click(); await m.waitForTimeout(100);
    const box = await m.locator('.orbs .orb:not(.rest)').first().boundingBox(); await m.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await m.mouse.down(); await m.mouse.move(200, 400, { steps: 6 }); await m.waitForTimeout(150); assert.notEqual(await at(), still); { const now = await m.locator('.orbs .orb:not(.rest)').first().boundingBox(); assert.ok(Math.hypot(now.x + now.width / 2 - 200, now.y + now.height / 2 - 400) < 3, 'segue il dito'); } await m.mouse.up(); await m.waitForTimeout(900); const left = await at(); assert.notEqual(left, still, 'restano dove le lasci'); await m.waitForTimeout(400); eq(await at(), left, 'e si fermano');
    eq(await m.locator('.orb[aria-pressed=true]').count(), 0, 'trascinare non seleziona'); { const t = await m.context().newCDPSession(m), b = await m.locator('.orbs .orb:not(.rest)').first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, touch = (type, dy) => t.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }] });
      await touch('touchStart', 0); for (let i = 1; i <= 8; i++) { await touch('touchMove', -i * 5); await m.waitForTimeout(16); } await touch('touchEnd'); eq(await m.evaluate(() => scrollY), 0, 'trascinare una sfera non muove la pagina'); eq(await m.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY), 'none', 'tirare giù non ricarica'); } eq(await m.big(), await phone.tab('Mese').then(() => phone.big()));
  });
  await test('nota: si apre a tendina, si legge tutta e si modifica', async () => {
    const long = `Cena con tutti, ${'una nota lunga che nella lista non ci sta '.repeat(4)}fine nota`; await phone.add('12', 'Salute', { note: long }); await phone.tab('Movimenti');
    const row = phone.locator('.move[aria-expanded]').filter({ hasText: 'Cena con tutti' }); eq(await row.getAttribute('aria-expanded'), 'false'); eq(await phone.locator('.note').count(), 0); await row.click();
    eq(await phone.locator('.note p').innerText(), long); assert.ok(!(await phone.locator('#entry').isVisible())); await phone.shot('17-nota');
    await phone.locator('.note').getByRole('button', { name: 'Modifica' }).click(); const field = phone.getByLabel('Nota'); eq(await field.inputValue(), long);
    assert.ok(await field.evaluate((n) => n.scrollHeight <= n.clientHeight + 1 && n.clientHeight > 90), 'il campo mostra tutta la nota'); await phone.waitForTimeout(100); await phone.shot('18-nota-modifica');
    await phone.locator('#entry').getByRole('button', { name: 'Elimina' }).click(); await phone.waitForFunction(() => !document.querySelector('#entry.open')); await phone.idle(); eq(await phone.locator('.move').filter({ hasText: 'Cena con tutti' }).count(), 0);
    await phone.locator('.move:not([aria-expanded])').last().click(); await phone.locator('#entry .sum').waitFor(); await phone.setViewportSize({ width: 412, height: 480 }); await phone.waitForTimeout(100); // tastiera aperta
    const save = await phone.locator('#entry .actions').boundingBox(); assert.ok(save.y + save.height <= 480, 'Salva resta in vista'); await phone.shot('19-tastiera'); await phone.setViewportSize(PHONE); await phone.locator('#entry').getByRole('button', { name: 'Chiudi' }).click();
  });
  await test('andamento e storico', async () => {
    await phone.tab('Andamento'); await phone.has('Messi da parte in gennaio, finora'); assert.match(await phone.locator('.guess').innerText(), /^Di questo passo, a fine mese saranno [\d’]+ CHF$/); await phone.has('Spese giorno per giorno');
    const day = phone.getByLabel('Giorno'), read = async () => (await phone.locator('.chart .read').innerText()).replace(/\s+/g, ' '), spent = rows(g).filter((r) => r[1] === 'uscita' && typeof r[0] === 'number').reduce((t, r) => t + r[3], 0);
    assert.ok((await read()).includes(`${spent.toFixed(2)} CHF al 30 dicembre`), await read()); const place = () => phone.locator('.chart .read').first().evaluate((e) => [...e.children].map((x) => [x.offsetTop, x.offsetHeight]).join()), long = await place(); await day.focus(); await phone.keyboard.press('Home'); eq(await place(), long, 'righe ferme con ogni cifra'); assert.match(await read(), /^0 CHF al 16 dicembre.*niente quel giorno/s);
    const at = await phone.locator('.plot').boundingBox(); await phone.touchscreen.tap(at.x + at.width * 12 / 39, at.y + 50); assert.match(await read(), /al 28 dicembre \d[^+]*CHF quel giorno/s); await phone.shot('8-andamento');
    // Le etichette del grafico non toccano mai la riga sopra, né tra loro, con qualsiasi cifra.
    eq(await phone.evaluate(async () => {
      const { spendChart } = await import(new URL('js/chart.js', document.baseURI)), box = document.querySelector('.chart').parentElement, bad = [];
      for (const total of [0, 3, 18.4, 99, 463, 926, 1822.69, 1852, 1968, 2499, 4630, 9259, 12345.67, 99999]) {
        const chart = spendChart({ days: [{ date: '2026-12-15', spent: 0, total: 0 }, { date: '2026-12-30', spent: total, total }], length: 41, end: '2027-01-24' }); box.append(chart);
        const r = (e) => e.getBoundingClientRect(), hit = (x, y) => x.left < y.right && y.left < x.right && x.top < y.bottom - .5 && y.top < x.bottom - .5;
        const labels = [...chart.querySelectorAll('.read, .tick')].map(r), foot = r(chart.lastChild); labels.push(foot);
        if (labels.some((x, i) => labels.some((y, j) => j > i && hit(x, y)))) bad.push(total);
        chart.remove();
      }
      return bad;
    }), []);
    await phone.tab('Mese');
    await phone.add('100', 'Spesa', { date: '2026-12-10' }); await phone.add('4000', 'Altro', { kind: 'Entrata', date: '2026-12-01' });
    await phone.tab('Andamento'); const sums = (t) => rows(g).filter((r) => r[1] === t && typeof r[0] === 'number' && r[0] >= 46372).reduce((n, r) => n + r[3], 0), now = (sums('entrata') - sums('uscita') - 1400).toFixed(2).replace('.00', '').replace(/\B(?=(\d{3})+(?!\d))/, '’');
    eq(await phone.big(), now, 'entrate meno spese e fisse');
    await phone.getByRole('button', { name: /^Totale 2027/ }).click(); await phone.has('Messi da parte nel 2027'); eq(await phone.big(), now, 'gennaio conta subito'); await phone.has('Da dove viene, gennaio'); eq(await phone.locator('.year').count(), 0, 'con un mese solo la cifra si vede una volta'); await phone.locator('.part').first().waitFor();
    await phone.shot('9-storico-2027');
    await phone.getByRole('button', { name: '2026', exact: true }).click(); await phone.has('Messi da parte nel 2026');
    eq(await phone.big(), '3’900', 'nei mesi chiusi contano solo le fisse confermate'); await phone.has('Da dove viene, dicembre'); await phone.locator('.part').first().waitFor(); eq((await phone.locator('.part').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), ['Entrate 4’000CHF', 'Spese −100CHF', 'Spesa 100CHF']); assert.match(await phone.locator('.months .chart .read').innerText(), /^100 CHF\s+al 15 dicembre/); await phone.shot('9-storico');
    await pc.locator('#nav').getByRole('button', { name: 'Aggiorna' }).click(); await pc.idle();
    for (const t of ['Andamento', 'Movimenti', 'Budget', 'Storico']) { await pc.tab(t); await pc.shot(`10-pc-${t.toLowerCase()}`); }
  });
  await test('fisse: si confermano, si cambiano, si saltano, senza doppioni', async () => {
    const f = (p) => p.locator('#entry'), fixed = () => rows(g).filter((r) => r[1] === 'fissa').map((r) => [r[2], r[3]]);
    await pc.tab('Budget');
    for (const [n, v] of [['Telefono', '50'], ['Palestra', '']]) {
      await pc.getByRole('button', { name: 'Aggiungi spesa fissa' }).click(); await pc.waitForTimeout(100);
      await pc.keyboard.type(n); await pc.keyboard.press('Tab'); await pc.waitForTimeout(100); if (v) await pc.keyboard.type(v); await pc.keyboard.press('Enter'); await pc.waitForTimeout(100);
    }
    await pc.idle(); await phone.tab('Mese'); await phone.getByRole('button', { name: 'Aggiorna' }).first().click(); await phone.idle();
    const left = await phone.big(); await phone.shot('12-mese-fisse');
    await phone.getByRole('button', { name: '3 spese fisse da confermare' }).click(); await phone.has('Fisse da confermare'); await phone.shot('13-fisse');
    // stessa fissa confermata su due dispositivi, uno senza rete: una riga sola
    await phone.context().setOffline(true); await phone.getByRole('button', { name: 'Pagata Affitto' }).click(); await phone.has('Pagata · Affitto 1’400');
    await pc.tab('Movimenti'); await pc.shot('14-pc-fisse'); await pc.getByRole('button', { name: 'Pagata Affitto' }).click(); await pc.idle();
    await phone.context().setOffline(false); await phone.waitForFunction(() => !/Aggiorno/.test(document.body.innerText)); await phone.tab('Mese'); await phone.getByRole('button', { name: /^(Invia|Aggiorna)/ }).first().click(); await phone.idle();
    eq(fixed(), [['Affitto', 1400]]);
    await phone.tab('Movimenti'); await phone.getByRole('button', { name: 'Cambia o salta Telefono' }).click(); await phone.has('Spesa fissa'); await phone.shot('15-fissa-modifica');
    await f(phone).locator('.sum').fill('505'); await f(phone).getByRole('button', { name: 'Conferma' }).click(); await phone.idle();
    await phone.getByRole('button', { name: 'Pagata Palestra' }).click(); await f(phone).getByRole('button', { name: 'Salta' }).click(); await phone.idle(); await phone.has('Saltata · Palestra');
    eq(fixed(), [['Affitto', 1400], ['Telefono', 505], ['Palestra', 0]]);
    assert.ok(!(await phone.locator('.due').count())); await phone.has('più 1’905 CHF di fisse'); await phone.shot('16-fisse-fatte');
    { // le fisse pagate stanno in una riga sola e non entrano nei totali dei giorni: sommati danno la cifra in alto
      const num = (t) => Number(t.replace(/[^\d.]/g, '')); await phone.has('2 fisse pagate'); eq(await phone.locator('.day + .card').getByText('Affitto').count(), 0);
      const perDay = (await phone.locator('.day > span:last-child').allInnerTexts()).filter((x) => /\d/.test(x)).map(num); eq(Math.round(perDay.reduce((a, b) => a + b, 0) * 100) / 100, num(await phone.big()), 'giorni e totale coincidono');
      await phone.getByRole('button', { name: /^2 fisse pagate/ }).click(); await phone.waitForTimeout(80); eq(await phone.big(), '1’905'); await phone.getByRole('button', { name: /^Affitto/ }).waitFor(); await phone.getByRole('button', { name: 'Tutti', exact: true }).click(); await phone.waitForTimeout(80);
    }
    await phone.locator('#toast').getByRole('button', { name: 'Annulla' }).click(); await phone.waitForTimeout(50); await phone.idle(); await phone.getByRole('button', { name: 'Pagata Palestra' }).waitFor();
    await phone.getByRole('button', { name: /^2 fisse pagate/ }).click(); await phone.getByRole('button', { name: /^Telefono/ }).click(); await f(phone).getByRole('button', { name: 'Elimina' }).click(); await phone.idle(); await phone.getByRole('button', { name: 'Tutti', exact: true }).click(); await phone.waitForTimeout(80);
    await phone.getByRole('button', { name: 'Pagata Telefono' }).click(); await phone.idle(); eq(fixed(), [['Affitto', 1400], ['Telefono', 50]]);
    await phone.tab('Mese'); eq(await phone.big(), left, 'le fisse non toccano le spese'); await phone.has('Una spesa fissa da confermare');
    await pc.locator('#nav').getByRole('button', { name: 'Aggiorna' }).click(); await pc.idle(); await pc.tab('Budget');
    await pc.locator('.bud').getByRole('button', { name: /^Telefono/ }).click(); const n = pc.locator('.editor .name'); await n.fill('Cellulare'); await n.press('Enter'); await pc.waitForTimeout(100); await pc.idle(); eq(fixed()[1], ['Cellulare', 50], 'le conferme seguono il nuovo nome');
  });
  await test('stipendio nuovo: parte febbraio', async () => {
    const later = await device(g, { time: '2027-01-26T09:00:00' }); all.push(later); await later.login();
    await later.has('Stipendio atteso'); await later.has('È arrivato lo stipendio?');
    await later.add('5000', 'Stipendio', { kind: 'Entrata', date: '2027-01-25' });
    eq(await later.locator('#view h1').innerText(), 'Febbraio 2027'); eq(await later.big(), '0'); await later.has('30 giorni allo stipendio');
    await later.has('Una spesa fissa da confermare di gennaio 2027'); await later.has('3 spese fisse da confermare');
    g.tab(101).splice(g.tab(101).findIndex((r) => r[0] === 46412), 1); // si toglie a mano: sparisce anche dall'app
    await later.getByRole('button', { name: 'Aggiorna' }).first().click(); await later.idle(); eq(await later.locator('#view h1').innerText(), 'Gennaio 2027');
  });
  await test('tasto Indietro, accesso scaduto, foglio nel cestino, uscita', async () => {
    await phone.tab('Movimenti'); await phone.getByRole('button', { name: 'Aggiungi movimento' }).click(); await phone.goBack();
    await phone.waitForFunction(() => !document.querySelector('#entry.open')); await phone.has('spesi');
    const before = g.logins; let once = true;
    g.hook = (m, u) => (once && /batchGet/.test(u.pathname) ? (once = false, [{ error: {} }, 401]) : null);
    await phone.add('1', 'Spesa'); await phone.tab('Mese'); await phone.getByRole('button', { name: 'Invia 1' }).first().click(); await phone.idle(); g.hook = null;
    eq(g.logins - before, 1); eq(g.hints.at(-1), 'prova@example.com');
    const n = rows(g).length; g.files[0].trashed = true; await phone.reload(); await phone.locator('#view .big, .orb.rest').first().waitFor();
    await phone.getByRole('button', { name: 'Aggiorna' }).first().click(); await phone.waitForTimeout(100); await phone.idle();
    eq([g.files.length, rows(g).length], [2, n - 1], 'nuovo foglio con tutto (tranne la riga illeggibile)');
    const stored = await phone.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie])); assert.ok(!/access_token|"t"/.test(stored));
    await phone.getByRole('button', { name: 'Impostazioni' }).first().click(); await phone.getByRole('button', { name: 'Esci da questo' }).click(); await phone.getByRole('button', { name: 'Tocca ancora' }).click();
    await phone.getByRole('button', { name: 'Accedi con Google' }).waitFor(); eq(await phone.evaluate(() => localStorage.length), 0);
  });
  parte = 2;
  await test('accessi non riusciti: si capisce e si può riprovare', async () => {
    const g2 = fakeGoogle(), p = await device(g2); all.push(p), await p.has('Accedi');
    for (const [r, t] of [[{ access_token: 't', expires_in: 9, scope: 'openid' }, 'Manca il permesso'], [{ type: 'popup_closed' }, 'chiusa prima']]) { g2.login = () => r; await p.getByRole('button', { name: 'Accedi' }).click(); await p.has(t); await p.idle(); }
  });
  await test('installata: si apre e salva senza rete', async () => {
    const g3 = fakeGoogle(), p = await device(g3, { sw: 'allow' }); all.push(p); await p.login();
    await p.waitForFunction(() => navigator.serviceWorker.controller); await p.waitForTimeout(300);
    await p.context().setOffline(true); await p.reload(); await p.locator('#view .big, .orb.rest').first().waitFor();
    eq(await p.evaluate(() => document.fonts.check('17px "Gabarito"')), true);
    await p.add('9', 'Spesa'); await p.has('Invia 1');
  });
  await test('import da file: anteprima, niente doppioni, si può annullare', async () => {
    const g5 = fakeGoogle(), p = await device(g5); all.push(p); await p.login();
    await p.add('4000', 'Stipendio', { kind: 'Entrata', date: '2026-12-16' }); await p.add('20', 'Cibo fuori', { date: '2026-12-18' });
    const mov = (id, data, importo, categoria, tipo = 'uscita') => ({ id, data, importo, categoria, tipo, commento: '' });
    const file = { categorie: [{ nome: 'Spesa' }, { nome: 'Cibo fuori' }, { nome: 'Extra' }, { nome: 'Salute' }, { nome: 'Auto' }, { nome: 'Affitto', tipo: 'fissa', budget: 700.5 }],
      movimenti: [mov('t1', '2026-12-15', 6000, 'Stipendio', 'entrata'), mov('t2', '2026-12-18', 20, 'Cibo fuori'), mov('t3', '2026-12-18', 20, 'Cibo fuori'), mov('t4', '2026-12-19', 48.77, 'Auto')] };
    const pick = async (o) => { await p.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) }); };
    await p.getByRole('button', { name: 'Impostazioni' }).first().click();
    await pick({ movimenti: [mov('x', '2026-13-40', 1, 'Spesa')] }); await p.has('non è un import valido');
    await pick(file); await p.has('2 spese'); await p.has('16 dicembre, 4’000 CHF'); await p.has('non ripetuti: 1'); await p.shot('17-import');
    await p.getByRole('button', { name: 'Importa', exact: true }).click(); await p.idle(); await p.has('Import fatto');
    eq(rows(g5).map((r) => [r[0], r[2], r[3]]), [[46371, 'Stipendio', 6000], [46374, 'Cibo fuori', 20], [46374, 'Cibo fuori', 20], [46375, 'Auto', 48.77]]);
    eq(await p.big(), '88.77'); await p.has('dal 15 dicembre'); await p.has('Una spesa fissa da confermare');
    const names = () => g5.tab(102).slice(1).filter((r) => r[5] !== 'sì').map((r) => r[0]).sort(); eq(names(), ['Affitto', 'Auto', 'Cibo fuori', 'Extra', 'Salute', 'Spesa']);
    await p.locator('#toast').getByRole('button', { name: 'Annulla' }).click(); await p.waitForTimeout(50); await p.idle();
    eq([rows(g5).map((r) => r[3]), names().length], [[4000, 20], 6]);
    await p.getByRole('button', { name: 'Impostazioni' }).first().click(); await pick(file); await p.has('Lo stipendio già registrato');
  });
  await test('versione nuova: arriva da sola, mai mentre si scrive', async () => {
    const p = await device(fakeGoogle(), { sw: 'allow' }); all.push(p); await p.login(); await p.waitForFunction(() => navigator.serviceWorker.controller);
    await p.reload(); await p.locator('#view .big, .orb.rest').first().waitFor(); await p.evaluate(() => { window.vecchia = true; });
    await p.getByRole('button', { name: 'Aggiungi movimento' }).click(); await p.keyboard.type('7');
    site.change['sw.js'] = (await readFile(new URL('../sw.js', import.meta.url), 'utf8')).replace("VERSION = 'spese-", "VERSION = 'spese-nuova-");
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForFunction(async () => (await caches.keys()).join().includes('nuova') && !(await navigator.serviceWorker.getRegistration()).installing); await p.waitForTimeout(500);
    eq(await p.evaluate(() => [window.vecchia, document.querySelector('.sum').value]), [true, '7']);
    await p.locator('#entry').getByRole('button', { name: 'Chiudi' }).click(); await p.waitForFunction(() => !window.vecchia); await p.locator('#view .big, .orb.rest').first().waitFor(); delete site.change['sw.js'];
  });
  await test('schermi piccoli: niente fuori dal bordo, Salva sempre visibile', async () => {
    for (const viewport of [{ width: 360, height: 616 }, { width: 393, height: 780 }, { width: 960, height: 640 }]) {
      const g4 = fakeGoogle(), p = await device(g4, { viewport }); all.push(p); await p.login();
      if (viewport.width < 960) { const tabs = p.locator('#nav .tabs'); eq(await tabs.locator('button:visible').allInnerTexts(), ['Mese', 'Movimenti', 'Andamento', 'Budget']); assert.ok(await tabs.evaluate((n) => n.scrollWidth <= n.clientWidth), 'menu dentro il bordo'); await p.shot(`11-mese-${viewport.width}`); await p.getByRole('button', { name: 'Aggiungi movimento' }).click(); }
      await p.locator('#entry button[type=submit]').waitFor(); await p.locator('.sum').fill('123456.78'); { const r = await p.locator('.figure .unit').boundingBox(), l = await p.locator('.sum').evaluate((n) => n.scrollWidth <= n.clientWidth + 4); assert.ok(l && r.x + r.width <= viewport.width - 16, `importo lungo e CHF su una riga a ${viewport.width}`); } const box = await p.locator('#entry button[type=submit]').boundingBox(); assert.ok(box.y + box.height <= viewport.height, `Salva a ${box.y + box.height}`);
      eq(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await p.shot(`11-${viewport.width}`);
    }
  });
  for (const p of all) eq(p.problems, []);
  console.log('ok  nessun errore o blocco di sicurezza');
} finally { await browser.close(); close(); }
