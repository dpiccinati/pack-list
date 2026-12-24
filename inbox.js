// The feedback inbox (Settings → Feedback inbox): the development team reads
// what testers sent and sorts it. firestore.rules decides who is on the team;
// for everyone else the read is refused and the row never appears.
import { S, ctx, render, h, toast, btn, chipRow, bar, fmtDay, kidDevice } from './ui.js';
import { icon } from './icons.js';

// Saved in `st`. A message without one hasn't been sorted yet.
const LISTS = [['new', 'New'], ['todo', 'To work on'], ['no', 'Disregarded'], ['done', 'Done']];
const MOVES = { new: 'Back to New', todo: 'Work on it', no: 'Disregard', done: 'Mark done' };
const listOf = (m) => m.st || 'new';

let msgs; // undefined: not loaded yet, null: not on the team, else the messages
let busy = false;
let failed = false;
let list = 'new';
let gen = 0; // goes up at sign-out, so a late answer can't reach the next person

export function clearInbox() { gen++; msgs = undefined; busy = false; failed = false; list = 'new'; }

export async function loadInbox() {
  if (busy || msgs === null || ctx.store?.mode !== 'firebase' || kidDevice()) return;
  const mine = gen;
  busy = true;
  try {
    // The server decides who may read this, so a saved copy won't do.
    if (!navigator.onLine) throw new Error('offline');
    const got = await ctx.store.getLive('feedback');
    if (mine !== gen) return;
    msgs = got.sort((a, b) => (b.d || '').localeCompare(a.d || ''));
    failed = false;
  } catch (e) {
    if (mine !== gen) return;
    if (e?.code === 'permission-denied') msgs = null; else failed = true;
  }
  busy = false;
  render();
}

function move(m, st) {
  const from = listOf(m);
  const put = (to) => { m.st = to; ctx.store.update('feedback/' + m.id, { st: to }); render(); };
  put(st);
  toast('Moved to ' + LISTS.find(([k]) => k === st)[1], ['Undo', () => put(from)]);
}

export function inboxRow() {
  if (msgs === undefined && !failed) loadInbox();
  if (!msgs) return null;
  const n = msgs.filter((m) => listOf(m) === 'new').length;
  return h('a', { class: 'card settings-row', href: '#/settings/feedback' },
    h('span', { class: 'cat-ic', style: '--c:var(--forest)' }, icon('chat')),
    h('span', { class: 'settings-row-main' }, h('strong', { text: 'Feedback inbox' }), h('span', { class: 'muted', text: n ? `${n} new` : 'Nothing new' })),
    icon('back', 'chev-right'));
}

const card = (m) => h('section', { class: 'card fb-msg' },
  h('p', { class: 'fb-text', text: m.t }),
  h('p', { class: 'hint', text: [m.d ? fmtDay(m.d) : '', m.p, m.k, m.v].filter(Boolean).join(' · ') }),
  h('div', { class: 'btn-row' }, LISTS.filter(([k]) => k !== listOf(m)).map(([k]) => btn(MOVES[k], () => move(m, k), 'small' + (k === 'todo' ? ' primary' : '')))));

export function inboxView() {
  if (msgs === undefined && !failed) loadInbox();
  const say = (text) => h('p', { class: 'empty', text });
  return {
    key: 'settings-feedback', tab: 'settings',
    header: () => bar('Feedback inbox', { back: '#/settings' }),
    top: () => {
      if (ctx.store.mode !== 'firebase' || msgs === null) return say('Only the development team can open this.');
      if (!msgs) return failed ? [say('Couldn’t load the feedback.'), h('div', { class: 'list-footer' }, btn('Try again', loadInbox))] : say('Loading…');
      const shown = msgs.filter((m) => listOf(m) === list);
      return [
        chipRow('Feedback lists', LISTS.map(([k, label]) => [k, label, msgs.filter((m) => listOf(m) === k).length]), list, (k) => { list = k; }),
        shown.length ? shown.map(card) : say('Nothing here.'),
        h('div', { class: 'list-footer' }, btn('Check for new feedback', async () => { await loadInbox(); toast(failed ? 'Couldn’t check. Try again when you’re online.' : 'Up to date'); }, 'small')),
      ];
    },
  };
}
