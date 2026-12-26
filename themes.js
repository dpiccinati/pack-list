// Trip themes: each trip takes its colors and header scene from its first trip
// type (Snow for ski, Sand for beach, Earth for camping/backpacking, Water for
// lakes and boats; Trailhead, the app's own look, for everything else).
// Light mode shows a daytime scene, dark mode the same place at night.
// Everything here is drawn from code; nothing comes from user input.

const T = {
  trail: {
    L: { bg: '#f2ede2', bg2: '#e9e2d3', card: '#fffcf5', text: '#24291f', muted: '#6f6b5d', line: '#ddd4c2', pri: '#2f4a35', acc: '#b5653a', sky: '#456b85', motif: '#2f4a35' },
    D: { bg: '#131813', bg2: '#1a211b', card: '#1e2620', text: '#ece6d6', muted: '#a29d8a', line: '#2e3a30', pri: '#a9c79f', acc: '#e08a56', sky: '#16263a', motif: '#a9c79f' },
  },
  snow: {
    L: { bg: '#eef2f5', bg2: '#e2e9ef', card: '#fbfdff', text: '#1c2733', muted: '#627384', line: '#d6e0e9', pri: '#1f3a55', acc: '#c93a33', sky: '#356d9e', motif: '#7fa7c9' },
    D: { bg: '#0f1620', bg2: '#141d29', card: '#182230', text: '#e6eef6', muted: '#93a4b6', line: '#263447', pri: '#9cc3e6', acc: '#ff6b5e', sky: '#0f1f35', motif: '#9cc3e6' },
  },
  sand: {
    L: { bg: '#f6eee1', bg2: '#efe3cf', card: '#fffaf1', text: '#3a2c1f', muted: '#7d6a55', line: '#ecdcc3', pri: '#1d6b73', acc: '#c4603a', sky: '#2f8299', motif: '#d9a86a' },
    D: { bg: '#1a1510', bg2: '#201a14', card: '#241d16', text: '#f3e8d8', muted: '#b3a08a', line: '#3a2f24', pri: '#6cc4c4', acc: '#ff9a6e', sky: '#0e2433', motif: '#c99a5e' },
  },
  earth: {
    L: { bg: '#ebe8db', bg2: '#e1ddcc', card: '#fbf9f1', text: '#22281c', muted: '#6b6a58', line: '#dcd9c6', pri: '#3b5527', acc: '#a8701f', sky: '#4f7fa0', motif: '#3b5527' },
    D: { bg: '#12150f', bg2: '#171b13', card: '#1c2017', text: '#ebe7d6', muted: '#a19d88', line: '#2f3527', pri: '#a6c98a', acc: '#e8a94a', sky: '#121a26', motif: '#a6c98a' },
  },
  water: {
    L: { bg: '#e8f0ef', bg2: '#dbe7e5', card: '#f8fcfb', text: '#15302f', muted: '#5b7472', line: '#d0e0de', pri: '#0f4f5c', acc: '#b86e12', sky: '#2f7795', motif: '#5fa8a3' },
    D: { bg: '#0c1718', bg2: '#101d1f', card: '#142224', text: '#e3f0ee', muted: '#8fa9a6', line: '#213536', pri: '#7fd0cb', acc: '#ffb54d', sky: '#0a2230', motif: '#7fd0cb' },
  },
};

// Which theme a trip gets, from its first trip type (custom types included).
export function themeKey(trip) {
  const t = ((trip?.tripTypes || [])[0] || '').toLowerCase();
  if (/ski|snow|winter/.test(t)) return 'snow';
  if (/beach|sand|tropic|island/.test(t)) return 'sand';
  if (/lake|boat|cruise|sail|river|water|kayak|canoe/.test(t)) return 'water';
  if (/backpack|camp|hik|trek|climb|trail/.test(t)) return 'earth';
  return 'trail';
}

