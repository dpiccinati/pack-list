// Shared state, DOM helpers, sheets, form controls and date utilities.
import { icon } from './icons.js';
import { profile } from './device.js';

export const S = {
  user: undefined, profile: undefined, household: null, settings: null, items: [], templates: [], trips: [],
  loaded: { items: false, trips: false, templates: false },
  t: emptyTrip(null),
  f: { people: [], cats: [], status: 'all', q: '', group: 'category' },
  lf: { type: 'All', category: 'All', q: '' },
};
export function emptyTrip(id) {
  return { id, entries: [], bookings: [], plans: [], notes: [], files: [], loaded: {} };
}
export const ctx = { store: null, render: () => {}, feedbackButton: () => null };
export const render = () => ctx.render();

/* ---------- DOM ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'value') value = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  if (value !== undefined) el.value = value;
  return el;
}
export const lc = (s) => (s || '').trim().toLowerCase();
// Best guess at someone's name on a list: the same name, else the same first name
// ("Kyle" for "Kyle Fox"), else the start of it ("Sam" for "Samantha"). Undefined if unsure.
export function sameFirstName(names, me) {
  const first = (n) => lc(n).split(/\s+/)[0], mine = first(me);
  const one = (test) => { const hits = names.filter(test); return hits.length === 1 ? hits[0] : undefined; };
  return one((n) => lc(n) === lc(me)) ?? one((n) => first(n) === mine)
    ?? one((n) => Math.min(first(n).length, mine.length) >= 3 && (first(n).startsWith(mine) || mine.startsWith(first(n))));
}
export const byName = (a, b) => (a.name || '').localeCompare(b.name || '');

let toastTimer;
export function toast(msg, action) {
  const t = $('#toast');
  t.textContent = msg;
  if (action) {
    const [label, fn] = action;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.textContent = label;
    b.onclick = () => { t.classList.remove('show'); fn(); };
    t.append(' ', b);
  }
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 5000 : 3000);
}
export function friendlyError(e) {
  const code = e?.code || e?.name || '';
  if (code.includes('permission-denied')) return 'You don\u2019t have access to that. If this keeps happening, sign out and back in.';
  if (code.includes('email-already-in-use')) return 'There is already an account with that email. Sign in instead.';
  if (code.includes('weak-password')) return 'Use a password with at least 6 characters.';
  if (code.includes('invalid-email')) return 'That email address doesn\u2019t look right.';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'Email or password is incorrect.';
  if (code.includes('too-many-requests')) return 'Too many attempts. Try again in a few minutes.';
  if (code.includes('network')) return 'No connection. Changes will sync when you are back online.';
  if (code.includes('Quota')) return 'This device is out of storage for demo mode. Remove some attachments.';
  return e?.message || 'Something went wrong.';
}
// Share sheet on phones. Elsewhere, copy the message with its link last: the
// "paste an invite" boxes read the code from the end.
export async function shareLink(url, text) {
  if (navigator.share) {
    try { await navigator.share({ title: 'PackTogether', text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  copyText(text ? `${text}\n\n${url}` : url, text ? 'Message and link copied' : 'Link copied');
}
export const inviteUrl = (code) => `${location.origin}${location.pathname}#/join/${code}`;
export async function copyText(text, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(label); } catch { toast('Could not copy'); }
}

/* ---------- settings helpers ---------- */
export const people = () => S.settings?.people || [];
export const kindOf = (name) => people().find((p) => p.name === name)?.kind;
// Traveler kinds: people are adult/kid; pets are dog, cat or pet (any other animal).
export const KINDS = [['adult', 'Adult'], ['kid', 'Kid'], ['dog', 'Dog'], ['cat', 'Cat'], ['pet', 'Other pet']];
export const isPetKind = (k) => k === 'dog' || k === 'cat' || k === 'pet';
export const isPet = (name) => isPetKind(kindOf(name));
export const humans = (names) => (names || []).filter((n) => !isPet(n));
// Adult / Kid / Pet switch; picking Pet shows the kind of pet.
// getValue() returns adult, kid, dog, cat or pet.
export function kindInput(value = 'adult') {
  const petType = selectEl([['dog', 'Dog'], ['cat', 'Cat'], ['pet', 'Other pet']], isPetKind(value) ? value : 'dog');
  petType.setAttribute('aria-label', 'Kind of pet');
  const sw = segmented([['adult', 'Adult'], ['kid', 'Kid'], ['pet', 'Pet']], isPetKind(value) ? 'pet' : value, (v) => { petType.hidden = v !== 'pet'; });
  petType.hidden = !isPetKind(value);
  const el = h('div', { class: 'kind-input' }, sw, petType);
  el.getValue = () => (sw.getValue() === 'pet' ? petType.value : sw.getValue());
  return el;
}
export const catIndex = (c) => { if (lc(c) === lc(TODO_CAT)) return 1000; const i = (S.settings?.categories || []).indexOf(c); return i < 0 ? 999 : i; };

