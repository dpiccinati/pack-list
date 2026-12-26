// Beta signals and prompts (emulator): funnel events, error reports, feedback,
// the crew-invite prompt after a new trip, and the rules that guard them.
// Run `node emulator/seed.js` first.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'beta-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const URL0 = APP;
const BASE = 'http://127.0.0.1:8080/v1/projects/demo-pack/databases/(default)/documents';
const fails = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
// Admin read (the emulator's owner token skips the rules).
const docs = async (coll) => {
  const r = await fetch(`${BASE}/${coll}?pageSize=200`, { headers: { Authorization: 'Bearer owner' } });
  const j = await r.json();
  return (j.documents || []).map((d) => Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, Object.values(v)[0]])));
};
const until = async (fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 300)); } return null; };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => { if (!/boom-test/.test(e.message)) errs.push(e.message); });
  p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { navigator.share = async (d) => { window.__shared = d; }; });
  const shared = async () => { await p.waitForFunction(() => window.__shared, null, { timeout: 10000 }); return p.evaluate(() => { const d = window.__shared; window.__shared = null; return d; }); };
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));

  await p.goto(URL0); await p.waitForSelector('form.login', { timeout: 15000 });
  const tryBox = await p.locator('.try-first').boundingBox();
  ok(tryBox && tryBox.y + tryBox.height < 844, 'Try it first is on screen without scrolling (y=' + Math.round(tryBox?.y) + ')');
  await p.click('button:has-text("Try it first")'); await p.waitForTimeout(1500);
  ok(await until(async () => (await docs('events')).some((e) => e.e === 'trial_start' && e.m === 'trial')), 'trial_start event recorded');
  if (await p.locator('button:has-text("Skip for now")').count()) { await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(600); }

  // A crash gets reported, without list contents.
  await p.evaluate(() => setTimeout(() => { throw new Error('boom-test'); }));
  const err = await until(async () => (await docs('errors')).find((e) => e.m.includes('boom-test')));
  ok(err && err.v && err.d && err.p, 'error report recorded: ' + JSON.stringify(err || {}).slice(0, 120));

  // Feedback from Settings.
  await p.goto(URL0 + '#/settings'); await p.waitForTimeout(600);
  await p.click('button:has-text("Send feedback")'); await p.waitForTimeout(400);
  await p.fill('.sheet textarea', 'Love the last sweep');
  await p.click('.sheet button:text-is("Send")'); await p.waitForTimeout(800);
  ok(await until(async () => (await docs('feedback')).some((f) => f.t === 'Love the last sweep')), 'feedback recorded');

  // Messages people send say it's a beta and point at the feedback button.
  const beta = (d) => /test/.test(d.text) && /tap the speech bubble/.test(d.text) && !/object|undefined/.test(d.text);
  await p.click('button:has-text("Share PackTogether")');
  const app = await shared();
  ok(beta(app) && app.url === new URL('about.html', URL0).href, 'Share PackTogether asks for testers and links to the landing page: ' + app.url);
  // In a browser without a share sheet (some computers) the message is copied along with the link.
  await p.evaluate(() => { window.__share = navigator.share; navigator.share = undefined; navigator.clipboard.writeText = async (t) => { window.__copied = t; }; });
  await p.click('button:has-text("Share PackTogether")'); await p.waitForFunction(() => window.__copied, null, { timeout: 5000 });
  ok(await p.evaluate(() => window.__copied) === app.text + '\n\n' + app.url, 'without a share sheet, the message is copied with its link');
  await p.evaluate(() => { navigator.share = window.__share; });

  // The rules refuse anything off-script, and nobody can read these back.
  const probes = await p.evaluate(async () => {
    const F = await import('./vendor/firebase.js');
    const app = F.initializeApp({ apiKey: 'fake-key', projectId: 'demo-pack' }, 'probe');
    const d = F.getFirestore(app); F.connectFirestoreEmulator(d, '127.0.0.1', 8080);
    const tryIt = async (fn) => { try { await fn(); return 'ok'; } catch (e) { return e.code; } };
    const today = new Date().toISOString().slice(0, 10);
    return {
      badEvent: await tryIt(() => F.setDoc(F.doc(F.collection(d, 'events')), { e: 'hack', m: 'trial', v: 'x', d: today })),
      extraField: await tryIt(() => F.setDoc(F.doc(F.collection(d, 'events')), { e: 'signup', m: 'trial', v: 'x', d: today, email: 'a@b.c' })),
      hugeFeedback: await tryIt(() => F.setDoc(F.doc(F.collection(d, 'feedback')), { t: 'x'.repeat(2500), r: '', v: 'x', d: today })),
      readEvents: await tryIt(() => F.getDocs(F.collection(d, 'events'))),
      goodEvent: await tryIt(() => F.setDoc(F.doc(F.collection(d, 'events')), { e: 'signup', m: 'account', v: 'x', d: today })),
    };
  });
  ok(probes.badEvent === 'permission-denied' && probes.extraField === 'permission-denied' && probes.hugeFeedback === 'permission-denied', 'rules refuse bad writes: ' + JSON.stringify(probes));
  ok(probes.readEvents === 'permission-denied', 'events cannot be read from the app');
  ok(probes.goodEvent === 'ok', 'a well-formed event is accepted');

  // Sign up from the trial, then make a crew trip with another adult.
  await p.goto(URL0 + '#/trips'); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  await p.click('.banner.trial button:has-text("Create account")'); await p.waitForSelector('form.login', { timeout: 15000 });
  await p.fill('input[autocomplete=given-name]', 'Bea');
  await p.fill('input[type=email]', `bea${Date.now()}@test.com`);
  await p.fill('input[type=password]', 'secret123');
  await p.click('form button[type=submit]');
  await p.waitForSelector('text=Who travels with you?', { timeout: 20000 });
  ok(await until(async () => (await docs('events')).some((e) => e.e === 'signup' && e.m === 'account' && e.v !== 'x')), 'signup event recorded');
  await p.waitForTimeout(1500); // the first settings sync redraws this screen
  await p.fill('.add-person > input', 'Cal'); await p.click('.add-person-row button:has-text("Add")');
  await p.waitForSelector('.people .person:has-text("Cal")', { timeout: 10000 });
  await p.click('button:has-text("Done"), button:has-text("Continue"), button:has-text("Skip for now")'); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  if (await p.locator('.card.carry button:has-text("No thanks")').count()) { await p.click('.card.carry button:has-text("No thanks")'); await p.waitForTimeout(300); }
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(500);
  await p.fill('.sheet input >> nth=0', 'Coast');
  await p.click('.sheet .chip:text-is("Ski")');
  await p.waitForSelector('.sheet .traveler-picker .chip:text-is("Cal")', { timeout: 10000 }); // the new person syncs in
  if (!(await p.locator('.sheet .traveler-picker .chip.on:text-is("Cal")').count())) await p.click('.sheet .traveler-picker .chip:text-is("Cal")');
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")');
  await p.waitForSelector('.sheet h2:has-text("Pack together with Cal")', { timeout: 8000 }).catch(() => {});
  ok(await p.locator('.sheet h2:has-text("Pack together with Cal")').count() === 1, 'invite prompt after a crew trip');
  await p.screenshot({ path: SS + '1-invite.png' });
  ok(await until(async () => (await docs('events')).some((e) => e.e === 'trip_create')), 'trip_create event recorded');

  await p.click('.sheet button:has-text("Send invite")');
  const trip = await shared();
  ok(beta(trip) && trip.text.startsWith('Cal, your packing list for “Coast”') && trip.url.includes('#/join/'), 'the trip invite names the trip and mentions the beta');

  // Size checks on trip data.
  const tid = p.url().split('/trip/')[1]?.split('/')[0];
  const big = await p.evaluate(async (tid) => {
    const F = await import('./vendor/firebase.js');
    const d = F.getFirestore();
    const tryIt = async (fn) => { try { await fn(); return 'ok'; } catch (e) { return e.code; } };
    return {
      longName: await tryIt(() => F.setDoc(F.doc(d, `trips/${tid}/entries/x1`), { name: 'x'.repeat(300), category: 'Other', person: 'Shared', status: 'pack' })),
      normal: await tryIt(() => F.setDoc(F.doc(d, `trips/${tid}/entries/x2`), { name: 'Hat', category: 'Other', person: 'Shared', status: 'pack', notes: '' })),
    };
  }, tid);
  ok(big.longName === 'permission-denied' && big.normal === 'ok', 'trip entries are size-checked: ' + JSON.stringify(big));
  await p.goto(URL0 + '#/settings'); await p.click('button:has-text("Invite to crew")');
  const crew = await shared();
  ok(beta(crew) && crew.text.startsWith('Join our crew on PackTogether'), 'the crew invite reads properly: ' + crew.text.split('\n')[0]);
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
