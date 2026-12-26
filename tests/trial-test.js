// "Try it first": use the app without an account, then sign up and bring the trial along.
// Needs the emulator (see emulator/) and the static server on 8124.
const { chromium, devices } = require('playwright');
const { APP } = require('./urls.js');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const SS = require('path').join(__dirname, 'out', 'trial-');
const CFG = 'export const firebaseConfig = { apiKey: "fake-key", authDomain: "demo-pack.firebaseapp.com", projectId: "demo-pack", emulator: "127.0.0.1" }; export const HOUSEHOLD_ID = "family";';
const URL0 = APP;
const fails = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('dialog', (d) => d.accept());
  await p.route('**/firebase-config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: CFG }));
  await p.route('**/open-meteo.com/**', (r) => r.fulfill({ contentType: 'application/json', body: '{}' }));
  await p.goto(URL0); await p.waitForSelector('form.login', { timeout: 15000 });
  await p.screenshot({ path: SS + '1-login.png' });
  await p.click('button:has-text("Try it first")'); await p.waitForTimeout(1500);
  if (await p.locator('button:has-text("Skip for now")').count()) { await p.click('button:has-text("Skip for now")'); await p.waitForTimeout(800); }
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  ok(await p.locator('.banner.trial').count() === 1, 'trial banner on Trips');
  // An iPhone's Home Screen app starts empty, so the trial asks for an account before suggesting it.
  ok(await p.locator('.install-card:has-text("Get the app")').count() === 0, 'no "Get the app" card in an iPhone trial');
  await p.goto(URL0 + '#/settings'); await p.click('button:has-text("How to install on a phone")'); await p.waitForTimeout(400);
  ok(await p.locator('.sheet .install-warn button:has-text("Create account")').count() === 1, 'the install steps say to create an account first');
  await p.screenshot({ path: SS + '1b-install.png' });
  await p.locator('.sheet [aria-label=Close]').last().click(); await p.goto(URL0 + '#/trips'); await p.waitForTimeout(500);
  await p.click('header button:has-text("New trip")'); await p.waitForTimeout(500);
  await p.fill('.sheet input >> nth=0', 'Trial trip');
  await p.click('.sheet .chip:text-is("Ski")');
  await p.click('.sheet button:text-is("Next: review list")'); await p.click('.sheet button:text-is("Create trip")'); await p.waitForTimeout(1200);
  await p.goto(URL0 + '#/trips'); await p.waitForTimeout(800);
  await p.screenshot({ path: SS + '2-trips.png' });
  ok((await p.locator('.trip-card .hero-name').allTextContents()).includes('Trial trip'), 'trial trip saved');
  await p.click('.banner.trial button:has-text("Create account")'); await p.waitForSelector('form.login', { timeout: 15000 });
  ok(await p.locator('.segmented button.on:text-is("Create account")').count() === 1, 'opens on Create account');
  await p.fill('input[autocomplete=given-name]', 'Tess');
  await p.fill('input[type=email]', `tess${Date.now()}@test.com`);
  await p.fill('input[type=password]', 'secret123');
  await p.click('form button[type=submit]');
  await p.waitForSelector('button:has-text("Skip for now")', { timeout: 20000 }); await p.click('button:has-text("Skip for now")');
  await p.waitForSelector('.card.carry', { timeout: 20000 });
  await p.evaluate(() => document.querySelectorAll('.sheet-backdrop').forEach((x) => x.remove()));
  ok(await p.locator('.banner.trial').count() === 0, 'no trial banner once signed in');
  await p.screenshot({ path: SS + '3-carry.png' });
  await p.click('.card.carry button:has-text("Bring it over")'); await p.waitForTimeout(2500);
  ok((await p.locator('.trip-card .hero-name').allTextContents()).includes('Trial trip'), 'trial trip brought into the account');
  ok(await p.locator('.card.carry').count() === 0, 'carry card gone');
  await p.click('.trip-card:has-text("Trial trip")'); await p.waitForTimeout(1500);
  await p.locator('text=PACK').first().click(); await p.waitForTimeout(1000);
  ok(await p.locator('.item').count() > 5, 'entries came along: ' + await p.locator('.item').count());
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