/* ---------- colors: one <style> swapped in while a trip is open ---------- */
const enc = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const TILE = {
  trail: (c) => `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160' fill='none' stroke='${c}' stroke-width='1.2' opacity='.12'><ellipse cx='80' cy='80' rx='70' ry='45'/><ellipse cx='80' cy='80' rx='50' ry='30'/><ellipse cx='80' cy='80' rx='28' ry='16'/></svg>`,
  snow: (c) => `<svg xmlns='http://www.w3.org/2000/svg' width='90' height='90' stroke='${c}' stroke-width='1.4' stroke-linecap='round' opacity='.3'><g transform='translate(22 22)'><path d='M0-8V8M-7-4L7 4M-7 4L7-4'/></g><g transform='translate(68 58) scale(.6)'><path d='M0-8V8M-7-4L7 4M-7 4L7-4'/></g></svg>`,
  sand: (c) => `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='60' fill='none' stroke='${c}' stroke-width='1.4' opacity='.3'><path d='M0 20q15-8 30 0t30 0 30 0 30 0'/><path d='M0 45q15-8 30 0t30 0 30 0 30 0' opacity='.6'/></svg>`,
  earth: (c) => `<svg xmlns='http://www.w3.org/2000/svg' width='110' height='110' fill='${c}' opacity='.11'><path d='M20 10l12 22h-6l10 18H4l10-18H8z'/><path d='M78 55l9 16h-4l7 13H66l7-13h-4z'/></svg>`,
  water: (c) => `<svg xmlns='http://www.w3.org/2000/svg' width='100' height='50' fill='none' stroke='${c}' stroke-width='1.4' stroke-linecap='round' opacity='.3'><path d='M5 15q8-6 16 0t16 0'/><path d='M55 38q8-6 16 0t16 0'/></svg>`,
};
const vars = (c) => `--bg:${c.bg};--bg-2:${c.bg2};--card:${c.card};--text:${c.text};--muted:${c.muted};--line:${c.line};--forest:${c.pri};--rust:${c.acc};--sky:${c.sky};`;

let current = null;
export function applyTheme(key) {
  if (key === current) return;
  current = key;
  let el = document.getElementById('trip-theme');
  if (!key) { el?.remove(); return; }
  if (!el) { el = document.createElement('style'); el.id = 'trip-theme'; document.head.append(el); }
  const { L, D } = T[key];
  el.textContent = `:root{${vars(L)}}body{background-image:${enc(TILE[key](L.motif))}}
@media (prefers-color-scheme: dark){:root{${vars(D)}}body{background-image:${enc(TILE[key](D.motif))}}}`;
}

/* ---------- header scenes ---------- */
// Art is drawn in a 160×136 box pinned to the header's bottom-right; the ground
// strip (300×30, stretched) runs the full width underneath it.
const H = 136, GT = H - 30;
const sun = (x, y) => `<circle cx='${x}' cy='${y}' r='15' fill='#ffd36b' fill-opacity='.25'/><circle cx='${x}' cy='${y}' r='10' fill='#ffd36b'/>`;
const moon = (x, y, sky) => `<circle cx='${x}' cy='${y}' r='9' fill='#f4f1e3'/><circle cx='${x + 4}' cy='${y - 3}' r='8' fill='${sky}'/>`;
const STARS = `<g fill='#fff'><circle cx='24' cy='40' r='.8'/><circle cx='104' cy='34' r='.8'/><circle cx='118' cy='12' r='1.2'/><circle cx='138' cy='40' r='.8'/><circle cx='154' cy='56' r='1'/><circle cx='40' cy='12' r='1'/></g>`;
const cloud = (x, y, s) => `<path transform='translate(${x} ${y}) scale(${s})' d='M0 10h30a7 7 0 0 0-3-13 9 9 0 0 0-17-3 7 7 0 0 0-10 7 5 5 0 0 0 0 9z' fill='#fff' fill-opacity='.85'/>`;
// The sun and moon hang just left of the art box, clear of the header's buttons.
const sky = (n, c) => (n ? moon(-6, 22, c.sky) + STARS : sun(-6, 22) + cloud(104, 36, 0.7) + cloud(124, 54, 0.5) + cloud(14, 40, 0.5));
const waves = (y, a) => { let d = `M0 ${y}`; for (let x = 0; x < 300; x += 25) d += ` q12.5 -${a} 25 0`; return d + ' V30 H0Z'; };

