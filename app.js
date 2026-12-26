import { createStore } from './store.js';
import { K, pref, forgetPerson } from './prefs.js';
import { deviceId, profile, setProfile, hashPin, pinMatches, deviceKind, today } from './device.js';
import { applyTheme, syncCollapse } from './themes.js';
import { track, watchErrors } from './telemetry.js';
import { feedbackSheet, feedbackButton } from './feedback.js';
import { inboxView, inboxRow, loadInbox, clearInbox } from './inbox.js';
import { STARTER_SETTINGS, STARTER_ITEMS } from './starter-data.js';
import {
  S, ctx, render, $, h, lc, toast, myName, kidDevice, kindOf, humans, friendlyError, catIndex, byName, sameFirstName, isTodo, todoWhen, packCategories, shareLink, inviteUrl, KINDS, kindInput, isPetKind,
  btn, iconBtn, field, selectEl, textInput, chipRow, chipPicker, openSheet, menuSheet, bar, fab, todayStr, kept, keptInput, forgetKept, resetKept, unlinked, myCrewName,
} from './ui.js';
import { icon, categoryIcon, catColor, typeTheme, TOPO, setCategoryIcons } from './icons.js';
import { syncTrip, tripView, tripCard, reminderBanners, reviewBanners } from './trip.js';
import { newTripSheet, joinTripSheet } from './tripsheets.js';
import { choiceChips, whenField } from './pack.js';
import { categoriesSheet } from './categories.js';
import { gameSettingsCard, gamesSummary, setGamePrefs } from './game.js';
import { installCard, installSheet, afterJoinInstall, isStandalone } from './install.js';
import { inviteText, shareApp } from './share.js';
import { guideSheet, guideCard } from './guide.js';
import { templateView, typedTemplate } from './templates.js';

const WHO = {
  each: 'Each person', adults: 'Adults only', kids: 'Kids only', shared: 'Shared (one for the group)',
  pets: 'Each pet', dogs: 'Each dog', cats: 'Each cat',
};
const WHO_SHORT = { each: 'Each', adults: 'Adults', kids: 'Kids', shared: 'Shared', pets: 'Pets', dogs: 'Dogs', cats: 'Cats' };
const st = () => ctx.store;
let unsubs = [];
let settingsCreated = false;
// True while Delete account runs: the settings doc disappearing then must not
// look like a brand-new crew (that would write a fresh copy back).
let deleting = false;
let leaving = false; // signing out of this device

/* ================= routing & rendering ================= */
function route() {
  const [view, id, tab] = location.hash.replace(/^#\/?/, '').split('/');
  return { view: view || 'trips', id, tab };
}

let resetScroll = false;
window.addEventListener('hashchange', () => { resetScroll = true; if (route().view === 'settings' && S.settings) loadInbox(); render(); });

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
  forgetKept(v.key);
  // Kept fields are moved into the new markup; put the cursor back afterwards.
  const typing = document.activeElement;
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
    // A search box opened by a button gets the cursor as soon as it exists
    // (render waits for the next frame, so the button can't focus it itself).
    if (v.search?.autofocus) search.querySelector('input').focus();
  }
  const fill = (slot, fn) => $(`[data-slot=${slot}]`, app).replaceChildren(...[fn?.()].flat(Infinity).filter(Boolean));
  applyTheme(v.theme || null);
  $('[data-slot=header]', app).classList.toggle('themed', !!v.theme);
  $('[data-slot=header]', app).classList.toggle('slim', !!v.slim);
  fill('header', v.header);
  fill('top', v.top);
  // Screens without a top bar (sign-in, crew setup) get a link instead.
  fill('bottom', () => [v.bottom?.(), v.header || v.key === 'loading' ? null : h('div', { class: 'list-footer' }, btn('Send feedback', () => feedbackSheet(), 'link', 'chat'))]);
  if (typing !== document.activeElement && typing?.matches?.('input, textarea') && app.contains(typing)) typing.focus({ preventScroll: true });
  renderTabs(v.tab);
  window.scrollTo(0, y);
  syncCollapse();
}

function currentView() {
  const r = route();
  if (r.view === 'join' && r.id) {
    history.replaceState(null, '', '#/trips');
    if (S.profile && S.settings) setTimeout(() => acceptInvite(r.id), 0);
    else pref.set(K.invite, r.id);
  }
  if (S.user === undefined) return loadingView();
  if (S.user === null) return loginView();
  if (S.profile === undefined) return loadingView(S.busy);
  if (S.profile === null) return familySetupView();
  if (!S.settings) return loadingView(S.busy);
  if (S.welcome) return welcomeView();
  syncTrip(r.view === 'trip' ? r.id || null : null);
  if (r.view === 'trip' && r.id) return tripView(r.id, r.tab);
  if (r.view === 'library') {
    if (kidDevice()) { history.replaceState(null, '', '#/trips'); return tripsView(); }
    return libraryView();
  }
  if (r.view === 'template' && r.id) {
    if (kidDevice()) { history.replaceState(null, '', '#/trips'); return tripsView(); }
    return templateView(r.id);
  }
  // Templates live in the Library now; old links still work.
  if (r.view === 'templates') { history.replaceState(null, '', '#/library'); return libraryView(); }
  if (r.view === 'settings') return r.id === 'games' ? gamesView() : kidDevice() ? kidSettingsView() : r.id === 'devices' ? devicesView() : r.id === 'feedback' ? inboxView() : settingsView();
  return tripsView();
}

function renderTabs(active) {
  const nav = $('#tabs');
  if (!active) { nav.hidden = true; document.body.classList.remove('has-tabs'); return; }
  nav.hidden = false;
  document.body.classList.add('has-tabs');
  const tabs = [['trips', 'Trips', 'map'], kidDevice() ? null : ['library', 'Library', 'books'], ['settings', 'Settings', 'gear']].filter(Boolean);
  nav.replaceChildren(...tabs.map(([k, label, ic]) =>
    h('a', { href: '#/' + k, class: 'tab' + (active === k ? ' active' : '') }, icon(ic), h('span', { text: label }))));
}

/* ================= simple views ================= */
function loadingView(msg) {
  return { key: 'loading', top: () => h('div', { class: 'splash' }, icon('mountain', 'splash-ic'), h('p', { text: msg || 'Loading your lists…' })) };
}

