// Everything inside a single trip: the live data, list generation, the trip
// view and its Overview tab. Pack, Plans and the trip sheets live in
// pack.js, itinerary.js and tripsheets.js.
import {
  S, ctx, render, emptyTrip, h, lc, toast, kidDevice, friendlyError, copyText, people, kindOf, KINDS, kindInput, isPet, humans, catIndex, personIndex, myName, initials,
  btn, iconBtn, field, selectEl, textInput, textArea, chipRow, filterChips, chipPicker, segmented, openSheet, menuSheet, ring, shareLink, inviteUrl,
  todayStr, addDays, daysBetween, fmtDay, fmtRange, fmtTime, fmtWhen, countdown, uid, bar, fab,
  TODO_CAT, isTodo, todoWhen, WHEN_OPTS, packCategories,
} from './ui.js';
import { icon, categoryIcon, catColor, tripTheme, typeTheme, bookingType, BOOKING_TYPES, BAG_ICONS, bagIcon } from './icons.js';
import { getForecast, geocode, wxInfo } from './weather.js';
import { track } from './telemetry.js';
import { K, pref } from './prefs.js';
import { enjoyPrompt } from './feedback.js';
import { categoriesSheet } from './categories.js';
import { STARTER_ITEMS } from './starter-data.js';
import { gnomeCard, onCheck, claimButton, gameSheet, routeState } from './game.js';
import { themeKey, sceneNodes, routeStrip } from './themes.js';
import { inviteText } from './install.js';

import { entryRow, listOf, packTab, quickAddSheet, setPacked } from './pack.js';
import { bookingDetail, bookingSheet, plansTab, noteSheet, planSheet, setItinView } from './itinerary.js';
import { editTripSheet, shareTripSheet, tripMenu } from './tripsheets.js';

export const st = () => ctx.store;
export const tp = (sub) => `trips/${S.t.id}/${sub}`;
// Sharing helpers. Trips without an owner (demo mode) belong to you.
export const isOwner = (trip) => !trip.owner || trip.owner === st().hid || trip.owner === st().me;
// "Just me" trips belong to one person (owner key u:<id>) and stay hidden from the rest of their family.
export const isJustMe = (trip) => (trip.owner || '').startsWith('u:');
const scopeBadge = (trip) => (isJustMe(trip) ? h('span', { class: 'badge' }, icon('lock'), trip.owner === st().me ? 'Just me' : 'Private') : null);
// Family / Just me switch for the new-trip and edit sheets (accounts only).
export function scopePicker(value, onChange) {
  if (st().mode !== 'firebase') return null;
  const hint = h('p', { class: 'hint' });
  const say = (v) => { hint.textContent = v === 'me' ? 'Only you see this trip. You can still invite people to it.' : 'Everyone in your crew sees this trip.'; };
  const seg = segmented([['family', 'Crew'], ['me', 'Just me']], value, (v) => { say(v); onChange?.(v); });
  say(value);
  const el = field('Who sees this trip', h('div', {}, seg, hint));
  el.getValue = () => seg.getValue();
  return el;
}
export const isShared = (trip) => (trip.households || []).length > 1;
export const myPeople = () => people().map((p) => p.name);
const SUBS = ['entries', 'bookings', 'plans', 'notes', 'files'];
const TABS = [['overview', 'Overview', 'compass'], ['pack', 'Pack', 'backpack'], ['plans', 'Plans', 'calendar']];

