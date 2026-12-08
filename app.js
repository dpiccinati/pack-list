import { createStore } from './store.js';
import { STARTER_SETTINGS, STARTER_ITEMS } from './starter-data.js';
import {
  S, ctx, render, $, h, lc, toast, friendlyError, catIndex, byName, KINDS, kindInput, isPetKind,
  btn, iconBtn, field, selectEl, textInput, chipRow, chipPicker, openSheet, menuSheet, bar, fab,
} from './ui.js';
import { icon, categoryIcon, catColor, typeTheme, TOPO, setCategoryIcons } from './icons.js';
import { syncTrip, tripView, tripCard, newTripSheet } from './trip.js';
import { categoriesSheet } from './categories.js';
import { gameSettingsCard } from './game.js';

const WHO = {
  each: 'Each person', adults: 'Adults only', kids: 'Kids only', shared: 'Shared (one for the group)',
  pets: 'Each pet', dogs: 'Each dog', cats: 'Each cat',
};
const WHO_SHORT = { each: 'Each', adults: 'Adults', kids: 'Kids', shared: 'Shared', pets: 'Pets', dogs: 'Dogs', cats: 'Cats' };
const st = () => ctx.store;
let unsubs = [];
let settingsCreated = false;

/* ================= routing & rendering ================= */
function route() {
  const [view, id, tab] = location.hash.replace(/^#\/?/, '').split('/');
  return { view: view || 'trips', id, tab };
}

let resetScroll = false;
window.addEventListener('hashchange', () => { resetScroll = true; render(); });

let raf = 0;
ctx.render = () => {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; doRender(); });
};

// Each view returns { key, tab, header, top, search, bottom }. When the same
// view re-renders, the search box stays in place so typing isn't interrupted.
let shellKey = null;
function doRender() {
  const app = $('#app');
  const v = currentView();
  const y = resetScroll ? 0 : window.scrollY;
  resetScroll = false;
  if (shellKey !== v.key || !$('[data-slot=top]', app)) {
    shellKey = v.key;
    const search = v.search
      ? h('div', { class: 'search-wrap' }, icon('search', 'search-ic'),
          h('input', {
            id: v.search.id, class: 'search', type: 'search', placeholder: v.search.placeholder, value: v.search.value, autocomplete: 'off',
            oninput: (e) => { v.search.onInput(e.target.value); render(); },
          }))
      : null;
    app.replaceChildren(...[
      h('header', { class: 'appbar', 'data-slot': 'header' }),
      h('div', { 'data-slot': 'top' }),
      search,
      h('div', { 'data-slot': 'bottom' }),
    ].filter(Boolean));
  }
  const fill = (slot, fn) => $(`[data-slot=${slot}]`, app).replaceChildren(...[fn?.()].flat(Infinity).filter(Boolean));
  fill('header', v.header);
  fill('top', v.top);
  fill('bottom', v.bottom);
  renderTabs(v.tab);
  window.scrollTo(0, y);
}

function currentView() {
  if (S.user === undefined) return loadingView();
  if (S.user === null) return loginView();
  if (!S.settings) return loadingView();
  const r = route();
  syncTrip(r.view === 'trip' ? r.id || null : null);
  if (r.view === 'trip' && r.id) return tripView(r.id, r.tab);
  if (r.view === 'library') return libraryView();
  if (r.view === 'templates') return templatesView();
  if (r.view === 'settings') return settingsView();
  return tripsView();
}

function renderTabs(active) {
  const nav = $('#tabs');
  if (!active) { nav.hidden = true; document.body.classList.remove('has-tabs'); return; }
  nav.hidden = false;
  document.body.classList.add('has-tabs');
  const tabs = [['trips', 'Trips', 'map'], ['library', 'Library', 'books'], ['templates', 'Templates', 'layers'], ['settings', 'Settings', 'gear']];
  nav.replaceChildren(...tabs.map(([k, label, ic]) =>
    h('a', { href: '#/' + k, class: 'tab' + (active === k ? ' active' : '') }, icon(ic), h('span', { text: label }))));
}

