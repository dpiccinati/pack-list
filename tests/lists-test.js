// The starter lists for Day Hike, Theme Park, Beach Day, Flying and Cabin, and
// "Load starter lists" bringing them whole to a crew that started before they existed.
const { chromium, devices } = require('playwright');
const { APP: U } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const SS = require('path').join(__dirname, 'out', 'lists-');
const NEW = ['Day Hike', 'Theme Park', 'Beach Day', 'Flying', 'Cabin'];
const KEY = 'travel-checklist-data-v1';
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
  const data = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

  const make = async (name, types) => {
    await p.goto(U + '#/trips'); await p.waitForTimeout(300);
    await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
    await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
    for (const t of types) await p.locator(`.sheet .chip:text-is("${t}")`).tap();
    await p.screenshot({ path: SS + 'new-trip.png' });
    await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
    const id = p.url().split('/trip/')[1].split('/')[0];
    await p.screenshot({ path: SS + name.replace(/\W+/g, '-') + '.png' });
    const d = await data();
    return Object.values(d[`trips/${id}/entries`] || d.trips[id].entries || {}).map((e) => e.name);
  };
  const OVERNIGHT = ['Pajamas', 'Toothbrush', 'Underwear', 'Suitcase / duffel', 'Laundry bag'];
  for (const t of ['Day Hike', 'Theme Park', 'Beach Day']) {
    const l = await make(t, [t]);
    ok(l.length >= 20 && l.length <= 40, `${t}: a short list (${l.length})`);
    eq(l.filter((n) => OVERNIGHT.includes(n)), [], `${t}: nothing for staying overnight`);
  }
  const cabin = await make('Cabin', ['Cabin']);
  ok(OVERNIGHT.every((n) => cabin.includes(n)) && cabin.includes('Coffee, tea & filters'), 'Cabin: a full overnight list with kitchen things');
  const fly = await make('Beach and Flying', ['Beach', 'Flying']);
  ok(fly.includes('Beach chairs') && fly.includes('Neck pillow'), 'Beach + Flying: both lists');
  eq(fly.filter((n) => n === 'Sunscreen').length, 1, 'Beach + Flying: shared items once');

  // A crew from before these types: no new types, no new items, no new tags. Ski was
  // taken off Goggles on purpose.
  const fresh = Object.values((await data()).items);
  await p.goto(U + 'privacy.html');
  await p.evaluate(([k, NEW]) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.meta.settings.tripTypes = d.meta.settings.tripTypes.filter((t) => !NEW.includes(t));
    for (const [id, it] of Object.entries(d.items)) {
      it.tripTypes = it.tripTypes.filter((t) => !NEW.includes(t));
      if (!it.tripTypes.length) delete d.items[id];
      if (it.name === 'Goggles') it.tripTypes = ['Backpacking'];
    }
    // Two Library items can share a name (one for adults, one for kids).
    const hat = Object.values(d.items).find((i) => i.name === 'Sunglasses'); d.items.twin = { ...hat, who: 'kids' };
    localStorage.setItem(k, JSON.stringify(d));
  }, [KEY, NEW]);
  const load = async () => {
    await p.goto(U + '#/settings'); await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
    await p.click('button:has-text("Load starter lists")'); await p.waitForTimeout(500);
    return p.locator('.toast').first().innerText();
  };
  ok(/5 trip types and \d+ starter items/.test(await load()), 'says what was loaded');
  let d = await data();
  const items = Object.values(d.items);
  ok(NEW.every((t) => d.meta.settings.tripTypes.includes(t)), 'the five types are added');
  const names = (l, t) => [...new Set(l.filter((i) => i.tripTypes.includes(t)).map((i) => i.name))].sort();
  for (const t of NEW) eq(names(items, t), names(fresh, t), `${t}: same list as a new crew`);
  eq(items.find((i) => i.name === 'Goggles').tripTypes, ['Backpacking'], 'their own changes to older types stay');
  ok(d.items.twin.tripTypes.includes('Beach Day'), 'both items with the same name get the new types');
  eq(items.length - 1, new Set(items.map((i) => i.name)).size, 'no duplicates');

  // Loading again doesn't undo an item taken off a new type.
  await p.goto(U + 'privacy.html');
  await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    const w = Object.values(d.items).find((i) => i.name === 'Water bottle'); w.tripTypes = w.tripTypes.filter((t) => t !== 'Day Hike');
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  ok(/already in your library/.test(await load()), 'second load: nothing to add');
  d = await data();
  ok(!Object.values(d.items).find((i) => i.name === 'Water bottle').tripTypes.includes('Day Hike'), 'second load: an item taken off stays off');

  // A crew's own type with different capitals is used, not doubled.
  await p.goto(U + 'privacy.html');
  await p.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem(k));
    d.meta.settings.tripTypes = d.meta.settings.tripTypes.map((t) => (t === 'Cabin' ? 'cabin' : t));
    for (const [id, it] of Object.entries(d.items)) if (it.name === 'Slippers') delete d.items[id];
    localStorage.setItem(k, JSON.stringify(d));
  }, KEY);
  await load(); d = await data();
  eq(d.meta.settings.tripTypes.filter((t) => /^cabin$/i.test(t)), ['cabin'], 'their own "cabin" type is not doubled');
  eq(Object.values(d.items).find((i) => i.name === 'Slippers').tripTypes, ['cabin'], 'and gets the cabin items');

  await b.close();
  done(errs);
})();