/* ================= live data for the open trip ================= */
let unsubs = [];
let statsTimer;
export function syncTrip(id) {
  if (id === S.t.id) return;
  unsubs.forEach((u) => u());
  unsubs = [];
  S.t = emptyTrip(id);
  S.f = { ...S.f, people: [], cats: [], status: 'all', q: '', searchOpen: false };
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
export const packables = () => S.t.entries.filter((e) => !isTodo(e));
// A trip for one traveler has a single list: no person buttons or "Shared" labels.
export const oneTraveler = (trip) => new Set([...packables().map((e) => e.person), ...(trip.travelers || [])].filter((p) => p !== 'Shared')).size <= 1;
export const groupBy = (trip) => (S.f.group === 'person' && oneTraveler(trip) ? 'category' : S.f.group);

// Keep a packed/total summary on the trip so the Trips screen can show progress.
function queueStats(id) {
  clearTimeout(statsTimer);
  statsTimer = setTimeout(() => {
    const trip = S.trips.find((t) => t.id === id);
    if (!trip || S.t.id !== id || !S.t.loaded.entries) return;
    const items = packables();
    const total = items.length;
    const packed = items.filter((e) => e.status === 'packed').length;
    if (total && packed === total && trip.stats?.packed !== packed) track('packed_all');
    const early = S.t.entries.filter((e) => isTodo(e) && todoWhen(e) === 'early' && e.status !== 'packed').length;
    if (trip.stats?.total !== total || trip.stats?.packed !== packed || (trip.stats?.early || 0) !== early) st().update(`trips/${id}`, { stats: { total, packed, early } });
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
export function targetsFor(who, travelers) {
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
export const bagIconFor = (p) => (isPet(p) ? 'dog' : kindOf(p) === 'kid' ? 'kid' : '');
// A bag can belong to one traveler ("Sam's bag").
export const ownedBag = (bags, person) => (bags || []).find((b) => b.owner && b.owner === person) || null;

// Travelers picker with an inline "add someone new" row. New people are saved
// to your family's travelers in Settings.
export function travelerPicker(selected, onChange, extra = []) {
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
    ...(isTodo(src) ? { todo: todoWhen(src) } : {}),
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
export function rescaleEntries(oldTrip, newTrip) {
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

// "11 days to go", "Day 2 of 5", "Today", "Done": for the trip header.
function countdownText(trip) {
  const cd = countdown(trip);
  if (!cd) return '';
  if (cd.kind === 'upcoming') return cd.big + ' ' + cd.small;
  if (cd.big === 'Today') return 'Starts today';
  if (cd.kind === 'past') return 'Trip complete';
  return cd.big + ' ' + cd.small;
}

export function tripCard(trip) {
  const s = trip.stats || {};
  return h('a', { class: 'trip-card', href: '#/trip/' + trip.id },
    hero(trip, false, s.total ? ring(s.packed / s.total, 50, 5) : null));
}

export const cardHead = (ic, title, right) => h('div', { class: 'card-head' }, h('h3', {}, icon(ic), title), right || null);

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
  // Plan, Bookings, Itinerary and Notes are one Plans tab now; old links open the matching view.
  if (tab === 'plan' || tab === 'itinerary') { if (tab === 'plan') setItinView('day'); tab = 'plans'; } else if (tab === 'bookings') { setItinView('res'); tab = 'plans'; } else if (tab === 'notes') { setItinView('notes'); tab = 'plans'; }
  tab = TABS.some(([k]) => k === tab) ? tab : 'overview';
  const views = { overview: overviewTab, pack: packTab, plans: plansTab };
  const theme = themeKey(trip);
  return {
    key: `trip-${id}-${tab}`,
    theme,
    slim: tab === 'pack', // the list starts higher without the scene
    header: () => [
      tripHead(trip, theme, [st().mode === 'firebase' && !kidDevice() ? iconBtn('people', 'Share trip', () => shareTripSheet(trip)) : null, iconBtn('more', 'Trip options', () => tripMenu(trip))].filter(Boolean)),
      h('nav', { class: 'trip-tabs' }, TABS.map(([k, label, ic]) =>
        h('a', { href: `#/trip/${id}/${k}`, class: 'trip-tab' + (tab === k ? ' on' : '') }, icon(ic), h('span', { text: label })))),
      // The route to the trip's goal stays pinned under the tabs while you pack.
      tab !== 'plans' ? (() => { const r = routeState(trip); return r ? routeStrip(theme, r) : null; })() : null,
    ],
    ...views[tab](trip),
  };
}

// The trip's header: its theme's scene (day or night), the name on one line,
// and a top row that stays as a slim bar once the page scrolls.
function tripHead(trip, theme, actions) {
  const meta = [trip.startDate ? fmtRange(trip.startDate, trip.endDate) : '', trip.destination || ''].filter(Boolean).join(' · ');
  const when = countdownText(trip);
  const types = [...(trip.tripTypes || []), isJustMe(trip) ? (trip.owner === st().me ? 'Just me' : 'Private') : ''].filter(Boolean);
  return h('div', { class: 'th-head' },
    sceneNodes(theme),
    h('div', { class: 'th-top' },
      h('a', { class: 'icon-btn back', href: '#/trips', 'aria-label': 'Back' }, icon('back')),
      h('span', { class: 'th-mini', text: trip.name, 'aria-hidden': 'true' }),
      h('div', { class: 'top-actions' }, ctx.feedbackButton(), actions)),
    h('div', { class: 'th-big' },
      types.length || when ? h('div', { class: 'th-type' }, types.join(' · '), when ? h('span', { class: 'th-when', text: (types.length ? ' · ' : '') + when }) : null) : null,
      h('h1', { class: 'th-name', text: trip.name }),
      meta ? h('div', { class: 'th-meta', text: meta }) : null));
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
export const addrButton = (address, label) => h('button', { type: 'button', class: 'addr-link', onclick: (e) => { e.stopPropagation(); directionsSheet(address, label || address); } },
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
  // The day before and the day of departure (not every day of the trip).
  const until = trip.startDate ? daysBetween(todayStr(), trip.startDate) : -1;
  const leaving = until === 0 || until === 1;
  // Nothing left to look ahead to. A later booking or plan (the flight home) keeps the trip going.
  const over = !!trip.startDate && tripEnd(trip) < todayStr() && !upcoming().length;
  return { top: () => [kidDevice() ? null : reviewCard(trip), leaving ? sweepCard(trip) : null, homeDay(trip) && !kidDevice() ? homeCard(trip) : null, gnomeCard(trip), over ? null : [placesCard(trip), weatherCard(trip)], packingCard(trip), over ? null : [todoCard(trip), upNextCard(trip)], pinnedNotesCard(trip)] };
}

/* ---------- going home ---------- */
// On the last day, everyone repacks: uncheck what was packed so nothing stays
// behind. To-dos and food (eaten by now) are left alone.
const homeDay = (t) => !!t.startDate && tripEnd(t) === todayStr() && t.startDate < todayStr() && !t.homeAt;
// The ••• menu offers it from the evening before (and on trips without dates), or while
// something is still ahead after the end date.
export const canPackForHome = (t) => !t.startDate || (t.startDate <= todayStr() && (todayStr() <= tripEnd(t) ? daysBetween(todayStr(), tripEnd(t)) <= 1 : upcoming().length > 0));
export function packForHome(trip) {
  const es = S.t.entries.filter((e) => e.status === 'packed' && !isTodo(e) && lc(e.category) !== 'food & water');
  if (!es.length) { toast('Nothing is checked off yet.'); return; }
  if (!confirm(`Uncheck ${es.length} packed item${es.length > 1 ? 's' : ''} so everyone repacks for the trip home? To-dos and food stay as they are.`)) return;
  st().updateMany(tp('entries'), es.map((e) => ({ id: e.id, data: { status: 'pack', checkedBy: null, checkedAt: null } })));
  st().update(`trips/${trip.id}`, { homeAt: Date.now() });
  toast('Repack for home: check things off as they go back in the bags.');
  location.hash = `#/trip/${trip.id}/pack`;
}
function homeCard(trip) {
  return h('section', { class: 'card sweep-card' },
    h('div', { class: 'sweep-head' }, icon('home', 'sweep-ic'),
      h('div', {}, h('strong', { text: 'Heading home today?' }),
        h('span', { class: 'muted', text: 'Uncheck the list so everyone repacks, and nothing gets left behind.' }))),
    h('div', { class: 'btn-row' },
      btn('Pack for home', () => packForHome(trip), 'primary', 'backpack'),
      btn('Not needed', () => st().update(`trips/${trip.id}`, { homeAt: Date.now() }), 'small')));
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
    track('review_done');
    setTimeout(enjoyPrompt, 900);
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
  const part = (when, label, hint) => {
    const list = todos.filter((e) => todoWhen(e) === when);
    return list.length ? [h('h4', { class: 'todo-when' }, label, h('span', { class: 'muted', text: hint })), h('div', { class: 'list' }, list.map((e) => entryRow(trip, e, bagName)))] : null;
  };
  return h('section', { class: 'card todo-card' },
    cardHead('check', 'Before you leave', todos.length ? h('span', { class: 'card-sub', text: `${done}/${todos.length} done` }) : null),
    todos.length ? [part('early', 'Weeks before', ' · book and arrange'), part('day', 'Day you leave', ' · on the way out')]
      : h('p', { class: 'muted', text: 'Things to book ahead and jobs for the day you go: hold the mail, lock up, charge everything.' }),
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

const sweepRank = (e) => (!isTodo(e) ? 2 : todoWhen(e) === 'early' ? 0 : 1);
function sweepSheet(trip) {
  const done = new Set();
  const listEl = h('div', { class: 'sweep-list' });
  const rows = () => {
    const left = S.t.entries.filter((e) => e.status !== 'packed' || done.has(e.id))
      .sort((a, b) => sweepRank(a) - sweepRank(b) || personIndex(a.person) - personIndex(b.person) || a.name.localeCompare(b.name));
    if (!left.length) return [h('p', { class: 'empty', text: 'Nothing left. Lock the door and go!' })];
    const out = [];
    let section = null;
    for (const e of left) {
      const sec = ['Not done yet', 'On the way out', 'Still to pack'][sweepRank(e)];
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
    [btn('Done', () => { close(); if (!S.t.entries.some((e) => e.status !== 'packed')) setTimeout(enjoyPrompt, 500); }, 'primary')]);
}

function weatherCard(trip) {
  if (!trip.place) {
    if (!trip.destination || kidDevice()) return null;
    return h('section', { class: 'card' }, cardHead('sun', 'Weather'),
      h('p', { class: 'muted', text: 'Pick the exact place to see the forecast.' }),
      btn('Set weather location', () => editTripSheet(trip), 'small', 'pin'));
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
const REMIND_KEY = K.remindGone;
const remindGone = () => { try { return JSON.parse(pref.get(REMIND_KEY) || '{}'); } catch { return {}; } };
const EARLY_KEY = K.earlyGone;
export function reminderBanners(trips) {
  const today = todayStr();
  const gone = remindGone();
  let earlyGone = {};
  try { earlyGone = JSON.parse(pref.get(EARLY_KEY) || '{}'); } catch { /* ignore */ }
  const early = trips.map((t) => {
    if (!t.startDate || !(t.stats?.early > 0) || earlyGone[t.id]) return null;
    const days = daysBetween(today, t.startDate);
    if (days <= 3 || days > 21) return null;
    const n = t.stats.early;
    return h('div', { class: 'banner remind early' }, icon('calendar'),
      h('a', { class: 'remind-main', href: `#/trip/${t.id}` }, h('strong', { text: `${t.name} is in ${days} days` }),
        h('span', { text: `${n} thing${n > 1 ? 's' : ''} to book or arrange before you go.` })),
      iconBtn('x', 'Dismiss reminder', () => { earlyGone[t.id] = 1; pref.set(EARLY_KEY, JSON.stringify(earlyGone)); render(); }, 'small'));
  });
  return [...early, ...trips.map((t) => {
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
        all[key] = 1; pref.set(REMIND_KEY, JSON.stringify(all)); render();
      }, 'small'));
  })].filter(Boolean);
}

// An .ics file with the trip as an all-day event and two packing alarms.
export function addToCalendar(trip) {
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
const WX_KEY = K.wxGone;
const wxDismissed = (id) => { try { return JSON.parse(pref.get(WX_KEY) || '{}')[id] || []; } catch { return []; } };
function dismissWx(id, key) {
  let all = {}; try { all = JSON.parse(pref.get(WX_KEY) || '{}'); } catch {}
  all[id] = [...new Set([...(all[id] || []), key])];
  pref.set(WX_KEY, JSON.stringify(all));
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

export function forecastFor(trip, date) {
  if (!trip.place) return null;
  return getForecast(trip.place, render).days.find((d) => d.date === date) || null;
}

function packingCard(trip) {
  if (!S.t.loaded.entries) return null;
  const E = packables();
  const total = E.length;
  const packed = E.filter((e) => e.status === 'packed').length;
  const buy = E.filter((e) => e.status === 'buy').length;
  const persons = [...new Set(E.map((e) => e.person))].sort((a, b) => personIndex(a) - personIndex(b) || a.localeCompare(b));
  // The route strip above already shows the count, and a crew race has everyone's bars.
  const strip = routeState(trip);
  const bars = !oneTraveler(trip) && !(strip && !strip.count);
  if (strip?.count && !bars && !buy) return null;
  return h('section', { class: 'card packing-card' },
    cardHead('backpack', 'Packing', buy ? h('span', { class: 'buy-pill', text: `${buy} to buy` }) : null),
    strip?.count ? null : h('div', { class: 'pack-summary' },
      ring(total ? packed / total : 0, 84, 8),
      h('div', {},
        h('div', { class: 'big-num', text: `${packed} / ${total}` }),
        h('div', { class: 'muted', text: 'items packed' }))),
    !bars ? null : h('div', { class: 'person-bars' }, persons.map((p) => {
      const pe = E.filter((e) => e.person === p);
      const pk = pe.filter((e) => e.status === 'packed').length;
      return h('button', { type: 'button', class: 'pbar', onclick: () => { S.f.people = listOf(p); location.hash = `#/trip/${trip.id}/pack`; } },
        h('span', { class: 'avatar sm', text: p === 'Shared' ? '★' : initials(p) }),
        h('span', { class: 'pbar-name', text: p }),
        h('span', { class: 'pbar-track' }, h('span', { class: 'pbar-fill', style: `width:${pe.length ? (pk / pe.length) * 100 : 0}%` })),
        h('span', { class: 'pbar-num', text: `${pk}/${pe.length}` }));
    })));
}

export function tripEvents() {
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

export function eventRow(e, showDay) {
  const when = !e.at ? '' : showDay ? fmtWhen(e.at) : e.at.length > 10 ? fmtTime(e.at.slice(11)) : 'All day';
  return h('div', { class: 'tl-row', role: 'button', tabindex: '0', onclick: e.open, onkeydown: (k) => { if (k.key === 'Enter') e.open(); } },
    h('span', { class: 'tl-dot', style: `--c:${e.color}` }, icon(e.icon)),
    h('span', { class: 'tl-main' }, h('span', { class: 'tl-title', text: e.title }),
      e.sub ? h('span', { class: 'meta', text: e.sub }) : null,
      e.addr ? addrButton(e.addr, e.title) : null),
    when ? h('span', { class: 'tl-time', text: when }) : null);
}

// Text with phone numbers, emails and web links made tappable.
export function linkify(text) {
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

export const telHref = (p) => 'tel:' + p.replace(/[^\d+]/g, '');
export const contactLinks = (b) => (b.phone || b.email) ? h('div', { class: 'contact-links' },
  b.phone ? h('a', { class: 'contact-link', href: telHref(b.phone), onclick: (ev) => ev.stopPropagation() }, icon('phone'), b.phone) : null,
  b.email ? h('a', { class: 'contact-link', href: 'mailto:' + b.email, onclick: (ev) => ev.stopPropagation() }, icon('mail'), b.email) : null) : null;

function upcoming() {
  const now = new Date();
  const nowStr = todayStr() + 'T' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  return tripEvents().filter((e) => (e.at.length === 10 ? e.at >= todayStr() : e.at >= nowStr));
}

function upNextCard(trip) {
  const next = upcoming().slice(0, 4);
  if (!next.length) return null; // the Plans tab is where they're added
  return h('section', { class: 'card' },
    cardHead('clock', 'Up next', h('a', { class: 'card-link', href: `#/trip/${trip.id}/plan`, text: 'All plans' })),
    h('div', { class: 'tl' }, next.map((e) => eventRow(e, true))));
}

function pinnedNotesCard(trip) {
  const pinned = S.t.notes.filter((n) => n.pinned);
  if (!pinned.length) return null;
  return h('section', { class: 'card' },
    cardHead('note', 'Key info', h('a', { class: 'card-link', href: `#/trip/${trip.id}/notes`, text: 'All notes' })),
    pinned.map((n) => h('button', { type: 'button', class: 'note-mini', onclick: () => noteSheet(n) },
      h('strong', { text: n.title || 'Note' }), h('span', { class: 'note-body', text: n.body || '' }))));
}
