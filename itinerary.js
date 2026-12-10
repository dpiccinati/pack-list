// The Plans tab: day-by-day plans, reservations, and notes & files.
import {
  S, ctx, render, emptyTrip, h, lc, toast, friendlyError, copyText, people, kindOf, KINDS, kindInput, isPet, humans, catIndex, personIndex, myName, initials,
  btn, iconBtn, field, selectEl, textInput, textArea, chipRow, filterChips, chipPicker, segmented, openSheet, menuSheet, ring, shareLink, inviteUrl,
  todayStr, addDays, daysBetween, fmtDay, fmtRange, fmtTime, fmtWhen, countdown, uid, bar, fab,
  TODO_CAT, isTodo, todoWhen, WHEN_OPTS, packCategories,
} from './ui.js';
import { icon, categoryIcon, catColor, tripTheme, typeTheme, bookingType, BOOKING_TYPES, BAG_ICONS, bagIcon } from './icons.js';
import { getForecast, geocode, wxInfo } from './weather.js';
import { track } from './telemetry.js';
import { enjoyPrompt } from './feedback.js';
import { categoriesSheet } from './categories.js';
import { STARTER_ITEMS } from './starter-data.js';
import { gnomeCard, gnomeStrip, onCheck, claimButton, gameSheet } from './game.js';
import { inviteText } from './install.js';

import { addrButton, cardHead, contactLinks, eventRow, forecastFor, linkify, st, telHref, tp, tripEvents } from './trip.js';
import { editTripSheet } from './tripsheets.js';

/* ---------- plan ---------- */
/* ---------- itinerary: day-by-day plan + reservations ---------- */
let itinView = 'day';
export const setItinView = (v) => { itinView = v; };
export function plansTab(trip) {
  const day = planTab(trip).top;
  const res = bookingsTab().top;
  const notes = notesTab().top;
  const n = S.t.bookings.length, k = S.t.notes.length + S.t.files.length;
  return {
    top: () => [
      h('div', { class: 'itin-switch' }, segmented([['day', 'Day by day'], ['res', n ? `Bookings · ${n}` : 'Bookings'], ['notes', k ? `Notes · ${k}` : 'Notes']], itinView, (v) => { itinView = v; render(); })),
      itinView === 'res' ? res() : itinView === 'notes' ? notes() : day(),
      itinView === 'notes' ? null : fab('Add to plans', () => addItinerarySheet(trip)),
    ],
  };
}

// The + on Plans: a plan, or a booking of a given type.
function addItinerarySheet(trip) {
  const today = todayStr();
  const def = trip.startDate && today >= trip.startDate && today <= (trip.endDate || trip.startDate) ? today : trip.startDate || '';
  const close = openSheet('Add to plans', [
    btn('Add a plan', () => { close(); planSheet(null, { date: def }); }, 'primary', 'calendar'),
    h('div', { class: 'field' }, h('span', { class: 'field-label', text: 'Or add a booking' }),
      h('div', { class: 'chip-row wrap' }, Object.entries(BOOKING_TYPES).map(([k, v]) =>
        h('button', { type: 'button', class: 'chip', onclick: () => { close(); bookingSheet(null, k); } }, icon(v.icon), v.label)))),
  ]);
}

