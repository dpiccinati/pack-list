// Templates: a saved trip checklist. Items say what kind of traveler needs
// them (each person, adults, kids, pets, Shared…), like the Library, never a
// name, so a template made on one trip works for whoever comes on the next.
// The Library's Templates section opens the editor (#/template/<id>); a trip
// started from a template remembers it, so its ••• menu can update it.
import {
  S, h, lc, toast, people, humans, isPet, kindOf, catIndex, byName,
  btn, iconBtn, field, selectEl, textInput, chipPicker, segmented, openSheet, menuSheet, bar, fab,
  TODO_CAT, isTodo, todoWhen, WHEN_OPTS,
} from './ui.js';
import { icon, categoryIcon, catColor } from './icons.js';
import { entry, scaledQty, st, targetsFor, tripDays } from './trip.js';
import { newTripSheet } from './tripsheets.js';

const tplPath = (t) => 'templates/' + t.id;
const save = (t, patch) => st().update(tplPath(t), patch);
const key = (e) => lc(e.name) + '|' + e.category;
const catOptions = (extra) => [...new Set([...(S.settings.categories || []), ...(extra ? [extra] : [])])].map((c) => [c, c]);

const HUMAN_WHO = ['each', 'adults', 'kids'];
const PET_WHO = ['pets', 'dogs', 'cats'];
const WHO_LABEL = { each: 'Everyone (one each)', adults: 'Adults', kids: 'Kids', shared: 'Shared (one for the group)', pets: 'Each pet', dogs: 'Each dog', cats: 'Each cat' };
const WHO_ROW = { each: 'Everyone', adults: 'Adults', kids: 'Kids', shared: 'Shared', pets: 'Pets', dogs: 'Dogs', cats: 'Cats' };
const isType = (w) => w in WHO_LABEL;

/* ---------- from names to types ---------- */
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// Which kind of traveler had this, given who was on the trip. `known` is what
// the template or Library already says about the item. sure: false means the
// answer is a guess to check.
function whoFor(had, travelers, known) {
  const pet = isPet(had[0]);
  const fits = known.filter((w) => (pet ? PET_WHO : HUMAN_WHO).includes(w) || (!isType(w) && had.includes(w)));
  const covers = (w) => sameSet(targetsFor(w, travelers), had);
  const exact = fits.find(covers);
  if (exact) return { who: exact, sure: true };
  if (fits.length) return { who: fits[0], sure: false };
  const natural = (pet ? ['dogs', 'cats', 'pets'] : HUMAN_WHO).find(covers);
  if (natural) return { who: natural, sure: true };
  const all = (k) => had.every((p) => kindOf(p) === k);
  if (pet) return { who: all('dog') ? 'dogs' : all('cat') ? 'cats' : 'pets', sure: false };
  return { who: all('kid') ? 'kids' : had.some((p) => kindOf(p) === 'kid') ? 'each' : 'adults', sure: false };
}

// Only bags for the group are kept; "Sam's bag" belongs to one person.
export function sharedBags(bags = []) {
  return (bags || []).map((b) => (typeof b === 'string' ? { name: b } : b))
    .filter((b) => (!b.owner || b.owner === 'Shared') && !people().some((p) => lc(b.name).replace('’', "'") === lc(`${p.name}'s bag`)))
    .map((b) => ({ name: b.name, icon: b.icon || '' }));
}