// New people start on Create account. The Home Screen app opens on Sign in: on an
// iPhone it can't see the account just made in Safari.
const startMode = () => (pref.get(K.hadAccount) || isStandalone() ? 'signin' : 'signup');
let loginMode = { 1: 'signup', 0: 'signin' }[pref.get(K.signup)] || startMode();
pref.remove(K.signup);
const LOCAL_DATA = K.data;
const CARRY_KEY = K.trialCarry;
const TRIAL_KEY = K.trial;
function startTrial() {
  pref.set(TRIAL_KEY, '1');
  Promise.race([track('trial_start', 'trial'), new Promise((r) => setTimeout(r, 1500))]).then(() => location.reload());
}
// Leaving the trial keeps what was made, and offers to bring it into the new account.
function endTrial(signup = true) {
  pref.remove(TRIAL_KEY);
  pref.set(CARRY_KEY, '1');
  pref.set(K.signup, signup ? '1' : '0');
  location.reload();
}
function trialBanner() {
  return h('div', { class: 'banner trial' }, icon('people'),
    h('div', { class: 'trial-main' },
      h('strong', { text: 'You’re trying PackTogether' }),
      h('span', { text: 'Lists stay on this phone. Create a free account to share them with your crew; what you made comes with you.' })),
    btn('Create account', () => endTrial(), 'primary small'));
}
// What was made in the trial, in the same shape as a backup file.
function trialBackup() {
  let d;
  try { d = JSON.parse(pref.get(LOCAL_DATA) || '{}'); } catch { return null; }
  const list = (p) => Object.entries(d[p] || {}).map(([id, v]) => ({ ...v, id }));
  const trips = list('trips').map((t) => { const o = { ...t }; for (const k of TRIP_SUBS) o[k] = list(`trips/${t.id}/${k}`); return o; });
  return { settings: d.meta?.settings, items: list('items'), templates: list('templates'), trips };
}
function carryCard() {
  if (!pref.get(CARRY_KEY) || !S.settings || !S.loaded.items || !S.loaded.trips) return null;
  const data = trialBackup();
  if (!data || !data.trips.length) { pref.remove(CARRY_KEY); return null; }
  const done = () => { pref.remove(CARRY_KEY); render(); };
  const n = data.trips.length;
  return h('section', { class: 'card carry' },
    h('div', { class: 'card-head' }, h('h3', {}, icon('suitcase'), 'Bring over your trial?')),
    h('p', { class: 'hint', text: `You made ${n} trip${n > 1 ? 's' : ''} while trying the app. Add ${n > 1 ? 'them' : 'it'} and your Library to this account?` }),
    h('div', { class: 'btn-row' },
      btn('Bring it over', () => { mergeBackup(data); pref.remove(LOCAL_DATA); track('trial_carry'); toast('Your trial lists are here'); done(); }, 'primary small'),
      btn('No thanks', done, 'small')));
}

let loginEmail = ''; // kept when switching between Create account and Sign in
function loginView() {
  const signup = loginMode === 'signup';
  const invited = !!pref.get(K.invite);
  const email = textInput(loginEmail, 'you@example.com', 'email');
  email.addEventListener('input', () => { loginEmail = email.value; });
  email.autocomplete = 'username';
  const pw = textInput('', signup ? 'At least 6 characters' : 'Password', 'password');
  pw.autocomplete = signup ? 'new-password' : 'current-password';
  const name = textInput('', 'e.g. David');
  name.autocomplete = 'given-name';
  const err = h('p', { class: 'error' });
  const submit = async (e) => {
    e.preventDefault();
    err.textContent = '';
    const n = name.value.trim();
    try {
      if (signup) {
        if (!n) { err.textContent = 'Enter your name.'; return; }
        await st().signUp(email.value.trim(), pw.value, n);
        track('signup');
        S.user = { ...(S.user || {}), name: n };
      } else {
        await st().signIn(email.value.trim(), pw.value);
      }
    } catch (ex) { err.textContent = friendlyError(ex); }
  };
  const reset = async () => {
    if (!email.value.trim()) { err.textContent = 'Enter your email first.'; return; }
    try { await st().resetPassword(email.value.trim()); toast('Password reset email sent.'); } catch (ex) { err.textContent = friendlyError(ex); }
  };
  const swap = () => { loginMode = signup ? 'signin' : 'signup'; shellKey = null; render(); };
  return {
    key: 'login-' + loginMode,
    top: () => [
      h('div', { class: 'login-hero' }, h('img', { class: 'login-logo', src: 'icons/icon-512.png', alt: '' }), h('h1', { text: 'PackTogether' }),
        h('p', { class: 'tagline', text: 'Get the whole crew packed' }),
        h('p', { text: invited ? 'You’ve been invited. Create a free account to join, or sign in if you have one.' : 'Shared packing lists and trip plans for your crew.' })),
      invited ? null : h('div', { class: 'try-first' },
        btn('Try it first, no account needed', startTrial, 'small', 'compass')),
      h('form', { class: 'card login', onsubmit: submit },
        h('div', { class: 'segmented full' },
          h('button', { type: 'button', class: signup ? '' : 'on', onclick: () => signup && swap() }, 'Sign in'),
          h('button', { type: 'button', class: signup ? 'on' : '', onclick: () => !signup && swap() }, 'Create account')),
        signup ? field('Your name', name, 'Shown next to items you check off.') : null,
        field('Email', email), field('Password', pw),
        err,
        h('button', { class: 'btn primary', type: 'submit' }, signup ? 'Create account' : 'Sign in'),
        signup ? null : h('button', { class: 'btn link', type: 'button', onclick: reset }, 'Forgot password?')),
      isStandalone() ? null : h('button', { class: 'btn link install-link', type: 'button', onclick: () => installSheet() }, icon('phone'), 'How to add PackTogether to your phone'),
    ],
  };
}

/* ================= family setup ================= */
function familySetupView() {
  const fam = keptInput('family-setup:name', 'e.g. The Smiths, Ski buddies', null, `${S.user.name}’s crew`);
  const code = keptInput('family-setup:code', 'Paste an invite link or code', null);
  const err = h('p', { class: 'error' });
  const create = async () => {
    const n = fam.value.trim();
    if (!n) { err.textContent = 'Give your crew a name.'; return; }
    try {
      S.busy = 'Setting up your crew…'; S.profile = undefined; render();
      await st().createHousehold(n);
      await afterProfile({ householdId: st().hid });
    } catch (ex) { S.profile = null; S.busy = null; toast(friendlyError(ex)); render(); }
  };
  const join = () => {
    const c = code.value.trim().split('/').pop();
    if (!c) { err.textContent = 'Paste the link or code you were sent.'; return; }
    pref.set(K.invite, c);
    resolveProfile();
  };
  return {
    key: 'family-setup',
    top: () => [
      h('div', { class: 'login-hero' }, icon('people', 'login-ic'), h('h1', { text: `Welcome, ${S.user.name}` }),
        h('p', { text: 'Your crew shares one Library and its own private trips.' })),
      h('section', { class: 'card login' },
        h('h3', { text: 'Start a crew' }),
        field('Crew name', fam), btn('Create crew', create, 'primary', 'plus')),
      h('section', { class: 'card login' },
        h('h3', { text: 'Joining someone’s crew?' }),
        h('p', { class: 'hint', text: 'Ask them for an invite link from Settings → Your crew, then open it or paste it here.' }),
        h('div', { class: 'add-line' }, code, btn('Join', join))),
      err,
      h('button', { class: 'btn link', type: 'button', onclick: signOutHere }, 'Sign out'),
    ],
  };
}