function planTab(trip) {
  return {
    top: () => {
      const ev = tripEvents();
      const undated = S.t.plans.filter((p) => !p.date);
      // Bookings saved without a start or end time still belong on the plan.
      const undatedBk = S.t.bookings.filter((b) => !b.start && !b.end);
      const parts = [];
      if (!ev.length && !undated.length && !undatedBk.length) {
        parts.push(h('section', { class: 'card itin-empty' },
          h('p', { text: trip.startDate ? 'Nothing planned yet. Add activities, reservations or ideas, and each day shows its weather.' : 'Nothing planned yet.' }),
          h('div', { class: 'btn-row' }, btn('Add a plan', () => planSheet(null, { date: trip.startDate || '' }), 'small', 'calendar'), btn('Add a booking', () => bookingSheet(), 'small', 'ticket'))));
      }
      if (!trip.startDate) {
        parts.push(h('section', { class: 'card' }, h('p', { text: 'Add trip dates to see a day-by-day plan.' }), btn('Add dates', () => editTripSheet(trip), 'small', 'calendar')));
        if (ev.length) parts.push(daySection(trip, 'Planned', null, ev, true));
      } else {
        const end = trip.endDate || trip.startDate;
        const n = Math.min(daysBetween(trip.startDate, end) + 1, 60);
        for (let i = 0; i < n; i++) {
          const date = addDays(trip.startDate, i);
          parts.push(daySection(trip, `Day ${i + 1}`, date, ev.filter((e) => e.at.slice(0, 10) === date)));
        }
        const outside = ev.filter((e) => e.at.slice(0, 10) < trip.startDate || e.at.slice(0, 10) > end);
        if (outside.length) parts.push(daySection(trip, 'Outside trip dates', null, outside, true));
      }
      if (undated.length || undatedBk.length) {
        parts.push(h('section', { class: 'day' },
          h('div', { class: 'day-head' }, h('span', { class: 'day-num', text: undated.length ? 'Ideas' : 'Bookings' }), h('span', { class: 'day-date', text: 'No date yet' })),
          h('div', { class: 'tl card flat' }, undatedBk.map((b) => { const bt = bookingType(b.type); return eventRow({ at: '', icon: bt.icon, title: b.title || bt.label, sub: bt.label, open: () => bookingDetail(b), color: catColor(b.type) }, false); }), undated.map((p) => eventRow({ at: '', icon: 'star', title: p.title, sub: p.location ? '' : p.notes || '', addr: p.location || '', open: () => planSheet(p), color: 'var(--ochre)' }, false)))));
      }
      return parts;
    },
  };
}

function daySection(trip, label, date, events, showDay) {
  const wx = date ? forecastFor(trip, date) : null;
  const w = wx ? wxInfo(wx.code) : null;
  return h('section', { class: 'day' },
    h('div', { class: 'day-head' },
      h('span', { class: 'day-num', text: label }),
      date ? h('span', { class: 'day-date', text: fmtDay(date, { weekday: 'long', month: 'short', day: 'numeric' }) }) : null,
      wx ? h('span', { class: 'day-wx', title: w.label }, icon(w.icon), `${wx.hi}° / ${wx.lo}°`) : null,
      date ? iconBtn('plus', 'Add plan for this day', () => planSheet(null, { date }), 'small') : null),
    events.length ? h('div', { class: 'tl card flat' }, events.map((e) => eventRow(e, showDay))) : null);
}

export function planSheet(p, preset = {}) {
  const isNew = !p;
  p = p || { date: preset.date || '', time: '', title: '', location: '', notes: '' };
  const title = textInput(p.title, 'e.g. Kids ski lesson');
  const date = textInput(p.date, '', 'date');
  const time = textInput(p.time, '', 'time');
  const loc = textInput(p.location, 'Address or place (optional)');
  const notes = textArea(p.notes, 'Optional', 3);
  const save = () => {
    if (!title.value.trim()) { toast('Give the plan a title.'); return; }
    const data = { title: title.value.trim(), date: date.value || '', time: time.value || '', location: loc.value.trim(), notes: notes.value.trim() };
    if (isNew) st().add(tp('plans'), { ...data, createdAt: Date.now() }); else st().update(`${tp('plans')}/${p.id}`, data);
    close();
  };
  const close = openSheet(isNew ? 'Add plan' : 'Edit plan', [
    field('What', title),
    h('div', { class: 'two' }, field('Date', date), field('Time (optional)', time)),
    field('Where', loc, 'Tap it on the plan for directions.'),
    p.location ? addrButton(p.location, p.title) : null,
    field('Notes', notes),
    h('p', { class: 'hint', text: 'Leave the date empty to save it as an idea.' }),
  ], [isNew ? null : btn('Delete', () => { st().remove(`${tp('plans')}/${p.id}`); close(); }, 'danger'), btn('Save', save, 'primary')]);
  if (isNew) setTimeout(() => title.focus(), 250);
}

/* ---------- bookings ---------- */
function bookingsTab() {
  return {
    top: () => {
      const list = [...S.t.bookings].sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));
      return [
        !list.length && S.t.loaded.bookings ? h('section', { class: 'card' },
          cardHead('ticket', 'Keep every reservation here'),
          h('p', { class: 'muted', text: 'Flights, lodging, rental cars, lift tickets, lessons and dinners. Confirmation numbers, addresses and attachments, all in one spot.' }),
          h('div', { class: 'chip-row wrap' }, Object.entries(BOOKING_TYPES).map(([k, v]) =>
            h('button', { type: 'button', class: 'chip', onclick: () => bookingSheet(null, k) }, icon(v.icon), v.label)))) : null,
        list.map(bookingCard),
      ];
    },
  };
}

