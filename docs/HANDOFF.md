# Handoff: read this first

PackTogether is a packing-list web app (PWA): one person makes a packing list, then
shares it with the others on the trip, usually family but also friends. It's live at
https://dpiccinati.github.io/pack-list/ from the `main` branch of
`dpiccinati/pack-list`. Data lives in the Firebase project `pack-list-f2dfe`.
The plan is to beta test it, then release on the App Store.

**What's left:** see `docs/NEXT.md` for the unfinished work, split into single-chat subprojects.

**Next up:** work through `docs/PLAN.md`. The name is decided: **PackTogether**. David chose to do **all of it before
beta**. Tagline: "Get the whole crew packed"; App Store subtitle: "Group packing lists for trips". Visible text says "crew", not "family" (see PLAN.md). Sections 0–7 are built (name, onboarding, packing, New trip form, navigation, polish, games, new features); 8a (Delete account) is built and its rules are published; 8b privacy.html is drafted and waits for David's review and contact email (not linked). Sections 9 (new duffel app icon) and 10 (SETUP.md) are done. The privacy policy review is deferred until the App Store submission (privacy.html stays unlinked until then). Section 11 (second review) is done: Try it first, Before You Leave as Overview to-dos plus a departure-day Last sweep, the post-trip "Did you forget anything?" review, a simpler Settings (Advanced fold) and store screenshots in docs/store/. No gnome mascot (games only); the app icon is an illustrated green duffel in a mountain scene. Sections 13–15 are done (trip themes, device profiles, the fourth review: Plans tab, Review list after New trip, Pack for home, share/print, shorter Settings with a Devices & games screen, no Savage attitude).
Anything that needs a Mac (native wrapper, Xcode, Sign in with
Apple) waits until after beta; David is working from a Windows laptop.

## Working with David

- Be honest about uncertainty; never invent sources, numbers or features.
- When a brief is unclear, ask with AskUserQuestion rather than guessing.
- Don't over-explain. Walk through setup one step at a time.
- **Privacy:** the repo is public. Never commit real emails, Firebase admin
  details or family members' details. The two real sign-in emails exist only in
  the Firebase console rules (the repo has `you@example.com` / `regan@example.com`).

## How the app is built

Vanilla JavaScript ES modules, no build step. Edit a file, reload the page.

| File | What's in it |
|---|---|
| `index.html`, `styles.css` | Shell and all styles (light + dark) |
| `app.js` | Routing, sign-in, family setup, Trips / Library (with Templates) / Settings (and its Devices & games screen), invites, backup |
| `trip.js` | Inside a trip: live data, list generation, the trip view and Overview (to-dos, sweep, weather, reminders) |
| `pack.js` | The Pack tab: rows, filters, quick add, edit entry, bags |
| `itinerary.js` | The Plans tab: day by day, bookings, and notes & files (old `/itinerary`, `/notes`, `/plan`, `/bookings` links still work) |
| `tripsheets.js` | Trip menu, sharing/joining, New trip, Edit trip, Save as template |
| `templates.js` | Template editor (`#/template/<id>`, opened from Library → Templates), Add from Library, and "Update template from this trip" (trips keep `templateId`). Items store a type (`who`), never a name; `typed: 1` marks converted templates |
| `prefs.js` | Every localStorage key in one list; what Sign out forgets |
| `device.js` | Who uses this device (kid profiles, PIN) and its id in the crew's device list |
| `themes.js` | Trip themes: colors per trip type, day/night header scenes, the shrinking header |
| `telemetry.js` | Anonymous funnel events, crash reports, feedback (see below) |
| `feedback.js` | "Enjoying PackTogether?", the feedback button (every top bar, not on kid devices) and form |
| `share.js` | Every message people send: "Share PackTogether" and invite links. `BETA` switches between the beta and release wording |
| `inbox.js` | Settings → Feedback inbox, for the development team only: read messages and sort them |
| `ui.js` | Tiny DOM helper `h()`, sheets, chips, buttons, shared state `S` |
| `store.js` | Data layer: `localStorage` demo mode, or Firebase (Auth + Firestore, offline cache) |
| `game.js` | Crew race (`family` in the data), kid mode, medals, the walking gnome (sprites in `gnomes/`). The Gnome race was removed in v13v; old trips and phones set to `gnome` count as no game |
| `kidfun.js` | Kid mode: the sticker burst, sounds, shows for each check-off and the 100% celebration |
| `guide.js`, `install.js` | "How to use" guide; Add to Home Screen help |
| `icons.js`, `categories.js` | SVG icons, category icon picker |
| `weather.js` | Open-Meteo forecast and geocoding (no key) |
| `starter-data.js` | Starter Library (173 items, 11 trip types) and default categories / trip types |
| `firestore.rules` | Security rules (template; published by hand in the Firebase console) |
| `sw.js` | Service worker: caches the files in `SHELL` for offline use |

### Data model (Firestore)

- `users/{uid}`: `{ householdId, name, email }`
- `households/{hid}`: the family, `{ name, members }`, with `items` (Library),
  `templates` and `meta/settings` (people, categories, trip types) underneath.
  The original family's id is `family`.