// Per-person entries ({ person, bagName }) → template items ({ who }). Items
// that need a look get check: true and had: who had it.
function typeEntries(list, travelers, bagNames, base = []) {
  const T = [...new Set([...(travelers || []), ...list.map((e) => e.person).filter((p) => p && p !== 'Shared')])];
  const groups = new Map();
  for (const e of list) { if (!groups.has(key(e))) groups.set(key(e), []); groups.get(key(e)).push(e); }
  const out = [];
  const same = (es, k) => es.every((e) => (e[k] || '') === (es[0][k] || ''));
  for (const es of groups.values()) {
    const known = [...base.filter((b) => key(b) === key(es[0])),
      ...S.items.filter((i) => key(i) === key(es[0])),
      ...S.items.filter((i) => lc(i.name) === lc(es[0].name) && i.category !== es[0].category)].map((x) => x.who || 'shared');
    const make = (copies, who, sure) => {
      const f = copies[0];
      const count = (q) => copies.filter((e) => (e.qty || '') === q).length;
      const top = [...copies].sort((a, b) => count(b.qty || '') - count(a.qty || ''))[0];
      const notes = [...new Set(copies.map((e) => e.notes || '').filter(Boolean))].join('; ');
      const ok = sure && same(copies, 'qty') && same(copies, 'notes');
      return {
        name: f.name, category: f.category, who, qty: top.qty || '', notes,
        ...(top.qtyRule ? { qtyRule: top.qtyRule } : {}), ...(isTodo(f) ? { todo: todoWhen(f) } : {}),
        bagName: same(copies, 'bagName') && bagNames.includes(f.bagName) ? f.bagName : '',
        ...(ok ? {} : { check: true, had: copies.map((e) => e.person + (e.qty && !same(copies, 'qty') ? ` (${e.qty})` : '')) }),
      };
    };
    const shared = es.filter((e) => !e.person || e.person === 'Shared');
    if (shared.length) out.push(make(shared, 'shared', true));
    for (const part of [es.filter((e) => e.person && e.person !== 'Shared' && !isPet(e.person)), es.filter((e) => isPet(e.person))]) {
      if (!part.length) continue;
      // Adults take 2, kids take 1: that's two items, not one to argue about.
      const subs = new Map();
      for (const e of part) { const k = (e.qty || '') + '|' + (e.notes || ''); if (!subs.has(k)) subs.set(k, []); subs.get(k).push(e); }
      if (subs.size > 1) {
        const split = [...subs.values()].map((c) => [c, whoFor(c.map((e) => e.person), T, [])]);
        if (split.every(([, r]) => r.sure)) { for (const [c, r] of split) out.push(make(c, r.who, true)); continue; }
      }
      const r = whoFor([...new Set(part.map((e) => e.person))], T, known);
      out.push(make(part, r.who, r.sure));
    }
  }
  return out;
}

// A trip's checklist as template items (unchecked, per-day quantities unscaled).
export function templateEntries(trip, entries, base = []) {
  const days = tripDays(trip);
  const list = entries.map((e) => {
    const auto = e.qtyRule && (e.qty || '') === (scaledQty(e.qtyRule, days) ?? '');
    const { qtyRule, ...rest } = e;
    return { ...rest, ...(auto ? { qtyRule, qty: qtyRule } : {}), bagName: (trip.bags || []).find((b) => b.id === e.bagId)?.name || '' };
  });
  return typeEntries(list, trip.travelers, sharedBags(trip.bags).map((b) => b.name), base);
}

// Templates saved before v13h list people by name. This reads one as types.
export function typedTemplate(t) {
  if (!t || t.typed) return t;
  const bags = sharedBags(t.bags);
  const list = (t.entries || []).map((e) => (e.qtyRule && /^×\d+$/.test(e.qty || '') ? { ...e, qty: e.qtyRule } : e));
  return { ...t, typed: 1, bags, entries: typeEntries(list, t.travelers, bags.map((b) => b.name)), travelers: [] };
}
const converted = new Set();
// The first time an old template is opened or used: save it as types, then
// ask about any guesses. Closing that list keeps the guesses, still marked.
export function convertTemplate(t, onDone) {
  if (!t || t.typed || converted.has(t.id) || !S.loaded.items || !S.settings) return;
  converted.add(t.id);
  const n = typedTemplate(t);
  setTimeout(() => {
    save(t, { typed: 1, bags: n.bags, entries: n.entries, travelers: [] });
    if (n.entries.some((e) => e.check)) checkTemplate(n, onDone);
  }, 0);
}
function checkTemplate(t, onDone) {
  checkSheet(t.entries, 'Save', (entries) => { save(t, { entries, updatedAt: Date.now() }); toast('Template updated'); onDone?.(); });
}

