const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'fx-');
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
  // Person buttons only show with more than one traveler.
  await p.fill('.welcome-add > input', 'Sam'); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(300); await p.click('button:text-is("Done")'); await p.waitForTimeout(800);
  await p.evaluate(() => localStorage.setItem('pack-list-game-v1', JSON.stringify({ mode: 'gnome', tone: 'cheeky' })));
  await p.click('text=New trip'); await p.waitForTimeout(700);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
  await p.screenshot({ path: SS + '1-overview.png' });
  await p.locator('text=PACK').first().click(); await p.waitForTimeout(600);
  // Pack opens on "My list" the first time; these checks want everyone.
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
  await p.screenshot({ path: SS + '2-pack.png' });
  const prow = p.locator('.chip-row[aria-label="Person"]');
  await prow.locator('.chip').nth(2).click(); await p.waitForTimeout(200);
  await prow.locator('.chip').nth(2).click(); await p.waitForTimeout(200);
  // Categories are in the Filter sheet now.
  await p.click('.filter-btn'); await p.click('.sheet .chip:has-text("Toiletries")'); await p.click('.sheet button:text-is("Done")'); await p.waitForTimeout(300);
  ok((await prow.locator('.chip').allTextContents())[0] === 'Everyone', 'person chips start with Everyone');
  eq(await p.locator('.filter-btn').innerText(), 'Filter · 1', 'category filter counted');
  ok((await p.locator('.item .meta').allTextContents()).every((m) => m.startsWith('Shared')), 'Shared only after toggling the chips');
  await p.screenshot({ path: SS + '3-filters.png' });
  // plan with location
  await p.locator('.trip-tab:has-text("Plans")').click(); await p.waitForTimeout(500);
  await p.click('[aria-label="Add to plans"]'); await p.waitForTimeout(400); await p.click('.sheet button:has-text("Add a plan")'); await p.waitForTimeout(500);
  await p.fill('.sheet input[placeholder="e.g. Kids ski lesson"]', 'Dinner');
  await p.fill('.sheet input[placeholder="Address or place (optional)"]', '10 Main St, Truckee, CA');
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(600);
  await p.screenshot({ path: SS + '4-plan.png' });
  await p.click('.tl-row .addr-link'); await p.waitForTimeout(400);
  eq(await p.locator('.sheet h2').last().innerText(), 'Dinner', 'plan address opens directions');
  await p.click('.menu-item:has-text("Google Maps")'); await p.waitForTimeout(300);
  // booking
  await p.click('.itin-switch button:has-text("Bookings")'); await p.waitForTimeout(500);
  await p.click('[aria-label="Add to plans"]'); await p.waitForTimeout(400); await p.click('.sheet .chip:has-text("Lodging")'); await p.waitForTimeout(500);
  await p.fill('.sheet input[placeholder="Street, city"]', '400 Lake Blvd, Tahoe City, CA');
  await p.fill('.sheet input[type=tel]', '(530) 555-0142');
  await p.fill('.sheet input[type=email]', 'frontdesk@example.com');
  await p.locator('.sheet textarea').fill('Gate code 4411. Call 530-555-0199 or email host@example.com');
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(700);
  await p.screenshot({ path: SS + '5-bookings.png' });
  eq(await p.locator('.booking .contact-link').evaluateAll((a) => a.map((x) => x.getAttribute('href'))), ['tel:5305550142', 'mailto:frontdesk@example.com'], 'booking card links');
  await p.click('.booking .bk-title'); await p.waitForTimeout(500);
  const links = await p.locator('.sheet a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  ok(links.includes('tel:5305550199') && links.includes('mailto:host@example.com'), 'phone and email in notes become links');
  await p.screenshot({ path: SS + '6-detail.png' });
  ok((await p.evaluate(() => window.__opened))[0]?.includes('10%20Main%20St'), 'plan directions opened');
  // A booking saved without dates still shows on Day by day (it used to vanish there).
  await p.locator('.sheet [aria-label=Close]').last().click(); await p.waitForTimeout(300);
  await p.click('.itin-switch button:has-text("Day by day")'); await p.waitForTimeout(400);
  await p.click('[aria-label="Add to plans"]'); await p.waitForTimeout(400); await p.click('.sheet .chip:has-text("Flight")'); await p.waitForTimeout(400);
  await p.fill('.sheet input >> nth=0', 'United 1234');
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(600);
  ok(await p.locator('.day:has-text("No date yet") :text("United 1234")').count() === 1, 'undated booking shows on Day by day');
  await p.screenshot({ path: SS + '7-undated-booking.png' });
  await b.close();
  done(errs);
})();
