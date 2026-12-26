// The Pack tab: rows, filters, quick add, editing entries and bags.
import {
  S, ctx, render, emptyTrip, h, lc, toast, kidDevice, friendlyError, copyText, people, kindOf, KINDS, kindInput, isPet, humans, catIndex, personIndex, myName, initials,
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

import { bagIconFor, entry, groupBy, oneTraveler, ownedBag, packables, st, tp } from './trip.js';

/* ---------- pack ---------- */
// The Pack tab opens on "My list" (you + Shared) the first time a trip is
// opened in this session; after that your chosen filter stays.
const packOpened = new Set();
function openOnMyList(trip) {
  // A trip for one has nothing to pick yet; if someone joins, it opens on your list then.
  if (packOpened.has(trip.id) || !S.t.loaded.entries || oneTraveler(trip)) return;
  packOpened.add(trip.id);
  const me = myName();
  if (!S.f.people.length && me && (trip.travelers || []).includes(me)) S.f.people = [me, 'Shared'];
}

// A person's list is their own items plus Shared (tap Shared to leave it out).
export const listOf = (p) => (p === 'Shared' ? [p] : [p, 'Shared']);

// Who a new item starts out for, from the list on screen: null when that
// doesn't settle it (Everyone, several people, or your own list).
function newItemFor() {
  const ps = S.f.people;
  if (ps.length === 1) return ps[0];
  const named = ps.filter((p) => p !== 'Shared');
  return named.length === 1 && named[0] !== myName() ? named[0] : null;
}

// Packed items tuck into a closed "Packed" row at the bottom of their section.
// Remembers which ones you opened (trip + grouping + section) until the app closes.
const packedOpen = new Set();
// Ids of the items behind closed Packed rows right now, so bulk actions leave them alone.
const tucked = new Set();

export function packTab(trip) {
  openOnMyList(trip);
  const f = S.f;
  const all = packables();
  const personOpts = [...new Set([...all.map((e) => e.person), ...(trip.travelers || [])])].sort((a, b) => personIndex(a) - personIndex(b) || a.localeCompare(b));
  // One traveler: everything is one list.
  const single = S.t.loaded.entries && oneTraveler(trip);
  if (single) f.people = [];
  const group = groupBy(trip);
  // Shared has no button on a trip without Shared items. If nobody left in the
  // filter has a button, go back to Everyone rather than an empty list.
  if (S.t.loaded.entries && !f.people.some((p) => personOpts.includes(p))) f.people = [];
  // Fixed for this draw: if a live update resets the filter while the Filter sheet is
  // open, its bulk actions must not widen to everyone's items.
  const who = f.people;
  const bags = trip.bags || [];
  const bagName = (id) => bags.find((b) => b.id === id)?.name;
  const q = lc(f.q);
  const match = (e, skip) =>
    (skip === 'person' || !who.length || who.includes(e.person)) &&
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
  const whose = !f.people.length ? '' : mineOnly.length === 1 && mineOnly[0] === myName() ? 'Your list' : mineOnly.length === 1 ? `${mineOnly[0]}’s list` : '';

  const catOpts = [...new Set(all.map((e) => e.category))].sort((a, b) => catIndex(a) - catIndex(b) || a.localeCompare(b));

  const NOBAG = 'No bag yet';
  const keyOf = (e) => (group === 'person' ? e.person : group === 'bag' ? bagName(e.bagId) || NOBAG : e.category || 'Other');
  const order = (k) => (group === 'person' ? personIndex(k) : group === 'bag' ? (k === NOBAG ? 999 : bags.findIndex((b) => b.name === k)) : catIndex(k));
  const groups = new Map();
  for (const e of shown) { const k = keyOf(e); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
  const names = [...groups.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  const rank = { buy: 0, pack: 1, packed: 2 };

  // Same item for several people (e.g. "Lift tickets" x4) shows as one row
  // with a check chip per person, unless the list is grouped by person or
  // narrowed to one person.
  const merge = group !== 'person' && f.people.length !== 1;
  // Returns the section's rows, split into still to pack and packed. A row for
  // several people counts as packed once everyone's is.
  const rowsFor = (list) => {
    const out = { open: [], packed: [], ids: [] };
    const add = (status, row, es) => {
      (status === 'packed' ? out.packed : out.open).push(row);
      if (status === 'packed') out.ids.push(...es.map((e) => e.id));
    };
    if (!merge) { list.forEach((e) => add(e.status, entryRow(trip, e, bagName), [e])); return out; }
    const clusters = new Map();
    for (const e of list) { const k = lc(e.name) + '|' + e.category; if (!clusters.has(k)) clusters.set(k, []); clusters.get(k).push(e); }
    const st8 = (es) => (es.every((e) => e.status === 'packed') ? 'packed' : es.some((e) => e.status === 'buy') ? 'buy' : 'pack');
    [...clusters.values()]
      .sort((a, b) => rank[st8(a)] - rank[st8(b)] || a[0].name.localeCompare(b[0].name))
      .forEach((es) => add(st8(es), es.length === 1 ? entryRow(trip, es[0], bagName) : mergedRow(trip, es.sort((a, b) => personIndex(a.person) - personIndex(b.person)), bagName), es));
    return out;
  };
  // Searching, or choosing Packed in the Filter, shows packed rows right in the list.
  const tuck = !q && f.status !== 'packed';
  const sectionRows = (g, list) => {
    const rows = rowsFor(list);
    if (!tuck || !rows.packed.length) return [...rows.open, ...rows.packed];
    const key = `${trip.id}|${group}|${g}`;
    const isOpen = packedOpen.has(key);
    if (!isOpen) rows.ids.forEach((id) => tucked.add(id));
    const toggle = () => { if (isOpen) packedOpen.delete(key); else packedOpen.add(key); render(); };
    return [...rows.open,
      h('button', { type: 'button', class: 'packed-toggle', 'aria-expanded': String(isOpen), 'aria-label': `Packed in ${g}: ${rows.packed.length}`, onclick: toggle },
        icon('check'), h('span', { text: `Packed · ${rows.packed.length}` }), icon('down', 'chev')),
      ...(isOpen ? rows.packed : [])];
  };
  const activeFilters = (f.cats.length ? 1 : 0) + (f.status !== 'all' ? 1 : 0);
  const searching = f.searchOpen || !!f.q;
  const toggleSearch = () => {
    if (searching) { f.searchOpen = false; f.q = ''; } else f.searchOpen = true;
    render();
  };

  const groupBadge = (g) => {
    if (group === 'person') return h('span', { class: 'avatar sm', text: g === 'Shared' ? '★' : initials(g) });
    if (group === 'bag') return h('span', { class: 'cat-ic', style: '--c:var(--rust)' }, icon(g === NOBAG ? 'x' : bagIcon(bags.find((b) => b.name === g))));
    return h('span', { class: 'cat-ic', style: `--c:${catColor(g)}` }, icon(categoryIcon(g)));
  };

  return {
    // The search box sits between the progress strip and the list while open.
    ...(searching ? { key: `trip-${trip.id}-pack-search`, search: { id: 'pack-search', placeholder: 'Search this trip', value: f.q, autofocus: true, onInput: (v) => { S.f.q = v; } } } : {}),
    top: () => [h('div', { class: 'pack-strip' },
      h('div', { class: 'pack-strip-text' }, h('strong', { text: `${packed} of ${viewed.length} packed` }),
        whose || toBuy ? h('span', { class: 'muted', text: [whose, toBuy ? `${toBuy} still to buy` : ''].filter(Boolean).join(' · ') }) : null),
      h('button', { type: 'button', class: 'chip search-btn' + (searching ? ' on' : ''), 'aria-label': searching ? 'Close search' : 'Search', 'aria-pressed': String(searching), onclick: toggleSearch }, icon(searching ? 'x' : 'search')),
      h('button', { type: 'button', class: 'chip filter-btn' + (activeFilters ? ' on' : ''), onclick: () => packFilterSheet(trip, catOpts, () => all.filter((e) => match(e))) },
        icon('filter'), activeFilters ? `Filter · ${activeFilters}` : 'Filter'))],
    bottom: () => (tucked.clear(), [
      single ? null : h('div', { class: 'pack-filter-row' },
        filterChips('Person', 'Everyone', personOpts.map((p) => [p, p, count((e) => e.person === p, 'person')]), f.people, (v) => { f.people = !f.people.length && v.length === 1 ? listOf(v[0]) : v; })),
      !S.t.loaded.entries ? h('p', { class: 'empty', text: 'Loading…' })
        : !shown.length ? h('p', { class: 'empty', text: all.length ? 'Nothing matches these filters.' : 'No items yet. Tap + to add some.' })
        : names.map((g) => {
          const list = groups.get(g).sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name) || personIndex(a.person) - personIndex(b.person));
          const done = list.filter((e) => e.status === 'packed').length;
          return h('section', { class: 'group' },
            h('h3', { class: 'group-head' }, groupBadge(g), h('span', { class: 'group-name', text: g }), h('span', { class: 'group-count', text: `${done}/${list.length}` }),
              iconBtn('plus', `Add to ${g}`, () => quickAddSheet(trip, group, g, g === NOBAG ? null : bags.find((b) => b.name === g)?.id || null, groups.get(g)), 'small add-here')),
            h('div', { class: 'list' }, sectionRows(g, list)));
        }),
      fab('Add item', () => addEntrySheet(trip)),
    ]),
  };
}

// Everything but the person chips and search lives here: categories, status,
// grouping, bags and the bulk actions. Changes apply live behind the sheet.
function packFilterSheet(trip, catOpts, shownNow) {
  const f = S.f;
  const cats = chipPicker(catOpts, f.cats, () => { S.f.cats = cats.getValue(); render(); }, categoryIcon);
  const status = segmented([['all', 'All'], ['pack', 'To pack'], ['buy', 'To buy'], ['packed', 'Packed']], f.status, (v) => { S.f.status = v; render(); });
  const group = segmented([['category', 'Category'], oneTraveler(trip) ? null : ['person', 'Person'], ['bag', 'Bag']].filter(Boolean), groupBy(trip), (v) => { S.f.group = v; render(); });
  const clear = () => {
    Object.assign(S.f, { cats: [], status: 'all' });
    close();
    render();
  };
  const close = openSheet('Filter', [
    field('Categories', catOpts.length ? cats : h('p', { class: 'hint', text: 'No items yet.' })),
    field('Show', status),
    field('Group by', group),
    kidDevice() ? null : h('div', { class: 'btn-row' },
      btn('Manage bags', () => { close(); bagsSheet(trip); }, 'small', 'bag'),
      btn('Actions for shown items', () => { close(); bulkMenu(trip, shownNow()); }, 'small', 'more')),
  ], [btn('Clear filters', clear), btn('Done', () => close(), 'primary')]);
}

// Pack or unpack one entry (also from the per-person chips on merged rows).
export function setPacked(trip, e, on) {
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
  const pickToEdit = () => { if (!kidDevice()) editItemSheet(trip, first); };
  return h('div', { class: 'item merged' + (allPacked ? ' packed' : '') },
    h('button', { type: 'button', class: 'check' + (allPacked ? ' on' : ''), role: 'checkbox', 'aria-checked': String(allPacked), 'aria-label': `${first.name} for everyone (${done} of ${es.length} packed)`, onclick: toggleAll },
      h('span', { class: 'box' }, allPacked ? icon('check') : null), h('span', { class: 'check-all', text: 'All', 'aria-hidden': 'true' })),
    // Anywhere on the row except a person chip opens the editor.
    h('div', { class: 'item-main', onclick: (ev) => { if (!ev.target.closest('.pchip')) pickToEdit(); } },
      h('button', { type: 'button', class: 'item-name-btn' },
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
export function choiceChips(options, value) {
  let cur = value;
  // Buttons stay in place and only their state changes (see chipPicker): a
  // rebuilt button is no longer inside the field's <label>, so the label
  // passes the click on to its first chip and the pick snaps back to Shared.
  const wrap = h('div', { class: 'chip-row wrap' }, options.map(([v, label]) =>
    h('button', { type: 'button', class: 'chip', 'data-value': v, onclick: () => { cur = v; sync(); } }, label)));
  const sync = () => wrap.querySelectorAll('.chip').forEach((b) => {
    const on = b.dataset.value === cur;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  sync();
  wrap.getValue = () => cur;
  return wrap;
}

// Fast add straight into one section: only a name, plus whichever detail the
// section doesn't already decide. Enter adds and keeps the keyboard up.
export function quickAddSheet(trip, kind, label, bagId, sectionEntries) {
  const travelers = trip.travelers || [];
  const name = textInput('', 'Item name');
  name.setAttribute('enterkeyhint', 'done');
  const added = h('div', { class: 'qa-added' });
  let whoPick = null;
  if (kind !== 'person') {
    const perPerson = sectionEntries.filter((e) => e.person !== 'Shared').length;
    const guess = newItemFor() || (perPerson > sectionEntries.length / 2 && travelers.length > 1 ? '__each' : 'Shared');
    whoPick = choiceChips([['Shared', 'Shared'], ...(travelers.length > 1 ? [['__each', 'Each traveler']] : []), ...travelers.map((p) => [p, p])], guess);
  }
  let catSel = null;
  if (kind !== 'category') {
    const counts = {};
    sectionEntries.forEach((e) => { counts[e.category] = (counts[e.category] || 0) + 1; });
    const common = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    catSel = selectEl(categoryOptions(), S.f.cats.length === 1 ? S.f.cats[0] : common || packCategories()[0] || 'Other');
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

export function entryRow(trip, e, bagName) {
  const path = `${tp('entries')}/${e.id}`;
  const isPacked = e.status === 'packed';
  const g = groupBy(trip);
  // On a trip for one, only a to-do someone else is doing needs a name.
  const alone = oneTraveler(trip) && (e.person === 'Shared' || !isTodo(e) || (trip.travelers || []).includes(e.person));
  const solo = S.f.people.filter((p) => p !== 'Shared');
  const meta = [
    g === 'person' ? e.category : alone ? null : solo.length === 1 && e.person === solo[0] ? null : e.person,
    g !== 'bag' && bagName(e.bagId) ? '▸ ' + bagName(e.bagId) : null,
    e.notes,
    isPacked && e.checkedBy ? 'packed by ' + e.checkedBy : null,
  ].filter(Boolean).join(' · ');
  const toggle = () => setPacked(trip, e, !isPacked);
  return h('div', { class: 'item' + (isPacked ? ' packed' : '') },
    h('button', { type: 'button', class: 'check' + (isPacked ? ' on' : ''), role: 'checkbox', 'aria-checked': String(isPacked), 'aria-label': `${e.name} for ${e.person}`, onclick: toggle },
      h('span', { class: 'box' }, isPacked ? icon('check') : null)),
    // On a kid's device the row checks the item off: editing and deleting are for grown-ups.
    h('button', { type: 'button', class: 'item-main', onclick: () => (kidDevice() ? toggle() : editItemSheet(trip, e)) },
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
  const cat = selectEl(categoryOptions(), S.f.cats.length === 1 ? S.f.cats[0] : (packCategories()[0] || 'Other'));
  const person = selectEl(personOptions(trip, { includeEach: true }), newItemFor() || 'Shared');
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
    kidDevice() ? null : h('label', { class: 'check-line' }, toLib, h('span', { text: `Also save to Library for ${(trip.tripTypes || []).join(', ') || 'this trip type'}` })),
  ], [btn('Add & next', () => save(true)), btn('Add', () => save(false), 'primary')]);
  setTimeout(() => name.focus(), 250);
}

// "When" picker shown only while the category is the to-do one. value() is
// the todo field to save: 'early', 'day' or null for a packing item.
export function whenField(catSelect, initial) {
  const seg = segmented(WHEN_OPTS, initial);
  const el = field('When', seg, 'Weeks before shows up as a nudge while there’s time to book. Day you leave is in the last sweep.');
  const sync = () => { el.style.display = lc(catSelect.value) === lc(TODO_CAT) ? '' : 'none'; };
  catSelect.addEventListener('change', sync);
  sync();
  return { el, value: () => (lc(catSelect.value) === lc(TODO_CAT) ? seg.getValue() : null) };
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
  const when = whenField(cat, isTodo(e) ? todoWhen(e) : 'day');
  const save = () => {
    const s = status.getValue();
    const data = { name: name.value.trim() || e.name, category: cat.value, person: person.value, bagId: bag.value || null, qty: qty.value.trim(), notes: notes.value.trim(), status: s, todo: when.value() };
    if (s === 'packed' && e.status !== 'packed') Object.assign(data, { checkedBy: myName(), checkedAt: Date.now() });
    if (s !== 'packed') Object.assign(data, { checkedBy: null, checkedAt: null });
    st().update(path, data);
    close();
  };
  const del = () => { st().remove(path); close(); toast(`Removed ${e.name}`); };
  const close = openSheet('Edit item', [
    field('Item', name),
    h('div', { class: 'two' }, field('Category', cat), field('For', person)),
    when.el,
    h('div', { class: 'two' }, field('Quantity', qty), field('Bag', bag)),
    field('Notes', notes), field('Status', status),
    e.checkedBy && e.status === 'packed' ? h('p', { class: 'hint', text: `Packed by ${e.checkedBy}` }) : null,
  ], [btn('Delete', del, 'danger'), btn('Save', save, 'primary')]);
}

// Every copy of an item on this trip (same name and category), whichever
// person filter is showing, so "Who needs it" never makes a duplicate.
const copiesOf = (e) => S.t.entries.filter((x) => lc(x.name) === lc(e.name) && x.category === e.category);
function editItemSheet(trip, e) {
  const es = copiesOf(e);
  editGroupSheet(trip, es.length ? es : [e]);
}

// Edit an item for everyone who has it: name, category, timing, quantity and
// notes change on every copy; the "Who needs it" chips add or remove copies
// (Shared → each person, or back). With one copy, bag and status are here too;
// with several, one person's copy is a link away.
function editGroupSheet(trip, es) {
  const first = es[0];
  const solo = es.length === 1;
  const bag = solo ? selectEl(bagOptions(trip), first.bagId || '') : null;
  const status = solo ? segmented([['pack', 'To pack'], ['buy', 'To buy'], ['packed', 'Packed']], first.status) : null;
  const same = (k) => es.every((e) => (e[k] || '') === (first[k] || ''));
  const name = textInput(first.name);
  const cat = selectEl(categoryOptions(first.category), first.category);
  const when = whenField(cat, isTodo(first) ? todoWhen(first) : 'day');
  const qty = textInput(same('qty') ? first.qty : '', same('qty') ? 'e.g. 2' : 'Different for each');
  const notes = textInput(same('notes') ? first.notes : '', same('notes') ? 'Optional' : 'Different for each');
  const had = es.map((e) => e.person);
  const opts = [...new Set(['Shared', ...(trip.travelers || []), ...had])];
  const who = chipPicker(opts, had);
  const save = () => {
    const data = { name: name.value.trim() || first.name, category: cat.value, todo: when.value() };
    if (same('qty') || qty.value.trim()) data.qty = qty.value.trim();
    if (same('notes') || notes.value.trim()) data.notes = notes.value.trim();
    const keep = who.getValue();
    if (!keep.length) { toast('Pick at least one person, or delete the item.'); return; }
    const stay = es.filter((e) => keep.includes(e.person));
    const gone = es.filter((e) => !keep.includes(e.person));
    const own = { ...data };
    if (solo) {
      const s = status.getValue();
      Object.assign(own, { bagId: bag.value || null, status: s });
      if (s === 'packed' && first.status !== 'packed') Object.assign(own, { checkedBy: myName(), checkedAt: Date.now() });
      if (s !== 'packed') Object.assign(own, { checkedBy: null, checkedAt: null });
    }
    st().updateMany(tp('entries'), stay.map((e) => ({ id: e.id, data: solo ? own : data })));
    if (gone.length) st().removeMany(tp('entries'), gone.map((e) => e.id));
    const { id: _i, checkedBy: _c, checkedAt: _t, status: _s, bagId: _b, ...base } = first;
    const add = keep.filter((p) => !had.includes(p)).map((p) => ({ ...base, ...data, person: p, status: 'pack', bagId: ownedBag(trip.bags, p)?.id || null }));
    if (add.length) st().addMany(tp('entries'), add);
    close();
  };
  const del = () => {
    const copies = es.map(({ id, ...rest }) => rest);
    st().removeMany(tp('entries'), es.map((e) => e.id));
    close();
    toast(solo ? `Removed ${first.name}` : `Removed ${first.name} for everyone`, ['Undo', () => st().addMany(tp('entries'), copies)]);
  };
  const one = () => { close(); menuSheet(first.name, es.map((e) => [`${e.person}${e.status === 'packed' ? ' · packed' : e.status === 'buy' ? ' · to buy' : ''}`, () => editEntrySheet(trip, e), false, 'edit'])); };
  const close = openSheet('Edit item', [
    solo ? null : h('p', { class: 'hint', text: `Changes apply to all ${es.length} copies.` }),
    field('Item', name),
    field('Category', cat),
    when.el,
    h('div', { class: 'two' }, field('Quantity', qty), field('Notes', notes)),
    field('Who needs it', who),
    h('p', { class: 'hint', text: 'Shared is one for the group. Pick people to give each their own.' }),
    solo ? h('div', { class: 'two' }, field('Bag', bag), field('Status', status)) : null,
    solo && first.checkedBy && first.status === 'packed' ? h('p', { class: 'hint', text: `Packed by ${first.checkedBy}` }) : null,
    solo ? null : btn('Edit one person’s copy (bag, status)…', one, 'link'),
  ], [btn(solo ? 'Delete' : 'Delete for everyone', del, 'danger'), btn('Save', save, 'primary')]);
}

// Acts on the rows you can see. Packed items tucked behind a closed row are left
// alone, except by "not packed", which is no use without them.
function bulkMenu(trip, matching) {
  const shown = matching.filter((e) => !tucked.has(e.id));
  const hidden = matching.length - shown.length;
  if (!matching.length) { toast('No items shown.'); return; }
  const ups = (list, data) => st().updateMany(tp('entries'), list.map((e) => ({ id: e.id, data })));
  const n = (k) => `${k} item${k === 1 ? '' : 's'}`;
  const shared = S.f.people.some((p) => p !== 'Shared') ? shown.filter((e) => e.person === 'Shared').length : 0;
  menuSheet(`${n(shown.length)} shown${hidden ? ` · ${hidden} tucked under Packed` : ''}`, [
    ...(shown.length ? [
      ['Move shown items to a bag…', () => chooseBag(trip, (bagId) => { ups(shown, { bagId }); toast('Moved'); }), false, 'bag'],
      ['Mark shown items packed', () => ups(shown, { status: 'packed', checkedBy: myName(), checkedAt: Date.now() }), false, 'check']] : []),
    [hidden ? 'Mark all not packed, tucked ones too' : 'Mark shown items not packed', () => ups(matching, { status: 'pack', checkedBy: null, checkedAt: null }), false, 'list'],
    ...(shown.length ? [['Delete shown items', () => {
      const notes = [shared ? `${shared} of them ${shared === 1 ? 'is' : 'are'} Shared, so the whole crew loses ${shared === 1 ? 'it' : 'them'}.` : '',
        hidden ? `The ${n(hidden)} tucked under Packed will stay.` : ''].filter(Boolean);
      if (!confirm([`Delete ${shown.length === 1 ? 'this item' : `these ${shown.length} items`} from this trip?`, ...notes].join(' '))) return;
      st().removeMany(tp('entries'), shown.map((e) => e.id));
    }, true, 'trash']] : []),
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

export function bagsSheet(trip) {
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