// Right after joining a crew: the crew may already pack for you under another name
// ("Sam" for Samantha). Pick it once so your list opens first.
let askWho = false;
function askWhichTraveler() {
  if (!askWho || !S.settings || !S.household) return;
  askWho = false;
  const ppl = S.settings.people, names = ppl.map((p) => p.name);
  if (names.includes(myCrewName())) return;
  const taken = [...Object.values(S.household.members || {}), ...Object.values(S.settings.iam || {})];
  const open = humans(names).filter((n) => !taken.includes(n));
  const me = S.user.name;
  const add = () => { const now = S.settings.people; if (!now.some((p) => p.name === me)) st().update('meta/settings', { people: [...now, { name: me, kind: 'adult' }] }); };
  if (!open.length) { add(); return; }
  const pick = choiceChips([...open.map((n) => [n, n]), ['', 'I’m not listed']], sameFirstName(open, me) ?? null);
  const save = () => {
    const n = pick.getValue();
    if (n == null) { toast('Pick your name.'); return; }
    if (n) st().update('meta/settings', { [`iam.${st().me}`]: n }); else add();
    close();
  };
  const close = openSheet('Which traveler are you?', [
    h('p', { text: 'Your crew already packs for these people. Pick yourself and your list opens first.' }), pick,
  ], [btn('Save', save, 'primary')]);
}

// Someone new who came for a trip goes straight to it, not to "Who travels with you?".
let cameForTrip = false;

// After sign-in: find the user's family (joining or claiming one if needed).
async function resolveProfile() {
  S.profile = undefined; render();
  const pending = pref.get(K.invite);
  let profile, invite = null;
  try {
    profile = await st().getProfile();
    if (pending && st().mode === 'firebase') {
      invite = await st().getInvite(pending);
      if (!invite) { pref.remove(K.invite); toast('That invite link isn’t valid anymore.'); }
    }
    if (invite?.type === 'household' && profile?.householdId !== invite.householdId) {
      const ok = !profile || confirm('Join this crew? You’ll see their Library and trips instead of your own. Yours are kept: leave the crew in Settings to go back to them.');
      if (ok) { await st().joinHousehold(pending, invite); profile = { householdId: invite.householdId }; askWho = true; toast('You joined the crew'); afterJoinInstall(); }
      pref.remove(K.invite);
    }
    if (!profile) {
      // The original family's two accounts carry over automatically.
      try { await st().claimLegacy(); profile = { householdId: 'family' }; } catch { profile = null; }
    }
    if (!profile && st().mode === 'firebase') {
      // Everyone else gets their own crew straight away; joining one stays possible from an invite.
      S.busy = 'Setting up your crew…'; render();
      try { await st().createHousehold(`${S.user?.name || 'My'}’s crew`); profile = { householdId: st().hid }; cameForTrip = invite?.type === 'trip'; S.welcome = !cameForTrip; } catch { profile = null; }
    }
  } catch (ex) {
    S.profile = null; toast(friendlyError(ex)); render(); return;
  }
  if (!profile) { S.profile = null; render(); return; }
  await afterProfile(profile);
}

async function afterProfile(profile) {
  st().setHousehold(profile.householdId);
  if (profile.householdId === 'family' && st().mode === 'firebase') {
    try {
      const hh = await st().getDoc('households/family');
      if (!hh?.migratedTrips) {
        S.busy = 'Moving your trips to the new sharing setup…'; render();
        await st().migrateLegacyTrips();
        st().update('households/family', { migratedTrips: Date.now() });
      }
    } catch (ex) { toast('Could not move your trips: ' + friendlyError(ex)); }
  }
  S.busy = null;
  S.profile = profile;
  startData();
  render();
  const pending = pref.get(K.invite);
  if (pending && !S.welcome) setTimeout(() => acceptInvite(pending), 600);
}

/* ================= welcome: who travels with you? ================= */
// Shown once, right after a new crew is created (not to people joining one).
function welcomeView() {
  const s = S.settings;
  const newPerson = keptInput('welcome:person', 'Name of a person or pet', () => add());
  const newKind = kept('welcome:kind', () => kindInput());
  const save = (people) => st().update('meta/settings', { people });
  const add = () => {
    const n = newPerson.value.trim();
    if (!n || s.people.some((x) => lc(x.name) === lc(n))) return;
    save([...s.people, { name: n, kind: newKind.getValue() }]);
    resetKept('welcome:kind'); // the next one starts as an adult
    newPerson.value = '';
    setTimeout(() => $('.welcome-add input')?.focus(), 50);
  };
  const done = () => {
    S.welcome = false; shellKey = null; render();
    const pending = pref.get(K.invite);
    if (pending) setTimeout(() => acceptInvite(pending), 300);
  };
  const others = s.people.length > 1;
  return {
    key: 'welcome',
    top: () => [
      h('div', { class: 'login-hero' }, icon('people', 'login-ic'), h('h1', { text: 'Who travels with you?' }),
        h('p', { text: 'Add the people and pets you pack for. Kids get kid items and pets get pet items.' })),
      h('section', { class: 'card login' },
        h('div', { class: 'people' }, s.people.map((p, i) => h('div', { class: 'person' },
          isPetKind(p.kind) ? h('span', { class: 'avatar sm pet' }, icon('dog')) : h('span', { class: 'avatar sm', text: p.name.slice(0, 2).toUpperCase() }),
          h('span', { class: 'person-name', text: p.name === S.user?.name ? `${p.name} (you)` : p.name }),
          (() => {
            const sel = selectEl(KINDS, p.kind || 'adult');
            sel.addEventListener('change', () => { const ppl = [...s.people]; ppl[i] = { ...p, kind: sel.value }; save(ppl); });
            return sel;
          })(),
          p.name === S.user?.name ? null : iconBtn('trash', 'Remove ' + p.name, () => save(s.people.filter((_, j) => j !== i)), 'small')))),
        h('div', { class: 'add-person welcome-add' }, newPerson, h('div', { class: 'add-person-row' }, newKind, btn('Add', add, '', 'plus'))),
        btn(others ? 'Done' : 'Skip for now', done, others ? 'primary' : '')),
      h('p', { class: 'sub center', text: 'You can change this any time in Settings → Travelers.' }),
    ],
  };
}

