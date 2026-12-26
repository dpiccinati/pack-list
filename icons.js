// Hand-drawn 24x24 line icons. The plane path is adapted from Lucide (ISC License).
const P = {
  mountain: '<path d="M2.5 20 9 8.5l4 6.5 2.5-3.5L21.5 20z"/><path d="m7.2 11.7 1.8 1.3 1.6-1.6"/>',
  tent: '<path d="M2 20h20"/><path d="M4 20 12 5l8 15"/><path d="m12 13-3 7m3-7 3 7"/>',
  backpack: '<rect x="5" y="7" width="14" height="14" rx="4"/><path d="M9 7V5.5a3 3 0 0 1 6 0V7"/><path d="M8.5 14h7v4h-7z"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  car: '<path d="M4.5 17H3v-5l2.2-5h13.6L21 12v5h-1.5"/><path d="M3 12h18"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><path d="M9.5 17h5"/>',
  shirt: '<path d="M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-.8 1.6-2.2 2.5-4 2.5S8.8 4.6 8 3z"/>',
  jacket: '<path d="M8 3 4 5.5 3 21h5V10m8-7 4 2.5 1 15.5h-5V10"/><path d="M8 3c1 1.5 2.3 2.2 4 2.2S15 4.5 16 3M12 5.2V21m-4 0h8"/>',
  ski: '<path d="m4 3 16 18M20 3 4 21"/><path d="m2.5 17.5 3 .8m13 0 3-.8"/>',
  bed: '<path d="M3 19V7m0 7h18v5m0-5v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
  fire: '<path d="M12 3c1 3 5.5 5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.2 1-3.7 2.2-4.8 0 2.1.9 3.3 2.1 3.3 0-3.2-1.2-5.2 1.2-9z"/>',
  pot: '<path d="M4.5 10h15v4.5a5 5 0 0 1-5 5h-5a5 5 0 0 1-5-5z"/><path d="M2 10h20M9 6.5c0-1 1-1.2 1-2.5m4 2.5c0-1 1-1.2 1-2.5"/>',
  food: '<path d="M12 7.5c-3-2-8-1-8 4.8C4 17 8 21 10 21c1 0 1.5-.5 2-.5s1 .5 2 .5c2 0 6-4 6-8.7 0-5.8-5-6.8-8-4.8z"/><path d="M12 7.5c0-2 1-3.8 3-4.5"/>',
  droplet: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/>',
  firstaid: '<rect x="3" y="6.5" width="18" height="14" rx="3"/><path d="M9 6.5V4h6v2.5M12 10.5v6m-3-3h6"/>',
  bolt: '<path d="M13 2 4.5 13.5h6.5L10 22l8.5-11.5H12z"/>',
  kid: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 10h.01M15 10h.01"/>',
  suitcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8.5 7V4h7v3M8 7v13m8-13v13"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14.5 3v4.5H19M9 13h6m-6 4h6"/>',
  home: '<path d="m3 11 9-7 9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  list: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6m-6 4h6m-6 4h4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  ticket: '<path d="M3 8.5a2.5 2.5 0 0 0 2-2h14a2.5 2.5 0 0 0 2 2v1.5a2 2 0 0 0 0 4v1.5a2.5 2.5 0 0 0-2 2H5a2.5 2.5 0 0 0-2-2V14a2 2 0 0 0 0-4z"/><path d="M14.5 7v2m0 2.5v1m0 2.5v2"/>',
  chat: '<path d="M4 4.5h16v11.5h-8.5L7 20v-4H4z"/><path d="M8 8.5h8M8 12h5"/>',
  note: '<path d="M5 3h14v12l-6 6H5z"/><path d="M13 21v-6h6M9 8h6m-6 4h4"/>',
  clip: '<path d="m20 11.5-8.3 8.3a5 5 0 0 1-7.1-7.1L13 4.3a3.4 3.4 0 0 1 4.8 4.8l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7"/>',
  pin: '<path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2 2.1 2.1M5.3 18.7l2.1-2.1m9.2-9.2 2.1-2.1"/>',
  books: '<path d="M4 4h4v16H4zm6 0h4v16h-4z"/><path d="m15.5 5.5 3.5-1 2.8 14.6-3.5 1z"/>',
  map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14m6-12v14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  plus: '<path d="M12 5v14m-7-7h14"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  bag: '<path d="M3.5 9.5h17l-1.2 10H4.7z"/><path d="M8 9.5a4 4 0 0 1 8 0M3.5 13h17"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  fork: '<path d="M7 3v5a2 2 0 0 0 4 0V3M9 10v11M17 3c-2 1-3 4-3 7h3v11"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7m2 2.5a6 6 0 0 1 3.5 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 0 9z"/>',
  cloudsun: '<path d="M8 4.5V3M3.5 9H2m2.6-3.4-1-1m8 1 1-1"/><path d="M5 10.5a3.5 3.5 0 0 1 6.3-2.6"/><path d="M8.5 20a3.5 3.5 0 0 1-.4-7 5 5 0 0 1 9.4-1A4 4 0 0 1 17.5 20z"/>',
  rain: '<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6a4.5 4.5 0 0 1 0 9z"/><path d="m8.5 18-1 2.5m5-2.5-1 2.5m5-2.5-1 2.5"/>',
  snow: '<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6a4.5 4.5 0 0 1 0 9z"/><path d="M8 18.5h.01M12 20h.01M16 18.5h.01M10 22h.01M14 22h.01"/>',
  storm: '<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6a4.5 4.5 0 0 1 0 9z"/><path d="m12.5 15-2 3.5h3l-2 3.5"/>',
  fog: '<path d="M4 8h16M3 12h18M5 16h14M8 20h8"/>',
  duffel: '<path d="M6 8h12a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-3a4 4 0 0 1 4-4z"/><path d="M9 8c0-2 1.3-3 3-3s3 1 3 3M6.5 8v11m11-11v11"/>',
  cooler: '<rect x="3" y="10" width="18" height="10" rx="1.5"/><path d="M2.5 7.5h19V10h-19zM9 7.5v-2h6v2M7 14h3"/>',
  bin: '<path d="M3.5 9h17L19 20H5z"/><path d="M2 5.5h20V9H2zM9.5 13h5"/>',
  boot: '<path d="M7 3h6v8.5l5.5 2.5a2 2 0 0 1 1.2 1.8V19H5v-6l2-2z"/><path d="M5 19v2h14.7v-2M7 7h6"/>',
  tote: '<path d="M5 8.5h14l-1.2 12.5H6.2z"/><path d="M9 8.5V6.5a3 3 0 0 1 6 0v2"/>',
  laptop: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13.5" r="3.5"/>',
  dog: '<path d="M5 9 4 4l4 3h8l4-3-1 5v4a7 7 0 0 1-14 0z"/><path d="M9.5 12h.01M14.5 12h.01M11 16h2"/>',
  fish: '<path d="M3 12c3-4.5 7-6 11-6 3 0 5 2.5 6 6-1 3.5-3 6-6 6-4 0-8-1.5-11-6z"/><path d="M3 12 1.5 8.5M3 12l-1.5 3.5M16 10.5h.01"/>',
  bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16 9.5 9h6L18 16M9.5 9 12 16h-6M8.5 6h2.5M14 6h2l-.5 3"/>',
  book: '<path d="M4 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4zM20 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  umbrella: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v7a2 2 0 0 1-4 0M12 3v0"/>',
  glasses: '<circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14c1.2-1 2.8-1 4 0M3 14l1-6h2M21 14l-1-6h-2"/>',
  hat: '<path d="M2.5 17c3 1.5 16 1.5 19 0"/><path d="M6 16.5 7.5 8a4.5 4.5 0 0 1 9 0l1.5 8.5M6.8 12.5h10.4"/>',
  shoe: '<path d="M3 17V7h5l2 4 8 2.5a3 3 0 0 1 3 3V17z"/><path d="M3 17v2h18v-2M10 11l-1.5 2M13 12l-1.3 2"/>',
  heart: '<path d="M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 8 2.9C20 15.4 12 20 12 20z"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11" rx="1"/><path d="M2.5 6h19v3h-19zM12 6v14M12 6c-1.5-3-5-3.5-5-1.2C7 6 9 6 12 6zm0 0c1.5-3 5-3.5 5-1.2C17 6 15 6 12 6z"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M3.5 9.5c5 1 12 1 17 0M3.5 14.5c5-1 12-1 17 0M12 3c-3 5-3 13 0 18M12 3c3 5 3 13 0 18"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 1 5-3.5l-2.5 2.5.5 2.5 2.5.5L22.5 6a4 4 0 0 1-5.5 4.5L8 19.5a2 2 0 0 1-3-3z"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l2.5 2.5M14.5 8.5 16.5 10.5"/>',
  wallet: '<path d="M3 7.5h16a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11v3.5"/><path d="M21 12h-4a1.5 1.5 0 0 0 0 3h4"/>',
  flashlight: '<path d="M7 3h10v4l-3 4v10h-4V11L7 7z"/><path d="M7 7h10M12 14v2"/>',
  rope: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  baby: '<path d="M9 6h6M10 6V3.5h4V6M8.5 6h7l-.5 3.5V19a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2V9.5z"/><path d="M9 12h6M9 15h6"/>',
  pill: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m9.5 9.5 5 5"/>',
  leaf: '<path d="M5 19c0-9 5-14 15-15-.5 10-5.5 15-14 15"/><path d="M5 19c3-4 6-7 9-9"/>',
  paddle: '<path d="m4 20 10-10"/><path d="M14 10c0-3.5 2-6.5 5-7 .5 3-3.5 7-5 7z"/><path d="M4 20l-1.5 1.5"/>',
  game: '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4M15.5 11.5h.01M17.5 13.5h.01"/>',
};