const GROUND = {
  trail: (n) => `<path d='M0 12q75-10 150-2t150-4V30H0z' fill='${n ? '#24352a' : '#7f9b6c'}'/><path d='M0 20q100-8 200-2t100 0V30H0z' fill='${n ? '#1a281f' : '#62804f'}'/>`,
  snow: (n) => `<path d='M0 8Q75 0 150 6T300 5V30H0Z' fill='${n ? '#5d7590' : '#f4f8fc'}'/><path d='M0 18Q90 10 180 16T300 14V30H0Z' fill='${n ? '#4a5f78' : '#dde8f2'}'/>`,
  sand: (n) => `<path d='${waves(6, 3)}' fill='${n ? '#1d5260' : '#58b7c6'}'/><path d='M0 13Q80 8 160 12T300 11V30H0Z' fill='${n ? '#5a4a35' : '#f0d9a8'}'/><path d='M0 22Q100 18 200 22T300 21V30H0Z' fill='${n ? '#4d3f2d' : '#e8cb92'}'/>`,
  earth: (n) => `<path d='M0 10Q60 0 120 8T240 4T300 6V30H0Z' fill='${n ? '#1c2a1a' : '#7b9a55'}'/><path d='M0 18Q80 10 170 18T300 16V30H0Z' fill='${n ? '#141e12' : '#62813f'}'/>`,
  water: (n) => `<path d='${waves(5, 4)}' fill='${n ? '#174a5a' : '#6fbfd0'}'/><path d='${waves(13, 3)}' fill='${n ? '#103a48' : '#4aa3b8'}'/><path d='${waves(21, 2)}' fill='${n ? '#0b2c38' : '#2f87a0'}'/>`,
};

function mountain(left, peak, right, d, fill, cap) {
  const [px, py] = peak;
  const at = (x1, y) => px + (x1 - px) * (y - py) / (H - py);
  const y1 = py + d, xl = at(left, y1), xr = at(right, y1), w = xr - xl;
  return `<path d='M${left} ${H}L${px} ${py}L${right} ${H}Z' fill='${fill}'/>` +
    `<path d='M${px} ${py}L${xl} ${y1}L${xl + w * 0.25} ${y1 - 3}L${xl + w * 0.5} ${y1 + 3}L${xl + w * 0.75} ${y1 - 3}L${xr} ${y1}Z' fill='${cap}'/>`;
}

function palm(n) {
  const tr = n ? '#04090d' : '#8a6440', ring = n ? '#13232c' : '#6e4e30', a = n ? '#081319' : '#3fa060', b = n ? '#03080b' : '#2f8a4f', nut = n ? '#03080b' : '#6e4e30';
  const p0 = [92, H - 4], p1 = [94, H - 38], p2 = [103, 83], p3 = [114, 54];
  const pt = (t) => { const m = 1 - t; return [0, 1].map((i) => m * m * m * p0[i] + 3 * m * m * t * p1[i] + 3 * m * t * t * p2[i] + t * t * t * p3[i]); };
  const wAt = (t) => 8 - 3 * t;
  const Lp = [], Rp = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20, [x, y] = pt(t), w = wAt(t) / 2; Lp.push(`${x - w} ${y}`); Rp.unshift(`${x + w} ${y}`); }
  let rings = '';
  for (let i = 1; i < 9; i++) { const t = i / 9.5, [x, y] = pt(t), w = wAt(t) / 2 - 1.3; rings += `<path d='M${x - w} ${y - 0.5}L${x + w} ${y + 0.6}' stroke='${ring}' stroke-width='1.1' stroke-linecap='round'/>`; }
  const F = [['M0 0C-10 -10 -24 -10 -34 -2C-22 -6 -12 -4 0 2Z', b], ['M0 0C-6 -14 -18 -20 -28 -18C-16 -14 -8 -8 -1 2Z', a], ['M0 0C4 -14 16 -20 28 -16C16 -14 8 -8 1 2Z', a],
    ['M0 0C12 -8 26 -6 34 4C22 -2 12 -2 1 2Z', b], ['M0 1C-2 8 -8 14 -16 16C-8 10 -4 6 -1 0Z', b], ['M0 1C4 8 12 12 20 14C12 8 6 4 1 0Z', a]];
  return `<path d='M${Lp.join('L')}L${Rp.join('L')}Z' fill='${tr}'/>${rings}` +
    `<g transform='translate(${p3[0]} ${p3[1]}) scale(1.55)'>${F.map(([d, f]) => `<path d='${d}' fill='${f}'/>`).join('')}` +
    `<circle cx='-2' cy='2.5' r='2' fill='${nut}'/><circle cx='2' cy='2.5' r='1.9' fill='${nut}'/></g>`;
}

