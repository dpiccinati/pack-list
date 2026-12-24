const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'gn-');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  await p.route('**/firebase-config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/geocoding-api.open-meteo.com/**', r => r.fulfill({ contentType: 'application/json', body: '{"results":[]}' }));
  await p.route('**/api.open-meteo.com/**', r => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(APP); await p.waitForTimeout(800);
  // New demo data: skip "Who travels with you?" (the starter Library loads on its own).
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800);
  await p.evaluate(() => localStorage.setItem('pack-list-game-v1', JSON.stringify({ mode: 'gnome', tone: 'savage' }))); await p.reload(); await p.waitForTimeout(800);
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  await p.screenshot({ path: SS + '1-start.png' });
  // pretend the race started 4 days ago
  await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('pack-list-game-v1')); for (const r of Object.values(g.races)) r.start -= 4 * 864e5; localStorage.setItem('pack-list-game-v1', JSON.stringify(g)); });
  await p.reload(); await p.waitForTimeout(1200);
  await p.screenshot({ path: SS + '2-ahead.png' });
  await p.locator('text=PACK').first().click(); await p.waitForTimeout(600);
  // Pack opens on "My list" the first time; these checks want everyone.
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  for (let i = 0; i < 8; i++) { await p.locator('.check:not(.on)').first().click(); await p.waitForTimeout(150); }
  await p.waitForTimeout(500);
  await p.screenshot({ path: SS + '3-pack.png' });
  ok(/Gnome \d+%/.test(await p.locator('.route-strip .rs-line').innerText()), 'route strip shows the race');
  ok(await p.locator('.route-strip .rs-dot.you').count() === 1 && await p.locator('.route-strip .rs-gnome').count() === 1, 'you and the gnome on the route');
  await p.click('.filter-btn'); await p.click('.sheet button:has-text("Actions for shown items")'); await p.click('text=Mark shown items packed'); await p.waitForTimeout(1500);
  await p.screenshot({ path: SS + '4-victory.png' });
  ok((await p.locator('.victory').innerText().catch(() => '')).includes('unlocked'), 'victory unlocks a gnome');
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(400); await p.goto(APP + '#/settings'); await p.waitForTimeout(800);
  await p.locator('.card:has-text("Games")').screenshot({ path: SS + '5-settings.png' });
  await b.close();
  done(errs);
})();