function bookingCard(b) {
  const bt = bookingType(b.type);
  const nFiles = S.t.files.filter((f) => f.bookingId === b.id).length;
  const when = [b.start ? `${bt.start} ${fmtWhen(b.start)}` : null, b.end ? `${bt.end} ${fmtWhen(b.end)}` : null].filter(Boolean);
  return h('div', { class: 'card booking', role: 'button', tabindex: '0', onclick: () => bookingDetail(b), onkeydown: (e) => { if (e.key === 'Enter') bookingDetail(b); } },
    h('div', { class: 'bk-head' },
      h('span', { class: 'cat-ic lg', style: `--c:${catColor(b.type)}` }, icon(bt.icon)),
      h('div', { class: 'bk-main' }, h('div', { class: 'bk-title', text: b.title || bt.label }), h('div', { class: 'meta', text: bt.label })),
      nFiles ? h('span', { class: 'clip-count' }, icon('clip'), String(nFiles)) : null),
    when.length ? h('div', { class: 'bk-when' }, when.map((w) => h('span', {}, icon('clock'), w))) : null,
    b.confirmation ? h('div', { class: 'conf' },
      h('span', { class: 'conf-label', text: 'Conf #' }), h('span', { class: 'conf-code', text: b.confirmation }),
      iconBtn('copy', 'Copy confirmation number', (e) => { e.stopPropagation(); copyText(b.confirmation, 'Confirmation copied'); }, 'small')) : null,
    b.address ? addrButton(b.address, b.title || bt.label) : null,
    contactLinks(b));
}

const detailRow = (ic, label, value, action) => h('div', { class: 'detail' },
  h('span', { class: 'detail-ic' }, icon(ic)),
  h('div', { class: 'detail-main' }, h('span', { class: 'field-label', text: label }), value instanceof Node ? value : h('span', { class: 'detail-val', text: value })),
  action || null);

