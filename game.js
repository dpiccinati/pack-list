// Game modes. "Packing gnome": race a gnome who packs on a schedule toward
// your departure. Settings live on this device only, so each person can pick
// their own mode (or none).
import { S, h, render, toast, segmented, selectEl, openSheet, iconBtn, parseDate, fmtDay } from './ui.js';
import { icon } from './icons.js';

/* ================= device prefs ================= */
const KEY = 'pack-list-game-v1';
const DEF = { mode: 'off', level: 'normal', tone: 'cheeky', playAs: 'All', races: {}, trophies: {} };
let G = null;
const load = () => {
  if (G) return G;
  try { G = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { G = { ...DEF }; }
  return G;
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch { /* private mode */ } };
export const gameMode = () => load().mode;
const setPref = (patch) => { Object.assign(load(), patch); save(); render(); };

export const MODES = [
  ['off', 'Off', 'Just the list.'],
  ['gnome', 'Packing gnome', 'Race a gnome who packs on a schedule. Beat him to win his outfit.'],
  ['family', 'Family race', 'Coming next: a scoreboard for who’s most packed.', true],
];
const LEVELS = { easy: ['Lazy', 'finishes as you leave'], normal: ['Steady', 'finishes the night before'], hard: ['Speedy', 'finishes two days early'] };

/* ================= outfits ================= */
export const OUTFITS = {
  ski: { name: 'Ski Gnome', type: 'Ski' },
  pack: { name: 'Trail Gnome', type: 'Backpacking' },
  camp: { name: 'Campfire Gnome', type: 'Car Camping' },
  beach: { name: 'Beach Gnome', type: 'Beach & Lake' },
  travel: { name: 'Jet-set Gnome', type: 'General Travel' },
};
const outfitFor = (trip) => {
  const t = (trip.tripTypes || [])[0] || '';
  return /ski|snow/i.test(t) ? 'ski' : /backpack|hik/i.test(t) ? 'pack' : /camp/i.test(t) ? 'camp' : /beach|lake/i.test(t) ? 'beach' : 'travel';
};

/* ================= the gnome ================= */
const SKIN = '#f1c9a5';
const INK = '#2b2622';
const FACES = {
  sleep: '<path d="M40 57h6M54 57h6" stroke-width="2"/><path d="M45 75h10"/><text x="70" y="40" font-size="10" font-weight="700" fill="#5b7553" stroke="none">z</text><text x="77" y="31" font-size="13" font-weight="700" fill="#5b7553" stroke="none">Z</text>',
  smug: '<path d="M40 57.5h6M54 57.5h6" stroke-width="2.4"/><path d="M39 53h7M54 51l7 1.6"/><path d="M45 75q6 3 11-2"/>',
  happy: '<path d="M40 58q3-4 6 0M54 58q3-4 6 0"/><path d="M44 74q6 6 12 0z" fill="#7a2e22"/>',
  focused: '<circle cx="43" cy="57" r="2" fill="' + INK + '"/><circle cx="57" cy="57" r="2" fill="' + INK + '"/><path d="M39 52l7 2M61 52l-7 2"/><path d="M45 75h10"/>',
  grumpy: '<circle cx="43" cy="57.5" r="2" fill="' + INK + '"/><circle cx="57" cy="57.5" r="2" fill="' + INK + '"/><path d="M38 51l8 3.5M62 51l-8 3.5" stroke-width="2.4"/><path d="M45 77q5-4 10 0"/>',
  panic: '<circle cx="43" cy="57" r="3.6" fill="#fff"/><circle cx="57" cy="57" r="3.6" fill="#fff"/><circle cx="43" cy="57" r="1.5" fill="' + INK + '"/><circle cx="57" cy="57" r="1.5" fill="' + INK + '"/><path d="M39 51l7-1.5M61 51l-7-1.5"/><ellipse cx="50" cy="76" rx="3" ry="3.6" fill="#7a2e22"/><path d="M70 50q2 4 0 6q-2-2 0-6z" fill="#8cc4e0" stroke="none"/>',
  sad: '<path d="M40 58q3 2 6 0M54 58q3 2 6 0"/><path d="M39 54l7-2.5M61 54l-7-2.5"/><path d="M45 77q5-4 10 0"/>',
};
const BACK = {
  pack: '<rect x="19" y="76" width="62" height="32" rx="9" fill="#7a5a3a"/><rect x="25" y="69" width="50" height="9" rx="4.5" fill="#5b7553"/>',
};
const FRONT = {
  ski: '<path d="M33 45q17-7 34 0" stroke="#2c3e50" stroke-width="3" fill="none"/><rect x="37.5" y="37" width="11.5" height="8.5" rx="3.5" fill="#f0a030" stroke="#2c3e50" stroke-width="2"/><rect x="51" y="37" width="11.5" height="8.5" rx="3.5" fill="#f0a030" stroke="#2c3e50" stroke-width="2"/><rect x="63" y="80" width="8" height="20" rx="2" fill="#c0462f"/><path d="M63 86h8M63 93h8" stroke="#f4f0e6" stroke-width="2.5"/>',
  pack: '<path d="M77 66 72 117" stroke="#555" stroke-width="2.6" stroke-linecap="round"/><path d="M33 80l-3 18M67 80l3 18" stroke="#5a4029" stroke-width="3.5"/>',
  camp: '<path d="M76 99 95 70" stroke="#8a5530" stroke-width="2.6" stroke-linecap="round"/><rect x="90.5" y="62" width="8" height="9" rx="2.5" fill="#fbf4e6" stroke="#d9c7a8" stroke-width="1.2" transform="rotate(-34 94.5 66.5)"/><path d="M14 95q4-5 8 0" stroke="#4a3528" stroke-width="2" fill="none"/><rect x="11" y="95" width="14" height="15" rx="3" fill="#f2c14e" stroke="#4a3528" stroke-width="2"/><path d="M18 99v7" stroke="#fff6d8" stroke-width="2.5" stroke-linecap="round"/>',
  beach: '<rect x="36.5" y="53" width="12" height="8" rx="3.5" fill="#222"/><rect x="51.5" y="53" width="12" height="8" rx="3.5" fill="#222"/><path d="M48.5 56h3" stroke="#222" stroke-width="2"/><ellipse cx="50" cy="101" rx="28" ry="7.5" fill="none" stroke="#fff" stroke-width="7"/><ellipse cx="50" cy="101" rx="28" ry="7.5" fill="none" stroke="#f0743e" stroke-width="7" stroke-dasharray="10 9"/>',
  travel: '<rect x="4" y="89" width="20" height="23" rx="3.5" fill="#b5653a"/><path d="M10 89v-4h8v4" stroke="#4a3528" stroke-width="2.2" fill="none"/><path d="M8 97h12" stroke="#8a4a28" stroke-width="2"/><circle cx="79" cy="86" r="0.1"/><path d="M66 79l12 10" stroke="#2b2622" stroke-width="2"/><rect x="73" y="86" width="12" height="9" rx="2" fill="#3a3f45"/><circle cx="79" cy="90.5" r="2.4" fill="#8fb3c9"/>',
};

export function gnomeSvg(mood = 'smug', outfit = 'travel', cls = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 120');
  svg.setAttribute('class', 'gnome ' + cls);
  svg.setAttribute('aria-hidden', 'true');
  // Static, trusted markup only.
  svg.innerHTML = `${BACK[outfit] || ''}
    <ellipse cx="50" cy="115" rx="30" ry="4" fill="#000" opacity=".12"/>
    <ellipse cx="39" cy="112" rx="10" ry="5" fill="#4a3528"/><ellipse cx="61" cy="112" rx="10" ry="5" fill="#4a3528"/>
    <path d="M27 112Q27 80 50 76Q73 80 73 112Z" fill="#3f6a8a"/>
    <rect x="28" y="96" width="44" height="6" fill="#3a2a1f"/><rect x="46" y="95" width="8" height="8" rx="1.5" fill="none" stroke="#d9b45a" stroke-width="2"/>
    <path d="M34 82q-9 6-8 15M66 82q9 6 8 15" stroke="#3f6a8a" stroke-width="8" fill="none" stroke-linecap="round"/>
    <circle cx="26" cy="98" r="5" fill="${SKIN}"/><circle cx="74" cy="98" r="5" fill="${SKIN}"/>
    <ellipse cx="50" cy="58" rx="17" ry="14" fill="${SKIN}"/>
    <path d="M31 60Q30 92 50 101Q70 92 69 60Q66 70 58 68Q50 72 42 68Q34 70 31 60Z" fill="#f4f0e6"/>
    <path d="M37 69q7-6 13-1q6-5 13 1q-6 4-13 2q-7 2-13-2z" fill="#e3dccd"/>
    <g fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${FACES[mood] || FACES.smug}</g>
    <ellipse cx="50" cy="63.5" rx="6.5" ry="5.5" fill="#e79c7e"/>
    <path d="M31 52Q33 30 46 12Q54 0 65 6Q58 8 57 14Q66 32 69 52Z" fill="#c0462f"/>
    <path d="M29 52Q50 44 71 52L71 56.5Q50 48.5 29 56.5Z" fill="#9c3524"/>
    ${FRONT[outfit] || ''}`;
  return svg;
}

/* ================= the race ================= */
const DAY = 864e5;
const yourEntries = (entries, who) => entries.filter((e) => e.person !== undefined && (who === 'All' || e.person === who));
const pctOf = (list) => (list.length ? list.filter((e) => e.status === 'packed').length / list.length : 0);

function deadline(trip, level, start) {
  let end;
  const d = trip.startDate && parseDate(trip.startDate);
  if (d) {
    end = d.getTime() + 8 * 36e5; // 8am on departure day
    if (level === 'normal') end -= 12 * 36e5; // 8pm the night before
    if (level === 'hard') end -= (2 * 24 + 12) * 36e5; // 8pm two nights before
  } else {
    end = start + { easy: 7, normal: 5, hard: 3 }[level] * DAY;
  }
  return Math.max(end, start + 6 * 36e5);
}

// Current race state for a trip, starting a race the first time it's seen.
function raceFor(trip) {
  const g = load();
  const who = g.playAs !== 'All' && !(trip.travelers || []).includes(g.playAs) && !S.t.entries.some((e) => e.person === g.playAs) ? 'All' : g.playAs;
  const mine = yourEntries(S.t.entries, who);
  const you = pctOf(mine);
  let r = g.races[trip.id];
  if (!r || r.level !== g.level) {
    r = g.races[trip.id] = { start: Date.now(), p0: Math.min(you, 0.9), level: g.level };
    save();
  }
  const now = Date.now();
  const end = deadline(trip, g.level, r.start);
  const t = Math.min(1, Math.max(0, (now - r.start) / (end - r.start)));
  // Lazy early, frantic late.
  const gnome = Math.min(1, r.p0 + (1 - r.p0) * Math.pow(t, 1.8));
  return { r, who, mine, you, gnome, end, now, total: mine.length };
}

function stateOf(x) {
  const { r, you, gnome, end, now } = x;
  if (r.result === 'won') return 'won';
  if (r.result === 'lost') return you >= 1 ? 'lostDone' : 'lost';
  const diff = (gnome - you) * 100;
  if (end - now < DAY && you < 1) return 'crunch';
  if (you === 0 && gnome < 0.03) return 'sleep';
  if (you === 0) return 'start';
  if (diff > 15) return 'ahead';
  if (diff > 5) return 'slight';
  if (diff >= -5) return 'close';
  if (diff >= -20) return 'behind';
  return 'wayBehind';
}
const MOOD = { won: 'sad', lost: 'happy', lostDone: 'smug', crunch: 'smug', sleep: 'sleep', start: 'smug', ahead: 'happy', slight: 'smug', close: 'focused', behind: 'grumpy', wayBehind: 'panic' };

const Q = {
  cheeky: {
    sleep: ['Zzz… wake me when you’ve packed something.', 'Zzz… I pack better under pressure.', 'Zzz… dreaming of winning. Again.'],
    start: ['I’ve already packed my socks. Both of them.', 'Take your time. I love winning.', 'Ready when you are. I was ready yesterday.'],
    ahead: ['I’m {diff} points ahead. Need a map?', 'My hat is packed. Is anything of yours packed?', 'You pack like a sloth on vacation.', 'I could pack your stuff too. For a fee.', 'Is this your first time packing? It’s fine. Everyone starts somewhere.'],
    slight: ['Feel that breeze? That’s me pulling ahead.', 'Close… but I can smell victory. It smells like sunscreen.', 'Keep up, keep up!'],
    close: ['Tied?! Impossible. Pack slower.', 'Dead even. I’m sweating under this hat.', 'Next item decides it. No pressure.'],
    behind: ['Hmph. Lucky streak.', 'You’re ahead. For now. I’m just warming up.', 'I let you get ahead. It’s called strategy.'],
    wayBehind: ['WHAT. How are you this fast?', 'Slow down! Gnomes have little legs!', 'This is fine. Everything is fine.'],
    crunch: ['Under a day left and {left}% to go. Bold.', 'The car leaves soon. Your stuff doesn’t.', 'Tick tock. That’s the sound of me winning.'],
    lost: ['Done! I win. You can still finish, I suppose.', 'Packed and ready. I’ll wait in the car.', 'Winner winner, gnome dinner.'],
    lostDone: ['You finished. Second place is still a place.', 'All packed. I still won, but nice work.'],
    won: ['You beat me. I’ll be in the garden, thinking about my choices.', 'Rematch next trip. I’m training.', 'Fine. Enjoy the trip. I’m not crying, it’s pollen.'],
    item: ['Your {item} is still at home. Living its best life.', 'Packing {item} is optional. If you like regret.', 'I see {item} isn’t packed. Interesting choice.', 'Fun fact: {item} won’t pack itself. I checked.'],
    unpack: ['Unpacking? My favorite strategy.', 'Going backwards. Love that for me.'],
    m25: ['25%. Cute.', 'A quarter done. I’m not worried. Yet.'],
    m50: ['Halfway. I’m only slightly worried.', '50%? Who taught you to pack?'],
    m75: ['75%?! Somebody stop this person.', 'Three quarters. My beard is sweating.'],
  },
  friendly: {
    sleep: ['Zzz… start whenever you like.', 'Zzz… I’m saving my energy.'],
    start: ['Let’s pack! First one to 100% wins.', 'I’m stretching. Start whenever you’re ready.'],
    ahead: ['I’m ahead! Maybe knock out a few quick ones?', 'A few items and you’ll catch me.'],
    slight: ['Neck and neck-ish. Keep going!', 'Just a little ahead. You’ve got this.'],
    close: ['It’s a tie! Next item decides it.', 'Dead even. Fun!'],
    behind: ['Nice! You’re pulling ahead.', 'You’re ahead. I’d better hurry.'],
    wayBehind: ['Wow, you’re flying! I’m way behind.', 'Speedy packer! I can’t keep up.'],
    crunch: ['Under a day to go. Final push!', 'Almost time to leave. You can do it.'],
    lost: ['I finished first! You can still get everything packed.', 'I’m done. Keep going, you’re close.'],
    lostDone: ['All packed! Have a great trip.'],
    won: ['You win! Have an amazing trip.', 'Great packing! See you next trip.'],
    item: ['Don’t forget {item}!', '{item} is still on the list.'],
    unpack: ['Changed your mind? No problem.'],
    m25: ['25% done!'], m50: ['Halfway there!'], m75: ['75%! Almost done.'],
  },
};
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = (arr, seed) => arr[hash(seed) % arr.length];
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const IMPORTANT = /doc|pass|money|wallet|med|health|first aid/i;

function quipFor(trip, x, state) {
  const tone = Q[load().tone] || Q.cheeky;
  const packedN = x.mine.filter((e) => e.status === 'packed').length;
  const seed = `${trip.id}|${state}|${Math.floor(x.now / 9e5)}|${packedN}`;
  const vars = { diff: Math.round((x.gnome - x.you) * 100), left: Math.round((1 - x.you) * 100) };
  if (['ahead', 'slight', 'crunch', 'start'].includes(state) && hash(seed + 'i') % 3 === 0) {
    const open = x.mine.filter((e) => e.status !== 'packed');
    const pool = open.filter((e) => IMPORTANT.test(e.category || '')).length ? open.filter((e) => IMPORTANT.test(e.category || '')) : open;
    if (pool.length) return fill(pick(tone.item, seed + 'w'), { item: pool[hash(seed) % pool.length].name });
  }
  return fill(pick(tone[state] || tone.start, seed), vars);
}

const pct = (v) => `${Math.round(v * 100)}%`;
const raceBar = (label, v, cls) => h('div', { class: 'race-row ' + cls },
  h('span', { class: 'race-label', text: label }),
  h('span', { class: 'race-track' }, h('span', { class: 'race-fill', style: `width:${Math.round(v * 100)}%` })),
  h('span', { class: 'race-num', text: pct(v) }));

function finishLine(x) {
  if (x.r.result) return null;
  const when = new Date(x.end);
  const dayStr = fmtDay(`${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}`);
  const time = when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `He plans to be done by ${dayStr}, ${time}.`;
}

// Settle the race when someone crosses the line (once).
function settle(trip, x) {
  const g = load();
  if (x.r.result || !x.total) return;
  if (x.you >= 1) {
    x.r.result = 'won';
    const o = outfitFor(trip);
    const prev = g.trophies[o];
    g.trophies[o] = { wins: (prev?.wins || 0) + 1, trip: trip.name, at: Date.now() };
    save();
    setTimeout(() => victorySheet(trip, o, !prev), 400);
  } else if (x.gnome >= 1) {
    x.r.result = 'lost';
    save();
    setTimeout(() => toast(`Gnome: ${pick((Q[g.tone] || Q.cheeky).lost, trip.id)}`), 400);
  }
}

export function gnomeCard(trip) {
  if (gameMode() !== 'gnome' || !S.t.loaded.entries) return null;
  const x = raceFor(trip);
  settle(trip, x);
  const state = stateOf(x);
  const youLabel = x.who === 'All' ? 'You' : x.who;
  return h('section', { class: 'card gnome-card' },
    h('div', { class: 'card-head' }, h('h3', {}, icon('star'), 'Packing gnome'), iconBtn('gear', 'Game settings', () => gameSheet(trip), 'small')),
    h('div', { class: 'gnome-row' },
      gnomeSvg(MOOD[state], outfitFor(trip), 'lg'),
      h('div', { class: 'bubble', text: quipFor(trip, x, state) })),
    raceBar('Gnome', x.gnome, 'g'),
    raceBar(youLabel, x.you, 'y'),
    (() => { const f = finishLine(x); return f ? h('p', { class: 'hint', text: f + (trip.startDate ? '' : ' Add trip dates so he knows when you leave.') }) : null; })());
}

export function gnomeStrip(trip) {
  if (gameMode() !== 'gnome' || !S.t.loaded.entries) return null;
  const x = raceFor(trip);
  settle(trip, x);
  const state = stateOf(x);
  return h('button', { type: 'button', class: 'gnome-strip', onclick: () => gameSheet(trip), 'aria-label': 'Packing gnome race' },
    gnomeSvg(MOOD[state], outfitFor(trip), 'sm'),
    h('span', { class: 'gnome-strip-text' },
      h('strong', { text: `Gnome ${pct(x.gnome)} · ${x.who === 'All' ? 'You' : x.who} ${pct(x.you)}` }),
      h('span', { class: 'muted', text: quipFor(trip, x, state) })));
}

// Called right after an item is checked or unchecked.
export function onCheck(trip, packedNow) {
  if (gameMode() !== 'gnome') return;
  const tone = Q[load().tone] || Q.cheeky;
  const before = raceFor(trip).you;
  setTimeout(() => {
    if (S.t.id !== trip.id) return;
    const x = raceFor(trip);
    if (x.r.result === 'won') return;
    const seed = `${trip.id}|${Date.now()}`;
    if (!packedNow) { if (Math.random() < 0.25) toast(`Gnome: ${pick(tone.unpack, seed)}`); return; }
    const m = [[0.75, 'm75'], [0.5, 'm50'], [0.25, 'm25']].find(([v]) => before < v && x.you >= v && x.you < 1);
    if (m) { toast(`Gnome: ${pick(tone[m[1]], seed)}`); return; }
    if (x.you < 1 && Math.random() < 0.2) toast(`Gnome: ${quipFor(trip, { ...x, now: Date.now() + Math.random() * 1e9 }, stateOf(x))}`);
  }, 350);
}

function victorySheet(trip, o, isNew) {
  openSheet('You beat the gnome!', [
    h('div', { class: 'victory' }, gnomeSvg('sad', o, 'xl'),
      h('p', { class: 'victory-title', text: isNew ? `${OUTFITS[o].name} unlocked!` : `${OUTFITS[o].name}: win #${load().trophies[o].wins}` }),
      h('p', { class: 'muted', text: isNew ? 'He’s yours for the collection. Find it in Settings → Game mode.' : 'Another one for the trophy shelf.' })),
    collectionGrid(),
  ]);
}

export function collectionGrid() {
  const t = load().trophies;
  return h('div', { class: 'gnome-shelf' }, Object.entries(OUTFITS).map(([k, o]) =>
    h('div', { class: 'shelf-item' + (t[k] ? '' : ' locked') },
      gnomeSvg(t[k] ? 'happy' : 'sleep', k, 'md'),
      h('span', { class: 'shelf-name', text: t[k] ? o.name : '???' }),
      h('span', { class: 'muted small', text: t[k] ? (t[k].wins > 1 ? `${t[k].wins} wins` : 'Won') : `Win a ${o.type} trip` }))));
}

/* ================= settings ================= */
function modePicker() {
  const g = load();
  return h('div', { class: 'mode-pick' }, MODES.map(([k, label, desc, soon]) =>
    h('button', { type: 'button', class: 'mode-opt' + (g.mode === k ? ' on' : '') + (soon ? ' soon' : ''), disabled: soon ? true : null,
      onclick: () => setPref({ mode: k }) },
      h('span', { class: 'mode-name', text: label }), h('span', { class: 'mode-desc', text: desc }))));
}

function gnomeOptions(trip) {
  const g = load();
  const out = [
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Gnome speed' }),
      segmented(Object.entries(LEVELS).map(([k, [l]]) => [k, l]), g.level, (v) => setPref({ level: v })),
      h('span', { class: 'hint', text: `${LEVELS[g.level][0]}: ${LEVELS[g.level][1]}. Changing it restarts the race.` })),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Gnome attitude' }),
      segmented([['friendly', 'Friendly'], ['cheeky', 'Heckle me']], g.tone, (v) => setPref({ tone: v }))),
  ];
  if (trip) {
    const names = [...new Set([...(trip.travelers || []), ...S.t.entries.map((e) => e.person)])].filter((n) => n && n !== 'Shared');
    const sel = selectEl([['All', 'The whole trip'], ...names.map((n) => [n, n])], names.includes(g.playAs) ? g.playAs : 'All');
    sel.addEventListener('change', () => setPref({ playAs: sel.value }));
    out.push(h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Racing with' }), sel,
      h('span', { class: 'hint', text: 'Pick a person to race only their items.' })));
  }
  return out;
}