async function acceptInvite(code) {
  pref.remove(K.invite);
  if (st().mode !== 'firebase') { toast('Invites need an account. See SETUP.md.'); return; }
  try {
    const invite = await st().getInvite(code);
    if (!invite) { toast('That invite link isn’t valid anymore.'); return; }
    if (invite.type === 'household') {
      if (invite.householdId === st().hid) { toast('You’re already in this crew'); return; }
      pref.set(K.invite, code);
      track('invite_join');
      stopData(); resolveProfile();
      return;
    }
    const known = S.trips.find((t) => t.id === invite.tripId);
    if (known) { location.hash = `#/trip/${invite.tripId}/pack`; if (unlinked(known)) setTimeout(() => joinTripSheet(invite.tripId), 900); return; }
    await st().joinTrip(code, invite, invite.personal ? S.user.name : S.household?.name || `${S.user.name}’s crew`, !!invite.personal);
    toast('You joined the trip');
    track('invite_join');
    location.hash = `#/trip/${invite.tripId}/pack`;
    // The trip can take a moment to arrive after joining. So can a new account's
    // starter Library, which their list is made from. Saying who you are comes first;
    // the Trips screen has a "Get the app" card.
    const ready = () => S.trips.some((t) => t.id === invite.tripId) && S.settings && S.loaded.items && (S.items.length || !cameForTrip);
    const ask = (tries) => setTimeout(() => (ready() ? joinTripSheet(invite.tripId) : tries ? ask(tries - 1) : afterJoinInstall()), 900);
    ask(20);
  } catch (ex) {
    toast(friendlyError(ex));
    // The trip is gone, so set up like anyone else new.
    if (cameForTrip) { cameForTrip = false; S.welcome = true; render(); }
  }
}

// Links open in Safari, not the home-screen app, so let people paste them too.
function pasteInviteSheet() {
  const input = textInput('', 'Paste the invite link');
  const go = () => {
    const c = input.value.trim().replace(/\/+$/, '').split('/').pop();
    if (!c) return;
    close();
    acceptInvite(c);
  };
  const close = openSheet('Join with an invite', [
    h('p', { class: 'hint', text: 'Paste the link someone texted you, for a shared trip or their crew.' }),
    h('div', { class: 'add-line' }, input, btn('Join', go, 'primary')),
  ]);
  setTimeout(() => input.focus(), 250);
}