export function bookingDetail(b) {
  const bt = bookingType(b.type);
  const files = S.t.files.filter((f) => f.bookingId === b.id);
  const safeUrl = b.url && /^https?:\/\//i.test(b.url) ? b.url : null;
  const rows = [
    b.confirmation && detailRow('ticket', 'Confirmation', b.confirmation, btn('Copy', () => copyText(b.confirmation, 'Confirmation copied'), 'small')),
    b.start && detailRow('calendar', bt.start, fmtWhen(b.start)),
    b.end && detailRow('calendar', bt.end, fmtWhen(b.end)),
    b.address && detailRow('pin', 'Address', addrButton(b.address, b.title || bt.label)),
    b.phone && detailRow('phone', 'Phone', h('a', { class: 'detail-val inline-link', href: telHref(b.phone) }, b.phone), h('a', { class: 'btn small', href: telHref(b.phone) }, 'Call')),
    b.email && detailRow('mail', 'Email', h('a', { class: 'detail-val inline-link', href: 'mailto:' + b.email }, b.email), h('a', { class: 'btn small', href: 'mailto:' + b.email }, 'Email')),
    safeUrl && detailRow('link', 'Website', safeUrl.replace(/^https?:\/\//i, ''), h('a', { class: 'btn small', href: safeUrl, target: '_blank', rel: 'noopener' }, 'Open')),
    b.notes && detailRow('note', 'Notes', h('span', { class: 'detail-val pre' }, linkify(b.notes))),
  ].filter(Boolean);
  const reopen = () => { close(); setTimeout(() => bookingDetail(S.t.bookings.find((x) => x.id === b.id) || b), 260); };
  const close = openSheet(b.title || bt.label, [
    h('div', { class: 'detail-type', style: `--c:${catColor(b.type)}` }, h('span', { class: 'cat-ic' }, icon(bt.icon)), bt.label),
    rows.length ? h('div', { class: 'details' }, rows) : h('p', { class: 'muted', text: 'No details yet. Tap Edit to add them.' }),
    h('div', { class: 'section-head' }, h('h3', {}, icon('clip'), 'Attachments'), btn('Attach', () => pickFiles(b.id).then((n) => n && reopen()), 'small', 'plus')),
    fileGrid(files),
  ], [
    btn('Delete', () => {
      if (!confirm(`Delete “${b.title || bt.label}”?`)) return;
      st().remove(`${tp('bookings')}/${b.id}`);
      files.forEach((f) => { st().remove(`${tp('files')}/${f.id}`); st().remove(`${tp('fileData')}/${f.id}`); });
      close();
    }, 'danger'),
    btn('Edit', () => { close(); setTimeout(() => bookingSheet(b), 230); }, 'primary'),
  ]);
}

export function bookingSheet(b, presetType) {
  const isNew = !b;
  b = b || { type: presetType || 'lodging', title: '', confirmation: '', start: '', end: '', address: '', phone: '', email: '', url: '', notes: '' };
  const type = selectEl(Object.entries(BOOKING_TYPES).map(([k, v]) => [k, v.label]), b.type);
  const title = textInput(b.title, bookingType(b.type).ph);
  const conf = textInput(b.confirmation, 'e.g. ABC123');
  const start = textInput(b.start, '', 'datetime-local');
  const end = textInput(b.end, '', 'datetime-local');
  const addr = textInput(b.address, 'Street, city');
  const phone = textInput(b.phone, 'Optional', 'tel');
  const email = textInput(b.email || '', 'Optional', 'email');
  const url = textInput(b.url, 'https://…', 'url');
  const notes = textArea(b.notes, 'Seat numbers, gate codes, who to ask for…', 3);
  const startF = field(bookingType(b.type).start, start);
  const endF = field(bookingType(b.type).end, end);
  type.addEventListener('change', () => {
    const bt = bookingType(type.value);
    title.placeholder = bt.ph;
    startF.querySelector('.field-label').textContent = bt.start;
    endF.querySelector('.field-label').textContent = bt.end;
  });
  const save = () => {
    let u = url.value.trim();
    if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u;
    const data = {
      type: type.value, title: title.value.trim(), confirmation: conf.value.trim(), start: start.value || '', end: end.value || '',
      address: addr.value.trim(), phone: phone.value.trim(), email: email.value.trim(), url: u, notes: notes.value.trim(),
    };
    if (isNew) st().add(tp('bookings'), { ...data, createdAt: Date.now() }); else st().update(`${tp('bookings')}/${b.id}`, data);
    close();
  };
  const close = openSheet(isNew ? 'Add booking' : 'Edit booking', [
    field('Type', type), field('Name', title), field('Confirmation #', conf),
    h('div', { class: 'two' }, startF, endF),
    field('Address', addr), h('div', { class: 'two' }, field('Phone', phone), field('Email', email)), field('Website', url),
    field('Notes', notes),
    isNew ? h('p', { class: 'hint', text: 'You can attach a photo or PDF of the confirmation after saving.' }) : null,
  ], [btn('Save', save, 'primary')]);
}

/* ---------- notes & files ---------- */
function notesTab() {
  return {
    top: () => {
      const notes = [...S.t.notes].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
      return [
        h('div', { class: 'section-head' }, h('h3', {}, icon('note'), 'Notes'), btn('Add note', () => noteSheet(), 'small', 'plus')),
        notes.length ? h('div', { class: 'note-grid' }, notes.map((n) => h('button', { type: 'button', class: 'note-card', onclick: () => noteSheet(n) },
          h('span', { class: 'note-title' }, n.pinned ? icon('pin') : null, n.title || 'Note'),
          h('span', { class: 'note-body', text: n.body || '' }))))
          : S.t.loaded.notes ? h('p', { class: 'muted pad', text: 'Door codes, Wi-Fi passwords, emergency contacts, packing reminders. Pin a note to show it on the Overview.' }) : null,
        h('div', { class: 'section-head' }, h('h3', {}, icon('clip'), 'Files'), btn('Add file', () => pickFiles(null), 'small', 'plus')),
        h('div', { class: 'pad' }, fileGrid(S.t.files)),
        fab('Add note', () => noteSheet()),
      ];
    },
  };
}

export function noteSheet(n) {
  const isNew = !n;
  n = n || { title: '', body: '', pinned: false };
  const title = textInput(n.title, 'e.g. Condo info');
  const body = textArea(n.body, 'Door code 4821\nWi-Fi: Lodge-Guest / powderday', 8);
  const pinned = h('input', { type: 'checkbox', checked: n.pinned });
  const save = () => {
    if (!title.value.trim() && !body.value.trim()) { close(); return; }
    const data = { title: title.value.trim(), body: body.value, pinned: pinned.checked, updatedAt: Date.now(), updatedBy: myName() };
    if (isNew) st().add(tp('notes'), data); else st().update(`${tp('notes')}/${n.id}`, data);
    close();
  };
  const close = openSheet(isNew ? 'New note' : 'Edit note', [
    field('Title', title), field('Note', body),
    h('label', { class: 'check-line' }, pinned, h('span', { text: 'Pin to the trip Overview' })),
    !isNew && n.updatedBy ? h('p', { class: 'hint', text: `Last edited by ${n.updatedBy}` }) : null,
  ], [
    isNew ? null : btn('Delete', () => { if (confirm('Delete this note?')) { st().remove(`${tp('notes')}/${n.id}`); close(); } }, 'danger'),
    isNew ? null : btn('Copy', () => copyText(body.value, 'Note copied')),
    btn('Save', save, 'primary'),
  ]);
}

function fileGrid(files) {
  if (!files.length) return h('p', { class: 'muted small', text: 'No files yet.' });
  return h('div', { class: 'file-grid' }, files.map((f) => h('button', { type: 'button', class: 'file-tile', onclick: () => openFile(f) },
    f.thumb && f.thumb.startsWith('data:image/') ? h('img', { src: f.thumb, alt: '' }) : h('span', { class: 'file-ic' }, icon(f.kind === 'pdf' ? 'doc' : 'image')),
    h('span', { class: 'file-name', text: f.name }))));
}

const MAX_DATA = 950000; // Firestore documents top out at 1 MiB
function pickFiles(bookingId) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true });
    input.addEventListener('change', async () => {
      let n = 0;
      for (const file of input.files) {
        try { await attach(file, bookingId); n++; } catch (e) { toast(e.message); }
      }
      if (n) toast(`Attached ${n} file${n > 1 ? 's' : ''}`);
      resolve(n);
    });
    input.click();
  });
}

