// Games. Each trip has a game (trip.game, shared with everyone on it):
//  - "family": a shared scoreboard of who's most packed; the gnome announces.
// Trips with no game picked use this phone's default. Attitude and kid mode are
// per phone. The Gnome race was removed (v13v): trips and phones still set to
// "gnome" count as no game.
import { S, ctx, h, render, toast, segmented, openSheet, menuSheet, iconBtn, parseDate, isPet, people, myName, isTodo, kindOf } from './ui.js';
import { K, pref } from './prefs.js';
import { icon } from './icons.js';
import { WALK_MS } from './themes.js';
import { kidCheer, kidCelebrate } from './kidfun.js';

/* ================= device prefs ================= */
const KEY = K.game;
const DEF = { def: 'none', hide: false, kid: false, tone: 'cheeky' };
let G = null;
const load = () => {
  if (G) return G;
  try { G = { ...DEF, ...JSON.parse(pref.get(KEY) || '{}') }; } catch { G = { ...DEF }; }
  if (G.def !== 'family') G.def = 'none';
  if (G.tone === 'savage') G.tone = 'cheeky'; // Savage was removed; it becomes Heckle
  return G;
};
const save = () => { try { pref.set(KEY, JSON.stringify(G)); } catch { /* private mode */ } };
const applyKid = () => document.body.classList.toggle('kid-mode', !!load().kid);
const setPref = (patch) => { Object.assign(load(), patch); save(); applyKid(); render(); };
// Setting a device to a kid turns on kid mode.
export const setGamePrefs = setPref;
applyKid();

export const GAMES = [
  ['none', 'No game', 'Just the list.'],
  ['family', 'Crew race', 'A shared scoreboard for who’s most packed. The gnome announces.'],
];
// The game showing on this phone for a trip.
export function modeFor(trip) {
  const g = load();
  if (g.hide || !trip) return 'none';
  return (trip.game || g.def) === 'family' ? 'family' : 'none';
}
export const kidMode = () => !!load().kid;
// Short summary for the Games row in Settings.
export function gamesSummary() {
  const g = load();
  if (g.hide) return 'Hidden on this phone';
  return GAMES.find(([k]) => k === g.def)?.[1] || 'No game';
}

/* ================= outfits ================= */
const OUTFITS = ['base', 'pack', 'snow', 'beach'];
const outfitFor = (trip) => {
  const t = (trip.tripTypes || [])[0] || '';
  return /ski|snow|winter/i.test(t) ? 'snow' : /backpack|hik/i.test(t) ? 'pack' : /beach|lake|summer/i.test(t) ? 'beach' : 'base';
};

/* ================= the gnome ================= */
// One picture per outfit and mood, in gnomes/<outfit>-<mood>.webp.
const MOODS = ['confident', 'winning', 'happy', 'close', 'upset'];
export function gnomeImg(mood = 'confident', outfit = 'base', cls = '') {
  const m = MOODS.includes(mood) ? mood : 'confident';
  const o = OUTFITS.includes(outfit) ? outfit : 'base';
  return h('img', { class: 'gnome ' + cls, src: `gnomes/${o}-${m}.webp`, alt: '', draggable: 'false', decoding: 'async' });
}

/* ================= helpers ================= */
// Before You Leave entries are to-dos, not packing; games count packing only.
const packItems = () => S.t.entries.filter((e) => !isTodo(e));
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = (arr, seed) => arr[hash(seed) % arr.length];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const pct = (v) => `${Math.round(v * 100)}%`;
const DAYMS = 864e5;
export function gnomeCard(trip) {
  if (!S.t.loaded.entries) return null;
  return modeFor(trip) === 'family' ? familyCard(trip) : null;
}

/* ================= family race ================= */
const BONUS = 2; // points for each claimed shared job that's packed
const MEDALS = ['🥇', '🥈', '🥉'];
const packed = (e) => e.status === 'packed';

// Everyone (not pets) with items on the trip, best first. Finishers keep
// their finishing order; everyone else is ranked by score.
function standings(trip) {
  const fin = trip.raceFinish || {};
  const names = [...new Set([...(trip.travelers || []), ...packItems().map((e) => e.person)])].filter((n) => n && n !== 'Shared' && !isPet(n));
  const list = names.map((name) => {
    const own = packItems().filter((e) => e.person === name);
    const jobs = packItems().filter((e) => e.person === 'Shared' && e.claimedBy === name);
    const done = own.filter(packed).length;
    const jobsDone = jobs.filter(packed).length;
    const p = own.length ? done / own.length : 0;
    return { name, own: own.length, done, pct: p, jobs: jobs.length, jobsDone, bonus: jobsDone * BONUS, score: p * 100 + jobsDone * BONUS, fin: fin[name] || null };
  }).filter((r) => r.own > 0);
  list.sort((a, b) => (a.fin && b.fin ? a.fin.at - b.fin.at : a.fin ? -1 : b.fin ? 1 : b.score - a.score || a.name.localeCompare(b.name)));
  list.forEach((r, i) => { r.place = i + 1; });
  return list;
}

