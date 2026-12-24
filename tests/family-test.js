const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'fr-');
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
  // New families start with no people: add the ones this test races with.
  await p.goto(APP + '#/settings'); await p.waitForTimeout(500);
  for (const [n, k] of [['David', 'Adult'], ['Max', 'Kid'], ['Leo', 'Kid']]) {
    await p.fill('.add-person > input', n); await p.click(`.add-person-row .segmented button:text-is("${k}")`); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(300);
  }
  await p.goto(APP + '#/trips'); await p.waitForTimeout(500);
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  await p.click('[aria-label="Trip options"]'); await p.click('.menu-item:has-text("Game")'); await p.waitForTimeout(400);
  await p.click('.sheet .mode-opt:has-text("Crew race")'); await p.waitForTimeout(400);
  await p.screenshot({ path: SS + '1-sheet.png' });
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(400);
  await p.locator('text=PACK').first().click(); await p.waitForTimeout(600);
  // Pack opens on "My list" the first time; these checks want everyone.
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  // claim a shared job for Max and pack it
  const prow = p.locator('.chip-row[aria-label="Person"]');
  await prow.locator('.chip:has-text("Shared")').click(); await p.waitForTimeout(300);
  await p.locator('.claim').first().click(); await p.waitForTimeout(300);
  await p.click('.menu-item:has-text("Max")'); await p.waitForTimeout(400);
  await p.locator('.item:has(.claim.on) .check').first().click(); await p.waitForTimeout(400);
  await p.screenshot({ path: SS + '2-claim.png' });
  // Leo finishes everything; David packs a few
  await prow.locator('.chip:has-text("Shared")').click(); await prow.locator('.chip:has-text("Leo")').click(); await p.waitForTimeout(300);
  await p.click('.filter-btn'); await p.click('.sheet button:has-text("Actions for shown items")'); await p.click('text=Mark shown items packed'); await p.waitForTimeout(800);
  await prow.locator('.chip:has-text("Leo")').click(); await prow.locator('.chip:has-text("David")').click(); await p.waitForTimeout(300);
  for (let i = 0; i < 12; i++) { await p.locator('.check:not(.on)').first().click(); await p.waitForTimeout(120); }
  await p.waitForTimeout(1500);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  await p.evaluate(() => scrollTo(0, 0));
  await p.screenshot({ path: SS + '3-pack.png' });
  const dots = await p.locator('.route-strip .rs-dot').evaluateAll((els) => els.map((e) => ({ t: e.textContent, x: e.getBoundingClientRect().x, kid: e.classList.contains('kid') })));
  const at = (t) => dots.find((d) => d.t === t);
  ok(dots.length === 4 && at('ME') && at('LE')?.x > at('DA')?.x && at('LE').kid && at('MA').kid && !at('DA').kid, 'route: Leo out front, kids marked ' + JSON.stringify(dots));
  const gx = await p.locator('.route-strip .rs-gnome').evaluate((e) => e.getBoundingClientRect().x);
  ok(Math.abs(gx - at('LE').x) < 40, 'route: gnome walks with the leader');
  await p.locator('.route-strip').click(); await p.waitForTimeout(400);
  ok(await p.locator('.sheet .score-row').count() === dots.length, 'tapping the route opens the scoreboard');
  await p.locator('.sheet [aria-label="Close"]').click(); await p.waitForTimeout(400);
  await p.locator('text=OVERVIEW').first().click(); await p.waitForTimeout(600);
  await p.locator('.gnome-card').screenshot({ path: SS + '4-board.png' });
  const board = (await p.locator('.score-row').allInnerTexts()).map((t) => t.replace(/\n/g, ' '));
  ok(board[0].includes('Leo') && board[0].includes('100%') && board.some((r) => r.includes('Max') && r.includes('shared jobs') && r.includes('+2')), 'scoreboard: ' + board.join(' | '));
  // kid mode burst
  await p.click('.gnome-card [aria-label="Game settings"]'); await p.waitForTimeout(400);
  await p.click('.sheet .check-line:has-text("Kid mode") input'); await p.waitForTimeout(300);
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(400);
  await p.locator('text=PACK').first().click(); await p.waitForTimeout(600);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Max")').click(); await p.waitForTimeout(300);
  await p.click('.filter-btn'); await p.click('.sheet button:has-text("Actions for shown items")'); await p.click('text=Mark shown items packed'); await p.waitForTimeout(600);
  await p.locator('.packed-toggle').first().click(); await p.waitForTimeout(300);
  await p.locator('.check.on').first().click(); await p.waitForTimeout(300);
  await p.locator('.check:not(.on)').first().click(); await p.waitForTimeout(450);
  await p.screenshot({ path: SS + '5-kid.png' });
  ok(await p.locator('.celebrate').count() === 1 && await p.locator('.burst').count() > 0, 'kid mode celebrates');
  await p.waitForTimeout(3300);
  await p.goto(APP + '#/settings'); await p.waitForTimeout(800);

  await p.locator('.card:has-text("Games")').first().screenshot({ path: SS + '6-settings.png' });
  await b.close();
  done(errs);
})();
