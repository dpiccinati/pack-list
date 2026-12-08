// Section 7: quantity by trip length, reminders, Add to calendar, copy a past trip.
const { chromium, devices } = require('playwright');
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
    if (src) { await p.locator('.sheet select').last().selectOption({ label: src }); await p.waitForTimeout(800); console.log('preview:', await p.locator('.sheet .hint.strong').innerText()); }
    await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1000);
  };
  // past trip, packed a bit
  await newTrip('Old ski trip', day(-40), day(-37));
  await p.click('.trip-tab:has-text("Pack")'); await p.waitForTimeout(400); await p.locator('.check').first().click(); await p.waitForTimeout(300);
  await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(500);
  // upcoming trip: 5 days, leaves in 2 days
  await newTrip('Tahoe', day(2), day(6));
  const socks = async () => (await p.locator('.item:has(.item-name:text-is("Socks")) .qty, .item-name:has-text("Socks") .qty').allTextContents());
  await p.click('.trip-tab:has-text("Pack")'); await p.click('.chip:has-text("Everyone")').catch(() => {}); await p.waitForTimeout(400);
  console.log('5-day socks qty:', await socks());
  await p.click('[aria-label="Trip options"]'); await p.click('.menu-item:has-text("Edit trip details")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[type=date] >> nth=1', day(4)); await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(800);
  console.log('3-day socks qty:', await socks());
  // calendar
  await p.click('[aria-label="Trip options"]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.menu-item:has-text("Add to calendar")')]);
  const ics = require('fs').readFileSync(await dl.path(), 'utf8');
  console.log('ics file:', dl.suggestedFilename(), '| lines:', ics.split('\r\n').filter(l => /^(DTSTART|DTEND|SUMMARY|TRIGGER)/.test(l)));
  // reminder banner
  await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(600);
  console.log('banner:', await p.locator('.banner.remind').allInnerTexts());
  await p.click('[aria-label="Dismiss reminder"]'); await p.waitForTimeout(300);
  console.log('after dismiss:', await p.locator('.banner.remind').count());
  // copy from past trip
  await newTrip('Ski again', day(30), day(32), null);
  await p.goto('http://localhost:8124/#/trips'); await p.waitForTimeout(400);
  const opts = await (async () => { await p.click('text=New trip'); await p.waitForTimeout(300); const o = await p.locator('.sheet select').last().locator('option').allTextContents(); await p.click('.sheet [aria-label="Close"]').catch(() => p.mouse.click(190, 40)); await p.waitForTimeout(300); return o; })();
  console.log('sources:', opts);
  await newTrip('Copy test', day(60), day(62), opts.find(o => o.startsWith('Copy list from')));
  const tripsNow = (await data());
  console.log('errors', errs); await b.close();
})();