// Record anyone who has just reached 100% (once, shared with the family).
const pendingFinish = new Set();
function recordFinishes(trip, list) {
  const fresh = list.filter((r) => r.pct >= 1 && !r.fin && !pendingFinish.has(trip.id + '|' + r.name));
  if (!fresh.length) return;
  const raceFinish = { ...(trip.raceFinish || {}) };
  for (const r of fresh) { raceFinish[r.name] = { at: Date.now() }; pendingFinish.add(trip.id + '|' + r.name); }
  ctx.store.update(`trips/${trip.id}`, { raceFinish });
}

function daysEarly(trip, at) {
  if (!trip.startDate || !at) return null;
  const d = Math.floor((parseDate(trip.startDate).getTime() - new Date(new Date(at).toDateString()).getTime()) / DAYMS);
  return d >= 1 ? `${d} day${d > 1 ? 's' : ''} early` : d === 0 ? 'Packed on the day' : null;
}

const AQ = {
  cheeky: {
    start: ['Nobody’s packed a thing. Riveting.', 'On your marks… get set… PACK!', 'I’ve seen glaciers move faster. Somebody start.'],
    leader: ['{leader} is in the lead. Everyone else: try harder.', '{leader} is crushing it. Slow claps for the rest of you.', 'All hail {leader}, packer of things.'],
    last: ['{last} is in last place. Somebody check on {last}.', '{last}, your bag called. It’s lonely.', 'Breaking news: {last} has discovered the couch.'],
    close: ['{leader} and {second} are neck and neck!', 'Photo finish brewing between {leader} and {second}.'],
    finished: ['{name} is DONE! Show-off.', '{name} finished! The rest of you, hurry up.', 'Medal for {name}! Everyone else: tick tock.'],
    allDone: ['Everybody’s packed. I’m almost proud.', 'All packed! Now go have fun, you weirdos.'],
    check: ['{name} packs another one!', 'Look at {name} go.', '{name} is on a roll.'],
    claim: ['{name} claimed a shared job. Teacher’s pet.', 'Bonus points for {name}. Suck-up.'],
  },
  friendly: {
    start: ['Ready, set, pack!', 'Who’ll be first to finish?'],
    leader: ['{leader} is in the lead!', 'Great packing, {leader}!'],
    last: ['You can catch up, {last}!', 'Go {last}, go!'],
    close: ['{leader} and {second} are neck and neck!'],
    finished: ['{name} is all packed! Great job!'],
    allDone: ['Everyone’s packed! Have an amazing trip!'],
    check: ['Nice one, {name}!', 'Go {name}!'],
    claim: ['Thanks for helping, {name}! +2 bonus.'],
  },
};
const tone = () => AQ[load().tone] || AQ.cheeky;

function announce(trip, list) {
  const now = Date.now();
  const anyPacked = list.some((r) => r.done > 0 || r.jobsDone > 0);
  const open = list.filter((r) => !r.fin);
  const latest = list.filter((r) => r.fin).sort((a, b) => b.fin.at - a.fin.at)[0];
  const seed = `${trip.id}|${Math.floor(now / 6e5)}|${list.reduce((n, r) => n + r.done, 0)}`;
  let state; const v = {};
  if (!list.length || !anyPacked) state = 'start';
  else if (!open.length) state = 'allDone';
  else if (latest && now - latest.fin.at < 6 * 36e5) { state = 'finished'; v.name = latest.name; }
  else if (open.length > 1 && open[0].score >= 10 && open[0].score - open[1].score <= 5) { state = 'close'; v.leader = open[0].name; v.second = open[1].name; }
  else { state = open.length > 1 && hash(seed) % 2 ? 'last' : 'leader'; v.leader = open[0].name; v.last = open[open.length - 1].name; }
  const mood = { start: 'confident', allDone: 'happy', finished: 'winning', close: 'close', leader: 'happy', last: 'upset' }[state];
  return { text: fill(pick(tone()[state], seed), v), mood };
}

