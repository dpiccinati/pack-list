// Feedback (emulator): the button on every screen, a send that fails, and the
// development team's inbox with the rules that guard it.
// Run `node emulator/seed.js` first.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'fb-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const U = APP;
const DOCS = 'http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents/feedback';
const BTN = 'header [aria-label="Send feedback"]';
// Admin read (the emulator's owner token skips the rules).
const saved = async () => {
  const j = await (await fetch(DOCS + '?pageSize=200', { headers: { Authorization: 'Bearer owner' } })).json();
  return (j.documents || []).map((d) => Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, Object.values(v)[0]])));
};
const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
const errs = [];
async function open(b) {
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(U); await p.waitForSelector('form.login', { timeout: 15000 });
  return p;
}
async function signUp(p, name) {
  await p.click('.segmented button:text-is("Create account")');
  await p.fill('input[autocomplete=given-name]', name);
  await p.fill('input[type=email]', name.toLowerCase() + '@test.com'); await p.fill('input[type=password]', 'secret123');
  await p.click('form button[type=submit]'); await p.waitForSelector('.trip-card', { timeout: 20000 });
  await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
}
const go = async (p, hash) => { await p.goto(U + hash); await p.waitForTimeout(500); };
const sendBtn = (p) => p.locator('.sheet button.primary');
// Straight to the database, as whoever is signed in on this page.
const probe = (p) => p.evaluate(async () => {
  const F = await import('./vendor/firebase.js');
  const d = F.getFirestore();
  const tryIt = async (fn) => { try { await fn(); return 'ok'; } catch (e) { return e.code; } };
  const ref = F.doc(d, 'feedback/older');
  return {
    read: await tryIt(() => F.getDocs(F.collection(d, 'feedback'))),
    sort: await tryIt(() => F.updateDoc(ref, { st: 'done' })),
    badStatus: await tryIt(() => F.updateDoc(ref, { st: 'hacked' })),
    rewrite: await tryIt(() => F.updateDoc(ref, { t: 'changed' })),
    remove: await tryIt(() => F.deleteDoc(ref)),
  };
});

