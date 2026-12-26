// "How to use PackTogether": a short guide for people new to the app.
import { h, openSheet, btn, render } from './ui.js';
import { icon } from './icons.js';
import { K, pref } from './prefs.js';
import { installSheet } from './install.js';

const b = (t) => h('b', { text: t });
const p = (...kids) => h('p', {}, ...kids);
const list = (...items) => h('ul', { class: 'guide-list' }, items.map((kids) => h('li', {}, ...kids)));

const SECTIONS = [
  ['books', 'The big idea', () => [
    p('Your ', b('Library'), ' is everything your crew ever packs, tagged with the kinds of trip it’s for (Ski, Backpacking…) and who needs it.'),
    p('When you start a trip, PackTogether builds the checklist from the Library for the trip types and travelers you pick. Fix the Library once and every future trip gets better.'),
    list(
      [b('Each traveler'), ': one per person (a toothbrush)'],
      [b('Shared'), ': one for the group (the tent)'],
      [b('Adults, kids or pets'), ': only for those travelers']),
  ]],
  ['plus', 'Start a trip', () => [
    p('On ', b('Trips'), ', tap ', b('New trip'), '. Give it a name, dates, trip types and travelers.'),
    list(
      [b('Crew'), ' trips show up for everyone in your crew.'],
      [b('Just me'), ' trips only show up for you. You can still invite people.'],
      ['Bags are optional: on the Pack tab, tap ', b('Filter'), ' → ', b('Manage bags'), '.'],
      ['Or build it from a ', b('Template'), ' you saved, or copy the list from a past trip. Templates are in the Library: tap one to change it. Its items go by type (everyone, adults, kids, pets or Shared), so it works for whoever comes. A trip started from a template can update it: ', b('•••'), ' → ', b('Save as template'), '.'],
      ['A Library quantity like ', b('1 per day'), ' becomes ×5 on a 5-day trip (up to a week’s worth).']),
  ]],
  ['backpack', 'Pack', () => [
    list(
      ['Tap the box to check something off. Your name is saved as who packed it.'],
      ['Packed items tuck away under ', b('Packed'), ' at the bottom of each section. Tap it to see them or uncheck one.'],
      ['It opens on ', b('your list'), ' (yours plus Shared). Tap ', b('Everyone'), ' to see it all, or a name after that for one person’s items plus Shared. Tap ', b('Shared'), ' to leave those out.'],
      ['When several people need the same thing, it’s one row with a chip per person: tap a name to pack theirs, or the box for everyone.'],
      ['Tap the magnifying glass to search. ', b('Filter'), ' narrows the list by category, To buy or Packed, and groups it by category, person or bag.'],
      [b('To buy'), ' marks things you still need to get. Tap the pill once you have it.'],
      ['Tap ', b('+'), ' to add an item. Tick ', b('Also save to Library'), ' to have it on future trips.']),
  ]],
  ['calendar', 'Overview and Plans', () => [
    list(
      [b('Overview'), ': countdown, weather, packing progress and what’s next. When rain, freezing nights, heat or snow show up in the forecast, it suggests gear to add.'],
      [b('Before you leave'), ' on the Overview holds the jobs for the day you go (hold the mail, lock up). On departure day, ', b('Last sweep'), ' shows everything still to pack or do in one big list.'],
      ['After a trip, ', b('Did you forget anything?'), ' asks what you wished you’d brought and what you never used, and updates your Library.'],
      ['Trip ', b('•••'), ' → ', b('Add to calendar'), ' puts the trip in your phone’s calendar with two packing reminders.'],
      [b('Plans'), ': ', b('Day by day'), ' is the schedule; ', b('Bookings'), ' holds flights, lodging and rentals with their confirmations. Tap an address, phone number or email to get directions, call or write.'],
      [b('Notes'), ' (in Plans): door codes, Wi-Fi, anything else, plus photos and PDFs. Pinned notes show on the Overview.']),
    p('The ', b('•••'), ' menu on a trip has the rest: edit details (bags and ', b('Refresh list from Library'), ' are in there too), save as template, print or send the list, and near the end of the trip ', b('Pack for home'), ', which unchecks the list so everyone repacks.'),
  ]],
  ['people', 'Sharing', () => [
    list(
      [b('Your crew'), ': Settings → ', b('Invite to crew'), '. They see all your crew’s trips, the Library and templates. Best for a partner or family.'],
      [b('Friends, or another crew'), ': open a trip and tap the ', b('people icon'), ' at the top. They see that trip only, and pick which traveler they are. Anyone without a list yet gets one from their own Library.'],
      [b('Leaving'), ': joined a crew by mistake? Settings → ', b('Leave crew'), ' takes you back to your own trips.'],
      [b('Just me trips'), ': only you see them. Their invite link adds just the person who opens it, not their crew. Switch a trip between Crew and Just me in ', b('••• → Edit trip details'), '.']),
    p('Everyone sees changes as they happen. Without a signal, changes are saved on your phone and sync when you’re back online.'),
  ]],
  ['star', 'Games', () => [
    p('Packing is more fun as a race. On a trip with others, tap ', b('••• → Game'), ':'),
    list(
      [b('Crew race'), ': everyone races to pack their own things. Claiming and packing a shared job earns bonus points.'],
      [b('No game'), ': just the list.']),
    p('In ', b('Settings → Devices & games'), ' you can change the gnome’s attitude in the Crew race, turn on Kid mode (fireworks, a dancing gnome or another surprise for every item), or hide games on your phone.'),
    p('Packing with a kid’s phone or tablet? There, set ', b('This device'), ' to your kid. Their list opens first, Kid mode turns on, items can’t be edited or deleted, and a PIN locks the grown-up settings.'),
  ]],
  ['phone', 'Get the app on your phone', () => [
    p('PackTogether works best from your Home Screen: full screen, and it works without a signal.'),
    btn('Show me how', () => installSheet(), 'small', 'phone'),
    p('To get an update, close the app completely and open it again (sometimes twice).'),
  ]],
];

export function guideSheet() {
  openSheet('How to use PackTogether', [
    h('p', { class: 'guide-tagline', text: 'Get the whole crew packed.' }),
    h('p', { class: 'hint', text: 'Everyone’s packing list in one place, so nothing gets left behind. Tap a topic to open it.' }),
    h('div', { class: 'guide' }, SECTIONS.map(([ic, title, body], i) =>
      h('details', { class: 'guide-sec', open: i === 0 },
        h('summary', {}, h('span', { class: 'cat-ic', style: '--c:var(--moss)' }, icon(ic)), h('span', { class: 'guide-title', text: title }), icon('down', 'chev')),
        h('div', { class: 'guide-body' }, body())))),
  ]);
}

// One-time card on the Trips screen for people new to the app.
const SEEN = K.guideSeen;
export function guideCard() {
  if (pref.get(SEEN)) return null;
  const hide = () => { pref.set(SEEN, '1'); render(); };
  return h('section', { class: 'card install-card' },
    h('div', { class: 'install-card-row' },
      h('span', { class: 'cat-ic lg', style: '--c:var(--rust)' }, icon('help')),
      h('div', { class: 'install-card-text' }, h('strong', { text: 'New to PackTogether?' }), h('span', { class: 'muted', text: 'A 2-minute guide to how it all works.' })),
      h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Hide', onclick: hide }, icon('x'))),
    btn('Read the guide', () => guideSheet(), 'primary small'));
}
