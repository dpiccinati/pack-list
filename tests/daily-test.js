// Everyday details: a trip stays current through its last evening, a kid's device can't
// edit or delete items, and the Pack list starts near the top. Demo mode.
const { chromium, devices } = require('playwright');
const { APP: U } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'daily-');
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (opts) => {
    const p = await (await b.newContext({ ...devices['iPhone 13'], ...opts })).newPage(); p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('1234') : d.accept()));
    await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
    await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
    return p;
  };
  const make = async (p, name, from, to) => {
    await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
    await p.fill('.sheet input >> nth=0', name);
    if (from) { await p.locator('.sheet input[type=date]').nth(0).fill(from); await p.locator('.sheet input[type=date]').nth(1).fill(to); }
    await p.click('.sheet .chip:text-is("Beach")'); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  };

  // 6 pm in California is already tomorrow in UTC.
  const e = await open({ timezoneId: 'America/Los_Angeles' });
  await e.clock.install({ time: new Date('2027-01-05T18:00:00-08:00') });
  await e.goto(U); await e.click('button:has-text("Skip for now")'); await e.waitForTimeout(500);
  await make(e, 'Ends today', '2027-01-02', '2027-01-05');
  await e.goto(U + '#/trips'); await e.waitForTimeout(500);
  eq([await e.locator('.trip-list:not(.past) .hero-name').allTextContents(), await e.locator('text=Past trips').count()], [['Ends today'], 0], 'a trip ending today isn’t past yet at 6 pm');

  const p = await open();
  await p.goto(U); await p.waitForTimeout(700);
  for (const [n, k] of [['Sam', 'Adult'], ['Mia', 'Kid'], ['Leo', 'Kid'], ['Zoe', 'Kid']]) { await p.fill('.welcome-add > input', n); await p.click(`.add-person-row .segmented button:text-is("${k}")`); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(250); }
  await p.click('button:text-is("Done")'); await p.waitForTimeout(500);
  await make(p, 'Beach week'); const url = p.url();
  await p.click('.trip-tab:has-text("Pack")'); await p.waitForTimeout(600);
  await p.screenshot({ path: SS + 'pack.png' });
  const y = (await p.locator('.item').first().boundingBox()).y, vh = p.viewportSize().height;
  ok(y < vh * 0.52, `the first item starts in the top half (${Math.round(y / vh * 100)}%)`);
  const w = p.viewportSize().width;
  const fit = await p.locator('.chip-row[aria-label="Person"] .chip').evaluateAll((els, w) => els.filter((x) => x.getBoundingClientRect().right <= w).length, w);
  ok(fit >= 4, `at least four list buttons fit (${fit})`);
  eq(await p.locator('.th-mini').evaluate((x) => getComputedStyle(x).opacity), '1', 'the slim bar shows the trip name');
  await p.locator('.item-main').first().click(); await p.waitForTimeout(400);
  eq(await p.locator('.sheet h2').innerText(), 'Edit item', 'a grown-up edits by tapping a row');
  await p.locator('.sheet [aria-label=Close]').click(); await p.waitForTimeout(400);

  // Set the device to Zoe.
  await p.goto(U + '#/settings/devices'); await p.waitForTimeout(400); await p.selectOption('[aria-label="Who uses this device"]', 'Zoe'); await p.waitForTimeout(500);
  await p.goto(url + '/pack'); await p.reload(); await p.waitForTimeout(1200);
  ok(/Your list/.test(await p.locator('.pack-strip-text').innerText()), 'the kid’s list opens first');
  const entries = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('travel-checklist-data-v1')); const k = Object.keys(d).find((x) => x.endsWith('/entries')); const v = Object.values(d[k]); return [v.length, v.filter((x) => x.status === 'packed').length]; });
  const n = await entries();
  await p.locator('.item:not(.merged) .item-main').first().click(); await p.waitForTimeout(500);
  eq([await p.locator('.sheet').count(), await entries()], [0, [n[0], n[1] + 1]], 'tapping a row on a kid’s device packs it instead of editing');
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  await p.locator('.item.merged .item-name-btn').first().click(); await p.waitForTimeout(400);
  eq(await p.locator('.sheet').count(), 0, 'nor a row for several people');
  await p.click('.filter-btn'); await p.waitForTimeout(400);
  await p.locator('.sheet [aria-label=Close]').click(); await p.waitForTimeout(400);
  await p.click('[aria-label="Trip options"]'); await p.click('.menu-item:has-text("Add to calendar")'); await p.waitForTimeout(400);
  eq(await p.locator('.sheet h2:text-is("Edit trip")').count(), 0, 'nor Edit trip, by the calendar’s back door');
  await p.goto(url); await p.waitForTimeout(500);
  eq(await p.locator('button:has-text("Add where"), button:has-text("Set weather")').count(), 0, 'nor by the weather card');
  await p.goto(url + '/pack'); await p.waitForTimeout(500); await p.click('.filter-btn'); await p.waitForTimeout(400);
  ok(!/Actions for shown items|Manage bags/.test(await p.locator('.sheet').innerText()), 'no bulk delete in the kid’s Filter');
  await b.close(); done(errs);
})();