(async () => {
  const b = await chromium.launch();
  const [tester, regan] = await Promise.all([open(b), open(b)]);

  // ---- sending, from the sign-in screen ----
  await tester.screenshot({ path: SS + '1-signin.png', fullPage: true });
  await tester.click('.list-footer button:has-text("Send feedback")');
  await tester.fill('.sheet textarea', 'Sign-in is confusing');
  await tester.route('**/documents/feedback?**', (r) => r.abort());
  await sendBtn(tester).click();
  ok(await until(async () => /Couldn’t send/.test(await tester.locator('.sheet .error').innerText())), 'no connection: says it couldn’t send');
  eq(await tester.inputValue('.sheet textarea'), 'Sign-in is confusing', 'and keeps the text');
  ok(!/Thanks/.test(await tester.locator('#toast').innerText()), 'and doesn’t claim it was sent');
  await tester.screenshot({ path: SS + '2-failed.png' });
  await tester.unroute('**/documents/feedback?**');
  await tester.route('**/documents/feedback?**', (r) => r.fulfill({ status: 403, body: '{}' }));
  await sendBtn(tester).click();
  ok(await until(async () => /Couldn’t send/.test(await tester.locator('.sheet .error').innerText())), 'refused by the server: says so too');
  await tester.unroute('**/documents/feedback?**');
  // The message arrives but the answer is lost: trying again must not double it.
  await tester.route('**/documents/feedback?**', async (r) => { await r.fetch(); await r.abort(); });
  await sendBtn(tester).click();
  await until(async () => (await saved()).length);
  await until(async () => /Couldn’t send/.test(await tester.locator('.sheet .error').innerText()));
  await tester.unroute('**/documents/feedback?**');
  await sendBtn(tester).click();
  ok(await until(async () => /Thanks/.test(await tester.locator('#toast').innerText())), 'trying again works');
  const rows = await saved();
  eq(rows.length, 1, 'and the message is saved once');
  eq([rows[0].t, rows[0].p, rows[0].k, Object.keys(rows[0]).sort().join()], ['Sign-in is confusing', 'Sign in', 'iPhone', 'd,k,p,t,v'], 'with the screen, device, version and date, nothing else');

  // ---- the button on every screen ----
  const david = await open(b);
  await Promise.all([signUp(david, 'David'), signUp(regan, 'Regan')]);
  await david.evaluate(async () => {
    const F = await import('./vendor/firebase.js'); const d = F.getFirestore();
    await F.setDoc(F.doc(d, 'households/family/templates/t1'), { name: 'Weekend', tripTypes: [], items: [] });
  });
  const trip = (await david.locator('.trip-card').first().getAttribute('href')).replace(/\/$/, '');
  for (const s of ['#/trips', '#/library', '#/template/t1', '#/settings', '#/settings/devices', '#/settings/games', '#/settings/feedback', trip, trip + '/pack', trip + '/plans']) {
    await go(david, s);
    eq(await david.locator(BTN).count(), 1, 'button on ' + s.replace(trip, '#/trip'));
    const wide = await david.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(wide <= 0, 'and nothing runs off the side');
  }
  await go(david, trip + '/pack');
  await david.screenshot({ path: SS + '3-trip.png' });
  await david.click(BTN); await david.fill('.sheet textarea', 'Bags are great'); await david.fill('.sheet input', 'Dee'); await sendBtn(david).click();
  const fromTrip = await until(async () => (await saved()).find((f) => f.t === 'Bags are great\n\nFrom: Dee'));
  eq(fromTrip?.p, 'Trip: Pack', 'the screen is sent without the trip’s id');

  // ---- who can read it ----
  // Older copies of the app send { t, r, v, d }; the rules still take those.
  const old = await fetch(DOCS + '?documentId=older', { method: 'POST', body: JSON.stringify({ fields: { t: { stringValue: 'From an older version' }, r: { stringValue: '' }, v: { stringValue: 'v13i' }, d: { stringValue: '2026-01-02' } } }) });
  eq(old.status, 200, 'a message from an older version is accepted');
  const no = 'permission-denied';
  eq(await probe(regan), { read: no, sort: no, badStatus: no, rewrite: no, remove: no }, 'someone else in the same crew can’t read or change feedback');
  await go(regan, '#/settings'); await regan.waitForTimeout(1000);
  eq(await regan.locator('a[href="#/settings/feedback"]').count(), 0, 'and has no inbox row');
  await go(regan, '#/settings/feedback');
  ok(await regan.locator('text=Only the development team can open this.').count() === 1, 'and the address shows nothing');

  // ---- the inbox ----
  await go(david, '#/settings'); await david.waitForTimeout(800);
  ok(/3 new/.test(await david.locator('a[href="#/settings/feedback"]').innerText()), 'the team’s row counts new messages');
  await david.locator('a[href="#/settings/feedback"]').scrollIntoViewIfNeeded(); await david.screenshot({ path: SS + '4-row.png' });
  await david.click('a[href="#/settings/feedback"]'); await david.waitForSelector('.fb-msg');
  await david.waitForTimeout(400); await david.screenshot({ path: SS + '5-inbox.png' });
  const inList = () => david.locator('.fb-text').allInnerTexts();
  const chip = (n) => david.click(`.chip-row .chip:has-text("${n}")`);
  eq((await inList()).at(-1), 'From an older version', 'newest first');
  await david.click('.fb-msg:has-text("Bags are great") button:text-is("Work on it")');
  await david.click('.fb-msg:has-text("Sign-in is confusing") button:text-is("Disregard")');
  ok(await until(async () => (await saved()).filter((f) => ['todo', 'no'].includes(f.st)).length === 2), 'both choices are saved');
  await david.reload(); await david.waitForSelector('.fb-msg', { timeout: 15000 });
  eq(await inList(), ['From an older version'], 'New keeps only what’s unsorted, also after a reload');
  await chip('To work on'); await david.waitForTimeout(200); eq(await inList(), ['Bags are great\n\nFrom: Dee'], 'To work on');
  await chip('Disregarded'); await david.waitForTimeout(200); eq(await inList(), ['Sign-in is confusing'], 'Disregarded');
  await david.click('.fb-msg button:text-is("Mark done")'); await david.click('#toast button:has-text("Undo")'); await david.waitForTimeout(300);
  eq(await inList(), ['Sign-in is confusing'], 'Undo puts it back');
  eq(await probe(david), { read: 'ok', sort: 'ok', badStatus: no, rewrite: no, remove: no }, 'the team can sort, but not rewrite or delete');

  // ---- a shared device with a weak signal ----
  // The team reads the inbox and signs out; the next person signs in. The phone
  // says it's online but can't reach the server, so nobody has checked who they are.
  await fetch(DOCS + '?documentId=private', { method: 'POST', body: JSON.stringify({ fields: { t: { stringValue: 'For the team only' }, v: { stringValue: 'v13j' }, d: { stringValue: '2026-01-03' } } }) });
  const shared = await open(b);
  const signIn = async (email) => {
    await shared.fill('input[type=email]', email); await shared.fill('input[type=password]', 'secret123');
    await shared.click('form button[type=submit]'); await shared.waitForSelector('.trip-card', { timeout: 20000 });
    await shared.waitForTimeout(1000);
    await shared.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  };
  await shared.click('.segmented button:text-is("Sign in")'); await shared.waitForSelector('.login .on:text-is("Sign in")');
  await signIn('david@test.com');
  await go(shared, '#/settings/feedback'); await shared.waitForSelector('.fb-msg');
  await go(shared, '#/settings'); await shared.click('button:has-text("Sign out")'); await shared.waitForSelector('form.login');
  await go(shared, '#/trips');
  await signIn('regan@test.com');
  await shared.route(/127\.0\.0\.1:8080/, (r) => r.abort());
  await go(shared, '#/settings/feedback');
  // Either answer ends the wait: the error, or the inbox with its lists.
  ok(await until(async () => await shared.locator('text=Couldn’t load the feedback.').count() === 1 || await shared.locator('.chip-row').count(), 30000), 'weak signal: the inbox gives an answer');
  eq([await shared.locator('text=Couldn’t load the feedback.').count(), await shared.locator('.fb-text').count()], [1, 0], 'and never shows the last person’s saved messages');
  await go(shared, '#/settings'); await shared.waitForTimeout(3000);
  eq(await shared.locator('a[href="#/settings/feedback"]').count(), 0, 'and no inbox row appears in Settings');

  // ---- a kid's device ----
  await david.evaluate(() => localStorage.setItem('pack-list-device', JSON.stringify({ person: 'Max', pin: 'x', label: '' })));
  await david.reload(); await david.waitForTimeout(2000);
  for (const s of ['#/trips', trip + '/pack', '#/settings', '#/settings/feedback']) {
    await go(david, s);
    eq([await david.locator('header').count(), await david.locator('[aria-label="Send feedback"], button:has-text("Send feedback"), .fb-msg, a[href="#/settings/feedback"]').count()], [1, 0], 'no feedback button or inbox for a kid on ' + s.replace(trip, '#/trip'));
  }
  await b.close();
  done(errs);
})();