/* ================= simple views ================= */
function loadingView() {
  return { key: 'loading', top: () => h('div', { class: 'splash' }, icon('mountain', 'splash-ic'), h('p', { text: 'Loading your lists…' })) };
}

function loginView() {
  const email = textInput('', 'you@example.com', 'email');
  email.autocomplete = 'username';
  const pw = textInput('', 'Password', 'password');
  pw.autocomplete = 'current-password';
  const name = textInput('', 'e.g. David');
  const err = h('p', { class: 'error' });
  const submit = async (e) => {
    e.preventDefault();
    err.textContent = '';
    try {
      await st().signIn(email.value.trim(), pw.value);
      if (name.value.trim()) { await st().setName(name.value.trim()); S.user = { ...S.user, name: name.value.trim() }; render(); }
    } catch (ex) { err.textContent = friendlyError(ex); }
  };
  const reset = async () => {
    if (!email.value.trim()) { err.textContent = 'Enter your email first.'; return; }
    try { await st().resetPassword(email.value.trim()); toast('Password reset email sent.'); } catch (ex) { err.textContent = friendlyError(ex); }
  };
  return {
    key: 'login',
    top: () => [
      h('div', { class: 'login-hero' }, icon('mountain', 'login-ic'), h('h1', { text: 'Pack List' }), h('p', { text: 'Shared packing lists and trip plans for the family.' })),
      h('form', { class: 'card login', onsubmit: submit },
        field('Email', email), field('Password', pw),
        field('Your name (optional)', name, 'Shown next to items you check off.'),
        err,
        h('button', { class: 'btn primary', type: 'submit' }, 'Sign in'),
        h('button', { class: 'btn link', type: 'button', onclick: reset }, 'Forgot password?')),
    ],
  };
}

/* ================= trips dashboard ================= */
function tripsView() {
  const today = new Date().toISOString().slice(0, 10);
  const endOf = (t) => t.endDate || t.startDate || '';
  const upcoming = S.trips.filter((t) => !t.startDate || endOf(t) >= today)
    .sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999') || (b.createdAt || 0) - (a.createdAt || 0));
  const past = S.trips.filter((t) => t.startDate && endOf(t) < today).sort((a, b) => endOf(b).localeCompare(endOf(a)));
  const hello = S.user?.name && S.user.name !== 'Me' ? `Hi, ${S.user.name}` : 'Your trips';
  return {
    key: 'trips', tab: 'trips',
    header: () => bar('Trips', { actions: [btn('New trip', () => newTripSheet(), 'primary small', 'plus')] }),
    top: () => [
      h('div', { class: 'page-intro' }, h('span', { class: 'eyebrow', text: hello }),
        h('p', { text: upcoming.length ? `${upcoming.length} trip${upcoming.length > 1 ? 's' : ''} on the calendar.` : 'Where to next?' })),
      st().mode === 'local' ? h('div', { class: 'banner' }, icon('compass'), h('span', { text: 'Demo mode: lists are saved on this device only. See SETUP.md to turn on sharing.' })) : null,
      S.loaded.items && !S.items.length ? h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('books'), 'Start with the starter lists?')),
        h('p', { class: 'muted', text: 'Loads about 150 ski, backpacking, car camping and general travel items into your Library. Edit or delete anything afterward.' }),
        btn('Load starter lists', loadStarter, 'primary', 'plus')) : null,
      upcoming.length ? h('div', { class: 'trip-list' }, upcoming.map(tripCard)) : null,
      !S.trips.length && S.loaded.trips ? h('div', { class: 'empty-state' }, icon('tent', 'empty-ic'),
        h('h3', { text: 'No trips yet' }), h('p', { text: 'Create a trip and the packing list builds itself from your Library.' }),
        btn('Plan a trip', () => newTripSheet(), 'primary', 'plus')) : null,
      past.length ? [h('h2', { class: 'section-title', text: 'Past trips' }), h('div', { class: 'trip-list past' }, past.map(tripCard))] : null,
    ],
    bottom: () => S.trips.length ? fab('New trip', () => newTripSheet()) : null,
  };
}

