// Everything inside a single trip: overview, packing, plan, bookings, notes and files.
import {
  S, ctx, render, emptyTrip, h, lc, toast, friendlyError, copyText, people, kindOf, KINDS, kindInput, isPet, humans, catIndex, personIndex, myName, initials,
  btn, iconBtn, field, selectEl, textInput, textArea, chipRow, filterChips, chipPicker, segmented, openSheet, menuSheet, ring, shareLink, inviteUrl,
  todayStr, addDays, daysBetween, fmtDay, fmtRange, fmtTime, fmtWhen, countdown, uid, bar, fab,
} from './ui.js';
import { icon, categoryIcon, catColor, tripTheme, typeTheme, bookingType, BOOKING_TYPES, BAG_ICONS, bagIcon } from './icons.js';
import { getForecast, geocode, wxInfo } from './weather.js';
import { categoriesSheet } from './categories.js';
import { STARTER_ITEMS } from './starter-data.js';
import { gnomeCard, gnomeStrip, onCheck, claimButton, gameSheet } from './game.js';
import { inviteText } from './install.js';

const st = () => ctx.store;
const tp = (sub) => `trips/${S.t.id}/${sub}`;
// Sharing helpers. Trips without an owner (demo mode) belong to you.
const isOwner = (trip) => !trip.owner || trip.owner === st().hid || trip.owner === st().me;
// "Just me" trips belong to one person (owner key u:<id>) and stay hidden from the rest of their family.
const isJustMe = (trip) => (trip.owner || '').startsWith('u:');
const scopeBadge = (trip) => (isJustMe(trip) ? h('span', { class: 'badge' }, icon('lock'), trip.owner === st().me ? 'Just me' : 'Private') : null);
// Family / Just me switch for the new-trip and edit sheets (accounts only).
function scopePicker(value, onChange) {
  if (st().mode !== 'firebase') return null;
  const hint = h('p', { class: 'hint' });
  const say = (v) => { hint.textContent = v === 'me' ? 'Only you see this trip. You can still invite people to it.' : 'Everyone in your crew sees this trip.'; };
  const seg = segmented([['family', 'Crew'], ['me', 'Just me']], value, (v) => { say(v); onChange?.(v); });
  say(value);
  const el = field('Who sees this trip', h('div', {}, seg, hint));
  el.getValue = () => seg.getValue();
  return el;
}
const isShared = (trip) => (trip.households || []).length > 1;
const myPeople = () => people().map((p) => p.name);
const SUBS = ['entries', 'bookings', 'plans', 'notes', 'files'];
const TABS = [['overview', 'Overview', 'compass'], ['pack', 'Pack', 'backpack'], ['itinerary', 'Itinerary', 'calendar'], ['notes', 'Notes', 'note']];

/* ================= live data for the open trip ================= */
let unsubs = [];
let statsTimer;
export function syncTrip(id) {
  if (id === S.t.id) return;
  unsubs.forEach((u) => u());
  unsubs = [];
  S.t = emptyTrip(id);
  S.f = { ...S.f, people: [], cats: [], status: 'all', q: '' };
  if (!id) return;
  for (const sub of SUBS) {
    unsubs.push(st().watch(`trips/${id}/${sub}`, (list) => {
      if (S.t.id !== id) return;
      S.t[sub] = list;
      S.t.loaded[sub] = true;
      if (sub === 'entries') queueStats(id);
      render();
    }));
  }
}

// "Before You Leave" entries are to-dos (lock the doors, hold the mail), not
// things to pack: they live on the Overview and stay out of packing counts.
export const TODO_CAT = 'Before You Leave';
export const isTodo = (e) => lc(e.category || '') === lc(TODO_CAT);
const packables = () => S.t.entries.filter((e) => !isTodo(e));

// Keep a packed/total summary on the trip so the Trips screen can show progress.
function queueStats(id) {
  clearTimeout(statsTimer);
  statsTimer = setTimeout(() => {
    const trip = S.trips.find((t) => t.id === id);
    if (!trip || S.t.id !== id || !S.t.loaded.entries) return;
    const items = packables();
    const total = items.length;
    const packed = items.filter((e) => e.status === 'packed').length;
    if (trip.stats?.total !== total || trip.stats?.packed !== packed) st().update(`trips/${id}`, { stats: { total, packed } });
  }, 1000);
}

export async function removeTripDeep(id) {
  for (const sub of [...SUBS, 'fileData']) {
    const docs = await st().get(`trips/${id}/${sub}`);
    if (docs.length) st().removeMany(`trips/${id}/${sub}`, docs.map((d) => d.id));
  }
  st().remove(`trips/${id}`);
}

/* ================= list generation ================= */
function targetsFor(who, travelers) {
  if (who === 'each') return humans(travelers);
  if (who === 'adults') return humans(travelers).filter((t) => kindOf(t) !== 'kid');
  if (who === 'kids') return travelers.filter((t) => kindOf(t) === 'kid');
  if (who === 'pets') return travelers.filter(isPet);
  if (who === 'dogs') return travelers.filter((t) => kindOf(t) === 'dog');
  if (who === 'cats') return travelers.filter((t) => kindOf(t) === 'cat');
  if (who === 'shared') return ['Shared'];
  return travelers.includes(who) ? [who] : [];
}
const travelerIcon = (name) => (isPet(name) ? 'dog' : kindOf(name) === 'kid' ? 'kid' : null);
const bagIconFor = (p) => (isPet(p) ? 'dog' : kindOf(p) === 'kid' ? 'kid' : '');
// A bag can belong to one traveler ("Sam's bag").
export const ownedBag = (bags, person) => (bags || []).find((b) => b.owner && b.owner === person) || null;

// Travelers picker with an inline "add someone new" row. New people are saved
// to your family's travelers in Settings.
function travelerPicker(selected, onChange, extra = []) {
  // extra: travelers already on a shared trip from another family
  const pick = chipPicker([...new Set([...people().map((p) => p.name), ...extra])], selected, onChange, travelerIcon);
  const name = textInput('', 'Add a person or pet');
  const kind = kindInput();
  const add = () => {
    const n = name.value.trim();
    if (!n) { name.focus(); return; }
    if (!people().some((p) => lc(p.name) === lc(n))) st().update('meta/settings', { people: [...people(), { name: n, kind: kind.getValue() }] });
    S.settings = { ...S.settings, people: people().some((p) => lc(p.name) === lc(n)) ? people() : [...people(), { name: n, kind: kind.getValue() }] };
    const existing = people().find((p) => lc(p.name) === lc(n));
    pick.addOption(existing ? existing.name : n);
    name.value = '';
  };
  name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); add(); } });
  const el = h('div', { class: 'traveler-picker' }, pick, h('div', { class: 'add-person' }, name, h('div', { class: 'add-person-row' }, kind, btn('Add', add, '', 'plus'))));
  el.getValue = () => pick.getValue();
  el.setValue = (v) => pick.setValue(v);
  return el;
}

export function entry(src, person, bagId = null) {
  const rule = src.qtyRule || (PER_DAY.test(src.qty || '') ? src.qty : '');
  return {
    name: src.name, category: src.category || 'Other', person, qty: src.qty || '', notes: src.notes || '',
    status: 'pack', checkedBy: null, checkedAt: null, bagId, ...(rule ? { qtyRule: rule } : {}),
  };
}

/* ---------- quantity by trip length ---------- */
// A Library quantity like "1 per day" or "1 pair per day" scales with the
// trip: 5 days -> "×5". Capped at a week's worth (laundry exists).
const PER_DAY = /^\s*(\d+)\s*(?:\w+\s+)?per day\s*$/i;
const MAX_DAYS = 7;
export const tripDays = (t) => (t?.startDate ? daysBetween(t.startDate, t.endDate || t.startDate) + 1 : 0);
export function scaledQty(rule, days) {
  const m = PER_DAY.exec(rule || '');
  if (!m) return null;
  return days > 0 ? `×${+m[1] * Math.min(days, MAX_DAYS)}` : rule;
}
// Sets qty on new entries from their per-day rule.
export function scaleForTrip(entries, trip) {
  const days = tripDays(trip);
  return entries.map((e) => (e.qtyRule ? { ...e, qty: scaledQty(e.qtyRule, days) ?? e.qty } : e));
}
// After the dates change: update quantities nobody has edited by hand.
function rescaleEntries(oldTrip, newTrip) {
  const was = tripDays(oldTrip), now = tripDays(newTrip);
  if (was === now) return;
  const ups = S.t.entries.filter((e) => e.qtyRule && (e.qty || '') === (scaledQty(e.qtyRule, was) ?? ''))
    .map((e) => ({ id: e.id, data: { qty: scaledQty(e.qtyRule, now) } }))
    .filter((u, i, a) => u.data.qty != null);
  if (ups.length) st().updateMany(`trips/${newTrip.id}/entries`, ups);
}
// Pet items are built in. If a pet is on the trip but the Library has no
// pet items yet (it was loaded before pets existed), use the starter ones.
const PET_WHO = ['pets', 'dogs', 'cats'];
function missingPetItems(travelers) {
  if (!travelers.some(isPet) || S.items.some((i) => PET_WHO.includes(i.who))) return [];
  return STARTER_ITEMS.filter((i) => PET_WHO.includes(i.who));
}
// Saves those starter pet items to the Library so they can be edited there.
export function savePetItems(travelers) {
  const add = missingPetItems(travelers);
  if (!add.length) return;
  st().addMany('items', add);
  const cats = S.settings.categories || [];
  if (!cats.includes('Pets')) {
    const i = cats.indexOf('Car & Luggage');
    const next = [...cats];
    next.splice(i < 0 ? next.length : i, 0, 'Pets');
    st().update('meta/settings', { categories: next });
  }
  toast(`Added ${add.length} pet items to your Library`);
}

export function entriesFromLibrary(tripTypes, travelers) {
  const out = [];
  const seen = new Set();
  for (const it of [...S.items, ...missingPetItems(travelers)]) {
    if (!(it.tripTypes || []).some((t) => tripTypes.includes(t))) continue;
    for (const p of targetsFor(it.who, travelers)) {
      const key = lc(it.name) + '|' + p;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry(it, p));
    }
  }
  return out;
}
function entriesFromTemplate(tpl, travelers, bagMap) {
  const known = new Set(people().map((p) => p.name));
  return (tpl.entries || [])
    .filter((e) => e.person === 'Shared' || !known.has(e.person) || travelers.includes(e.person))
    .map((e) => entry(e, e.person, (e.bagName && bagMap[e.bagName]) || null));
}

/* ================= shared pieces ================= */
export function hero(trip, big, extra) {
  const cd = countdown(trip);
  const th = tripTheme(trip);
  return h('div', { class: 'hero' + (big ? ' big' : '') + (cd?.kind === 'past' ? ' past' : ''), style: `--c:${th.color}` },
    h('div', { class: 'hero-top' },
      h('div', { class: 'badges' }, (trip.tripTypes || []).map((t) => h('span', { class: 'badge' }, icon(typeTheme(t).icon), t)),
        scopeBadge(trip), isShared(trip) ? h('span', { class: 'badge' }, icon('people'), 'Shared') : null),
      cd ? h('div', { class: 'count ' + cd.kind }, h('strong', { text: cd.big }), h('span', { text: cd.small })) : null),
    h('div', { class: 'hero-name', text: trip.name }),
    h('div', { class: 'hero-meta' },
      trip.destination ? h('span', {}, icon('pin'), trip.destination) : null,
      trip.startDate ? h('span', {}, icon('calendar'), fmtRange(trip.startDate, trip.endDate)) : h('span', {}, icon('calendar'), 'No dates yet')),
    h('div', { class: 'hero-bottom' },
      h('div', { class: 'avatars' }, (trip.travelers || []).map((p) => h('span', { class: 'avatar', title: p, text: initials(p) }))),
      extra || null));
}

// Slim version for the Overview tab: the trip name is already in the header.
function slimHero(trip) {
  const cd = countdown(trip);
  const th = tripTheme(trip);
  return h('div', { class: 'hero slim' + (cd?.kind === 'past' ? ' past' : ''), style: `--c:${th.color}` },
    h('div', { class: 'slim-main' },
      h('div', { class: 'badges' }, (trip.tripTypes || []).map((t) => h('span', { class: 'badge' }, icon(typeTheme(t).icon), t)), scopeBadge(trip)),
      h('div', { class: 'hero-meta' },
        trip.startDate ? h('span', {}, icon('calendar'), fmtRange(trip.startDate, trip.endDate)) : h('span', {}, icon('calendar'), 'No dates yet'),
        trip.destination ? h('span', {}, icon('pin'), trip.destination) : null),
      (trip.travelers || []).length ? h('div', { class: 'avatars' }, trip.travelers.map((p) => h('span', { class: 'avatar', title: p, text: initials(p) }))) : null),
    cd ? h('div', { class: 'count ' + cd.kind }, h('strong', { text: cd.big }), h('span', { text: cd.small })) : null);
}