// On a shared phone the next person shouldn't inherit this one's settings.
// Signing out also takes this device off the crew's device list.
async function signOutHere() {
  leaving = true;
  if (st().mode === 'firebase' && !st().trial && st().hid) {
    await Promise.race([st().drop('devices/' + deviceId()).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
  }
  forgetPerson(); st().signOut();
}

export function familyInvite(message) {
  if (st().mode !== 'firebase') { toast('Sharing needs an account. See SETUP.md.'); return; }
  st().createInvite({ type: 'household' })
    .then((code) => { track('invite_send'); return shareLink(inviteUrl(code), inviteText(message || 'Join our crew on PackTogether so we can pack together.')); })
    .catch((ex) => toast(friendlyError(ex)));
}

// Back to your own crew. This one keeps its trips and Library.
async function leaveCrew() {
  const name = S.household?.name || 'this crew';
  if (!navigator.onLine) { toast('You need a connection to leave a crew.'); return; }
  if (!confirm(`Leave “${name}”? You go back to your own Library and trips. “${name}” keeps its trips, and you won’t see them anymore. Your other devices will need to sign in again.`)) return;
  // Stop listening first: this device leaving the crew's list would look like someone removed it.
  const names = [S.user.name, myCrewName()];
  stopData();
  S.busy = 'Leaving the crew…'; render();
  try {
    await st().leaveCrew(deviceId());
    if (!names.includes(profile().person)) setProfile({ person: '', pin: '' });
    location.hash = '#/trips';
    await afterProfile({ householdId: st().hid });
    toast(`You left ${name}`);
  } catch (ex) { S.busy = null; toast(friendlyError(ex)); resolveProfile(); }
}

/* ================= trips dashboard ================= */
function tripsView() {
  const today = todayStr();
  const endOf = (t) => t.endDate || t.startDate || '';
  const upcoming = S.trips.filter((t) => !t.startDate || endOf(t) >= today)
    .sort((a, b) => (a.startDate || '9999').localeCompare(b.startDate || '9999') || (b.createdAt || 0) - (a.createdAt || 0));
  const past = S.trips.filter((t) => t.startDate && endOf(t) < today).sort((a, b) => endOf(b).localeCompare(endOf(a)));
  const hello = S.user?.name && S.user.name !== 'Me' ? `Hi, ${profile().person || S.user.name}` : 'Your trips';
  return {
    key: 'trips', tab: 'trips',
    header: () => bar('Trips', { actions: [iconBtn('help', 'How to use PackTogether', guideSheet), kidDevice() ? null : btn('New trip', () => newTripSheet(), 'primary small', 'plus')].filter(Boolean) }),
    top: () => [
      // In a phone's browser, getting the app comes first; the guide after.
      installCard() || guideCard(),
      h('div', { class: 'page-intro' }, h('span', { class: 'eyebrow', text: hello }),
        h('p', { text: upcoming.length ? `${upcoming.length} trip${upcoming.length > 1 ? 's' : ''} on the calendar.` : 'Where to next?' })),
      reminderBanners(upcoming),
      kidDevice() ? null : reviewBanners(past),
      st().trial ? trialBanner() : st().mode === 'local' ? h('div', { class: 'banner' }, icon('compass'), h('span', { text: 'Demo mode: lists are saved on this device only. See SETUP.md to turn on accounts and sharing.' })) : null,
      carryCard(),
      upcoming.length ? h('div', { class: 'trip-list' }, upcoming.map(tripCard)) : null,
      !S.trips.length && S.loaded.trips ? h('div', { class: 'empty-state' }, icon('tent', 'empty-ic'),
        h('h3', { text: 'No trips yet' }), h('p', { text: 'Create a trip and the packing list builds itself from your Library.' }),
        btn('Plan a trip', () => newTripSheet(), 'primary', 'plus')) : null,
      past.length ? [h('h2', { class: 'section-title', text: 'Past trips' }), h('div', { class: 'trip-list past' }, past.map(tripCard))] : null,
      st().mode === 'firebase' ? h('div', { class: 'list-footer' }, btn('Got an invite? Paste the link', pasteInviteSheet, 'small', 'link')) : null,
    ],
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
    top: () => [
      h('div', { class: 'page-intro' }, h('span', { class: 'eyebrow', text: `${S.items.length} items` }), h('p', { text: 'Your master gear list. New trips pull from here by trip type.' })),
      templatesCard(),
    ],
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
                h('span', { class: 'meta', text: [WHO_SHORT[it.who] || it.who, f.type === 'All' ? typesLabel(it.tripTypes) : null, it.notes].filter(Boolean).join(' · ') }))),
            review ? iconBtn('x', `Take ${it.name} off ${f.type}`, () => dropFromType(it, f.type), 'small drop') : null))))),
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
  it = it || { name: '', category: S.lf.category !== 'All' ? S.lf.category : packCategories()[0], who: 'each', qty: '', notes: '', tripTypes: S.lf.type !== 'All' ? [S.lf.type] : [] };
  const name = textInput(it.name, 'Item name');
  const cat = selectEl([...new Set([...S.settings.categories, it.category])].map((c) => [c, c]), it.category);
  const whoOpts = [...Object.entries(WHO), ...S.settings.people.map((p) => [p.name, 'Only ' + p.name])];
  if (!whoOpts.some(([v]) => v === it.who)) whoOpts.push([it.who, it.who]);
  const who = selectEl(whoOpts, it.who);
  const qty = textInput(it.qty, 'e.g. 2, or 1 per day');
  const notes = textInput(it.notes, 'Optional');
  const types = chipPicker(S.settings.tripTypes, it.tripTypes || [], null, (t) => typeTheme(t).icon);
  const when = whenField(cat, isTodo(it) ? todoWhen(it) : 'day');
  const save = () => {
    const n = name.value.trim();
    if (!n) { toast('Enter an item name.'); return; }
    if (!types.getValue().length) { toast('Pick at least one trip type.'); return; }
    const data = { name: n, category: cat.value, who: who.value, qty: qty.value.trim(), notes: notes.value.trim(), tripTypes: types.getValue(), todo: when.value() };
    if (isNew) st().add('items', data); else st().update('items/' + it.id, data);
    close();
  };
  const del = () => { if (!confirm(`Delete “${it.name}” from the library? Existing trips are not affected.`)) return; st().remove('items/' + it.id); close(); };
  const close = openSheet(isNew ? 'New library item' : 'Edit library item', [
    field('Item', name), field('Category', cat), when.el,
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

// Adds missing starter items. Trip types this crew didn't have yet also go onto the
// items it already has (Water bottle gets "Day Hike"), so a new type's list is whole.
// Types on its list now are left alone: someone may have taken an item off on purpose.
function loadStarter() {
  if (!S.loaded.items) { toast('Your Library is still loading. Try again in a second.'); return; }
  const s = S.settings;
  const cats = [...new Set([...s.categories, ...STARTER_SETTINGS.categories])];
  // A crew's own "day hike" counts as Day Hike.
  const own = new Map(s.tripTypes.map((t) => [lc(t), t]));
  const newTypes = STARTER_SETTINGS.tripTypes.filter((t) => !own.has(lc(t)));
  const starters = new Map(STARTER_ITEMS.map((i) => [lc(i.name), i]));
  const have = new Set(S.items.map((i) => lc(i.name)));
  const add = STARTER_ITEMS.filter((i) => !have.has(lc(i.name))).map((i) => ({ ...i, tripTypes: i.tripTypes.map((t) => own.get(lc(t)) || t) }));
  const tag = S.items.flatMap((mine) => {
    const more = (starters.get(lc(mine.name))?.tripTypes || []).filter((t) => newTypes.includes(t) && !(mine.tripTypes || []).includes(t));
    return more.length ? [{ id: mine.id, data: { tripTypes: [...(mine.tripTypes || []), ...more] } }] : [];
  });
  if (add.length) st().addMany('items', add);
  if (tag.length) st().updateMany('items', tag);
  if (cats.length !== s.categories.length || newTypes.length) st().update('meta/settings', { categories: cats, tripTypes: [...s.tripTypes, ...newTypes] });
  const did = [newTypes.length ? `${newTypes.length} trip type${newTypes.length > 1 ? 's' : ''}` : '', add.length ? `${add.length} starter item${add.length > 1 ? 's' : ''}` : ''].filter(Boolean);
  toast(did.length ? `Loaded ${did.join(' and ')}` : 'All starter items are already in your library');
}

/* ================= delete account ================= */
function deleteAccountSheet() {
  const others = Object.keys(S.household?.members || {}).length > 1;
  const typed = textInput('', 'Type DELETE');
  const pw = textInput('', 'Your password', 'password');
  const status = h('p', { class: 'hint' });
  let busy = false;
  const go = async () => {
    if (busy) return;
    if (typed.value.trim().toUpperCase() !== 'DELETE') { toast('Type DELETE to confirm.'); typed.focus(); return; }
    if (!pw.value) { toast('Enter your password.'); pw.focus(); return; }
    busy = true; deleting = true;
    try {
      await st().deleteAccount(pw.value, (t) => { status.textContent = t; }, deviceId());
      close();
      toast('Your account is deleted.');
    } catch (e) {
      busy = false; deleting = false;
      status.textContent = '';
      toast(e?.code === 'auth/wrong-password' || e?.code === 'auth/invalid-credential' ? 'That password isn’t right.' : friendlyError(e));
    }
  };
  const close = openSheet('Delete account', [
    h('p', { text: 'This permanently deletes your account and can’t be undone.' }),
    h('ul', { class: 'plain-list' },
      h('li', { text: 'Your “Just me” trips are deleted, also for anyone you invited to them.' }),
      others
        ? h('li', { text: 'Your crew keeps its Library, templates and crew trips. You’re removed from the crew.' })
        : h('li', { text: 'You’re the last one in your crew, so its Library, templates, travelers and crew trips are deleted too.' }),
      h('li', { text: others ? 'Trips other crews shared with you stay with them.' : 'Trips other crews shared with you stay with them, minus your crew’s items.' })),
    h('p', { class: 'hint', text: 'Want a copy first? Use Export backup in Settings → Advanced.' }),
    field('To confirm, type DELETE', typed), field('Password', pw), status,
  ], [btn('Cancel', () => close()), btn('Delete my account', go, 'danger')]);
}

// Trip types in a Library row as short text (the icons live in the item's sheet).
function typesLabel(types = []) {
  if (!types.length) return 'No trip types';
  if (types.length === S.settings.tripTypes.length && types.length > 2) return 'All trip types';
  return types.length <= 2 ? types.join(', ') : `${types.slice(0, 2).join(', ')} +${types.length - 2}`;
}

/* ================= templates (a section of the Library) ================= */
function templatesCard() {
  const tpls = [...S.templates].sort(byName);
  if (!tpls.length) return null; // appears once a trip is saved as a template
  const hint = h('p', { class: 'hint', text: 'A template is a trip checklist you’ve tuned and saved. Tap one to change it. To make one, open a trip, tap •••, then Save as template.' });
  return h('details', { class: 'card tpl-section', open: tpls.length > 0 && tpls.length <= 3 },
    h('summary', {}, h('span', { class: 'cat-ic', style: '--c:var(--slate)' }, icon('layers')), h('span', { class: 'guide-title', text: 'Templates' }),
      h('span', { class: 'group-count', text: String(tpls.length) }), icon('down', 'chev')),
    tpls.length ? h('div', { class: 'tpl-list' }, tpls.map((t) => {
      const th = typeTheme((t.tripTypes || [])[0]);
      return h('a', { class: 'tpl-row', href: '#/template/' + t.id },
        h('span', { class: 'cat-ic', style: `--c:${th.color}` }, icon(th.icon)),
        h('span', { class: 'tpl-main' },
          h('span', { class: 'tpl-name', text: t.name }),
          h('span', { class: 'meta', text: `${(typedTemplate(t).entries || []).length} items · ${(t.tripTypes || []).join(', ')}` })),
        icon('back', 'chev-right'));
    })) : null,
    hint);
}

/* ================= games settings (own screen) ================= */
function gamesView() {
  return {
    key: 'settings-games', tab: 'settings',
    header: () => bar('Games', { back: '#/settings' }),
    top: () => gameSettingsCard(),
  };
}

// Devices & games: who uses this device, the crew's devices, and the games.
function devicesView() {
  const crew = st().mode === 'firebase' && !st().trial;
  return {
    key: 'settings-devices', tab: 'settings',
    header: () => bar('Devices & games', { back: '#/settings' }),
    top: () => [
      deviceCard(),
      crew ? h('section', { class: 'card' }, devicesList() || h('p', { class: 'hint', text: 'No devices yet.' }), planLine()) : null,
      gameSettingsCard(),
    ],
  };
}


/* ================= this device ================= */
// Who uses this device. Set to a kid, it locks the grown-up settings with a PIN.
function deviceCard() {
  const kind = deviceKind();
  const others = humans(S.settings.people.map((p) => p.name)).filter((n) => n !== S.user.name && n !== myCrewName());
  const sel = selectEl([['', `${S.user.name} (you)`], ...others.map((n) => [n, kindOf(n) === 'kid' ? `${n} (kid)` : n])], profile().person);
  sel.setAttribute('aria-label', 'Who uses this device');
  sel.addEventListener('change', () => chooseDevicePerson(sel.value));
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h3', {}, icon('phone'), 'This device')),
    h('p', { class: 'hint', text: `Who uses this ${kind}? Their list opens first and their check-offs count for them. Set it to a kid and the grown-up settings lock with a PIN, so they can use your account safely.` }),
    field('Used by', sel));
}

async function chooseDevicePerson(name) {
  const kind = deviceKind();
  if (name && kindOf(name) === 'kid') {
    const pin = prompt(`Choose a 4-digit PIN. You'll need it to unlock the grown-up settings on this ${kind}.`);
    if (pin == null) { render(); return; }
    if (!/^\d{4}$/.test(pin.trim())) { toast('The PIN needs exactly 4 numbers.'); render(); return; }
    if (prompt('Type the PIN again') !== pin) { toast('The PINs didn’t match. Try again.'); render(); return; }
    setProfile({ person: name, pin: await hashPin(pin.trim()) });
    setGamePrefs({ kid: true });
    toast(`This ${kind} is now ${name}’s. Grown-up settings are locked.`);
    location.hash = '#/trips';
  } else {
    setProfile({ person: name, pin: '' });
    toast(name ? `This ${kind} is now ${name}’s.` : `This ${kind} is yours again.`);
  }
  syncDevice(); render();
}

// Settings on a kid's device: who it belongs to and the way back.
function kidSettingsView() {
  const name = profile().person, kind = deviceKind();
  const unlock = async () => {
    const pin = prompt('Grown-up PIN');
    if (pin == null) return;
    if (!(await pinMatches(pin.trim()))) { toast('That’s not the PIN.'); return; }
    setProfile({ person: '', pin: '' });
    setGamePrefs({ kid: false });
    toast(`Unlocked. This ${kind} is yours again.`);
    syncDevice(); render();
  };
  const forgot = () => {
    if (confirm(`Sign out of this ${kind}? You’ll need the account password to sign back in. Lists and trips aren’t affected.`)) signOutHere();
  };
  return {
    key: 'settings-kid', tab: 'settings',
    header: () => bar('Settings'),
    top: () => [
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('lock'), `${name}’s ${kind}`)),
        h('p', { class: 'hint', text: `Grown-up settings are locked on this ${kind}. Ask a grown-up to unlock them.` }),
        h('div', { class: 'btn-row' }, btn('Unlock', unlock, 'primary', 'lock'), btn('Forgot the PIN?', forgot, 'link'))),
      h('a', { class: 'card settings-row', href: '#/settings/games' },
        h('span', { class: 'cat-ic', style: '--c:var(--rust)' }, icon('star')),
        h('span', { class: 'settings-row-main' }, h('strong', { text: 'Games' }), h('span', { class: 'muted', text: gamesSummary() })),
        icon('back', 'chev-right')),
    ],
  };
}