/* ================= library ================= */
function libraryView() {
  const f = S.lf;
  const q = lc(f.q);
  const match = (it, skip) =>
    (skip === 'type' || f.type === 'All' || (it.tripTypes || []).includes(f.type)) &&
    (skip === 'category' || f.category === 'All' || it.category === f.category) &&
    (!q || lc(it.name + ' ' + (it.notes || '')).includes(q));
  const shown = S.items.filter((it) => match(it));
  const cats = [...new Set(S.items.map((i) => i.category))].sort((a, b) => catIndex(a) - catIndex(b) || a.localeCompare(b));
  const groups = new Map();
  for (const it of shown) { if (!groups.has(it.category)) groups.set(it.category, []); groups.get(it.category).push(it); }
  const names = [...groups.keys()].sort((a, b) => catIndex(a) - catIndex(b) || a.localeCompare(b));
  const review = f.type !== 'All';
  return {
    key: 'library', tab: 'library',
    header: () => bar('Library', { actions: [iconBtn('list', 'Manage categories', categoriesSheet), btn('Add', () => libraryItemSheet(), 'primary small', 'plus')] }),
    top: () => h('div', { class: 'page-intro' }, h('span', { class: 'eyebrow', text: `${S.items.length} items` }), h('p', { text: 'Your master gear list. New trips pull from here by trip type.' })),
    search: { id: 'lib-search', placeholder: 'Search the library', value: f.q, onInput: (v) => { S.lf.q = v; } },
    bottom: () => [
      chipRow('Trip type', [['All', 'All types'], ...S.settings.tripTypes.map((t) => [t, t, S.items.filter((i) => match(i, 'type') && (i.tripTypes || []).includes(t)).length])], f.type, (v) => { f.type = v; }),
      chipRow('Category', [['All', 'All categories'], ...cats.map((c) => [c, c, S.items.filter((i) => match(i, 'category') && i.category === c).length])], f.category, (v) => { f.category = v; }),
      review && shown.length ? h('p', { class: 'hint review-hint' }, 'Tap ', icon('x'), ` to take an item off the ${f.type} list. It stays on its other trip types.`) : null,
      !S.items.length && S.loaded.items ? h('div', { class: 'empty-state' }, icon('books', 'empty-ic'), h('h3', { text: 'Your library is empty' }), btn('Load starter lists', loadStarter, 'primary', 'plus')) : null,
      S.items.length && !shown.length ? h('p', { class: 'empty', text: 'Nothing matches these filters.' }) : null,
      names.map((g) => h('section', { class: 'group' },
        h('h3', { class: 'group-head' }, h('span', { class: 'cat-ic', style: `--c:${catColor(g)}` }, icon(categoryIcon(g))), h('span', { class: 'group-name', text: g }), h('span', { class: 'group-count', text: groups.get(g).length })),
        h('div', { class: 'list' }, groups.get(g).sort(byName).map((it) =>
          h('div', { class: 'item lib' + (review ? ' review' : '') },
            h('button', { type: 'button', class: 'lib-open', onclick: () => libraryItemSheet(it) },
              h('span', { class: 'item-main' },
                h('span', { class: 'item-name' }, it.name, it.qty ? h('span', { class: 'qty', text: it.qty }) : null),
                h('span', { class: 'meta', text: [WHO_SHORT[it.who] || it.who, it.notes].filter(Boolean).join(' · ') })),
              h('span', { class: 'type-dots' }, (it.tripTypes || []).map((t) => h('span', { class: 'type-dot', title: t, style: `--c:${typeTheme(t).color}` }, icon(typeTheme(t).icon))))),
            review ? iconBtn('x', `Take ${it.name} off ${f.type}`, () => dropFromType(it, f.type), 'small drop') : null))))),
      fab('Add library item', () => libraryItemSheet()),
    ],
  };
}

