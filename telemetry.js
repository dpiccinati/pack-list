// Anonymous beta signals: a few funnel counts, crash reports and feedback.
// Nothing here carries a user id, email or list contents. Each write is a small
// document in `events`, `errors` or `feedback` that only the Firebase console
// can read (see firestore.rules). Demo mode (no Firebase config) sends nothing.
import { firebaseConfig } from './firebase-config.js';
import { ctx } from './ui.js';

const on = !!(firebaseConfig && firebaseConfig.apiKey);
let conn;
let version = 'dev';

// A separate, cache-less Firebase app so this works in "Try it first" too and
// never competes with the main store's offline cache.
function db() {
  if (!on) return null;
  conn ||= (async () => {
    const F = await import('./vendor/firebase.js');
    const app = F.initializeApp(firebaseConfig, 'telemetry');
    const d = F.getFirestore(app);
    if (firebaseConfig.emulator) F.connectFirestoreEmulator(d, firebaseConfig.emulator, 8080);
    try { version = (await caches.keys()).find((k) => k.startsWith('pack-list-'))?.slice(10) || 'dev'; } catch { /* no caches */ }
    return { F, d };
  })().catch(() => null);
  return conn;
}

const today = () => new Date().toISOString().slice(0, 10);

async function write(coll, data) {
  try {
    const c = await db();
    if (!c) return;
    await c.F.setDoc(c.F.doc(c.F.collection(c.d, coll)), { ...data, v: version, d: today() });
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

export function sendFeedback(text, rating = '') {
  return write('feedback', { t: String(text).slice(0, 2000), r: rating });
}

let errCount = 0;
function report(msg, stack) {
  // A handful per session; a loop of the same error shouldn't flood.
  if (++errCount > 5) return;
  write('errors', { m: String(msg || 'unknown').slice(0, 300), s: String(stack || '').slice(0, 1500), p: (location.hash.split('/')[1] || 'home').slice(0, 20) });
}
export function watchErrors() {
  window.addEventListener('error', (e) => report(e.message, e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => report(e.reason?.message || e.reason, e.reason?.stack));
}
