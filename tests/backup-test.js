const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'bk-');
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
  await p.goto(APP + '#/settings'); await p.waitForTimeout(800);
  await p.click('.advanced summary'); await p.waitForTimeout(300); // Export lives under Advanced
  await p.click('text=Export backup (JSON)'); await p.waitForTimeout(1200);
  ok((await p.locator('.sheet').last().innerText()).includes('Save backup'), 'backup sheet');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }), p.click('.sheet button:has-text("Save backup")')]);
  const path = await dl.path(); const txt = require('fs').readFileSync(path, 'utf8');
  ok(/^pack-list-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()) && JSON.parse(txt).items.length > 100, 'backup downloads with the Library');
  // simulate iPhone share sheet
  await p.evaluate(() => { navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = d.files[0].name + ':' + d.files[0].size; }; });
  await p.click('text=Export backup (JSON)'); await p.waitForTimeout(1200);
  await p.click('.sheet button:has-text("Save backup")'); await p.waitForTimeout(500);
  ok(/^pack-list-backup-.*\.json:\d+$/.test(await p.evaluate(() => window.__shared) || '') && await p.locator('.sheet-backdrop.open').count() === 0, 'iPhone share sheet gets the file');
  await b.close();
  done(errs);
})();
