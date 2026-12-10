// Games. Each trip has a game (trip.game, shared with everyone on it):
//  - "gnome": each phone races its own gnome who packs on a schedule.
//  - "family": a shared scoreboard of who's most packed; the gnome announces.
// Trips with no game picked use this phone's default. Attitude, kid mode and
// gnome trophies are per phone.
import { S, ctx, h, render, toast, segmented, selectEl, openSheet, menuSheet, iconBtn, parseDate, fmtDay, isPet, people, myName } from './ui.js';
import { icon } from './icons.js';

/* ================= device prefs ================= */
const KEY = 'pack-list-game-v1';
const DEF = { def: null, hide: false, kid: false, level: 'normal', tone: 'cheeky', playAs: 'All', races: {}, trophies: {} };
let G = null;
const load = () => {
  if (G) return G;
  try { G = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { G = { ...DEF }; }
  if (G.def == null) G.def = G.mode === 'gnome' ? 'gnome' : 'none'; // older single "mode" setting
  return G;
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch { /* private mode */ } };
const applyKid = () => document.body.classList.toggle('kid-mode', !!load().kid);
const setPref = (patch) => { Object.assign(load(), patch); save(); applyKid(); render(); };
applyKid();

export const GAMES = [
  ['none', 'No game', 'Just the list.'],
  ['gnome', 'Gnome race', 'Each person races their own gnome, who packs on a schedule. Beat him to add him to your collection.'],
  ['family', 'Family race', 'A shared scoreboard for who’s most packed. The gnome announces.'],
];
// The game showing on this phone for a trip.
export function modeFor(trip) {
  const g = load();
  if (g.hide || !trip) return 'none';
  const m = trip.game || g.def;
  return m === 'gnome' || m === 'family' ? m : 'none';
}
export const kidMode = () => !!load().kid;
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

/* ================= climbing scene (trip header) ================= */
// A little scene in the trip header. The gnome climbs (trees) or hikes
// (mountain, hill) from the bottom at 0% packed to the top at 100%, then
// shows his winning picture. Progress is the whole trip, everyone's items.
// Frames: gnomes/frames/<outfit>-<climb|hike><1|2>.png, all on one 120x152
// canvas. When progress changes he moves there, flipping frames 4x a second.
const SCENE_W = 76, SCENE_H = 88, GN_W = 30, GN_H = 38;
const SCENES = {
  // feet position (scene px) at 0% and at 100%
  base: { kind: 'pine', move: 'climb', from: [37, 87], to: [37, 50] },
  beach: { kind: 'palm', move: 'climb', from: [37, 87], to: [37, 50] },
  snow: { kind: 'mountain', move: 'hike', from: [14, 87], to: [46, 39] },
  pack: { kind: 'hill', move: 'hike', from: [14, 87], to: [46, 50] },
};
const SCENE_SVG = {
  pine: '<rect x="51" y="30" width="5" height="58" rx="1.5" class="sc-wood"/><path d="M53.5 4 62 17h-3.5L66 29h-4l8 13H37l8-13h-4l7.5-12H45z" class="sc-leaf"/>',
  palm: '<path d="M50 88c1-20 2-38 6-58h5c-3 20-4 38-4 58z" class="sc-wood"/><path d="M58 30c-6-10-16-12-24-8 9-1 15 2 21 9zM58 30c4-11 13-15 22-13-9 2-15 6-19 14zM58 30c-9-4-19 0-23 7 7-5 14-6 21-5zM58 30c8-5 17-3 21 4-7-3-13-3-19 0z" class="sc-leaf"/>',
  mountain: '<path d="M0 88 50 34l26 30v24z" class="sc-hill"/><path d="m50 34 8.5 9.8-4.5-1.6-4 3.4-4-3.4-4.5 2.3z" class="sc-snow"/>',
  hill: '<path d="M0 88C10 70 30 52 50 50s26 14 26 20v18z" class="sc-hill"/><path d="M58 50v-9" class="sc-pole"/><path d="M58 41h9l-2 3 2 3h-9" class="sc-flag"/>',
};
const lastClimb = new Map(); // trip id -> last progress shown, so he moves from there

export function climbScene(trip) {
  if (load().hide || !S.t.loaded.entries || S.t.id !== trip.id) return null;
  const all = S.t.entries;
  if (!all.length) return null;
  const p = all.filter((e) => e.status === 'packed').length / all.length;
  const o = OUTFITS[outfitFor(trip)] ? outfitFor(trip) : 'base';
  const sc = SCENES[o];
  const at = (v) => {
    const fx = sc.from[0] + (sc.to[0] - sc.from[0]) * v, fy = sc.from[1] + (sc.to[1] - sc.from[1]) * v;
    return `left:${((fx - GN_W / 2) / SCENE_W) * 100}%;top:${((fy - GN_H) / SCENE_H) * 100}%`;
  };
  const prev = lastClimb.has(trip.id) ? lastClimb.get(trip.id) : 0;
  lastClimb.set(trip.id, p);
  const done = p >= 1;
  const frame = (n) => h('img', { class: 'cf f' + n, src: `gnomes/frames/${o}-${sc.move}${n}.png`, alt: '', draggable: 'false', decoding: 'async' });
  const climber = h('span', { class: 'climber', style: at(done ? 1 : prev) },
    done && prev >= 1 ? gnomeImg('winning', o, 'cf win') : [frame(1), frame(2)]);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${SCENE_W} ${SCENE_H}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = SCENE_SVG[sc.kind]; // static, trusted markup only
  const el = h('div', { class: `climb-scene ${sc.kind}`, role: 'img', 'aria-label': `Gnome ${done ? 'made it to the top' : sc.move === 'climb' ? 'climbing' : 'hiking'}: ${Math.round(p * 100)}% packed` }, svg, climber);
  if (prev !== p) {
    // Draw at the old spot, then move to the new one with the frames flipping.
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      climber.classList.add('moving');
      climber.setAttribute('style', at(p));
      setTimeout(() => {
        climber.classList.remove('moving');
        if (done && climber.isConnected) climber.replaceChildren(gnomeImg('winning', o, 'cf win'));
      }, reduce ? 0 : 1300);
    }));
  }
  return el;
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
const DAYMS = 864e5;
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
  if (!S.t.loaded.entries) return null;
  if (modeFor(trip) === 'family') return familyCard(trip);
  if (modeFor(trip) !== 'gnome') return null;
  const x = raceFor(trip);
  settle(trip, x);
  const state = stateOf(x);
  const youLabel = x.who === 'All' ? 'You' : x.who;
  return h('section', { class: 'card gnome-card' },
    h('div', { class: 'card-head' }, h('h3', {}, icon('star'), 'Gnome race'), iconBtn('gear', 'Game settings', () => gameSheet(trip), 'small')),
    h('div', { class: 'gnome-row' },
      gnomeImg(MOOD[state], outfitFor(trip), 'lg'),
      h('div', { class: 'bubble', text: quipFor(trip, x, state) })),
    raceBar('Gnome', x.gnome, 'g'),
    raceBar(youLabel, x.you, 'y'),
    (() => { const f = finishLine(x); return f ? h('p', { class: 'hint', text: f + (trip.startDate ? '' : ' Add trip dates so he knows when you leave.') }) : null; })());
}