// Pick a type; one person is possible, but only on purpose.
function whoPicker(value) {
  const names = [...new Set([...people().map((p) => p.name), ...(isType(value) ? [] : [value])])];
  const person = selectEl(names.map((n) => [n, n]), isType(value) ? names[0] : value);
  person.setAttribute('aria-label', 'Which person');
  const type = selectEl([...Object.entries(WHO_LABEL), ...(names.length ? [['person', 'A specific person…']] : [])], isType(value) ? value : 'person');
  type.setAttribute('aria-label', 'Who needs it');
  const sync = () => { person.style.display = type.value === 'person' ? '' : 'none'; };
  type.addEventListener('change', sync); sync();
  const el = h('div', { class: 'who-pick' }, type, person);
  el.getValue = () => (type.value === 'person' ? person.value : type.value);
  return el;
}

// "Check these": the items whose type is a guess, with the guess filled in.
export function checkSheet(entries, label, onSave) {
  const rows = entries.filter((e) => e.check).map((e) => ({ e, pick: whoPicker(e.who) }));
  const close = openSheet('Check these', [
    h('p', { class: 'hint', text: 'Templates go by type, not name, so they work for whoever comes. These could go more than one way. Our best guess is filled in.' }),
    h('div', { class: 'check-list' }, rows.map(({ e, pick }) => h('div', { class: 'check-row' },
      h('strong', { text: e.name }),
      h('span', { class: 'muted small', text: [`Was for ${(e.had || []).join(', ')}`, e.notes].filter(Boolean).join(' · ') }), pick))),
  ], [btn(label, () => {
    const next = entries.map((e) => {
      const r = rows.find((x) => x.e === e);
      if (!r) return e;
      const { check, had, ...rest } = e;
      return { ...rest, who: r.pick.getValue() };
    });
    close();
    onSave(next);
  }, 'primary')]);
}

/* ---------- starting a trip ---------- */
// Everyone on the trip gets what fits them. The most specific item wins, so
// "Socks: kids, 5 pairs" beats "Socks: everyone" for a kid.
export function entriesFromTemplate(tpl, travelers, bagMap) {
  const rank = (w) => (!isType(w) ? 0 : w === 'each' || w === 'pets' ? 2 : 1);
  const seen = new Set();
  const out = [];
  for (const e of [...(typedTemplate(tpl).entries || [])].sort((a, b) => rank(a.who) - rank(b.who))) {
    for (const p of targetsFor(e.who, travelers)) {
      const k = key(e) + '|' + p;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(entry(e, p, (e.bagName && bagMap[e.bagName]) || null));
    }
  }
  return out;
}

/* ---------- trip ••• → Update "<template>" ---------- */
export function templateForTrip(trip) {
  return trip.templateId ? S.templates.find((t) => t.id === trip.templateId) || null : null;
}
export function updateTemplateFromTrip(trip, entries) {
  const found = templateForTrip(trip);
  if (!found) return;
  const t = typedTemplate(found);
  if (!confirm(`Update “${t.name}” to match this trip’s list? Items for kinds of travelers who aren’t on this trip stay in the template.`)) return;
  const fresh = templateEntries(trip, entries, t.entries);
  const kept = (t.entries || []).filter((e) => e.who !== 'shared' && !targetsFor(e.who, trip.travelers || []).length
    && !fresh.some((f) => key(f) === key(e) && f.who === e.who));
  const bags = sharedBags(trip.bags);
  for (const b of t.bags || []) if (kept.some((e) => e.bagName === b.name) && !bags.some((x) => x.name === b.name)) bags.push(b);
  const write = (list) => {
    save(t, { typed: 1, travelers: [], entries: [...list, ...kept], bags, tripTypes: trip.tripTypes || [], updatedAt: Date.now() });
    toast(`Updated “${t.name}”`);
  };
  if (fresh.some((e) => e.check)) checkSheet(fresh, 'Update template', write); else write(fresh);
}