export function tripCard(trip) {
  const s = trip.stats || {};
  return h('a', { class: 'trip-card', href: '#/trip/' + trip.id },
    hero(trip, false, s.total ? ring(s.packed / s.total, 50, 5) : null));
}

const cardHead = (ic, title, right) => h('div', { class: 'card-head' }, h('h3', {}, icon(ic), title), right || null);

/* ================= trip view ================= */
export function tripView(id, tab) {
  const trip = S.trips.find((t) => t.id === id);
  if (!trip) {
    return {
      key: 'trip-missing',
      header: () => bar('Trip', { back: '#/trips' }),
      top: () => h('p', { class: 'empty', text: S.loaded.trips ? 'This trip was deleted.' : 'Loading…' }),
    };
  }
  // Plan and Bookings are one Itinerary tab now; old links open the matching view.
  if (tab === 'plan') { itinView = 'day'; tab = 'itinerary'; } else if (tab === 'bookings') { itinView = 'res'; tab = 'itinerary'; }
  tab = TABS.some(([k]) => k === tab) ? tab : 'overview';
  const views = { overview: overviewTab, pack: packTab, itinerary: itineraryTab, notes: notesTab };
  return {
    key: `trip-${id}-${tab}`,
    header: () => [
      bar(trip.name, { back: '#/trips', sub: trip.destination || '', actions: [st().mode === 'firebase' ? iconBtn('people', 'Share trip', () => shareTripSheet(trip)) : null, iconBtn('more', 'Trip options', () => tripMenu(trip))].filter(Boolean) }),
      h('nav', { class: 'trip-tabs' }, TABS.map(([k, label, ic]) =>
        h('a', { href: `#/trip/${id}/${k}`, class: 'trip-tab' + (tab === k ? ' on' : '') }, icon(ic), h('span', { text: label })))),
    ],
    ...views[tab](trip),
  };
}

/* ---------- overview ---------- */
// Tapping an address offers the map apps. Each link opens the app when it's
// installed (Apple Maps always is on iPhone).
export function directionsSheet(address, title = 'Directions') {
  const q = encodeURIComponent(address);
  const go = (url) => () => window.open(url, '_blank', 'noopener');
  menuSheet(title, [
    ['Apple Maps', go(`https://maps.apple.com/?daddr=${q}`), false, 'map'],
    ['Google Maps', go(`https://www.google.com/maps/dir/?api=1&destination=${q}`), false, 'map'],
    ['Waze', go(`https://waze.com/ul?q=${q}&navigate=yes`), false, 'car'],
    ['Copy address', () => copyText(address, 'Address copied'), false, 'copy'],
  ]);
}
const addrButton = (address, label) => h('button', { type: 'button', class: 'addr-link', onclick: (e) => { e.stopPropagation(); directionsSheet(address, label || address); } },
  icon('pin'), h('span', { class: 'addr-text', text: address }), icon('map', 'addr-go'));

// All the addresses on a trip: its own, then any bookings that have one.
function placesCard(trip) {
  const rows = [];
  if (trip.address) rows.push([trip.addressLabel || 'Trip address', trip.address]);
  for (const b of S.t.bookings) if (b.address) rows.push([b.title || bookingType(b.type).label, b.address]);
  // No address yet: skip the card (Edit trip and bookings can add one).
  if (!rows.length) return null;
  return h('section', { class: 'card' }, cardHead('pin', 'Directions'),
    h('div', { class: 'addr-list' }, rows.map(([label, a]) => h('div', { class: 'addr-row' }, h('span', { class: 'field-label', text: label }), addrButton(a, label)))));
}

function overviewTab(trip) {
  const leaving = trip.startDate && daysBetween(todayStr(), trip.startDate) <= 1 && todayStr() <= (trip.endDate || trip.startDate);
  return { top: () => [slimHero(trip), reviewCard(trip), leaving ? sweepCard(trip) : null, gnomeCard(trip), placesCard(trip), weatherCard(trip), packingCard(trip), todoCard(trip), upNextCard(trip), pinnedNotesCard(trip)] };
}

/* ---------- after the trip ---------- */
// For a month after a trip, ask two questions that tune the Library for next time.
const tripEnd = (t) => t.endDate || t.startDate;
const reviewDue = (t) => !!t.startDate && !t.reviewed && tripEnd(t) < todayStr() && daysBetween(tripEnd(t), todayStr()) <= 30;
export function reviewBanners(trips) {
  return trips.filter(reviewDue).slice(0, 2).map((t) => h('div', { class: 'banner remind review' }, icon('check'),
    h('a', { class: 'remind-main', href: `#/trip/${t.id}` }, h('strong', { text: `How did packing go for ${t.name}?` }),
      h('span', { text: 'Two quick questions make the next list better.' })),
    iconBtn('x', 'Skip the review', () => st().update(`trips/${t.id}`, { reviewed: true }), 'small')));
}
function reviewCard(trip) {
  if (!reviewDue(trip)) return null;
  return h('section', { class: 'card review-card' },
    cardHead('check', 'Did you forget anything?'),
    h('p', { class: 'muted', text: 'Tell PackTogether what you wished you’d brought and what you never used. Your Library learns for next time.' }),
    h('div', { class: 'btn-row' },
      btn('Review this trip', () => reviewSheet(trip), 'primary small'),
      btn('Not now', () => st().update(`trips/${trip.id}`, { reviewed: true }), 'small')));
}
function reviewSheet(trip) {
  const types = trip.tripTypes || [];
  const typeText = types.length ? types.join(' / ') : 'these';
  const libFor = (name) => S.items.find((i) => lc(i.name) === lc(name));
  // Things packed for this trip that the Library adds to trips like it.
  const used = [...new Set(S.t.entries.filter((e) => !isTodo(e) && e.status === 'packed').map((e) => e.name))]
    .filter((n) => (libFor(n)?.tripTypes || []).some((t) => types.includes(t))).sort((a, b) => a.localeCompare(b));
  const unused = chipPicker(used, [], () => {});
  const wishes = [];
  const wishList = h('div', { class: 'wish-list' });
  const drawWishes = () => wishList.replaceChildren(...wishes.map((w, i) => h('span', { class: 'chip on wish' }, w,
    h('button', { type: 'button', class: 'wish-x', 'aria-label': `Remove ${w}`, onclick: () => { wishes.splice(i, 1); drawWishes(); } }, icon('x')))));
  const wish = textInput('', 'e.g. Phone charger');
  wish.setAttribute('enterkeyhint', 'done');
  const addWish = () => { const n = wish.value.trim(); if (n && !wishes.some((w) => lc(w) === lc(n))) wishes.push(n); wish.value = ''; drawWishes(); wish.focus(); };
  wish.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addWish(); } });
  const cats = (S.settings.categories || []).filter((c) => lc(c) !== lc(TODO_CAT));
  const cat = selectEl(cats.map((c) => [c, c]), cats.includes('Other') ? 'Other' : cats[0]);
  const who = segmented([['each', 'Each person'], ['shared', 'Shared']], 'each');
  const save = () => {
    if (wish.value.trim()) addWish();
    for (const n of wishes) {
      const it = libFor(n);
      if (it) st().update(`items/${it.id}`, { tripTypes: [...new Set([...(it.tripTypes || []), ...types])] });
      else st().add('items', { name: n, category: cat.value, who: who.getValue(), qty: '', notes: '', tripTypes: types });
    }
    for (const n of unused.getValue()) {
      const it = libFor(n);
      if (it) st().update(`items/${it.id}`, { tripTypes: (it.tripTypes || []).filter((t) => !types.includes(t)) });
    }
    st().update(`trips/${trip.id}`, { reviewed: true });
    const changes = wishes.length + unused.getValue().length;
    toast(changes ? `Library updated (${changes} change${changes > 1 ? 's' : ''})` : 'Thanks! Nothing to change.');
    close();
  };
  const close = openSheet('Did you forget anything?', [
    field('Wished you’d packed', h('div', { class: 'add-line' }, wish, btn('Add', addWish, 'small')),
      `Added to your Library for ${typeText} trips.`),
    wishList,
    h('div', { class: 'two' }, field('Category', cat), field('For', who)),
    used.length ? field('Packed but never used', unused, `Tap any to stop adding them to ${typeText} trips. They stay in your Library.`) : null,
  ], [btn('Not now', () => close()), btn('Save', save, 'primary')]);
}

/* ---------- before you leave ---------- */
function todoCard(trip) {
  const todos = S.t.entries.filter(isTodo).sort((a, b) => (a.status === 'packed') - (b.status === 'packed') || a.name.localeCompare(b.name));
  const done = todos.filter((e) => e.status === 'packed').length;
  const bagName = (id) => (trip.bags || []).find((b) => b.id === id)?.name;
  return h('section', { class: 'card todo-card' },
    cardHead('check', 'Before you leave', todos.length ? h('span', { class: 'card-sub', text: `${done}/${todos.length} done` }) : null),
    todos.length ? h('div', { class: 'list' }, todos.map((e) => entryRow(trip, e, bagName)))
      : h('p', { class: 'muted', text: 'Jobs for the day you go: hold the mail, lock up, charge everything.' }),
    h('div', { class: 'btn-row' },
      btn('Add a to-do', () => quickAddSheet(trip, 'category', TODO_CAT, null, todos), 'small', 'plus'),
      btn('Last sweep', () => sweepSheet(trip), 'small', 'check')));
}

// Departure day: one big list of what's left, to-dos first.
function sweepCard(trip) {
  const left = S.t.entries.filter((e) => e.status !== 'packed').length;
  const today = trip.startDate === todayStr();
  return h('section', { class: 'card sweep-card' },
    h('div', { class: 'sweep-head' }, icon('home', 'sweep-ic'),
      h('div', {}, h('strong', { text: today ? 'Leaving today' : 'Leaving tomorrow' }),
        h('span', { class: 'muted', text: left ? `${left} thing${left > 1 ? 's' : ''} left to pack or do.` : 'Everything is packed and done. Have a great trip!' }))),
    left ? btn('Start the last sweep', () => sweepSheet(trip), 'primary', 'check') : null);
}

function sweepSheet(trip) {
  const done = new Set();
  const listEl = h('div', { class: 'sweep-list' });
  const rows = () => {
    const left = S.t.entries.filter((e) => e.status !== 'packed' || done.has(e.id))
      .sort((a, b) => isTodo(b) - isTodo(a) || personIndex(a.person) - personIndex(b.person) || a.name.localeCompare(b.name));
    if (!left.length) return [h('p', { class: 'empty', text: 'Nothing left. Lock the door and go!' })];
    const out = [];
    let section = null;
    for (const e of left) {
      const sec = isTodo(e) ? 'To do before you go' : 'Still to pack';
      if (sec !== section) { section = sec; out.push(h('h3', { class: 'sweep-sec', text: sec })); }
      const on = done.has(e.id);
      out.push(h('button', { type: 'button', class: 'sweep-row' + (on ? ' on' : ''), role: 'checkbox', 'aria-checked': String(on),
        onclick: () => { if (on) done.delete(e.id); else done.add(e.id); setPacked(trip, e, !on); listEl.replaceChildren(...rows()); } },
        h('span', { class: 'box' }, on ? icon('check') : null),
        h('span', { class: 'sweep-name' }, e.name, e.qty ? h('span', { class: 'qty', text: e.qty }) : null,
          e.person !== 'Shared' ? h('span', { class: 'meta', text: e.person }) : null)));
    }
    return out;
  };
  listEl.replaceChildren(...rows());
  const close = openSheet('Last sweep', [h('p', { class: 'hint', text: 'Everything not packed or done yet, for everyone on the trip. Tap to check off.' }), listEl],
    [btn('Done', () => close(), 'primary')]);
}

function weatherCard(trip) {
  if (!trip.place) {
    return h('section', { class: 'card' }, cardHead('sun', 'Weather'),
      h('p', { class: 'muted', text: trip.destination ? 'Pick the exact place to see the forecast.' : 'Add a destination to see the forecast.' }),
      btn(trip.destination ? 'Set weather location' : 'Add where you’re going', () => editTripSheet(trip), 'small', 'pin'));
  }
  const w = getForecast(trip.place, render);
  const head = cardHead('sun', 'Weather', h('span', { class: 'card-sub', text: trip.place.label }));
  if (!w.days.length) {
    return h('section', { class: 'card' }, head, h('p', { class: 'muted', text: w.status === 'loading' ? 'Loading forecast…' : 'Weather is unavailable right now.' }));
  }
  const start = trip.startDate;
  const end = trip.endDate || trip.startDate;
  let days = start ? w.days.filter((d) => d.date >= start && d.date <= end) : [];
  let note = '';
  if (!days.length) {
    days = w.days.slice(0, 7);
    if (start && start > todayStr()) note = `Your trip-date forecast (and packing tips for it) shows up about two weeks before you leave. Here's this week in ${trip.place.name}.`;
  }
  return h('section', { class: 'card' }, head, note ? h('p', { class: 'hint', text: note }) : null,
    h('div', { class: 'wx-strip' }, days.map(wxDay)),
    note ? null : wxSuggestions(trip, days));
}

