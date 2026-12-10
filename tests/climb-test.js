// Climbing gnome in the trip header scene: one trip per theme. He starts at
// the bottom, goes up as items are packed (flipping frames while he moves),
// and shows his winning picture at 100%. Screenshots in light and dark.
const { chromium, devices } = require('playwright');
const { ok, done } = require('./lib');
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const SS = path.join(__dirname, 'out', 'climb-');
// [trip name, trip type, theme, outfit, move]
const TRIPS = [
  ['Tahoe', 'Ski', 'snow', 'snow', 'hike'],
  ['Desolation', 'Backpacking', 'earth', 'pack', 'climb'],
  ['Maui', 'Beach', 'sand', 'beach', 'climb'],
  ['Shasta Lake', 'Lake & Boating', 'water', 'beach', 'hike'],
  ['Paris', 'General Travel', 'trail', 'base', 'hike'],
];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const bad = []; p.on('response', (r) => { if (r.url().includes('/gnomes/') && r.status() >= 400) bad.push(r.url()); });
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"results":[]}' }));
  await p.route('**/api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto('http://localhost:8124/'); await p.waitForTimeout(800);
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800);
  // Where the gnome is in the day scene: feet y (smaller = higher) and his pictures.
  const spot = () => p.locator('.th-day .climber').evaluate((el) => ({
    y: +/translate\([\d.-]+px,\s*([\d.-]+)px\)/.exec(el.getAttribute('style'))[1],
    moving: el.classList.contains('moving'),
    imgs: [...el.querySelectorAll('image')].map((i) => i.getAttribute('href')),
  }));
  const head = async (name) => {
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200);
    await p.locator('.th-head').screenshot({ path: `${SS}${name}.png` });
  };
  const toTab = async (t) => { await p.locator(`.trip-tab:has-text("${t}")`).click(); await p.waitForTimeout(400); };
  for (const [name, type, theme, outfit, move] of TRIPS) {
    await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(500);
    await p.click('text=New trip'); await p.waitForTimeout(700);
    await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
    await p.locator(`.sheet .chip:text-is("${type}")`).tap();
    await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);
    const s0 = await spot();
    ok(s0.imgs.length === 2 && s0.imgs.every((s) => s === `gnomes/frames/${outfit}-${move}1.png` || s === `gnomes/frames/${outfit}-${move}2.png`), `${theme}: ${outfit} ${move} frames`);
    await head(`${theme}-0`);
    // pack about a third of everyone's items
    await toTab('Pack');
    await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
    const n = await p.locator('.check').count();
    for (let i = 0; i < Math.ceil(n / 3); i++) { await p.locator('.check:not(.on)').first().click(); await p.waitForTimeout(40); }
    await p.waitForTimeout(150);
    const mid = await spot(); // the header is on the Pack tab too: he climbs as you tick
    await toTab('Overview');
    await p.waitForTimeout(1600);
    const s1 = await spot();
    ok(mid.moving, `${theme}: frames flip while he moves`);
    ok(s1.y < s0.y, `${theme}: higher after packing a third (${s0.y} -> ${s1.y})`);
    await head(`${theme}-33`);
    // pack everything
    await toTab('Pack');
    await p.click('.filter-btn'); await p.click('.sheet button:has-text("Actions for shown items")'); await p.click('text=Mark shown items packed'); await p.waitForTimeout(800);
    await p.locator('.sheet [aria-label="Close"]').click().catch(() => {}); await p.waitForTimeout(300);
    await toTab('Overview'); await p.waitForTimeout(1800);
    const s2 = await spot();
    ok(s2.y < s1.y, `${theme}: top at 100% (${s1.y} -> ${s2.y})`);
    ok(s2.imgs.length === 1 && s2.imgs[0] === `gnomes/${outfit}-winning.webp`, `${theme}: winning picture at the top`);
    await head(`${theme}-100`);
    await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(300);
    await head(`${theme}-100-night`);
    await p.emulateMedia({ colorScheme: 'light' });
  }
  ok(!bad.length, 'all gnome pictures load ' + bad.join(' '));
  await b.close();
  done(errs);
})();
