// Device profiles: a kid's iPad signed in to a parent's account, locked with a
// PIN; the crew's device list; removing a device signs it out.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
const { ok, eq, done } = require('./lib');
const SS = require('path').join(__dirname, 'out', 'dev-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const U = APP;
async function open(b, device, label) {
  const ctx = await b.newContext({ ...devices[device] });
  const p = await ctx.newPage();
  p.errs = []; p.answers = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('dialog', (d) => { if (d.type() === 'prompt') d.accept(p.answers.shift() ?? ''); else d.accept(); });
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  p.label = label;
  return p;
}
async function login(p, signup) {
  await p.goto(U); await p.waitForSelector('form.login', { timeout: 15000 });
  if (signup) { await p.click('.segmented button:text-is("Create account")'); await p.fill('input[autocomplete=given-name]', 'David'); } else { await p.click('.segmented button:text-is("Sign in")'); await p.waitForSelector('.login .on:text-is("Sign in")'); }
  await p.fill('input[type=email]', 'david@test.com'); await p.fill('input[type=password]', 'secret123');
  await p.click('form button[type=submit]'); await p.waitForSelector('.trip-card', { timeout: 20000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
}
const texts = async (p, sel) => (await p.locator(sel).allTextContents()).map((s) => s.trim());
(async () => {
  const b = await chromium.launch();
  const phone = await open(b, 'iPhone 13', 'phone'); await login(phone, true);
  const pad = await open(b, 'iPad Mini', 'iPad'); await login(pad, false);

  await phone.goto(U + '#/settings/devices'); await phone.waitForTimeout(1500);
  const names = await texts(phone, '.device .person-name > span:first-child');
  eq(names.sort(), ['David’s iPad', 'David’s iPhone'], 'crew lists both devices');
  ok((await texts(phone, '.device .muted')).some((t) => t.startsWith('this device')), 'this device marked');
  ok((await texts(phone, '.hint')).includes('Beta: free while we test · 1 of 6 adult accounts'), 'plan line');
  eq(await phone.locator('.device [aria-label="Remove David’s iPhone"]').count(), 0, 'can’t remove this device from itself');

  // The iPad becomes Max's (a kid): PIN, then the locked-down app.
  await pad.goto(U + '#/settings/devices'); await pad.waitForTimeout(800);
  ok(await pad.locator('.card:has-text("This device") select option:text-is("Max (kid)")').count() === 1, 'kids marked in the picker');
  pad.answers = ['12', '']; await pad.selectOption('select[aria-label="Who uses this device"]', 'Max'); await pad.waitForTimeout(500);
  eq(await pad.locator('#tabs a').count(), 3, 'a bad PIN keeps the iPad unlocked');
  pad.answers = ['1234', '1234']; await pad.selectOption('select[aria-label="Who uses this device"]', 'Max'); await pad.waitForTimeout(1200);
  eq(await texts(pad, '#tabs a span'), ['Trips', 'Settings'], 'no Library tab on a kid’s device');
  eq(await pad.locator('header button:has-text("New trip")').count(), 0, 'no New trip');
  eq(await pad.locator('.page-intro .eyebrow').textContent(), 'Hi, Max', 'greets Max');
  await pad.screenshot({ path: SS + '1-kid-trips.png' });
  await pad.goto(U + '#/library'); await pad.waitForTimeout(500);
  ok(pad.url().endsWith('#/trips'), 'Library sends a kid back to Trips');

  // Max checks something off on JMT: it counts for Max.
  await pad.click('.trip-card:has-text("JMT")'); await pad.waitForTimeout(800);
  eq(await pad.locator('[aria-label="Invite people"]').count(), 0, 'no Share on a kid’s device');
  await pad.click('[aria-label="Trip options"]'); await pad.waitForTimeout(300);
  const menu = (await pad.locator('.sheet').last().innerText()).split('\n').map((s) => s.trim()).filter(Boolean);
  ok(menu.includes('Game') && menu.includes('Add to calendar') && !menu.some((m) => /Delete|Edit trip|Leave/.test(m)), 'kid trip menu: ' + menu.join(', '));
  await pad.keyboard.press('Escape'); await pad.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  await pad.goto(pad.url().replace(/\/(overview)?$/, '') + '/pack'); await pad.waitForTimeout(800);
  await pad.locator('.chip-row[aria-label="Person"] .chip:has-text("Everyone")').click().catch(() => {});
  await pad.waitForTimeout(300);
  await pad.locator('.group .item .check').first().click(); await pad.waitForTimeout(1200);
  const by = await pad.evaluate(async () => {
    const F = await import('./vendor/firebase.js');
    const s = await F.getDocs(F.collection(F.getFirestore(), 'trips/' + location.hash.split('/')[2] + '/entries'));
    return s.docs.map((d) => d.data()).filter((d) => d.status === 'packed').map((d) => d.checkedBy);
  });
  eq(by, ['Max'], 'check-off counts for Max');

  // Settings on the kid's device: locked; wrong PIN, then the right one.
  await pad.goto(U + '#/settings'); await pad.waitForTimeout(600);
  eq(await pad.locator('.card h3').first().textContent(), 'Max’s iPad', 'locked settings');
  eq(await pad.locator('button:has-text("Sign out")').count(), 0, 'no Sign out button while locked');
  await pad.screenshot({ path: SS + '2-kid-settings.png' });
  await pad.goto(U + '#/settings/devices'); await pad.waitForTimeout(500);
  eq(await pad.locator('.card h3').first().textContent(), 'Max’s iPad', 'Devices & games stays locked too');
  pad.answers = ['9999']; await pad.click('button:has-text("Unlock")'); await pad.waitForTimeout(500);
  eq(await pad.locator('.card h3').first().textContent(), 'Max’s iPad', 'wrong PIN stays locked');
  pad.answers = ['1234']; await pad.click('button:has-text("Unlock")'); await pad.waitForTimeout(800);
  eq(await pad.locator('#tabs a').count(), 3, 'right PIN unlocks');
  await pad.goto(U + '#/settings/devices'); await pad.waitForTimeout(600);
  eq(await pad.locator('select[aria-label="Who uses this device"]').inputValue(), '', 'back to the account holder');

  // Lock it again, then remove it from the phone: the iPad signs out.
  pad.answers = ['4321', '4321']; await pad.selectOption('select[aria-label="Who uses this device"]', 'Max'); await pad.waitForTimeout(1200);
  await phone.waitForTimeout(800);
  ok((await texts(phone, '.device .person-name > span:first-child')).includes('Max’s iPad'), 'phone sees the iPad renamed for Max');
  ok((await texts(phone, '.device .muted')).some((t) => t.includes('signed in as David')), 'and whose account it uses');
  await phone.screenshot({ path: SS + '3-phone-devices.png', fullPage: true });
  await phone.click('.device [aria-label="Remove Max’s iPad"]'); await phone.waitForTimeout(2500);
  ok(await pad.locator('form.login').count() === 1, 'removed iPad is signed out');
  eq(await pad.evaluate(() => localStorage.getItem('pack-list-device')), null, 'and forgets the kid profile');
  eq(await texts(phone, '.device .person-name > span:first-child'), ['David’s iPhone'], 'phone lists just itself');

  // Signing out takes the device off the list.
  await pad.close();
  const pad2 = await open(b, 'iPad Mini', 'iPad2'); await login(pad2, false); await phone.waitForTimeout(1200);
  eq((await texts(phone, '.device .person-name > span:first-child')).length, 2, 'new sign-in listed');
  await pad2.goto(U + '#/settings'); await pad2.waitForTimeout(600);
  await pad2.click('button:has-text("Sign out")'); await pad2.waitForSelector('form.login', { timeout: 10000 }); await phone.waitForTimeout(1200);
  eq(await texts(phone, '.device .person-name > span:first-child'), ['David’s iPhone'], 'signed-out device leaves the list');

  await b.close();
  done([...phone.errs, ...pad2.errs]);
})();