/* ---------- reminders ---------- */
// In-app nudges on the Trips screen for trips leaving within 3 days.
const REMIND_KEY = 'pack-list-reminders-dismissed';
const remindGone = () => { try { return JSON.parse(localStorage.getItem(REMIND_KEY) || '{}'); } catch { return {}; } };
export function reminderBanners(trips) {
  const today = todayStr();
  const gone = remindGone();
  return trips.map((t) => {
    if (!t.startDate || t.startDate < today) return null;
    const days = daysBetween(today, t.startDate);
    if (days > 3) return null;
    const key = `${t.id}|${today}`;
    if (gone[key]) return null;
    const s = t.stats || {};
    const left = (s.total || 0) - (s.packed || 0);
    if (days > 0 && left <= 0) return null;
    const title = days === 0 ? `${t.name} starts today` : days === 1 ? `Pack tonight: ${t.name} is tomorrow` : `${t.name} is in ${days} days`;
    const sub = days === 0 ? (left > 0 ? `${left} items not packed yet. Open it for the last sweep.` : 'All packed. Open it for the last sweep before you go.')
      : `${s.packed || 0} of ${s.total || 0} packed.`;
    return h('div', { class: 'banner remind' }, icon('clock'),
      h('a', { class: 'remind-main', href: days <= 1 ? `#/trip/${t.id}` : `#/trip/${t.id}/pack` }, h('strong', { text: title }), h('span', { text: sub })),
      iconBtn('x', 'Dismiss reminder', () => {
        const all = remindGone(); for (const k of Object.keys(all)) if (!k.endsWith(today)) delete all[k];
        all[key] = 1; localStorage.setItem(REMIND_KEY, JSON.stringify(all)); render();
      }, 'small'));
  }).filter(Boolean);
}

// An .ics file with the trip as an all-day event and two packing alarms.
function addToCalendar(trip) {
  if (!trip.startDate) { toast('Add trip dates first.'); editTripSheet(trip); return; }
  const ymd = (s) => s.replace(/-/g, '');
  const esc = (s) => String(s || '').replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const link = location.origin + location.pathname + '#/trip/' + trip.id;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const alarm = (trigger, text) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(text)}`, `TRIGGER:${trigger}`, 'END:VALARM'];
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PackTogether//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${trip.id}@packtogether`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(trip.startDate)}`, `DTEND;VALUE=DATE:${ymd(addDays(trip.endDate || trip.startDate, 1))}`,
    `SUMMARY:${esc(trip.name)}`, trip.address || trip.destination ? `LOCATION:${esc(trip.address || trip.destination)}` : null,
    `DESCRIPTION:${esc('Packing list: ' + link)}`, `URL:${link}`,
    // All-day events start at midnight: -30h is 6 pm two days before, -6h is 6 pm the night before.
    ...alarm('-PT30H', `Start packing for ${trip.name}`), ...alarm('-PT6H', `Finish packing for ${trip.name} tonight`),
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: `${trip.name.replace(/[^\w -]+/g, '').trim() || 'trip'}.ics` });
  document.body.append(a); a.click(); a.remove();
  toast('Calendar file ready: open it to add the trip with packing reminders.');
}

/* ---------- packing tips from the forecast ---------- */
const snowDay = (d) => d.snow > 0 || (d.code >= 71 && d.code <= 77) || d.code === 85 || d.code === 86;
// Thresholds David approved (tune after beta).
const WX_TIPS = [
  { key: 'rain', icon: 'rain', test: (d) => (d.pop ?? 0) >= 50 && !snowDay(d) && d.hi > 32, why: (ds) => `Rain likely (up to ${Math.max(...ds.map((d) => d.pop))}%)`,
    items: [['Rain jacket', 'Outerwear', 'each'], ['Umbrella', 'Outerwear', 'shared']] },
  { key: 'cold', icon: 'snow', test: (d) => d.lo < 32, why: (ds) => `Below freezing (low ${Math.min(...ds.map((d) => d.lo))}°)`,
    items: [['Warm hat / beanie', 'Outerwear', 'each'], ['Gloves', 'Outerwear', 'each'], ['Puffy insulated jacket', 'Outerwear', 'each']] },
  { key: 'hot', icon: 'sun', test: (d) => d.hi > 85, why: (ds) => `Hot (high ${Math.max(...ds.map((d) => d.hi))}°)`,
    items: [['Sunscreen', 'Toiletries', 'shared'], ['Sun hat / cap', 'Clothing', 'each'], ['Water bottle', 'Food & Water', 'each']] },
  { key: 'snow', icon: 'snow', test: (d) => snowDay(d) || ((d.pop ?? 0) >= 50 && d.hi <= 32), why: () => 'Snow in the forecast',
    items: [['Snow boots', 'Clothing', 'each'], ['Snow chains & ice scraper', 'Car & Luggage', 'shared']] },
];
const WX_KEY = 'pack-list-wx-dismissed';
const wxDismissed = (id) => { try { return JSON.parse(localStorage.getItem(WX_KEY) || '{}')[id] || []; } catch { return []; } };
function dismissWx(id, key) {
  let all = {}; try { all = JSON.parse(localStorage.getItem(WX_KEY) || '{}'); } catch {}
  all[id] = [...new Set([...(all[id] || []), key])];
  localStorage.setItem(WX_KEY, JSON.stringify(all));
  render();
}
// Entries a tip would add, skipping anything already on the list.
function wxEntries(trip, tip) {
  const mine = humans((trip.travelers || []).filter((p) => myPeople().includes(p)));
  const has = (name, person) => S.t.entries.some((e) => lc(e.name) === lc(name) && (e.person === person || e.person === 'Shared'));
  const out = [];
  for (const [name, category, who] of tip.items) {
    const lib = S.items.find((i) => lc(i.name) === lc(name));
    const src = { name: lib?.name || name, category: lib?.category || category };
    const persons = who === 'shared' || !mine.length ? ['Shared'] : mine;
    for (const p of persons) if (!has(src.name, p)) out.push(entry(src, p));
  }
  return out;
}
function wxSuggestions(trip, days) {
  if (countdown(trip)?.kind === 'past') return null;
  const gone = wxDismissed(trip.id);
  const rows = WX_TIPS.map((tip) => {
    const hits = days.filter(tip.test);
    if (!hits.length || gone.includes(tip.key)) return null;
    const add = wxEntries(trip, tip);
    if (!add.length) return null;
    const names = [...new Set(add.map((e) => e.name))];
    return h('div', { class: 'wx-tip' },
      h('span', { class: 'cat-ic small', style: '--c:var(--slate)' }, icon(tip.icon)),
      h('div', { class: 'wx-tip-main' }, h('strong', { text: tip.why(hits) }), h('span', { class: 'meta', text: names.join(', ') })),
      btn(`Add ${add.length}`, () => { st().addMany(tp('entries'), add); toast(`Added ${add.length} item${add.length === 1 ? '' : 's'} for the weather`); }, 'small primary', 'plus'),
      iconBtn('x', 'Not needed', () => dismissWx(trip.id, tip.key), 'small'));
  }).filter(Boolean);
  if (!rows.length) return null;
  return h('div', { class: 'wx-tips' }, h('span', { class: 'field-label', text: 'Pack for this forecast' }), rows);
}

function wxDay(d) {
  const i = wxInfo(d.code);
  return h('div', { class: 'wx-day', title: i.label },
    h('span', { class: 'wx-dow', text: d.date === todayStr() ? 'Today' : fmtDay(d.date, { weekday: 'short' }) }),
    h('span', { class: 'wx-date', text: fmtDay(d.date, { month: 'numeric', day: 'numeric' }) }),
    icon(i.icon, 'wx-ic'),
    h('span', { class: 'wx-hi', text: `${d.hi}°` }),
    h('span', { class: 'wx-lo', text: `${d.lo}°` }),
    d.snow >= 0.1 ? h('span', { class: 'wx-snow', text: `${d.snow.toFixed(1)}" snow` })
      : h('span', { class: 'wx-pop', text: d.pop >= 20 ? `${d.pop}% precip` : '' }));
}

function forecastFor(trip, date) {
  if (!trip.place) return null;
  return getForecast(trip.place, render).days.find((d) => d.date === date) || null;
}

function packingCard(trip) {
  const E = packables();
  const total = E.length;
  const packed = E.filter((e) => e.status === 'packed').length;
  const buy = E.filter((e) => e.status === 'buy').length;
  const persons = [...new Set(E.map((e) => e.person))].sort((a, b) => personIndex(a) - personIndex(b) || a.localeCompare(b));
  return h('section', { class: 'card' },
    cardHead('backpack', 'Packing', h('a', { class: 'card-link', href: `#/trip/${trip.id}/pack`, text: 'Open list' })),
    h('div', { class: 'pack-summary' },
      ring(total ? packed / total : 0, 84, 8),
      h('div', {},
        h('div', { class: 'big-num', text: `${packed} / ${total}` }),
        h('div', { class: 'muted', text: 'items packed' }),
        buy ? h('span', { class: 'buy-pill', text: `${buy} to buy` }) : null)),
    h('div', { class: 'person-bars' }, persons.map((p) => {
      const pe = E.filter((e) => e.person === p);
      const pk = pe.filter((e) => e.status === 'packed').length;
      return h('button', { type: 'button', class: 'pbar', onclick: () => { S.f.people = [p]; location.hash = `#/trip/${trip.id}/pack`; } },
        h('span', { class: 'avatar sm', text: p === 'Shared' ? '★' : initials(p) }),
        h('span', { class: 'pbar-name', text: p }),
        h('span', { class: 'pbar-track' }, h('span', { class: 'pbar-fill', style: `width:${pe.length ? (pk / pe.length) * 100 : 0}%` })),
        h('span', { class: 'pbar-num', text: `${pk}/${pe.length}` }));
    })));
}

