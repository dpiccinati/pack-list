// Before You Leave as Overview to-dos, plus the departure-day last sweep. Demo mode (8125).
const { chromium, devices } = require('playwright');
const { DEMO } = require('./urls.js');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'sweep-');
const URL0 = DEMO;
const fails = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(URL0); await p.waitForTimeout(800);
  if (await p.locator('button:has-text("Skip for now")').count()) { await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800); }
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(500);
  await p.fill('.sheet input >> nth=0', 'Cabin');
  await p.click('.sheet .chip:text-is("Ski")');
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1200);
  const tid = p.url().split('/trip/')[1].split('/')[0];
  // Leaving today.
  await p.evaluate((tid) => {
    const k = 'travel-checklist-data-v1'; const d = JSON.parse(localStorage.getItem(k));
    const t = new Date(); const s = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    Object.assign(d.trips[tid], { startDate: s, endDate: s }); localStorage.setItem(k, JSON.stringify(d));
  }, tid);
  await p.goto(URL0 + '#/trip/' + tid); await p.reload(); await p.waitForTimeout(1200);
  ok(await p.locator('.sweep-card').count() === 1, 'sweep card on departure day');
  const todos = await p.locator('.todo-card .item').count();
  ok(todos > 0, 'to-do card lists Before You Leave: ' + todos);
  await p.screenshot({ path: SS + '1-overview.png', fullPage: true });
  await p.locator('text=PACK').first().click(); await p.waitForTimeout(800);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  ok(await p.locator('.group-name:text-is("Before You Leave")').count() === 0, 'to-dos are not on the Pack list');
  const strip = await p.locator('.pack-strip-text strong').textContent();
  await p.locator('text=OVERVIEW').first().click(); await p.waitForTimeout(600);
  await p.click('.sweep-card button:has-text("Start the last sweep")'); await p.waitForTimeout(500);
  const rows = await p.locator('.sweep-row').count();
  ok(rows > todos, `sweep lists to-dos and items (${rows})`);
  const secs = await p.locator('.sweep-sec').allTextContents();
  ok(secs.join('|') === 'Not done yet|On the way out|Still to pack', 'sweep sections in order: ' + secs.join('|'));
  await p.locator('.sweep-row').first().click(); await p.waitForTimeout(400);
  ok(await p.locator('.sweep-row.on').count() === 1, 'tapping checks it off in place');
  await p.screenshot({ path: SS + '2-sheet.png' });
  await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(500);
  const done = await p.locator('.todo-card .card-sub').textContent();
  ok(done.startsWith('1/'), 'to-do card shows it done: ' + done);
  ok(/of \d+ packed/.test(strip), 'pack strip: ' + strip);
  const whens = await p.locator('.todo-card .todo-when').allTextContents();
  ok(whens.length === 2 && whens[0].startsWith('Weeks before') && whens[1].startsWith('Day you leave'), 'to-dos split by timing: ' + whens.join(' | '));
  // Adding from the Pack list defaults to a packing category, not the to-do one.
  await p.locator('text=PACK').first().click(); await p.waitForTimeout(600);
  await p.click('.fab'); await p.waitForTimeout(400);
  const defCat = await p.locator('.sheet select').first().inputValue();
  ok(defCat !== 'Before You Leave', 'Add item defaults to ' + defCat);
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(300);
  // Editing a to-do shows the When picker; a packing item doesn't.
  await p.locator('text=OVERVIEW').first().click(); await p.waitForTimeout(500);
  await p.locator('.todo-card .item-main').first().click(); await p.waitForTimeout(400);
  ok(await p.locator('.sheet .field:has-text("When")').isVisible(), 'When picker on a to-do');
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(300);
  // A trip 10 days out with things to book gets a nudge on Trips.
  await p.evaluate((tid) => {
    const k = 'travel-checklist-data-v1'; const d = JSON.parse(localStorage.getItem(k));
    const t = new Date(Date.now() + 10 * 864e5); const s = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    Object.assign(d.trips[tid], { startDate: s, endDate: s }); localStorage.setItem(k, JSON.stringify(d));
  }, tid);
  await p.reload(); await p.waitForTimeout(2500); // stats update after a second
  await p.goto(URL0 + '#/trips'); await p.waitForTimeout(800);
  const early = await p.locator('.banner.early').innerText().catch(() => '');
  ok(/in 10 days/.test(early) && /to book or arrange/.test(early), 'early nudge: ' + early.replace(/\n/g, ' / '));
  await p.screenshot({ path: SS + '3-trips.png' });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
