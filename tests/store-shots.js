// App Store screenshots: stages a sample crew trip in demo mode, captures the
// screens, then frames each one with a caption at 1290x2796 (6.7" iPhone).
// Output: docs/store/. Run with the demo server on 8125.
const { chromium, devices } = require('playwright');
const { DEMO } = require('./urls.js');
const path = require('path');
const fs = require('fs');
const OUT = path.join(__dirname, '..', 'docs', 'store');
const RAW = path.join(__dirname, 'out', 'store');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(RAW, { recursive: true });
const U = DEMO;
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const K = 'travel-checklist-data-v1';

const SHOTS = [
  ['1-builds', 'Your list builds itself', 'Pick the trip type and who’s going. PackTogether fills in the rest.'],
  ['2-crew', 'Everyone gets their own list', 'See who’s packed and who’s still behind, at a glance.'],
  ['3-live', 'Check-offs sync live', 'Mark it packed on your phone and the whole crew sees it.'],
  ['4-weather', 'Packs for the forecast', 'Snow on the way? It suggests the gear to bring.'],
  ['5-kids', 'Even the kids pack', 'Big check boxes, a surprise for every item and a party at 100%.'],
];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { get: () => true });
    localStorage.setItem('pack-list-guide-dismissed', '1');
    localStorage.setItem('travel-checklist-name', 'Alex');
  });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ results: [{ name: 'Tahoe City', latitude: 39.17, longitude: -120.14, admin1: 'California', country_code: 'US' }] }) }));
  const dates = [0, 1, 2, 3, 4].map((n) => day(n + 6));
  await p.route('**/api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ daily: {
    time: dates, weather_code: [73, 3, 0, 71, 1], temperature_2m_max: [28, 31, 36, 30, 38], temperature_2m_min: [14, 18, 20, 16, 22],
    precipitation_probability_max: [90, 20, 0, 70, 10], snowfall_sum: [4, 0, 0, 2, 0] } }) }));
  // Scroll so the element (found inside the page) sits just below the trip's sticky header.
  const bring = async (find) => {
    for (let i = 0; i < 2; i++) { // the header shrinks as the page scrolls, so settle twice
      await p.evaluate((src) => {
        const el = eval(src)();
        const bar = Math.max(0, ...[...document.querySelectorAll('.th-head, .th-head *, .trip-tabs, .route-strip')].map((x) => x.getBoundingClientRect()).filter((r) => r.top < 200 && r.height).map((r) => r.bottom));
        window.scrollBy(0, el.getBoundingClientRect().top - bar - 12);
      }, find.toString());
      await p.waitForTimeout(400);
    }
  };
  const shot = (n) => p.screenshot({ path: path.join(RAW, n + '.png') });

  await p.goto(U); await p.waitForTimeout(1000);
  // Who travels: Alex, Sam, Mia (kid), Leo (kid).
  for (const [n, k] of [['Alex', 'Adult'], ['Sam', 'Adult'], ['Mia', 'Kid'], ['Leo', 'Kid']]) {
    const inp = p.locator('.add-person > input'); if (!(await inp.count())) break;
    await inp.fill(n); await p.click(`.add-person-row .segmented button:text-is("${k}")`).catch(() => {}); await p.click('.add-person-row button:has-text("Add")'); await p.waitForTimeout(250);
  }
  if (await p.locator('button:has-text("Done"), button:has-text("Continue")').count()) await p.locator('button:has-text("Done"), button:has-text("Continue")').first().click();
  else await p.click('button:has-text("Skip for now")');
  await p.waitForTimeout(800);

  // 1: New trip sheet with the preview.
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(500);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', 'Tahoe ski week');
  await p.fill('.sheet input[placeholder="Town or address, e.g. Truckee"]', 'Tahoe City'); await p.waitForTimeout(1200);
  await p.fill('.sheet input[type=date] >> nth=0', dates[0]); await p.fill('.sheet input[type=date] >> nth=1', dates[4]);
  await p.locator('.sheet .chip:text-is("Ski")').tap(); await p.waitForTimeout(500);
  await p.evaluate(() => { const s = document.querySelector('.sheet .sheet-body') || document.querySelector('.sheet'); s.scrollTop = s.scrollHeight; });
  await p.waitForTimeout(400); await shot('1-builds');
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);
  const tid = p.url().split('/trip/')[1].split('/')[0];

  // Some of the crew have started packing.
  await p.evaluate(({ tid, K }) => {
    const d = JSON.parse(localStorage.getItem(K));
    const es = Object.values(d[`trips/${tid}/entries`]).filter((e) => e.category !== 'Before You Leave');
    const share = { Alex: 0.8, Sam: 0.55, Mia: 0.35, Leo: 0.15, Shared: 0.5 };
    const by = { Shared: 'Sam' };
    const seen = {};
    for (const e of es) {
      seen[e.person] = (seen[e.person] || 0) + 1;
      const n = es.filter((x) => x.person === e.person).length;
      if (seen[e.person] <= Math.round(n * (share[e.person] ?? 0.3))) Object.assign(e, { status: 'packed', checkedBy: by[e.person] || e.person, checkedAt: Date.now() });
    }
    localStorage.setItem(K, JSON.stringify(d));
  }, { tid, K });
  await p.reload(); await p.waitForTimeout(1500);

  // 2: Overview packing card with each person's progress.
  await bring(() => [...document.querySelectorAll('.card')].find((x) => x.textContent.includes('items packed'))); await shot('2-crew');

  // 4: weather tips.
  await bring(() => [...document.querySelectorAll('.card')].find((x) => x.querySelector('.wx-strip'))); await shot('4-weather');

  // 3: Pack list, everyone, with "packed by".
  await p.goto(U + `#/trip/${tid}/pack`); await p.waitForTimeout(1000);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(500);
  // A section with things still to pack; open its Packed row to show who packed what.
  const group = () => [...document.querySelectorAll('.group')].find((x) => x.textContent.includes('Outerwear'));
  const packedRow = p.locator('.group:has-text("Outerwear") .packed-toggle');
  if (await packedRow.count()) { await packedRow.first().click(); await p.waitForTimeout(400); }
  await bring(group); await shot('3-live');

  // 5: kid mode on Mia's list.
  await p.evaluate(() => { const k = 'pack-list-game-v1'; const g = JSON.parse(localStorage.getItem(k) || '{}'); g.kid = true; localStorage.setItem(k, JSON.stringify(g)); });
  await p.reload(); await p.waitForTimeout(1200);
  await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300); await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Mia")').click(); await p.waitForTimeout(600);
  await bring(() => [...document.querySelectorAll('.group')].find((x) => x.textContent.includes('Ski Gear')));
  // Shows are shuffled: check things off until the gnome dances.
  const boxes = p.locator('.group:has-text("Ski Gear") .item:not(.packed) .check');
  for (let i = 0; i < 6 && (await boxes.count()); i++) {
    await boxes.nth(1).click(); await p.waitForTimeout(150);
    if (await p.locator('.kidshow[data-show=dance]').count()) break;
    await p.waitForTimeout(1200);
  }
  await p.waitForTimeout(850); await shot('5-kids');
  await b.close();

  // Frame each capture with its caption.
  const fb = await chromium.launch();
  const fp = await fb.newPage({ viewport: { width: 1290, height: 2796 }, deviceScaleFactor: 1 });
  for (const [n, title, sub] of SHOTS) {
    const img = 'data:image/png;base64,' + fs.readFileSync(path.join(RAW, n + '.png')).toString('base64');
    await fp.setContent(`<html><head><style>
      @import url('https://fonts.googleapis.com/css2?family=Roboto+Condensed:wght@800&family=Nunito+Sans:wght@600&display=swap');
      body{margin:0;width:1290px;height:2796px;overflow:hidden;background:linear-gradient(170deg,#2f4a35 0%,#3d5e45 55%,#b5643a 140%);font-family:'Nunito Sans',sans-serif;color:#fff;position:relative}
      h1{font:800 112px/1.02 'Roboto Condensed',sans-serif;margin:110px 90px 0;letter-spacing:-1px}
      p{font-size:52px;line-height:1.3;margin:24px 90px 0;opacity:.9}
      .phone{position:absolute;left:50%;top:470px;transform:translateX(-50%);width:1060px;border-radius:84px;overflow:hidden;box-shadow:0 50px 120px rgba(0,0,0,.45);border:18px solid #14211a;background:#14211a}
      .phone img{display:block;width:100%}
    </style></head><body><h1>${title}</h1><p>${sub}</p><div class="phone"><img src="${img}"></div></body></html>`);
    await fp.waitForTimeout(800);
    await fp.screenshot({ path: path.join(OUT, n + '.png') });
  }
  await fb.close();
  console.log('errors:', errs.length ? errs : 'none');
})();