function scoreRow(trip, r) {
  const early = r.fin ? daysEarly(trip, r.fin.at) : null;
  return h('div', { class: 'score-row' + (r.fin ? ' done' : '') },
    h('span', { class: 'place', text: r.fin && r.place <= 3 ? MEDALS[r.place - 1] : String(r.place) }),
    h('span', { class: 'avatar sm', text: r.name.slice(0, 2).toUpperCase() }),
    h('span', { class: 'score-main' },
      h('span', { class: 'score-name' }, r.name, r.fin ? h('span', { class: 'packed-badge', text: 'Packed!' }) : null),
      h('span', { class: 'race-track' }, h('span', { class: 'race-fill', style: `width:${Math.round(r.pct * 100)}%` })),
      early || r.jobs ? h('span', { class: 'score-sub', text: [early, r.jobs ? `${r.jobsDone}/${r.jobs} shared jobs` : null].filter(Boolean).join(' · ') }) : null),
    h('span', { class: 'score-num' }, pct(r.pct), r.bonus ? h('span', { class: 'bonus', text: `+${r.bonus}` }) : null));
}

// On shared trips, one family against the other (average score per family).
function teams(list, trip) {
  const hh = trip.households || [];
  // Family vs family only; a trip with individuals on it is one big race.
  if (hh.length < 2 || hh.some((x) => x.startsWith('u:'))) return null;
  const mine = new Set(people().map((p) => p.name));
  const myHid = ctx.store?.hid;
  const others = hh.filter((x) => x !== myHid);
  const otherName = others.length === 1 ? (trip.familyNames || {})[others[0]] || 'Other crew' : 'Other crews';
  const myName2 = (trip.familyNames || {})[myHid] || S.household?.name || 'Your crew';
  const avg = (rs) => (rs.length ? rs.reduce((n, r) => n + r.score, 0) / rs.length : 0);
  const a = list.filter((r) => mine.has(r.name));
  const b = list.filter((r) => !mine.has(r.name));
  if (!a.length || !b.length) return null;
  return [[myName2, avg(a)], [otherName, avg(b)]].sort((x, y) => y[1] - x[1]);
}

function scoreboard(trip, list) {
  const t = teams(list, trip);
  return h('div', { class: 'scoreboard' },
    t ? h('div', { class: 'team-race' }, t.map(([name, sc], i) => h('div', { class: 'race-row ' + (i ? 'g' : 'y') },
      h('span', { class: 'race-label', text: name }),
      h('span', { class: 'race-track' }, h('span', { class: 'race-fill', style: `width:${Math.min(100, Math.round(sc))}%` })),
      h('span', { class: 'race-num', text: String(Math.round(sc)) })))) : null,
    list.length ? list.map((r) => scoreRow(trip, r)) : h('p', { class: 'muted', text: 'Add items for people on this trip to start the race.' }),
    h('p', { class: 'hint', text: `Score: % of your own items packed, +${BONUS} for each shared job you claim and pack. Claim shared jobs on the Pack tab.` }));
}

function familyCard(trip) {
  const list = standings(trip);
  recordFinishes(trip, list);
  const a = announce(trip, list);
  return h('section', { class: 'card gnome-card' },
    h('div', { class: 'card-head' }, h('h3', {}, icon('people'), 'Crew race'), iconBtn('gear', 'Game settings', () => gameSheet(trip), 'small')),
    h('div', { class: 'gnome-row' }, gnomeImg(a.mood, outfitFor(trip), 'lg'), h('div', { class: 'bubble', text: a.text })),
    scoreboard(trip, list));
}

