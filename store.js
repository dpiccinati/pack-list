// Data layer. Two interchangeable back ends with the same API:
//   LocalStore    - demo mode, saved in this browser only
//   FirebaseStore - shared, live-synced via Cloud Firestore
// Paths are relative, e.g. 'items', 'trips/abc/entries', 'meta/settings'.

import { firebaseConfig } from './firebase-config.js';
import { K, pref } from './prefs.js';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// "Try it first": with this flag set the app runs on this device only, even
// when accounts are turned on, so people can look around before signing up.
export const TRIAL_KEY = K.trial;
export const hasAccounts = !!(firebaseConfig && firebaseConfig.apiKey);

export async function createStore() {
  if (hasAccounts && !pref.get(TRIAL_KEY)) return createFirebaseStore(firebaseConfig);
  const s = new LocalStore();
  s.trial = hasAccounts;
  return s;
}

/* ---------------- Demo / local store ---------------- */
class LocalStore {
  constructor() {
    this.mode = 'local';
    this.key = K.data;
    this.data = this._read();
    this.listeners = new Map();
    this.onError = () => {};
    window.addEventListener('storage', (e) => {
      if (e.key === this.key) { this.data = this._read(); for (const p of this.listeners.keys()) this._notify(p); }
    });
  }
  _read() { try { return JSON.parse(localStorage.getItem(this.key) || '{}'); } catch { return {}; } }
  _save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { this.onError(e); }
  }
  _split(p) { const i = p.lastIndexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; }
  _list(p) { return Object.entries(this.data[p] || {}).map(([id, d]) => ({ ...d, id })); }
  _notify(p) { for (const cb of this.listeners.get(p) || []) cb(this._list(p)); }
  _coll(p) { return (this.data[p] ||= {}); }

  onAuth(cb) {
    queueMicrotask(() => cb({ name: pref.get(K.name) || 'Me', email: null }));
    return () => {};
  }
  async setName(name) { pref.set(K.name, name); }
  async signOut() {}
  // Demo mode is a single family on one device; sharing needs Firebase.
  hid = 'local';
  async getProfile() { return { householdId: 'local' }; }
  setHousehold() {}

  watch(p, cb) {
    if (!this.listeners.has(p)) this.listeners.set(p, new Set());
    this.listeners.get(p).add(cb);
    queueMicrotask(() => cb(this._list(p)));
    return () => this.listeners.get(p)?.delete(cb);
  }
  watchDoc(p, cb) {
    const [c, id] = this._split(p);
    return this.watch(c, (list) => cb(list.find((d) => d.id === id) || null, { fromCache: false }));
  }
  async get(p) { return this._list(p); }
  async getDoc(p) { const [c, id] = this._split(p); const d = this.data[c]?.[id]; return d ? { ...d, id } : null; }
  add(p, d) { const id = newId(); this._coll(p)[id] = { ...d }; this._save(); this._notify(p); return id; }
  set(p, d) { const [c, id] = this._split(p); this._coll(c)[id] = { ...d }; this._save(); this._notify(c); }
  update(p, d) {
    const [c, id] = this._split(p); const cur = this.data[c]?.[id]; if (!cur) return;
    Object.assign(cur, d); this._save(); this._notify(c);
  }
  remove(p) {
    const [c, id] = this._split(p);
    if (this.data[c]) delete this.data[c][id];
    for (const k of Object.keys(this.data)) if (k.startsWith(p + '/')) delete this.data[k];
    this._save(); this._notify(c);
  }
  addMany(p, arr) { const coll = this._coll(p); for (const d of arr) coll[newId()] = { ...d }; this._save(); this._notify(p); }
  updateMany(p, ups) { const coll = this._coll(p); for (const { id, data } of ups) if (coll[id]) Object.assign(coll[id], data); this._save(); this._notify(p); }
  removeMany(p, ids) { const coll = this._coll(p); for (const id of ids) delete coll[id]; this._save(); this._notify(p); }
}