const BACK = {
  trail: (n, c) => sky(n, c) + `<g fill='none' stroke='#fff' stroke-opacity='.22' stroke-width='1.4'><ellipse cx='118' cy='80' rx='42' ry='18'/><ellipse cx='118' cy='80' rx='24' ry='10'/></g>` +
    `<path d='M30 ${H}Q95 56 160 72V${H}Z' fill='${n ? '#2b3e30' : '#93ad7f'}'/>`, // the gnome's hill
  snow: (n, c) => sky(n, c) + mountain(70, [100, 60], 134, 14, n ? '#2f4560' : '#c9dbea', n ? '#a9bccf' : '#fff') + mountain(92, [128, 38], 166, 16, n ? '#3c5574' : '#dfeaf4', n ? '#c9d6e4' : '#fff'),
  sand: (n, c) => sky(n, c),
  earth: (n, c) => sky(n, c) + `<g fill='${n ? '#0e160d' : '#3f6a33'}'>` +
    // the tall pine the gnome climbs: trunk on his right, three layers of branches
    `<rect x='64' y='80' width='4' height='${GT + 12 - 80}' fill='${n ? '#2a1d12' : '#6e4723'}'/><path d='M66 34l9 15h-4l11 17h-5l12 18H43l12-18h-5l11-17h-4z'/>` +
    `<path d='M78 ${GT + 12}l9-28 9 28z'/><path d='M140 ${GT + 12}l10-36 10 36z'/></g>`,
  water: (n, c) => sky(n, c) + `<path d='M50 ${GT + 6}Q80 ${GT - 44} 112 ${GT - 8}T160 ${GT - 8}V${GT + 6}Z' fill='${n ? '#10202a' : '#5f8f6a'}'/>`, // island the gnome hikes
};
const FRONT = {
  trail: () => '', snow: () => '',
  sand: (n) => palm(n),
  earth: (n) => `${n ? `<circle cx='112' cy='${GT + 2}' r='24' fill='#f3b45a' fill-opacity='.18'/>` : ''}<path d='M92 ${GT + 10}l20-28 20 28z' fill='${n ? '#f3b45a' : '#e59a37'}'/><path d='M112 ${GT - 18}v28' stroke='${n ? '#8a5a1e' : '#7a4f1c'}' stroke-width='2'/><path d='M106 ${GT + 10}l6-11 6 11z' fill='${n ? '#ffe3a3' : '#8a5a1e'}'/>` +
    (n ? `<path d='M136 ${GT + 12}l4-8 3 5 3-7 3 10z' fill='#ff9a4a'/>` : `<path d='M134 ${GT + 12}h14' stroke='#6e4723' stroke-width='2'/>`),
  water: (n) => `<g transform='translate(104 ${GT - 10})'><path d='M0 18h40l-6 7H6z' fill='${n ? '#c9d3d6' : '#fff'}'/><path d='M21 17V-6l15 23z' fill='${n ? '#d8913a' : '#ffb54d'}'/><path d='M19 17V0L7 17z' fill='${n ? '#b9c3c6' : '#fff'}' fill-opacity='.9'/>${n ? `<circle cx='21' cy='-6' r='1.6' fill='#ffe3a3'/>` : ''}</g>`,
};
const svg = (vb, style, inner, par = 'xMaxYMax meet') => `<svg viewBox='${vb}' preserveAspectRatio='${par}' style='${style}' aria-hidden='true'>${inner}</svg>`;
function sceneHtml(key, n) {
  const c = T[key][n ? 'D' : 'L'];
  const art = 'position:absolute;right:0;bottom:0;width:160px;height:136px;overflow:visible';
  return svg(`0 0 160 ${H}`, art, BACK[key](n, c)) +
    svg('0 0 300 30', 'position:absolute;left:0;right:0;bottom:0;width:100%;height:30px', GROUND[key](n), 'none') +
    svg(`0 0 160 ${H}`, art, FRONT[key](n));
}

