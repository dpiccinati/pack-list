// Templates: a saved trip checklist. The Library's Templates section opens
// this editor (#/template/<id>); a trip started from a template remembers it,
// so its ••• menu can copy the trip's list back into the template.
import {
  S, h, lc, toast, people, catIndex, personIndex, byName,
  btn, iconBtn, field, selectEl, textInput, chipPicker, segmented, openSheet, menuSheet, bar, fab,
  TODO_CAT, isTodo, todoWhen, WHEN_OPTS,
} from './ui.js';
import { icon, categoryIcon, catColor } from './icons.js';
import { st, targetsFor } from './trip.js';
import { newTripSheet } from './tripsheets.js';

const tplPath = (t) => 'templates/' + t.id;
const save = (t, patch) => st().update(tplPath(t), patch);
const key = (e) => lc(e.name) + '|' + e.category;
const catOptions = (extra) => [...new Set([...(S.settings.categories || []), ...(extra ? [extra] : [])])].map((c) => [c, c]);

// What a trip's checklist looks like saved in a template (unchecked, bags by name).
export function templateEntries(entries, bags = []) {
  return entries.map((e) => ({
    name: e.name, category: e.category, person: e.person, qty: e.qty || '', notes: e.notes || '',
    ...(e.qtyRule ? { qtyRule: e.qtyRule } : {}), ...(e.todo ? { todo: e.todo } : {}),
    bagName: bags.find((b) => b.id === e.bagId)?.name || '',
  }));
}
export const templateBags = (bags = []) => bags.map((b) => ({ name: b.name, icon: b.icon || '', owner: b.owner || '' }));

// Trip ••• → Update "<template>": the template becomes this trip's list.
export function templateForTrip(trip) {
  return trip.templateId ? S.templates.find((t) => t.id === trip.templateId) || null : null;
}
export function updateTemplateFromTrip(trip, entries) {
  const t = templateForTrip(trip);
  if (!t) return;
  const n = entries.length;
  if (!confirm(`Replace what’s in “${t.name}” with this trip’s list (${n} item${n === 1 ? '' : 's'}, unchecked)? Its trip types, travelers and bags are updated too.`)) return;
  save(t, { entries: templateEntries(entries, trip.bags || []), bags: templateBags(trip.bags), tripTypes: trip.tripTypes || [], travelers: trip.travelers || [], updatedAt: Date.now() });
  toast(`Updated “${t.name}”`);
}

