// "Add to Home Screen" help. Links (invites) open in the browser, so new
// people need steps for installing the app on iPhone and Android.
import { ctx, h, openSheet, segmented, btn, render } from './ui.js';
import { icon } from './icons.js';
import { K, pref } from './prefs.js';

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ua = navigator.userAgent;
const isIOS = () => /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/.test(ua);
export const isPhone = () => isIOS() || isAndroid();
// Apps like Gmail, Instagram or Facebook open links in their own browser,
// which can't add to the Home Screen.
const inAppBrowser = () => /FBAN|FBAV|Instagram|Line\/|GSA\/|LinkedInApp|Snapchat/i.test(ua);

// Chrome on Android can install with one tap when it offers the prompt.
let deferred = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
addEventListener('appinstalled', () => { deferred = null; });

const step = (n, ...kids) => h('li', { class: 'install-step' }, h('span', { class: 'step-num', text: String(n) }), h('span', {}, ...kids));
const b = (t) => h('b', { text: t });

// An iPhone's Home Screen app can't see what was made in Safari, so lists from
// "Try it first" would seem to vanish. They need an account to come along.
const trialOnIOS = () => isIOS() && !!ctx.store?.trial;

function iosSteps() {
  return [
    ctx.store?.trial ? h('div', { class: 'install-warn' },
      h('p', { text: 'Create a free account first. The Home Screen app starts empty, and only an account brings your lists along.' }),
      btn('Create account', () => ctx.createAccount(), 'primary small')) : null,
    inAppBrowser() || !/Safari/.test(ua) || /CriOS|FxiOS|EdgiOS/.test(ua)
      ? h('p', { class: 'install-warn', text: 'First open this page in Safari: tap the ••• or share button and choose “Open in Safari” (or copy the link into Safari).' }) : null,
    h('ol', { class: 'install-steps' },
      step(1, 'In Safari, tap the ', b('Share'), ' button (a square with an arrow pointing up). On newer iPhones it may be inside the ', b('•••'), ' menu.'),
      step(2, 'Scroll down and tap ', b('Add to Home Screen'), ', then ', b('Add'), '.'),
      step(3, 'Open ', b('PackTogether'), ' from your Home Screen and ', b('sign in again'), ' with the same email and password. (The Home Screen app keeps its own sign-in, separate from Safari.)')),
  ];
}

function androidSteps() {
  return [
    deferred ? btn('Install PackTogether', async () => { const d = deferred; deferred = null; d.prompt(); await d.userChoice.catch(() => {}); render(); }, 'primary', 'plus') : null,
    h('ol', { class: 'install-steps' },
      step(1, 'Open this page in ', b('Chrome'), '.'),
      step(2, 'Tap the ', b('⋮'), ' menu (top right), then ', b('Install app'), ' or ', b('Add to Home screen'), '.'),
      step(3, 'Open ', b('PackTogether'), ' from your Home Screen. If it asks, sign in with the same email and password.')),
  ];
}

export function installSheet(title = 'Add PackTogether to your phone', intro = null) {
  let which = isAndroid() ? 'android' : 'ios';
  const body = h('div', { class: 'install-body' });
  const draw = () => body.replaceChildren(...(which === 'ios' ? iosSteps() : androidSteps()).filter(Boolean));
  draw();
  openSheet(title, [
    intro ? h('p', { text: intro }) : null,
    h('p', { class: 'hint', text: 'PackTogether works best as an app on your Home Screen: it opens full screen and works without a signal.' }),
    segmented([['ios', 'iPhone'], ['android', 'Android']], which, (v) => { which = v; draw(); }),
    body,
  ]);
}

// Shown right after someone accepts an invite in the browser.
export function afterJoinInstall() {
  if (isStandalone() || !isPhone()) return;
  setTimeout(() => !document.querySelector('.sheet-backdrop.open') && installSheet('You’re in! Now get the app', 'You can use PackTogether right here, but it’s better as an app on your Home Screen.'), 1200);
}

// Card for the Trips screen when someone is using a phone's browser.
const DISMISS = K.installSeen;
export function installCard() {
  if (isStandalone() || !isPhone() || pref.get(DISMISS) || trialOnIOS()) return null;
  return h('section', { class: 'card install-card' },
    h('div', { class: 'install-card-row' },
      h('span', { class: 'cat-ic lg', style: '--c:var(--moss)' }, icon('phone')),
      h('div', { class: 'install-card-text' }, h('strong', { text: 'Get the app' }), h('span', { class: 'muted', text: 'Add PackTogether to your Home Screen.' })),
      h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Hide', onclick: () => { pref.set(DISMISS, '1'); render(); } }, icon('x'))),
    btn('Show me how', () => installSheet(), 'primary small'));
}
