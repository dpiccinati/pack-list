// Fourth review (PLAN.md §15): countdown in the header (no Overview card),
// one Plans tab, Review list after New trip, "All" on shared rows, the Pack
// search button, Pack for home, share as text, print, shorter Settings and
// no Savage attitude.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const U = APP;
const SS = require('path').join(__dirname, 'out', 'r4-');
const day = (n) => new Date(Date.now() + n * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.addInitScript(() => {
    localStorage.setItem('pack-list-guide-dismissed', '1'); localStorage.setItem('travel-checklist-name', 'Alex');
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } }, configurable: true });
    window.print = () => { window.__printed = document.querySelector('.print-page')?.innerText || ''; window.__printing = document.body.classList.contains('printing'); };
  });
  await p.goto(U); await p.waitForTimeout(800);
  for (const n of ['Alex', 'Sam']) { await p.fill('.add-person > input', n); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(200); }
  await p.locator('button:has-text("Done"), button:has-text("Continue")').first().click(); await p.waitForTimeout(600);

  // New trip → Review list: untick Ski Gear.
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe');
  const dates = p.locator('.sheet input[type=date]');
  await dates.nth(0).fill(day(-2)); await dates.nth(1).fill(day(0));
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.click('.sheet button:text-is("Next: review list")'); await p.waitForTimeout(500);
  ok(await p.locator('.sheet[aria-label="Review list"]').count() === 1, 'Review list opens');
  const cats = await p.locator('.review-row strong').allInnerTexts();
  ok(cats.includes('Ski Gear') && cats.includes('Clothing'), 'review lists categories: ' + cats.length);
  const before = await p.locator('.review-sum').innerText();
  ok(/Alex \d+ · Sam \d+ · Shared \d+/.test(before), 'per-person counts: ' + before);
  await p.locator('.review-row:has-text("Ski Gear") input').uncheck(); await p.waitForTimeout(200);
  ok(await p.locator('.review-sum').innerText() !== before, 'summary updates');
  await p.screenshot({ path: SS + '1-review.png' });
  // Back keeps the New trip form; Next again reopens the review.
  await p.click('.sheet[aria-label="Review list"] button:text-is("Back")'); await p.waitForTimeout(400);
  eq(await p.locator('.sheet input[placeholder="e.g. Tahoe ski week"]').inputValue(), 'Tahoe', 'Back keeps the form');
  await p.click('.sheet button:text-is("Next: review list")'); await p.waitForTimeout(500);
  await p.locator('.review-row:has-text("Ski Gear") input').uncheck(); await p.waitForTimeout(200);
  await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1000);
  eq(await p.locator('.sheet').count(), 0, 'both sheets close');
  const id = p.url().split('/trip/')[1].split('/')[0];
  const data = () => p.evaluate(() => JSON.parse(localStorage.getItem('travel-checklist-data-v1')));
  const entries = async () => Object.values((await data())[`trips/${id}/entries`] || {});
  const es = await entries();
  ok(es.length > 30 && !es.some((e) => e.category === 'Ski Gear'), `unticked category left out (${es.length} items)`);

  // Header countdown; no Overview hero card; last-day card.
  const type = await p.locator('.th-type').textContent();
  ok(/Ski/.test(type) && /Day 3 of 3/.test(type), 'countdown in header: ' + type);
  eq(await p.locator('.hero').count(), 0, 'no hero card on Overview');
  ok(await p.locator('text=Heading home today?').count() === 1, 'last-day Pack for home card');
  eq(await p.locator('.sweep-card:has-text("Leaving")').count(), 0, 'no "Leaving" card mid-trip');
  await p.screenshot({ path: SS + '2-overview.png' });

  // Pack: "All" on shared rows, the search button.
  await p.goto(U + `#/trip/${id}/pack`); await p.waitForTimeout(700);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(400);
  ok(await p.locator('.item.merged .check-all').count() > 0, '"All" on shared rows');
  eq(await p.locator('.item:not(.merged) .check-all').count(), 0, 'no "All" on single rows');
  await p.click('.search-btn'); await p.waitForTimeout(300);
  await p.keyboard.type('pajam'); await p.waitForTimeout(400);
  eq(await p.locator('.group .item').count(), 1, 'search finds Pajamas');
  await p.screenshot({ path: SS + '3-search.png' });
  await p.click('.search-btn'); await p.waitForTimeout(300);
  // Check off a few, then Pack for home.
  // Packed rows sink to the bottom of their group, so the first box is always a new one.
  for (let i = 0; i < 4; i++) { await p.locator('.group .item .check').first().click(); await p.waitForTimeout(250); }
  const nPacked = (await entries()).filter((e) => e.status === 'packed').length;
  ok(nPacked >= 4, 'items checked off: ' + nPacked);
  await p.click('[aria-label="Trip options"]'); await p.waitForTimeout(300);
  const menu = await p.locator('.menu-item').allInnerTexts();
  ok(menu.includes('Pack for home') && menu.includes('Print or send the list') && !menu.includes('Uncheck everything'), 'trip menu: ' + menu.join(', '));
  await p.click('.menu-item:has-text("Pack for home")'); await p.waitForTimeout(600);
  eq((await entries()).filter((e) => e.status === 'packed').length, 0, 'Pack for home unchecks everything');
  ok(!!(await data()).trips[id].homeAt && p.url().endsWith('/pack'), 'marked and opens Pack');
  await p.goto(U + `#/trip/${id}`); await p.waitForTimeout(500);
  eq(await p.locator('text=Heading home today?').count(), 0, 'card goes away');

  // Share as text and Print.
  await p.click('[aria-label="Trip options"]'); await p.waitForTimeout(300);
  await p.click('.menu-item:has-text("Print or send")'); await p.waitForTimeout(400); await p.click('.menu-item:has-text("Send as text")'); await p.waitForTimeout(400);
  const text = await p.evaluate(() => window.__copied || '');
  ok(text.startsWith('Tahoe\n') && text.includes('\nSHARED\n') && text.includes('\nALEX\n') && text.includes('☐ Pajamas') && text.includes('BEFORE YOU LEAVE'), 'list as text');
  await p.click('[aria-label="Trip options"]'); await p.waitForTimeout(300);
  await p.click('.menu-item:has-text("Print or send")'); await p.waitForTimeout(400); await p.click('.menu-item:text-is("Print")'); await p.waitForTimeout(400);
  const printed = await p.evaluate(() => [window.__printed || '', window.__printing]);
  ok(printed[0].includes('Tahoe') && printed[0].includes('Sam') && printed[0].includes('Pajamas') && printed[1], 'print page');

  // Plans tab: three trip tabs; old links open the right view.
  eq(await p.locator('.trip-tab span').allInnerTexts(), ['OVERVIEW', 'PACK', 'PLANS'].map((s) => s), 'three trip tabs');
  await p.goto(U + `#/trip/${id}/notes`); await p.waitForTimeout(500);
  eq(await p.locator('.itin-switch button').allInnerTexts(), ['Day by day', 'Bookings', 'Notes'], 'Plans views');
  eq(await p.locator('.itin-switch button.on').innerText(), 'Notes', 'old Notes link opens Notes');
  ok(await p.locator('button:has-text("Add note")').count() > 0, 'notes and files in Plans');
  await p.goto(U + `#/trip/${id}/itinerary`); await p.waitForTimeout(400);
  ok(await p.locator('.trip-tab.on:has-text("Plans")').count() === 1, 'old Itinerary link opens Plans');
  await p.screenshot({ path: SS + '4-plans.png' });

  // Settings: Travelers first; devices and games on their own screen.
  await p.goto(U + '#/settings'); await p.waitForTimeout(500);
  eq(await p.locator('.card h3').first().textContent(), 'Travelers', 'Travelers first');
  ok(await p.locator('a.settings-row:has-text("Devices & games")').count() === 1, 'Devices & games row');
  eq(await p.locator('.card h3:text-is("This device")').count(), 0, 'This device moved off Settings');
  await p.screenshot({ path: SS + '5-settings.png', fullPage: true });
  await p.click('a.settings-row:has-text("Devices & games")'); await p.waitForTimeout(500);
  ok(await p.locator('.card h3:text-is("This device")').count() === 1 && await p.locator('.card h3:text-is("Games")').count() === 1, 'Devices & games screen');

  // Savage is gone; a phone set to it gets Heckle.
  await p.evaluate(() => localStorage.setItem('pack-list-game-v1', JSON.stringify({ def: 'gnome', tone: 'savage' })));
  await p.reload(); await p.waitForTimeout(800);
  const tones = await p.locator('.segmented:has(button[data-value="cheeky"]) button').allInnerTexts();
  eq(tones, ['Friendly', 'Heckle'], 'attitudes');
  eq(await p.locator('button[data-value="cheeky"].on').count(), 1, 'Savage phones get Heckle');
  eq(await p.locator('text=Show more attitudes').count(), 0, 'no unlock link');

  await b.close();
  done(errs);
})();