// "Before You Leave" entries are to-dos (hold the mail, lock up), not things to
// pack. New ones carry todo: 'early' (weeks before) or 'day' (the day you go);
// older ones are recognized by their category and their timing is guessed.
export const TODO_CAT = 'Before You Leave';
export const isTodo = (e) => !!e?.todo || lc(e?.category) === lc(TODO_CAT);
const EARLY = /^(book|arrange|hold|share|reserve|renew|order|schedule|buy|apply|request|confirm|print|check fire|find)/i;
export const todoWhen = (e) => (e.todo === 'early' || e.todo === 'day' ? e.todo : EARLY.test(e.name || '') ? 'early' : 'day');
export const WHEN_OPTS = [['early', 'Weeks before'], ['day', 'Day you leave']];
// Categories for things you pack (the to-do category left out).
export const packCategories = () => (S.settings?.categories || []).filter((c) => lc(c) !== lc(TODO_CAT));
export const personIndex = (p) => {
  if (p === 'Shared') return -1;
  const i = people().findIndex((x) => x.name === p);
  return i < 0 ? 999 : i;
};
// The person using this device: the account holder, or whoever the device is
// set to (a kid's iPad signed in to a parent's account).
export const myName = () => profile().person || myTraveler() || S.user?.name || 'Someone';
// The list name can differ from the account name ("Sam" on the list, "Samantha" on
// the account). `iam` maps u:<account id> to a traveler: on a trip for people who
// joined that trip, in the crew's settings for people who joined the crew.
const iamIn = (doc, names) => { const n = doc?.iam?.[ctx.store?.me]; return n && names.includes(n) ? n : ''; };
export const myCrewName = () => iamIn(S.settings, people().map((p) => p.name)) || S.user?.name || '';
// People can be on this trip without the app knowing which of them is you.
// Also when someone else already said they're the one with your name.
export function unlinked(trip) {
  if (ctx.store?.mode !== 'firebase' || kidDevice() || profile().person) return false;
  const names = trip.travelers || [];
  if (iamIn(trip, names)) return false;
  const mine = myCrewName();
  return !names.includes(mine) || Object.entries(trip.iam || {}).some(([k, n]) => k !== ctx.store.me && n === mine);
}
function myTraveler() {
  const trip = S.t.id && S.trips.find((t) => t.id === S.t.id);
  return (trip && iamIn(trip, trip.travelers || [])) || myCrewName();
}
// A device set to a kid hides the grown-up parts of the app.
export const kidDevice = () => { const p = profile().person; return !!p && kindOf(p) === 'kid'; };
export const initials = (n) => (n || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

/* ---------- controls ---------- */
// Fields on a screen (not in a sheet) that must survive a redraw: live data can
// rebuild the screen at any moment, and a fresh field would lose what's being typed.
// Keys start with the view's key, and app.js drops the other views' fields.
const keptEls = new Map();
export function kept(key, make) {
  if (!keptEls.has(key)) keptEls.set(key, make());
  return keptEls.get(key);
}
export const resetKept = (key) => keptEls.delete(key);
export const forgetKept = (view) => { for (const k of keptEls.keys()) if (!k.startsWith(view + ':')) keptEls.delete(k); };
// A kept text field; Enter runs the newest onEnter.
export function keptInput(key, placeholder, onEnter, value = '') {
  const el = kept(key, () => {
    const i = textInput(value, placeholder);
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && i.onEnter) { e.preventDefault(); i.onEnter(); } });
    return i;
  });
  el.onEnter = onEnter;
  return el;
}
export const btn = (label, onclick, cls = '', ic) =>
  h('button', { type: 'button', class: 'btn ' + cls, onclick }, ic ? icon(ic) : null, label);