export function gameSheet(trip) {
  const body = h('div', { class: 'stack' });
  const draw = () => {
    const g = load();
    body.replaceChildren(modePicker(), ...(g.mode === 'gnome' ? gnomeOptions(trip) : []),
      trip && g.mode === 'gnome' ? h('button', { type: 'button', class: 'btn small', onclick: () => {
        if (!confirm('Restart the race? The gnome starts from your current progress.')) return;
        delete load().races[trip.id]; save(); render(); draw();
      } }, icon('back'), 'Restart this race') : null,
      h('h4', { class: 'shelf-head', text: 'Your gnome collection' }), collectionGrid());
  };
  draw();
  openSheet('Game mode', body);
  // Redraw the sheet after a choice changes.
  body.addEventListener('click', (e) => { if (e.target.closest('button')) setTimeout(draw, 0); });
  body.addEventListener('change', () => setTimeout(draw, 0));
}

export function gameSettingsCard() {
  const g = load();
  return h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h3', {}, icon('star'), 'Game mode')),
    h('p', { class: 'hint', text: 'Make packing a game. This setting is just for this device.' }),
    modePicker(),
    ...(g.mode === 'gnome' ? gnomeOptions(null) : []),
    h('h4', { class: 'shelf-head', text: 'Your gnome collection' }),
    collectionGrid());
}