// Each signed-in device keeps a small entry in the crew's device list, updated
// at most once a day (or when it changes hands).
function syncDevice() {
  if (st().mode !== 'firebase' || st().trial || !st().hid || !S.devices || leaving || deleting) return;
  const id = deviceId(), p = profile();
  const mine = S.devices.find((d) => d.id === id);
  const want = { label: `${p.person || S.user.name}’s ${deviceKind()}`, person: p.person || '', kid: kidDevice(), by: S.user.name, kind: deviceKind(), lastSeen: today() };
  if (!mine) st().set('devices/' + id, { ...want, createdAt: Date.now() });
  else if (Object.keys(want).some((k) => mine[k] !== want[k])) st().update('devices/' + id, want);
}

const ago = (day) => {
  if (!day) return '';
  const n = Math.round((Date.parse(today()) - Date.parse(day)) / 864e5);
  return n <= 0 ? 'used today' : n === 1 ? 'used yesterday' : `used ${n} days ago`;
};
function devicesList() {
  const list = [...(S.devices || [])].sort((a, b) => (b.lastSeen || '').localeCompare(a.lastSeen || ''));
  if (!list.length) return null;
  const me = deviceId();
  return h('div', { class: 'devices' },
    h('h4', { class: 'shelf-head', text: 'Devices' }),
    list.map((d) => h('div', { class: 'person device' },
      h('span', { class: 'avatar sm' }, icon(d.kid ? 'kid' : 'phone')),
      h('span', { class: 'person-name' }, h('span', { text: d.label || 'Device' }),
        h('span', { class: 'muted small', text: [d.id === me ? 'this device' : '', d.person ? `signed in as ${d.by}` : '', ago(d.lastSeen)].filter(Boolean).join(' · ') })),
      d.id === me ? null : iconBtn('trash', 'Remove ' + (d.label || 'device'), () => {
        if (confirm(`Remove “${d.label || 'this device'}”? It’s signed out the next time it opens PackTogether.`)) st().remove('devices/' + d.id);
      }, 'small'))),
    h('p', { class: 'hint', text: 'Every phone, tablet or computer signed in to your crew. Remove one you don’t recognize.' }));
}

// The crew's plan. Nothing is limited during the beta; this is what a paid
// plan will check later.
function planLine() {
  const hh = S.household;
  if (!hh) return null;
  const adults = Object.keys(hh.members || {}).length, max = hh.maxAdults || 6;
  return h('p', { class: 'hint', text: `Beta: free while we test · ${adults} of ${max} adult accounts` });
}

