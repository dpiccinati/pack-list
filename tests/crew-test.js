// Joining as a friend or a partner (emulator): the invite after a new trip covers that
// trip only, nobody ends up with two lists, you say which traveler you are, you can
// leave a crew you joined, and typing survives live updates.
const { chromium, devices } = require('playwright');
const { APP: U } = require('./urls.js');
const { ok, eq, done } = require('./lib');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'crew-');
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
  await p.fill('input[autocomplete=given-name]', name); await p.fill('input[type=email]', `${name.toLowerCase()}@crew.test`); await p.fill('input[type=password]', 'secret123');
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
const crewCount = (p) => p.locator('.pack-strip-text').innerText();

(async () => {
  const b = await chromium.launch();
  const [o, f] = await Promise.all([user(b, 'Jordan'), user(b, 'Priyanka')]);

  // Typing on "Who travels with you?" while the starter Library is still loading.
  await o.waitForSelector('text=Who travels with you?');
  await o.click('.welcome-add .segmented button:text-is("Kid")');
  await o.click('.welcome-add input'); await o.keyboard.type('Zoe Marie Anderson', { delay: 90 }); await o.waitForTimeout(1200);
  // Whatever loaded meanwhile, redraw now too.
  await o.evaluate(async () => { (await import('./ui.js')).render(); }); await o.waitForTimeout(200);
  eq(await o.inputValue('.welcome-add input'), 'Zoe Marie Anderson', 'typing survives live updates');
  eq(await o.evaluate(() => document.activeElement.placeholder), 'Name of a person or pet', 'and the cursor stays in the field');
  await o.keyboard.press('Enter'); await o.waitForTimeout(500);
  eq(await o.locator('.people .person', { hasText: 'Zoe Marie Anderson' }).locator('select').inputValue(), 'kid', 'Enter adds one person, as a kid');
  eq(await o.locator('.people .person').count(), 2, 'added once');
  await o.click('button:text-is("Done")'); await o.waitForTimeout(800);

  // A friend with a crew of their own.
  await skip(f); await makeTrip(f, 'Priyanka’s own trip'); 
  const secret = await makeTrip(o, 'Surprise party');
  const id = await makeTrip(o, 'Desert weekend', ['Priya', 'Dev']);
  ok(/They see this trip only/.test(await o.locator('.sheet').last().innerText()), 'the prompt says it’s this trip only');
  await o.screenshot({ path: SS + '1-prompt.png' });
  await o.click('.sheet button:text-is("Send invite")');
  const tripLink = await shared(o);
  const before = await lists(o, id);
  await f.goto(tripLink); await f.waitForSelector('text=Which traveler are you?'); await f.waitForTimeout(400);
  await f.screenshot({ path: SS + '2-which.png' });
  ok(!(await f.locator('.sheet .chip').allTextContents()).includes('Jordan'), 'the organizer’s name isn’t offered');
  eq(await f.locator('.sheet .chip.on').allTextContents(), ['Priya'], '“Priyanka” is guessed as Priya');
  await f.click('.sheet button:text-is("Join the list")'); await f.waitForTimeout(1200);
  const after = await lists(o, id);
  eq([after.by.Priya, after.twice], [before.by.Priya, 0], 'joining doesn’t double the list');
  ok(/Your list/.test(await crewCount(f)), 'their list opens: ' + await crewCount(f));
  await f.locator('.check:not(.on)').first().click(); await f.waitForTimeout(500);
  eq(await f.evaluate(async (id) => { const F = await import('./vendor/firebase.js'); const r = []; (await F.getDocs(F.collection(F.getFirestore(), `trips/${id}/entries`))).forEach((d) => { if (d.data().checkedBy) r.push(d.data().checkedBy); }); return r; }, id), ['Priya'], 'check-offs count for Priya');
  eq(await names(f), ['Desert weekend', 'Priyanka’s own trip'], 'they keep their own trips and see only the shared one');
  ok(await f.evaluate(async (s) => { const F = await import('./vendor/firebase.js'); try { await F.getDoc(F.doc(F.getFirestore(), 'trips/' + s)); return false; } catch (e) { return e.code === 'permission-denied'; } }, secret), 'and can’t open the organizer’s other trips');

  // Someone who isn't listed, with the same name as someone who is.
  const d2 = await user(b, 'Dev', tripLink); await skip(d2);
  await d2.waitForSelector('text=Which traveler are you?');
  ok(!(await d2.locator('.sheet .chip').allTextContents()).includes('Priya'), 'a name someone took isn’t offered');
  await d2.click('.sheet .chip:text-is("I’m not listed")'); await d2.click('.sheet button:text-is("Join the list")');
  for (let i = 0; i < 20 && !(await lists(o, id)).by['Dev (2)']; i++) await d2.waitForTimeout(400);
  const three = await lists(o, id);
  ok(three.by['Dev (2)'] > 20 && three.by.Dev === before.by.Dev && three.twice === 0, 'another Dev gets a list of their own: ' + JSON.stringify(three.by));

  // A partner joins the crew under a longer name.
  await o.goto(U + '#/settings'); await o.waitForTimeout(700);
  eq(await o.locator('button:has-text("Leave crew")').count(), 0, 'the founder has no Leave crew');
  await o.click('button:has-text("Invite to crew")'); const crewLink = await shared(o);
  const s = await user(b, 'Devon', crewLink);
  await s.waitForSelector('text=Which traveler are you?'); await s.waitForTimeout(300);
  await s.screenshot({ path: SS + '3-crew-which.png' });
  await s.click('.sheet .chip:text-is("Dev")'); await s.click('.sheet button:text-is("Save")'); await s.waitForTimeout(600);
  await s.goto(U + `#/trip/${id}/pack`); await s.waitForTimeout(1200);
  ok(/Your list/.test(await crewCount(s)), 'a partner’s own list opens: ' + await crewCount(s));

  // The friend joins the crew by mistake, then leaves again.
  await f.goto(crewLink); await f.waitForSelector('text=Which traveler are you?'); await f.waitForTimeout(1500);
  await clearSheets(f);
  ok((await names(f)).includes('Surprise party'), 'in the crew: sees its trips');
  await f.goto(U + '#/settings'); await f.waitForTimeout(700); await f.screenshot({ path: SS + '4-leave.png', fullPage: true });
  await f.click('button:has-text("Leave crew")'); await f.waitForSelector('.trip-card'); await f.waitForTimeout(500);
  eq(await names(f), ['Desert weekend', 'Priyanka’s own trip'], 'after leaving: own trips are back');
  const crew = await o.evaluate(async () => { const { S } = await import('./ui.js'); return [Object.values(S.household.members).sort(), S.settings.iam, S.devices.map((x) => x.by).sort()]; });
  eq([crew[0], Object.values(crew[1] || {}), crew[2].includes('Priyanka')], [['Devon', 'Jordan'], ['Dev'], false], 'and the crew no longer lists them or their phone');
  // Someone whose first crew was this one gets a crew of their own on leaving.
  await clearSheets(s); // "Now get the app" opens after joining
  await s.goto(U + '#/settings'); await s.waitForTimeout(700); await s.click('button:has-text("Leave crew")');
  await s.waitForSelector('text=Who travels with you?'); await s.click('button:text-is("Skip for now")');
  eq(await names(s), [], 'leaving a first crew starts a fresh one');
  await b.close();
  done(errs);
})().catch((e) => { console.log('FAIL crashed: ' + e.message.split('\n').filter((l) => !/retrying|waiting \d+ms/.test(l)).slice(0, 12).join(' ')); process.exit(1); });
