// "Enjoying PackTogether?" (asked once, at a happy moment) and the feedback form.
// When the app ships natively, the "Love it" branch is where the store's own
// review prompt goes.
import { S, h, toast, btn, iconBtn, field, textArea, textInput, openSheet, kidDevice, uid } from './ui.js';
import { icon } from './icons.js';
import { track, sendFeedback } from './telemetry.js';
import { K, pref } from './prefs.js';
import { deviceKind } from './device.js';
import { shareApp } from './share.js';

const ASKED = K.enjoyAsked;

export function enjoyPrompt() {
  if (pref.get(ASKED) || kidDevice()) return;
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
    btn('Share PackTogether', () => { close(); shareApp(); }, 'primary'),
  ]);
}

// The speech bubble in every screen's top bar. Not on a kid's device: children
// shouldn't be sending free text.
export const feedbackButton = () => (kidDevice() ? null : iconBtn('chat', 'Send feedback', () => feedbackSheet()));

// Where the person is, in words. Built from known names only, so a trip id or
// anything else in the address is never sent.
const TRIP_TABS = { pack: 'Pack', plans: 'Plans', itinerary: 'Plans', plan: 'Plans', bookings: 'Plans', notes: 'Plans' };
const SETTINGS_TABS = { devices: 'Devices & games', games: 'Games', feedback: 'Feedback inbox' };
export function screenName() {
  if (S.user === null) return 'Sign in';
  if (S.profile === null) return 'Crew setup';
  if (S.welcome) return 'Welcome';
  const [view, id, tab] = location.hash.replace(/^#\/?/, '').split('/');
  if (view === 'trip') return 'Trip: ' + (TRIP_TABS[tab] || 'Overview');
  if (view === 'settings') return SETTINGS_TABS[id] ? 'Settings: ' + SETTINGS_TABS[id] : 'Settings';
  return { library: 'Library', template: 'Template' }[view] || 'Trips';
}

export function feedbackSheet(title = 'Send feedback') {
  const screen = screenName();
  const text = textArea('', 'What’s confusing, missing or broken?', 5);
  text.maxLength = 1900; // the rules allow 2000, and the name goes in the same text
  const name = textInput('', 'If you’d like a reply');
  name.maxLength = 60;
  const err = h('p', { class: 'error', role: 'alert' });
  let id, idFor; // one id per wording, so trying again can't send it twice
  const send = async () => {
    if (!text.value.trim()) { text.focus(); return; }
    const from = name.value.trim();
    const t = text.value.trim() + (from ? `\n\nFrom: ${from}` : '');
    if (t !== idFor) { id = uid(); idFor = t; }
    err.textContent = '';
    sendBtn.disabled = true; sendBtn.textContent = 'Sending…';
    try {
      await sendFeedback(id, t, screen, deviceKind());
      close();
      toast('Thanks! Feedback sent.');
    } catch {
      const msg = 'Couldn’t send your feedback. Check your connection and try again.';
      if (text.isConnected) err.textContent = msg; else toast(msg);
      sendBtn.disabled = false; sendBtn.textContent = 'Send';
    }
  };
  const sendBtn = btn('Send', send, 'primary');
  const close = openSheet(title, [
    field('Your feedback', text),
    field('Your name (optional)', name, 'We only know who wrote this if you add your name. We also get the screen you’re on, your type of device and the app version. Your lists aren’t included.'),
    err,
  ], [btn('Cancel', () => close()), sendBtn]);
  setTimeout(() => text.focus(), 250);
}
