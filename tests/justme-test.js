const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out', 'tour'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'sh-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const URL0 = 'http://localhost:8124/';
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
  log('hint:', await r.locator('.sheet .field:has-text("Who sees") .hint').textContent());
  await r.click('.sheet .chip:text-is("Backpacking")');
  log('travelers picked:', await texts(r, '.sheet .traveler-picker .chip.on'));
  await r.screenshot({ path: SS + 'jm-1-new.png' });
  await r.click('.sheet button:text-is("Create trip")'); await r.waitForTimeout(2000);
  const tid = r.url().split('/trip/')[1].split('/')[0];
  await r.goto(URL0 + '#/trips'); await r.waitForTimeout(1200);
  log('Regan trips:', await tripNames(r), 'badges:', await texts(r, '.trip-card .badge'));
  await r.screenshot({ path: SS + 'jm-2-regan.png' });
  await d.waitForTimeout(1000);
  log('David trips:', await tripNames(d), 'probe:', await probe(d, 'trips/' + tid), await probe(d, `trips/${tid}/entries/x`));
  // Regan invites Kyle (another family) and David
  await r.goto(URL0 + '#/trip/' + tid); await r.waitForTimeout(1000);
  await r.click('[aria-label="Share trip"]'); await r.waitForTimeout(400);
  log('share sheet title:', await r.locator('.sheet h2').last().textContent());
  await r.click('text=Send invite link'); await r.waitForFunction(() => window.__shared, null, { timeout: 10000 });
  const link = await r.evaluate(() => window.__shared);
  await r.screenshot({ path: SS + 'jm-3-share.png' });
  await r.locator('.sheet [aria-label=Close]').last().click();
  const k = await user(b, 'Kyle'); await signup(k, 'Kyle', 'kyle@test.com');
  await k.waitForSelector('text=Start a family group', { timeout: 20000 });
  await k.fill('.card.login input >> nth=0', 'Fox family'); await k.click('text=Create family group');
  await k.waitForSelector('text=No trips yet', { timeout: 20000 });
  await k.goto(link); await k.waitForTimeout(3000);
  const jb = k.locator('.sheet button:text-is("Add to the list")'); if (await jb.count()) { await jb.click(); await k.waitForTimeout(1000); }
  await k.goto(URL0 + '#/trips'); await k.waitForTimeout(1200);
  log('Kyle trips:', await tripNames(k), 'badges:', await texts(k, '.trip-card .badge'));
  const tdoc = await r.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); return (await F.getDoc(F.doc(F.getFirestore(), 'trips/' + id))).data(); }, tid);
  log('households:', tdoc.households.map((x) => x.startsWith('u:') ? 'u:…' : x), 'owner u:', tdoc.owner.startsWith('u:'), 'names:', Object.values(tdoc.familyNames));
  // David also opens the link -> joins just himself
  await d.goto(link); await d.waitForTimeout(3000);
  const jb2 = d.locator('.sheet button:text-is("Add to the list")'); if (await jb2.count()) { await jb2.click(); await d.waitForTimeout(1000); }
  await d.goto(URL0 + '#/trips'); await d.waitForTimeout(1200);
  log('David after invite:', await tripNames(d));
  // David leaves, then Regan switches to Family
  await d.goto(URL0 + '#/trip/' + tid); await d.waitForTimeout(800);
  await d.click('[aria-label="Trip options"]'); await d.click('.menu-item:has-text("Leave this trip")'); await d.waitForTimeout(1500);
  log('David after leaving:', await tripNames(d));
  await r.goto(URL0 + '#/trip/' + tid); await r.waitForTimeout(800);
  await r.click('[aria-label="Trip options"]'); await r.click('.menu-item:has-text("Edit trip details")'); await r.waitForTimeout(400);
  await r.click('.sheet .segmented button:text-is("Family")'); await r.click('.sheet button:text-is("Save")'); await r.waitForTimeout(2000);
  await d.goto(URL0 + '#/trips'); await d.waitForTimeout(1500);
  log('David after Family switch:', await tripNames(d));
  await k.goto(URL0 + '#/trips'); await k.waitForTimeout(1000);
  log('Kyle still has it:', await tripNames(k));
  // and back to Just me
  await r.click('[aria-label="Trip options"]'); await r.click('.menu-item:has-text("Edit trip details")'); await r.waitForTimeout(400);
  await r.click('.sheet .segmented button:text-is("Just me")'); await r.click('.sheet button:text-is("Save")'); await r.waitForTimeout(2000);
  await d.goto(URL0 + '#/trips'); await d.waitForTimeout(1500);
  log('David after Just me again:', await tripNames(d));
  // Kyle can't flip ownership
  const flip = await k.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); try { await F.updateDoc(F.doc(F.getFirestore(), 'trips/' + id), { owner: 'x' }); return 'WROTE'; } catch (e) { return e.code; } }, tid);
  log('Kyle owner flip:', flip);
  const kick = await k.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); try { await F.updateDoc(F.doc(F.getFirestore(), 'trips/' + id), { households: ['zzz'] }); return 'WROTE'; } catch (e) { return e.code; } }, tid);
  log('Kyle kicks everyone:', kick);
  await k.goto(URL0 + '#/trip/' + tid); await k.waitForTimeout(800);
  await k.click('[aria-label="Trip options"]'); await k.click('.menu-item:has-text("Leave this trip")'); await k.waitForTimeout(1500);
  log('Kyle after leaving:', await tripNames(k), '| Regan still has:', await (async () => { await r.goto(URL0 + '#/trips'); await r.waitForTimeout(1000); return tripNames(r); })());
  for (const p of [d, r, k]) if (p.errs.length) log(p.label, 'errors:', p.errs);
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