// What the route strip under the trip tabs shows (themes.js routeStrip draws
// it). In a crew race everyone with items is a badge (pets stay off) and the
// gnome walks beside the leader; with no game he's at the whole trip's packed share. None when games are hidden.
const lastSeen = new Map(); // "tripId|who" -> { p, from, at }: share last shown, and the walk that led there
// Where a marker walks from (prev) and how far into that walk it is (ago, ms).
// Every redraw builds a new strip, so one that lands mid-walk picks the walk up
// where it was instead of jumping to the end.
const seen = (trip, who, p) => {
  const k = trip.id + '|' + who;
  const last = lastSeen.get(k);
  const now = performance.now();
  if (last && last.p === p) {
    const ago = now - last.at;
    return ago < WALK_MS ? { prev: last.from, ago } : { prev: p, ago: 0 };
  }
  const from = last ? last.p : 0; // first look: they walk up to where you are
  lastSeen.set(k, { p, from, at: now });
  return { prev: from, ago: 0 };
};
const badge = (name) => name.slice(0, 2).toUpperCase();
const MAX_DOTS = 6;
export function routeState(trip) {
  if (load().hide || !S.t.loaded?.entries || S.t.id !== trip.id) return null;
  const outfit = outfitFor(trip);
  const mode = modeFor(trip);
  if (mode === 'family') {
    const list = standings(trip);
    recordFinishes(trip, list);
    const a = announce(trip, list);
    const me = myName();
    const shown = list.slice(0, MAX_DOTS);
    const rest = list.slice(MAX_DOTS);
    const dots = shown.map((r) => ({ name: r.name, text: badge(r.name), p: r.pct, ...seen(trip, r.name, r.pct), you: r.name === me, kid: kindOf(r.name) === 'kid' }));
    if (rest.length) {
      const p = Math.min(...rest.map((r) => r.pct));
      dots.push({ name: rest.map((r) => r.name).join(', '), text: `+${rest.length}`, p, ...seen(trip, '~rest', p), more: true });
    }
    const lead = list[0]?.pct || 0;
    return {
      outfit, label: 'Crew race: open the scoreboard', line: a.text,
      onTap: () => openSheet('Crew race', [h('div', { class: 'gnome-row' }, gnomeImg(a.mood, outfit, 'lg'), h('div', { class: 'bubble', text: a.text })), scoreboard(trip, list)]),
      gnome: { p: lead, ...seen(trip, '~gnome', lead), done: lead >= 1, dx: -16 },
      dots,
    };
  }
  const list = packItems();
  const p = list.length ? list.filter(packed).length / list.length : 0;
  const left = list.length - list.filter(packed).length;
  return {
    outfit, label: 'Packing progress', count: true, line: !list.length ? 'Add items to start the walk' : left ? `${pct(p)} packed · ${left} to go` : 'All packed!',
    gnome: { p, ...seen(trip, '~gnome', p), done: p >= 1 }, dots: [],
  };
}

// "Claim" button on shared items during a family race.
export function claimButton(trip, e) {
  if (modeFor(trip) !== 'family' || e.person !== 'Shared' || isTodo(e)) return null;
  const path = `trips/${trip.id}/entries/${e.id}`;
  const names = standings(trip).map((r) => r.name);
  const pickWho = () => menuSheet('Who’s taking this job?', [
    ...names.map((n) => [n, () => { ctx.store.update(path, { claimedBy: n }); toast(fill(pick(tone().claim, n + e.id), { name: n })); }, false, 'star']),
    e.claimedBy ? ['Unclaim', () => ctx.store.update(path, { claimedBy: null }), true, 'x'] : null,
  ]);
  return h('button', { type: 'button', class: 'claim' + (e.claimedBy ? ' on' : ''), onclick: pickWho, 'aria-label': e.claimedBy ? `Claimed by ${e.claimedBy}` : 'Claim this shared job' },
    e.claimedBy ? `★ ${e.claimedBy}` : 'Claim');
}

/* ================= reactions to a check-off ================= */
const celebrate = (trip, name) => kidCelebrate(name, gnomeImg('winning', outfitFor(trip), 'xl'), outfitFor(trip));
// Kid mode without a Crew race: the 100% celebration still happens.
function finishedAlone(trip, who) {
  if (S.t.id !== trip.id || who === 'Shared' || isPet(who)) return;
  const own = packItems().filter((e) => e.person === who);
  if (!own.length || !own.every(packed)) return;
  celebrate(trip, who);
}
export function onCheck(trip, packedNow, e) {
  const mode = modeFor(trip);
  if (kidMode() && packedNow) {
    kidCheer(outfitFor(trip));
    if (e && mode !== 'family') setTimeout(() => finishedAlone(trip, e.person), 350);
  }
  if (mode !== 'family' || !packedNow || !e) return;
  const who = e.person === 'Shared' ? e.claimedBy : e.person;
  setTimeout(() => {
    if (S.t.id !== trip.id) return;
    const r = standings(trip).find((x) => x.name === who);
    if (r && r.pct >= 1 && e.person !== 'Shared') {
      if (kidMode()) celebrate(trip, who);
      toast(`Gnome: ${fill(pick(tone().finished, who + Date.now()), { name: who })}`);
    } else if (who && Math.random() < 0.2) {
      toast(`Gnome: ${fill(pick(tone().check, who + Date.now()), { name: who })}`);
    }
  }, 350);
}

