// Templates go by type (everyone, adults, kids, pets, Shared), not by name:
// saving works out the types and asks about guesses, a template made on a
// small trip works for the whole crew, updating from a trip keeps items for
// people who weren't on it, and old by-name templates are converted.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const U = APP;
const SS = require('path').join(__dirname, 'out', 'tpl-');
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  p.setDefaultTimeout(10000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const answers = []; p.on('dialog', (d) => d.accept(answers.shift()));
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.addInitScript(() => { localStorage.setItem('pack-list-guide-dismissed', '1'); localStorage.setItem('travel-checklist-name', 'Alex'); });
  await p.goto(U); await p.waitForTimeout(800);
  for (const [n, k] of [['Alex', 'Adult'], ['Sam', 'Adult'], ['Max', 'Kid'], ['Ava', 'Kid']]) {
    await p.fill('.add-person > input', n); await p.click(`.add-person-row .segmented button:text-is("${k}")`);
    await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(200);
  }
  await p.locator('button:has-text("Done"), button:has-text("Continue")').first().click(); await p.waitForTimeout(600);
  const KEY = 'travel-checklist-data-v1';
  const data = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  // Leaves the app first: its save about 1 s after a change would undo the edit.
  const edit = async (fn, arg) => { const at = p.url(); await p.goto(U + 'privacy.html'); await p.evaluate(`(() => { const d = JSON.parse(localStorage.getItem('${KEY}')); (${fn})(d, ${JSON.stringify(arg)}); localStorage.setItem('${KEY}', JSON.stringify(d)); })()`); await p.goto(at); await p.waitForTimeout(900); };
  const tpl = async (id) => (await data()).templates[id];
  const who = (t, n) => t.entries.filter((e) => e.name === n).map((e) => e.who).sort();
  const tripEntries = async (id) => Object.values((await data())[`trips/${id}/entries`] || {});
  const has = (es, n) => es.filter((e) => e.name === n).map((e) => e.person).sort();
  const menu = async (label, item) => { await p.click(`[aria-label="${label}"]`); await p.waitForTimeout(300); await p.click(`.menu-item:has-text("${item}")`); await p.waitForTimeout(500); };
  const finish = async (name, drop = []) => {
    await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
    for (const n of drop) await p.click(`.sheet .traveler-picker .chip:has-text("${n}")`);
    await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1000);
    return p.url().split('/trip/')[1].split('/')[0];
  };

  // A trip with only Alex and Max, plus items the Library doesn't know.
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  const trip1 = await finish('Day ski', ['Sam', 'Ava']);
  await edit((d, id) => {
    const c = d[`trips/${id}/entries`]; let n = 0;
    const add = (name, person, x = {}) => { c['x' + n++] = { name, category: 'Ski Gear', person, qty: '', notes: '', status: 'packed', checkedBy: 'Alex', checkedAt: 1, bagId: null, ...x }; };
    add('Zz goggles', 'Alex'); add('Zz goggles', 'Max');
    add('Zz flask', 'Alex'); add('Zz sled', 'Max');
    add('Zz socks', 'Alex', { qty: '2' }); add('Zz socks', 'Max', { qty: '1' });
    add('Zz wax', 'Shared', { bagId: 'b1' });
    add('Zz mitts', 'Max', { bagId: 'b2' });
    d.items.zz = { name: 'Zz mitts', category: 'Ski Gear', who: 'each', qty: '', notes: '', tripTypes: ['Beach'] };
    d.trips[id].bags = [{ id: 'b1', name: 'Ski bag', icon: '', owner: '' }, { id: 'b2', name: "Max's bag", icon: '', owner: 'Max' }];
  }, trip1);
  await menu('Trip options', 'Save as template');
  await p.fill('.sheet input', 'Day Ski Trip'); await p.click('.sheet button:text-is("Save template")'); await p.waitForTimeout(500);
  // Only the item that disagrees with the Library is asked about.
  eq(await p.locator('.check-row strong').allInnerTexts(), ['Zz mitts'], 'Check these lists only the guess');
  await p.screenshot({ path: SS + '1-check.png' });
  eq(Object.keys((await data()).templates || {}).length, 0, 'nothing saved until checked');
  await p.selectOption('.check-row select >> nth=0', 'kids');
  await p.click('.sheet:has(.check-list) button:text-is("Save template")'); await p.waitForTimeout(600);
  const id = Object.keys((await data()).templates)[0];
  let t = await tpl(id);
  eq((await data()).trips[trip1].templateId, id, 'trip remembers its template');
  ok(t.entries.every((e) => e.who && !('person' in e) && !('status' in e) && !e.check), 'items have a type, no names, unchecked');
  ok(!JSON.stringify(t).includes('Max') && !JSON.stringify(t).includes('Alex'), 'no traveler names anywhere in the template');
  eq([who(t, 'Zz goggles'), who(t, 'Zz flask'), who(t, 'Zz sled'), who(t, 'Zz wax'), who(t, 'Zz mitts')], [['each'], ['adults'], ['kids'], ['shared'], ['kids']], 'types worked out');
  eq(who(t, 'Zz socks'), ['adults', 'kids'], 'different quantities become two items');
  eq(t.bags.map((x) => x.name), ['Ski bag'], 'only the shared bag is kept');

  // The whole crew gets what fits them, ticked by default.
  await p.goto(U + '#/library'); await p.waitForTimeout(500);
  await p.click('a.tpl-row:has-text("Day Ski Trip")'); await p.waitForTimeout(500);
  eq(await p.locator('.item:has-text("Zz flask") .meta').innerText(), 'Adults', 'rows show the type');
  ok(!(await p.locator('main, body').first().innerText()).includes('Usual travelers'.toUpperCase()), 'no travelers on the template');
  await p.screenshot({ path: SS + '2-editor.png' });
  await p.click('button:has-text("Start a trip from this template")'); await p.waitForTimeout(400);
  const trip2 = await finish('Everyone');
  let es = await tripEntries(trip2);
  eq([has(es, 'Zz goggles'), has(es, 'Zz flask'), has(es, 'Zz sled'), has(es, 'Zz wax')], [['Alex', 'Ava', 'Max', 'Sam'], ['Alex', 'Sam'], ['Ava', 'Max'], ['Shared']], 'template from two people fits all four');
  eq(es.filter((e) => e.name === 'Zz socks').map((e) => e.person + e.qty).sort(), ['Alex2', 'Ava1', 'Max1', 'Sam2'], 'quantities by type');
  const bag = (await data()).trips[trip2].bags.find((x) => x.name === 'Ski bag');
  eq(es.find((e) => e.name === 'Zz wax').bagId, bag.id, 'shared bag comes along');

  // Edit, add, delete, one specific person, add from Library, rename.
  await p.goto(U + '#/template/' + id); await p.waitForTimeout(500);
  await p.click('.item-main:has-text("Zz flask")'); await p.waitForTimeout(300);
  await p.fill('.sheet input >> nth=0', 'Zz thermos'); await p.selectOption('.sheet select[aria-label="Who needs it"]', 'each');
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(500);
  t = await tpl(id); eq([who(t, 'Zz thermos'), who(t, 'Zz flask')], [['each'], []], 'renamed and now Everyone');
  await p.click('.fab'); await p.waitForTimeout(300);
  await p.fill('.sheet input >> nth=0', 'Zz inhaler');
  ok(!await p.locator('.sheet select[aria-label="Which person"]').isVisible(), 'person list hidden until asked for');
  await p.selectOption('.sheet select[aria-label="Who needs it"]', 'person'); await p.selectOption('.sheet select[aria-label="Which person"]', 'Ava');
  await p.click('.sheet button:text-is("Add")'); await p.waitForTimeout(500);
  t = await tpl(id); eq(who(t, 'Zz inhaler'), ['Ava'], 'one specific person');
  await p.click('.item-main:has-text("Zz sled")'); await p.waitForTimeout(300);
  await p.click('.sheet button:text-is("Delete")'); await p.waitForTimeout(400);
  eq(who(await tpl(id), 'Zz sled'), [], 'deleted');
  await p.click('button:text-is("Undo")'); await p.waitForTimeout(400);
  eq(who(await tpl(id), 'Zz sled'), ['kids'], 'Undo brings it back');
  await p.click('button:has-text("Add from Library")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[type=search]', 'beach towel'); await p.waitForTimeout(300);
  await p.click('.lib-pick-row:has-text("Beach towels")'); await p.waitForTimeout(400);
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(400);
  eq(who(await tpl(id), 'Beach towels'), ['each'], 'Library item keeps its type');
  answers.push('Day Ski'); await menu('Template options', 'Rename');
  eq((await tpl(id)).name, 'Day Ski', 'renamed');

  // Update from an adults-only trip: kids' and Ava's items stay.
  await p.click('button:has-text("Start a trip from this template")'); await p.waitForTimeout(400);
  const trip3 = await finish('Adults only', ['Max', 'Ava']);
  es = await tripEntries(trip3);
  eq([has(es, 'Zz inhaler'), has(es, 'Zz sled')], [[], []], 'kid and one-person items skipped when they are not coming');
  await edit((d, tid) => { const c = d[`trips/${tid}/entries`]; for (const k of Object.keys(c)) if (c[k].name === 'Zz thermos') delete c[k]; c.n1 = { name: 'Zz cards', category: 'Ski Gear', person: 'Shared', qty: '', notes: '', status: 'pack', bagId: null }; }, trip3);
  const kidsBefore = (await tpl(id)).entries.filter((e) => e.who === 'kids').length;
  await menu('Trip options', 'Save as template'); await p.waitForTimeout(400); await p.click('.menu-item:has-text("Update “Day Ski”")');
  t = await tpl(id);
  eq([who(t, 'Zz thermos'), who(t, 'Zz cards'), who(t, 'Zz sled'), who(t, 'Zz inhaler'), who(t, 'Zz goggles'), who(t, 'Zz socks')],
    [[], ['shared'], ['kids'], ['Ava'], ['each'], ['adults', 'kids']], 'updated; absent travelers’ items kept');
  eq(t.entries.filter((e) => e.who === 'kids').length, kidsBefore, 'no kids items lost');

  // An old by-name template converts when opened, asking about the guess.
  await edit((d) => {
    const e = (name, person, x) => ({ name, category: 'Ski Gear', person, qty: '', notes: '', bagName: '', ...x });
    d.templates.old = { name: 'Old one', tripTypes: ['Ski'], travelers: ['Alex', 'Sam', 'Max'], createdAt: 1, bags: [{ name: "Max's bag", icon: '', owner: 'Max' }],
      entries: [e('Yy helmet', 'Alex'), e('Yy helmet', 'Sam'), e('Yy helmet', 'Max'), e('Yy book', 'Sam', { notes: 'the blue one' }), e('Yy snack', 'Shared'), e('Yy shirts', 'Max', { qty: '×3', qtyRule: '1 per day' })] };
  });
  await p.goto(U + '#/template/old'); await p.waitForTimeout(800);
  eq(await p.locator('.check-row strong').allInnerTexts(), ['Yy book'], 'old template asks only about the unclear item');
  await p.click('.sheet [aria-label="Close"]'); await p.waitForTimeout(400);
  t = await tpl('old');
  eq([t.typed, who(t, 'Yy helmet'), who(t, 'Yy book'), who(t, 'Yy snack'), who(t, 'Yy shirts')], [1, ['each'], ['adults'], ['shared'], ['kids']], 'converted, guess kept');
  eq(t.entries.map((e) => e.notes).filter(Boolean), ['the blue one'], 'notes kept');
  eq(t.entries.find((e) => e.name === 'Yy shirts').qty, '1 per day', 'per-day quantity unscaled');
  ok(await p.locator('button:has-text("Check 1 item")').count() === 1, 'closing the list leaves a Check button');
  await p.click('button:has-text("Check 1 item")'); await p.waitForTimeout(300);
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(400);
  ok(!(await tpl('old')).entries.some((e) => e.check) && await p.locator('button:has-text("Check 1 item")').count() === 0, 'checked');

  // Old template picked straight from New trip.
  await edit((d) => { d.templates.old2 = { name: 'Old two', tripTypes: ['Ski'], travelers: ['Alex', 'Max'], createdAt: 1, bags: [], entries: [{ name: 'Xx hat', category: 'Ski Gear', person: 'Alex', qty: '', notes: '' }, { name: 'Xx hat', category: 'Ski Gear', person: 'Max', qty: '', notes: '' }] }; });
  await p.goto(U + '#/trips'); await p.waitForTimeout(400);
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.locator('.sheet select').filter({ has: p.locator('option[value="tpl:old2"]') }).selectOption('tpl:old2'); await p.waitForTimeout(500);
  es = await tripEntries(await finish('From old'));
  eq(has(es, 'Xx hat'), ['Alex', 'Ava', 'Max', 'Sam'], 'old template used from New trip covers everyone');

  await p.goto(U + '#/template/' + id); await p.waitForTimeout(500);
  await menu('Template options', 'Delete template');
  ok(p.url().endsWith('#/library') && !(await tpl(id)), 'deleted, back to the Library');
  await b.close();
  done(errs);
})().catch((e) => { console.log('FAIL crashed: ' + e.message.split('\n').slice(0, 4).join(' | ')); process.exit(1); });
