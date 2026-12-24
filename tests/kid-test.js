// Kid mode: every check-off gets stickers and a show, the shows vary, none of them
// block a tap, and finishing a list celebrates even with no game. Demo mode.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'kid-');
const K = 'travel-checklist-data-v1';
(async () => {
  const b = await chromium.launch();
  const errs = [];
  async function open(opts = {}) {
    const ctx = await b.newContext({ ...devices['iPhone 13'], ...opts });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
    await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
    await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.fill('.welcome-add > input', 'Mia'); await p.click('.add-person-row .segmented button:text-is("Kid")'); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(300);
    await p.click('button:text-is("Done")'); await p.waitForTimeout(800);
    await p.click('text=New trip'); await p.waitForTimeout(700);
    await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
    await p.locator('.sheet .chip:text-is("Ski")').tap();
    await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
    await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(600);
    const prow = p.locator('.chip-row[aria-label="Person"]');
    await prow.locator('.chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
    await prow.locator('.chip:has-text("Mia")').click(); await p.waitForTimeout(400);
    // Record every show inside the page, so a slow machine can't miss one.
    await p.evaluate(() => {
      window.__shows = []; window.__most = 0; window.__party = [];
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) {
        if (n.classList?.contains('kidshow')) { window.__shows.push(n.dataset.show); window.__most = Math.max(window.__most, document.querySelectorAll('.kidshow').length); }
        if (n.classList?.contains('celebrate')) window.__party.push(n.textContent);
      } }).observe(document.body, { childList: true });
    });
    return p;
  }
  const kidOn = (p) => p.evaluate(async () => { (await import('./game.js')).setGamePrefs({ kid: true }); });
  const next = (p) => p.locator('.item:not(.packed) .check').first();

  const p = await open();
  await next(p).click(); await p.waitForTimeout(400);
  eq(await p.evaluate(() => window.__shows.length), 0, 'Kid mode off: no show');

  await kidOn(p); await p.waitForTimeout(300);
  for (let i = 0; i < 10; i++) {
    await next(p).click(); await p.waitForTimeout(i < 5 ? 900 : 200);
    if (i < 5) await p.screenshot({ path: `${SS}${i + 1}-${(await p.evaluate(() => window.__shows.at(-1)))}.png` });
  }
  const shows = await p.evaluate(() => window.__shows);
  eq(shows.length, 10, 'one show per check-off, even tapping fast');
  eq(new Set(shows.slice(0, 5)).size, 5, 'the first five are all different: ' + shows.slice(0, 5));
  ok(shows.every((s, i) => s !== shows[i - 1]), 'never the same one twice in a row');
  eq(await p.evaluate(() => window.__most), 1, 'only one show at a time');
  ok(await p.evaluate(() => { const el = document.querySelector('.kidshow'); return !el || getComputedStyle(el).pointerEvents === 'none'; }), 'shows never take a tap');
  await p.waitForTimeout(3000);
  eq(await p.locator('.kidshow, .burst').count(), 0, 'shows clean up after themselves');
  await p.locator('.packed-toggle').first().click(); await p.waitForTimeout(300); // packed items tuck away
  await p.locator('.item.packed .check').first().click(); await p.waitForTimeout(400);
  eq(await p.evaluate(() => window.__shows.length), 10, 'unchecking plays nothing');

  // Finish Mia's list with no game picked.
  await p.evaluate((K) => {
    const d = JSON.parse(localStorage.getItem(K));
    const es = Object.entries(d).filter(([k]) => /trips\/.*\/entries$/.test(k)).flatMap(([, v]) => Object.values(v)).filter((e) => e.person === 'Mia' && e.category !== 'Before You Leave' && !e.todo);
    es.slice(1).forEach((e) => { e.status = 'packed'; }); es[0].status = 'pack';
    localStorage.setItem(K, JSON.stringify(d));
  }, K);
  await p.reload(); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__party = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.classList?.contains('celebrate')) window.__party.push(n.textContent); }))).observe(document.body, { childList: true }); });
  const prow = p.locator('.chip-row[aria-label="Person"]');
  await prow.locator('.chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  await prow.locator('.chip:has-text("Mia")').click(); await p.waitForTimeout(400);
  if (await prow.locator('.chip.on:has-text("Shared")').count()) { await prow.locator('.chip:has-text("Shared")').click(); await p.waitForTimeout(300); }
  eq(await p.locator('.item:not(.packed)').count(), 1, 'one item left');
  await next(p).click(); await p.waitForTimeout(1000);
  await p.screenshot({ path: SS + 'party.png' });
  const party = await p.evaluate(() => window.__party);
  ok(party.length === 1 && party[0].includes('Mia is PACKED!'), 'finishing with no game still celebrates, once: ' + party);

  // A Gnome race he has already won has no sheet of its own, so the party still plays.
  await p.evaluate((K) => {
    const id = location.hash.split('/')[2], d = JSON.parse(localStorage.getItem(K));
    const es = Object.values(d[`trips/${id}/entries`]).filter((e) => e.person === 'Mia' && e.category !== 'Before You Leave' && !e.todo);
    es.forEach((e) => { e.status = 'packed'; }); es[0].status = 'pack';
    localStorage.setItem(K, JSON.stringify(d));
    localStorage.setItem('pack-list-game-v1', JSON.stringify({ def: 'gnome', kid: true, playAs: 'Mia', level: 'normal', races: { [id]: { start: Date.now() - 9e8, p0: 0, level: 'normal', result: 'lost' } } }));
  }, K);
  await p.reload(); await p.waitForTimeout(1200);
  await prow.locator('.chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  await prow.locator('.chip:has-text("Mia")').click(); await p.waitForTimeout(400);
  await prow.locator('.chip:has-text("Shared")').click(); await p.waitForTimeout(300);
  await next(p).click(); await p.waitForTimeout(800);
  eq([await p.locator('.celebrate').count(), await p.locator('.sheet').count()], [1, 0], 'finishing after the gnome won still celebrates');

  // Reduce Motion: just the gnome, holding still.
  const q = await open({ reducedMotion: 'reduce' });
  await kidOn(q); await q.waitForTimeout(300);
  for (let i = 0; i < 3; i++) { await next(q).click(); await q.waitForTimeout(500); }
  eq(await q.evaluate(() => window.__shows), ['dance', 'dance', 'dance'], 'Reduce Motion: only the gnome');
  eq(await q.locator('.kf-dancer img').evaluate((el) => getComputedStyle(el).animationName), 'none', 'Reduce Motion: he holds still');
  await q.screenshot({ path: SS + 'still.png' });
  await b.close();
  done(errs);
})();