async function attach(file, bookingId) {
  let data;
  let thumb = null;
  let kind;
  if (file.type.startsWith('image/')) {
    kind = 'image';
    data = await compressImage(file, 1600, 0.75, MAX_DATA);
    thumb = await compressImage(file, 240, 0.6, 60000);
  } else if (file.type === 'application/pdf') {
    kind = 'pdf';
    data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    if (data.length > MAX_DATA) throw new Error(`${file.name} is too large. PDFs can be up to about 700 KB; try a screenshot instead.`);
  } else {
    throw new Error(`${file.name}: only photos and PDFs are supported.`);
  }
  const id = st().add(tp('files'), { name: file.name, kind, size: data.length, bookingId: bookingId || null, thumb, createdAt: Date.now(), addedBy: myName() });
  st().set(`${tp('fileData')}/${id}`, { data });
}

function loadImage(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`Could not read ${file.name}`));
    img.src = URL.createObjectURL(file);
  });
}

async function compressImage(file, max, quality, limit) {
  const img = await loadImage(file);
  let scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  let q = quality;
  let out = '';
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q);
    if (out.length <= limit) break;
    q = Math.max(0.4, q - 0.1);
    scale *= 0.8;
  }
  URL.revokeObjectURL(img.src);
  if (out.length > limit) throw new Error(`${file.name} is too large to attach.`);
  return out;
}

async function openFile(f) {
  const d = await st().getDoc(`${tp('fileData')}/${f.id}`);
  if (!d?.data) { toast('That file isn’t available yet. Try again when you’re online.'); return; }
  let body;
  if (f.kind === 'image' && d.data.startsWith('data:image/')) {
    body = h('img', { class: 'file-full', src: d.data, alt: f.name });
  } else if (d.data.startsWith('data:application/pdf')) {
    const blob = await (await fetch(d.data)).blob();
    const url = URL.createObjectURL(blob);
    body = h('div', { class: 'stack' }, h('a', { class: 'btn primary', href: url, target: '_blank', rel: 'noopener' }, 'Open PDF'), h('a', { class: 'btn', href: url, download: f.name }, 'Save to device'));
  } else {
    body = h('p', { class: 'muted', text: 'This file type can’t be shown.' });
  }
  const close = openSheet(f.name, [body, h('p', { class: 'hint', text: `Added by ${f.addedBy || 'someone'}` })], [
    btn('Delete', () => {
      if (!confirm('Delete this file?')) return;
      st().remove(`${tp('files')}/${f.id}`);
      st().remove(`${tp('fileData')}/${f.id}`);
      close();
    }, 'danger'),
  ]);
}
