const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'in-');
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
  await p.goto('http://localhost:8124/'); await p.waitForTimeout(800);
  // New demo data: skip "Who travels with you?" (the starter Library loads on its own).
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800);
  await p.screenshot({ path: SS + '1-trips.png' });
  console.log('card:', await p.locator('.install-card').innerText().catch(() => 'none'));
  await p.click('.install-card button:has-text("Show me how")'); await p.waitForTimeout(500);
  await p.screenshot({ path: SS + '2-ios.png' });
  console.log('ios steps:', (await p.locator('.install-step').allInnerTexts()).length);
  await p.click('.sheet .segmented button:has-text("Android")'); await p.waitForTimeout(300);
  await p.screenshot({ path: SS + '3-android.png' });
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(300);
  await p.click('.install-card [aria-label="Hide"]'); await p.waitForTimeout(300);
  console.log('card after hide:', await p.locator('.install-card:has-text("Get the app")').count());
  console.log('errors', errs);
  await b.close();
})();