/* ================= settings ================= */
function settingsView() {
  const s = S.settings;
  const saveSettings = (patch) => st().update('meta/settings', patch);
  const nameInput = keptInput('settings:name', 'Your name', null, S.user.name);

  const listEditor = (title, singular, values, key, ic, hint) => {
    const add = keptInput('settings:' + key, 'New ' + singular, () => doAdd());
    const doAdd = () => { const v = add.value.trim(); if (!v || values.includes(v)) return; saveSettings({ [key]: [...values, v] }); add.value = ''; };
    return h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', {}, icon(ic), title)), hint ? h('p', { class: 'hint', text: hint }) : null,
      h('div', { class: 'tag-list' }, values.map((v, i) => h('span', { class: 'tag' }, v,
        i > 0 ? h('button', { type: 'button', 'aria-label': 'Move up', onclick: () => { const a = [...values]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; saveSettings({ [key]: a }); } }, '↑') : null,
        h('button', { type: 'button', 'aria-label': 'Remove ' + v, onclick: () => { if (confirm(`Remove “${v}”? Items already using it keep it.`)) saveSettings({ [key]: values.filter((x) => x !== v) }); } }, '✕')))),
      h('div', { class: 'add-line' }, add, btn('Add', doAdd)));
  };

  const newPerson = keptInput('settings:person', 'Name of a person or pet', () => addPerson());
  const newKind = kept('settings:kind', () => kindInput());
  const addPerson = () => {
    const n = newPerson.value.trim();
    if (!n || s.people.some((p) => p.name === n)) return;
    saveSettings({ people: [...s.people, { name: n, kind: newKind.getValue() }] });
    resetKept('settings:kind');
    newPerson.value = '';
  };

  const travelers = () => h('section', { class: 'card' },
      h('div', { class: 'card-head' }, h('h3', {}, icon('people'), 'Travelers')),
      h('p', { class: 'hint', text: 'The people and pets you pick from when you plan a trip. Kids get “Kids only” items and pets get pet items (dog, cat or other pet). Everyone else counts as an adult.' }),
      h('div', { class: 'people' }, s.people.map((p, i) => h('div', { class: 'person' },
        isPetKind(p.kind) ? h('span', { class: 'avatar sm pet' }, icon('dog')) : h('span', { class: 'avatar sm', text: p.name.slice(0, 2).toUpperCase() }),
        h('span', { class: 'person-name', text: p.name }),
        (() => {
          const sel = selectEl(KINDS, p.kind || 'adult');
          sel.addEventListener('change', () => { const ppl = [...s.people]; ppl[i] = { ...p, kind: sel.value }; saveSettings({ people: ppl }); });
          return sel;
        })(),
        iconBtn('trash', 'Remove ' + p.name, () => { if (confirm(`Remove ${p.name}? Existing trip items keep the name.`)) saveSettings({ people: s.people.filter((_, j) => j !== i) }); }, 'small')))),
      h('div', { class: 'add-person' }, newPerson, h('div', { class: 'add-person-row' }, newKind, btn('Add', addPerson, '', 'plus'))));

  return {
    key: 'settings', tab: 'settings',
    header: () => bar('Settings', { actions: [iconBtn('help', 'How to use PackTogether', guideSheet)] }),
    top: () => [
      st().trial ? h('section', { class: 'card' },
        h('p', { class: 'hint', text: 'Trying it out: lists are saved on this phone only.' }),
        h('div', { class: 'btn-row' }, btn('Create a free account', () => endTrial(), 'primary small'), btn('I already have one', () => endTrial(false), 'small'))) : null,
      travelers(),
      st().mode === 'firebase' ? h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('home'), S.household?.name || 'Your crew')),
        h('p', { class: 'hint', text: 'Everyone in your crew shares this Library, your templates and your trips. Trips you share with other crews are the only thing they can see.' }),
        h('div', { class: 'people' }, Object.values(S.household?.members || {}).map((n) => h('div', { class: 'person' },
          h('span', { class: 'avatar sm', text: n.slice(0, 2).toUpperCase() }), h('span', { class: 'person-name', text: n })))),
        h('div', { class: 'btn-row' },
          btn('Invite to crew', () => familyInvite(), 'primary', 'people'),
          btn('Rename', () => { const n = prompt('Crew name', S.household?.name || ''); if (n && n.trim()) st().update(`households/${st().hid}`, { name: n.trim() }); }, '', 'edit'),
          // Only for people who joined someone else's crew, and never the last one in it.
          st().me !== 'u:' + st().hid && Object.keys(S.household?.members || {}).length > 1 ? btn('Leave crew', leaveCrew, 'danger') : null)) : null,
      h('a', { class: 'card settings-row', href: '#/settings/devices' },
        h('span', { class: 'cat-ic', style: '--c:var(--rust)' }, icon('phone')),
        h('span', { class: 'settings-row-main' }, h('strong', { text: 'Devices & games' }), h('span', { class: 'muted', text: `This ${deviceKind()}: ${profile().person || S.user.name} · ${gamesSummary()}` })),
        icon('back', 'chev-right')),
      inboxRow(),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', {}, icon('help'), 'Your account')),
        st().trial ? null : h('p', { class: 'hint', text: st().mode === 'local' ? 'Demo mode: data is saved on this device only.' : `Signed in as ${S.user.email}` }),
        h('div', { class: 'add-line' }, nameInput, btn('Save name', async () => {
          const n = nameInput.value.trim(); if (!n) return;
          await st().setName(n); S.user = { ...S.user, name: n }; toast('Name saved'); syncDevice(); render();
        })),
        h('p', { class: 'hint', text: 'Your name shows as “packed by” on items you check off.' }),
        h('div', { class: 'stack' },
          btn('How to use PackTogether', () => guideSheet(), '', 'help'),
          btn('How to install on a phone', () => installSheet(), '', 'phone'),
          btn('Send feedback', () => feedbackSheet(), '', 'chat'),
          btn('Share PackTogether', () => shareApp(), '', 'link'),
          st().mode === 'firebase' ? btn('Sign out', signOutHere, 'danger') : null)),
      h('details', { class: 'advanced', open: S.advancedOpen || null, ontoggle: (ev) => { S.advancedOpen = ev.target.open; } },
        h('summary', { class: 'card settings-row' },
          h('span', { class: 'cat-ic', style: '--c:var(--slate)' }, icon('gear')),
          h('span', { class: 'settings-row-main' }, h('strong', { text: 'Advanced' }), h('span', { class: 'muted', text: 'Categories, trip types, starter lists, backups' })),
          icon('down', 'chev')),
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
            st().mode === 'firebase' ? btn('Delete account', deleteAccountSheet, 'danger link', 'trash') : null))),
      h('p', { class: 'sub center', text: 'PackTogether beta · Weather by Open-Meteo' }),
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
      mergeBackup(data);
      toast('Backup imported');
    } catch { toast('Could not read that file.'); }
  });
  input.click();
}

function mergeBackup(data) {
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
}