// Review mode: one tap takes an item off a trip type, with Undo.
function dropFromType(it, type) {
  const before = it.tripTypes || [];
  const after = before.filter((t) => t !== type);
  if (!after.length) {
    if (!confirm(`${it.name} isn't on any other trip type. Delete it from the Library?`)) return;
    const { id, ...data } = it;
    st().remove('items/' + id);
    toast(`Deleted ${it.name}`, ['Undo', () => st().set('items/' + id, data)]);
    return;
  }
  st().update('items/' + it.id, { tripTypes: after });
  toast(`${it.name} is off ${type}`, ['Undo', () => st().update('items/' + it.id, { tripTypes: before })]);
}

function libraryItemSheet(it) {
  const isNew = !it;
  it = it || { name: '', category: S.lf.category !== 'All' ? S.lf.category : S.settings.categories[0], who: 'each', qty: '', notes: '', tripTypes: S.lf.type !== 'All' ? [S.lf.type] : [] };
  const name = textInput(it.name, 'Item name');
  const cat = selectEl([...new Set([...S.settings.categories, it.category])].map((c) => [c, c]), it.category);
  const whoOpts = [...Object.entries(WHO), ...S.settings.people.map((p) => [p.name, 'Only ' + p.name])];
  if (!whoOpts.some(([v]) => v === it.who)) whoOpts.push([it.who, it.who]);
  const who = selectEl(whoOpts, it.who);
  const qty = textInput(it.qty, 'e.g. 1 per day');
  const notes = textInput(it.notes, 'Optional');
  const types = chipPicker(S.settings.tripTypes, it.tripTypes || [], null, (t) => typeTheme(t).icon);
  const save = () => {
    const n = name.value.trim();
    if (!n) { toast('Enter an item name.'); return; }
    if (!types.getValue().length) { toast('Pick at least one trip type.'); return; }
    const data = { name: n, category: cat.value, who: who.value, qty: qty.value.trim(), notes: notes.value.trim(), tripTypes: types.getValue() };
    if (isNew) st().add('items', data); else st().update('items/' + it.id, data);
    close();
  };
  const del = () => { if (!confirm(`Delete “${it.name}” from the library? Existing trips are not affected.`)) return; st().remove('items/' + it.id); close(); };
  const close = openSheet(isNew ? 'New library item' : 'Edit library item', [
    field('Item', name), field('Category', cat),
    field('Who needs it', who, 'Each traveler adds one per person on the trip. Shared adds one for the group.'),
    h('div', { class: 'two' }, field('Quantity', qty), field('Notes', notes)),
    field('Trip types', types),
  ], [isNew ? null : btn('Delete', del, 'danger'), btn('Save', save, 'primary')]);
  if (isNew) setTimeout(() => name.focus(), 250);
}

// Wipes the Library and reloads the built-in lists. Trips and templates are untouched.
function resetLibrary() {
  if (!confirm(`Replace all ${S.items.length} Library items with the latest starter lists (${STARTER_ITEMS.length} items)?\n\nYour own Library edits will be lost. Existing trips and templates are not changed. Tip: export a backup first.`)) return;
  st().removeMany('items', S.items.map((i) => i.id));
  st().addMany('items', STARTER_ITEMS);
  const s = S.settings;
  st().update('meta/settings', {
    categories: [...new Set([...s.categories, ...STARTER_SETTINGS.categories])],
    tripTypes: [...new Set([...s.tripTypes, ...STARTER_SETTINGS.tripTypes])],
  });
  toast(`Library reset to ${STARTER_ITEMS.length} starter items`);
}