function tripEvents() {
  const out = [];
  for (const b of S.t.bookings) {
    const bt = bookingType(b.type);
    const title = b.title || bt.label;
    if (b.start) out.push({ at: b.start, icon: bt.icon, title, sub: bt.start, open: () => bookingDetail(b), color: catColor(b.type) });
    if (b.end) out.push({ at: b.end, icon: bt.icon, title, sub: bt.end, open: () => bookingDetail(b), color: catColor(b.type) });
  }
  for (const p of S.t.plans) {
    if (!p.date) continue;
    out.push({ at: p.date + (p.time ? 'T' + p.time : ''), icon: 'clock', title: p.title, sub: '', addr: p.location || '', open: () => planSheet(p), color: 'var(--moss)' });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

function eventRow(e, showDay) {
  const when = !e.at ? '' : showDay ? fmtWhen(e.at) : e.at.length > 10 ? fmtTime(e.at.slice(11)) : 'All day';
  return h('div', { class: 'tl-row', role: 'button', tabindex: '0', onclick: e.open, onkeydown: (k) => { if (k.key === 'Enter') e.open(); } },
    h('span', { class: 'tl-dot', style: `--c:${e.color}` }, icon(e.icon)),
    h('span', { class: 'tl-main' }, h('span', { class: 'tl-title', text: e.title }),
      e.sub ? h('span', { class: 'meta', text: e.sub }) : null,
      e.addr ? addrButton(e.addr, e.title) : null),
    when ? h('span', { class: 'tl-time', text: when }) : null);
}

// Text with phone numbers, emails and web links made tappable.
function linkify(text) {
  const re = /([\w.+-]+@[\w-]+\.[\w.-]+)|(https?:\/\/[^\s]+)|(\+?\d[\d\s().-]{7,}\d)/g;
  const out = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const [all, email, url, phone] = m;
    const digits = phone ? phone.replace(/\D/g, '') : '';
    if (phone && (digits.length < 10 || digits.length > 15 || /^\d{4}-\d{2}-\d{2}/.test(phone.trim()))) continue;
    out.push(text.slice(last, m.index));
    const href = email ? 'mailto:' + email : url ? url : 'tel:' + phone.replace(/[^\d+]/g, '');
    out.push(h('a', { class: 'inline-link', href, target: url ? '_blank' : null, rel: url ? 'noopener' : null, onclick: (ev) => ev.stopPropagation() }, all));
    last = m.index + all.length;
  }
  out.push(text.slice(last));
  return out;
}

const telHref = (p) => 'tel:' + p.replace(/[^\d+]/g, '');
const contactLinks = (b) => (b.phone || b.email) ? h('div', { class: 'contact-links' },
  b.phone ? h('a', { class: 'contact-link', href: telHref(b.phone), onclick: (ev) => ev.stopPropagation() }, icon('phone'), b.phone) : null,
  b.email ? h('a', { class: 'contact-link', href: 'mailto:' + b.email, onclick: (ev) => ev.stopPropagation() }, icon('mail'), b.email) : null) : null;

function upNextCard(trip) {
  const now = new Date();
  const nowStr = todayStr() + 'T' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const next = tripEvents().filter((e) => (e.at.length === 10 ? e.at >= todayStr() : e.at >= nowStr)).slice(0, 4);
  return h('section', { class: 'card' },
    cardHead('clock', 'Up next', h('a', { class: 'card-link', href: `#/trip/${trip.id}/itinerary`, text: 'Full itinerary' })),
    next.length ? h('div', { class: 'tl' }, next.map((e) => eventRow(e, true)))
      : h('div', {},
        h('p', { class: 'muted', text: 'No upcoming bookings or plans.' }),
        h('div', { class: 'btn-row' }, btn('Add booking', () => bookingSheet(), 'small', 'ticket'), btn('Add plan', () => planSheet(null, { date: trip.startDate }), 'small', 'calendar'))));
}

function pinnedNotesCard(trip) {
  const pinned = S.t.notes.filter((n) => n.pinned);
  if (!pinned.length) return null;
  return h('section', { class: 'card' },
    cardHead('note', 'Key info', h('a', { class: 'card-link', href: `#/trip/${trip.id}/notes`, text: 'All notes' })),
    pinned.map((n) => h('button', { type: 'button', class: 'note-mini', onclick: () => noteSheet(n) },
      h('strong', { text: n.title || 'Note' }), h('span', { class: 'note-body', text: n.body || '' }))));
}

/* ---------- pack ---------- */
// The Pack tab opens on "My list" (you + Shared) the first time a trip is
// opened in this session; after that your chosen filter stays.
const packOpened = new Set();
function openOnMyList(trip) {
  if (packOpened.has(trip.id) || !S.t.loaded.entries) return;
  packOpened.add(trip.id);
  const me = S.user?.name;
  if (!S.f.people.length && me && (trip.travelers || []).includes(me)) S.f.people = [me, 'Shared'];
}

function packTab(trip) {
  openOnMyList(trip);
  const f = S.f;
  const all = packables();
  const bags = trip.bags || [];
  const bagName = (id) => bags.find((b) => b.id === id)?.name;
  const q = lc(f.q);
  const match = (e, skip) =>
    (skip === 'person' || !f.people.length || f.people.includes(e.person)) &&
    (skip === 'category' || !f.cats.length || f.cats.includes(e.category)) &&
    (skip === 'status' || f.status === 'all' || e.status === f.status) &&
    (!q || lc(`${e.name} ${e.notes || ''} ${e.qty || ''}`).includes(q));
  const shown = all.filter((e) => match(e));
  const count = (pred, skip) => all.filter((e) => match(e, skip) && pred(e)).length;
  // The header counts the list you're looking at (your list, or everyone's).
  const viewed = f.people.length ? all.filter((e) => f.people.includes(e.person)) : all;
  const packed = viewed.filter((e) => e.status === 'packed').length;
  const toBuy = viewed.filter((e) => e.status === 'buy').length;
  const mineOnly = f.people.filter((p) => p !== 'Shared');
  const whose = !f.people.length ? '' : mineOnly.length === 1 && mineOnly[0] === myName() ? ' · your list' : mineOnly.length === 1 ? ` · ${mineOnly[0]}` : '';

  const personOpts = [...new Set([...all.map((e) => e.person), ...(trip.travelers || [])])].sort((a, b) => personIndex(a) - personIndex(b) || a.localeCompare(b));
  const catOpts = [...new Set(all.map((e) => e.category))].sort((a, b) => catIndex(a) - catIndex(b) || a.localeCompare(b));

  const NOBAG = 'No bag yet';
  const keyOf = (e) => (f.group === 'person' ? e.person : f.group === 'bag' ? bagName(e.bagId) || NOBAG : e.category || 'Other');
  const order = (k) => (f.group === 'person' ? personIndex(k) : f.group === 'bag' ? (k === NOBAG ? 999 : bags.findIndex((b) => b.name === k)) : catIndex(k));
  const groups = new Map();
  for (const e of shown) { const k = keyOf(e); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const names = [...groups.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  const rank = { buy: 0, pack: 1, packed: 2 };

  // Same item for several people (e.g. "Lift tickets" x4) shows as one row
  // with a check chip per person, unless the list is grouped by person or
  // narrowed to one person.
  const merge = f.group !== 'person' && f.people.length !== 1;
  const rowsFor = (list) => {
    if (!merge) return list.map((e) => entryRow(trip, e, bagName));
    const clusters = new Map();
    for (const e of list) { const k = lc(e.name) + '|' + e.category; if (!clusters.has(k)) clusters.set(k, []); clusters.get(k).push(e); }
    const st8 = (es) => (es.every((e) => e.status === 'packed') ? 'packed' : es.some((e) => e.status === 'buy') ? 'buy' : 'pack');
    return [...clusters.values()]
      .sort((a, b) => rank[st8(a)] - rank[st8(b)] || a[0].name.localeCompare(b[0].name))
      .map((es) => (es.length === 1 ? entryRow(trip, es[0], bagName) : mergedRow(trip, es.sort((a, b) => personIndex(a.person) - personIndex(b.person)), bagName)));
  };
  const activeFilters = (f.q ? 1 : 0) + (f.cats.length ? 1 : 0) + (f.status !== 'all' ? 1 : 0);

  const groupBadge = (g) => {
    if (f.group === 'person') return h('span', { class: 'avatar sm', text: g === 'Shared' ? '★' : initials(g) });
    if (f.group === 'bag') return h('span', { class: 'cat-ic', style: '--c:var(--rust)' }, icon(g === NOBAG ? 'x' : bagIcon(bags.find((b) => b.name === g))));
    return h('span', { class: 'cat-ic', style: `--c:${catColor(g)}` }, icon(categoryIcon(g)));
  };

  return {
    top: () => [h('div', { class: 'pack-strip' },
      ring(viewed.length ? packed / viewed.length : 0, 44, 5),
      h('div', { class: 'pack-strip-text' }, h('strong', { text: `${packed} of ${viewed.length} packed${whose}` }),
        h('span', { class: 'muted', text: toBuy ? `${toBuy} still to buy` : 'Nothing left to buy' }))), gnomeStrip(trip)],
    bottom: () => [
      h('div', { class: 'pack-filter-row' },
        filterChips('Person', 'Everyone', personOpts.map((p) => [p, p, count((e) => e.person === p, 'person')]), f.people, (v) => { f.people = v; }),
        h('button', { type: 'button', class: 'chip filter-btn' + (activeFilters ? ' on' : ''), onclick: () => packFilterSheet(trip, catOpts, () => all.filter((e) => match(e))) },
          icon('filter'), activeFilters ? `Filter · ${activeFilters}` : 'Filter')),
      !S.t.loaded.entries ? h('p', { class: 'empty', text: 'Loading…' })
        : !shown.length ? h('p', { class: 'empty', text: all.length ? 'Nothing matches these filters.' : 'No items yet. Tap + to add some.' })
        : names.map((g) => {
          const list = groups.get(g).sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name) || personIndex(a.person) - personIndex(b.person));
          const done = list.filter((e) => e.status === 'packed').length;
          return h('section', { class: 'group' },
            h('h3', { class: 'group-head' }, groupBadge(g), h('span', { class: 'group-name', text: g }), h('span', { class: 'group-count', text: `${done}/${list.length}` }),
              iconBtn('plus', `Add to ${g}`, () => quickAddSheet(trip, f.group, g, g === NOBAG ? null : bags.find((b) => b.name === g)?.id || null, groups.get(g)), 'small add-here')),
            h('div', { class: 'list' }, rowsFor(list)));
        }),
      fab('Add item', () => addEntrySheet(trip)),
    ],
  };
}

// Everything but the person chips lives here: search, categories, status,
// grouping, bags and the bulk actions. Changes apply live behind the sheet.
function packFilterSheet(trip, catOpts, shownNow) {
  const f = S.f;
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Search this trip', value: f.q, autocomplete: 'off',
    oninput: (e) => { S.f.q = e.target.value; render(); } });
  const cats = chipPicker(catOpts, f.cats, () => { S.f.cats = cats.getValue(); render(); }, categoryIcon);
  const status = segmented([['all', 'All'], ['pack', 'To pack'], ['buy', 'To buy'], ['packed', 'Packed']], f.status, (v) => { S.f.status = v; render(); });
  const group = segmented([['category', 'Category'], ['person', 'Person'], ['bag', 'Bag']], f.group, (v) => { S.f.group = v; render(); });
  const clear = () => {
    Object.assign(S.f, { q: '', cats: [], status: 'all' });
    close();
    render();
  };
  const close = openSheet('Filter', [
    h('div', { class: 'search-wrap in-sheet' }, icon('search', 'search-ic'), search),
    field('Categories', catOpts.length ? cats : h('p', { class: 'hint', text: 'No items yet.' })),
    field('Show', status),
    field('Group by', group),
    h('div', { class: 'btn-row' },
      btn('Manage bags', () => { close(); bagsSheet(trip); }, 'small', 'bag'),
      btn('Actions for shown items', () => { close(); bulkMenu(trip, shownNow()); }, 'small', 'more')),
  ], [btn('Clear filters', clear), btn('Done', () => close(), 'primary')]);
}

// Pack or unpack one entry (also from the per-person chips on merged rows).
function setPacked(trip, e, on) {
  const path = `${tp('entries')}/${e.id}`;
  if (!on) { st().update(path, { status: 'pack', checkedBy: null, checkedAt: null }); onCheck(trip, false, e); return; }
  const patch = { status: 'packed', checkedBy: myName(), checkedAt: Date.now() };
  // Checked-off items for someone with their own bag go into that bag.
  const own = !e.bagId && ownedBag(trip.bags, e.person);
  if (own) patch.bagId = own.id;
  st().update(path, patch);
  onCheck(trip, true, e);
}

// One row for the same item across several people: the box packs/unpacks
// everyone at once, each chip packs one person's entry.
function mergedRow(trip, es, bagName) {
  const allPacked = es.every((e) => e.status === 'packed');
  const done = es.filter((e) => e.status === 'packed').length;
  const first = es[0];
  const sameQty = es.every((e) => (e.qty || '') === (first.qty || '')) ? first.qty : '';
  const bagsUsed = [...new Set(es.map((e) => bagName(e.bagId)).filter(Boolean))];
  const meta = [S.f.group !== 'bag' && bagsUsed.length === 1 ? '▸ ' + bagsUsed[0] : null, es.every((e) => e.notes === first.notes) ? first.notes : null].filter(Boolean).join(' · ');
  const buys = es.filter((e) => e.status === 'buy');
  const toggleAll = () => es.filter((e) => (e.status === 'packed') === allPacked).forEach((e) => setPacked(trip, e, !allPacked));
  const pickToEdit = () => menuSheet(first.name, es.map((e) => [`${e.person}${e.status === 'packed' ? ' · packed' : e.status === 'buy' ? ' · to buy' : ''}`, () => editEntrySheet(trip, e), false, 'edit']));
  return h('div', { class: 'item merged' + (allPacked ? ' packed' : '') },
    h('button', { type: 'button', class: 'check' + (allPacked ? ' on' : ''), role: 'checkbox', 'aria-checked': String(allPacked), 'aria-label': `${first.name} for everyone (${done} of ${es.length} packed)`, onclick: toggleAll },
      h('span', { class: 'box' }, allPacked ? icon('check') : null)),
    h('div', { class: 'item-main' },
      h('button', { type: 'button', class: 'item-name-btn', onclick: pickToEdit },
        h('span', { class: 'item-name' }, first.name, sameQty ? h('span', { class: 'qty', text: sameQty }) : null),
        meta ? h('span', { class: 'meta', text: meta }) : null),
      h('div', { class: 'pchips' }, es.map((e) => {
        const on = e.status === 'packed';
        return h('button', { type: 'button', class: 'pchip' + (on ? ' on' : '') + (e.status === 'buy' ? ' buy' : ''), 'aria-pressed': String(on),
          'aria-label': `${first.name} for ${e.person}${on ? ', packed' : ''}`, title: on && e.checkedBy ? 'packed by ' + e.checkedBy : '', onclick: () => setPacked(trip, e, !on) },
          on ? icon('check') : null, e.person);
      }))),
    es.map((e) => claimButton(trip, e)),
    buys.length ? h('button', { type: 'button', class: 'buy-pill', title: 'Mark as bought', onclick: () => buys.forEach((e) => st().update(`${tp('entries')}/${e.id}`, { status: 'pack' })) }, 'To buy') : null);
}

// Single-choice chip row.
function choiceChips(options, value) {
  let cur = value;
  const wrap = h('div', { class: 'chip-row wrap' });
  const draw = () => wrap.replaceChildren(...options.map(([v, label]) =>
    h('button', { type: 'button', class: 'chip' + (cur === v ? ' on' : ''), onclick: () => { cur = v; draw(); } }, label)));
  draw();
  wrap.getValue = () => cur;
  return wrap;
}