- `trips/{id}`: `{ households: [...], owner, familyNames, iam, joinCode, game, raceFinish, ... }`
  with `entries`, `bookings`, `plans`, `notes`, `files`, `fileData` underneath.
  `households` lists who can see the trip: family ids, or `u:<uid>` for one
  person ("Just me" trips).
- `invites/{code}`: family or trip invites (`personal: true` for Just-me trips).
- `feedback/{id}`: `{ t: text, p: screen, k: device type, v: version, d: date }`, plus
  `st` once sorted: `todo`, `no` (disregarded), `done` or `new`.

## Deploying

1. Make the change and run the relevant tests (see `tests/README.md`).
2. Bump `VERSION` in `sw.js` (e.g. `pack-list-v10p` → `pack-list-v10q`). Add any
   new file to `SHELL`.
3. Push the branch and open a pull request. Once it's reviewed and merged
   (see `CLAUDE.md`), GitHub Pages updates in a few minutes.
4. Open apps show "A new version is ready. Refresh" once the new service worker
   installs (they check each time the app comes back to the foreground).

**Rules changes** are not deployed by pushing. David copies `firestore.rules`
into Firebase console → Firestore → Rules, swaps in the two real emails, puts the
development team's in `isDev()` (his own only, for now) and clicks Publish. Publish rules **before** pushing app code that depends on them.

## Things that will bite you

- iPhone Home Screen apps keep their own sign-in and storage, separate from
  Safari. Download links don't work there (use the share sheet).
- Invite links open in the browser, not the installed app; `install.js` then
  walks people through installing.
- In Firestore rules, `{document=**}` also matches zero segments, so a
  sub-collection rule must be written `match /{sub}/{document=**}` or it covers
  the parent document too.
- The Firebase emulator's rules hot reload was unreliable. `run-all.js --emulator` loads the
  current rules itself; if you run a test file by hand, restart the emulator after rule changes.
- To-dos: an entry or Library item is a to-do if it has `todo: 'early'|'day'` or sits in the
  "Before You Leave" category (`isTodo`/`todoWhen` in ui.js). Older data has no `todo`
  field; the timing is guessed from the name.
- Beta signals: `events`, `errors` and `feedback` carry no user ids. Events and errors are
  write-only (read them in the Firebase console → Firestore) and fail silently if the rules
  refuse them. Feedback is read in the app's inbox, and its form says when a message didn't send.
- `sendFeedback` uses a plain web request, not the Firebase SDK, on purpose: offline, the SDK
  queues a write without failing or finishing, so the form would hang.
- Writes aren't awaited, so a new trip is open before the server has it. Rules that look
  up the trip (`tripDoc(t)`) refuse its sub-collections until then; `store.watch` retries
  permission-denied a few times for that reason. Don't remove it.
- `myName()` is the person using the device (a kid's iPad says "Max"); `S.user.name` is the
  account holder. Someone's list can be under another name ("Sam" for Samantha): `iam` on a trip,
  or in the crew's `meta/settings`, maps `u:<uid>` to a traveler, and `myName()` follows it. Use `myName()` for "who did this", `S.user.name` for account things.
  `kidDevice()` gates the grown-up parts of the app.
- Trip themes: `themeKey` picks the theme from a trip's first type by keyword, so custom
  types ("Kayaking", "Winter cabin") get a matching look. The theme is a `<style id=trip-theme>`
  that overrides the color variables; `app.js` adds it when a view returns `theme` and removes
  it otherwise. Don't name header classes `.day`: Itinerary already uses it.
- Every redraw rebuilds the route strip, and one always lands about 1 s after a tick (the trip's saved
  progress). `seen()` in game.js remembers when a walk began so the new strip carries it on. Tests that
  check short animations should record them inside the page (see `route-test.js`), not look once after a wait.
- Progress shows once per tab: on the route strip on the Overview, in the count line on Pack. If games are
  hidden there's no strip, so the Packing card shows it. `oneTraveler(trip)` (trip.js) turns off everything
  about "who" on a trip for one.
- **Settings can look missing when they aren't.** A device's saved copy can say `meta/settings` doesn't
  exist and Firebase won't correct it, even after a reload. `findSettings()` (app.js) asks the server with a
  different query, and creates settings only when a
  write (`existsLive`) fails with not-found: an empty read isn't proof. Don't go back to trusting an empty
  `watchDoc`: the app then stays on "Loading your lists…". Only ever seen on a test emulator that had been
  running for hours (never on a fresh one, or reported by a person), so this is a safety net.
- Live data can redraw a screen while someone is typing. A text field on a screen (not in a sheet) must
  come from `keptInput`/`kept` in ui.js, with a key that starts with the view's key.
- The sign-in screen opens on Create account for new people, and on Sign in once someone has signed in
  there (`hadAccount`) or in the Home Screen app. Someone new who opens a trip invite skips "Who travels
  with you?" (`cameForTrip`) and waits for the starter Library before picking who they are.
- Two kinds of invite: a **trip** invite shows one trip; a **crew** invite switches the person to this
  crew's Library and all its trips. The prompt after New trip sends a trip invite. Joining a crew keeps
  the person's own crew (id = their uid), and Settings → Leave crew goes back to it.
- Trial mode (`pack-list-try` in localStorage) uses the demo store even when Firebase is set up; the trial data stays in `travel-checklist-data-v1` until it is brought over.
