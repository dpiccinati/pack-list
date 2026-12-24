// Anonymous beta signals: a few funnel counts, crash reports and feedback.
// Nothing here carries a user id, email or list contents. Each write is a small
// document in `events`, `errors` or `feedback` (rules: firestore.rules).
// Events and errors can only be read in the Firebase console; the development
// team also reads feedback in the app (inbox.js). Demo mode sends nothing.
import { firebaseConfig } from './firebase-config.js';
import { ctx, todayStr } from './ui.js';

const on = !!(firebaseConfig && firebaseConfig.apiKey);
let conn;

// A separate, cache-less Firebase app so this works in "Try it first" too and
// never competes with the main store's offline cache.
function db() {
  if (!on) return null;
  conn ||= (async () => {
    const F = await import('./vendor/firebase.js');
    const app = F.initializeApp(firebaseConfig, 'telemetry');
    const d = F.getFirestore(app);
    if (firebaseConfig.emulator) F.connectFirestoreEmulator(d, firebaseConfig.emulator, 8080);
    return { F, d };
  })().catch(() => null);
  return conn;
}

async function appVersion() {
  try { return (await caches.keys()).find((k) => k.startsWith('pack-list-'))?.slice(10) || 'dev'; } catch { return 'dev'; }
}
const today = () => new Date().toISOString().slice(0, 10);

async function write(coll, data) {
  try {
    const c = await db();
    if (!c) return;
    await c.F.setDoc(c.F.doc(c.F.collection(c.d, coll)), { ...data, v: await appVersion(), d: today() });
  } catch { /* best effort, never bother the user */ }
}

// Funnel steps. Keep names short; firestore.rules only accepts these.
export const EVENTS = ['trial_start', 'trial_carry', 'signup', 'trip_create', 'invite_send', 'invite_join', 'packed_all', 'review_done', 'enjoy_yes', 'enjoy_no'];
const sent = new Set();
export function track(e, mode) {
  // One of each per page load is plenty for counting.
  if (!EVENTS.includes(e) || sent.has(e)) return Promise.resolve();
  sent.add(e);
  return write('events', { e, m: mode || (ctx.store?.trial ? 'trial' : 'account') });
}

// Resolves only once the server has the message, and throws if it doesn't. This
// is a plain request because the Firebase SDK queues writes while offline: it
// would neither fail nor finish, and a retry would send the message twice.
// `id` is the document's id, so sending again with the same one can't duplicate it.
export async function sendFeedback(id, text, screen, device) {
  if (!on) throw new Error('Feedback is off in demo mode');
  const { projectId, apiKey, emulator } = firebaseConfig;
  const host = emulator ? `http://${emulator}:8080` : 'https://firestore.googleapis.com';
  const data = { t: text, p: screen, k: device, v: await appVersion(), d: todayStr() };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 15000);
  try {
    const res = await fetch(`${host}/v1/projects/${projectId}/databases/(default)/documents/feedback?documentId=${id}&key=${encodeURIComponent(apiKey)}`, {
      method: 'POST', signal: stop.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, { stringValue: v }])) }),
    });
    // 409: an earlier try got there after all.
    if (!res.ok && res.status !== 409) throw new Error('Feedback refused: ' + res.status);
  } finally { clearTimeout(timer); }
}

// An error message can quote what it choked on. Take out emails, ids and bits of data.
export const scrub = (s) => String(s || '').slice(0, 5000)
  .replace(/[^\s"'<>()]+@[^\s"'<>()]+\.[a-z]{2,}/gi, '(email)')
  .replace(/\b(users|households|trips|invites|devices)\/[^\s"'?)]+/g, '$1/(id)')
  .replace(/\bu:[\w-]+/g, 'u:(id)')
  .replace(/(\.{3})?"[\s\S]*"(\.{3})? is not valid JSON/g, '(data) is not valid JSON')
  .replace(/(JSON Parse error: [^"]*)"[\s\S]*"/g, '$1(data)') // Safari
  .replace(/\b(?=\w*\d)(?=\w*[A-Za-z])\w{16,}\b/g, '(id)');

let errCount = 0;
function report(msg, stack) {
  // A handful per session; a loop of the same error shouldn't flood.
  if (++errCount > 5) return;
  write('errors', { m: scrub(msg || 'unknown').slice(0, 300), s: scrub(stack).slice(0, 1500), p: (location.hash.split('/')[1] || 'home').slice(0, 20) });
}
export function watchErrors() {
  window.addEventListener('error', (e) => report(e.message, e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => report(e.reason?.message || e.reason, e.reason?.stack));
}
