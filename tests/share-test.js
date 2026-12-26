const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'sh-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const URL0 = APP;
const log = (...a) => console.log(...a);
async function user(b, label) {
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => { navigator.share = async (d) => { window.__shared = d.url; }; });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/emulator|favicon|Failed to load resource/.test(m.text())) p.errs.push(m.text().slice(0, 200)); });
  p.on('dialog', (d) => { log(`  [${label} dialog] ${d.message().split('\n')[0]}`); d.type() === 'prompt' ? d.accept('Fox family') : d.accept(); });
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
  p.label = label;
  return p;
}
async function signup(p, name, email, url = URL0) {
  await p.goto(url); await p.waitForSelector('form.login', { timeout: 15000 });
  await p.click('.segmented button:text-is("Create account")');
  await p.fill('input[autocomplete=given-name]', name);
  await p.fill('input[type=email]', email);
  await p.fill('input[type=password]', 'secret123');
  await p.click('form button[type=submit]');
}
const texts = async (p, sel) => (await p.locator(sel).allTextContents()).map((s) => s.trim());
(async () => {
  const b = await chromium.launch();
  // 1. David: legacy email -> claims family, trips migrate
  const d = await user(b, 'David');
  await signup(d, 'David', 'david@test.com');
  await d.waitForSelector('.trip-card', { timeout: 20000 });
  eq(await texts(d, '.trip-card .hero-name'), ['JMT'], 'legacy email claims the original crew and its trip');
  await d.click('.trip-card'); await d.waitForTimeout(800);
  await d.click('.trip-tab:has-text("Pack")'); await d.waitForTimeout(800);
  eq(await d.locator('.item').count(), 5, 'trip entries migrate');
  await d.screenshot({ path: SS + '1-david.png' });

  // 2. Regan: legacy email -> same family
  const r = await user(b, 'Regan');
  await signup(r, 'Regan', 'regan@test.com');
  await r.waitForSelector('.trip-card', { timeout: 20000 });
  eq(await texts(r, '.trip-card .hero-name'), ['JMT'], 'second legacy email joins the same crew');

  // 3. Kyle: new user -> family setup
  const k = await user(b, 'Kyle');
  await signup(k, 'Kyle', 'kyle@test.com');
  // New users get "Kyle's crew" automatically, then the "Who travels with you?" step.
  await k.waitForSelector('text=Who travels with you?', { timeout: 20000 });
  await k.screenshot({ path: SS + '2-setup.png' });
  await k.click('button:has-text("Skip for now")');
  await k.waitForSelector('text=No trips yet', { timeout: 20000 });
  eq(await k.locator('.trip-card').count(), 0, 'a new user sees nothing of other crews');
  await k.waitForTimeout(1500); // starter Library loads on its own
  // Kyle adds wife Jen as a traveler
  await k.goto(URL0 + '#/settings'); await k.waitForTimeout(800);
  await k.fill('.add-person > input', 'Jen'); await k.click('.add-person-row button:has-text("Add")'); await k.waitForTimeout(500);

  // 4. David shares JMT
  await d.click('[aria-label="Invite people"]'); await d.waitForTimeout(400);
  await d.click('text=Send invite link'); await d.waitForFunction(() => window.__shared, null, { timeout: 10000 });
  const tripLink = await d.evaluate(() => window.__shared);
  ok(/#\/join\/\w+$/.test(tripLink), 'trip invite link');
  await d.screenshot({ path: SS + '3-share.png' });
  await d.locator('.sheet [aria-label=Close]').last().click();

  // 5. Kyle opens the link
  await k.goto(tripLink); await k.waitForTimeout(3000);
  await k.screenshot({ path: SS + '4-join.png' });
  const joinBtn = k.locator('.sheet button:text-is("Join the list")');
  if (await joinBtn.count()) {
    await k.click('.sheet .chip:text-is("Jen")');
    await joinBtn.click(); await k.waitForTimeout(1200);
  } else ok(false, 'join sheet shown');
  ok(k.url().endsWith('#/trip/jmt/pack'), 'Kyle lands on the shared trip');
  const kChips = (await k.locator('.chip-row >> nth=0').innerText()).replace(/\n/g, ' ');
  ok(await k.locator('.item').count() > 20 && /Shared 3\b/.test(kChips) && kChips.includes('Kyle') && kChips.includes('Jen'), 'Kyle and Jen get their lists, and bring no Shared items: ' + kChips);
  await k.screenshot({ path: SS + '5-kyle-pack.png' });
  await d.waitForTimeout(1500);
  await d.goto(URL0 + '#/trip/jmt/pack'); await d.waitForTimeout(1500);
  const dChips = (await d.locator('.chip-row >> nth=0').innerText()).replace(/\n/g, ' ');
  ok(dChips.includes('Kyle') && dChips.includes('Jen'), 'David sees the new people live: ' + dChips);
  // family race on the shared trip
  await d.click('[aria-label="Trip options"]'); await d.click('.menu-item:has-text("Game")'); await d.waitForTimeout(400);
  await d.click('.sheet .mode-opt:has-text("Crew race")'); await d.waitForTimeout(500);
  await d.locator('.sheet [aria-label=Close]').last().click(); await d.waitForTimeout(400);
  for (let i = 0; i < 3; i++) { await d.locator('.check:not(.on)').first().click(); await d.waitForTimeout(200); }
  await d.goto(URL0 + '#/trip/jmt'); await d.waitForTimeout(1200);
  ok(/Kyle’s crew/.test(await d.locator('.team-race').innerText().catch(() => '')), 'crew race shows both crews');
  await d.locator('.gnome-card').screenshot({ path: SS + '7-family-race.png' }).catch(() => {});
  await k.goto(URL0 + '#/trip/jmt'); await k.waitForTimeout(1500);
  ok((await k.locator('.team-race').innerText().catch(() => '')).length > 0, 'Kyle sees the crew race');

  // 6. Kyle invites Jen into his family
  await k.goto(URL0 + '#/settings'); await k.waitForTimeout(800);
  await k.evaluate(() => { window.__shared = null; });
  await k.click('text=Invite to crew'); await k.waitForFunction(() => window.__shared, null, { timeout: 10000 });
  const famLink = await k.evaluate(() => window.__shared);
  await k.screenshot({ path: SS + '6-family.png' });
  const j = await user(b, 'Jen');
  await j.goto(famLink); await j.waitForTimeout(500);
  await signup(j, 'Jen', 'jen@test.com', famLink);
  await j.waitForSelector('.trip-card', { timeout: 20000 });
  eq(await texts(j, '.trip-card .hero-name'), ['JMT'], 'Jen joins Kyle’s crew and sees its trips');
  await j.goto(URL0 + '#/library'); await j.waitForTimeout(800);
  ok(/^\d{3} items$/.test(await j.locator('.eyebrow').first().textContent()), 'Jen shares the crew Library');

  // 7. Stranger: cannot see anything
  const x = await user(b, 'Stranger');
  await signup(x, 'Sam', 'sam@test.com');
  await x.waitForSelector('text=Who travels with you?', { timeout: 20000 });
  const probe = await x.evaluate(async () => {
    const F = await import('./vendor/firebase.js');
    const db = F.getFirestore();
    const out = {};
    for (const p of ['households/family/items/i1', 'trips/jmt', 'households/family/meta/settings']) {
      try { await F.getDoc(F.doc(db, p)); out[p] = 'READ'; } catch (e) { out[p] = e.code; }
    }
    return out;
  });
  ok(Object.values(probe).every((v) => v === 'permission-denied'), 'stranger can read nothing: ' + JSON.stringify(probe));
  // Kyle probes David's private data
  const probe2 = await k.evaluate(async () => {
    const F = await import('./vendor/firebase.js');
    const db = F.getFirestore();
    const out = {};
    for (const p of ['households/family/items/i1', 'households/family/meta/settings', 'trips/jmt']) {
      try { const s = await F.getDoc(F.doc(db, p)); out[p] = s.exists() ? 'READ' : 'missing'; } catch (e) { out[p] = e.code; }
    }
    try { await F.setDoc(F.doc(db, 'users/' + 'zzz'), { householdId: 'family' }); out.spoof = 'WROTE'; } catch (e) { out.spoof = e.code; }
    return out;
  });
  eq(probe2, { 'households/family/items/i1': 'permission-denied', 'households/family/meta/settings': 'permission-denied', 'trips/jmt': 'READ', spoof: 'permission-denied' }, 'other crew sees only the shared trip');
  await b.close();
  done([d, r, k, j, x].map((p) => p.errs));
})().catch((e) => { console.log('FAIL crashed: ' + e.message.split('\n')[0]); process.exit(1); });
