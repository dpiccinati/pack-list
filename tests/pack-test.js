// Pack tab (plan section 2): opens on "My list", person chips + Filter sheet,
// one row per item with a check chip per person. Demo mode, no Firebase needed.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'pk-');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(APP); await p.waitForTimeout(800);
  // "Who travels with you?": add two more people here.
  for (const [n, k] of [['Sam', 'Adult'], ['Mia', 'Kid']]) {
    await p.fill('.welcome-add > input', n); await p.click(`.add-person-row .segmented button:text-is("${k}")`); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(300);
  }
  await p.click('button:text-is("Done")'); await p.waitForTimeout(800);
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(800);

  const prow = p.locator('.chip-row[aria-label="Person"]');
  // Read inside the page in one go: a redraw between finding and reading the chips garbles them.
  const onChips = () => p.evaluate(() => [...document.querySelectorAll('.chip-row[aria-label="Person"] .chip.on')].map((c) => c.firstChild.textContent));
  eq(await onChips(), ['Shared', 'Me'], 'opens on my list');
  const firstY = await p.locator('.group .item').first().evaluate((el) => el.getBoundingClientRect().top);
  // The trip header's scene (~145px until the page scrolls) and the route strip
  // (64px, pinned) sit above it; the list still starts in the top two thirds.
  ok(firstY < (await p.evaluate(() => innerHeight)) * 0.66, 'first item in the top two thirds (' + Math.round(firstY) + ')');
  await p.screenshot({ path: SS + '1-my-list.png' });

  // Everyone: duplicate rows merge into one row with a chip per person.
  await prow.locator('.chip:has-text("Everyone")').click(); await p.waitForTimeout(400);
  const merged = p.locator('.item.merged');
  ok(await merged.count() > 10, 'duplicate rows merge: ' + await merged.count());
  const row = merged.first();
  const name = await row.locator('.item-name').innerText();
  ok((await row.locator('.pchip').allInnerTexts()).length >= 2, 'merged row has a chip per person');
  const before = await p.locator('.pack-strip strong').innerText();
  await row.locator('.pchip').first().click(); await p.waitForTimeout(400);
  const same = p.locator('.item.merged', { has: p.locator(`.item-name:text-is("${name.split('\n')[0]}")`) }).first();
  const n0 = parseInt(before, 10);
  ok(parseInt(await p.locator('.pack-strip strong').innerText(), 10) === n0 + 1 && await same.locator('.pchip.on').count() === 1, 'one chip packs one person');
  await same.locator('.check').click(); await p.waitForTimeout(400);
  ok(parseInt(await p.locator('.pack-strip strong').innerText(), 10) === n0 + 2 && await same.count() === 0, 'box packs everyone on the row, and it tucks away');
  await p.screenshot({ path: SS + '2-merged.png' });

  // One person chosen: their items plus Shared, in normal rows.
  await prow.locator('.chip:has-text("Sam")').click(); await p.waitForTimeout(400);
  eq(await p.locator('.item.merged').count(), 0, 'one person: no merged rows');
  const sharedRows = p.locator('.group .item .meta', { hasText: /^Shared/ });
  eq(await onChips(), ['Shared', 'Sam'], 'a name turns on Shared too');
  ok(await sharedRows.count() > 5, 'Sam\'s list shows Shared items: ' + await sharedRows.count());
  await p.locator('.fab').click(); await p.waitForTimeout(400);
  ok(await p.locator('.sheet select').evaluateAll((els) => els.some((el) => el.value === 'Sam')), 'a new item on Sam\'s list starts out as Sam\'s');
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(400);
  await prow.locator('.chip:has-text("Shared")').click(); await p.waitForTimeout(300);
  ok((await onChips()).join() === 'Sam' && await sharedRows.count() === 0, 'Shared can be turned off');
  await prow.locator('.chip:has-text("Everyone")').click(); await p.waitForTimeout(300);

  // Search button: a box opens above the list and narrows it as you type.
  await p.click('.search-btn'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.activeElement?.id === 'pack-search'), 'search box opens focused');
  await p.keyboard.type('sock'); await p.waitForTimeout(400);
  ok((await p.locator('.group .item .item-name').allInnerTexts()).every((t) => /sock/i.test(t)) && await p.locator('.group .item').count() > 0, 'search narrows the list');
  await p.click('.search-btn'); await p.waitForTimeout(300);
  eq(await p.locator('#pack-search').count(), 0, 'closing search clears it');
  // Filter sheet: status, group by.
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.screenshot({ path: SS + '3-filter.png' });
  await p.click('.sheet .segmented button:text-is("Packed")'); await p.waitForTimeout(300);
  await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(400);
  eq(await p.locator('.filter-btn').innerText(), 'Filter · 1', 'filter count');
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.click('.sheet button:text-is("Clear filters")'); await p.waitForTimeout(400);
  ok(await p.locator('.filter-btn').innerText() === 'Filter' && await p.locator('.group .item').count() > 20, 'clear filters');
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.click('.sheet .segmented button:text-is("Person")'); await p.waitForTimeout(300);
  await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(400);
  ok(await p.locator('.item.merged').count() === 0, 'group by person: no merged rows');
  eq(await p.locator('.group-name').allInnerTexts(), ['SHARED', 'ME', 'SAM', 'MIA'], 'person groups');

  // Switching tabs keeps the chosen filter.
  await prow.locator('.chip:has-text("Mia")').click(); await p.waitForTimeout(300);
  await p.locator('.trip-tab:has-text("Overview")').click(); await p.waitForTimeout(400);
  await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(400);
  eq(await onChips(), ['Shared', 'Mia'], 'person filter kept across tabs');

  // A person's bar on the Overview opens the same list; Shared's opens only Shared.
  for (const [who, want] of [['Sam', ['Shared', 'Sam']], ['Shared', ['Shared']]]) {
    await p.locator('.trip-tab:has-text("Overview")').click(); await p.waitForTimeout(400);
    await p.locator('.pbar', { hasText: who }).click(); await p.waitForTimeout(500);
    eq(await onChips(), want, 'Overview bar: ' + who);
  }

  // No Shared items left: Shared has no button, so the list goes back to Everyone, never empty.
  // Someone else removes them while the Filter sheet is open: its actions still cover only Shared.
  const sharedCount = await p.locator('.group .item').count();
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.evaluate(async (url) => {
    const { S, render } = await import(url);
    S.t.entries = S.t.entries.filter((e) => e.person !== 'Shared');
    render();
  }, new URL('ui.js', APP).href);
  await p.waitForTimeout(400);
  await p.click('.sheet button:has-text("Actions for shown items")'); await p.waitForTimeout(400);
  ok((await p.locator('.sheet h2').allInnerTexts()).some((t) => t.startsWith(sharedCount + ' items shown')), 'bulk actions stay on the Shared items: ' + sharedCount);
  await p.click('.menu-item:has-text("Delete shown items")'); await p.waitForTimeout(600);
  eq(await prow.locator('.chip:has-text("Shared")').count(), 0, 'no Shared button without Shared items');
  eq(await onChips(), ['Everyone'], 'deleting the last Shared items goes back to Everyone');
  await prow.locator('.chip:has-text("Sam")').click(); await p.waitForTimeout(300);
  eq(await onChips(), ['Sam'], 'a name still works without Shared items');
  await prow.locator('.chip:has-text("Sam")').click(); await p.waitForTimeout(300);
  ok((await onChips()).join() === 'Everyone' && await p.locator('.group .item').count() > 20, 'tapping the name off goes back to Everyone');
  await b.close();
  done(errs);
})();
