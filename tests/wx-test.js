// Weather packing tips: a rainy, freezing forecast suggests rain and cold gear,
// adds it once, and doesn't suggest it again.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 13'] }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.route('**/firebase-config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/geocoding-api.open-meteo.com/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ results: [{ name: 'Truckee', latitude: 39.3, longitude: -120.2, admin1: 'California', country_code: 'US' }] }) }));
  const dates = [0, 1, 2, 3, 4].map((n) => day(n + 2));
  await p.route('**/api.open-meteo.com/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ daily: {
    time: dates, weather_code: [61, 3, 3, 1, 1], temperature_2m_max: [40, 38, 36, 41, 45], temperature_2m_min: [25, 20, 30, 33, 35],
    precipitation_probability_max: [80, 20, 10, 0, 0], snowfall_sum: [0, 0, 0, 0, 0] } }) }));
  await p.goto(APP); await p.waitForTimeout(1200);
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(600);
  await p.click('text=New trip'); await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Cabin');
  await p.fill('.sheet input[placeholder="Town or address, e.g. Truckee"]', 'Truckee'); await p.waitForTimeout(1200);
  await p.fill('.sheet input[type=date] >> nth=0', dates[0]); await p.fill('.sheet input[type=date] >> nth=1', dates[4]);
  await p.locator('.sheet .chip:text-is("Beach")').tap();
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);
  const tips = async () => p.locator('.wx-tip').evaluateAll((a) => a.map((x) => x.innerText.replace(/\n+/g, ' | ')));
  eq(await tips(), ['Rain likely (up to 80%) | Umbrella | Add 1', 'Below freezing (low 20°) | Warm hat / beanie, Gloves, Puffy insulated jacket | Add 3'], 'weather tips');
  await p.screenshot({ path: __dirname + '/out/wx-1.png', fullPage: true });
  const count = async (n) => p.evaluate((n) => { const s = JSON.parse(localStorage.getItem('travel-checklist-data-v1')); let c = 0; const walk = (o) => { if (o && typeof o === 'object') { if (o.name === n && o.person) c++; Object.values(o).forEach(walk); } }; walk(s); return c; }, n);
  ok(await count('Gloves') === 0, 'no gloves before');
  await p.click('.wx-tip:has-text("Rain") button:has-text("Add")'); await p.waitForTimeout(600);
  ok(await count('Umbrella') === 1 && (await tips()).length === 1, 'rain gear added once, tip gone');
  await p.click('.wx-tip:has-text("freezing") [aria-label="Not needed"]'); await p.waitForTimeout(400);
  eq(await tips(), [], 'dismissed tip stays gone');
  await b.close();
  done(errs);
})();