// Fast add straight into one section: only a name, plus whichever detail the
// section doesn't already decide. Enter adds and keeps the keyboard up.
function quickAddSheet(trip, kind, label, bagId, sectionEntries) {
  const travelers = trip.travelers || [];
  const name = textInput('', 'Item name');
  name.setAttribute('enterkeyhint', 'done');
  const added = h('div', { class: 'qa-added' });
  let whoPick = null;
  if (kind !== 'person') {
    const perPerson = sectionEntries.filter((e) => e.person !== 'Shared').length;
    const guess = S.f.people.length === 1 ? S.f.people[0] : perPerson > sectionEntries.length / 2 && travelers.length > 1 ? '__each' : 'Shared';
    whoPick = choiceChips([['Shared', 'Shared'], ...(travelers.length > 1 ? [['__each', 'Each traveler']] : []), ...travelers.map((p) => [p, p])], guess);
  }
  let catSel = null;
  if (kind !== 'category') {
    const counts = {};
    sectionEntries.forEach((e) => { counts[e.category] = (counts[e.category] || 0) + 1; });
    const common = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    catSel = selectEl(categoryOptions(), S.f.cats.length === 1 ? S.f.cats[0] : common || S.settings.categories[0] || 'Other');
  }
  const add = () => {
    const n = name.value.trim();
    if (!n) { name.focus(); return; }
    const category = kind === 'category' ? label : catSel.value;
    const who = kind === 'person' ? label : whoPick.getValue();
    const persons = who === '__each' ? humans(travelers) : [who];
    st().addMany(tp('entries'), persons.map((p) => entry({ name: n, category }, p, kind === 'bag' ? bagId : null)));
    added.prepend(h('span', { class: 'qa-chip' }, icon('check'), n));
    name.value = '';
    name.focus();
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  const close = openSheet(`Add to ${label}`, [
    h('div', { class: 'add-line tight' }, name, btn('Add', add, 'primary', 'plus')),
    whoPick ? field('For', whoPick) : null,
    catSel ? field('Category', catSel) : null,
    added,
  ], [btn('Done', () => close())]);
  setTimeout(() => name.focus(), 250);
}

function entryRow(trip, e, bagName) {
  const path = `${tp('entries')}/${e.id}`;
  const isPacked = e.status === 'packed';
  const g = S.f.group;
  const solo = S.f.people.filter((p) => p !== 'Shared');
  const meta = [
    g === 'person' ? e.category : solo.length === 1 && e.person === solo[0] ? null : e.person,
    g !== 'bag' && bagName(e.bagId) ? '▸ ' + bagName(e.bagId) : null,
    e.notes,
    isPacked && e.checkedBy ? 'packed by ' + e.checkedBy : null,
  ].filter(Boolean).join(' · ');
  const toggle = () => setPacked(trip, e, !isPacked);
  return h('div', { class: 'item' + (isPacked ? ' packed' : '') },
    h('button', { type: 'button', class: 'check' + (isPacked ? ' on' : ''), role: 'checkbox', 'aria-checked': String(isPacked), 'aria-label': `${e.name} for ${e.person}`, onclick: toggle },
      h('span', { class: 'box' }, isPacked ? icon('check') : null)),
    h('button', { type: 'button', class: 'item-main', onclick: () => editEntrySheet(trip, e) },
      h('span', { class: 'item-name' }, e.name, e.qty ? h('span', { class: 'qty', text: e.qty }) : null),
      meta ? h('span', { class: 'meta', text: meta }) : null),
    claimButton(trip, e),
    e.status === 'buy' ? h('button', { type: 'button', class: 'buy-pill', title: 'Mark as bought', onclick: () => st().update(path, { status: 'pack' }) }, 'To buy') : null);
}

function personOptions(trip, { includeEach } = {}) {
  const names = [...new Set([...(trip.travelers || []), ...people().map((p) => p.name)])];
  return [...(includeEach ? [['__each', 'Each traveler (one per person)']] : []), ['Shared', 'Shared'], ...names.map((n) => [n, n])];
}
const categoryOptions = (extra) => [...new Set([...(S.settings.categories || []), ...(extra ? [extra] : [])])].map((c) => [c, c]);
const bagOptions = (trip) => [['', 'No bag'], ...(trip.bags || []).map((b) => [b.id, b.name])];

function addEntrySheet(trip) {
  const name = textInput('', 'Item name');
  const cat = selectEl(categoryOptions(), S.f.cats.length === 1 ? S.f.cats[0] : (S.settings.categories[0] || 'Other'));
  const person = selectEl(personOptions(trip, { includeEach: true }), S.f.people.length === 1 ? S.f.people[0] : 'Shared');
  const bag = selectEl(bagOptions(trip), '');
  const qty = textInput('', 'e.g. 2');
  const notes = textInput('', 'Optional');
  const status = segmented([['pack', 'To pack'], ['buy', 'To buy']], 'pack');
  const toLib = h('input', { type: 'checkbox' });
  const save = (again) => {
    const n = name.value.trim();
    if (!n) { toast('Enter an item name.'); name.focus(); return; }
    const base = { name: n, category: cat.value, qty: qty.value.trim(), notes: notes.value.trim() };
    const persons = person.value === '__each' ? humans(trip.travelers) : [person.value];
    st().addMany(tp('entries'), persons.map((p) => ({ ...entry(base, p, bag.value || null), status: status.getValue() })));
    if (toLib.checked) {
      const who = person.value === '__each' ? 'each' : person.value === 'Shared' ? 'shared' : person.value;
      st().add('items', { ...base, who, tripTypes: trip.tripTypes || [] });
    }
    toast(`Added ${n}`);
    if (again) { name.value = ''; qty.value = ''; notes.value = ''; name.focus(); } else close();
  };
  const close = openSheet('Add item', [
    field('Item', name),
    h('div', { class: 'two' }, field('Category', cat), field('For', person)),
    h('div', { class: 'two' }, field('Quantity', qty), field('Bag', bag)),
    field('Notes', notes), field('Status', status),
    h('label', { class: 'check-line' }, toLib, h('span', { text: `Also save to Library for ${(trip.tripTypes || []).join(', ') || 'this trip type'}` })),
  ], [btn('Add & next', () => save(true)), btn('Add', () => save(false), 'primary')]);
  setTimeout(() => name.focus(), 250);
}

function editEntrySheet(trip, e) {
  const path = `${tp('entries')}/${e.id}`;
  const name = textInput(e.name);
  const cat = selectEl(categoryOptions(e.category), e.category);
  const opts = personOptions(trip);
  if (!opts.some(([v]) => v === e.person)) opts.push([e.person, e.person]);
  const person = selectEl(opts, e.person);
  const bag = selectEl(bagOptions(trip), e.bagId || '');
  const qty = textInput(e.qty, 'e.g. 2');
  const notes = textInput(e.notes, 'Optional');
  const status = segmented([['pack', 'To pack'], ['buy', 'To buy'], ['packed', 'Packed']], e.status);
  const save = () => {
    const s = status.getValue();
    const data = { name: name.value.trim() || e.name, category: cat.value, person: person.value, bagId: bag.value || null, qty: qty.value.trim(), notes: notes.value.trim(), status: s };
    if (s === 'packed' && e.status !== 'packed') Object.assign(data, { checkedBy: myName(), checkedAt: Date.now() });
    if (s !== 'packed') Object.assign(data, { checkedBy: null, checkedAt: null });
    st().update(path, data);
    close();
  };
  const del = () => { st().remove(path); close(); toast(`Removed ${e.name}`); };
  const close = openSheet('Edit item', [
    field('Item', name),
    h('div', { class: 'two' }, field('Category', cat), field('For', person)),
    h('div', { class: 'two' }, field('Quantity', qty), field('Bag', bag)),
    field('Notes', notes), field('Status', status),
    e.checkedBy && e.status === 'packed' ? h('p', { class: 'hint', text: `Packed by ${e.checkedBy}` }) : null,
  ], [btn('Delete', del, 'danger'), btn('Save', save, 'primary')]);
}

function bulkMenu(trip, shown) {
  if (!shown.length) { toast('No items shown.'); return; }
  const ups = (data) => st().updateMany(tp('entries'), shown.map((e) => ({ id: e.id, data })));
  menuSheet(`${shown.length} items shown`, [
    ['Move shown items to a bag…', () => chooseBag(trip, (bagId) => { ups({ bagId }); toast('Moved'); }), false, 'bag'],
    ['Mark shown items packed', () => ups({ status: 'packed', checkedBy: myName(), checkedAt: Date.now() }), false, 'check'],
    ['Mark shown items not packed', () => ups({ status: 'pack', checkedBy: null, checkedAt: null }), false, 'list'],
    ['Delete shown items', () => {
      if (!confirm(`Delete these ${shown.length} items from this trip?`)) return;
      st().removeMany(tp('entries'), shown.map((e) => e.id));
    }, true, 'trash'],
  ]);
}

function chooseBag(trip, cb) {
  const bags = trip.bags || [];
  if (!bags.length) { toast('Add a bag first.'); bagsSheet(trip); return; }
  menuSheet('Move to bag', [...bags.map((b) => [b.name, () => cb(b.id), false, bagIcon(b)]), ['No bag', () => cb(null), false, 'x']]);
}

function pickBagIcon(bag, onPick) {
  const current = bagIcon(bag);
  let close;
  const grid = h('div', { class: 'icon-grid' }, BAG_ICONS.map(([k, label]) =>
    h('button', { type: 'button', class: 'icon-choice' + (k === current ? ' on' : ''), 'aria-label': label, onclick: () => { close(); onPick(k); } },
      h('span', { class: 'cat-ic lg', style: '--c:var(--rust)' }, icon(k)), h('span', { text: label }))));
  close = openSheet(`Icon for ${bag.name}`, grid);
}

function bagsSheet(trip) {
  const bags = [...(trip.bags || [])];
  const save = () => st().update(`trips/${trip.id}`, { bags });
  const list = h('div', { class: 'bag-list' });
  const sugg = h('div', { class: 'chip-row wrap' });
  const draw = () => {
    list.replaceChildren(...(bags.length ? bags.map((b, i) => h('div', { class: 'bag-row' },
      h('button', { type: 'button', class: 'cat-ic lg bag-ic-btn', style: '--c:var(--rust)', 'aria-label': `Change icon for ${b.name}`, title: 'Change icon',
        onclick: () => pickBagIcon(b, (ic) => { b.icon = ic; save(); draw(); }) }, icon(bagIcon(b))),
      h('div', { class: 'bag-fields' },
        h('input', { type: 'text', value: b.name, 'aria-label': 'Bag name', onchange: (ev) => { b.name = ev.target.value.trim() || b.name; save(); draw(); } }),
        (() => {
          const sel = selectEl([['', 'Not assigned to anyone'], ...(trip.travelers || []).map((p) => [p, `Belongs to ${p}`])], b.owner || '');
          sel.setAttribute('aria-label', `Who ${b.name} belongs to`);
          sel.addEventListener('change', () => {
            const prev = bags.find((x) => x !== b && x.owner === sel.value);
            if (prev && sel.value) prev.owner = '';
            b.owner = sel.value; save(); draw();
            if (b.owner) toast(`${b.owner}\u2019s items go into ${b.name} when checked off`);
          });
          return sel;
        })()),
      h('span', { class: 'muted small', text: `${S.t.entries.filter((e) => e.bagId === b.id).length} items` }),
      iconBtn('trash', 'Delete bag', () => {
        if (!confirm(`Delete “${b.name}”? Its items stay on the list without a bag.`)) return;
        const gone = S.t.entries.filter((e) => e.bagId === b.id);
        if (gone.length) st().updateMany(tp('entries'), gone.map((e) => ({ id: e.id, data: { bagId: null } })));
        bags.splice(i, 1); save(); draw();
      }, 'small'))) : [h('p', { class: 'muted', text: 'No bags yet.' })]));
    const ideas = ['Carry-on', 'Ski bag', 'Boot bags', 'Car bin', 'Cooler', ...(trip.travelers || []).map((t) => `${t}'s bag`)]
      .filter((n) => !bags.some((b) => lc(b.name) === lc(n)));
    sugg.replaceChildren(...ideas.map((n) => h('button', { type: 'button', class: 'chip', onclick: () => {
      const owner = (trip.travelers || []).find((p) => lc(n) === lc(`${p}'s bag`)) || '';
      bags.push({ id: uid(), name: n, owner, icon: owner ? bagIconFor(owner) : '' }); save(); draw();
    } }, icon('plus'), n)));
  };
  const newName = textInput('', 'New bag name');
  const add = () => { const n = newName.value.trim(); if (!n) return; bags.push({ id: uid(), name: n }); save(); newName.value = ''; draw(); };
  newName.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') add(); });
  draw();
  openSheet('Bags', [
    h('p', { class: 'hint', text: 'Bags show what goes where. Tap a bag’s icon to change it. Give a bag to a traveler and their items go into it as you check them off. You can also set an item’s bag when you edit it.' }),
    list, h('div', { class: 'add-line' }, newName, btn('Add', add)),
    h('span', { class: 'field-label', text: 'Quick add' }), sugg,
  ]);
}

/* ---------- plan ---------- */
/* ---------- itinerary: day-by-day plan + reservations ---------- */
let itinView = 'day';
function itineraryTab(trip) {
  const day = planTab(trip).top;
  const res = bookingsTab().top;
  const n = S.t.bookings.length;
  return {
    top: () => [
      h('div', { class: 'itin-switch' }, segmented([['day', 'Day by day'], ['res', n ? `Reservations · ${n}` : 'Reservations']], itinView, (v) => { itinView = v; render(); })),
      itinView === 'res' ? res() : day(),
      fab('Add to itinerary', () => addItinerarySheet(trip)),
    ],
  };
}

// The + on Itinerary: a plan, or a booking of a given type.
function addItinerarySheet(trip) {
  const today = todayStr();
  const def = trip.startDate && today >= trip.startDate && today <= (trip.endDate || trip.startDate) ? today : trip.startDate || '';
  const close = openSheet('Add to itinerary', [
    btn('Add a plan', () => { close(); planSheet(null, { date: def }); }, 'primary', 'calendar'),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Or add a booking' }),
      h('div', { class: 'chip-row wrap' }, Object.entries(BOOKING_TYPES).map(([k, v]) =>
        h('button', { type: 'button', class: 'chip', onclick: () => { close(); bookingSheet(null, k); } }, icon(v.icon), v.label)))),
  ]);
}

