// Delete account (emulator). Run `node emulator/seed.js` first.
// Kyle and Jen share a crew; Ann (another crew) shares a trip with them.
// Jen deletes first (crew survives), then Kyle, the last member (crew goes).
// Ann's shared trip must survive both.
const { chromium, devices } = require('playwright');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const URL0 = 'http://localhost:8124/';
const DB = 'http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents';
const log = (...a) => console.log(...a);
const admin = async (path) => { const r = await fetch(`${DB}/${path}`, { headers: { Authorization: 'Bearer owner' } }); return r.ok ? (await r.json()) : null; };
const count = async (path) => { const r = await fetch(`${DB}/${path}?pageSize=500`, { headers: { Authorization: 'Bearer owner' } }); const j = await r.json(); return (j.documents || []).length; };
async function user(b, label) {
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => { navigator.share = async (d) => { window.__shared = d.url; }; });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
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
async function skipWelcome(p) {
  await p.waitForSelector('text=Who travels with you?', { timeout: 20000 });
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(1500);
}
async function newTrip(p, name, justMe) {
  await p.goto(URL0 + '#/trips'); await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
  if (justMe) await p.click('.sheet .segmented button:has-text("Just me")');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);
  return p.url().match(/#\/trip\/([^/]+)/)[1];
}
async function deleteAccount(p, pw = 'secret123') {
  await p.goto(URL0 + '#/settings'); await p.waitForTimeout(800);
  if (!(await p.locator('.advanced[open]').count())) await p.click('.advanced summary'); // under Advanced
  await p.click('button:has-text("Delete account")'); await p.waitForTimeout(400);
  const text = await p.locator('.sheet').last().innerText();
  await p.fill('.sheet input[placeholder="Type DELETE"]', 'DELETE');
  await p.fill('.sheet input[type=password]', 'wrong-pass');
  await p.click('.sheet button:has-text("Delete my account")'); await p.waitForTimeout(1500);
  const wrong = await p.locator('#toast').innerText();
  await p.fill('.sheet input[type=password]', pw);
  await p.click('.sheet button:has-text("Delete my account")');
  await p.waitForSelector('form.login', { timeout: 30000 });
  return { text, wrong };
}
(async () => {
  const b = await chromium.launch();
  const k = await user(b, 'Kyle'); await signup(k, 'Kyle', 'kyle@test.com'); await skipWelcome(k);
  const crewTrip = await newTrip(k, 'Crew trip');
  const soloTrip = await newTrip(k, 'Kyle solo', true);
  // Jen joins Kyle's crew
  await k.goto(URL0 + '#/settings'); await k.waitForTimeout(800);
  await k.click('text=Invite to crew'); await k.waitForFunction(() => window.__shared, null, { timeout: 10000 });
  const famLink = await k.evaluate(() => window.__shared);
  const j = await user(b, 'Jen'); await j.goto(famLink); await j.waitForTimeout(500);
  await signup(j, 'Jen', 'jen@test.com', famLink); await j.waitForSelector('.trip-card', { timeout: 20000 });
  const jenSolo = await newTrip(j, 'Jen solo', true);
  // Ann (another crew) shares a trip with Kyle's crew
  const a = await user(b, 'Ann'); await signup(a, 'Ann', 'ann@test.com'); await skipWelcome(a);
  const annTrip = await newTrip(a, 'Ann trip');
  await a.click('[aria-label="Share trip"]'); await a.waitForTimeout(400);
  await a.click('text=Send invite link'); await a.waitForFunction(() => window.__shared, null, { timeout: 10000 });
  const tripLink = await a.evaluate(() => window.__shared);
  await k.goto(tripLink); await k.waitForTimeout(3000);
  const joinBtn = k.locator('.sheet button:text-is("Add to the list")');
  if (await joinBtn.count()) { await joinBtn.click(); await k.waitForTimeout(1200); } else log('!! no join sheet');
  const kHid = (await admin(`users/${await k.evaluate(async () => (await import('./vendor/firebase.js')).getAuth().currentUser.uid)}`)).fields.householdId.stringValue;
  const jUid = await j.evaluate(async () => (await import('./vendor/firebase.js')).getAuth().currentUser.uid);
  const kUid = kHid;
  const households = async (id) => ((await admin(`trips/${id}`))?.fields.households.arrayValue.values || []).map((v) => v.stringValue);
  log('before: Ann trip households has Kyle crew:', (await households(annTrip)).includes(kHid), '| crew items:', await count(`households/${kHid}/items`));

  const tryDelete = (p, path) => p.evaluate(async (path) => { const F = await import('./vendor/firebase.js'); try { await F.deleteDoc(F.doc(F.getFirestore(), path)); return 'DELETED'; } catch (e) { return e.code; } }, path);
  log('Jen deletes the crew while Kyle is in it:', await tryDelete(j, `households/${kHid}`), '| Ann deletes Kyle profile:', await tryDelete(a, `users/${kUid}`));
  // 1. Jen deletes (Kyle stays)
  const jd = await deleteAccount(j);
  log('Jen sheet says:', jd.text.split('\n').filter((l) => /crew|Just me|other crews/.test(l)));
  log('wrong password toast:', jd.wrong);
  log('after Jen: user doc', !!(await admin(`users/${jUid}`)), '| Jen solo trip', !!(await admin(`trips/${jenSolo}`)),
    '| crew doc', !!(await admin(`households/${kHid}`)), '| members', Object.keys((await admin(`households/${kHid}`))?.fields.members.mapValue.fields || {}).length,
    '| crew items', await count(`households/${kHid}/items`), '| crew trip', !!(await admin(`trips/${crewTrip}`)));
  // Jen can't sign in any more
  await j.click('.segmented button:text-is("Sign in")');
  await j.fill('input[type=email]', 'jen@test.com'); await j.fill('input[type=password]', 'secret123'); await j.click('form button[type=submit]'); await j.waitForTimeout(1500);
  log('Jen sign-in after delete: still on login =', await j.locator('form.login').count() === 1, '| message:', await j.locator('form.login .error, form.login [role=alert], form.login p').allTextContents());

  // 2. Kyle deletes (last member)
  const kd = await deleteAccount(k);
  log('Kyle sheet says:', kd.text.split('\n').filter((l) => /crew|Just me|other crews/.test(l)));
  log('after Kyle: user doc', !!(await admin(`users/${kUid}`)), '| crew doc', !!(await admin(`households/${kHid}`)),
    '| crew items', await count(`households/${kHid}/items`), '| crew settings', await count(`households/${kHid}/meta`),
    '| crew trip', !!(await admin(`trips/${crewTrip}`)), '| crew trip entries', await count(`trips/${crewTrip}/entries`),
    '| solo trip', !!(await admin(`trips/${soloTrip}`)));
  log('Ann trip survives:', !!(await admin(`trips/${annTrip}`)), '| households now:', (await households(annTrip)).length, '| Ann entries', await count(`trips/${annTrip}/entries`));
  await a.goto(URL0 + '#/trips'); await a.waitForTimeout(1500);
  log('Ann still sees:', await a.locator('.trip-card .hero-name').allTextContents());
  log('errors', [k, j, a].map((p) => p.errs));
  await b.close();
})();