/* ---------------- Firebase store ---------------- */
// Layout in Firestore:
//   users/{uid}                     { householdId, name, email }
//   households/{hid}                { name, members: { uid: name } }
//   households/{hid}/meta|items|templates/...   private to the family
//   trips/{tripId}                  { households: [hid...], owner: hid, ... }
//   trips/{tripId}/entries|bookings|plans|notes|files|fileData
//   invites/{code}                  { type: 'household'|'trip', householdId, tripId? }
//   feedback/{id}                   { t, p, k, v, d, st } read by the development team (inbox.js)
// Paths starting with trips/, invites/, users/, households/ or feedback/ are absolute;
// anything else (items, templates, meta/settings) is inside the family's own space.
const ABS = /^(trips|invites|users|households|feedback)(\/|$)/;
const LEGACY_SUBS = ['entries', 'bookings', 'plans', 'notes', 'files', 'fileData'];

async function createFirebaseStore(cfg) {
  // Firebase SDK (v10.14.1) bundled locally in vendor/firebase.js.
  const F = await import('./vendor/firebase.js');
  const app = F.initializeApp(cfg);
  // initializeAuth (not getAuth) leaves out the popup/redirect sign-in code we don't use.
  const auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence] });
  let db;
  try {
    db = F.initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
    });
  } catch {
    db = F.getFirestore(app);
  }
  // Local testing only: firebase-config.js can point at the Firebase emulators.
  if (cfg.emulator) {
    F.connectAuthEmulator(auth, `http://${cfg.emulator}:9099`, { disableWarnings: true });
    F.connectFirestoreEmulator(db, cfg.emulator, 8080);
  }
  const full = (p) => (ABS.test(p) ? p : `households/${store.hid}/${p}`);
  const col = (p) => F.collection(db, full(p));
  const ref = (p) => F.doc(db, full(p));
  const docs = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  // A trip is either the family's (key = family id) or one person's own
  // ("Just me", key = u:<their id>), which the rest of the family can't see.
  const meKey = () => (auth.currentUser ? 'u:' + auth.currentUser.uid : null);
  const withOwner = (p, d) => {
    if (p !== 'trips') return d;
    const { justMe, ...rest } = d;
    const k = justMe ? meKey() : store.hid;
    return { households: [k], owner: k, ...rest };
  };

  const store = {
    mode: 'firebase',
    hid: null,
    get me() { return meKey(); },
    onError: () => {},
    // Writes are not awaited: Firestore applies them locally at once and
    // syncs when online, so the app keeps working with no signal.
    _fire(promise) { promise.catch((e) => store.onError(e)); },
    _batches(ops) {
      for (let i = 0; i < ops.length; i += 400) {
        const b = F.writeBatch(db);
        ops.slice(i, i + 400).forEach((op) => op(b));
        store._fire(b.commit());
      }
    },

    onAuth(cb) {
      return F.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName || u.email.split('@')[0], email: u.email } : null));
    },
    signIn: (email, pw) => F.signInWithEmailAndPassword(auth, email, pw),
    async signUp(email, pw, name) {
      const c = await F.createUserWithEmailAndPassword(auth, email, pw);
      if (name) await F.updateProfile(c.user, { displayName: name });
      return c.user;
    },
    resetPassword: (email) => F.sendPasswordResetEmail(auth, email),
    signOut: () => F.signOut(auth),
    // Deletes everything this person owns, then the sign-in itself.
    // - Trips they own (their "Just me" trips, and the crew's trips if they're
    //   the last member) are deleted with everything in them.
    // - Other trips just drop their key (or the crew's, if they're the last
    //   member), so other crews keep their shared trips.
    // - The crew's Library, templates and settings go only with the last member.
    async deleteAccount(password, onStep = () => {}, device = null) {
      const u = auth.currentUser;
      await F.reauthenticateWithCredential(u, F.EmailAuthProvider.credential(u.email, password));
      const hid = store.hid, me = meKey();
      const wipe = async (path) => {
        const rows = docs(await F.getDocs(F.collection(db, path)));
        for (let i = 0; i < rows.length; i += 400) {
          const b = F.writeBatch(db);
          rows.slice(i, i + 400).forEach((r) => b.delete(F.doc(db, `${path}/${r.id}`)));
          await b.commit();
        }
      };
      const hs = hid ? await F.getDoc(F.doc(db, 'households', hid)) : null;
      const members = Object.keys((hs?.exists() && hs.data().members) || {});
      const last = !!hid && members.every((m) => m === u.uid);
      onStep('Removing your trips…');
      const keys = [hid, me].filter(Boolean);
      // The crew's travelers, so their personal items leave other crews' trips too.
      let crewPeople = [];
      if (last) {
        const st = await F.getDoc(F.doc(db, 'households', hid, 'meta', 'settings')).catch(() => null);
        crewPeople = ((st?.exists() && st.data().people) || []).map((p) => p.name);
      }
      const trips = docs(await F.getDocs(F.query(F.collection(db, 'trips'), F.where('households', 'array-contains-any', keys))));
      for (const t of trips) {
        if (t.owner === me || (last && t.owner === hid)) {
          for (const sub of LEGACY_SUBS) await wipe(`trips/${t.id}/${sub}`);
          await F.deleteDoc(F.doc(db, 'trips', t.id));
        } else {
          const drop = (last ? keys : [me]).filter((k) => (t.households || []).includes(k));
          if (last && crewPeople.length) {
            const mine = docs(await F.getDocs(F.collection(db, `trips/${t.id}/entries`))).filter((e) => crewPeople.includes(e.person));
            for (let i = 0; i < mine.length; i += 400) {
              const b = F.writeBatch(db);
              mine.slice(i, i + 400).forEach((e) => b.delete(F.doc(db, `trips/${t.id}/entries/${e.id}`)));
              await b.commit();
            }
          }
          if (drop.length || t.iam?.[me]) {
            await F.updateDoc(F.doc(db, 'trips', t.id), {
              [`iam.${me}`]: F.deleteField(), ...(drop.length ? { households: F.arrayRemove(...drop) } : {}), ...Object.fromEntries(drop.map((k) => [`familyNames.${k}`, F.deleteField()])),
            });
          }
        }
      }
      if (hid) {
        onStep(last ? 'Removing your crew’s Library…' : 'Leaving your crew…');
        if (last) {
          for (const sub of ['items', 'templates', 'meta', 'devices']) await wipe(`households/${hid}/${sub}`);
          await F.deleteDoc(F.doc(db, 'households', hid));
        } else {
          await F.updateDoc(F.doc(db, 'households', hid, 'meta', 'settings'), { [`iam.${me}`]: F.deleteField() }).catch(() => {});
          // Their name shouldn't stay on the crew's device list.
          await store._dropDevices(hid, u.uid, hs.data().members, device);
          await F.updateDoc(F.doc(db, 'households', hid), { [`members.${u.uid}`]: F.deleteField() });
        }
      }
      onStep('Deleting your account…');
      await F.deleteDoc(F.doc(db, 'users', u.uid));
      await F.deleteUser(u);
      return { last };
    },
    async setName(name) {
      await F.updateProfile(auth.currentUser, { displayName: name });
      if (store.hid) {
        store._fire(F.updateDoc(F.doc(db, 'users', auth.currentUser.uid), { name }));
        store._fire(F.updateDoc(F.doc(db, 'households', store.hid), { [`members.${auth.currentUser.uid}`]: name }));
      }
    },

    // ---- family group ----
    async getProfile() {
      const s = await F.getDoc(F.doc(db, 'users', auth.currentUser.uid));
      return s.exists() ? s.data() : null;
    },
    setHousehold(hid) { store.hid = hid; },
    async _writeProfile(householdId, extra = {}) {
      const u = auth.currentUser;
      const name = u.displayName || u.email.split('@')[0];
      await F.setDoc(F.doc(db, 'users', u.uid), { householdId, name, email: u.email, ...extra });
      return name;
    },
    async createHousehold(familyName) {
      const u = auth.currentUser;
      const hid = u.uid; // the founder's id doubles as the family id
      const name = await store._writeProfile(hid);
      await F.setDoc(F.doc(db, 'households', hid), { name: familyName, members: { [u.uid]: name }, createdAt: Date.now() });
      store.hid = hid;
      return hid;
    },
    // Old single-family data lived at households/family. The rules let only the
    // original two emails claim it.
    async claimLegacy() {
      const u = auth.currentUser;
      const name = await store._writeProfile('family');
      store.hid = 'family';
      await F.setDoc(F.doc(db, 'households', 'family'), { name: 'Our crew', members: { [u.uid]: name } }, { merge: true });
      return 'family';
    },
    async joinHousehold(code, invite) {
      const u = auth.currentUser;
      const name = await store._writeProfile(invite.householdId, { joinCode: code });
      store.hid = invite.householdId;
      await F.updateDoc(F.doc(db, 'households', invite.householdId), { [`members.${u.uid}`]: name });
    },
    // Leave a crew you joined and go back to your own (made now if you never had one).
    async leaveCrew(device) {
      const u = auth.currentUser, old = store.hid, home = F.doc(db, 'households', old);
      const names = (await F.getDoc(home)).data()?.members || {}, name = names[u.uid];
      await store._dropDevices(old, u.uid, names, device).catch(() => {});
      await F.updateDoc(F.doc(db, 'households', old, 'meta', 'settings'), { [`iam.${meKey()}`]: F.deleteField() }).catch(() => {});
      // Leaving the old crew and moving the profile happen together or not at all.
      const b = F.writeBatch(db);
      b.update(home, { [`members.${u.uid}`]: F.deleteField() });
      const me = u.displayName || name || u.email.split('@')[0];
      b.set(F.doc(db, 'users', u.uid), { householdId: u.uid, name: me, email: u.email });
      await b.commit();
      store.hid = u.uid;
      const own = await F.getDoc(F.doc(db, 'households', u.uid));
      if (!own.exists()) await F.setDoc(F.doc(db, 'households', u.uid), { name: `${me}’s crew`, members: { [u.uid]: me }, createdAt: Date.now() });
    },
    // Someone leaving a crew takes their devices off its list. Entries hold a name, not
    // an id, so if someone else in the crew shares it, only this device goes.
    async _dropDevices(hid, id, names, device) {
      const name = names[id];
      const shared = Object.entries(names).some(([x, n]) => x !== id && n === name);
      const theirs = docs(await F.getDocs(F.collection(db, `households/${hid}/devices`))).filter((d) => d.id === device || (!shared && d.by === name));
      for (const d of theirs) await F.deleteDoc(F.doc(db, 'households', hid, 'devices', d.id));
    },
    // Puts people on a trip without touching anyone added at the same moment. iam: which one you are.
    addTravelers(tripId, names, iam) {
      store._fire(F.updateDoc(F.doc(db, 'trips', tripId), { travelers: F.arrayUnion(...names), [`iam.${meKey()}`]: iam }));
    },
    async getInvite(code) {
      const s = await F.getDoc(F.doc(db, 'invites', code));
      return s.exists() ? s.data() : null;
    },
    async createInvite(data) {
      const code = inviteCode();
      await F.setDoc(F.doc(db, 'invites', code), { ...data, householdId: store.hid, createdAt: Date.now(), by: auth.currentUser.displayName || '' });
      return code;
    },
    // Invites to a "Just me" trip add only the person who opens them;
    // invites to a family trip add their whole family.
    async joinTrip(code, invite, label, asMe = false) {
      const k = asMe ? meKey() : store.hid;
      await F.updateDoc(F.doc(db, 'trips', invite.tripId), {
        households: F.arrayUnion(k), joinCode: code, [`familyNames.${k}`]: label,
      });
    },
    leaveTrip(tripId) {
      const me = meKey();
      store._fire(F.updateDoc(F.doc(db, 'trips', tripId), {
        [`iam.${me}`]: F.deleteField(), households: F.arrayRemove(store.hid, me), [`familyNames.${store.hid}`]: F.deleteField(), [`familyNames.${me}`]: F.deleteField(),
      }));
    },
    // Switch a trip between the family's and "Just me".
    setTripScope(trip, justMe, label) {
      const from = justMe ? store.hid : meKey();
      const to = justMe ? meKey() : store.hid;
      const households = [...new Set([...(trip.households || []).filter((x) => x !== from), to])];
      store._fire(F.updateDoc(F.doc(db, 'trips', trip.id), {
        households, owner: trip.owner === from || !trip.owner ? to : trip.owner,
        [`familyNames.${to}`]: label, [`familyNames.${from}`]: F.deleteField(),
      }));
    },
    // One-time move of trips from households/family/trips to the shared trips/ collection.
    async migrateLegacyTrips() {
      const old = docs(await F.getDocs(F.collection(db, 'households/family/trips')));
      for (const t of old) {
        const { id, ...data } = t;
        await F.setDoc(F.doc(db, 'trips', id), { ...data, households: ['family'], owner: 'family' });
        for (const sub of LEGACY_SUBS) {
          const rows = docs(await F.getDocs(F.collection(db, `households/family/trips/${id}/${sub}`)));
          for (let i = 0; i < rows.length; i += 400) {
            const b = F.writeBatch(db);
            rows.slice(i, i + 400).forEach(({ id: rid, ...d }) => b.set(F.doc(db, `trips/${id}/${sub}/${rid}`), d));
            await b.commit();
          }
        }
      }
      return old.length;
    },

    watch(p, cb) {
      if (p !== 'trips') {
        // A brand-new trip opens before its own save reaches the server, and
        // until then the rules can't see the trip and refuse its lists. Try
        // again a few times before calling it an error.
        let off = () => {}, timer = null, stopped = false;
        const listen = (tries) => {
          off = F.onSnapshot(col(p), (s) => cb(docs(s)), (e) => {
            if (stopped) return;
            if (e.code === 'permission-denied' && tries < 5) timer = setTimeout(() => listen(tries + 1), 600 * 2 ** tries);
            else store.onError(e);
          });
        };
        listen(0);
        return () => { stopped = true; clearTimeout(timer); off(); };
      }
      // Family trips plus your own "Just me" trips. Rules older than "Just me"
      // refuse that query; then fall back to family trips only.
      let off = F.onSnapshot(F.query(col('trips'), F.where('households', 'array-contains-any', [store.hid, meKey()])), (s) => cb(docs(s)), (e) => {
        if (e.code !== 'permission-denied') { store.onError(e); return; }
        off = F.onSnapshot(F.query(col('trips'), F.where('households', 'array-contains', store.hid)), (s) => cb(docs(s)), (e2) => store.onError(e2));
      });
      return () => off();
    },
    watchDoc(p, cb) {
      return F.onSnapshot(ref(p), (s) => cb(s.exists() ? { ...s.data(), id: s.id } : null, { fromCache: s.metadata.fromCache }), (e) => store.onError(e));
    },
    async get(p) { return docs(await F.getDocs(col(p))); },
    // Only the server's own answer. With no usable signal, get() quietly returns
    // this device's saved copy, which skips the rules and may be from the last
    // person signed in here.
    async getLive(p) {
      const s = await F.getDocs(col(p));
      if (s.metadata.fromCache) throw new Error('offline');
      return docs(s);
    },
    // Does the server have this document? Reads can't settle it: they mix in this device's
    // saved copy, which may wrongly say it's missing. A change only succeeds if it's there.
    async existsLive(p) {
      try { await F.updateDoc(ref(p), { checkedAt: Date.now() }); return true; }
      catch (e) { if (e.code === 'not-found') return false; throw e; }
    },
    async getDoc(p) { const s = await F.getDoc(ref(p)); return s.exists() ? { ...s.data(), id: s.id } : null; },
    add(p, d) { const r = F.doc(col(p)); store._fire(F.setDoc(r, withOwner(p, d))); return r.id; },
    set(p, d) { store._fire(F.setDoc(ref(p), d)); },
    update(p, d) { store._fire(F.updateDoc(ref(p), d)); },
    remove(p) { store._fire(F.deleteDoc(ref(p))); },
    // Same, but the caller can wait for the server (signing out right after).
    drop(p) { return F.deleteDoc(ref(p)); },
    addMany(p, arr) { store._batches(arr.map((d) => (b) => b.set(F.doc(col(p)), withOwner(p, d)))); },
    updateMany(p, ups) { store._batches(ups.map(({ id, data }) => (b) => b.update(ref(`${p}/${id}`), data))); },
    removeMany(p, ids) { store._batches(ids.map((id) => (b) => b.delete(ref(`${p}/${id}`)))); },
  };
  return store;
}

// 12 characters from an unambiguous alphabet: hard to guess, easy to read aloud.
function inviteCode() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint8Array(12));
  return [...r].map((x) => abc[x % abc.length]).join('');
}
