// Route strip under the trip tabs: one trip per theme, no game. The gnome
// starts on the left, walks right as items are packed (flipping frames while
// he moves), and shows his winning picture at the goal. Screenshots in light
// and dark.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, done } = require('./lib');
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const SS = path.join(__dirname, 'out', 'route-');
// [trip name, trip type, theme, outfit]
const TRIPS = [
  ['Tahoe', 'Ski', 'snow', 'snow'],
  ['Desolation', 'Backpacking', 'earth', 'pack'],
  ['Maui', 'Beach', 'sand', 'beach'],
  ['Shasta Lake', 'Lake & Boating', 'water', 'beach'],
  ['Paris', 'General Travel', 'trail', 'base'],
];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const bad = []; p.on('response', (r) => { if (r.url().includes('/gnomes/') && r.status() >= 400) bad.push(r.url()); });
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const firebaseConfig = null; export const HOUSEHOLD_ID = "family";' }));
  await p.route('**/geocoding-api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"results":[]}' }));
  await p.route('**/api.open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800);
  // Where the gnome is on the strip: his feet x in px and his pictures.
  const spot = () => p.locator('.route-strip .rs-gnome').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), moving: el.classList.contains('moving'), imgs: [...el.querySelectorAll('img')].map((i) => i.getAttribute('src')) };
  });
  // Write down every gnome the app draws and whether he walks, from inside the
  // page. Looking once from out here can miss a 1.2 s walk on a busy computer.
  await p.evaluate(() => {
    window.drawn = [];
    const note = (el) => {
      let d = window.drawn.find((x) => x.el === el);
      if (!d) window.drawn.push(d = { el, at: performance.now(), line: el.closest('.route-strip').querySelector('.rs-line').textContent, walked: false });
      if (el.classList.contains('moving')) d.walked = true;
    };
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'attributes') { if (m.target.matches('.rs-gnome') && m.target.isConnected) note(m.target); continue; }
        for (const a of m.addedNodes) { const g = a.querySelector?.('.rs-gnome'); if (g?.isConnected) note(g); }
      }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  // The gnomes drawn since the last tick: ms after that tick's own, and whether each walked.
  const lastWalk = () => p.evaluate(() => {
    const line = document.querySelector('.rs-line').textContent;
    const same = window.drawn.filter((d) => d.line === line);
    return same.map((d) => ({ ms: Math.round(d.at - same[0].at), walked: d.walked }));
  });
  const arrived = () => p.waitForFunction(() => { const g = document.querySelector('.rs-gnome'); return g && !g.classList.contains('moving'); });
  const head = async (name) => {
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200);
    await p.locator('header.appbar').screenshot({ path: `${SS}${name}.png` });
  };
  const toTab = async (t) => { await p.locator(`.trip-tab:has-text("${t}")`).click(); await p.waitForTimeout(400); };
  for (const [name, type, theme, outfit] of TRIPS) {
    await p.goto(APP + '#/trips'); await p.waitForTimeout(500);
    await p.click('text=New trip'); await p.waitForTimeout(700);
    await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
    await p.locator(`.sheet .chip:text-is("${type}")`).tap();
    await p.waitForTimeout(300); await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);
    await p.evaluate(() => { window.drawn = []; });
    const s0 = await spot();
    ok(s0.imgs.length === 2 && s0.imgs.every((s) => /^gnomes\/frames\/[a-z]+-(hike|climb)[12]\.png$/.test(s) && s.includes(`/${outfit}-`)), `${theme}: ${outfit} frames ${s0.imgs}`);
    ok(await p.locator('.route-strip .rs-goal').count() === 2, `${theme}: goal drawn day and night`);
    await head(`${theme}-0`);
    // pack about a third of everyone's items
    await toTab('Pack');
    await p.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click(); await p.waitForTimeout(300);
    const n = await p.locator('.check').count();
    for (let i = 0; i < Math.ceil(n / 3); i++) { await p.locator('.check:not(.on)').first().click(); await p.waitForTimeout(40); }
    // The strip is on the Pack tab too: he walks as you tick. Stay past the
    // redraw 1 s after a tick (the trip's saved progress), which lands mid-walk.
    await p.waitForTimeout(1300); await arrived();
    const walk = await lastWalk();
    ok(walk[0]?.walked, `${theme}: frames flip while he moves`);
    ok(walk.length > 1 && walk.every((d) => d.walked || d.ms > 1100), `${theme}: a redraw doesn't cut his walk short ${JSON.stringify(walk)}`);
    await toTab('Overview'); await arrived();
    const s1 = await spot();
    ok(s1.x > s0.x + 40, `${theme}: further along after packing a third (${s0.x} -> ${s1.x})`);
    await head(`${theme}-33`);
    // pack everything
    await toTab('Pack');
    await p.click('.filter-btn'); await p.click('.sheet button:has-text("Actions for shown items")'); await p.click('text=Mark shown items packed');
    await p.waitForFunction(() => !document.querySelector('.sheet')); // the menu closes itself
    await toTab('Overview'); await p.waitForFunction(() => document.querySelector('.rs-line')?.textContent === 'All packed!'); await arrived();
    const s2 = await spot();
    ok(s2.x > s1.x + 60, `${theme}: at the goal at 100% (${s1.x} -> ${s2.x})`);
    ok(s2.imgs.length === 1 && s2.imgs[0] === `gnomes/${outfit}-winning.webp`, `${theme}: winning picture at the goal`);
    await head(`${theme}-100`);
    await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(300);
    await head(`${theme}-100-night`);
    await p.emulateMedia({ colorScheme: 'light' });
  }
  ok(!bad.length, 'all gnome pictures load ' + bad.join(' '));
  await b.close();
  done(errs);
})();
