// Shared pass/fail helpers: every test prints PASS/FAIL lines and exits 1 on any failure,
// so run-all.js (and CI) can tell a regression from a pass.
const fails = [];
function ok(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) fails.push(msg);
  return !!cond;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function eq(actual, expected, msg) { return ok(same(actual, expected), `${msg}: ${JSON.stringify(actual)}${same(actual, expected) ? '' : ' (expected ' + JSON.stringify(expected) + ')'}`); }
function done(errs) {
  if (errs) ok(![].concat(...[errs]).flat().length, 'no page errors ' + [].concat(errs).flat().join(' | '));
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
}
// Crash = failure, not a silent hang.
process.on('unhandledRejection', (e) => { console.log('FAIL crashed: ' + (e?.message || e).toString().split('\n').slice(0, 3).join(' | ')); process.exit(1); });
module.exports = { ok, eq, done };
