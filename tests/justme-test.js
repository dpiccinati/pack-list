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
const tripNames = (p) => texts(p, '.trip-card .hero-name');
const probe = (p, path) => p.evaluate(async (path) => {
  const F = await import('./vendor/firebase.js');
  try { const s = await F.getDoc(F.doc(F.getFirestore(), path)); return s.exists() ? 'READ' : 'missing'; } catch (e) { return e.code; }
}, path);
(async () => {
  const b = await chromium.launch();
  const d = await user(b, 'David'); await signup(d, 'David', 'david@test.com'); await d.waitForSelector('.trip-card', { timeout: 20000 });
  const r = await user(b, 'Regan'); await signup(r, 'Regan', 'regan@test.com'); await r.waitForSelector('.trip-card', { timeout: 20000 });
  await r.waitForTimeout(2500); // let the install sheet (if any) settle
  await r.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  // Regan makes a Just me trip
  await r.click('header button:has-text("New trip")'); await r.waitForTimeout(400);
  await r.fill('.sheet input >> nth=0', 'Girls weekend');
  await r.click('.sheet .segmented button:text-is("Just me")');
  eq(await r.locator('.sheet .field:has-text("Who sees") .hint').textContent(), 'Only you see this trip. You can still invite people to it.', 'Just me hint');
  await r.click('.sheet .chip:text-is("Backpacking")');
  eq(await texts(r, '.sheet .traveler-picker .chip.on'), ['Regan'], 'Just me picks only you');
  await r.screenshot({ path: SS + 'jm-1-new.png' });
  await r.click('.sheet button:text-is("Next: review list")'); await r.click('.sheet button:text-is("Create trip")'); await r.waitForTimeout(2000);
  const tid = r.url().split('/trip/')[1].split('/')[0];
  await r.goto(URL0 + '#/trips'); await r.waitForTimeout(1200);
  eq(await tripNames(r), ['Girls weekend', 'JMT'], 'Regan sees her trip');
  ok((await texts(r, '.trip-card .badge')).includes('Just me'), 'with a Just me badge');
  await r.screenshot({ path: SS + 'jm-2-regan.png' });
  await d.waitForTimeout(1000);
  eq([await tripNames(d), await probe(d, 'trips/' + tid), await probe(d, `trips/${tid}/entries/x`)], [['JMT'], 'permission-denied', 'permission-denied'], 'crew-mate can’t see a Just me trip');
  // Regan invites Kyle (another family) and David
  await r.goto(URL0 + '#/trip/' + tid); await r.waitForTimeout(1000);
  await r.click('[aria-label="Share trip"]'); await r.waitForTimeout(400);
  eq(await r.locator('.sheet h2').last().textContent(), 'Invite people', 'Just me share sheet');
  await r.click('text=Send invite link'); await r.waitForFunction(() => window.__shared, null, { timeout: 10000 });
  const link = await r.evaluate(() => window.__shared);
  await r.screenshot({ path: SS + 'jm-3-share.png' });
  await r.locator('.sheet [aria-label=Close]').last().click();
  const k = await user(b, 'Kyle'); await signup(k, 'Kyle', 'kyle@test.com');
  await k.waitForSelector('text=Who travels with you?', { timeout: 20000 });
  await k.click('button:has-text("Skip for now")');
  await k.waitForSelector('text=No trips yet', { timeout: 20000 });
  await k.goto(link); await k.waitForTimeout(3000);
  const jb = k.locator('.sheet button:text-is("Add to the list")'); if (await jb.count()) { await jb.click(); await k.waitForTimeout(1000); }
  await k.goto(URL0 + '#/trips'); await k.waitForTimeout(1200);
  eq(await tripNames(k), ['Girls weekend'], 'Kyle joined by link');
  const tdoc = await r.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); return (await F.getDoc(F.doc(F.getFirestore(), 'trips/' + id))).data(); }, tid);
  ok(tdoc.households.length === 2 && tdoc.households.every((x) => x.startsWith('u:')) && tdoc.owner.startsWith('u:'), 'personal invite adds just the person, not their crew');
  // David also opens the link -> joins just himself
  await d.goto(link); await d.waitForTimeout(3000);
  const jb2 = d.locator('.sheet button:text-is("Add to the list")'); if (await jb2.count()) { await jb2.click(); await d.waitForTimeout(1000); }
  await d.goto(URL0 + '#/trips'); await d.waitForTimeout(1200);
  eq(await tripNames(d), ['Girls weekend', 'JMT'], 'David after invite');
  // David leaves, then Regan switches to Family
  await d.goto(URL0 + '#/trip/' + tid); await d.waitForTimeout(800);
  await d.click('[aria-label="Trip options"]'); await d.click('.menu-item:has-text("Leave this trip")'); await d.waitForTimeout(1500);
  eq(await tripNames(d), ['JMT'], 'David after leaving');
  await r.goto(URL0 + '#/trip/' + tid); await r.waitForTimeout(800);
  await r.click('[aria-label="Trip options"]'); await r.click('.menu-item:has-text("Edit trip details")'); await r.waitForTimeout(400);
  await r.click('.sheet .segmented button:text-is("Crew")'); await r.click('.sheet button:text-is("Save")'); await r.waitForTimeout(2000);
  await d.goto(URL0 + '#/trips'); await d.waitForTimeout(1500);
  eq(await tripNames(d), ['Girls weekend', 'JMT'], 'switching to Crew shares it with the crew');
  await k.goto(URL0 + '#/trips'); await k.waitForTimeout(1000);
  eq(await tripNames(k), ['Girls weekend'], 'Kyle keeps it');
  // and back to Just me
  await r.click('[aria-label="Trip options"]'); await r.click('.menu-item:has-text("Edit trip details")'); await r.waitForTimeout(400);
  await r.click('.sheet .segmented button:text-is("Just me")'); await r.click('.sheet button:text-is("Save")'); await r.waitForTimeout(2000);
  await d.goto(URL0 + '#/trips'); await d.waitForTimeout(1500);
  eq(await tripNames(d), ['JMT'], 'back to Just me hides it from the crew');
  // Kyle can't flip ownership
  const flip = await k.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); try { await F.updateDoc(F.doc(F.getFirestore(), 'trips/' + id), { owner: 'x' }); return 'WROTE'; } catch (e) { return e.code; } }, tid);
  eq(flip, 'permission-denied', 'guest can’t take ownership');
  const kick = await k.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); try { await F.updateDoc(F.doc(F.getFirestore(), 'trips/' + id), { households: ['zzz'] }); return 'WROTE'; } catch (e) { return e.code; } }, tid);
  eq(kick, 'permission-denied', 'guest can’t remove everyone');
  await k.goto(URL0 + '#/trip/' + tid); await k.waitForTimeout(800);
  await k.click('[aria-label="Trip options"]'); await k.click('.menu-item:has-text("Leave this trip")'); await k.waitForTimeout(1500);
  eq(await tripNames(k), [], 'Kyle after leaving');
  eq(await (async () => { await r.goto(URL0 + '#/trips'); await r.waitForTimeout(1000); return tripNames(r); })(), ['Girls weekend', 'JMT'], 'Regan still has it');
  await b.close();
  done([d, r, k].map((p) => p.errs));
})().catch((e) => { console.log('FAIL crashed: ' + e.message.split('\n')[0]); process.exit(1); });