// The day and night scenes for a header; CSS shows the one for the current mode.
export function sceneNodes(key) {
  return ['day', 'night'].map((m) => {
    const el = document.createElement('div');
    el.className = 'th-scene th-' + m;
    el.innerHTML = sceneHtml(key, m === 'night');
    return el;
  });
}

/* ---------- the route strip under the trip tabs ---------- */
// A slim band that stays pinned while you pack: a path from the start to the
// theme's goal, and the gnome (and in a crew race, everyone) placed along it by
// how much is packed. Land is drawn in a 360×64 box stretched to the width;
// the goal picture and the markers sit on top at fixed sizes so they never
// stretch. Points are feet positions (x in the 360 box, y in px).
const SW = 360, SH = 64;
const STRIP = {
  // across the snowfield, then up the mountain to the summit flag
  snow: {
    pts: [[16, 56], [150, 55], [232, 45], [300, 35]],
    land: (n) => `<path d='M0 ${SH}V57Q75 55 150 56L232 46L300 34L340 46L360 50V${SH}Z' fill='${n ? '#4a5f78' : '#f4f8fc'}'/><path d='M150 ${SH}L232 46L300 34L340 46L360 50V${SH}Z' fill='${n ? '#3c5574' : '#dfeaf4'}' fill-opacity='.7'/><path d='M278 38L300 34L320 40L308 39L300 42L290 38Z' fill='${n ? '#c9d6e4' : '#fff'}'/>`,
    goal: (n) => `<path d='M10 34V8' stroke='${n ? '#c9d6e4' : '#5a3b1d'}' stroke-width='1.6'/><path d='M10 8l12 4-12 4z' fill='${n ? '#ff6b5e' : '#c93a33'}'/>`,
    gx: 300, gy: 35, gw: 26, gh: 36, gdx: -10,
  },
  // up and over the ridge, then down to the tent
  earth: {
    pts: [[16, 56], [100, 55], [168, 36], [238, 55], [318, 55]],
    land: (n) => `<path d='M0 ${SH}V57L100 56L168 34L240 56L360 56V${SH}Z' fill='${n ? '#1c2a1a' : '#7b9a55'}'/><g fill='${n ? '#0e160d' : '#3f6a33'}'><path d='M60 57l7-16 7 16z'/><path d='M206 50l6-14 6 14z'/><path d='M262 57l7-17 7 17z'/></g>`,
    goal: (n) => `${n ? `<circle cx='16' cy='24' r='16' fill='#f3b45a' fill-opacity='.2'/>` : ''}<path d='M2 36l14-22 14 22z' fill='${n ? '#f3b45a' : '#e59a37'}'/><path d='M16 14v22' stroke='${n ? '#8a5a1e' : '#7a4f1c'}' stroke-width='1.5'/><path d='M12 36l4-8 4 8z' fill='${n ? '#ffe3a3' : '#8a5a1e'}'/>`,
    gx: 334, gy: 56, gw: 32, gh: 38, gdx: -16,
  },
  // across the sand and over the dune to the umbrella by the water
  sand: {
    pts: [[16, 56], [118, 55], [158, 45], [198, 55], [300, 55]],
    land: (n) => `<path d='M250 ${SH}V54Q300 50 360 52V${SH}Z' fill='${n ? '#1d5260' : '#58b7c6'}'/><path d='M0 ${SH}V57L118 56Q158 40 200 56Q240 58 300 56Q320 58 330 ${SH}Z' fill='${n ? '#5a4a35' : '#f0d9a8'}'/>`,
    goal: (n) => `<path d='M14 38V10' stroke='${n ? '#b3a08a' : '#5a3b1d'}' stroke-width='1.6'/><path d='M0 14Q14 0 28 14Z' fill='${n ? '#ff9a6e' : '#e24b4a'}'/><path d='M7 14Q14 4 21 14' fill='${n ? '#f3e8d8' : '#fff'}' fill-opacity='.7'/>`,
    gx: 314, gy: 56, gw: 28, gh: 40, gdx: -14,
  },
  // along the boardwalk across the lake to the island campfire
  water: {
    pts: [[16, 53], [252, 53], [290, 44], [318, 42]],
    land: (n) => `<path d='M0 ${SH}V54Q90 50 180 54T360 54V${SH}Z' fill='${n ? '#174a5a' : '#6fbfd0'}'/><path d='M0 54H262' stroke='${n ? '#8a6a48' : '#a87b4f'}' stroke-width='3'/><g stroke='${n ? '#6a5038' : '#7a5636'}' stroke-width='2'><path d='M40 54v8M110 54v8M180 54v8M250 54v8'/></g><path d='M262 ${SH}Q290 38 330 40T360 46V${SH}Z' fill='${n ? '#10202a' : '#5f8f6a'}'/>`,
    goal: (n) => `<circle cx='12' cy='16' r='12' fill='#ffb54d' fill-opacity='${n ? '.25' : '.0'}'/><path d='M2 26l20-6M2 20l20 6' stroke='${n ? '#6a5038' : '#7a5636'}' stroke-width='2.4'/><path d='M12 21c-6-3-4-9 0-13 0 5 5 5 4 9 2-1 2-3 2-4 3 4 1 9-6 8z' fill='${n ? '#ffb54d' : '#f08a24'}'/>`,
    gx: 336, gy: 42, gw: 24, gh: 28, gdx: -12,
  },
  // down the road and over the hill to the suitcase; a plane waits
  trail: {
    pts: [[16, 56], [128, 56], [184, 43], [240, 56], [314, 56]],
    land: (n) => `<path d='M0 ${SH}V57L128 57Q184 34 240 57L360 57V${SH}Z' fill='${n ? '#24352a' : '#7f9b6c'}'/><path d='M0 59L128 59Q184 37 240 59L360 59' stroke='${n ? '#3a4a3e' : '#c9bfa6'}' stroke-width='2' fill='none'/>`,
    goal: (n) => `<path d='M18 4l14 3-14 3-3 5h-2l1-5-8-1-2 3H2l1-4-1-4h2l2 3 8-1-1-5h2z' fill='${n ? '#e6eef6' : '#fff'}'/><rect x='6' y='22' width='22' height='16' rx='3' fill='${n ? '#e08a56' : '#b5653a'}'/><path d='M13 22v-3h8v3' stroke='${n ? '#e08a56' : '#b5653a'}' stroke-width='2' fill='none'/><path d='M6 29h22' stroke='${n ? '#24352a' : '#8a4a2a'}' stroke-width='1.4'/>`,
    gx: 330, gy: 56, gw: 34, gh: 38, gdx: -17,
  },
};
function along(pts, v) {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = Math.min(Math.max(v, 0), 1) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const f = seg[i] ? Math.min(d / seg[i], 1) : 0;
      const [a, b] = [pts[i], pts[i + 1]];
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, up: (a[1] - b[1]) / Math.max(1, b[0] - a[0]) };
    }
    d -= seg[i];
  }
  return { x: pts[0][0], y: pts[0][1], up: 0 };
}
// A marker's place as CSS: left in % of the width (plus a px nudge), top in px.
const place = (key, v, dx = 0, dy = 0) => {
  const a = along(STRIP[key].pts, v);
  return { left: `calc(${(a.x / SW * 100).toFixed(2)}% + ${dx}px)`, top: `${(a.y + dy).toFixed(1)}px`, up: a.up };
};
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// How long a marker takes to walk to its new place.
export const WALK_MS = 1200;

