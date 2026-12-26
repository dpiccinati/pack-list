// Everything the app keeps in this phone's localStorage, in one place. The key
// names are the ones already on people's phones, so nothing needs migrating.
export const K = {
  data: 'travel-checklist-data-v1', // demo mode and "Try it first" lists
  name: 'travel-checklist-name', // name used in demo mode
  trial: 'pack-list-try', // "Try it first" is on
  trialCarry: 'pack-list-trial-carry', // offer to bring the trial into the new account
  signup: 'pack-list-signup', // leaving the trial: open the login screen on Create account (1) or Sign in (0)
  hadAccount: 'pack-list-had-account', // someone has signed in here, so the login screen opens on Sign in
  invite: 'pendingInvite', // invite code waiting for sign-in
  game: 'pack-list-game-v1', // game settings
  guideSeen: 'pack-list-guide-dismissed',
  installSeen: 'pack-list-install-dismissed',
  enjoyAsked: 'pack-list-enjoy-asked',
  remindGone: 'pack-list-reminders-dismissed',
  earlyGone: 'pack-list-early-dismissed',
  wxGone: 'pack-list-wx-dismissed',
  deviceId: 'pack-list-device-id', // this device's id in the crew's device list
  device: 'pack-list-device', // who uses this device (and the kid PIN)
};

// localStorage can throw (private browsing, storage full); none of this is worth a crash.
export const pref = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  remove(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  json(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  setJson(k, v) { pref.set(k, JSON.stringify(v)); },
};

// Signing out on a shared phone: forget what belonged to that person (game
// settings, dismissed tips, a pending invite) and keep device-level things
// (the install and guide cards, trial lists that can still be brought over).
const PERSONAL = [K.device, K.game, K.remindGone, K.earlyGone, K.wxGone, K.invite, K.trialCarry, K.signup, K.enjoyAsked];
export function forgetPerson() { PERSONAL.forEach((k) => pref.remove(k)); }
