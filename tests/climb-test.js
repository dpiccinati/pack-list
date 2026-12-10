// Climbing gnome in the trip header: one trip per outfit, check he starts at
// the bottom, moves up as items are packed, flips frames while moving, and
// shows his winning picture at 100%.
const { chromium, devices } = require('playwright');
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const SS = path.join(__dirname, 'out', 'climb-');
const TRIPS = [['Tahoe', 'Ski', 'snow'], ['Desolation', 'Backpacking', 'pack'], ['Maui', 'Beach & Lake', 'beach'], ['Paris', 'General Travel', 'base']];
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
  await p.click('.card >> text=Load starter lists'); await p.waitForTimeout(300);
  const spot = () => p.locator('.climber').evaluate((el) => ({ top: parseFloat(el.style.top), left: parseFloat(el.style.left), moving: el.classList.contains('moving'), imgs: [...el.querySelectorAll('img')].map((i) => i.getAttribute('src')) }));
  for (const [name, type, outfit] of TRIPS) {
    await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(500);
    await p.click('text=New trip'); await p.waitForTimeout(700);
    await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
    await p.locator(`.sheet .chip:text-is("${type}")`).tap();
    await p.waitForTimeout(300); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);
    const s0 = await spot();
    const ok0 = s0.imgs.every((s) => s.includes(`frames/${outfit}-`));
    await p.locator('.hero.slim').screenshot({ path: `${SS}${outfit}-0.png` });
    // pack a third of the items on the Pack tab, then come back
    await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(600);
    const n = await p.locator('.check').count();
    for (let i = 0; i < Math.ceil(n / 3); i++) { await p.locator('.check:not(.on)').first().click(); await p.waitForTimeout(60); }
    await p.locator('.trip-tab:has-text("Overview")').click(); await p.waitForTimeout(250);
    const mid = await spot();
    await p.waitForTimeout(1500);
    const s1 = await spot();
    await p.locator('.hero.slim').screenshot({ path: `${SS}${outfit}-33.png` });
    // pack everything
    await p.locator('.trip-tab:has-text("Pack")').click(); await p.waitForTimeout(500);
    await p.click('[aria-label="Actions for shown items"]'); await p.click('text=Mark shown items packed'); await p.waitForTimeout(800);
    await p.locator('.sheet [aria-label="Close"]').click().catch(() => {});
    await p.locator('.trip-tab:has-text("Overview")').click(); await p.waitForTimeout(1800);
    const s2 = await spot();
    await p.locator('.hero.slim').screenshot({ path: `${SS}${outfit}-100.png` });
    console.log(outfit, { items: n, right: ok0, start: s0.top, flippingWhileMoving: mid.moving, third: s1.top, top: s2.top, rose: s0.top > s1.top && s1.top > s2.top, win: s2.imgs.some((s) => s.includes('winning')) });
  }
  console.log('missing images', bad);
  console.log('errors', errs);
  await b.close();
})();
