// Trip-level sheets: the trip menu, sharing and joining, New trip and Edit trip,
// syncing with the Library and saving templates.
import {
  S, ctx, render, emptyTrip, h, lc, toast, sameFirstName, myCrewName, unlinked, kidDevice, friendlyError, copyText, people, kindOf, KINDS, kindInput, isPet, humans, catIndex, personIndex, myName, initials,
  btn, iconBtn, field, selectEl, textInput, textArea, chipRow, filterChips, chipPicker, segmented, openSheet, menuSheet, ring, shareLink, inviteUrl,
  todayStr, addDays, daysBetween, fmtDay, fmtRange, fmtTime, fmtWhen, countdown, uid, bar, fab,
  TODO_CAT, isTodo, todoWhen, WHEN_OPTS, packCategories,
} from './ui.js';
import { icon, categoryIcon, catColor, tripTheme, typeTheme, bookingType, BOOKING_TYPES, BAG_ICONS, bagIcon } from './icons.js';
import { getForecast, geocode, wxInfo } from './weather.js';
import { track } from './telemetry.js';
import { enjoyPrompt } from './feedback.js';
import { categoriesSheet } from './categories.js';
import { STARTER_ITEMS } from './starter-data.js';
import { gnomeCard, onCheck, claimButton, gameSheet } from './game.js';
import { inviteText } from './install.js';

import { addToCalendar, canPackForHome, entriesFromLibrary, entry, isJustMe, isOwner, isShared, myPeople, ownedBag, packForHome, removeTripDeep, rescaleEntries, savePetItems, scaleForTrip, scopePicker, st, tp, travelerPicker } from './trip.js';
import { bagsSheet, choiceChips, listOf } from './pack.js';
import { checkSheet, convertTemplate, entriesFromTemplate, sharedBags, templateEntries, templateForTrip, typedTemplate, updateTemplateFromTrip } from './templates.js';