const NS = 'http://www.w3.org/2000/svg';
export function icon(name, cls = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ic ' + cls);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = P[name] || P.list; // static, trusted markup only
  return svg;
}

const CAT_RULES = [
  [/\bpets?\b|\bdogs?\b|\bcats?\b/i, 'dog'], [/beach|swim|lake/i, 'sun'], [/before|leave|home/i, 'home'], [/doc|money|pass/i, 'doc'], [/outer|jacket/i, 'jacket'], [/cloth/i, 'shirt'],
  [/ski|snow/i, 'ski'], [/shelter|sleep/i, 'tent'], [/campsite|fire/i, 'fire'], [/backpack|hik/i, 'backpack'],
  [/kitchen|cook/i, 'pot'], [/food|water|snack/i, 'food'], [/toilet|bath/i, 'droplet'], [/health|aid|med/i, 'firstaid'],
  [/electr|tech/i, 'bolt'], [/kid|baby/i, 'kid'], [/car|lugg|bag/i, 'suitcase'], [/fun|game|comfort/i, 'star'],
];
export const autoCategoryIcon = (c) => (CAT_RULES.find(([re]) => re.test(c || '')) || [, 'list'])[1];
// Icons chosen in the Categories manager (settings.categoryIcons) win over the guess.
let chosen = {};
export const setCategoryIcons = (m) => { chosen = m || {}; };
export const categoryIcon = (c) => (P[chosen[c]] ? chosen[c] : autoCategoryIcon(c));