const startTrip = (t) => newTripSheet({ templateId: t.id, tripTypes: t.tripTypes });
export function templateMenu(t) {
  menuSheet(t.name, [
    ['Start a trip from this template', () => startTrip(t), false, 'plus'],
    ['Rename', () => { const n = prompt('Template name', t.name); if (n && n.trim()) save(t, { name: n.trim() }); }, false, 'edit'],
    ['Delete template', () => {
      if (!confirm(`Delete template “${t.name}”?`)) return;
      location.hash = '#/library';
      st().remove(tplPath(t));
    }, true, 'trash'],
  ]);
}

/* ---------- the editor screen ---------- */
export function templateView(id) {
  const saved = S.templates.find((x) => x.id === id);
  if (!saved) {
    return {
      key: 'template-missing', tab: 'library',
      header: () => bar('Template', { back: '#/library' }),
      top: () => h('p', { class: 'empty', text: S.loaded.templates ? 'This template was deleted.' : 'Loading…' }),
    };
  }
  convertTemplate(saved);
  // Edits need the converted copy saved first, so wait for it.
  if (!saved.typed && !converted.has(id)) {
    return { key: 'template-wait', tab: 'library', header: () => bar(saved.name, { back: '#/library', sub: 'Template' }), top: () => h('p', { class: 'empty', text: 'Loading…' }) };
  }
  const t = typedTemplate(saved);
  const entries = t.entries || [];
  const groups = new Map();
  for (const e of entries) { if (!groups.has(e.category)) groups.set(e.category, []); groups.get(e.category).push(e); }
  const cats = [...groups.keys()].sort((a, b) => catIndex(a) - catIndex(b) || a.localeCompare(b));
  const types = chipPicker(S.settings.tripTypes || [], t.tripTypes || [], () => save(t, { tripTypes: types.getValue() }));
  const unsure = entries.filter((e) => e.check).length;
  const row = (e) => h('div', { class: 'item' },
    h('button', { type: 'button', class: 'item-main', onclick: () => templateItemSheet(t, e) },
      h('span', { class: 'item-name' }, e.name, e.qty ? h('span', { class: 'qty', text: e.qty }) : null),
      h('span', { class: 'meta', text: [isType(e.who) ? WHO_ROW[e.who] : 'Only ' + e.who, e.notes].filter(Boolean).join(' · ') })));
  return {
    key: 'template-' + id, tab: 'library',
    header: () => bar(t.name, { back: '#/library', sub: 'Template', actions: [iconBtn('more', 'Template options', () => templateMenu(t))] }),
    top: () => [
      h('section', { class: 'card tpl-head' },
        h('p', { class: 'hint', text: `${entries.length} item${entries.length === 1 ? '' : 's'}. You pick who’s going when you start a trip, and each item goes to whoever it fits. Changes save as you go.` }),
        unsure ? btn(`Check ${unsure} item${unsure === 1 ? '' : 's'}`, () => checkTemplate(t), 'small', 'people') : null,
        field('Trip types', types),
        h('div', { class: 'btn-row' },
          btn('Start a trip from this template', () => startTrip(t), 'primary small', 'plus'),
          btn('Add from Library', () => addFromLibrarySheet(t), 'small', 'books'))),
    ],
    bottom: () => [
      entries.length ? null : h('p', { class: 'empty', text: 'No items yet. Tap + to add some.' }),
      ...cats.map((c) => h('section', { class: 'group' },
        h('h3', { class: 'group-head' }, h('span', { class: 'cat-ic', style: `--c:${catColor(c)}` }, icon(categoryIcon(c))),
          h('span', { class: 'group-name', text: c }), h('span', { class: 'group-count', text: String(groups.get(c).length) })),
        h('div', { class: 'list' }, groups.get(c).sort(byName).map(row)))),
      fab('Add item', () => templateItemSheet(t, null)),
    ],
  };
}