export const iconBtn = (ic, label, onclick, cls = '') =>
  h('button', { type: 'button', class: 'icon-btn ' + cls, 'aria-label': label, title: label, onclick }, icon(ic));
export const field = (label, control, hint) =>
  h('label', { class: 'field' }, h('span', { class: 'field-label', text: label }), control, hint ? h('span', { class: 'hint', text: hint }) : null);
export const selectEl = (opts, value) => h('select', { value }, opts.map(([v, l]) => h('option', { value: v, text: l })));
export const textInput = (value, placeholder, type = 'text') => h('input', { type, value: value || '', placeholder: placeholder || '' });
export const textArea = (value, placeholder, rows = 4) => h('textarea', { rows, placeholder: placeholder || '', value: value || '' });

export function chipRow(label, options, current, onPick) {
  return h('div', { class: 'chip-row', role: 'group', 'aria-label': label },
    options.map(([val, text, count]) =>
      h('button', { class: 'chip' + (current === val ? ' on' : ''), type: 'button', onclick: () => { onPick(val); render(); } },
        text, count != null ? h('span', { class: 'chip-count', text: count }) : null)));
}

// Multi-select filter chips: an "all" chip first, then the chosen ones, then
// the rest. An empty selection means everything.
export function filterChips(label, allText, options, selected, onChange) {
  const chosen = options.filter(([v]) => selected.includes(v));
  const rest = options.filter(([v]) => !selected.includes(v));
  const chip = ([val, text, count], on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), onclick: () => { fn(); render(); } },
    text, count != null ? h('span', { class: 'chip-count', text: count }) : null);
  return h('div', { class: 'chip-row', role: 'group', 'aria-label': label },
    chip(['', allText], !selected.length, () => onChange([])),
    chosen.map((o) => chip(o, true, () => onChange(selected.filter((x) => x !== o[0])))),
    chosen.length ? h('span', { class: 'chip-sep', 'aria-hidden': 'true' }) : null,
    rest.map((o) => chip(o, false, () => onChange([...selected, o[0]]))));
}

// Multi-select chips. Buttons are created once and only their state changes,
// so a tap never lands on a button that was just replaced (iPhone Safari can
// drop or misroute taps when the element under the finger is rebuilt).
export function chipPicker(options, selected, onChange, iconFor) {
  const set = new Set(selected);
  const wrap = h('div', { class: 'chip-row wrap' });
  const sync = () => wrap.querySelectorAll('.chip').forEach((b) => {
    const on = set.has(b.dataset.value);
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const addChip = (o) => {
    wrap.append(h('button', {
      type: 'button', class: 'chip', 'data-value': o,
      onclick: () => { set.has(o) ? set.delete(o) : set.add(o); sync(); onChange?.(); },
    }, iconFor && iconFor(o) ? icon(iconFor(o)) : null, o));
  };
  options.forEach(addChip);
  sync();
  wrap.getValue = () => options.filter((o) => set.has(o));
  wrap.setValue = (vals) => { set.clear(); vals.forEach((v) => set.add(v)); sync(); };
  wrap.addOption = (o, on = true) => { if (!options.includes(o)) { options = [...options, o]; addChip(o); } if (on) set.add(o); sync(); onChange?.(); };
  return wrap;
}

export function segmented(options, value, onChange) {
  let cur = value;
  // Buttons stay in place and only their state changes (see chipPicker).
  const wrap = h('div', { class: 'segmented' }, options.map(([v, label]) =>
    h('button', { type: 'button', 'data-value': v, onclick: () => { cur = v; sync(); onChange?.(v); } }, label)));
  const sync = () => wrap.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.value === cur));
  sync();
  wrap.getValue = () => cur;
  return wrap;
}