function planTab(trip) {
  return {
    top: () => {
      const ev = tripEvents();
      const undated = S.t.plans.filter((p) => !p.date);
      const parts = [];
      if (!ev.length && !undated.length) {
        parts.push(h('section', { class: 'card itin-empty' },
          h('p', { text: trip.startDate ? 'Nothing planned yet. Add activities, reservations or ideas, and each day shows its weather.' : 'Nothing planned yet.' }),
          h('div', { class: 'btn-row' }, btn('Add a plan', () => planSheet(null, { date: trip.startDate || '' }), 'small', 'calendar'), btn('Add a booking', () => bookingSheet(), 'small', 'ticket'))));
      }
      if (!trip.startDate) {
        parts.push(h('section', { class: 'card' }, h('p', { text: 'Add trip dates to see a day-by-day plan.' }), btn('Add dates', () => editTripSheet(trip), 'small', 'calendar')));
        if (ev.length) parts.push(daySection(trip, 'Planned', null, ev, true));
      } else {
        const end = trip.endDate || trip.startDate;
        const n = Math.min(daysBetween(trip.startDate, end) + 1, 60);
        for (let i = 0; i < n; i++) {
          const date = addDays(trip.startDate, i);
          parts.push(daySection(trip, `Day ${i + 1}`, date, ev.filter((e) => e.at.slice(0, 10) === date)));
        }
        const outside = ev.filter((e) => e.at.slice(0, 10) < trip.startDate || e.at.slice(0, 10) > end);
        if (outside.length) parts.push(daySection(trip, 'Outside trip dates', null, outside, true));
      }
      if (undated.length) {
        parts.push(h('section', { class: 'day' },
          h('div', { class: 'day-head' }, h('span', { class: 'day-num', text: 'Ideas' }), h('span', { class: 'day-date', text: 'No date yet' })),
          h('div', { class: 'tl card flat' }, undated.map((p) => eventRow({ at: '', icon: 'star', title: p.title, sub: p.location ? '' : p.notes || '', addr: p.location || '', open: () => planSheet(p), color: 'var(--ochre)' }, false)))));
      }
      return parts;
    },
  };
}

function daySection(trip, label, date, events, showDay) {
  const wx = date ? forecastFor(trip, date) : null;
  const w = wx ? wxInfo(wx.code) : null;
  return h('section', { class: 'day' },
    h('div', { class: 'day-head' },
      h('span', { class: 'day-num', text: label }),
      date ? h('span', { class: 'day-date', text: fmtDay(date, { weekday: 'long', month: 'short', day: 'numeric' }) }) : null,
      wx ? h('span', { class: 'day-wx', title: w.label }, icon(w.icon), `${wx.hi}° / ${wx.lo}°`) : null,
      date ? iconBtn('plus', 'Add plan for this day', () => planSheet(null, { date }), 'small') : null),
    events.length ? h('div', { class: 'tl card flat' }, events.map((e) => eventRow(e, showDay))) : null);
}

function planSheet(p, preset = {}) {
  const isNew = !p;
  p = p || { date: preset.date || '', time: '', title: '', location: '', notes: '' };
  const title = textInput(p.title, 'e.g. Kids ski lesson');
  const date = textInput(p.date, '', 'date');
  const time = textInput(p.time, '', 'time');
  const loc = textInput(p.location, 'Address or place (optional)');
  const notes = textArea(p.notes, 'Optional', 3);
  const save = () => {
    if (!title.value.trim()) { toast('Give the plan a title.'); return; }
    const data = { title: title.value.trim(), date: date.value || '', time: time.value || '', location: loc.value.trim(), notes: notes.value.trim() };
    if (isNew) st().add(tp('plans'), { ...data, createdAt: Date.now() }); else st().update(`${tp('plans')}/${p.id}`, data);
    close();
  };
  const close = openSheet(isNew ? 'Add plan' : 'Edit plan', [
    field('What', title),
    h('div', { class: 'two' }, field('Date', date), field('Time (optional)', time)),
    field('Where', loc, 'Tap it on the plan for directions.'),
    p.location ? addrButton(p.location, p.title) : null,
    field('Notes', notes),
    h('p', { class: 'hint', text: 'Leave the date empty to save it as an idea.' }),
  ], [isNew ? null : btn('Delete', () => { st().remove(`${tp('plans')}/${p.id}`); close(); }, 'danger'), btn('Save', save, 'primary')]);
  if (isNew) setTimeout(() => title.focus(), 250);
}

/* ---------- bookings ---------- */
function bookingsTab() {
  return {
    top: () => {
      const list = [...S.t.bookings].sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));
      return [
        !list.length && S.t.loaded.bookings ? h('section', { class: 'card' },
          cardHead('ticket', 'Keep every reservation here'),
          h('p', { class: 'muted', text: 'Flights, lodging, rental cars, lift tickets, lessons and dinners. Confirmation numbers, addresses and attachments, all in one spot.' }),
          h('div', { class: 'chip-row wrap' }, Object.entries(BOOKING_TYPES).map(([k, v]) =>
            h('button', { type: 'button', class: 'chip', onclick: () => bookingSheet(null, k) }, icon(v.icon), v.label)))) : null,
        list.map(bookingCard),
      ];
    },
  };
}

function bookingCard(b) {
  const bt = bookingType(b.type);
  const nFiles = S.t.files.filter((f) => f.bookingId === b.id).length;
  const when = [b.start ? `${bt.start} ${fmtWhen(b.start)}` : null, b.end ? `${bt.end} ${fmtWhen(b.end)}` : null].filter(Boolean);
  return h('div', { class: 'card booking', role: 'button', tabindex: '0', onclick: () => bookingDetail(b), onkeydown: (e) => { if (e.key === 'Enter') bookingDetail(b); } },
    h('div', { class: 'bk-head' },
      h('span', { class: 'cat-ic lg', style: `--c:${catColor(b.type)}` }, icon(bt.icon)),
      h('div', { class: 'bk-main' }, h('div', { class: 'bk-title', text: b.title || bt.label }), h('div', { class: 'meta', text: bt.label })),
      nFiles ? h('span', { class: 'clip-count' }, icon('clip'), String(nFiles)) : null),
    when.length ? h('div', { class: 'bk-when' }, when.map((w) => h('span', {}, icon('clock'), w))) : null,
    b.confirmation ? h('div', { class: 'conf' },
      h('span', { class: 'conf-label', text: 'Conf #' }), h('span', { class: 'conf-code', text: b.confirmation }),
      iconBtn('copy', 'Copy confirmation number', (e) => { e.stopPropagation(); copyText(b.confirmation, 'Confirmation copied'); }, 'small')) : null,
    b.address ? addrButton(b.address, b.title || bt.label) : null,
    contactLinks(b));
}

const detailRow = (ic, label, value, action) => h('div', { class: 'detail' },
  h('span', { class: 'detail-ic' }, icon(ic)),
  h('div', { class: 'detail-main' }, h('span', { class: 'field-label', text: label }), value instanceof Node ? value : h('span', { class: 'detail-val', text: value })),
  action || null);

function bookingDetail(b) {
  const bt = bookingType(b.type);
  const files = S.t.files.filter((f) => f.bookingId === b.id);
  const safeUrl = b.url && /^https?:\/\//i.test(b.url) ? b.url : null;
  const rows = [
    b.confirmation && detailRow('ticket', 'Confirmation', b.confirmation, btn('Copy', () => copyText(b.confirmation, 'Confirmation copied'), 'small')),
    b.start && detailRow('calendar', bt.start, fmtWhen(b.start)),
    b.end && detailRow('calendar', bt.end, fmtWhen(b.end)),
    b.address && detailRow('pin', 'Address', addrButton(b.address, b.title || bt.label)),
    b.phone && detailRow('phone', 'Phone', h('a', { class: 'detail-val inline-link', href: telHref(b.phone) }, b.phone), h('a', { class: 'btn small', href: telHref(b.phone) }, 'Call')),
    b.email && detailRow('mail', 'Email', h('a', { class: 'detail-val inline-link', href: 'mailto:' + b.email }, b.email), h('a', { class: 'btn small', href: 'mailto:' + b.email }, 'Email')),
    safeUrl && detailRow('link', 'Website', safeUrl.replace(/^https?:\/\//i, ''), h('a', { class: 'btn small', href: safeUrl, target: '_blank', rel: 'noopener' }, 'Open')),
    b.notes && detailRow('note', 'Notes', h('span', { class: 'detail-val pre' }, linkify(b.notes))),
  ].filter(Boolean);
  const reopen = () => { close(); setTimeout(() => bookingDetail(S.t.bookings.find((x) => x.id === b.id) || b), 260); };
  const close = openSheet(b.title || bt.label, [
    h('div', { class: 'detail-type', style: `--c:${catColor(b.type)}` }, h('span', { class: 'cat-ic' }, icon(bt.icon)), bt.label),
    rows.length ? h('div', { class: 'details' }, rows) : h('p', { class: 'muted', text: 'No details yet. Tap Edit to add them.' }),
    h('div', { class: 'section-head' }, h('h3', {}, icon('clip'), 'Attachments'), btn('Attach', () => pickFiles(b.id).then((n) => n && reopen()), 'small', 'plus')),
    fileGrid(files),
  ], [
    btn('Delete', () => {
      if (!confirm(`Delete “${b.title || bt.label}”?`)) return;
      st().remove(`${tp('bookings')}/${b.id}`);
      files.forEach((f) => { st().remove(`${tp('files')}/${f.id}`); st().remove(`${tp('fileData')}/${f.id}`); });
      close();
    }, 'danger'),
    btn('Edit', () => { close(); setTimeout(() => bookingSheet(b), 230); }, 'primary'),
  ]);
}

function bookingSheet(b, presetType) {
  const isNew = !b;
  b = b || { type: presetType || 'lodging', title: '', confirmation: '', start: '', end: '', address: '', phone: '', email: '', url: '', notes: '' };
  const type = selectEl(Object.entries(BOOKING_TYPES).map(([k, v]) => [k, v.label]), b.type);
  const title = textInput(b.title, bookingType(b.type).ph);
  const conf = textInput(b.confirmation, 'e.g. ABC123');
  const start = textInput(b.start, '', 'datetime-local');
  const end = textInput(b.end, '', 'datetime-local');
  const addr = textInput(b.address, 'Street, city');
  const phone = textInput(b.phone, 'Optional', 'tel');
  const email = textInput(b.email || '', 'Optional', 'email');
  const url = textInput(b.url, 'https://…', 'url');
  const notes = textArea(b.notes, 'Seat numbers, gate codes, who to ask for…', 3);
  const startF = field(bookingType(b.type).start, start);
  const endF = field(bookingType(b.type).end, end);
  type.addEventListener('change', () => {
    const bt = bookingType(type.value);
    title.placeholder = bt.ph;
    startF.querySelector('.field-label').textContent = bt.start;
    endF.querySelector('.field-label').textContent = bt.end;
  });
  const save = () => {
    let u = url.value.trim();
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    const data = {
      type: type.value, title: title.value.trim(), confirmation: conf.value.trim(), start: start.value || '', end: end.value || '',
      address: addr.value.trim(), phone: phone.value.trim(), email: email.value.trim(), url: u, notes: notes.value.trim(),
    };
    if (isNew) st().add(tp('bookings'), { ...data, createdAt: Date.now() }); else st().update(`${tp('bookings')}/${b.id}`, data);
    close();
  };
  const close = openSheet(isNew ? 'Add booking' : 'Edit booking', [
    field('Type', type), field('Name', title), field('Confirmation #', conf),
    h('div', { class: 'two' }, startF, endF),
    field('Address', addr), h('div', { class: 'two' }, field('Phone', phone), field('Email', email)), field('Website', url),
    field('Notes', notes),
    isNew ? h('p', { class: 'hint', text: 'You can attach a photo or PDF of the confirmation after saving.' }) : null,
  ], [btn('Save', save, 'primary')]);
}

/* ---------- notes & files ---------- */
function notesTab() {
  return {
    top: () => {
      const notes = [...S.t.notes].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
      return [
        h('div', { class: 'section-head' }, h('h3', {}, icon('note'), 'Notes'), btn('Add note', () => noteSheet(), 'small', 'plus')),
        notes.length ? h('div', { class: 'note-grid' }, notes.map((n) => h('button', { type: 'button', class: 'note-card', onclick: () => noteSheet(n) },
          h('span', { class: 'note-title' }, n.pinned ? icon('pin') : null, n.title || 'Note'),
          h('span', { class: 'note-body', text: n.body || '' }))))
          : S.t.loaded.notes ? h('p', { class: 'muted pad', text: 'Door codes, Wi-Fi passwords, emergency contacts, packing reminders. Pin a note to show it on the Overview.' }) : null,
        h('div', { class: 'section-head' }, h('h3', {}, icon('clip'), 'Files'), btn('Add file', () => pickFiles(null), 'small', 'plus')),
        h('div', { class: 'pad' }, fileGrid(S.t.files)),
        fab('Add note', () => noteSheet()),
      ];
    },
  };
}

function noteSheet(n) {
  const isNew = !n;
  n = n || { title: '', body: '', pinned: false };
  const title = textInput(n.title, 'e.g. Condo info');
  const body = textArea(n.body, 'Door code 4821\nWi-Fi: Lodge-Guest / powderday', 8);
  const pinned = h('input', { type: 'checkbox', checked: n.pinned });
  const save = () => {
    if (!title.value.trim() && !body.value.trim()) { close(); return; }
    const data = { title: title.value.trim(), body: body.value, pinned: pinned.checked, updatedAt: Date.now(), updatedBy: myName() };
    if (isNew) st().add(tp('notes'), data); else st().update(`${tp('notes')}/${n.id}`, data);
    close();
  };
  const close = openSheet(isNew ? 'New note' : 'Edit note', [
    field('Title', title), field('Note', body),
    h('label', { class: 'check-line' }, pinned, h('span', { text: 'Pin to the trip Overview' })),
    !isNew && n.updatedBy ? h('p', { class: 'hint', text: `Last edited by ${n.updatedBy}` }) : null,
  ], [
    isNew ? null : btn('Delete', () => { if (confirm('Delete this note?')) { st().remove(`${tp('notes')}/${n.id}`); close(); } }, 'danger'),
    isNew ? null : btn('Copy', () => copyText(body.value, 'Note copied')),
    btn('Save', save, 'primary'),
  ]);
}

function fileGrid(files) {
  if (!files.length) return h('p', { class: 'muted small', text: 'No files yet.' });
  return h('div', { class: 'file-grid' }, files.map((f) => h('button', { type: 'button', class: 'file-tile', onclick: () => openFile(f) },
    f.thumb && f.thumb.startsWith('data:image/') ? h('img', { src: f.thumb, alt: '' }) : h('span', { class: 'file-ic' }, icon(f.kind === 'pdf' ? 'doc' : 'image')),
    h('span', { class: 'file-name', text: f.name }))));
}

const MAX_DATA = 950000; // Firestore documents top out at 1 MiB
function pickFiles(bookingId) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true });
    input.addEventListener('change', async () => {
      let n = 0;
      for (const file of input.files) {
        try { await attach(file, bookingId); n++; } catch (e) { toast(e.message); }
      }
      if (n) toast(`Attached ${n} file${n > 1 ? 's' : ''}`);
      resolve(n);
    });
    input.click();
  });
}