/* ================= trip-level sheets ================= */
export function tripMenu(trip) {
  // A kid's device only gets the harmless options.
  if (kidDevice()) {
    menuSheet(trip.name, [['Game', () => gameSheet(trip), false, 'star'], ['Add to calendar', () => addToCalendar(trip), false, 'calendar']]);
    return;
  }
  menuSheet(trip.name, [
    ['Edit trip details', () => editTripSheet(trip), false, 'edit'],
    [isJustMe(trip) ? 'Invite people' : 'Share with another crew', () => shareTripSheet(trip), false, 'people'],
    unlinked(trip) ? ['Which traveler are you?', () => joinTripSheet(trip.id), false, 'star'] : null,
    ['Game', () => gameSheet(trip), false, 'star'],
    ['Save as template', () => templateMenu(trip), false, 'layers'],
    ['Add to calendar', () => addToCalendar(trip), false, 'calendar'],
    ['Print or send the list', () => menuSheet('Print or send the list', [
      ['Send as text', () => shareListText(trip), false, 'note'],
      ['Print', () => printList(trip), false, 'doc']]), false, 'doc'],
    canPackForHome(trip) ? ['Pack for home', () => packForHome(trip), false, 'home'] : null,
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

// A trip made from a template can update that one instead of adding another.
function templateMenu(trip) {
  const t = templateForTrip(trip);
  if (!t) { saveTemplateSheet(trip); return; }
  menuSheet('Save as template', [
    [`Update “${t.name}”`, () => updateTemplateFromTrip(trip, S.t.entries), false, 'layers'],
    ['Save as a new template', () => saveTemplateSheet(trip), false, 'plus']]);
}

/* ================= share or print the list ================= */
// For someone without the app: by person (Shared first), then category.
function listByPerson() {
  const es = S.t.entries;
  const todos = es.filter(isTodo);
  const by = new Map();
  for (const e of es.filter((x) => !isTodo(x)).sort((a, b) => personIndex(a.person) - personIndex(b.person) || catIndex(a.category) - catIndex(b.category) || a.name.localeCompare(b.name))) {
    if (!by.has(e.person)) by.set(e.person, new Map());
    const cats = by.get(e.person);
    if (!cats.has(e.category)) cats.set(e.category, []);
    cats.get(e.category).push(e);
  }
  const people = [...by.keys()].sort((a, b) => (b === 'Shared') - (a === 'Shared') || personIndex(a) - personIndex(b));
  return { todos, people: people.map((p) => ({ person: p, cats: [...by.get(p)].map(([cat, items]) => ({ cat, items })) })) };
}
const itemLabel = (e) => e.name + (e.qty ? ` (${e.qty})` : '');
const tripLine = (trip) => [trip.startDate ? fmtRange(trip.startDate, trip.endDate) : '', trip.destination || ''].filter(Boolean).join(' · ');
export function listText(trip) {
  const { todos, people: groups } = listByPerson();
  const box = (e) => (e.status === 'packed' ? '☑' : '☐');
  const out = [trip.name, tripLine(trip)].filter(Boolean);
  if (todos.length) out.push('', 'BEFORE YOU LEAVE', ...todos.map((e) => `${box(e)} ${itemLabel(e)}`));
  for (const g of groups) {
    out.push('', g.person.toUpperCase());
    for (const c of g.cats) out.push(`${c.cat}:`, ...c.items.map((e) => `${box(e)} ${itemLabel(e)}`));
  }
  out.push('', 'Made with PackTogether');
  return out.join('\n');
}
async function shareListText(trip) {
  const text = listText(trip);
  if (navigator.share) {
    try { await navigator.share({ title: trip.name, text }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  copyText(text, 'List copied');
}
// Print: a plain page laid over the app only while printing.
export function printList(trip) {
  const { todos, people: groups } = listByPerson();
  const box = (e) => h('span', { class: 'pbox' + (e.status === 'packed' ? ' on' : '') });
  const items = (list) => h('ul', {}, list.map((e) => h('li', {}, box(e), itemLabel(e))));
  const page = h('div', { class: 'print-page' },
    h('h1', { text: trip.name }), tripLine(trip) ? h('p', { class: 'print-sub', text: tripLine(trip) }) : null,
    todos.length ? h('section', {}, h('h2', { text: 'Before you leave' }), items(todos)) : null,
    groups.map((g) => h('section', {}, h('h2', { text: g.person }), g.cats.map((c) => h('div', { class: 'print-cat' }, h('h3', { text: c.cat }), items(c.items))))),
    h('p', { class: 'print-sub', text: 'Made with PackTogether' }));
  document.querySelector('.print-page')?.remove();
  document.body.append(page);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); page.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}

/* ================= sharing ================= */
// Makes a trip invite and opens the share sheet. personal: only the person who
// opens it joins; otherwise their whole crew does.
async function sendTripInvite(trip, personal, message) {
  const myKey = (trip.households || []).includes(st().hid) ? st().hid : st().me;
  if (!trip.familyNames?.[myKey]) st().update(`trips/${trip.id}`, { [`familyNames.${myKey}`]: myKey === st().me ? S.user.name : S.household?.name || 'Your crew' });
  const code = await st().createInvite({ type: 'trip', tripId: trip.id, tripName: trip.name, personal });
  track('invite_send');
  return shareLink(inviteUrl(code), inviteText(message));
}
export function shareTripSheet(trip) {
  if (st().mode !== 'firebase') { toast('Sharing needs an account. See SETUP.md.'); return; }
  const families = Object.entries(trip.familyNames || {});
  const solo = isJustMe(trip);
  const status = h('p', { class: 'hint' });
  const invite = async () => {
    status.textContent = 'Creating link…';
    try {
      await sendTripInvite(trip, solo, `Join ${solo ? 'my' : 'our'} “${trip.name}” trip on PackTogether`);
      status.textContent = solo ? 'Only the person who opens this link joins. Their crew doesn’t see the trip.' : 'Anyone with this link can join the trip with their crew.';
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

// Shown right after joining someone else's trip: which traveler you are, and who
// else from your crew is going. Anyone the organizer already made a list for
// keeps that list; the others get their items from your own Library.
export function joinTripSheet(tripId) {
  const trip = S.trips.find((t) => t.id === tripId);
  if (!trip) return;
  const me = myCrewName();
  const takenOn = (t) => Object.entries(t.iam || {}).filter(([k]) => k !== st().me).map(([, n]) => n);
  const open = humans(trip.travelers || []).filter((n) => !takenOn(trip).includes(n));
  const others = myPeople().filter((n) => n !== me);
  const which = open.length ? choiceChips([...open.map((n) => [n, n]), ['', 'I’m not listed']], sameFirstName(open, me) ?? null) : null;
  const who = chipPicker(others, []);
  const save = () => {
    let mine = which ? which.getValue() : '';
    if (mine == null) { toast('Pick your name, or “I’m not listed”.'); return; }
    // Without the trip's list we can't tell who already has items.
    if (S.t.id !== tripId || !S.t.loaded.entries) { toast('Still loading the trip’s list. Try again in a second.'); return; }
    // Others may have joined while this was open.
    const now = S.trips.find((t) => t.id === tripId) || trip;
    if (mine && takenOn(now).includes(mine)) { toast(`Someone else just joined as ${mine}. Pick again.`); close(); joinTripSheet(tripId); return; }
    const listed = now.travelers || [];
    // Not listed, but someone else on the trip has your name: "Sam (2)".
    if (!mine) { mine = me; for (let i = 2; listed.includes(mine); i++) mine = `${me} (${i})`; }
    const chosen = who.getValue();
    const has = (p) => S.t.entries.some((e) => e.person === p);
    const need = [me, ...chosen].filter((p) => !has(p === me ? mine : p));
    st().addTravelers(trip.id, [mine, ...chosen], mine);
    const add = scaleForTrip(entriesFromLibrary(trip.tripTypes || [], need)
      .filter((e) => e.person !== 'Shared') // the organizer decides what's shared
      .map((e) => (e.person === me ? { ...e, person: mine } : e)), trip);
    if (add.length) st().addMany(`trips/${trip.id}/entries`, add);
    savePetItems(chosen);
    S.f.people = listOf(mine);
    close();
    render();
    toast(add.length ? `Added ${add.length} items from your Library` : 'Your list is ready');
  };
  const close = openSheet(`Welcome to ${trip.name}`, [
    which ? field('Which traveler are you?', which) : null,
    others.length ? field('Who else from your crew is coming?', who) : null,
    h('p', { class: 'hint', text: 'Anyone who already has a list on this trip keeps it. New people get their items from your own Library.' }),
  ], [btn('Not now', () => close()), btn('Join the list', save, 'primary')]);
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
  // Taking a traveler off deletes their items, so every way in stops here on a kid's device.
  if (kidDevice()) { toast('Ask a grown-up to change the trip.'); return; }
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
  const bags = sharedBags(trip.bags);
  const items = templateEntries(trip, S.t.entries);
  const write = (entries) => {
    const id = st().add('templates', {
      name: name.value.trim() || trip.name, tripTypes: trip.tripTypes || [], createdAt: Date.now(), typed: 1, bags, entries,
    });
    // The trip now remembers it, so its menu can update the template later.
    st().update(`trips/${trip.id}`, { templateId: id });
    close();
    toast('Template saved. Change it any time in the Library.');
  };
  const save = () => (items.some((e) => e.check) ? checkSheet(items, 'Save template', write) : write(items));
  const close = openSheet('Save as template', [
    field('Template name', name),
    h('p', { class: 'hint', text: `Saves ${items.length} items by who needs them (everyone, adults, kids, pets or Shared), not by name, so it works for whoever comes next time.${bags.length ? ` Keeps ${bags.length} shared bag${bags.length > 1 ? 's' : ''}.` : ''}` }),
  ], [btn('Save template', save, 'primary')]);
}

// Right after a crew trip is made: adults on it who aren't in the crew yet get a
// one-tap invite to this trip only. Joining the crew (its Library and every trip)
// is a bigger step, so that invite stays in Settings.
function tripInvitePrompt(tripId, names) {
  if (st().mode !== 'firebase' || st().trial) return;
  const inCrew = [...Object.values(S.household?.members || {}), ...Object.values(S.settings.iam || {})].map(lc);
  const want = humans(names).filter((n) => kindOf(n) !== 'kid' && lc(n) !== lc(myName()) && !inCrew.includes(lc(n)));
  const trip = S.trips.find((t) => t.id === tripId);
  if (!want.length || !trip) return;
  const who = want.length === 1 ? want[0] : `${want.slice(0, -1).join(', ')} and ${want[want.length - 1]}`;
  const many = want.length > 1;
  const close = openSheet(`Pack together with ${who}?`, [
    h('p', { text: `Invite ${many ? 'them' : want[0]} to “${trip.name}” to check off ${many ? 'their own lists on their phones' : 'their own list on their phone'}. They see this trip only.` }),
    h('p', { class: 'hint', text: 'For someone who should see all your trips and the Library, like a partner, use Settings → Invite to crew.' }),
  ], [
    btn('Not now', () => close()),
    btn('Send invite', () => { close(); sendTripInvite(trip, true, `${who}, your packing list for “${trip.name}” is ready on PackTogether.`).catch((ex) => toast(friendlyError(ex))); }, 'primary', 'people'),
  ]);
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
    if (v === 'me' && myPeople().includes(myCrewName())) travelers.setValue([myCrewName()]);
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
    const pt = pastTrip();
    if (t) types.setValue(t.tripTypes || []);
    if (pt?.travelers?.length) travelers.setValue(pt.travelers);
    if (!pt && t) convertTemplate(t, () => setTimeout(upd, 300));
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
  const create = (reviewed) => {
    if (!name.value.trim()) { toast('Give the trip a name.'); name.focus(); return; }
    if (!types.getValue().length) { toast('Pick at least one trip type.'); return; }
    if (!travelers.getValue().length) { toast('Pick at least one traveler.'); return; }
    if (pastTrip() && !pastEntries[pastTrip().id]) { toast('Still loading that trip’s list. Try again in a second.'); return; }
    const t = tpl();
    const who = travelers.getValue();
    const bags = (typedTemplate(t)?.bags || []).map((n) => (typeof n === 'string' ? { id: uid(), name: n } : { id: uid(), name: n.name, icon: n.icon || '', owner: n.owner || '' }));
    for (const b of bags) if (!b.owner) { const p = who.find((x) => lc(b.name) === lc(`${x}'s bag`)); if (p) b.owner = p; }
    const bagMap = Object.fromEntries(bags.map((b) => [b.name, b.id]));
    let entries = scaleForTrip(compute(bagMap).map((e) => (e.bagId ? e : { ...e, bagId: ownedBag(bags, e.person)?.id || null })),
      { startDate: start.value, endDate: end.value || start.value });
    // First press: show the list by category to untick what this trip doesn't need.
    if (!reviewed) { if (entries.length) { reviewListSheet(entries, (skip) => create(skip)); return; } }
    else entries = entries.filter((e) => !reviewed.has(e.category));
    const d = dest.get();
    const id = st().add('trips', {
      name: name.value.trim(), destination: d.destination, place: d.place || null,
      address: d.address,
      startDate: start.value || '', endDate: end.value || start.value || '',
      tripTypes: types.getValue(), travelers: travelers.getValue(), bags, ...(t ? { templateId: t.id } : {}),
      stats: { total: entries.length, packed: 0 }, createdAt: Date.now(),
      // Who made it, so people who join later aren't offered this name as theirs.
      ...(st().me && who.includes(myCrewName()) ? { iam: { [st().me]: myCrewName() } } : {}),
      ...(scope?.getValue() === 'me' ? { justMe: true, familyNames: { [st().me]: S.user.name } } : {}),
    });
    st().addMany(`trips/${id}/entries`, entries);
    if (!t) savePetItems(who);
    if (d.destination && !d.place) autoPlace(id, d.destination);
    closeReview?.();
    close();
    location.hash = '#/trip/' + id;
    track('trip_create');
    if (scope?.getValue() !== 'me') setTimeout(() => tripInvitePrompt(id, travelers.getValue()), 900);
  };
  const close = openSheet('New trip', [
    field('Trip name', name), dest.el,
    h('div', { class: 'two' }, field('Start', start), field('End', end)),
    field('Trip type(s)', types), field('Travelers', travelers), scope,
    field('Build the checklist from', src), preview,
  ], [btn('Next: review list', () => create(), 'primary')]);
}

// After "Next" on New trip: the list by category, each with a tick box, so
// whole categories this trip doesn't need can go before it's made.
let closeReview = null;
function reviewListSheet(entries, onCreate) {
  const skip = new Set();
  const cats = [...new Set(entries.map((e) => e.category))].sort((a, b) => catIndex(a) - catIndex(b));
  const summary = h('p', { class: 'hint strong review-sum' });
  const upd = () => {
    const keep = entries.filter((e) => !skip.has(e.category));
    const by = {};
    for (const e of keep) if (!isTodo(e)) by[e.person] = (by[e.person] || 0) + 1;
    const td = keep.filter(isTodo).length;
    const parts = Object.entries(by).sort(([a], [b]) => (a === 'Shared') - (b === 'Shared') || personIndex(a) - personIndex(b)).map(([p, n]) => `${p} ${n}`);
    summary.textContent = `${keep.length - td} items${td ? ` and ${td} to-do${td > 1 ? 's' : ''}` : ''}${parts.length ? ': ' + parts.join(' · ') : ''}`;
  };
  const rows = cats.map((c) => {
    const es = entries.filter((e) => e.category === c);
    const names = [...new Set(es.map((e) => e.name))];
    const box = h('input', { type: 'checkbox', checked: true, onchange: () => { if (box.checked) skip.delete(c); else skip.add(c); row.classList.toggle('off', !box.checked); upd(); } });
    const row = h('label', { class: 'review-row' }, box,
      h('span', { class: 'cat-ic', style: `--c:${catColor(c)}` }, icon(categoryIcon(c))),
      h('span', { class: 'review-main' },
        h('strong', { text: c }),
        h('span', { class: 'muted small', text: names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '') })),
      h('span', { class: 'review-n', text: String(names.length) }));
    return row;
  });
  upd();
  closeReview = openSheet('Review list', [
    h('p', { class: 'hint', text: 'Untick anything this trip doesn’t need. You can still add or remove single items once the trip is made.' }),
    h('div', { class: 'review-list' }, rows),
    summary,
  ], [btn('Back', () => closeReview(), ''), btn('Create trip', () => onCreate(skip), 'primary')]);
}
