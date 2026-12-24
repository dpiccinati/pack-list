// On "Everyone", tapping an item several people have edits every copy:
// name, category, who has it, and Delete for everyone (with Undo).
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const U = APP;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.addInitScript(() => { localStorage.setItem('pack-list-guide-dismissed', '1'); localStorage.setItem('travel-checklist-name', 'Alex'); });
  await p.goto(U); await p.waitForTimeout(800);
  for (const n of ['Alex', 'Sam']) { await p.fill('.add-person > input', n); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(200); }
  await p.locator('button:has-text("Done"), button:has-text("Continue")').first().click(); await p.waitForTimeout(600);
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Test');
  await p.locator('.sheet .chip:text-is("General Travel")').tap();
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1000);
  const id = p.url().split('/trip/')[1].split('/')[0];
  await p.goto(U + `#/trip/${id}/pack`); await p.waitForTimeout(800);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(400);
  const entries = () => p.evaluate((id) => Object.values(JSON.parse(localStorage.getItem('travel-checklist-data-v1'))[`trips/${id}/entries`] || {}), id);
  const pj = (await entries()).filter((e) => e.name === 'Pajamas').map((e) => e.person).sort();
  eq(pj, ['Alex', 'Sam'], 'Pajamas for both');
  // A person chip only checks that person off.
  await p.locator('.item.merged:has-text("Pajamas") .pchip:has-text("Sam")').click(); await p.waitForTimeout(300);
  eq(await p.locator('.sheet').count(), 0, 'tapping a person chip doesn’t open the editor');
  eq((await entries()).filter((e) => e.name === 'Pajamas' && e.status === 'packed').map((e) => e.person), ['Sam'], 'it checks that person off');
  // The empty space beside the chips opens the editor (it used to do nothing).
  const box = await p.locator('.item.merged:has-text("Pajamas")').boundingBox();
  await p.mouse.click(box.x + box.width * 0.85, box.y + box.height * 0.75); await p.waitForTimeout(400);
  eq(await p.locator('.sheet h2').last().innerText(), 'Edit item', 'tapping a merged item opens the edit sheet');
  ok((await p.locator('.sheet').last().innerText()).includes('Changes apply to all 2 copies.'), 'says it changes every copy');
  await p.locator('.sheet input').first().fill('Comfy clothes for the house');
  await p.locator('.sheet select').first().selectOption('Fun & Comfort');
  await p.locator('.sheet .chip:text-is("Sam")').click();
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(500);
  let es = await entries();
  eq(es.filter((e) => e.name === 'Pajamas').length, 0, 'old name gone');
  eq(es.filter((e) => e.name === 'Comfy clothes for the house').map((e) => [e.person, e.category]), [['Alex', 'Fun & Comfort']], 'renamed, moved, and Sam’s copy removed');

  // Add Sam back from the chips, then delete for everyone and undo.
  const row = p.locator('.item:has-text("Comfy clothes for the house")');
  await row.locator('.item-main, .item-name-btn').first().click(); await p.waitForTimeout(400);
  await p.locator('.sheet').last().locator('button:has-text("Delete")').click(); await p.waitForTimeout(300);
  await p.locator('.item.merged:has-text("Socks") .item-name-btn').click(); await p.waitForTimeout(400);
  await p.locator('.sheet .chip:text-is("Shared")').click();
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(400);
  eq((await entries()).filter((e) => e.name === 'Socks').map((e) => e.person).sort(), ['Alex', 'Sam', 'Shared'], 'adding a person adds a copy');
  await p.locator('.item.merged:has-text("Socks") .item-name-btn').click(); await p.waitForTimeout(400);
  await p.click('.sheet button:text-is("Delete for everyone")'); await p.waitForTimeout(400);
  eq((await entries()).filter((e) => e.name === 'Socks').length, 0, 'Delete for everyone');
  await p.click('.toast button:has-text("Undo")'); await p.waitForTimeout(400);
  eq((await entries()).filter((e) => e.name === 'Socks').length, 3, 'Undo brings all copies back');
  await p.locator('.item.merged:has-text("Socks") .item-name-btn').click(); await p.waitForTimeout(400);
  await p.click('.sheet button:has-text("Edit one person")'); await p.waitForTimeout(400);
  ok((await p.locator('.sheet').last().innerText()).includes('Sam'), 'one person’s copy still reachable');
  await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelectorAll('.sheet-backdrop, .sheet').forEach((x) => x.remove())); await p.waitForTimeout(200);

  // A Shared item becomes one each (and back), from the same Who needs it row.
  const tp = (await entries()).find((e) => e.person === 'Shared' && e.category !== 'Before You Leave');
  ok(!!tp, 'a shared item to work with: ' + tp.name);
  await p.locator(`.item:has-text("${tp.name}") .item-main`).first().click(); await p.waitForTimeout(400);
  eq(await p.locator('.sheet .chip.on').allTextContents(), ['Shared'], 'shared item shows Who needs it: Shared');
  await p.locator('.sheet .chip:text-is("Alex")').click(); await p.locator('.sheet .chip:text-is("Sam")').click(); await p.locator('.sheet .chip:text-is("Shared")').click();
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(400);
  eq((await entries()).filter((e) => e.name === tp.name).map((e) => e.person).sort(), ['Alex', 'Sam'], 'Shared → one each');
  // From a one-person view, the sheet still sees every copy (no duplicates).
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Alex")').click(); await p.waitForTimeout(300);
  await p.locator(`.item:has-text("${tp.name}") .item-main`).first().click(); await p.waitForTimeout(400);
  eq((await p.locator('.sheet .chip.on').allTextContents()).sort(), ['Alex', 'Sam'], 'one-person view still shows everyone who has it');
  await p.locator('.sheet .chip:text-is("Shared")').click(); await p.locator('.sheet .chip:text-is("Alex")').click(); await p.locator('.sheet .chip:text-is("Sam")').click();
  await p.click('.sheet button:text-is("Save")'); await p.waitForTimeout(400);
  eq((await entries()).filter((e) => e.name === tp.name).map((e) => e.person), ['Shared'], 'and back to Shared');
  await b.close();
  done(errs);
})();