// s comes from game.js routeState(): { outfit, line, count (the line is a packed count), label, gnome: { p, prev,
// ago, done }, dots: [{ name, text, p, prev, ago, you, kid, more }], onTap }.
// prev is where the walk began, ago how many ms of it are already done. The gnome
// climbs (frames for a steep stretch) or walks there with his two frames
// flipping; at the goal he shows his winning picture. People are name badges.
export function routeStrip(key, s) {
  const S0 = STRIP[key];
  const wrap = el('button', 'route-strip');
  wrap.type = 'button';
  wrap.setAttribute('aria-label', s.label);
  if (s.onTap) wrap.addEventListener('click', s.onTap);
  for (const m of ['day', 'night']) {
    const n = m === 'night', c = T[key][n ? 'D' : 'L'];
    const layer = el('div', 'rs-art th-' + m);
    layer.innerHTML = svg(`0 0 ${SW} ${SH}`, 'position:absolute;inset:0;width:100%;height:100%', `<rect width='${SW}' height='${SH}' fill='${c.sky}'/>` + S0.land(n), 'none') +
      `<svg class='rs-goal' viewBox='0 0 ${S0.gw} ${S0.gh}' style='left:calc(${(S0.gx / SW * 100).toFixed(2)}% + ${S0.gdx}px);top:${S0.gy - S0.gh}px;width:${S0.gw}px;height:${S0.gh}px' aria-hidden='true'>${S0.goal(n)}</svg>`;
    wrap.append(layer);
  }
  wrap.append(el('span', 'rs-line' + (s.count ? ' packed-line' : ''), s.line));
  // People: badges along the path; bunched-up ones stack a little higher.
  const lanes = [];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Put a marker at its new place; if it's walking there, play (the rest of) the walk.
  const walk = (node, from, to, d) => {
    Object.assign(node.style, { left: to.left, top: to.top });
    if (d.p === d.prev || reduce) return;
    node.animate([{ left: from.left, top: from.top }, { left: to.left, top: to.top }], { duration: WALK_MS, easing: 'ease-in-out' }).currentTime = d.ago;
  };
  s.dots.forEach((d) => {
    const a = along(S0.pts, d.p);
    let lane = 0;
    while (lanes[lane] != null && Math.abs(lanes[lane] - a.x) < 16 && lane < 2) lane++;
    lanes[lane] = a.x;
    const b = el('span', 'rs-dot' + (d.you ? ' you' : '') + (d.kid ? ' kid' : '') + (d.more ? ' more' : ''), d.text);
    b.title = d.name;
    b.dataset.name = d.name;
    const at = place(key, d.prev, 0, -9 - lane * 13), to = place(key, d.p, 0, -9 - lane * 13);
    walk(b, at, to, d);
    wrap.append(b);
  });
  // The gnome: frames from gnomes/frames, or his winning picture at the goal.
  const g = s.gnome;
  const gn = el('span', 'rs-gnome');
  const start = place(key, g.prev, g.dx || 0), end = place(key, g.p, g.dx || 0);
  const move = end.up > 0.45 ? 'climb' : 'hike';
  const pic = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = ''; i.draggable = false; return i; };
  const win = () => gn.replaceChildren(pic(`gnomes/${s.outfit}-winning.webp`, 'win'));
  const walking = g.p !== g.prev && !reduce;
  if (g.done && !walking) win();
  else gn.append(pic(`gnomes/frames/${s.outfit}-${move}1.png`, 'f1'), pic(`gnomes/frames/${s.outfit}-${move}2.png`, 'f2'));
  walk(gn, start, end, g);
  wrap.append(gn);
  if (walking) {
    gn.classList.add('moving');
    setTimeout(() => { gn.classList.remove('moving'); if (g.done) win(); }, WALK_MS - g.ago);
  }
  return wrap;
}

// The header shrinks to a slim bar as the page scrolls: --t goes 0 → 1 over
// the first 96px (CSS does the rest). One listener for the whole app.
export const COLLAPSE = 96;
let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const el = document.querySelector('.appbar:not(.slim) .th-head');
    if (el) el.style.setProperty('--t', Math.min(Math.max(window.scrollY / COLLAPSE, 0), 1).toFixed(3));
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
export const syncCollapse = onScroll;