export function templateMenu(t) {
  menuSheet(t.name, [
    ['Start a trip from this template', () => newTripSheet({ templateId: t.id, tripTypes: t.tripTypes, travelers: t.travelers }), false, 'plus'],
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
  const t = S.templates.find((x) => x.id === id);
  if (!t) {
    return {
      key: 'template-missing', tab: 'library',
      header: () => bar('Template', { back: '#/library' }),
      top: () => h('p', { class: 'empty', text: S.loaded.templates ? 'This template was deleted.' : 'Loading…' }),
    };
  }
  const entries = t.entries || [];
  const clusters = new Map();
  for (const e of entries) { if (!clusters.has(key(e))) clusters.set(key(e), []); clusters.get(key(e)).push(e); }
  const groups = new Map();
  for (const es of clusters.values()) { const c = es[0].category; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(es); }
  const cats = [...groups.keys()].sort((a, b) => catIndex(a) - catIndex(b) || a.localeCompare(b));
  const peopleOpts = [...new Set([...people().map((p) => p.name), ...(t.travelers || [])])];
  const types = chipPicker(S.settings.tripTypes || [], t.tripTypes || [], () => save(t, { tripTypes: types.getValue() }));
  const travelers = chipPicker(peopleOpts, t.travelers || [], () => save(t, { travelers: travelers.getValue() }));
  const row = (es) => {
    const first = es[0];
    const who = es.map((e) => e.person).sort((a, b) => (b === 'Shared') - (a === 'Shared') || personIndex(a) - personIndex(b));
    const meta = [who.join(', '), first.notes].filter(Boolean).join(' · ');
    return h('div', { class: 'item' },
      h('button', { type: 'button', class: 'item-main', onclick: () => templateItemSheet(t, es) },
        h('span', { class: 'item-name' }, first.name, first.qty ? h('span', { class: 'qty', text: first.qty }) : null),
        meta ? h('span', { class: 'meta', text: meta }) : null));
  };
  return {
    key: 'template-' + id, tab: 'library',
    header: () => bar(t.name, { back: '#/library', sub: 'Template', actions: [iconBtn('more', 'Template options', () => templateMenu(t))] }),
    top: () => [
      h('section', { class: 'card tpl-head' },
        h('p', { class: 'hint', text: `${clusters.size} item${clusters.size === 1 ? '' : 's'}. Changes save as you go and apply to trips you start from now on.` }),
        field('Trip types', types),
        field('Usual travelers', travelers),
        h('div', { class: 'btn-row' },
          btn('Start a trip from this template', () => newTripSheet({ templateId: t.id, tripTypes: t.tripTypes, travelers: t.travelers }), 'primary small', 'plus'),
          btn('Add from Library', () => addFromLibrarySheet(t), 'small', 'books'))),
    ],
    bottom: () => [
      entries.length ? null : h('p', { class: 'empty', text: 'No items yet. Tap + to add some.' }),
      ...cats.map((c) => h('section', { class: 'group' },
        h('h3', { class: 'group-head' }, h('span', { class: 'cat-ic', style: `--c:${catColor(c)}` }, icon(categoryIcon(c))),
          h('span', { class: 'group-name', text: c }), h('span', { class: 'group-count', text: String(groups.get(c).length) })),
        h('div', { class: 'list' }, groups.get(c).sort((a, b) => a[0].name.localeCompare(b[0].name)).map(row)))),
      fab('Add item', () => templateItemSheet(t, null)),
    ],
  };
}

// Add or edit one item (all its copies): name, category, timing, quantity,
// notes and who gets it. Shared is one for the group; people get their own.
function templateItemSheet(t, es) {
  const isNew = !es;
  const first = es ? es[0] : { name: '', category: (S.settings.categories || [])[1] || 'Other', qty: '', notes: '' };
  const same = (k) => !es || es.every((e) => (e[k] || '') === (first[k] || ''));
  const name = textInput(first.name, 'e.g. Ski socks');
  const cat = selectEl(catOptions(first.category), first.category);
  const whenSeg = segmented(WHEN_OPTS, isTodo(first) ? todoWhen(first) : 'day');
  const whenEl = field('When', whenSeg);
  const syncWhen = () => { whenEl.style.display = lc(cat.value) === lc(TODO_CAT) ? '' : 'none'; };
  cat.addEventListener('change', syncWhen); syncWhen();
  const qty = textInput(same('qty') ? first.qty : '', same('qty') ? 'e.g. 2' : 'Different for each');
  const notes = textInput(same('notes') ? first.notes : '', same('notes') ? 'Optional' : 'Different for each');
  const had = es ? es.map((e) => e.person) : [];
  const who = chipPicker([...new Set(['Shared', ...(t.travelers || []), ...had])], isNew ? ['Shared'] : had);
  const others = () => (t.entries || []).filter((e) => !es || !es.includes(e));
  const done = () => {
    const n = name.value.trim();
    if (!n) { toast('Give the item a name.'); name.focus(); return; }
    const keep = who.getValue();
    if (!keep.length) { toast('Pick Shared or at least one person.'); return; }
    const data = { name: n, category: cat.value };
    if (lc(cat.value) === lc(TODO_CAT)) data.todo = whenSeg.getValue();
    const copies = keep.map((p) => {
      const old = (es || []).find((e) => e.person === p) || {};
      const { todo: _t, ...base } = old;
      const c = { qty: '', notes: '', bagName: '', ...base, ...data, person: p };
      if (same('qty') || qty.value.trim()) c.qty = qty.value.trim();
      if (same('notes') || notes.value.trim()) c.notes = notes.value.trim();
      return c;
    });
    const rest = others();
    if (isNew && rest.some((e) => key(e) === key(data))) { toast(`${n} is already in this template.`); return; }
    save(t, { entries: [...rest, ...copies], updatedAt: Date.now() });
    close();
  };
  const del = () => {
    const before = t.entries || [];
    save(t, { entries: others(), updatedAt: Date.now() });
    close();
    toast(`Removed ${first.name}`, ['Undo', () => save(t, { entries: before })]);
  };
  const close = openSheet(isNew ? 'Add item' : 'Edit item', [
    field('Item', name),
    field('Category', cat),
    whenEl,
    h('div', { class: 'two' }, field('Quantity', qty), field('Notes', notes)),
    field('Who needs it', who),
    h('p', { class: 'hint', text: 'Shared is one for the group. Pick people to give each their own. Only people on a trip get their copies.' }),
  ], [isNew ? null : btn('Delete', del, 'danger'), btn(isNew ? 'Add' : 'Save', done, 'primary')]);
  if (isNew) setTimeout(() => name.focus(), 250);
}

// Pick Library items to add; each goes to the people its Library entry says
// (one each, kids, Shared…) among the template's usual travelers.
function addFromLibrarySheet(t) {
  const added = new Set();
  const search = h('input', { class: 'search', type: 'search', placeholder: 'Search the Library', autocomplete: 'off', oninput: () => draw() });
  const list = h('div', { class: 'lib-pick' });
  const inTpl = (it) => (t.entries || []).some((e) => key(e) === key(it));
  const add = (it) => {
    const to = targetsFor(it.who || 'shared', t.travelers || []);
    const copies = (to.length ? to : ['Shared']).map((p) => ({ name: it.name, category: it.category, person: p, qty: it.qty || '', notes: it.notes || '', bagName: '',
      ...(it.qtyRule ? { qtyRule: it.qtyRule } : {}), ...(it.todo ? { todo: it.todo } : {}) }));
    t = { ...t, entries: [...(t.entries || []), ...copies] };
    save(t, { entries: t.entries, updatedAt: Date.now() });
    added.add(key(it));
    toast(`Added ${it.name}`);
    draw();
  };
  const draw = () => {
    const q = lc(search.value.trim());
    const items = [...S.items].filter((it) => !q || lc(it.name).includes(q))
      .sort((a, b) => catIndex(a.category) - catIndex(b.category) || byName(a, b)).slice(0, 60);
    list.replaceChildren(...(items.length ? items.map((it) => {
      const there = inTpl(it) || added.has(key(it));
      return h('button', { type: 'button', class: 'lib-pick-row' + (there ? ' there' : ''), disabled: there, onclick: () => add(it) },
        h('span', { class: 'cat-ic', style: `--c:${catColor(it.category)}` }, icon(categoryIcon(it.category))),
        h('span', { class: 'tpl-main' }, h('strong', { text: it.name }), h('span', { class: 'muted small', text: it.category })),
        there ? icon('check') : icon('plus'));
    }) : [h('p', { class: 'hint', text: 'Nothing in the Library matches.' })]));
  };
  draw();
  openSheet('Add from Library', [h('div', { class: 'search-wrap in-sheet' }, icon('search', 'search-ic'), search), list]);
}
