// This device: who uses it, and its entry in the crew's device list.
//
// A device can be set to anyone on the crew's people list (a kid's iPad stays
// signed in to a parent's account). Set to a kid, it locks the grown-up parts
// of the app behind a 4-digit PIN. Every signed-in device also keeps a small
// document in households/{crew}/devices so the crew can see and remove devices;
// later, a paid plan can count them.
import { K, pref } from './prefs.js';

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export function deviceId() {
  let id = pref.get(K.deviceId);
  if (!id) { id = newId(); pref.set(K.deviceId, id); }
  return id;
}

// { person: '' (the account holder) or a crew member's name, pin: hash or '', label }
export const profile = () => ({ person: '', pin: '', label: '', ...pref.json(K.device, {}) });
export function setProfile(patch) { pref.setJson(K.device, { ...profile(), ...patch }); }

export async function hashPin(pin) {
  const data = new TextEncoder().encode('packtogether:' + deviceId() + ':' + pin);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function pinMatches(pin) { const p = profile(); return !!p.pin && p.pin === await hashPin(pin); }

// "iPad", "iPhone"… for the default device name.
export function deviceKind() {
  const ua = navigator.userAgent || '';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'Android phone' : 'Android tablet';
  return 'Computer';
}
export const today = () => new Date().toISOString().slice(0, 10);