// Add or edit one item: name, category, timing, quantity, notes, who needs it.
function templateItemSheet(t, item) {
  const isNew = !item;
  const it = item || { name: '', category: (S.settings.categories || [])[1] || 'Other', who: 'each', qty: '', notes: '', bagName: '' };
  const name = textInput(it.name, 'e.g. Ski socks');
  const cat = selectEl(catOptions(it.category), it.category);
  const whenSeg = segmented(WHEN_OPTS, isTodo(it) ? todoWhen(it) : 'day');
  const whenEl = field('When', whenSeg);
  const syncWhen = () => { whenEl.style.display = lc(cat.value) === lc(TODO_CAT) ? '' : 'none'; };
  cat.addEventListener('change', syncWhen); syncWhen();
  const qty = textInput(it.qty, 'e.g. 2, or 1 per day');
  const notes = textInput(it.notes, 'Optional');
  const who = whoPicker(it.who);
  const others = () => (t.entries || []).filter((e) => e !== item);
  const done = () => {
    const n = name.value.trim();
    if (!n) { toast('Give the item a name.'); name.focus(); return; }
    const { todo, check, had, qtyRule, ...base } = it;
    const next = { ...base, name: n, category: cat.value, who: who.getValue(), qty: qty.value.trim(), notes: notes.value.trim() };
    // A new quantity replaces the per-day rule (entry() reads "1 per day" itself).
    if (qtyRule && next.qty === (it.qty || '')) next.qtyRule = qtyRule;
    if (lc(cat.value) === lc(TODO_CAT)) next.todo = whenSeg.getValue();
    if (others().some((e) => key(e) === key(next) && e.who === next.who)) { toast(`${n} is already in this template.`); return; }
    save(t, { entries: [...others(), next], updatedAt: Date.now() });
    close();
  };
  const del = () => {
    const before = t.entries || [];
    save(t, { entries: others(), updatedAt: Date.now() });
    close();
    toast(`Removed ${it.name}`, ['Undo', () => save(t, { entries: before })]);
  };
  const close = openSheet(isNew ? 'Add item' : 'Edit item', [
    field('Item', name),
    field('Category', cat),
    whenEl,
    field('Who needs it', who),
    h('div', { class: 'two' }, field('Quantity', qty), field('Notes', notes)),
  ], [isNew ? null : btn('Delete', del, 'danger'), btn(isNew ? 'Add' : 'Save', done, 'primary')]);
  if (isNew) setTimeout(() => name.focus(), 250);
}

// Pick Library items to add; each keeps the type its Library entry has.
function addFromLibrarySheet(t) {
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Search the Library', autocomplete: 'off', oninput: () => draw() });
  const list = h('div', { class: 'lib-pick' });
  const inTpl = (it) => (t.entries || []).some((e) => key(e) === key(it));
  const add = (it) => {
    const item = { name: it.name, category: it.category, who: it.who || 'shared', qty: it.qty || '', notes: it.notes || '', bagName: '',
      ...(it.qtyRule ? { qtyRule: it.qtyRule } : {}), ...(isTodo(it) ? { todo: todoWhen(it) } : {}) };
    t = { ...t, entries: [...(t.entries || []), item] };
    save(t, { entries: t.entries, updatedAt: Date.now() });
    toast(`Added ${it.name}`);
    draw();
  };
  const draw = () => {
    const q = lc(search.value.trim());
    const items = [...S.items].filter((it) => !q || lc(it.name).includes(q))
      .sort((a, b) => catIndex(a.category) - catIndex(b.category) || byName(a, b)).slice(0, 60);
    list.replaceChildren(...(items.length ? items.map((it) => {
      const there = inTpl(it);
      return h('button', { type: 'button', class: 'lib-pick-row' + (there ? ' there' : ''), disabled: there, onclick: () => add(it) },
        h('span', { class: 'cat-ic', style: `--c:${catColor(it.category)}` }, icon(categoryIcon(it.category))),
        h('span', { class: 'tpl-main' }, h('strong', { text: it.name }), h('span', { class: 'muted small', text: it.category })),
        there ? icon('check') : icon('plus'));
    }) : [h('p', { class: 'hint', text: 'Nothing in the Library matches.' })]));
  };
  draw();
  openSheet('Add from Library', [h('div', { class: 'search-wrap in-sheet' }, icon('search', 'search-ic'), search), list]);
}
