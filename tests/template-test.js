// Templates can be changed: Library → Templates opens an editor (rename,
// trip types, travelers, edit / add / delete items, add from Library), and a
// trip started from or saved as a template can update it from its ••• menu.
const { chromium, devices } = require('playwright');
const { ok, eq, done } = require('./lib');
const U = 'http://localhost:8124/';
const SS = require('path').join(__dirname, 'out', 'tpl-');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const answers = []; p.on('dialog', (d) => d.accept(answers.shift()));
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.addInitScript(() => { localStorage.setItem('pack-list-guide-dismissed', '1'); localStorage.setItem('travel-checklist-name', 'Alex'); });
  await p.goto(U); await p.waitForTimeout(800);
  for (const n of ['Alex', 'Sam']) { await p.fill('.add-person > input', n); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(200); }
  await p.locator('button:has-text("Done"), button:has-text("Continue")').first().click(); await p.waitForTimeout(600);
  const data = () => p.evaluate(() => JSON.parse(localStorage.getItem('travel-checklist-data-v1')));
  const tpls = async () => Object.entries((await data()).templates || {}).map(([id, t]) => ({ id, ...t }));

  // A trip, saved as a template: the trip remembers it.
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Day ski');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1000);
  const tripId = p.url().split('/trip/')[1].split('/')[0];
  await p.click('[aria-label="Trip options"]'); await p.waitForTimeout(300);
  ok(!(await p.locator('.menu-item').allInnerTexts()).some((t) => t.startsWith('Update')), 'no Update before a template exists');
  await p.click('.menu-item:has-text("Save as template")'); await p.waitForTimeout(300);
  await p.fill('.sheet input', 'Day Ski Trip'); await p.click('.sheet button:text-is("Save template")'); await p.waitForTimeout(600);
  let [t] = await tpls();
  ok(t && t.name === 'Day Ski Trip' && t.entries.length > 20, 'template saved');
  eq((await data()).trips[tripId].templateId, t.id, 'trip remembers its template');

  // Library → Templates → the editor.
  await p.goto(U + '#/library'); await p.waitForTimeout(500);
  await p.click('a.tpl-row:has-text("Day Ski Trip")'); await p.waitForTimeout(500);
  ok(p.url().endsWith('#/template/' + t.id), 'tapping a template opens its editor');
  ok(await p.locator('.item:has-text("Pajamas") .meta').innerText().then((s) => s.includes('Alex') && s.includes('Sam')), 'rows show who gets each item');
  await p.screenshot({ path: SS + '1-editor.png' });

  // Edit Pajamas: rename and make it Shared.
  await p.click('.item-main:has-text("Pajamas")'); await p.waitForTimeout(300);
  await p.fill('.sheet input >> nth=0', 'Comfy PJs');
  await p.click('.sheet .chip:text-is("Alex")'); await p.click('.sheet .chip:text-is("Sam")'); await p.click('.sheet .chip:text-is("Shared")');
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(500);
  [t] = await tpls();
  eq(t.entries.filter((e) => e.name === 'Comfy PJs').map((e) => e.person), ['Shared'], 'renamed and now Shared');
  eq(t.entries.filter((e) => e.name === 'Pajamas').length, 0, 'old copies gone');

  // Add a new item for each person; delete one; add from Library.
  await p.click('.fab'); await p.waitForTimeout(300);
  await p.fill('.sheet input >> nth=0', 'Hand warmers');
  await p.click('.sheet .chip:text-is("Shared")'); await p.click('.sheet .chip:text-is("Alex")'); await p.click('.sheet .chip:text-is("Sam")');
  await p.click('.sheet button:text-is("Add")'); await p.waitForTimeout(500);
  [t] = await tpls();
  eq(t.entries.filter((e) => e.name === 'Hand warmers').map((e) => e.person).sort(), ['Alex', 'Sam'], 'new item for each person');
  const victim = t.entries.find((e) => e.category === 'Ski Gear').name;
  await p.click(`.item-main:has-text("${victim}")`); await p.waitForTimeout(300);
  await p.click('.sheet button:text-is("Delete")'); await p.waitForTimeout(500);
  [t] = await tpls();
  eq(t.entries.filter((e) => e.name === victim).length, 0, `deleted ${victim}`);
  await p.click('button:has-text("Add from Library")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[type=search]', 'beach towel'); await p.waitForTimeout(300);
  await p.click('.lib-pick-row:has-text("Beach towels")'); await p.waitForTimeout(500);
  ok(await p.locator('.lib-pick-row.there:has-text("Beach towels")').count() === 1, 'picked item marked as added');
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(400);
  [t] = await tpls();
  eq(t.entries.filter((e) => e.name === 'Beach towels').map((e) => e.person).sort(), ['Alex', 'Sam'], 'Library item added one each');

  // Trip types and travelers save as you tap.
  await p.click('.tpl-head .chip:text-is("General Travel")'); await p.waitForTimeout(300);
  [t] = await tpls();
  ok(t.tripTypes.includes('Ski') && t.tripTypes.includes('General Travel'), 'trip types: ' + t.tripTypes.join(', '));
  // Rename from the ••• menu.
  answers.push('Day Ski');
  await p.click('[aria-label="Template options"]'); await p.waitForTimeout(300);
  await p.click('.menu-item:has-text("Rename")'); await p.waitForTimeout(500);
  [t] = await tpls();
  eq(t.name, 'Day Ski', 'renamed');
  await p.screenshot({ path: SS + '2-edited.png' });

  // A trip from the template gets the edits and remembers the template.
  await p.click('button:has-text("Start a trip from this template")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Saturday');
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1000);
  const trip2 = p.url().split('/trip/')[1].split('/')[0];
  const es2 = Object.values((await data())[`trips/${trip2}/entries`] || {});
  ok(es2.some((e) => e.name === 'Comfy PJs' && e.person === 'Shared') && es2.filter((e) => e.name === 'Hand warmers').length === 2 && !es2.some((e) => e.name === victim), 'new trip uses the edited template');
  eq((await data()).trips[trip2].templateId, t.id, 'new trip remembers the template');

  // Change the trip, then Update the template from it.
  await p.goto(U + `#/trip/${trip2}/pack`); await p.waitForTimeout(600);
  const sockId = Object.entries((await data())[`trips/${trip2}/entries`]).find(([, e]) => e.name === 'Hand warmers' && e.person === 'Sam')[0];
  await p.evaluate(([path, id]) => { const d = JSON.parse(localStorage.getItem('travel-checklist-data-v1')); delete d[path][id]; localStorage.setItem('travel-checklist-data-v1', JSON.stringify(d)); }, [`trips/${trip2}/entries`, sockId]);
  await p.reload(); await p.waitForTimeout(800);
  await p.click('[aria-label="Trip options"]'); await p.waitForTimeout(300);
  await p.click('.menu-item:has-text("Update “Day Ski” template")'); await p.waitForTimeout(600);
  [t] = await tpls();
  eq(t.entries.filter((e) => e.name === 'Hand warmers').map((e) => e.person), ['Alex'], 'template updated from the trip');
  ok(t.entries.every((e) => !('status' in e) && !('checkedBy' in e)), 'saved unchecked');

  // Delete from the editor goes back to the Library.
  await p.goto(U + '#/template/' + t.id); await p.waitForTimeout(500);
  await p.click('[aria-label="Template options"]'); await p.waitForTimeout(300);
  await p.click('.menu-item:has-text("Delete template")'); await p.waitForTimeout(600);
  ok(p.url().endsWith('#/library') && (await tpls()).length === 0, 'deleted, back to the Library');

  await b.close();
  done(errs);
})();