/* ================= boot ================= */
// The device can hold a saved copy saying this crew has no settings when it does (the
// listener started before they were made and missed it). Firebase then keeps trusting that
// copy, so ask the server with a different query. New settings are only made when the server
// itself says there are none: anything less could replace a crew's real ones.
async function findSettings(onFound, tries = 0) {
  const session = unsubs;
  const over = () => session !== unsubs || settingsCreated || deleting || S.settings;
  if (over()) return;
  try {
    if (st().mode === 'firebase') {
      const look = async () => (await st().getLive('meta')).find((x) => x.id === 'settings');
      let found = await look();
      if (over()) return;
      if (!found && await st().existsLive('meta/settings')) {
        found = await look();
        if (!found) throw new Error('offline'); // there, but not readable yet: try again
      }
      if (over()) return;
      if (found) { onFound(found); return; }
    }
    settingsCreated = true;
    st().set('meta/settings', { ...STARTER_SETTINGS, people: [{ name: S.user.name, kind: 'adult' }] });
    // Only a brand-new crew has no settings yet: load the starter Library
    // (if it's empty) and ask who travels with them.
    st().get('items').then((have) => { if (!have.length) st().addMany('items', STARTER_ITEMS); }).catch(() => {});
    S.welcome = !cameForTrip;
  } catch (e) {
    // Keep trying while the loading screen is up. Say so once if it's more than no signal.
    if (!tries && e.message !== 'offline' && !over()) toast(friendlyError(e));
    setTimeout(() => { if (!over()) findSettings(onFound, tries + 1); }, 4000);
  }
}

function startData() {
  if (unsubs.length) return;
  const onSettings = (d) => {
    if (!d) { findSettings(onSettings); return; }
    // "Other" was a placeholder in the first starter set; people are now
    // added by name (in Settings or while creating a trip).
    if (!d.otherRemoved && (d.people || []).some((p) => p.name === 'Other')) {
      st().update('meta/settings', { people: d.people.filter((p) => p.name !== 'Other'), otherRemoved: true });
    }
    S.settings = { ...STARTER_SETTINGS, ...d };
    setCategoryIcons(S.settings.categoryIcons);
    askWhichTraveler();
    render();
  };
  unsubs.push(
    st().watchDoc('meta/settings', onSettings),
    st().watch('items', (l) => { S.items = l; S.loaded.items = true; splitBeachLake(); render(); }),
    st().watch('templates', (l) => { S.templates = l; S.loaded.templates = true; splitBeachLake(); render(); }),
    st().watch('trips', (l) => { S.trips = l; S.loaded.trips = true; renameOldCrew(); splitBeachLake(); render(); }),
  );
  if (st().mode === 'firebase') unsubs.push(st().watchDoc(`households/${st().hid}`, (d) => {
    S.household = d;
    // Every crew is on the beta plan until paid plans exist (see planLine).
    if (d && !d.plan && !deleting && !st().trial) st().update(`households/${st().hid}`, { plan: 'beta', maxAdults: 6 });
    renameOldCrew(); askWhichTraveler(); render();
  }));
  // This crew's devices. If this one disappears from the list, someone removed
  // it: sign out here.
  if (st().mode === 'firebase' && !st().trial) {
    let seen = false;
    unsubs.push(st().watch('devices', (l) => {
      const mine = l.some((d) => d.id === deviceId());
      if (seen && !mine && !leaving && !deleting) { toast('This device was removed from your crew.'); signOutHere(); return; }
      seen = seen || mine;
      S.devices = l;
      syncDevice(); render();
    }));
  }
}

// "Beach & Lake" became two trip types, "Beach" and "Lake & Boating" (each
// gets its own look). Once everything has loaded, swap the old type for both
// in settings, the Library, templates and trips, and add the lake starters.
let beachSplit = false;
function splitBeachLake() {
  const OLD = 'Beach & Lake', NEW = ['Beach', 'Lake & Boating'];
  if (beachSplit || !S.settings?.tripTypes?.includes(OLD) || !S.loaded.items || !S.loaded.trips || !S.loaded.templates) return;
  beachSplit = true;
  const swap = (types) => [...new Set((types || []).flatMap((t) => (t === OLD ? NEW : [t])))];
  const s = S.settings;
  st().update('meta/settings', { tripTypes: swap(s.tripTypes), categories: s.categories.includes('Water Gear') ? s.categories : [...s.categories, 'Water Gear'] });
  for (const it of S.items) if ((it.tripTypes || []).includes(OLD)) st().update('items/' + it.id, { tripTypes: swap(it.tripTypes) });
  for (const t of S.templates) if ((t.tripTypes || []).includes(OLD)) st().update('templates/' + t.id, { tripTypes: swap(t.tripTypes) });
  for (const t of S.trips) if ((t.tripTypes || []).includes(OLD)) st().update('trips/' + t.id, { tripTypes: swap(t.tripTypes) });
  const have = new Set(S.items.map((i) => lc(i.name)));
  const lake = STARTER_ITEMS.filter((i) => i.tripTypes.length === 1 && i.tripTypes[0] === NEW[1] && !have.has(lc(i.name)));
  if (lake.length) st().addMany('items', lake);
}

// The original crew was saved as "Our family" (on the crew and on its shared
// trips). Rename it once, the next time one of its members opens the app.
function renameOldCrew() {
  if (st().mode !== 'firebase' || st().hid !== 'family') return;
  if (S.household?.name === 'Our family') st().update('households/family', { name: 'Our crew' });
  for (const t of S.trips) if (t.familyNames?.family === 'Our family') st().update(`trips/${t.id}`, { 'familyNames.family': 'Our crew' });
}

function stopData() {
  unsubs.forEach((u) => u());
  unsubs = [];
  clearInbox();
  syncTrip(null);
  settingsCreated = false; cameForTrip = false; deleting = false; beachSplit = false; leaving = false; S.devices = null;
  Object.assign(S, { welcome: false, profile: undefined, household: null, settings: null, items: [], templates: [], trips: [], loaded: { items: false, trips: false, templates: false } });
}

async function boot() {
  watchErrors();
  ctx.familyInvite = familyInvite;
  ctx.feedbackButton = feedbackButton;
  ctx.createAccount = () => endTrial();
  document.documentElement.style.setProperty('--topo', TOPO);
  render();
  try {
    ctx.store = await createStore();
  } catch (e) {
    $('#app').replaceChildren(h('p', { class: 'empty', text: 'Could not load. Check your connection and reopen the app. (' + (e?.message || e) + ')' }));
    return;
  }
  st().onError = (e) => { if (!leaving) toast(friendlyError(e)); };
  st().onAuth((u) => {
    stopData();
    S.user = u;
    if (u) {
      loginEmail = '';
      if (st().mode === 'firebase' && !st().trial) { pref.set(K.hadAccount, '1'); loginMode = 'signin'; }
      resolveProfile();
    }
    render();
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // A new version installs in the background; offer a one-tap refresh
    // instead of asking people to close the app (twice).
    const hadOne = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOne) showUpdateBar(); });
  }
}

function showUpdateBar() {
  if (document.querySelector('.update-bar')) return;
  document.body.append(h('button', { type: 'button', class: 'update-bar', onclick: () => location.reload() },
    icon('check'), h('span', { text: 'A new version of PackTogether is ready.' }), h('strong', { text: 'Refresh' })));
}

boot();
