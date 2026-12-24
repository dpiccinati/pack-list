// Kid mode's surprises. Every check-off gets a sticker burst plus one short show
// (fireworks, a dancing gnome, balloons, a gnome parade or confetti), drawn from a
// shuffled bag so the same one never plays twice in a row. Nothing here takes
// taps, so a kid can keep packing while a show plays.
import { h } from './ui.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const any = (arr) => arr[Math.floor(Math.random() * arr.length)];

let lastTap = { x: innerWidth / 2, y: innerHeight / 2 };
document.addEventListener('pointerdown', (ev) => { lastTap = { x: ev.clientX, y: ev.clientY }; }, true);

/* ---------- sound ---------- */
let audio;
// notes: [frequency, start (s), length (s), slide-to frequency]
function play(notes, type = 'sine', vol = 0.18) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    for (const [f, at, len = 0.25, to] of notes) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.05);
    }
  } catch { /* no audio */ }
}

/* ---------- stickers ---------- */
const STICKERS = ['⭐', '🎉', '✨', '🌟', '🎈', '💥', '🏕️', '🦄'];
function stickers(at) {
  const wrap = h('div', { class: 'burst', style: `left:${at.x}px;top:${at.y}px` });
  for (let i = 0; i < 9; i++) {
    const ang = (Math.PI * 2 * i) / 9 + rnd(0, 0.5), dist = rnd(50, 100);
    wrap.append(h('span', { style: `--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist - 20}px;animation-delay:${rnd(0, 60)}ms` }, any(STICKERS)));
  }
  document.body.append(wrap);
  setTimeout(() => wrap.remove(), 1100);
}

/* ---------- shows ---------- */
const COLORS = ['#ff5a5f', '#ffb400', '#ffe14d', '#3ecf8e', '#3fa9f5', '#b36bff', '#ff7ac6'];
const gnome = (outfit, mood) => h('img', { src: `gnomes/${outfit}-${mood}.webp`, alt: '' });

// Each show fills an overlay and returns how long it runs (ms).
const SHOWS = {
  fireworks(el) {
    for (let r = 0; r < 4; r++) {
      const color = COLORS[(r * 2 + Math.floor(rnd(0, 2))) % COLORS.length], delay = r * 260;
      const rocket = h('div', { class: 'fw', style: `left:${18 + r * 21 + rnd(-5, 5)}%;top:${rnd(16, 40)}%;--c:${color};--d:${delay}ms` }, h('i', { class: 'fw-trail' }));
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16, dist = i % 2 ? 120 : 74;
        rocket.append(h('b', { style: `--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist}px` }));
      }
      el.append(rocket);
      play([[300, delay / 1000, 0.35, 1200], [170, delay / 1000 + 0.38, 0.3, 50]], 'triangle', 0.12);
    }
    return 2200;
  },
  dance(el, outfit) {
    el.append(h('div', { class: 'kf-dancer' }, gnome(outfit, 'winning')),
      ...['🎵', '🎶', '🎵', '🎶'].map((n, i) => h('span', { class: 'kf-note', style: `left:${28 + i * 14}%;--d:${i * 260}ms` }, n)));
    play([[523, 0.1], [523, 0.3], [784, 0.5], [659, 0.7], [784, 0.95], [1047, 1.15, 0.45]], 'triangle', 0.14);
    return 2300;
  },
  balloons(el) {
    for (let i = 0; i < 12; i++) el.append(h('span', { class: 'kf-balloon', style: `left:${4 + i * 8}%;font-size:${rnd(34, 58)}px;--d:${rnd(0, 700)}ms;--sway:${rnd(-40, 40)}px` }, any(['🎈', '🎈', '🎈', '🦋', '🛸'])));
    play([[392, 0.05, 0.3, 520], [523, 0.3, 0.3, 700], [659, 0.55, 0.45, 1050]], 'sine', 0.14);
    return 2700;
  },
  parade(el, outfit) {
    const hiker = h('div', { class: 'kf-hiker' },
      h('img', { class: 'f1', src: `gnomes/frames/${outfit}-hike1.png`, alt: '' }), h('img', { class: 'f2', src: `gnomes/frames/${outfit}-hike2.png`, alt: '' }));
    el.append(h('div', { class: 'kf-parade' }, any([['🐿️', '🦔', '🐢'], ['🐥', '🐥', '🐥'], ['🦊', '🐰', '🐸']]).map((a, i) => h('span', { style: `--d:${i * 90}ms` }, a)), hiker));
    play([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i % 2 ? 330 : 262, 0.1 + i * 0.26, 0.14]), 'square', 0.05);
    return 2700;
  },
  confetti(el) {
    for (let i = 0; i < 60; i++) el.append(h('i', { class: 'kf-confetti', style: `left:${rnd(0, 100)}%;background:${any(COLORS)};--d:${rnd(0, 600)}ms;--sway:${rnd(-70, 70)}px;--turn:${rnd(300, 1000)}deg` }));
    play([[784, 0.05, 0.12], [988, 0.15, 0.12], [1175, 0.25, 0.12], [1568, 0.35, 0.4]], 'triangle', 0.13);
    return 2400;
  },
};

let bag = [], last = '', showing = null;
function nextShow() {
  if (!bag.length) {
    bag = Object.keys(SHOWS).sort(() => Math.random() - 0.5);
    if (bag[bag.length - 1] === last) bag.reverse();
  }
  return (last = bag.pop());
}
function startShow(name, outfit) {
  showing?.remove(); // a new check-off takes over from the last show
  // Reduce Motion: the gnome just appears for a moment, holding still.
  const kind = reduced() ? 'dance' : name;
  const el = showing = h('div', { class: 'kidshow', 'data-show': kind, 'aria-hidden': 'true' });
  const ms = SHOWS[kind](el, outfit);
  document.body.append(el);
  setTimeout(() => { el.remove(); if (showing === el) showing = null; }, ms);
}

// One item checked off. A row for several people packs them all in one tap, so
// calls that land together count as one.
let lastFun = 0;
export function kidCheer(outfit) {
  if (Date.now() - lastFun < 100) return;
  lastFun = Date.now();
  stickers(lastTap);
  play([[660, 0], [990, 0.09]]);
  startShow(nextShow(), outfit);
}

// Someone's whole list is packed.
export function kidCelebrate(name, img, outfit) {
  document.querySelector('.celebrate')?.remove();
  const el = h('div', { class: 'celebrate', role: 'status', onclick: () => el.remove() },
    h('div', { class: 'celebrate-box' }, img, h('div', { class: 'celebrate-text', text: `${name} is PACKED!` }), h('div', { class: 'celebrate-sub', text: '🎉 🎉 🎉' })));
  document.body.append(el);
  if (!reduced()) startShow('fireworks', outfit);
  for (let i = 0; i < 3; i++) setTimeout(() => stickers({ x: innerWidth * (0.25 + 0.25 * i), y: innerHeight * 0.3 }), i * 180);
  play([[523, 0], [659, 0.09], [784, 0.18], [1047, 0.27]]);
  setTimeout(() => el.remove(), 3200);
}
