// Every message PackTogether writes for someone to send: "Share PackTogether"
// and the text that goes with an invite link.
// ON RELEASE DAY: set BETA to false. (docs/NEXT.md lists the other beta wording.)
import { shareLink } from './ui.js';

export const BETA = true;

const PITCH = 'It builds the packing list for your trip, and everyone checks off their own things.';

const APP_TEXT = BETA
  ? `Want to help test PackTogether? ${PITCH}

It’s a beta, so expect a few rough edges. When anything is confusing, broken or missing, tap the speech bubble at the top of the screen and say so. Use it as often as you like: small things help too.

It’s free, and you can try it without an account:`
  : `I use PackTogether to get everyone packed for trips. ${PITCH} It’s free to try, no account needed:`;

const INVITE_BETA = '\n\nPackTogether is still being tested. When anything is confusing, broken or missing, tap the speech bubble at the top of the screen and say so, as often as you like.';

// The landing page explains the app and gives the link a preview in Messages.
export const shareApp = () => shareLink(new URL('about.html', location.href).href, APP_TEXT);

// Text that goes along with an invite link.
export const inviteText = (what) => `${what}\n\nOpen the link in Safari (iPhone) or Chrome (Android) and create a free account. Then add PackTogether to your Home Screen; the app shows you how.${BETA ? INVITE_BETA : ''}`;
