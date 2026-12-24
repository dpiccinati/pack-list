// Quick add ("Add a to-do" on the Overview): picking one traveler under For
// must stick, and the to-do must be saved for that traveler, not Shared.
// (A rebuilt chip inside the field's <label> used to bounce the click to the
// first chip, so the pick always snapped back to Shared.)
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"results":[]}' }));
  await p.route('**/api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800);
  await p.goto(APP + '#/trips'); await p.waitForTimeout(500);
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Todo For');
  await p.locator('.sheet .chip:text-is("General Travel")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);

  await p.click('button:has-text("Add a to-do")'); await p.waitForTimeout(500);
  const forChips = p.locator('.sheet .field:has(.field-label:text-is("For")) .chip');
  const labels = await forChips.allTextContents();
  const person = labels.find((l) => l !== 'Shared' && l !== 'Each traveler');
  ok(!!person, `For offers travelers: ${labels.join(', ')}`);
  const on = () => p.locator('.sheet .field:has(.field-label:text-is("For")) .chip.on').allTextContents();

  // tap the traveler (the real gesture on a phone) and check it sticks
  await forChips.filter({ hasText: new RegExp(`^${person}$`) }).tap(); await p.waitForTimeout(200);
  eq(await on(), [person], 'tapping a traveler selects only them');
  // a mouse click too, and switching to Shared and back
  await forChips.filter({ hasText: /^Shared$/ }).click(); await p.waitForTimeout(150);
  eq(await on(), ['Shared'], 'clicking Shared selects it');
  await forChips.filter({ hasText: new RegExp(`^${person}$`) }).click(); await p.waitForTimeout(150);
  eq(await on(), [person], 'clicking the traveler again selects them');

  await p.fill('.sheet input[placeholder="Item name"]', 'Renew passport');
  await p.click('.sheet button:text-is("Add")'); await p.waitForTimeout(500);
  eq(await on(), [person], 'the pick stays for the next to-do');
  await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(500);

  // the new to-do is for that traveler: open it and read its Who needs it
  await p.locator('.item-main:has-text("Renew passport")').first().click(); await p.waitForTimeout(500);
  const saved = (await p.locator('.sheet .field:has(.field-label:text-is("Who needs it")) .chip.on').allTextContents()).map((s) => s.trim()).join(',');
  eq(saved, person, 'saved to-do is for the picked traveler');
  await b.close();
  done(errs);
})();