async function attach(file, bookingId) {
  let data;
  let thumb = null;
  let kind;
  if (file.type.startsWith('image/')) {
    kind = 'image';
    data = await compressImage(file, 1600, 0.75, MAX_DATA);
    thumb = await compressImage(file, 240, 0.6, 60000);
  } else if (file.type === 'application/pdf') {
    kind = 'pdf';
    data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    if (data.length > MAX_DATA) throw new Error(`${file.name} is too large. PDFs can be up to about 700 KB; try a screenshot instead.`);
  } else {
    throw new Error(`${file.name}: only photos and PDFs are supported.`);
  }
  const id = st().add(tp('files'), { name: file.name, kind, size: data.length, bookingId: bookingId || null, thumb, createdAt: Date.now(), addedBy: myName() });
  st().set(`${tp('fileData')}/${id}`, { data });
}

function loadImage(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`Could not read ${file.name}`));
    img.src = URL.createObjectURL(file);
  });
}

async function compressImage(file, max, quality, limit) {
  const img = await loadImage(file);
  let scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  let q = quality;
  let out = '';
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q);
    if (out.length <= limit) break;
    q = Math.max(0.4, q - 0.1);
    scale *= 0.8;
  }
  URL.revokeObjectURL(img.src);
  if (out.length > limit) throw new Error(`${file.name} is too large to attach.`);
  return out;
}

async function openFile(f) {
  const d = await st().getDoc(`${tp('fileData')}/${f.id}`);
  if (!d?.data) { toast('That file isn’t available yet. Try again when you’re online.'); return; }
  let body;
  if (f.kind === 'image' && d.data.startsWith('data:image/')) {
    body = h('img', { class: 'file-full', src: d.data, alt: f.name });
  } else if (d.data.startsWith('data:application/pdf')) {
    const blob = await (await fetch(d.data)).blob();
    const url = URL.createObjectURL(blob);
    body = h('div', { class: 'stack' }, h('a', { class: 'btn primary', href: url, target: '_blank', rel: 'noopener' }, 'Open PDF'), h('a', { class: 'btn', href: url, download: f.name }, 'Save to device'));
  } else {
    body = h('p', { class: 'muted', text: 'This file type can’t be shown.' });
  }
  const close = openSheet(f.name, [body, h('p', { class: 'hint', text: `Added by ${f.addedBy || 'someone'}` })], [
    btn('Delete', () => {
      if (!confirm('Delete this file?')) return;
      st().remove(`${tp('files')}/${f.id}`);
      st().remove(`${tp('fileData')}/${f.id}`);
      close();
    }, 'danger'),
  ]);
}

/* ================= trip-level sheets ================= */
function tripMenu(trip) {
  menuSheet(trip.name, [
    ['Edit trip details', () => editTripSheet(trip), false, 'edit'],
    [isJustMe(trip) ? 'Invite people' : 'Share with another crew', () => shareTripSheet(trip), false, 'people'],
    ['Manage bags', () => bagsSheet(trip), false, 'bag'],
    ['Game', () => gameSheet(trip), false, 'star'],
    ['Refresh list from Library', () => syncListWithTrip(trip), false, 'books'],
    ['Save as template', () => saveTemplateSheet(trip), false, 'layers'],
    ['Add to calendar', () => addToCalendar(trip), false, 'calendar'],
    ['Uncheck everything', () => {
      if (!confirm('Mark every packed item as not packed?')) return;
      st().updateMany(tp('entries'), S.t.entries.filter((e) => e.status === 'packed').map((e) => ({ id: e.id, data: { status: 'pack', checkedBy: null, checkedAt: null } })));
    }, false, 'list'],
    isOwner(trip) ? ['Delete trip', async () => {
      if (!confirm(`Delete “${trip.name}” with its checklist, bookings, plans, notes and files? This can’t be undone${isShared(trip) ? ', and it disappears for the other crews too' : ''}.`)) return;
      location.hash = '#/trips';
      await removeTripDeep(trip.id);
      toast('Trip deleted');
    }, true, 'trash'] : ['Leave this trip', () => {
      if (!confirm(`Leave “${trip.name}”? It disappears from your trips. Items for your crew stay on the list unless you remove them first.`)) return;
      location.hash = '#/trips';
      st().leaveTrip(trip.id);
      toast('You left the trip');
    }, true, 'x'],
  ].filter(Boolean));
}

/* ================= sharing ================= */
export function shareTripSheet(trip) {
  if (st().mode !== 'firebase') { toast('Sharing needs an account. See SETUP.md.'); return; }
  const families = Object.entries(trip.familyNames || {});
  const solo = isJustMe(trip);
  const status = h('p', { class: 'hint' });
  const invite = async () => {
    status.textContent = 'Creating link…';
    try {
      const myKey = (trip.households || []).includes(st().hid) ? st().hid : st().me;
      if (!trip.familyNames?.[myKey]) st().update(`trips/${trip.id}`, { [`familyNames.${myKey}`]: myKey === st().me ? S.user.name : S.household?.name || 'Your crew' });
      const code = await st().createInvite({ type: 'trip', tripId: trip.id, tripName: trip.name, personal: solo });
      status.textContent = solo ? 'Only the person who opens this link joins. Their crew doesn’t see the trip.' : 'Anyone with this link can join the trip with their crew.';
      shareLink(inviteUrl(code), inviteText(`Join ${solo ? 'my' : 'our'} “${trip.name}” trip on PackTogether`));
    } catch (ex) { status.textContent = friendlyError(ex); }
  };
  openSheet(solo ? 'Invite people' : 'Share trip', [
    h('p', { text: solo
      ? 'This is a “Just me” trip. Invite anyone, from your crew or not: only the people who open the link join, and they see the full trip (checklist, plan, bookings, notes and files) and can edit it. Everyone else’s Library and other trips stay private.'
      : 'Invite another crew to this trip. Their whole crew sees the full trip (checklist, plan, bookings, notes and files) and can edit it. Their Library and other trips stay private, and so do yours.' }),
    families.length ? field(solo ? 'On this trip' : 'Crews on this trip', h('div', { class: 'people' }, families.map(([hid, name]) => h('div', { class: 'person' },
      h('span', { class: 'avatar sm', text: name.slice(0, 2).toUpperCase() }),
      h('span', { class: 'person-name', text: name + (hid === trip.owner ? ' (organizer)' : '') + (hid === st().hid || hid === st().me ? ' · you' : '') }))))) : null,
    btn('Send invite link', invite, 'primary', 'link'),
    status,
  ]);
}

// Shown right after joining someone else's trip: pick who from your family is
// going, then their items come from your own Library.
export function joinTripSheet(tripId) {
  const trip = S.trips.find((t) => t.id === tripId);
  if (!trip) return;
  const mine = myPeople();
  const who = chipPicker(mine, mine.length ? [S.user.name].filter((n) => mine.includes(n)) : []);
  const save = () => {
    const chosen = who.getValue();
    const travelers = [...new Set([...(trip.travelers || []), ...chosen])];
    st().update(`trips/${trip.id}`, { travelers });
    const add = scaleForTrip(entriesFromLibrary(trip.tripTypes || [], chosen)
      .filter((e) => e.person !== 'Shared' || !S.t.entries.some((x) => lc(x.name) === lc(e.name) && x.person === 'Shared')), trip);
    if (add.length) st().addMany(`trips/${trip.id}/entries`, add);
    savePetItems(chosen);
    close();
    toast(add.length ? `Added ${add.length} items from your Library` : 'Travelers updated');
  };
  const close = openSheet(`Welcome to ${trip.name}`, [
    h('p', { text: 'Who from your crew is coming? Their packing items come from your own Library. Shared items the trip already has are skipped.' }),
    mine.length ? field('Travelers', who) : h('p', { class: 'hint', text: 'Add your crew in Settings \u2192 Travelers first.' }),
  ], [btn('Not now', () => close()), btn('Add to the list', save, 'primary')]);
}

// Bring the checklist in line with the trip's travelers and trip types:
// add Library items for anyone or anything new, and offer to remove items
// that belong to people who are no longer on the trip.
function syncListWithTrip(trip) {
  const travelers = trip.travelers || [];
  const entries = S.t.entries;
  // Anyone with items here who isn't on the trip any more (including people
  // since removed from Settings, which the first version missed).
  const gone = [...new Set(entries.map((e) => e.person).filter((p) => p !== 'Shared' && !travelers.includes(p)))];
  const newcomers = travelers.filter((p) => !entries.some((e) => e.person === p));
  let moved = 0;
  let removed = 0;
  const handed = new Set();
  // One person swapped for another: offer to hand the items over, which keeps
  // any custom items and check marks instead of deleting and re-adding.
  if (gone.length === 1 && newcomers.length === 1) {
    const from = gone[0], to = newcomers[0];
    const theirs = entries.filter((e) => e.person === from);
    if (confirm(`Give ${from}'s ${theirs.length} items to ${to}?\n\nOK = reassign them to ${to}\nCancel = choose something else`)) {
      st().updateMany(tp('entries'), theirs.map((e) => ({ id: e.id, data: { person: to } })));
      moved = theirs.length;
      handed.add(to);
      gone.length = 0;
    }
  }
  const have = new Set(entries.map((e) => lc(e.name) + '|' + e.person));
  // On a shared trip each family's items come from its own Library, so only
  // add for travelers from your family.
  const mineOnTrip = travelers.filter((p) => myPeople().includes(p));
  const add = scaleForTrip(entriesFromLibrary(trip.tripTypes || [], mineOnTrip)
    .filter((e) => !handed.has(e.person) && !have.has(lc(e.name) + '|' + e.person)), trip);
  if (add.length) st().addMany(tp('entries'), add);
  savePetItems(travelers);
  const stale = entries.filter((e) => gone.includes(e.person));
  if (stale.length) {
    const who = gone.join(' and ');
    if (confirm(`${who} ${gone.length > 1 ? 'are' : 'is'} no longer on this trip. Remove the ${stale.length} item${stale.length === 1 ? '' : 's'} assigned to ${gone.length > 1 ? 'them' : who}?`)) {
      st().removeMany(tp('entries'), stale.map((e) => e.id));
      removed = stale.length;
    }
  }
  const parts = [moved ? `moved ${moved}` : '', add.length ? `added ${add.length}` : '', removed ? `removed ${removed}` : ''].filter(Boolean);
  toast(parts.length ? `Checklist updated: ${parts.join(', ')} items` : 'Checklist already matches this trip');
}