function loadStarter() {
  const have = new Set(S.items.map((i) => lc(i.name)));
  const add = STARTER_ITEMS.filter((i) => !have.has(lc(i.name)));
  st().addMany('items', add);
  const s = S.settings;
  const cats = [...new Set([...s.categories, ...STARTER_SETTINGS.categories])];
  const types = [...new Set([...s.tripTypes, ...STARTER_SETTINGS.tripTypes])];
  if (cats.length !== s.categories.length || types.length !== s.tripTypes.length) st().update('meta/settings', { categories: cats, tripTypes: types });
  toast(add.length ? `Loaded ${add.length} starter items` : 'All starter items are already in your library');
}

/* ================= templates ================= */
function templatesView() {
  const tpls = [...S.templates].sort(byName);
  return {
    key: 'templates', tab: 'templates',
    header: () => bar('Templates'),
    top: () => [
      h('div', { class: 'page-intro' }, h('span', { class: 'eyebrow', text: `${tpls.length} saved` }),
        h('p', { text: 'A template is a trip checklist you’ve tuned and saved. Open a trip, tap ⋯, then Save as template.' })),
      !tpls.length && S.loaded.templates ? h('div', { class: 'empty-state' }, icon('layers', 'empty-ic'), h('h3', { text: 'No templates yet' })) : null,
      tpls.map((t) => {
        const th = typeTheme((t.tripTypes || [])[0]);
        return h('button', { type: 'button', class: 'card tpl-card', onclick: () => templateMenu(t) },
          h('span', { class: 'cat-ic lg', style: `--c:${th.color}` }, icon(th.icon)),
          h('span', { class: 'tpl-main' },
            h('span', { class: 'tpl-name', text: t.name }),
            h('span', { class: 'meta', text: `${(t.entries || []).length} items · ${(t.tripTypes || []).join(', ')}` }),
            h('span', { class: 'meta', text: (t.travelers || []).join(', ') })));
      }),
    ],
  };
}

function templateMenu(t) {
  menuSheet(t.name, [
    ['Start a trip from this template', () => newTripSheet({ templateId: t.id, tripTypes: t.tripTypes, travelers: t.travelers }), false, 'plus'],
    ['Rename', () => { const n = prompt('Template name', t.name); if (n && n.trim()) st().update('templates/' + t.id, { name: n.trim() }); }, false, 'edit'],
    ['Delete template', () => { if (confirm(`Delete template “${t.name}”?`)) st().remove('templates/' + t.id); }, true, 'trash'],
  ]);
}

