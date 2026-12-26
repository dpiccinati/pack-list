// Delete account (emulator). Run `node emulator/seed.js` first.
// Kyle and Jen share a crew; Ann (another crew) shares a trip with them.
// Jen deletes first (crew survives), then Kyle, the last member (crew goes).
// Ann's shared trip must survive both.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const URL0 = APP;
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
  await p.waitForTimeout(1500); // the first settings sync redraws this screen
  await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(1500);
}
async function newTrip(p, name, justMe) {
  await p.goto(URL0 + '#/trips'); await p.waitForTimeout(1500);
  // Close whatever popped up ("Now get the app" after joining by link, tips).
  for (let i = 0; i < 3 && await p.locator('.sheet [aria-label=Close]').count(); i++) { await p.locator('.sheet [aria-label=Close]').last().click(); await p.waitForTimeout(400); }
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.fill('.sheet input[placeholder="e.g. Tahoe ski week"]', name);
  if (justMe) await p.click('.sheet .segmented button:has-text("Just me")');
  await p.locator('.sheet .chip:text-is("Ski")').tap();
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1500);
  // A crew trip with people not in the crew yet offers an invite.
  if (await p.locator('.sheet button:text-is("Not now")').count()) { await p.click('.sheet button:text-is("Not now")'); await p.waitForTimeout(300); }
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
// The signed-in user's id, from Firebase Auth's saved session in IndexedDB.
const uidOf = (p) => p.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onerror = rej; r.onsuccess = () => { const q = r.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); q.onerror = rej; q.onsuccess = () => res(q.result.find((x) => String(x.fbase_key).startsWith('firebase:authUser:'))?.value?.uid); }; }));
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
  await a.click('[aria-label="Invite people"]'); await a.waitForTimeout(400);
  await a.click('text=Send invite link'); await a.waitForFunction(() => window.__shared, null, { timeout: 10000 });
  const tripLink = await a.evaluate(() => window.__shared);
  await k.goto(tripLink); await k.waitForTimeout(3000);
  const joinBtn = k.locator('.sheet button:text-is("Join the list")');
  if (await joinBtn.count()) { await joinBtn.click(); await k.waitForTimeout(1200); } else log('!! no join sheet');
  const kHid = (await admin(`users/${await uidOf(k)}`)).fields.householdId.stringValue;
  const jUid = await uidOf(j);
  const kUid = kHid;
  const households = async (id) => ((await admin(`trips/${id}`))?.fields.households.arrayValue.values || []).map((v) => v.stringValue);
  ok((await households(annTrip)).includes(kHid) && await count(`households/${kHid}/items`) > 100, 'setup: Kyle’s crew is on Ann’s trip and has a Library');

  const tryDelete = (p, path) => p.evaluate(async (path) => { const F = await import('./vendor/firebase.js'); try { await F.deleteDoc(F.doc(F.getFirestore(), path)); return 'DELETED'; } catch (e) { return e.code; } }, path);
  eq([await tryDelete(j, `households/${kHid}`), await tryDelete(a, `users/${kUid}`)], ['permission-denied', 'permission-denied'], 'no deleting a shared crew or someone else’s profile');
  // 1. Jen deletes (Kyle stays)
  const deviceOwners = async () => { const r = await fetch(`${DB}/households/${kHid}/devices`, { headers: { Authorization: 'Bearer owner' } }); return ((await r.json()).documents || []).map((d) => d.fields.by.stringValue).sort(); };
  // Jen's tablet, which isn't the device she deletes from.
  await fetch(`${DB}/households/${kHid}/devices?documentId=jen-tablet`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { by: { stringValue: 'Jen' }, label: { stringValue: 'Jen’s iPad' } } }) });
  eq(await deviceOwners(), ['Jen', 'Jen', 'Kyle'], 'setup: Jen’s two devices and Kyle’s phone are on the crew’s list');
  const jd = await deleteAccount(j);
  ok(jd.text.includes('You’re removed from the crew'), 'Jen is told the crew keeps its things');
  eq(jd.wrong, 'That password isn’t right.', 'wrong password toast');
  eq([!!(await admin(`users/${jUid}`)), !!(await admin(`trips/${jenSolo}`)), !!(await admin(`households/${kHid}`)),
    Object.keys((await admin(`households/${kHid}`))?.fields.members.mapValue.fields || {}).length, await count(`households/${kHid}/items`) > 100, !!(await admin(`trips/${crewTrip}`))],
    [false, false, true, 1, true, true], 'after Jen: profile and solo trip gone; crew, Library and crew trip kept');
  eq(await deviceOwners(), ['Kyle'], 'both of Jen’s devices are off the crew’s list');
  // Jen can't sign in any more
  await j.waitForTimeout(1500); // sign-out finishes redrawing the login screen
  await j.click('.segmented button:text-is("Sign in")');
  for (let i = 0; i < 5; i++) { // the login form can redraw once more after sign-out
    await j.fill('input[type=email]', 'jen@test.com'); await j.fill('input[type=password]', 'secret123'); await j.waitForTimeout(500);
    if (await j.inputValue('input[type=email]') === 'jen@test.com') break;
  }
  await j.click('form button[type=submit]');
  await j.waitForSelector('form.login .error:not(:empty)', { timeout: 10000 }).catch(() => {});
  eq(await j.locator('form.login .error').allTextContents(), ['Email or password is incorrect.'], 'Jen can’t sign in after deleting');

  // 2. Kyle deletes (last member)
  const kd = await deleteAccount(k);
  ok(kd.text.includes('You’re the last one in your crew'), 'Kyle is told the crew goes too');
  eq([!!(await admin(`users/${kUid}`)), !!(await admin(`households/${kHid}`)), await count(`households/${kHid}/items`), await count(`households/${kHid}/meta`),
    !!(await admin(`trips/${crewTrip}`)), await count(`trips/${crewTrip}/entries`), !!(await admin(`trips/${soloTrip}`))],
    [false, false, 0, 0, false, 0, false], 'after Kyle: everything of his crew is gone');
  ok(!!(await admin(`trips/${annTrip}`)) && (await households(annTrip)).length === 1 && await count(`trips/${annTrip}/entries`) > 0, 'Ann’s trip survives without Kyle’s crew');
  await a.goto(URL0 + '#/trips'); await a.waitForTimeout(1500);
  eq(await a.locator('.trip-card .hero-name').allTextContents(), ['Ann trip'], 'Ann still sees her trip');
  await b.close();
  done([k, j, a].map((p) => p.errs));
})();
