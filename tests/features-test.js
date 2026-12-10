// Section 7: quantity by trip length, reminders, Add to calendar, copy a past trip.
const { chromium, devices } = require('playwright');
const { ok, eq, done } = require('./lib');
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.route('**/firebase-config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', r => r.fulfill({ contentType: 'application/json', body: '{"results":[]}' }));
  const data = () => p.evaluate(() => JSON.parse(localStorage.getItem('travel-checklist-data-v1')));
  const entriesOf = async (name) => { const s = await data(); const out = []; const walk = (o, path) => { if (o && typeof o === 'object') { for (const [k, v] of Object.entries(o)) { if (v && v.name && v.person && path.includes(name)) out.push(v); walk(v, path + '/' + k); } } }; walk(s, ''); return out; };
  await p.goto('http://localhost:8124/'); await p.waitForTimeout(1200);
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(600);
  const newTrip = async (name, a, z, src) => {
    await p.click('text=New trip'); await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
    await p.fill('.sheet input[type=date] >> nth=0', a); await p.fill('.sheet input[type=date] >> nth=1', z);
    await p.locator('.sheet .chip:text-is("Ski")').tap();
    if (src) { await p.locator('.sheet select').last().selectOption({ label: src }); await p.waitForTimeout(800); ok(/^\d+ items will go on the checklist plus \d+ to-dos/.test(await p.locator('.sheet .hint.strong').innerText()), 'copy preview counts items and to-dos separately'); }
    await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1000);
  };
  // past trip, packed a bit
  await newTrip('Old ski trip', day(-40), day(-37));
  await p.click('.trip-tab:has-text("Pack")'); await p.waitForTimeout(400); await p.locator('.check').first().click(); await p.waitForTimeout(300);
  await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(500);
  // upcoming trip: 5 days, leaves in 2 days
  await newTrip('Tahoe', day(2), day(6));
  const socks = async () => (await p.locator('.item:has(.item-name:text-is("Socks")) .qty, .item-name:has-text("Socks") .qty').allTextContents());
  await p.click('.trip-tab:has-text("Pack")'); await p.click('.chip:has-text("Everyone")').catch(() => {}); await p.waitForTimeout(400);
  ok((await socks()).every((q) => q === '×5') && (await socks()).length > 0, '"1 per day" is ×5 on a 5-day trip');
  await p.click('[aria-label="Trip options"]'); await p.click('.menu-item:has-text("Edit trip details")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[type=date] >> nth=1', day(4)); await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(800);
  ok((await socks()).every((q) => q === '×3') && (await socks()).length > 0, 'and ×3 after shortening to 3 days');
  // calendar
  await p.click('[aria-label="Trip options"]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.menu-item:has-text("Add to calendar")')]);
  const ics = require('fs').readFileSync(await dl.path(), 'utf8');
  const lines = ics.split('\r\n').filter(l => /^(DTSTART|DTEND|SUMMARY|TRIGGER)/.test(l));
  eq([dl.suggestedFilename(), ...lines.slice(2)], ['Tahoe.ics', 'SUMMARY:Tahoe', 'TRIGGER:-PT30H', 'TRIGGER:-PT6H'], 'calendar file');
  eq(lines.slice(0, 2), ['DTSTART;VALUE=DATE:' + day(2).replace(/-/g, ''), 'DTEND;VALUE=DATE:' + day(5).replace(/-/g, '')], 'all-day event dates');
  // reminder banner
  await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(600);
  const rb = await p.locator('.banner.remind').allInnerTexts();
  // day() counts in UTC, so near midnight the app's local count can be one more.
  ok(rb.length === 1 && /^Tahoe is in [23] days\n0 of 49 packed\.$/.test(rb[0]), 'reminder banner: ' + JSON.stringify(rb));
  await p.click('[aria-label="Dismiss reminder"]'); await p.waitForTimeout(300);
  eq(await p.locator('.banner.remind').count(), 0, 'banner dismissed');
  // copy from past trip
  await newTrip('Ski again', day(30), day(32), null);
  await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(400);
  const opts = await (async () => { await p.click('text=New trip'); await p.waitForTimeout(300); const o = await p.locator('.sheet select').last().locator('option').allTextContents(); await p.click('.sheet [aria-label="Close"]').catch(() => p.mouse.click(190, 40)); await p.waitForTimeout(300); return o; })();
  eq(opts, ['Library items for these trip types', 'Copy list from: Old ski trip (' + new Date(day(-40) + 'T12:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) + ')'], 'list sources');
  await newTrip('Copy test', day(60), day(62), opts.find(o => o.startsWith('Copy list from')));
  const tripsNow = (await data());
  await b.close();
  done(errs);
})();
