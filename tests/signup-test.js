// Opening the app again after signing up (emulator). The first screen listens for settings
// that don't exist yet and can miss them being made; the device then remembers "no settings",
// and the app used to stay on "Loading your lists…" for good. Several at once, because it
// only shows up when things are busy.
const { chromium, devices } = require('playwright');
const { APP: U } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'signup-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const errs = [];
(async () => {
  const b = await chromium.launch();
  const open = async (before) => {
    const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
    await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
    if (before) await before(p);
    await p.goto(U); await p.waitForSelector('form.login');
    return p;
  };
  const N = [0, 1, 2, 3, 4];
  const pages = await Promise.all(N.map(async (i) => {
    const p = await open();
    await p.click('.segmented button:text-is("Create account")');
    await p.fill('input[autocomplete=given-name]', 'Pat'); await p.fill('input[type=email]', `pat${i}@signup.test`); await p.fill('input[type=password]', 'secret123');
    await p.click('form button[type=submit]');
    await p.waitForSelector('text=Who travels with you?').catch(async (e) => { throw new Error('no welcome screen: ' + (await p.locator('body').innerText()).slice(0, 300).replace(/\n/g, ' ')); }); await p.click('button:text-is("Skip for now")'); await p.waitForTimeout(5000);
    await p.reload(); await p.waitForTimeout(5000);
    return p;
  }));
  eq((await Promise.all(pages.map((p) => p.locator('header button:has-text("New trip")').count()))), N.map(() => 1), 'opening the app again shows the trips, not a loading screen');
  // New people start on Create account; a phone that has had an account starts on Sign in.
  const mode = (p) => p.locator('.login .segmented button.on').innerText();
  const fresh = await open(); eq(await mode(fresh), 'Create account', 'someone new starts on Create account'); await fresh.close();
  await pages[4].goto(U + '#/settings'); await pages[4].click('button:has-text("Sign out")'); await pages[4].waitForSelector('form.login'); await pages[4].waitForTimeout(1500);
  eq(await mode(pages[4]), 'Sign in', 'after signing out: Sign in');
  await pages[4].reload(); await pages[4].waitForSelector('form.login'); eq(await mode(pages[4]), 'Sign in', 'and the next time too');
  // Someone added on another phone still arrives.
  const q = await open();
  await q.fill('input[type=email]', 'pat0@signup.test'); await q.click('.segmented button:text-is("Sign in")'); await q.waitForSelector('.login .on:text-is("Sign in")');
  eq(await q.inputValue('input[type=email]'), 'pat0@signup.test', 'switching to Sign in keeps the email');
  await q.fill('input[type=email]', 'pat0@signup.test'); await q.fill('input[type=password]', 'secret123'); await q.click('form button[type=submit]');
  await q.waitForSelector('header button:has-text("New trip")'); await q.goto(U + '#/settings'); await q.waitForTimeout(600);
  await q.fill('.add-person > input', 'Robin'); await q.click('.add-person-row button:has-text("Add")'); await q.waitForTimeout(2500);
  eq(await pages[0].evaluate(async () => (await import('./ui.js')).S.settings.people.map((x) => x.name)), ['Pat', 'Robin'], 'a person added on another phone shows up');
  eq(await pages[0].evaluate(async () => (await import('./ui.js')).S.items.length > 100), true, 'with the starter Library');
  // The worst case: this device is sure there are no settings, and its first look at the server
  // comes back empty too. The real ones must survive.
  const r = await open(async (p) => p.route('**/store.js', (x) => {
    let j = require('fs').readFileSync(require('path').join(__dirname, '..', 'store.js'), 'utf8');
    j = j.replace('async getLive(p) {', "async getLive(p) { if (p === 'meta' && !window.__looked) { window.__looked = 1; return []; }");
    j = j.replace('watchDoc(p, cb) {\n      return', "watchDoc(p, cb) {\n      if (p === 'meta/settings') { setTimeout(() => cb(null, { fromCache: true })); return () => {}; }\n      return").replace('watchDoc(p, cb) {\r\n      return', "watchDoc(p, cb) {\n      if (p === 'meta/settings') { setTimeout(() => cb(null, { fromCache: true })); return () => {}; }\n      return");
    if (!j.includes('__looked = 1') || !j.includes('fromCache: true })); return')) throw new Error('store.js changed: update this patch');
    return x.fulfill({ contentType: 'text/javascript', body: j });
  }));
  await r.click('.segmented button:text-is("Sign in")'); await r.waitForSelector('.login .on:text-is("Sign in")');
  await r.fill('input[type=email]', 'pat0@signup.test'); await r.fill('input[type=password]', 'secret123'); await r.click('form button[type=submit]');
  await r.waitForTimeout(5000);
  const ppl = (p) => p.evaluate(async () => (await import('./ui.js')).S.settings.people.map((x) => x.name));
  eq([await r.evaluate(() => window.__looked), await ppl(r), await ppl(q)], [1, ['Pat', 'Robin'], ['Pat', 'Robin']], 'real settings are never replaced by starter ones');
  await b.close(); done(errs);
})().catch((e) => { console.log('FAIL crashed: ' + e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
