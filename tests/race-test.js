// A new trip opens before its save reaches the server. Its lists must still
// load (the rules refuse them until the trip exists), with no error shown.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
  await p.goto(APP); await p.waitForSelector('form.login', { timeout: 15000 });
  await p.click('.segmented button:text-is("Create account")');
  await p.fill('input[autocomplete=given-name]', 'David'); await p.fill('input[type=email]', 'david@test.com'); await p.fill('input[type=password]', 'secret123');
  await p.click('form button[type=submit]'); await p.waitForSelector('.trip-card', { timeout: 20000 });
  const r = await p.evaluate(async () => {
    const { st } = await import('./trip.js');
    const F = await import('./vendor/firebase.js');
    const s = st(); const id = 'race' + Date.now();
    const errors = []; const prev = s.onError; s.onError = (e) => errors.push(e.code);
    let got = null;
    const off = s.watch(`trips/${id}/entries`, (l) => { got = l.map((e) => e.name); });
    await new Promise((res) => setTimeout(res, 1500));
    const denied = await F.getDocs(F.collection(F.getFirestore(), `trips/${id}/entries`)).then(() => 'read', (e) => e.code);
    s.set(`trips/${id}`, { name: 'Race', households: [s.hid], owner: s.hid, tripTypes: [], travelers: [] });
    s.add(`trips/${id}/entries`, { name: 'Tent', person: 'Shared', category: 'Shelter & Sleep', status: 'pack' });
    for (let i = 0; i < 40 && !(got && got.length); i++) await new Promise((res) => setTimeout(res, 250));
    off(); s.onError = prev;
    return { denied, got, errors };
  });
  eq(r.denied, 'permission-denied', 'lists of a trip not saved yet are refused');
  eq(r.got, ['Tent'], 'list loads once the trip is saved');
  eq(r.errors, [], 'no error shown');
  await b.close();
  done(errs);
})();