export function gnomeStrip(trip) {
  if (!S.t.loaded.entries) return null;
  if (modeFor(trip) === 'family') return familyStrip(trip);
  if (modeFor(trip) !== 'gnome') return null;
  const x = raceFor(trip);
  settle(trip, x);
  const state = stateOf(x);
  return h('button', { type: 'button', class: 'gnome-strip', onclick: () => gameSheet(trip), 'aria-label': 'Gnome race' },
    gnomeImg(MOOD[state], outfitFor(trip), 'strip'),
    h('span', { class: 'gnome-strip-side' },
      h('span', { class: 'bubble', text: quipFor(trip, x, state) }),
      h('span', { class: 'mini-race' },
        h('span', { class: 'mini g' }, h('b', { text: 'Gnome' }), ' ', pct(x.gnome)),
        h('span', { class: 'mini y' }, h('b', { text: x.who === 'All' ? 'You' : x.who }), ' ', pct(x.you)))));
}

/* ================= family race ================= */
const BONUS = 2; // points for each claimed shared job that's packed
const MEDALS = ['🥇', '🥈', '🥉'];
const packed = (e) => e.status === 'packed';

// Everyone (not pets) with items on the trip, best first. Finishers keep
// their finishing order; everyone else is ranked by score.
function standings(trip) {
  const fin = trip.raceFinish || {};
  const names = [...new Set([...(trip.travelers || []), ...S.t.entries.map((e) => e.person)])].filter((n) => n && n !== 'Shared' && !isPet(n));
  const list = names.map((name) => {
    const own = S.t.entries.filter((e) => e.person === name);
    const jobs = S.t.entries.filter((e) => e.person === 'Shared' && e.claimedBy === name);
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
  savage: {
    start: ['Zero items packed. What the hell are you all doing?', 'On your marks, get set, get off your asses.'],
    leader: ['{leader} is winning. The rest of you are embarrassing.', '{leader} is in the lead. Everyone else, get your shit together.'],
    last: ['{last} is dead last. Holy crap, {last}.', '{last}, we’re leaving soon. Pack your damn stuff.', '{last} packs like a sloth on sedatives.'],
    close: ['{leader} and {second} are neck and neck. Most exciting shit I’ve seen all week.'],
    finished: ['{name} is fucking DONE. Show-off.', '{name} finished. The rest of you, move your asses.'],
    allDone: ['Everyone’s packed. About damn time.'],
    check: ['{name} packed something. Alert the media.', 'Hell yeah, {name}.'],
    claim: ['{name} claimed a shared job. Suck-up. +2.'],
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
  const otherName = others.length === 1 ? (trip.familyNames || {})[others[0]] || 'Other family' : 'Other families';
  const myName2 = (trip.familyNames || {})[myHid] || S.household?.name || 'Your family';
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
    h('div', { class: 'card-head' }, h('h3', {}, icon('people'), 'Family race'), iconBtn('gear', 'Game settings', () => gameSheet(trip), 'small')),
    h('div', { class: 'gnome-row' }, gnomeImg(a.mood, outfitFor(trip), 'lg'), h('div', { class: 'bubble', text: a.text })),
    scoreboard(trip, list));
}

function familyStrip(trip) {
  const list = standings(trip);
  recordFinishes(trip, list);
  const a = announce(trip, list);
  return h('button', { type: 'button', class: 'gnome-strip', 'aria-label': 'Family race scoreboard',
    onclick: () => openSheet('Family race', [h('div', { class: 'gnome-row' }, gnomeImg(a.mood, outfitFor(trip), 'lg'), h('div', { class: 'bubble', text: a.text })), scoreboard(trip, list)]) },
    gnomeImg(a.mood, outfitFor(trip), 'strip'),
    h('span', { class: 'gnome-strip-side' },
      h('span', { class: 'bubble', text: a.text }),
      h('span', { class: 'mini-race' }, list.slice(0, 3).map((r) =>
        h('span', { class: 'mini' }, r.fin && r.place <= 3 ? MEDALS[r.place - 1] + ' ' : `${r.place}. `, h('b', { text: r.name }), ' ', pct(r.pct), r.bonus ? h('span', { class: 'bonus', text: ` +${r.bonus}` }) : null)))));
}

// "Claim" button on shared items during a family race.
export function claimButton(trip, e) {
  if (modeFor(trip) !== 'family' || e.person !== 'Shared') return null;
  const path = `trips/${trip.id}/entries/${e.id}`;
  const names = standings(trip).map((r) => r.name);
  const pickWho = () => menuSheet('Who’s taking this job?', [
    ...names.map((n) => [n, () => { ctx.store.update(path, { claimedBy: n }); toast(fill(pick(tone().claim, n + e.id), { name: n })); }, false, 'star']),
    e.claimedBy ? ['Unclaim', () => ctx.store.update(path, { claimedBy: null }), true, 'x'] : null,
  ]);
  return h('button', { type: 'button', class: 'claim' + (e.claimedBy ? ' on' : ''), onclick: pickWho, 'aria-label': e.claimedBy ? `Claimed by ${e.claimedBy}` : 'Claim this shared job' },
    e.claimedBy ? `★ ${e.claimedBy}` : 'Claim');
}

/* ================= kid mode: stickers, sound, celebration ================= */
let lastTap = { x: innerWidth / 2, y: innerHeight / 2 };
document.addEventListener('pointerdown', (ev) => { lastTap = { x: ev.clientX, y: ev.clientY }; }, true);
const STICKERS = ['⭐', '🎉', '✨', '🌟', '🎈', '💥', '🏕️', '🦄'];
function stickerBurst() {
  const wrap = h('div', { class: 'burst', style: `left:${lastTap.x}px;top:${lastTap.y}px` });
  for (let i = 0; i < 9; i++) {
    const ang = (Math.PI * 2 * i) / 9 + Math.random() * 0.5;
    const dist = 50 + Math.random() * 50;
    wrap.append(h('span', { style: `--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist - 20}px;animation-delay:${Math.random() * 60}ms` }, STICKERS[Math.floor(Math.random() * STICKERS.length)]));
  }
  document.body.append(wrap);
  setTimeout(() => wrap.remove(), 1100);
}
let audio;
function chime(big) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const notes = big ? [523, 659, 784, 1047] : [660, 990];
    notes.forEach((f, i) => {
      const o = audio.createOscillator(); const g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t = audio.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.3);
    });
  } catch { /* no audio */ }
}
function celebrate(trip, name) {
  const el = h('div', { class: 'celebrate', role: 'status', onclick: () => el.remove() },
    h('div', { class: 'celebrate-box' }, gnomeImg('winning', outfitFor(trip), 'xl'), h('div', { class: 'celebrate-text', text: `${name} is PACKED!` }), h('div', { class: 'celebrate-sub', text: '🎉 🎉 🎉' })));
  document.body.append(el);
  for (let i = 0; i < 3; i++) setTimeout(() => { lastTap = { x: innerWidth * (0.25 + 0.25 * i), y: innerHeight * 0.3 }; stickerBurst(); }, i * 180);
  chime(true);
  setTimeout(() => el.remove(), 3200);
}