/* ================= settings ================= */
function settingsView() {
  const s = S.settings;
  const saveSettings = (patch) => st().update('meta/settings', patch);
  const nameInput = textInput(S.user.name, 'Your name');

  const listEditor = (title, singular, values, key, ic, hint) => {
    const add = textInput('', 'New ' + singular);
    const doAdd = () => { const v = add.value.trim(); if (!v || values.includes(v)) return; saveSettings({ [key]: [...values, v] }); add.value = ''; };
    add.addEventListener('keydown', (e) => { if (e.key === 'Enter') doAdd(); });
    return h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', {}, icon(ic), title)), hint ? h('p', { class: 'hint', text: hint }) : null,
      h('div', { class: 'tag-list' }, values.map((v, i) => h('span', { class: 'tag' }, v,
        i > 0 ? h('button', { type: 'button', 'aria-label': 'Move up', onclick: () => { const a = [...values]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; saveSettings({ [key]: a }); } }, '↑') : null,
        h('button', { type: 'button', 'aria-label': 'Remove ' + v, onclick: () => { if (confirm(`Remove “${v}”? Items already using it keep it.`)) saveSettings({ [key]: values.filter((x) => x !== v) }); } }, '✕')))),
      h('div', { class: 'add-line' }, add, btn('Add', doAdd)));
  };

  const newPerson = textInput('', 'Name of a person or pet');
  const newKind = kindInput();
  const addPerson = () => {
    const n = newPerson.value.trim();
    if (!n || s.people.some((p) => p.name === n)) return;
    saveSettings({ people: [...s.people, { name: n, kind: newKind.getValue() }] });
    newPerson.value = '';
  };

  return {
    key: 'settings', tab: 'settings',
    header: () => bar('Settings'),
    top: () => [
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('people'), 'You')),
        h('p', { class: 'hint', text: st().mode === 'local' ? 'Demo mode: data is saved on this device only.' : `Signed in as ${S.user.email}` }),
        h('div', { class: 'add-line' }, nameInput, btn('Save name', async () => {
          const n = nameInput.value.trim(); if (!n) return;
          await st().setName(n); S.user = { ...S.user, name: n }; toast('Name saved'); render();
        })),
        h('p', { class: 'hint', text: 'Shown as “packed by” on items you check off.' })),
      gameSettingsCard(),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('people'), 'People')),
        h('p', { class: 'hint', text: 'Kids get “Kids only” items and pets get pet items (dog, cat or other pet). Everyone else counts as an adult.' }),
        h('div', { class: 'people' }, s.people.map((p, i) => h('div', { class: 'person' },
          isPetKind(p.kind) ? h('span', { class: 'avatar sm pet' }, icon('dog')) : h('span', { class: 'avatar sm', text: p.name.slice(0, 2).toUpperCase() }),
          h('span', { class: 'person-name', text: p.name }),
          (() => {
            const sel = selectEl(KINDS, p.kind || 'adult');
            sel.addEventListener('change', () => { const ppl = [...s.people]; ppl[i] = { ...p, kind: sel.value }; saveSettings({ people: ppl }); });
            return sel;
          })(),
          iconBtn('trash', 'Remove ' + p.name, () => { if (confirm(`Remove ${p.name}? Existing trip items keep the name.`)) saveSettings({ people: s.people.filter((_, j) => j !== i) }); }, 'small')))),
        h('div', { class: 'add-person' }, newPerson, h('div', { class: 'add-person-row' }, newKind, btn('Add', addPerson, '', 'plus')))),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('list'), 'Categories')),
        h('p', { class: 'hint', text: `${s.categories.length} categories. Add, rename, reorder or delete them.` }),
        btn('Manage categories', categoriesSheet, '', 'edit')),
      listEditor('Trip types', 'trip type', s.tripTypes, 'tripTypes', 'compass'),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('doc'), 'Data')),
        h('div', { class: 'stack' },
          btn('Load starter lists (adds anything missing)', loadStarter),
          btn('Replace Library with latest starter lists', resetLibrary),
          btn('Export backup (JSON)', exportBackup),
          btn('Import backup', importBackup),
          st().mode === 'firebase' ? btn('Sign out', () => st().signOut(), 'danger') : null)),
      h('p', { class: 'sub center', text: 'Pack List beta · Weather by Open-Meteo' }),
    ],
  };
}

const TRIP_SUBS = ['entries', 'bookings', 'plans', 'notes', 'files', 'fileData'];

