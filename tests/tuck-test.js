// Pack tab: packed items tuck into a closed "Packed" row at the end of each
// section, and can be opened and unchecked there. Demo mode, no Firebase needed.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'tk-');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.fill('.welcome-add > input', 'Sam'); await p.click('.add-person-row .segmented button:text-is("Adult")'); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(300);
  await p.click('button:text-is("Done")'); await p.waitForTimeout(800);
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(800);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(400);

  // Follow one section by its name; it has shared rows (Me + Sam).
  const title = await p.locator('.group:has(.item.merged) .group-name').first().textContent();
  const sec = p.locator('.group', { has: p.locator(`.group-name:text-is("${title}")`) });
  const rows = sec.locator('.item'), toggle = sec.locator('.packed-toggle');
  const total = await rows.count();
  eq(await p.locator('.packed-toggle').count(), 0, 'nothing packed: no Packed row');

  // Packed for one of two people: the row stays out.
  const row = sec.locator('.item.merged').first();
  const name = (await row.locator('.item-name').evaluate((el) => el.firstChild.textContent));
  const mine = sec.locator('.item', { has: p.locator('.item-name', { hasText: name }) });
  await row.locator('.pchip').first().click(); await p.waitForTimeout(300);
  ok(await rows.count() === total && await toggle.count() === 0, 'half-packed row stays on the list');
  await sec.locator('.item.merged:has(.pchip.on) .check').click(); await p.waitForTimeout(300);
  eq([await rows.count(), await toggle.innerText(), await toggle.getAttribute('aria-expanded')], [total - 1, 'Packed · 1', 'false'], 'fully packed row tucks away, closed');
  eq(await p.locator('.packed-toggle').count(), 1, 'other sections are unchanged');
  await p.screenshot({ path: SS + '1-closed.png' });

  // Open it, and uncheck from there.
  await toggle.click(); await p.waitForTimeout(300);
  ok(await rows.count() === total && await rows.last().evaluate((el) => el.classList.contains('packed') && el.previousElementSibling.classList.contains('packed-toggle')), 'opens below the rest');
  await p.screenshot({ path: SS + '2-open.png' });
  await sec.locator('.item:not(.packed) .check').first().click(); await p.waitForTimeout(1500);
  eq([await toggle.innerText(), await sec.locator('.item.packed').count()], ['Packed · 2', 2], 'stays open as more gets packed');
  await sec.locator('.item.packed', { has: p.locator('.item-name', { hasText: name }) }).first().locator('.check').click(); await p.waitForTimeout(300);
  ok(await toggle.innerText() === 'Packed · 1' && await mine.first().evaluate((el) => !el.classList.contains('packed')), 'unchecking puts it back on the list');
  await toggle.click(); await p.waitForTimeout(300);
  eq(await rows.count(), total - 1, 'closes again');

  // Search and the Packed filter show packed items without opening anything.
  await sec.locator('.item').first().locator('.check').click(); await p.waitForTimeout(300);
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.click('.sheet .segmented button:text-is("Packed")'); await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(400);
  ok(await rows.count() === 2 && await p.locator('.packed-toggle').count() === 0, 'Packed filter lists them');
  const packedName = await rows.first().locator('.item-name').evaluate((el) => el.firstChild.textContent);
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.click('.sheet button:text-is("Clear filters")'); await p.waitForTimeout(400);
  await p.click('.search-btn'); await p.waitForTimeout(300);
  await p.keyboard.type(packedName); await p.waitForTimeout(400);
  ok(await sec.locator('.item.packed').count() >= 1 && await p.locator('.packed-toggle').count() === 0, 'search finds packed items');
  await p.click('.search-btn'); await p.waitForTimeout(300);

  // Bulk actions leave tucked items alone; "not packed" reaches them.
  const dialogs = []; p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
  const bulk = async (label) => { await p.click('.filter-btn'); await p.waitForTimeout(300); await p.click('.sheet button:has-text("Actions for shown items")'); await p.waitForTimeout(300); await p.click(`.menu-item:has-text("${label}")`); await p.waitForTimeout(500); };
  const stored = () => p.evaluate(() => { const es = Object.entries(JSON.parse(localStorage.getItem('travel-checklist-data-v1'))).filter(([k]) => /trips\/.*\/entries$/.test(k)).flatMap(([, v]) => Object.values(v)).filter((e) => e.category !== 'Before You Leave' && !e.todo); return [es.length, es.filter((e) => e.status === 'packed').length]; });
  const saved = await p.evaluate(() => localStorage.getItem('travel-checklist-data-v1'));
  const back = async () => { await p.evaluate((d) => localStorage.setItem('travel-checklist-data-v1', d), saved); await p.reload(); await p.waitForTimeout(1200); await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(400); };
  const [, nPacked] = await stored();
  ok(nPacked > 0, 'setup: some items are tucked away: ' + nPacked);
  await bulk('Delete shown items');
  eq(await stored(), [nPacked, nPacked], 'Delete shown items keeps the tucked ones');
  ok(/tucked under Packed will stay/.test(dialogs.at(-1)), 'and says so: ' + dialogs.at(-1));
  await back(); await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Sam")').click(); await p.waitForTimeout(400);
  await bulk('Delete shown items');
  ok(/are Shared, so the whole crew/.test(dialogs.at(-1)), 'one person’s list warns about Shared: ' + dialogs.at(-1));
  await back(); await bulk('Mark all not packed');
  eq((await stored())[1], 0, 'not packed reaches tucked items');
  await back();

  // A finished section is just the Packed row.
  while (await rows.count()) { await rows.first().locator('.check').click(); await p.waitForTimeout(150); }
  eq(await toggle.innerText(), `Packed · ${total}`, 'finished section shows only its Packed row');
  await sec.scrollIntoViewIfNeeded(); await p.screenshot({ path: SS + '3-done.png' });
  await b.close();
  done(errs);
})();
