// Less on screen: progress shown once per tab, no empty or outdated Overview cards, a short
// ••• menu, nothing about "who" on a trip for one, header buttons clear of the sun, and
// phones and trips left over from the removed Gnome race. Demo mode.
const { chromium, devices } = require('playwright');
const { APP: U } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'simple-');
const K = 'travel-checklist-data-v1';
(async () => {
  const b = await chromium.launch(); const errs = [];
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"results":[]}' }));
  const day = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const make = async (name, type) => {
    await p.goto(U + '#/trips'); await p.waitForTimeout(300);
    await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
    await p.fill('.sheet input >> nth=0', name); await p.click(`.sheet .chip:text-is("${type}")`);
    await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(900);
    return p.url().split('/trip/')[1].split('/')[0];
  };
  const patch = async (id, data) => { await p.evaluate(([K, id, data]) => { const d = JSON.parse(localStorage.getItem(K)); Object.assign(d.trips[id], data); localStorage.setItem(K, JSON.stringify(d)); }, [K, id, data]); await p.reload(); await p.waitForTimeout(1000); };
  const cards = () => p.locator('.card h3').allInnerTexts().then((l) => l.map((t) => t.toLowerCase()));
  const menu = async () => { await p.click('[aria-label="Trip options"]'); await p.waitForTimeout(300); return p.locator('.menu-item').allInnerTexts(); };
  const closeSheet = async () => { await p.locator('.sheet [aria-label=Close]').last().click(); await p.waitForTimeout(400); };

  // One traveler.
  await p.goto(U); await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(600);
  const solo = await make('Desert', 'Backpacking');
  eq(await cards(), ['before you leave'], 'new solo trip: no empty weather, plans or packing cards');
  await p.screenshot({ path: SS + '1-overview.png' });
  // The sun (its glow too) clears the header's buttons, in every scene.
  const clear = async (vis) => {
    const sun = await p.locator(`.th-scene.${vis} svg circle`).first().boundingBox();
    const xs = await p.locator('.th-top .top-actions .icon-btn').evaluateAll((els) => els.map((x) => x.getBoundingClientRect().left));
    return sun.x > 0 && sun.x + sun.width <= Math.min(...xs) - 40; // accounts add a Share button there
  };
  ok(await clear('th-day'), 'the sun is clear of the buttons');
  eq(await p.locator('.th-top [aria-label="Send feedback"]').count(), 1, 'the feedback button is still in the trip header');
  await p.emulateMedia({ colorScheme: 'dark' }); ok(await clear('th-night'), 'and the moon'); await p.screenshot({ path: SS + '2-night.png' }); await p.emulateMedia({ colorScheme: 'light' });
  eq(await menu(), ['Edit trip details', 'Share with another crew', 'Game', 'Save as template', 'Add to calendar', 'Print or send the list', 'Pack for home', 'Delete trip'], 'the menu, on a trip without dates');
  await closeSheet();
  await p.click('.trip-tab:has-text("Pack")'); await p.waitForTimeout(600);
  eq([await p.locator('.chip-row[aria-label="Person"]').count(), await p.locator('.item .meta').evaluateAll((els) => els.filter((e) => /^(Shared|Me)\b/.test(e.textContent)).length)], [0, 0], 'solo: no person buttons or Shared labels');
  eq([await p.locator('.pack-strip .ring').count(), await p.locator('.rs-line').isVisible(), await p.locator('.pack-strip strong').innerText()], [0, false, `0 of ${await p.locator('.item').count()} packed`], 'Pack shows progress once');
  await p.screenshot({ path: SS + '3-pack.png' });
  await p.click('.filter-btn'); await p.waitForTimeout(300);
  eq(await p.locator('.sheet .segmented').last().locator('button').allInnerTexts(), ['Category', 'Bag'], 'solo: no grouping by person');
  await closeSheet();

  // Dates decide what's offered.
  await patch(solo, { startDate: day(-3), endDate: day(0) });
  ok((await menu()).includes('Pack for home'), 'last day: Pack for home'); await closeSheet();
  await patch(solo, { startDate: day(-1), endDate: day(6) });
  ok(!(await menu()).includes('Pack for home'), 'mid-trip: no Pack for home'); await closeSheet();
  await patch(solo, { startDate: day(-9), endDate: day(-2), destination: 'Moab' });
  await p.goto(U + `#/trip/${solo}`); await p.waitForTimeout(500);
  eq(await cards(), ['did you forget anything?'], 'finished trip: only the review');
  // A flight home after the end date: not over yet.
  await p.evaluate(async ([id, at]) => { const { ctx } = await import('./ui.js'); ctx.store.set(`trips/${id}/bookings/fl`, { type: 'flight', title: 'Flight home', start: at }); }, [solo, day(2) + 'T10:00']); await p.waitForTimeout(500);
  ok((await cards()).includes('up next') && (await menu()).includes('Pack for home'), 'flight home still ahead: Up next and Pack for home stay'); await closeSheet();
  // Two-day trip, first evening.
  await patch(solo, { startDate: day(0), endDate: day(1) });
  ok((await menu()).includes('Pack for home'), 'first day of a two-day trip: Pack for home'); await closeSheet();
  // Someone at home does a to-do: their name shows.
  await p.evaluate(async (id) => { const { ctx } = await import('./ui.js'); ctx.store.set(`trips/${id}/entries/plants`, { name: 'Water the plants', category: 'Before You Leave', person: 'Pat', status: 'pack' }); }, solo); await p.waitForTimeout(500);
  ok(/Pat/.test(await p.locator('.item:has-text("Water the plants")').innerText()), 'a to-do for someone else keeps their name');
  // Grouping by person elsewhere survives a look at a solo trip.
  await p.evaluate(async () => { const { S } = await import('./ui.js'); S.f.group = 'person'; });
  await p.goto(U + `#/trip/${solo}/pack`); await p.waitForTimeout(500);
  eq(await p.evaluate(async () => (await import('./ui.js')).S.f.group), 'person', 'a solo trip leaves the grouping alone');
  await p.evaluate(async () => { const { S } = await import('./ui.js'); S.f.group = 'category'; });

  // Two travelers, on a phone and trip still set to the Gnome race.
  await p.goto(U + '#/settings'); await p.waitForTimeout(400);
  await p.fill('.add-person > input', 'Sam'); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(400);
  const two = await make('Lake', 'Beach');
  await p.evaluate(() => localStorage.setItem('pack-list-game-v1', JSON.stringify({ mode: 'gnome', def: 'gnome', level: 'hard', playAs: 'Sam', races: { x: { start: 1, p0: 0, level: 'hard' } }, trophies: { base: { wins: 2 } } })));
  await patch(two, { game: 'gnome' });
  await p.goto(U + `#/trip/${two}`); await p.waitForTimeout(500);
  eq([await p.locator('.gnome-card').count(), /% packed/.test(await p.locator('.rs-line').innerText()), await p.locator('.rs-gnome').count()], [0, true, 1], 'an old Gnome race trip is a plain trip, gnome still walking');
  eq([await p.locator('.pbar').count(), await p.locator('.pack-summary').count()], [3, 0], 'Overview: a bar per person, the count only on the strip');
  eq(await p.locator('.rs-line').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', 'the count is plain text on the strip');
  await p.screenshot({ path: SS + '4-two.png' });
  await menu(); await p.click('.menu-item:has-text("Game")'); await p.waitForTimeout(400);
  eq(await p.locator('.sheet .mode-name').allInnerTexts(), ['No game', 'Crew race'], 'two games to pick from');
  eq(await p.locator('.sheet .mode-opt.on .mode-name').innerText(), 'No game', 'the old race shows as No game');
  await p.click('.sheet .mode-opt:has-text("Crew race")'); await p.waitForTimeout(500); await closeSheet();
  eq([await p.locator('.gnome-card .score-row').count(), await p.locator('.pbar').count()], [2, 0], 'Crew race: the scoreboard instead of a second set of bars');
  // Games hidden: the count comes back to the card.
  await p.evaluate(async () => (await import('./game.js')).setGamePrefs({ hide: true })); await p.waitForTimeout(300);
  eq([await p.locator('.route-strip').count(), await p.locator('.pack-summary').count(), await p.locator('.pbar').count()], [0, 1, 3], 'games hidden: the Packing card has the count');
  await b.close(); done(errs);
})().catch((e) => { console.log('FAIL crashed: ' + e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
