// Joining a trip when others are too (emulator): two people with the join sheet open at once,
// Shared items the organizer left out, picking your name later, and leaving a crew offline.
const { chromium, devices } = require('playwright');
const { APP: U } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'join-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const errs = [];
async function user(b, name, url = U) {
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(() => { navigator.share = async (d) => { window.__shared = d.url; }; });
  const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
  await p.route('**/*open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{"results":[]}' }));
  await p.goto(url); await p.waitForSelector('form.login');
  await p.click('.segmented button:text-is("Create account")');
  await p.fill('input[autocomplete=given-name]', name); await p.fill('input[type=email]', `${name.toLowerCase()}@join.test`); await p.fill('input[type=password]', 'secret123');
  await p.click('form button[type=submit]');
  return p;
}
const skip = async (p) => { await p.waitForSelector('text=Who travels with you?'); await p.click('button:text-is("Skip for now")'); await p.waitForTimeout(1500); };
async function makeTrip(p, name, people = []) {
  await p.goto(U + '#/trips'); await p.waitForTimeout(500);
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(400);
  await p.fill('.sheet input >> nth=0', name); await p.click('.sheet .chip:text-is("Car Camping")');
  for (const n of people) { await p.fill('.sheet .add-person > input', n); await p.click('.sheet .add-person-row button:has-text("Add")'); }
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1800);
  return p.url().split('/trip/')[1].split('/')[0];
}
const shared = async (p) => { await p.waitForFunction(() => window.__shared); return p.evaluate(() => { const u = window.__shared; window.__shared = null; return u; }); };
const names = async (p) => { await p.goto(U + '#/trips'); await p.waitForTimeout(1200); return (await p.locator('.trip-card .hero-name').allTextContents()).sort(); };
// Items per person on a trip, and how many are there twice.
const lists = (p, id) => p.evaluate(async (id) => {
  const F = await import('./vendor/firebase.js'); const by = {}, seen = {};
  (await F.getDocs(F.collection(F.getFirestore(), `trips/${id}/entries`))).forEach((d) => { const e = d.data(); by[e.person] = (by[e.person] || 0) + 1; const k = e.person + '|' + e.name; seen[k] = (seen[k] || 0) + 1; });
  return { by, twice: Object.values(seen).filter((n) => n > 1).length };
}, id);
const clearSheets = (p) => p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));

(async () => {
  const b = await chromium.launch();
  const o = await user(b, 'Olive'); await skip(o);
  const id = await makeTrip(o, 'Lake days', ['Sam', 'Lee']);
  await o.click('.sheet button:text-is("Send invite")'); const link = await shared(o);
  // The organizer doesn't want any Shared items.
  await o.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); const s = await F.getDocs(F.collection(F.getFirestore(), `trips/${id}/entries`)); const w = F.writeBatch(F.getFirestore()); s.forEach((d) => { if (d.data().person === 'Shared') w.delete(d.ref); }); await w.commit(); }, id);

  // New people with a trip invite go straight to the trip: "Who travels with you?" would block this.
  const join = async (name) => { const p = await user(b, name, link); await p.waitForSelector('.sheet h2:has-text("Welcome to")'); await p.waitForTimeout(400); return p; };
  const pickName = async (p, n) => { await p.click(`.sheet .chip:text-is("${n}")`); await p.click('.sheet button:text-is("Join the list")'); await p.waitForTimeout(900); };
  const trip = () => o.evaluate(async (id) => { const { S } = await import('./ui.js'); const t = S.trips.find((x) => x.id === id); return [[...t.travelers].sort(), Object.values(t.iam).sort()]; }, id);
  const [x, y] = await Promise.all([join('Xena'), join('Yuri')]);
  await pickName(x, 'I’m not listed'); await pickName(y, 'I’m not listed');
  eq((await trip())[0], ['Lee', 'Olive', 'Sam', 'Xena', 'Yuri'], 'two people joining at once are both on the trip');
  const l = await lists(o, id);
  ok(!l.by.Shared && l.by.Xena > 20 && l.by.Yuri > 20 && l.twice === 0, 'joining brings no Shared items: ' + JSON.stringify(l.by));
  // Both want to be Lee; the second is asked again.
  const [m, n] = await Promise.all([join('Mo'), join('Ned')]);
  await pickName(m, 'Lee'); await pickName(n, 'Lee'); await n.waitForTimeout(600);
  ok(!(await n.locator('.sheet .chip').allTextContents()).includes('Lee') && await n.locator('text=Which traveler are you?').count() === 1, 'a name taken meanwhile: pick again');
  eq((await trip())[1].filter((v) => v === 'Lee').length, 1, 'only one person is Lee');
  // Ned isn't sure yet, and finds it in the menu later.
  await n.click('.sheet button:text-is("Not now")'); await n.waitForTimeout(500);
  await n.click('[aria-label="Trip options"]'); await n.click('.menu-item:has-text("Which traveler are you?")'); await n.waitForTimeout(500);
  await pickName(n, 'Sam');
  ok(/Your list/.test(await n.locator('.pack-strip-text').innerText()), 'picked later from the menu');
  await n.click('[aria-label="Trip options"]'); await n.waitForTimeout(300);
  ok(!(await n.locator('.menu-item').allInnerTexts()).includes('Which traveler are you?'), 'and then the menu stops asking');
  await clearSheets(n);
  // Ned is Sam now, so a real Sam who skips the question can still answer it later.
  const sam = await join('Sam'); await sam.click('.sheet button:text-is("Not now")'); await sam.waitForTimeout(500);
  await sam.click('[aria-label="Trip options"]'); await sam.waitForTimeout(300);
  ok((await sam.locator('.menu-item').allInnerTexts()).includes('Which traveler are you?'), 'same name as someone taken: the menu still asks');
  await sam.click('.menu-item:has-text("Which traveler are you?")'); await sam.waitForTimeout(500); await sam.click('.sheet button:text-is("Join the list")'); await sam.waitForTimeout(900);
  ok((await trip())[1].includes('Sam (2)'), 'and gives them a list of their own');
  // Leaving a crew needs a connection.
  await o.goto(U + '#/settings'); await o.waitForTimeout(600); await o.click('button:has-text("Invite to crew")');
  const q = await user(b, 'Quinn', await shared(o)); await q.waitForSelector('text=Which traveler are you?'); await q.waitForTimeout(1500); await clearSheets(q);
  await q.goto(U + '#/settings'); await q.waitForTimeout(600); await q.context().setOffline(true);
  await q.click('button:has-text("Leave crew")'); await q.waitForTimeout(500);
  ok(await q.locator('button:has-text("Leave crew")').count() === 1 && /connection/.test(await q.locator('#toast').innerText()), 'offline: says why and stays put');
  // An invite to a trip that's gone: someone new sets up as usual.
  const gone = await o.evaluate(async () => { const { ctx } = await import('./ui.js'); return ctx.store.createInvite({ type: 'trip', tripId: 'deleted-trip', tripName: 'Gone', personal: true }); }).catch((e) => e.message);
  const late = await user(b, 'Late', U + '#/join/' + gone);
  ok(await late.waitForSelector('text=Who travels with you?').then(() => true, () => false), 'an invite to a deleted trip: "Who travels with you?" as usual');
  await b.close(); done(errs);
})().catch((e) => { console.log('FAIL crashed: ' + e.message.split('\n').filter((l) => !/retrying|waiting \d+ms/.test(l)).slice(0, 10).join(' ')); process.exit(1); });
