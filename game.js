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
  ['gnome', 'Packing gnome', 'Race a gnome who packs on a schedule. Beat him to add him to your collection.'],
  ['family', 'Family race', 'Coming next: a scoreboard for who’s most packed.', true],
];
const LEVELS = { easy: ['Lazy', 'finishes as you leave'], normal: ['Steady', 'finishes the night before'], hard: ['Speedy', 'finishes two days early'] };

/* ================= outfits ================= */
export const OUTFITS = {
  base: { name: 'Classic Gnome', type: 'any other' },
  pack: { name: 'Trail Gnome', type: 'Backpacking' },
  snow: { name: 'Snow Gnome', type: 'Ski' },
  beach: { name: 'Beach Gnome', type: 'Beach & Lake' },
};
const outfitFor = (trip) => {
  const t = (trip.tripTypes || [])[0] || '';
  return /ski|snow|winter/i.test(t) ? 'snow' : /backpack|hik/i.test(t) ? 'pack' : /beach|lake|summer/i.test(t) ? 'beach' : 'base';
};

/* ================= the gnome ================= */
// One picture per outfit and mood, in gnomes/<outfit>-<mood>.webp.
export const MOODS = ['confident', 'winning', 'happy', 'close', 'upset', 'angry', 'frustrated', 'sad'];
export function gnomeImg(mood = 'confident', outfit = 'base', cls = '') {
  const m = MOODS.includes(mood) ? mood : 'confident';
  const o = OUTFITS[outfit] ? outfit : 'base';
  return h('img', { class: 'gnome ' + cls, src: `gnomes/${o}-${m}.webp`, alt: '', draggable: 'false', decoding: 'async' });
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
  if (diff >= -40) return 'wayBehind';
  return 'meltdown';
}
const MOOD = {
  won: 'sad', lost: 'winning', lostDone: 'happy', crunch: 'confident', sleep: 'confident', start: 'confident',
  ahead: 'winning', slight: 'happy', close: 'close', behind: 'upset', wayBehind: 'angry', meltdown: 'frustrated',
};