// Icons offered when picking a category's icon.
export const CAT_ICONS = [
  ['shirt', 'Clothes'], ['jacket', 'Outerwear'], ['hat', 'Hat'], ['shoe', 'Shoes'], ['glasses', 'Sunglasses'], ['umbrella', 'Rain'],
  ['droplet', 'Toiletries'], ['firstaid', 'First aid'], ['pill', 'Meds'], ['heart', 'Health'], ['baby', 'Baby'], ['kid', 'Kids'],
  ['dog', 'Pets'], ['doc', 'Documents'], ['wallet', 'Money'], ['key', 'Keys'], ['home', 'Home'], ['bolt', 'Electronics'],
  ['laptop', 'Laptop'], ['camera', 'Camera'], ['phone', 'Phone'], ['music', 'Music'], ['book', 'Reading'], ['game', 'Games'],
  ['star', 'Fun'], ['gift', 'Gifts'], ['ball', 'Sports'], ['bike', 'Bike'], ['fish', 'Fishing'], ['paddle', 'Paddling'],
  ['rope', 'Climbing'], ['ski', 'Ski'], ['snow', 'Snow'], ['sun', 'Beach / sun'], ['mountain', 'Mountain'], ['backpack', 'Backpack'],
  ['tent', 'Shelter'], ['bed', 'Sleep'], ['fire', 'Campfire'], ['flashlight', 'Lighting'], ['tool', 'Tools / repair'], ['pot', 'Kitchen'],
  ['food', 'Food'], ['cooler', 'Cooler'], ['leaf', 'Nature'], ['map', 'Navigation'], ['car', 'Car'], ['plane', 'Flight'],
  ['suitcase', 'Luggage'], ['duffel', 'Bags'], ['bin', 'Bin / box'], ['check', 'Checklist'], ['list', 'General'],
];

// Earthy palette used for category badges and custom trip types.
const EARTH = ['#5b7553', '#b5653a', '#4f6d7a', '#a88332', '#7a5c74', '#3f7268', '#8c6a4f', '#6b7d3a'];
const hash = (s) => [...(s || '')].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
export const catColor = (c) => EARTH[hash(c) % EARTH.length];

const TYPE_THEMES = {
  'Ski': { color: '#3d5a73', icon: 'mountain' },
  'Backpacking': { color: '#3f5e3a', icon: 'backpack' },
  'Car Camping': { color: '#8a5530', icon: 'tent' },
  'Beach': { color: '#2f8299', icon: 'sun' },
  'Lake & Boating': { color: '#0f4f5c', icon: 'paddle' },
  'Beach & Lake': { color: '#2f7f8f', icon: 'sun' },
  'General Travel': { color: '#2f6866', icon: 'suitcase' },
  'Day Hike': { color: '#5b7553', icon: 'boot' },
  'Theme Park': { color: '#7a5c74', icon: 'ticket' },
  'Beach Day': { color: '#2f8299', icon: 'umbrella' },
  'Flying': { color: '#4f6d7a', icon: 'plane' },
  'Cabin': { color: '#8c6a4f', icon: 'home' },
};
export const typeTheme = (t) => TYPE_THEMES[t] || { color: catColor(t), icon: 'compass' };
export const tripTheme = (trip) => typeTheme((trip.tripTypes || [])[0]);