export function openSheet(title, body, actions = []) {
  const backdrop = h('div', { class: 'sheet-backdrop' });
  const close = () => {
    backdrop.classList.remove('open');
    if (document.querySelectorAll('.sheet-backdrop').length <= 1) document.body.classList.remove('noscroll');
    setTimeout(() => backdrop.remove(), 220);
  };
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-grip' }),
    h('div', { class: 'sheet-head' }, h('h2', { text: title }), iconBtn('x', 'Close', close)),
    h('div', { class: 'sheet-body' }, body),
    actions.filter(Boolean).length ? h('div', { class: 'sheet-actions' }, actions.filter(Boolean)) : null);
  backdrop.append(sheet);
  document.body.append(backdrop);
  document.body.classList.add('noscroll');
  requestAnimationFrame(() => backdrop.classList.add('open'));
  return close;
}

export function menuSheet(title, items) {
  let close;
  const list = h('div', { class: 'menu' }, items.filter(Boolean).map(([label, fn, danger, ic]) =>
    h('button', { type: 'button', class: 'menu-item' + (danger ? ' danger' : ''), onclick: () => { close(); fn(); } },
      ic ? icon(ic) : null, label)));
  close = openSheet(title, list);
}

export function ring(pct, size = 56, stroke = 6, label) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('class', 'ring');
  svg.innerHTML = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-bg" fill="none"/>` +
    `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-fg" fill="none" stroke-linecap="round" ` +
    `stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.max(0, Math.min(1, pct)))}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
  return h('div', { class: 'ring-wrap', style: `width:${size}px;height:${size}px` }, svg,
    h('span', { class: 'ring-label', text: label ?? Math.round(pct * 100) + '%' }));
}

/* ---------- dates ---------- */
const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s) => { if (!s) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const todayStr = () => isoDate(new Date());
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const fmtDay = (s, o = { weekday: 'short', month: 'short', day: 'numeric' }) => parseDate(s).toLocaleDateString(undefined, o);
export function fmtRange(a, b) {
  if (!a) return '';
  const A = parseDate(a);
  if (!b || b === a) return A.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const B = parseDate(b);
  const sameYear = A.getFullYear() === B.getFullYear();
  const sameMonth = sameYear && A.getMonth() === B.getMonth();
  const left = A.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  const right = sameMonth ? B.getDate() : B.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${left} – ${right}, ${B.getFullYear()}`;
}
export function fmtTime(t) {
  if (!t) return '';
  const [hh, mm] = t.split(':').map(Number);
  const d = new Date(); d.setHours(hh, mm, 0, 0);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
export function fmtWhen(dt) {
  if (!dt) return '';
  const [d, t] = dt.split('T');
  const diff = daysBetween(todayStr(), d);
  const day = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : fmtDay(d);
  return t ? `${day} · ${fmtTime(t)}` : day;
}
export function countdown(trip) {
  if (!trip.startDate) return null;
  const t = todayStr();
  const end = trip.endDate || trip.startDate;
  const until = daysBetween(t, trip.startDate);
  if (until > 1) return { kind: 'upcoming', big: String(until), small: 'days to go' };
  if (until === 1) return { kind: 'upcoming', big: '1', small: 'day to go' };
  if (t <= end) {
    const n = daysBetween(trip.startDate, t) + 1;
    const total = daysBetween(trip.startDate, end) + 1;
    return until === 0 ? { kind: 'now', big: 'Today', small: 'trip starts' } : { kind: 'now', big: 'Day ' + n, small: `of ${total}` };
  }
  return { kind: 'past', big: 'Done', small: 'trip complete' };
}

/* ---------- layout bits ---------- */
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export function bar(title, { back, actions = [], sub } = {}) {
  return h('div', { class: 'bar' },
    back ? h('a', { class: 'icon-btn back', href: back, 'aria-label': 'Back' }, icon('back')) : null,
    h('div', { class: 'bar-title' }, h('h1', { text: title }), sub ? h('span', { class: 'bar-sub', text: sub }) : null),
    h('div', { class: 'top-actions' }, ctx.feedbackButton(), actions));
}
export const fab = (label, onclick) => h('button', { class: 'fab', type: 'button', 'aria-label': label, onclick }, icon('plus'));
