// "Enjoying PackTogether?" (asked once, at a happy moment) and the feedback form.
// When the app ships natively, the "Love it" branch is where the store's own
// review prompt goes.
import { h, toast, btn, field, textArea, openSheet, shareLink } from './ui.js';
import { icon } from './icons.js';
import { track, sendFeedback } from './telemetry.js';
import { K, pref } from './prefs.js';

const ASKED = K.enjoyAsked;
const APP_URL = location.origin + location.pathname;

export function enjoyPrompt() {
  if (pref.get(ASKED)) return;
  pref.set(ASKED, '1');
  const close = openSheet('Enjoying PackTogether?', [
    h('div', { class: 'enjoy' }, icon('star', 'enjoy-ic'),
      h('p', { text: 'You’re in the beta, so your answer shapes what gets built next.' })),
  ], [
    btn('Could be better', () => { close(); track('enjoy_no'); feedbackSheet('What would make it better?'); }),
    btn('Love it', () => { close(); track('enjoy_yes'); shareSheet(); }, 'primary'),
  ]);
}

function shareSheet() {
  const close = openSheet('Thanks!', [
    h('p', { text: 'Know someone planning a trip? Packing is easier when the whole crew uses it.' }),
  ], [
    btn('Not now', () => close()),
    btn('Share PackTogether', () => { close(); shareLink(APP_URL, 'I use PackTogether to get everyone packed for trips. Free, and the list builds itself:'); }, 'primary'),
  ]);
}

export function feedbackSheet(title = 'Send feedback') {
  const text = textArea('', 'What’s confusing, missing or broken? Leave your name if you’d like a reply.', 5);
  const send = async () => {
    const t = text.value.trim();
    if (!t) { text.focus(); return; }
    await sendFeedback(t);
    close();
    toast('Thanks! Feedback sent.');
  };
  const close = openSheet(title, [
    field('Your feedback', text, 'Sent anonymously to the developer. Your lists aren’t included.'),
  ], [btn('Cancel', () => close()), btn('Send', send, 'primary')]);
  setTimeout(() => text.focus(), 250);
}