export const BOOKING_TYPES = {
  flight: { label: 'Flight', icon: 'plane', start: 'Departs', end: 'Arrives', ph: 'e.g. Alaska 1234 SEA → RNO' },
  lodging: { label: 'Lodging', icon: 'bed', start: 'Check-in', end: 'Check-out', ph: 'e.g. Northstar condo' },
  car: { label: 'Rental car', icon: 'car', start: 'Pick-up', end: 'Return', ph: 'e.g. Hertz, Reno airport' },
  lift: { label: 'Lift tickets / passes', icon: 'ticket', start: 'Valid from', end: 'Valid until', ph: 'e.g. 3-day Epic pass' },
  activity: { label: 'Activity / lesson', icon: 'star', start: 'Starts', end: 'Ends', ph: 'e.g. Kids ski school' },
  restaurant: { label: 'Restaurant', icon: 'fork', start: 'Reservation', end: 'Ends', ph: 'e.g. Dinner at the lodge' },
  campsite: { label: 'Campsite', icon: 'tent', start: 'Check-in', end: 'Check-out', ph: 'e.g. Site 42, Lake campground' },
  other: { label: 'Other', icon: 'pin', start: 'Starts', end: 'Ends', ph: 'Name' },
};
export const bookingType = (t) => BOOKING_TYPES[t] || BOOKING_TYPES.other;

// Contour-line pattern for covers (white lines; opacity set in CSS).
export const TOPO = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.3">' +
  '<path d="M160 40c52 0 88 22 84 58s-44 62-92 58-80-28-74-62 30-54 82-54z"/>' +
  '<path d="M160 60c36 0 62 15 59 40s-31 42-64 40-56-19-52-43 21-37 57-37z"/>' +
  '<path d="M162 80c20 0 36 8 34 22s-18 24-36 22-32-11-30-24 12-20 32-20z"/>' +
  '<path d="M160 22c66 0 112 30 106 78s-58 84-120 78-104-38-96-82 44-74 110-74z"/>' +
  '<path d="M-10 190c40-20 80-6 120 8s90 18 130-6 70-30 90-20"/>' +
  '<path d="M-10 210c44-16 86-2 124 10s92 14 132-8 66-24 84-18"/>' +
  '<path d="M-10 20c30 10 50 34 40 60S0 120-10 130"/>' +
  '<path d="M330 10c-30 14-44 40-30 62s34 40 30 70"/></svg>')}")`;

// Icons offered for bags, and a sensible default from the bag's name.
export const BAG_ICONS = [
  ['duffel', 'Duffel'], ['suitcase', 'Suitcase'], ['backpack', 'Backpack'], ['tote', 'Tote'],
  ['ski', 'Skis'], ['boot', 'Boots'], ['cooler', 'Cooler'], ['bin', 'Bin / box'],
  ['tent', 'Camping'], ['pot', 'Kitchen'], ['food', 'Food'], ['firstaid', 'First aid'],
  ['droplet', 'Toiletries'], ['bolt', 'Electronics'], ['laptop', 'Laptop'], ['camera', 'Camera'],
  ['kid', 'Kid'], ['dog', 'Pet'], ['star', 'Fun'], ['bag', 'Other'],
];
const BAG_RULES = [
  [/ski|board|snow/i, 'ski'], [/boot|shoe/i, 'boot'], [/cooler|\bice\b/i, 'cooler'], [/carry|suitcase|luggage|roller/i, 'suitcase'],
  [/\bbin\b|\bbox\b|crate|\bcar\b|trunk/i, 'bin'], [/backpack|daypack|pack\b/i, 'backpack'], [/tote|purse/i, 'tote'],
  [/kitchen|cook/i, 'pot'], [/food|snack|grocer/i, 'food'], [/toilet|dopp|bath/i, 'droplet'], [/first aid|med/i, 'firstaid'],
  [/tech|electr|charger|cable/i, 'bolt'], [/laptop|computer/i, 'laptop'], [/camera|photo/i, 'camera'], [/tent|camp/i, 'tent'],
  [/dog|pet/i, 'dog'], [/toy|game/i, 'star'],
];
export const bagIcon = (b) => (b && b.icon) || (BAG_RULES.find(([re]) => re.test(b?.name || '')) || [, 'duffel'])[1];