/* ================= reactions to a check-off ================= */
export function onCheck(trip, packedNow, e) {
  const mode = modeFor(trip);
  if (kidMode() && packedNow) { stickerBurst(); chime(false); }
  if (mode === 'gnome') return gnomeReact(trip, packedNow);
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

function gnomeReact(trip, packedNow) {
  const t = Q[load().tone] || Q.cheeky;
  const before = raceFor(trip).you;
  setTimeout(() => {
    if (S.t.id !== trip.id) return;
    const x = raceFor(trip);
    if (x.r.result === 'won') return;
    const seed = `${trip.id}|${Date.now()}`;
    if (!packedNow) { if (Math.random() < 0.25) toast(`Gnome: ${pick(t.unpack, seed)}`); return; }
    const m = [[0.75, 'm75'], [0.5, 'm50'], [0.25, 'm25']].find(([v]) => before < v && x.you >= v && x.you < 1);
    if (m) { toast(`Gnome: ${pick(t[m[1]], seed)}`); return; }
    if (x.you < 1 && Math.random() < 0.2) toast(`Gnome: ${quipFor(trip, { ...x, now: Date.now() + Math.random() * 1e9 }, stateOf(x))}`);
  }, 350);
}

function victorySheet(trip, o, isNew) {
  openSheet('You beat the gnome!', [
    h('div', { class: 'victory' }, gnomeImg('sad', o, 'xl'),
      h('p', { class: 'victory-title', text: isNew ? `${OUTFITS[o].name} unlocked!` : `${OUTFITS[o].name}: win #${load().trophies[o].wins}` }),
      h('p', { class: 'muted', text: isNew ? 'He’s yours for the collection. Find it in Settings → Games.' : 'Another one for the trophy shelf.' })),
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
  if (!rows.length) return h('p', { class: 'hint', text: 'Medals show up here after a family race: 1st, 2nd and 3rd to finish packing.' });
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

function phoneOptions(trip, mode) {
  const g = load();
  const out = [
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Gnome attitude (this phone)' }),
      segmented([['friendly', 'Friendly'], ['cheeky', 'Heckle'], ['savage', 'Savage']], g.tone, (v) => setPref({ tone: v })),
      h('span', { class: 'hint', text: { friendly: 'Cheers you on.', cheeky: 'Teases you, kid-friendly.', savage: 'Mean, with swearing. Not for the kids’ phones.' }[g.tone] || '' })),
  ];
  if (mode === 'gnome') {
    out.push(h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Gnome speed' }),
      segmented(Object.entries(LEVELS).map(([k, [l]]) => [k, l]), g.level, (v) => setPref({ level: v })),
      h('span', { class: 'hint', text: `${LEVELS[g.level][0]}: ${LEVELS[g.level][1]}. Changing it restarts the race.` })));
    if (trip) {
      const names = [...new Set([...(trip.travelers || []), ...S.t.entries.map((e) => e.person)])].filter((n) => n && n !== 'Shared');
      const sel = selectEl([['All', 'The whole trip'], ...names.map((n) => [n, n])], names.includes(g.playAs) ? g.playAs : 'All');
      sel.addEventListener('change', () => setPref({ playAs: sel.value }));
      out.push(h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Racing with' }), sel,
        h('span', { class: 'hint', text: 'Pick a person to race only their items.' })));
    }
  }
  out.push(check('Kid mode', g.kid, (v) => setPref({ kid: v }), 'Big check boxes, stickers and a sound for every item, and a celebration at 100%.'));
  return out;
}

export function gameSheet(trip) {
  const body = h('div', { class: 'stack' });
  const draw = () => {
    const live = S.trips.find((t) => t.id === trip.id) || trip;
    const mode = live.game || load().def;
    body.replaceChildren(
      h('p', { class: 'hint', text: 'The game for this trip. Everyone on the trip gets the same one.' }),
      gamePicker(mode, (k) => { ctx.store.update(`trips/${trip.id}`, { game: k }); live.game = k; render(); setTimeout(draw, 0); }),
      ...(mode !== 'none' ? phoneOptions(live, mode) : []),
      mode === 'gnome' ? h('button', { type: 'button', class: 'btn small', onclick: () => {
        if (!confirm('Restart the race? The gnome starts from your current progress.')) return;
        delete load().races[trip.id]; save(); render(); draw();
      } }, icon('back'), 'Restart this race') : null,
      mode === 'gnome' ? h('h4', { class: 'shelf-head', text: 'Your gnome collection' }) : null,
      mode === 'gnome' ? collectionGrid() : null,
      mode === 'family' ? h('h4', { class: 'shelf-head', text: 'Family medals' }) : null,
      mode === 'family' ? familyMedals() : null);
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
    ...(g.hide ? [] : phoneOptions(null, g.def === 'gnome' ? 'gnome' : 'other')),
    h('h4', { class: 'shelf-head', text: 'Family medals' }), familyMedals(),
    h('h4', { class: 'shelf-head', text: 'Your gnome collection' }), collectionGrid());
}