// One "Where" field: a town sets the weather; a street address also gives
// directions. Typing searches for the weather location on its own (pick
// another match if the first is wrong).
const looksLikeAddress = (s) => /\d/.test(s.split(',')[0]);
const townOf = (s) => { const parts = s.split(',').map((x) => x.trim()).filter(Boolean); return parts.find((x) => !/\d/.test(x)) || parts[0] || ''; };
function whereField(trip = {}) {
  const initial = trip.address || trip.destination || '';
  const input = textInput(initial, 'Town or address, e.g. Truckee');
  input.autocomplete = 'off';
  let place = trip.place || null;
  let timer = 0, seq = 0;
  const info = h('div', { class: 'place-pick' });
  const hint = (text) => h('span', { class: 'hint', text });
  const show = (choices = []) => info.replaceChildren(
    place ? h('span', { class: 'hint' }, icon('pin'), `Weather for ${place.label}`) : hint('A town sets the weather. A street address also gives directions.'),
    choices.length > 1 ? h('div', { class: 'chip-row wrap' }, choices.map((p) =>
      h('button', { type: 'button', class: 'chip' + (place && p.lat === place.lat && p.lon === place.lon ? ' on' : ''), onclick: () => { place = p; show(choices); } }, icon('pin'), p.label))) : '');
  const search = async () => {
    const q = townOf(input.value);
    const my = ++seq;
    if (!q) { place = null; show(); return; }
    try {
      const r = await geocode(q);
      if (my !== seq) return;
      place = r[0] || null;
      if (!r.length) { info.replaceChildren(hint('No weather location found. Add the nearest town, e.g. “12 Pine Ave, Truckee”.')); return; }
      show(r);
    } catch {
      if (my === seq) info.replaceChildren(hint('Place search is unavailable right now. The weather will be found later.'));
    }
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    place = null;
    info.replaceChildren(hint(input.value.trim() ? 'Finding the weather location…' : ''));
    timer = setTimeout(search, 600);
  });
  show();
  const el = h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Where' }), input, info);
  const get = () => {
    const v = input.value.trim();
    if (v === initial) return { destination: trip.destination || '', address: trip.address || '', place };
    if (looksLikeAddress(v)) return { destination: place?.name || townOf(v), address: v, place };
    return { destination: v, address: '', place };
  };
  return { el, get };
}

export function editTripSheet(trip) {
  const name = textInput(trip.name);
  const dest = whereField(trip);
  const addressLabel = textInput(trip.addressLabel || '', 'e.g. Cabin, Trailhead');
  const start = textInput(trip.startDate, '', 'date');
  const end = textInput(trip.endDate, '', 'date');
  const types = chipPicker(S.settings.tripTypes, trip.tripTypes || [], null, (t) => typeTheme(t).icon);
  const travelers = travelerPicker(trip.travelers || [], null, trip.travelers || []);
  const scope = isOwner(trip) ? scopePicker(isJustMe(trip) ? 'me' : 'family') : null;
  const save = () => {
    const d = dest.get();
    if (scope && (scope.getValue() === 'me') !== isJustMe(trip)) {
      const me = scope.getValue() === 'me';
      if (me && !confirm('Make this a “Just me” trip? The rest of your crew will no longer see it.')) return;
      st().setTripScope(trip, me, me ? S.user.name : S.household?.name || 'Your crew');
    }
    if (end.value && start.value && end.value < start.value) { toast('The end date is before the start date.'); return; }
    const patch = {
      name: name.value.trim() || trip.name, destination: d.destination, place: d.place || null,
      address: d.address, addressLabel: addressLabel.value.trim(),
      startDate: start.value || '', endDate: end.value || '', tripTypes: types.getValue(), travelers: travelers.getValue(),
    };
    const same = (a, b) => [...(a || [])].sort().join('|') === [...(b || [])].sort().join('|');
    const listChanged = !same(patch.travelers, trip.travelers) || !same(patch.tripTypes, trip.tripTypes);
    st().update(`trips/${trip.id}`, patch);
    rescaleEntries(trip, { ...trip, ...patch });
    if (d.destination && !d.place) autoPlace(trip.id, d.destination);
    close();
    if (listChanged) setTimeout(() => syncListWithTrip({ ...trip, ...patch }), 300);
  };
  const close = openSheet('Edit trip', [
    field('Trip name', name), dest.el,
    field('Name for the address (optional)', addressLabel, 'Shown on the Overview, e.g. Cabin.'),
    h('div', { class: 'two' }, field('Start', start), field('End', end)),
    field('Trip type(s)', types), field('Travelers', travelers), scope,
    h('p', { class: 'hint', text: 'Adding a traveler or trip type adds their items from the Library. Swapping one traveler for another offers to hand over their items.' }),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Packing list' }),
      h('div', { class: 'btn-row' },
        btn('Manage bags', () => bagsSheet(trip), '', 'bag'),
        btn('Manage categories', categoriesSheet, '', 'list'),
        btn('Refresh list from Library', () => { close(); setTimeout(() => syncListWithTrip(trip), 300); }, '', 'books'))),
  ], [btn('Save', save, 'primary')]);
}

function autoPlace(tripId, destination) {
  geocode(destination.split(',')[0].trim()).then((r) => { if (r[0]) st().update(`trips/${tripId}`, { place: r[0] }); }).catch(() => {});
}

function saveTemplateSheet(trip) {
  const name = textInput(trip.name + ' template');
  const bags = trip.bags || [];
  const save = () => {
    st().add('templates', {
      name: name.value.trim() || trip.name, tripTypes: trip.tripTypes || [], travelers: trip.travelers || [], createdAt: Date.now(),
      bags: bags.map((b) => ({ name: b.name, icon: b.icon || '', owner: b.owner || '' })),
      entries: S.t.entries.map((e) => ({ name: e.name, category: e.category, person: e.person, qty: e.qty || '', ...(e.qtyRule ? { qtyRule: e.qtyRule } : {}), notes: e.notes || '', bagName: bags.find((b) => b.id === e.bagId)?.name || '' })),
    });
    close();
    toast('Template saved');
  };
  const close = openSheet('Save as template', [
    field('Template name', name),
    h('p', { class: 'hint', text: `Saves all ${S.t.entries.length} items and ${bags.length} bags (unchecked) so a future trip can start from it.` }),
  ], [btn('Save template', save, 'primary')]);
}

export function newTripSheet(preset = {}) {
  const set = S.settings;
  const name = textInput(preset.name, 'e.g. Tahoe ski week');
  const dest = whereField();
  const start = textInput('', '', 'date');
  const end = textInput('', '', 'date');
  const preview = h('p', { class: 'hint strong' });
  const tpls = [...S.templates].sort((a, b) => a.name.localeCompare(b.name));
  // Past trips can be copied too (newest first).
  const today = todayStr();
  const pastTrips = S.trips.filter((t) => t.startDate && (t.endDate || t.startDate) < today)
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
  const monthYear = (d) => fmtDay(d, { month: 'short', year: 'numeric' });
  const src = selectEl([['library', 'Library items for these trip types'], ...tpls.map((t) => ['tpl:' + t.id, 'Template: ' + t.name]),
    ...pastTrips.map((t) => ['trip:' + t.id, `Copy list from: ${t.name} (${monthYear(t.startDate)})`])],
    preset.templateId ? 'tpl:' + preset.templateId : preset.fromTrip ? 'trip:' + preset.fromTrip : 'library');
  const pastEntries = {};
  const pastTrip = () => (src.value.startsWith('trip:') ? pastTrips.find((t) => 'trip:' + t.id === src.value) : null);
  const types = chipPicker(set.tripTypes, preset.tripTypes || [], () => upd(), (t) => typeTheme(t).icon);
  const travelers = travelerPicker(preset.travelers || set.people.map((p) => p.name), () => upd());
  const scope = scopePicker(preset.justMe ? 'me' : 'family', (v) => {
    // A "Just me" trip usually means just you are packing.
    if (v === 'me' && myPeople().includes(S.user.name)) travelers.setValue([S.user.name]);
    upd();
  });
  const tpl = () => (src.value.startsWith('tpl:') ? S.templates.find((t) => 'tpl:' + t.id === src.value) : null);
  const compute = (bagMap = {}) => {
    const pt = pastTrip();
    if (pt) return (pastEntries[pt.id] || []).filter((e) => e.person === 'Shared' || travelers.getValue().includes(e.person)).map((e) => entry(e, e.person));
    return tpl() ? entriesFromTemplate(tpl(), travelers.getValue(), bagMap) : entriesFromLibrary(types.getValue(), travelers.getValue());
  };
  function upd() {
    const pt = pastTrip();
    preview.textContent = pt && !pastEntries[pt.id] ? 'Loading that trip’s list…'
      : ((es) => { const td = es.filter(isTodo).length; return `${es.length - td} items will go on the checklist${td ? ` plus ${td} to-do${td > 1 ? 's' : ''} for before you leave` : ''}${pt ? ', all unchecked' : ''}. You can add or remove items afterward.`; })(compute());
  }
  const onSource = () => {
    const t = tpl() || pastTrip();
    if (t) { types.setValue(t.tripTypes || []); if (t.travelers?.length) travelers.setValue(t.travelers); }
    const pt = pastTrip();
    if (pt && !pastEntries[pt.id]) {
      st().get(`trips/${pt.id}/entries`).then((es) => { pastEntries[pt.id] = es; upd(); })
        .catch((e) => { pastEntries[pt.id] = []; toast(friendlyError(e)); upd(); });
    }
    upd();
  };
  src.addEventListener('change', onSource);
  if (preset.fromTrip) setTimeout(onSource, 0);
  upd();
  start.addEventListener('change', () => { if (!end.value || end.value < start.value) end.value = start.value; });
  const create = () => {
    if (!name.value.trim()) { toast('Give the trip a name.'); name.focus(); return; }
    if (!types.getValue().length) { toast('Pick at least one trip type.'); return; }
    if (!travelers.getValue().length) { toast('Pick at least one traveler.'); return; }
    if (pastTrip() && !pastEntries[pastTrip().id]) { toast('Still loading that trip’s list. Try again in a second.'); return; }
    const t = tpl();
    const who = travelers.getValue();
    const bags = (t?.bags || []).map((n) => (typeof n === 'string' ? { id: uid(), name: n } : { id: uid(), name: n.name, icon: n.icon || '', owner: n.owner || '' }));
    for (const b of bags) if (!b.owner) { const p = who.find((x) => lc(b.name) === lc(`${x}'s bag`)); if (p) b.owner = p; }
    const bagMap = Object.fromEntries(bags.map((b) => [b.name, b.id]));
    const entries = scaleForTrip(compute(bagMap).map((e) => (e.bagId ? e : { ...e, bagId: ownedBag(bags, e.person)?.id || null })),
      { startDate: start.value, endDate: end.value || start.value });
    const d = dest.get();
    const id = st().add('trips', {
      name: name.value.trim(), destination: d.destination, place: d.place || null,
      address: d.address,
      startDate: start.value || '', endDate: end.value || start.value || '',
      tripTypes: types.getValue(), travelers: travelers.getValue(), bags,
      stats: { total: entries.length, packed: 0 }, createdAt: Date.now(),
      ...(scope?.getValue() === 'me' ? { justMe: true, familyNames: { [st().me]: S.user.name } } : {}),
    });
    st().addMany(`trips/${id}/entries`, entries);
    if (!t) savePetItems(who);
    if (d.destination && !d.place) autoPlace(id, d.destination);
    close();
    location.hash = '#/trip/' + id;
  };
  const close = openSheet('New trip', [
    field('Trip name', name), dest.el,
    h('div', { class: 'two' }, field('Start', start), field('End', end)),
    field('Trip type(s)', types), field('Travelers', travelers), scope,
    field('Build the checklist from', src), preview,
  ], [btn('Create trip', create, 'primary')]);
}