// Medal table from every trip's family race (synced with the family).
function familyMedals() {
  const tally = {};
  for (const trip of S.trips) {
    const fin = Object.entries(trip.raceFinish || {}).sort((a, b) => a[1].at - b[1].at);
    fin.forEach(([name, f], i) => {
      const t = tally[name] = tally[name] || { name, m: [0, 0, 0], races: 0, best: null };
      t.races++;
      if (i < 3) t.m[i]++;
      const d = trip.startDate ? Math.floor((parseDate(trip.startDate).getTime() - new Date(new Date(f.at).toDateString()).getTime()) / DAYMS) : null;
      if (d != null && d >= 0 && (t.best == null || d > t.best)) t.best = d;
    });
  }
  const rows = Object.values(tally).sort((a, b) => b.m[0] - a.m[0] || b.m[1] - a.m[1] || b.m[2] - a.m[2] || a.name.localeCompare(b.name));
  if (!rows.length) return h('p', { class: 'hint', text: 'Medals show up here after a crew race: 1st, 2nd and 3rd to finish packing.' });
  return h('div', { class: 'medal-table' }, rows.map((t) => h('div', { class: 'medal-row' },
    h('span', { class: 'avatar sm', text: t.name.slice(0, 2).toUpperCase() }),
    h('span', { class: 'score-name', text: t.name }),
    h('span', { class: 'medals', text: `🥇${t.m[0]} 🥈${t.m[1]} 🥉${t.m[2]}` }),
    h('span', { class: 'muted small', text: t.best != null && t.best > 0 ? `best: ${t.best} day${t.best > 1 ? 's' : ''} early` : '' }))));
}

/* ================= settings ================= */
function gamePicker(current, onPick) {
  return h('div', { class: 'mode-pick' }, GAMES.map(([k, label, desc]) =>
    h('button', { type: 'button', class: 'mode-opt' + (current === k ? ' on' : ''), onclick: () => onPick(k) },
      h('span', { class: 'mode-name', text: label }), h('span', { class: 'mode-desc', text: desc }))));
}
const check = (label, on, fn, hint) => h('label', { class: 'check-line' },
  h('input', { type: 'checkbox', checked: on, onchange: (ev) => fn(ev.target.checked) }), h('span', {}, label, hint ? h('span', { class: 'hint block', text: hint }) : null));

function phoneOptions() {
  const g = load();
  const tones = [['friendly', 'Friendly'], ['cheeky', 'Heckle']];
  const out = [
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Gnome attitude (this phone)' }),
      segmented(tones, g.tone, (v) => setPref({ tone: v })),
      h('span', { class: 'hint', text: { friendly: 'Cheers you on.', cheeky: 'Teases you, kid-friendly.' }[g.tone] || '' })),
  ];
  out.push(check('Kid mode', g.kid, (v) => setPref({ kid: v }), 'Big check boxes, a surprise with sound for every item (fireworks, a dancing gnome and more), and a celebration at 100%.'));
  return out;
}

export function gameSheet(trip) {
  const body = h('div', { class: 'stack' });
  const draw = () => {
    const live = S.trips.find((t) => t.id === trip.id) || trip;
    const mode = (live.game || load().def) === 'family' ? 'family' : 'none';
    body.replaceChildren(...[
      h('p', { class: 'hint', text: 'The game for this trip. Everyone on the trip gets the same one.' }),
      gamePicker(mode, (k) => { ctx.store.update(`trips/${trip.id}`, { game: k }); live.game = k; render(); setTimeout(draw, 0); }),
      ...(mode !== 'none' ? phoneOptions() : []),
      mode === 'family' ? h('h4', { class: 'shelf-head', text: 'Crew medals' }) : null,
      mode === 'family' ? familyMedals() : null].filter(Boolean));
  };
  draw();
  openSheet('Game', body);
  body.addEventListener('click', (ev) => { if (ev.target.closest('.segmented button')) setTimeout(draw, 0); });
  body.addEventListener('change', () => setTimeout(draw, 0));
}

export function gameSettingsCard() {
  const g = load();
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h3', {}, icon('star'), 'Games')),
    h('p', { class: 'hint', text: 'Default game for trips where nobody has picked one. Change a trip’s game from its ••• menu.' }),
    gamePicker(g.def, (k) => setPref({ def: k })),
    check('Hide games on this phone', g.hide, (v) => setPref({ hide: v })),
    ...(g.hide ? [] : phoneOptions()),
    h('h4', { class: 'shelf-head', text: 'Crew medals' }), familyMedals());
}
