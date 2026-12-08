const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'addr-');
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
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  await p.fill('.sheet input[placeholder="Town or address, e.g. Truckee"]', '1234 Pine Ave, Truckee, CA');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  await p.screenshot({ path: SS + '1-overview.png' });
  await p.click('.addr-link'); await p.waitForTimeout(400);
  await p.screenshot({ path: SS + '2-menu.png' });
  await p.click('.menu-item:has-text("Apple Maps")'); await p.waitForTimeout(200);
  await p.click('.addr-link'); await p.waitForTimeout(400);
  await p.click('.menu-item:has-text("Google Maps")'); await p.waitForTimeout(200);
  console.log('opened:', await p.evaluate(() => window.__opened));
  // edit trip with label
  await p.click('[aria-label="Trip options"]'); await p.click('text=Edit trip details'); await p.waitForTimeout(400);
  await p.fill('.sheet input[placeholder="e.g. Cabin, Trailhead"]', 'Cabin');
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(600);
  console.log('labels:', await p.locator('.addr-row .field-label').allTextContents());
  console.log('errors', errs);
  await b.close();
})();
