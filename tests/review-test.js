// Post-trip review: wished-you'd-packed goes into the Library, never-used leaves the trip type. Demo mode (8125).
const { chromium, devices } = require('playwright');
const { DEMO } = require('./urls.js');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'review-');
const URL0 = DEMO;
const fails = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
const K = 'travel-checklist-data-v1';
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
  await p.fill('.sheet input >> nth=0', 'Last ski');
  await p.click('.sheet .chip:text-is("Ski")');
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1200);
  const tid = p.url().split('/trip/')[1].split('/')[0];
  // Ended last week, everything packed.
  const packedName = await p.evaluate(({ tid, K }) => {
    const d = JSON.parse(localStorage.getItem(K));
    const day = (n) => { const t = new Date(Date.now() - n * 864e5); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
    Object.assign(d.trips[tid], { startDate: day(10), endDate: day(7) });
    for (const e of Object.values(d[`trips/${tid}/entries`])) e.status = 'packed';
    localStorage.setItem(K, JSON.stringify(d));
    return Object.values(d.items).find((i) => (i.tripTypes || []).includes('Ski') && i.category !== 'Before You Leave').name;
  }, { tid, K });
  await p.goto(URL0 + '#/trips'); await p.reload(); await p.waitForTimeout(1200);
  ok(await p.locator('.banner.review').count() === 1, 'review banner on Trips');
  await p.screenshot({ path: SS + '1-trips.png' });
  await p.click('.banner.review .remind-main'); await p.waitForTimeout(1000);
  ok(await p.locator('.review-card').count() === 1, 'review card on Overview');
  await p.click('.review-card button:has-text("Review this trip")'); await p.waitForTimeout(500);
  await p.fill('.sheet input[placeholder="e.g. Phone charger"]', 'Hand warmers');
  await p.click('.sheet button:text-is("Add")'); await p.waitForTimeout(200);
  await p.locator(`.sheet .chip:text-is("${packedName}")`).first().click();
  await p.screenshot({ path: SS + '2-sheet.png' });
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(800);
  const after = await p.evaluate(({ tid, K, packedName }) => {
    const d = JSON.parse(localStorage.getItem(K));
    const items = Object.values(d.items);
    return { warmers: items.find((i) => i.name === 'Hand warmers'), unused: items.find((i) => i.name === packedName), reviewed: d.trips[tid].reviewed };
  }, { tid, K, packedName });
  ok(after.warmers && after.warmers.tripTypes.includes('Ski'), 'wish added to Library for Ski');
  ok(after.unused && !after.unused.tripTypes.includes('Ski'), `"${packedName}" no longer added to Ski trips`);
  ok(after.reviewed === true, 'trip marked reviewed');
  ok(await p.locator('.review-card').count() === 0, 'review card gone');
  await p.waitForTimeout(1200);
  ok(await p.locator('.sheet h2:has-text("Enjoying PackTogether?")').count() === 1, 'asks Enjoying PackTogether? once after the review');
  await p.click('.sheet button:text-is("Love it")'); await p.waitForTimeout(400);
  ok(await p.locator('.sheet button:has-text("Share PackTogether")').count() === 1, 'Love it offers to share');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
