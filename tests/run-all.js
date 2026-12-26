// Runs every test and prints a summary; exits 1 if any failed.
//   node run-all.js              demo-mode tests (no Firebase needed)
//   node run-all.js --emulator   also the account/sharing tests (emulator must be running)
//   node run-all.js wx pack      only tests whose names contain "wx" or "pack"
// Always tests the folder it's in: it starts its own servers on free ports and ignores any
// already running, and with --emulator it loads this folder's firestore.rules first.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DEMO = ['addr', 'theme', 'group-edit', 'caticon', 'features', 'fix-test-b', 'guide', 'install', 'pack', 'tuck', 'wx', 'family', 'kid', 'backup', 'sweep', 'review', 'fourth', 'route', 'todo-for', 'template', 'lists', 'daily', 'simple'];
const EMU = ['device', 'signup', 'race', 'share', 'crew', 'join', 'justme', 'delete', 'trial', 'beta', 'feedback'];
const args = process.argv.slice(2);
const withEmu = args.includes('--emulator');
// "pack", "pack-test" and "pack-test.js" all mean the same test.
const only = args.filter((a) => !a.startsWith('--')).map((a) => a.replace(/\.js$/, '').replace(/-test$/, ''));
const file = (n) => (n.endsWith('-test-b') ? n : n + '-test') + '.js';
const pick = (list) => list.filter((n) => !only.length || only.some((o) => n.includes(o)));

const servers = [];
const stop = () => servers.forEach((s) => s.kill());
function serve(demo) {
  return new Promise((resolve, reject) => {
    const s = spawn(process.execPath, [path.join(__dirname, 'serve.js'), path.join(__dirname, '..'), '0', ...(demo ? ['demo'] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
    servers.push(s);
    let out = '';
    s.stdout.on('data', (d) => { out += d; const m = out.match(/ on (\d+)\s*$/); if (m) resolve(`http://localhost:${m[1]}/`); });
    s.on('error', reject);
    s.on('exit', () => reject(new Error('the test server stopped before it was ready')));
  });
}

// The emulator keeps the rules of whichever folder started it, so give it this folder's.
async function loadRules() {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'emulator', 'prepare-rules.js')], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || 'prepare-rules.js failed');
  const content = fs.readFileSync(path.join(__dirname, 'emulator', 'firestore.rules'), 'utf8');
  const res = await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-pack:securityRules', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rules: { files: [{ name: 'firestore.rules', content }] } }) })
    .catch(() => { throw new Error('the Firebase emulator is not running (see README.md)'); });
  if (!res.ok) throw new Error('the emulator refused firestore.rules: ' + await res.text());
}

function run(name, seed) {
  if (seed) spawnSync(process.execPath, [path.join(__dirname, 'emulator', 'seed.js')], { stdio: 'ignore' });
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, file(name))], { cwd: __dirname, encoding: 'utf8', timeout: 300000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const passed = r.status === 0 && /ALL PASS/.test(out);
  const secs = Math.round((Date.now() - t) / 1000);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name} (${secs}s)`);
  if (!passed) console.log(out.split('\n').filter((l) => /^FAIL|Error|crashed/.test(l)).slice(0, 8).map((l) => '     ' + l).join('\n') || out.slice(-800));
  return passed;
}

(async () => {
  // A name that runs nothing is a mistake, not a pass.
  const runs = (o, list) => list.some((n) => n.includes(o));
  const missing = only.filter((o) => !runs(o, withEmu ? [...DEMO, ...EMU] : DEMO));
  if (missing.length) throw new Error(missing.map((o) => (runs(o, EMU) ? `"${o}" is an account test: add --emulator` : `no test matches "${o}"`)).join('; '));
  // Each test reads these through urls.js.
  process.env.PACK_APP_URL = await serve(false);
  process.env.PACK_DEMO_URL = await serve(true);
  console.log('Testing ' + path.join(__dirname, '..'));
  if (withEmu) await loadRules();
  const results = [];
  for (const n of pick(DEMO)) results.push([n, run(n, false)]);
  if (withEmu) for (const n of pick(EMU)) results.push([n, run(n, true)]);
  else if (pick(EMU).length && only.length) console.log('(account tests need --emulator)');
  stop();
  const failed = results.filter(([, p]) => !p).map(([n]) => n);
  console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? ' · failed: ' + failed.join(', ') : ''}`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('Could not start: ' + e.message); stop(); process.exit(1); });
