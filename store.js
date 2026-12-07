// Data layer. Two interchangeable back ends with the same API:
//   LocalStore    - demo mode, saved in this browser only
//   FirebaseStore - shared, live-synced via Cloud Firestore
// Paths are relative, e.g. 'items', 'trips/abc/entries', 'meta/settings'.

import { firebaseConfig, HOUSEHOLD_ID } from './firebase-config.js';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export async function createStore() {
  if (firebaseConfig && firebaseConfig.apiKey) return createFirebaseStore(firebaseConfig, HOUSEHOLD_ID);
  return new LocalStore();
}

/* ---------------- Demo / local store ---------------- */
class LocalStore {
  constructor() {
    this.mode = 'local';
    this.key = 'travel-checklist-data-v1';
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
    queueMicrotask(() => cb({ name: localStorage.getItem('travel-checklist-name') || 'Me', email: null }));
    return () => {};
  }
  async setName(name) { localStorage.setItem('travel-checklist-name', name); }
  async signOut() {}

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
async function createFirebaseStore(cfg, household) {
  // Firebase SDK (v10.14.1) bundled locally in vendor/firebase.js.
  const FB = await import('./vendor/firebase.js');
  const { initializeApp } = FB;
  const A = FB;
  const F = FB;
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  let db;
  try {
    db = F.initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
    });
  } catch {
    db = F.getFirestore(app);
  }
  const root = `households/${household}`;
  const col = (p) => F.collection(db, `${root}/${p}`);
  const ref = (p) => F.doc(db, `${root}/${p}`);
  const docs = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));

  const store = {
    mode: 'firebase',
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
      return A.onAuthStateChanged(auth, (u) => cb(u ? { name: u.displayName || u.email.split('@')[0], email: u.email } : null));
    },
    signIn: (email, pw) => A.signInWithEmailAndPassword(auth, email, pw),
    resetPassword: (email) => A.sendPasswordResetEmail(auth, email),
    signOut: () => A.signOut(auth),
    setName: (name) => A.updateProfile(auth.currentUser, { displayName: name }),

    watch(p, cb) { return F.onSnapshot(col(p), (s) => cb(docs(s)), (e) => store.onError(e)); },
    watchDoc(p, cb) {
      return F.onSnapshot(ref(p), (s) => cb(s.exists() ? { ...s.data(), id: s.id } : null, { fromCache: s.metadata.fromCache }), (e) => store.onError(e));
    },
    async get(p) { return docs(await F.getDocs(col(p))); },
    async getDoc(p) { const s = await F.getDoc(ref(p)); return s.exists() ? { ...s.data(), id: s.id } : null; },
    add(p, d) { const r = F.doc(col(p)); store._fire(F.setDoc(r, d)); return r.id; },
    set(p, d) { store._fire(F.setDoc(ref(p), d)); },
    update(p, d) { store._fire(F.updateDoc(ref(p), d)); },
    remove(p) { store._fire(F.deleteDoc(ref(p))); },
    addMany(p, arr) { store._batches(arr.map((d) => (b) => b.set(F.doc(col(p)), d))); },
    updateMany(p, ups) { store._batches(ups.map(({ id, data }) => (b) => b.update(ref(`${p}/${id}`), data))); },
    removeMany(p, ids) { store._batches(ids.map((id) => (b) => b.delete(ref(`${p}/${id}`)))); },
  };
  return store;
}
