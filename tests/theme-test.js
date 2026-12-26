// Trip themes: each trip type gets its own colors and header scene, the header
// shrinks to a slim bar on scroll, and old "Beach & Lake" data is split into
// "Beach" and "Lake & Boating".
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const SS = require('path').join(__dirname, 'out', 'th-');
const U = APP;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(U); await p.waitForTimeout(800);
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800);

  const make = async (name, type) => {
    await p.goto(U + '#/trips'); await p.waitForTimeout(300);
    await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
    await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
    await p.locator(`.sheet .chip:text-is("${type}")`).tap();
    await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
    return p.url().split('/trip/')[1].split('/')[0];
  };
  const ski = await make('Tahoe ski week', 'Ski');
  const bg = () => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  eq(await p.locator('.th-name').innerText(), 'Tahoe ski week', 'trip name in the themed header');
  eq(await p.locator('.th-type').innerText(), 'SKI', 'trip type above the name');
  eq(await p.locator('.th-scene.th-day svg').count(), 3, 'day scene drawn');
  ok(await p.locator('.route-strip .rs-gnome img[src*="snow-"]').count() >= 1, 'snow gnome on the ski route');
  eq(await bg(), 'rgb(238, 242, 245)', 'snow page color');
  await p.screenshot({ path: SS + 'ski.png' });

  // Scroll: big title fades, slim bar with the name stays.
  await p.goto(U + `#/trip/${ski}/pack`); await p.waitForTimeout(600);
  await p.evaluate(() => window.scrollTo(0, 600)); await p.waitForTimeout(300);
  const top = await p.locator('.th-top').boundingBox();
  ok(top && top.y >= -1 && top.y < 2, 'slim bar stays at the top when scrolled');
  eq(await p.locator('.th-mini').evaluate((e) => getComputedStyle(e).opacity), '1', 'slim bar shows the name');
  eq(await p.locator('.th-big').evaluate((e) => getComputedStyle(e).opacity), '0', 'big title hidden');
  await p.screenshot({ path: SS + 'ski-scrolled.png' });

  // Dark mode: the night scene.
  await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(200);
  eq(await p.locator('.th-scene.th-day').evaluate((e) => getComputedStyle(e).display), 'none', 'day scene hidden in dark mode');
  eq(await bg(), 'rgb(15, 22, 32)', 'snow night page color');
  await p.emulateMedia({ colorScheme: 'light' });

  // Leaving the trip returns to the app's own colors.
  await p.goto(U + '#/trips'); await p.waitForTimeout(400);
  eq(await bg(), 'rgb(242, 237, 226)', 'app colors outside a trip');
  eq(await p.locator('#trip-theme').count(), 0, 'trip theme removed');

  // Other types pick their scenes.
  const beach = await make('Outer Banks', 'Beach');
  ok(await p.locator('.route-strip .rs-gnome img[src*="beach-"]').count() >= 1, 'beach gnome on the beach route');
  eq(await bg(), 'rgb(246, 238, 225)', 'sand page color');
  await make('Lake George', 'Lake & Boating');
  eq(await bg(), 'rgb(232, 240, 239)', 'water page color');
  await p.screenshot({ path: SS + 'lake.png' });

  // Old data: "Beach & Lake" on settings, an item and a trip becomes both new types.
  // Leave the app first: it saves a trip's progress about 1 s after a change, and
  // that save would put back the data being replaced here.
  await p.goto(U + 'privacy.html');
  await p.evaluate((id) => {
    const k = 'travel-checklist-data-v1'; const d = JSON.parse(localStorage.getItem(k));
    const s = d.meta.settings; s.tripTypes = s.tripTypes.filter((t) => t !== 'Beach' && t !== 'Lake & Boating').concat('Beach & Lake');
    s.categories = s.categories.filter((c) => c !== 'Water Gear');
    for (const it of Object.values(d.items)) if (it.tripTypes.includes('Beach') || it.tripTypes.includes('Lake & Boating')) it.tripTypes = it.tripTypes.filter((t) => t !== 'Beach' && t !== 'Lake & Boating').concat('Beach & Lake');
    for (const [iid, it] of Object.entries(d.items)) if (it.name === 'Dry bag') delete d.items[iid];
    d.trips[id].tripTypes = ['Beach & Lake'];
    localStorage.setItem(k, JSON.stringify(d));
  }, beach);
  await p.goto(U + '#/trips'); await p.waitForTimeout(1200);
  const after = await p.evaluate((id) => {
    const d = JSON.parse(localStorage.getItem('travel-checklist-data-v1'));
    const items = Object.values(d.items);
    return { types: d.meta.settings.tripTypes, cats: d.meta.settings.categories.includes('Water Gear'), trip: d.trips[id].tripTypes,
      old: items.filter((i) => i.tripTypes.includes('Beach & Lake')).length, dry: items.filter((i) => i.name === 'Dry bag').length,
      towels: items.find((i) => i.name === 'Beach towels').tripTypes };
  }, beach);
  ok(after.types.includes('Beach') && after.types.includes('Lake & Boating') && !after.types.includes('Beach & Lake'), 'settings split: ' + after.types.join(', '));
  ok(after.cats, 'Water Gear category added');
  eq(after.trip, ['Beach', 'Lake & Boating'], 'old trip gets both types');
  eq(after.old, 0, 'no Library items left on the old type');
  eq(after.dry, 1, 'lake starter items added');
  eq(after.towels.filter((t) => t !== 'Beach Day'), ['Beach', 'Lake & Boating'], 'item moves to both types');

  await b.close();
  done(errs);
})();
