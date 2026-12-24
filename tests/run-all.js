// Runs every test and prints a summary; exits 1 if any failed.
//   node run-all.js              demo-mode tests (no Firebase needed)
//   node run-all.js --emulator   also the account/sharing tests (emulator must be running)
//   node run-all.js wx pack      only tests whose names contain "wx" or "pack"
// Starts the static servers on 8124 (app) and 8125 (demo mode) if they aren't up.
const { spawn, spawnSync } = require('child_process');
const http = require('http');
const path = require('path');

const DEMO = ['addr', 'theme', 'group-edit', 'caticon', 'features', 'fix-test-b', 'gnome', 'guide', 'install', 'pack', 'wx', 'family', 'backup', 'sweep', 'review', 'fourth', 'route', 'todo-for', 'template'];
const EMU = ['device', 'race', 'share', 'justme', 'delete', 'trial', 'beta', 'feedback'];
const args = process.argv.slice(2);
const withEmu = args.includes('--emulator');
const only = args.filter((a) => !a.startsWith('--'));
const file = (n) => (n.endsWith('-test-b') ? n : n + '-test') + '.js';
const pick = (list) => list.filter((n) => !only.length || only.some((o) => n.includes(o)));

const up = (port) => new Promise((res) => http.get({ host: '127.0.0.1', port, path: '/' }, (r) => { r.resume(); res(true); }).on('error', () => res(false)));
const servers = [];
async function serve(port, demo) {
  if (await up(port)) return;
  const s = spawn(process.execPath, [path.join(__dirname, 'serve.js'), path.join(__dirname, '..'), String(port), ...(demo ? ['demo'] : [])], { stdio: 'ignore' });
  servers.push(s);
  for (let i = 0; i < 50 && !(await up(port)); i++) await new Promise((r) => setTimeout(r, 100));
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
  await serve(8124, false);
  await serve(8125, true);
  const results = [];
  for (const n of pick(DEMO)) results.push([n, run(n, false)]);
  if (withEmu) for (const n of pick(EMU)) results.push([n, run(n, true)]);
  else if (pick(EMU).length && only.length) console.log('(account tests need --emulator)');
  servers.forEach((s) => s.kill());
  const failed = results.filter(([, p]) => !p).map(([n]) => n);
  console.log(`\n${results.length - failed.length}/${results.length} passed${failed.length ? ' · failed: ' + failed.join(', ') : ''}`);
  process.exit(failed.length ? 1 : 0);
})();