const Q = {
  cheeky: {
    sleep: ['Zzz… wake me when you’ve packed something.', 'Zzz… I pack better under pressure.', 'Zzz… dreaming of winning. Again.'],
    start: ['I’ve already packed my socks. Both of them.', 'Take your time. I love winning.', 'Ready when you are. I was ready yesterday.'],
    ahead: ['I’m {diff} points ahead. Need a map?', 'My hat is packed. Is anything of yours packed?', 'You pack like a sloth on vacation.', 'I could pack your stuff too. For a fee.', 'Is this your first time packing? It’s fine. Everyone starts somewhere.'],
    slight: ['Feel that breeze? That’s me pulling ahead.', 'Close… but I can smell victory. It smells like sunscreen.', 'Keep up, keep up!'],
    close: ['Tied?! Impossible. Pack slower.', 'Dead even. I’m sweating under this hat.', 'Next item decides it. No pressure.'],
    behind: ['Hmph. Lucky streak.', 'You’re ahead. For now. I’m just warming up.', 'I let you get ahead. It’s called strategy.'],
    wayBehind: ['WHAT. How are you this fast?', 'Slow down! Gnomes have little legs!', 'This is fine. Everything is fine.'],
    meltdown: ['I need a minute. And a nap. And a lawyer.', 'I’m going to go yell at a mushroom.', 'Nobody packs this fast. I want a recount.'],
    crunch: ['Under a day left and {left}% to go. Bold.', 'The car leaves soon. Your stuff doesn’t.', 'Tick tock. That’s the sound of me winning.'],
    lost: ['Done! I win. You can still finish, I suppose.', 'Packed and ready. I’ll wait in the car.', 'Winner winner, gnome dinner.'],
    lostDone: ['You finished. Second place is still a place.', 'All packed. I still won, but nice work.'],
    won: ['You beat me. I’ll be in the garden, thinking about my choices.', 'Rematch next trip. I’m training.', 'Fine. Enjoy the trip. I’m not crying, it’s pollen.'],
    item: ['{item}? Still at home. Living its best life.', 'Packing {item} is optional. If you like regret.', 'Not packed: {item}. Interesting choice.', 'Fun fact: {item} won’t pack itself. I checked.'],
    unpack: ['Unpacking? My favorite strategy.', 'Going backwards. Love that for me.'],
    m25: ['25%. Cute.', 'A quarter done. I’m not worried. Yet.'],
    m50: ['Halfway. I’m only slightly worried.', '50%? Who taught you to pack?'],
    m75: ['75%?! Somebody stop this person.', 'Three quarters. My beard is sweating.'],
  },
  // Explicit: swearing, but nothing about anyone's race, body or sex life.
  savage: {
    sleep: ['Zzz… wake me when you get off your ass.', 'Zzz… dreaming about how badly you’re going to screw this up.'],
    start: ['Zero items packed. Holy shit, that’s impressive in the worst way.', 'I’ve packed my whole damn life already. Your move.', 'Are you going to pack or just stare at your phone like a dumbass?'],
    ahead: ['I’m {diff} points ahead. Get your shit together.', 'You pack like a hungover sloth.', 'I’ve seen houseplants with more hustle than you.', 'What the hell are you doing? Packing in slow motion?', 'My grandpa packs faster, and he’s a damn lawn ornament.'],
    slight: ['I’m ahead, jackass. Move it.', 'Pick up the pace or eat my dust, damn it.', 'Close only counts in horseshoes, buddy.'],
    close: ['Dead even. Don’t you dare screw this up now.', 'Tied. I’m sweating my ass off under this hat.', 'One item decides it. Don’t choke.'],
    behind: ['Oh, NOW you can pack? Where the hell was this yesterday?', 'Lucky streak, smartass.', 'Enjoy the lead. It won’t fucking last.'],
    wayBehind: ['WHAT THE FUCK. How are you this fast?', 'Slow the hell down! I have tiny legs!', 'This is bullshit. I demand a recount.'],
    meltdown: ['I quit. No I don’t. Shit. SHIT.', 'Who the hell taught you to pack like this?!', 'I’m going to go scream into a mushroom.'],
    crunch: ['Under a day left and {left}% to go. You absolute disaster.', 'The car leaves soon and your crap is still everywhere.', 'Tick tock, dipshit.'],
    lost: ['I WIN. Suck it.', 'Done. Packed. Sitting in the car judging the hell out of you.', 'Gnome: 1. You: dumpster fire.'],
    lostDone: ['Oh look, you finished. Want a participation trophy, champ?', 'Second place. First loser. Congrats.'],
    won: ['Fine, you beat me. I need a damn drink.', 'Well, shit. Rematch next trip.', 'I’m not crying, it’s pollen. Screw you.'],
    item: ['{item}? Still at home, you absolute muppet.', 'Forget the {item}? Hell yes, let’s suffer.', '{item}. Not packed. Truly fucking unbelievable.', 'Pack the damn {item} already.'],
    unpack: ['Unpacking? Are you shitting me?', 'Going backwards. Brilliant. Fucking brilliant.'],
    m25: ['25%. Slow clap, dumbass.', 'A quarter done. Don’t hurt yourself.'],
    m50: ['Halfway. Don’t get cocky.', '50%. Holy crap, it’s alive.'],
    m75: ['75%?! Oh hell no.', 'Three quarters. I’m starting to sweat, damn it.'],
  },
  friendly: {
    sleep: ['Zzz… start whenever you like.', 'Zzz… I’m saving my energy.'],
    start: ['Let’s pack! First one to 100% wins.', 'I’m stretching. Start whenever you’re ready.'],
    ahead: ['I’m ahead! Maybe knock out a few quick ones?', 'A few items and you’ll catch me.'],
    slight: ['Neck and neck-ish. Keep going!', 'Just a little ahead. You’ve got this.'],
    close: ['It’s a tie! Next item decides it.', 'Dead even. Fun!'],
    behind: ['Nice! You’re pulling ahead.', 'You’re ahead. I’d better hurry.'],
    wayBehind: ['Wow, you’re flying! I’m way behind.', 'Speedy packer! I can’t keep up.'],
    meltdown: ['You’re unstoppable! I give up. Nicely done.'],
    crunch: ['Under a day to go. Final push!', 'Almost time to leave. You can do it.'],
    lost: ['I finished first! You can still get everything packed.', 'I’m done. Keep going, you’re close.'],
    lostDone: ['All packed! Have a great trip.'],
    won: ['You win! Have an amazing trip.', 'Great packing! See you next trip.'],
    item: ['Don’t forget {item}!', 'Still on the list: {item}.'],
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
      gnomeImg(MOOD[state], outfitFor(trip), 'lg'),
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
    gnomeImg(MOOD[state], outfitFor(trip), 'strip'),
    h('span', { class: 'gnome-strip-side' },
      h('span', { class: 'bubble', text: quipFor(trip, x, state) }),
      h('span', { class: 'mini-race' },
        h('span', { class: 'mini g' }, h('b', { text: 'Gnome' }), ' ', pct(x.gnome)),
        h('span', { class: 'mini y' }, h('b', { text: x.who === 'All' ? 'You' : x.who }), ' ', pct(x.you)))));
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
    h('div', { class: 'victory' }, gnomeImg('sad', o, 'xl'),
      h('p', { class: 'victory-title', text: isNew ? `${OUTFITS[o].name} unlocked!` : `${OUTFITS[o].name}: win #${load().trophies[o].wins}` }),
      h('p', { class: 'muted', text: isNew ? 'He’s yours for the collection. Find it in Settings → Game mode.' : 'Another one for the trophy shelf.' })),
    collectionGrid(),
  ]);
}

export function collectionGrid() {
  const t = load().trophies;
  return h('div', { class: 'gnome-shelf' }, Object.entries(OUTFITS).map(([k, o]) =>
    h('div', { class: 'shelf-item' + (t[k] ? '' : ' locked') },
      gnomeImg(t[k] ? 'winning' : 'confident', k, 'md'),
      h('span', { class: 'shelf-name', text: t[k] ? o.name : '???' }),
      h('span', { class: 'muted small', text: t[k] ? (t[k].wins > 1 ? `${t[k].wins} wins` : 'Won') : `Win ${o.type === 'any other' ? 'any other' : 'a ' + o.type} trip` }))));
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
      segmented([['friendly', 'Friendly'], ['cheeky', 'Heckle'], ['savage', 'Savage']], g.tone, (v) => setPref({ tone: v })),
      h('span', { class: 'hint', text: { friendly: 'Cheers you on.', cheeky: 'Teases you, kid-friendly.', savage: 'Mean, with swearing. Not for the kids’ phones.' }[g.tone] || '' })),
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
