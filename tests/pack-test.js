// Pack tab (plan section 2): opens on "My list", person chips + Filter sheet,
// one row per item with a check chip per person. Demo mode, no Firebase needed.
const { chromium, devices } = require('playwright');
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
  await p.goto('http://localhost:8124/'); await p.waitForTimeout(800);
  // "Who travels with you?": add two more people here.
  for (const [n, k] of [['Sam', 'Adult'], ['Mia', 'Kid']]) {
    await p.fill('.welcome-add > input', n); await p.click(`.add-person-row .segmented button:text-is("${k}")`); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(300);
  }
  await p.click('button:text-is("Done")'); await p.waitForTimeout(800);
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(800);

  const prow = p.locator('.chip-row[aria-label="Person"]');
  const onChips = async () => prow.locator('.chip.on').allInnerTexts();
  console.log('opens on:', await onChips());
  const firstY = await p.locator('.group .item').first().evaluate((el) => el.getBoundingClientRect().top);
  console.log('first item top:', Math.round(firstY), 'of', await p.evaluate(() => innerHeight), '(want top half)');
  await p.screenshot({ path: SS + '1-my-list.png' });

  // Everyone: duplicate rows merge into one row with a chip per person.
  await prow.locator('.chip:has-text("Everyone")').click(); await p.waitForTimeout(400);
  const merged = p.locator('.item.merged');
  console.log('merged rows:', await merged.count());
  const row = merged.first();
  const name = await row.locator('.item-name').innerText();
  console.log('first merged:', name.split('\n')[0], 'chips:', await row.locator('.pchip').allInnerTexts());
  const before = await p.locator('.pack-strip strong').innerText();
  await row.locator('.pchip').first().click(); await p.waitForTimeout(400);
  const same = p.locator('.item.merged', { has: p.locator(`.item-name:text-is("${name.split('\n')[0]}")`) }).first();
  console.log('after one chip:', before, '->', await p.locator('.pack-strip strong').innerText(), 'on chips:', await same.locator('.pchip.on').count());
  await same.locator('.check').click(); await p.waitForTimeout(400);
  console.log('after box (all):', await p.locator('.pack-strip strong').innerText(), 'row packed:', await same.evaluate((el) => el.classList.contains('packed')));
  await p.screenshot({ path: SS + '2-merged.png' });

  // One person chosen: normal rows again.
  await prow.locator('.chip:has-text("Sam")').click(); await p.waitForTimeout(400);
  console.log('Sam only -> merged rows:', await p.locator('.item.merged').count());
  await prow.locator('.chip:has-text("Everyone")').click(); await p.waitForTimeout(300);

  // Filter sheet: search, status, group by.
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.screenshot({ path: SS + '3-filter.png' });
  await p.fill('.sheet input[type=search]', 'sock'); await p.waitForTimeout(300);
  await p.click('.sheet .segmented button:text-is("Packed")'); await p.waitForTimeout(300);
  await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(400);
  console.log('filter button:', await p.locator('.filter-btn').innerText(), '| rows:', await p.locator('.group .item').count());
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.click('.sheet button:text-is("Clear filters")'); await p.waitForTimeout(400);
  console.log('after clear:', await p.locator('.filter-btn').innerText(), '| rows:', await p.locator('.group .item').count());
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.click('.sheet .segmented button:text-is("Person")'); await p.waitForTimeout(300);
  await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(400);
  console.log('grouped by person -> merged rows:', await p.locator('.item.merged').count(), 'groups:', (await p.locator('.group-name').allInnerTexts()).join(', '));

  // Switching tabs keeps the chosen filter.
  await prow.locator('.chip:has-text("Mia")').click(); await p.waitForTimeout(300);
  await p.locator('.trip-tab:has-text("Overview")').click(); await p.waitForTimeout(400);
  await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(400);
  console.log('back on Pack:', await onChips());
  console.log('errors', errs);
  await b.close();
})();