async function exportBackup() {
  toast('Preparing backup…');
  const trips = [];
  for (const t of S.trips) {
    const sub = {};
    for (const k of TRIP_SUBS) sub[k] = await st().get(`trips/${t.id}/${k}`);
    trips.push({ ...t, ...sub });
  }
  const data = { exportedAt: new Date().toISOString(), version: 2, settings: S.settings, items: S.items, templates: S.templates, trips };
  const name = `pack-list-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const json = JSON.stringify(data);
  const file = new File([json], name, { type: 'application/json' });
  // iPhone home-screen apps ignore download links, so offer the share sheet
  // (Save to Files) from a fresh tap; fall back to a download elsewhere.
  const download = () => {
    const a = h('a', { href: URL.createObjectURL(file), download: name });
    document.body.append(a); a.click(); a.remove();
  };
  const canShare = navigator.canShare && navigator.canShare({ files: [file] });
  let close;
  const save = async () => {
    if (canShare) {
      try { await navigator.share({ files: [file], title: name }); close(); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    download();
    close();
  };
  close = openSheet('Backup ready', [
    h('p', { text: `${trips.length} trips, ${S.items.length} Library items, ${S.templates.length} templates (${Math.max(1, Math.round(json.length / 1024))} KB).` }),
    h('p', { class: 'hint', text: canShare ? 'Tap Save, then choose “Save to Files” (or AirDrop / email it to yourself).' : 'Tap Save to download the file.' }),
  ], [btn('Save backup', save, 'primary', 'doc')]);
}

function importBackup() {
  const input = h('input', { type: 'file', accept: 'application/json,.json' });
  input.addEventListener('change', async () => {
    try {
      const data = JSON.parse(await input.files[0].text());
      if (!confirm('Add everything from this backup to your current lists? Nothing is deleted.')) return;
      const strip = ({ id, ...rest }) => rest;
      const haveItems = new Set(S.items.map((i) => lc(i.name)));
      st().addMany('items', (data.items || []).filter((i) => !haveItems.has(lc(i.name))).map(strip));
      st().addMany('templates', (data.templates || []).map(strip));
      for (const t of data.trips || []) {
        const trip = strip(t);
        const subs = {};
        for (const k of TRIP_SUBS) { subs[k] = trip[k] || []; delete trip[k]; }
        const id = st().add('trips', trip);
        for (const k of ['entries', 'bookings', 'plans', 'notes']) st().addMany(`trips/${id}/${k}`, subs[k].map(strip));
        // Files keep their ids so each one still matches its data.
        for (const f of subs.files) {
          const d = subs.fileData.find((x) => x.id === f.id);
          if (!d) continue;
          const fid = st().add(`trips/${id}/files`, strip(f));
          st().set(`trips/${id}/fileData/${fid}`, strip(d));
        }
      }
      if (data.settings) {
        const s = S.settings;
        const ppl = [...s.people];
        for (const p of data.settings.people || []) if (!ppl.some((x) => x.name === p.name)) ppl.push(p);
        st().update('meta/settings', {
          people: ppl,
          categories: [...new Set([...s.categories, ...(data.settings.categories || [])])],
          tripTypes: [...new Set([...s.tripTypes, ...(data.settings.tripTypes || [])])],
        });
      }
      toast('Backup imported');
    } catch { toast('Could not read that file.'); }
  });
  input.click();
}

/* ================= boot ================= */
function startData() {
  if (unsubs.length) return;
  unsubs.push(
    st().watchDoc('meta/settings', (d, meta) => {
      if (!d) {
        if (!meta?.fromCache && !settingsCreated) { settingsCreated = true; st().set('meta/settings', STARTER_SETTINGS); }
        return;
      }
      // "Other" was a placeholder in the first starter set; people are now
      // added by name (in Settings or while creating a trip).
      if (!d.otherRemoved && (d.people || []).some((p) => p.name === 'Other')) {
        st().update('meta/settings', { people: d.people.filter((p) => p.name !== 'Other'), otherRemoved: true });
      }
      S.settings = { ...STARTER_SETTINGS, ...d };
      setCategoryIcons(S.settings.categoryIcons);
      render();
    }),
    st().watch('items', (l) => { S.items = l; S.loaded.items = true; render(); }),
    st().watch('templates', (l) => { S.templates = l; S.loaded.templates = true; render(); }),
    st().watch('trips', (l) => { S.trips = l; S.loaded.trips = true; render(); }),
  );
}

function stopData() {
  unsubs.forEach((u) => u());
  unsubs = [];
  syncTrip(null);
  Object.assign(S, { settings: null, items: [], templates: [], trips: [], loaded: { items: false, trips: false, templates: false } });
}

async function boot() {
  document.documentElement.style.setProperty('--topo', TOPO);
  render();
  try {
    ctx.store = await createStore();
  } catch (e) {
    $('#app').replaceChildren(h('p', { class: 'empty', text: 'Could not load. Check your connection and reopen the app. (' + (e?.message || e) + ')' }));
    return;
  }
  st().onError = (e) => toast(friendlyError(e));
  st().onAuth((u) => {
    S.user = u;
    if (u) startData(); else stopData();
    render();
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
}

boot();
