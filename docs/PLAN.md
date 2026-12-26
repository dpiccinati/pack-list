# PackTogether: pre-beta plan

Decided with David on 2026-12-08 after a full review of the app (new-user
walkthrough of every screen). **Everything here ships before beta**, except
items marked *after beta* (they need a Mac). David works from a Windows laptop.

How to use this file:
- Each item says **why**, **how** (where in the code, what to build) and
  **done when** (what to check before ticking it off).
- Work top to bottom unless David says otherwise. Commit and push after each
  section, with `VERSION` bumped in `sw.js` (see `docs/HANDOFF.md`).
- Anything marked **Ask David** is a decision that hasn't been made yet: ask with
  AskUserQuestion instead of guessing.
- Rules changes: David publishes them by hand. Publish **before** pushing code
  that needs them, and give him the steps.
- Run the tests in `tests/` after each section, and update any test the change
  breaks on purpose. `tests/tour.js` screenshots the whole new-user path.

---

## 0. Name (first): DONE 2026-12-08

**Decided: PackTogether.** Shortlist was All Packed, Ready Set Pack, Roampack.
A quick web search found no app with that exact name, but Pack With Me and
Packy both use "Pack Together" as a feature name. David still needs to run a
formal trademark search (USPTO) before the store listing. The app is renamed
(title, manifest, login, guide, install and invite text, share sheet, docs);
the URL `/pack-list/`, repo and Firebase project keep their old names on purpose.

Original notes:

Round 1 was asked but not answered. Directions offered (with examples):
gnome puns (Gnomad, Pack Gnome, Gnome Alone), family / together (Kit & Kin,
Packed Together, FamPack, All Packed), outdoorsy (Trailkit, Basecamp Pack,
Pack Out, Summit List), plain (Ready Set Pack, Nothing Forgotten, Packwise).

- Narrow down in rounds with AskUserQuestion, as David asked.
- Say clearly that nothing has been checked for trademarks or App Store
  availability; David has to verify finalists.
- **Don't rename anything in the app until David confirms a final name.** Then
  update `manifest.webmanifest` (name, short_name), `index.html` `<title>`,
  the login screen, the guide, invite text in `install.js`, and docs.

## Wording: "crew", not "family" (decided 2026-12-08)

David wants friend groups to fit too, so everything people read says **crew**
("Your crew", "Invite to crew", "Crew race", "Crew" / "Just me" trips, "Crews on
this trip"). Code names and stored fields keep "family"/"household" on purpose
(`households`, `familyNames`, the `family` household id, game mode value
`'family'`) so existing data keeps working. Use "crew" in all new text.
App Store subtitle: "Group packing lists for trips" (changed 2026-12-08 so friend groups fit too).

## 1. Onboarding: DONE 2026-12-08

Built: a new crew is created silently as "<Name>'s crew" when there's no invite
or legacy claim; a new crew gets the starter Library automatically (only when
its settings don't exist yet and the Library is empty); then a "Who travels
with you?" screen (`welcomeView()` in `app.js`). A pending trip invite waits
until that screen is done. The Trips starter card is gone; the Trips footer
link reads "Got an invite? Paste the link" (joins a crew or a trip). Demo-mode tests
pass, and so do `share-test.js`, `justme-test.js` and `tour.js` in the
emulator.

New users currently: create account → "Start a family group" screen → tap
"Load starter lists" → find Settings to add people → New trip.

### 1a. Auto-load starter lists
- **How:** when a brand-new family's settings are created (`app.js`, the branch
  that calls `st().set('meta/settings', { ...STARTER_SETTINGS, people: [...] })`),
  also add `STARTER_ITEMS` to `items`. Only for new families, never for existing
  ones. Remove the "Start with the starter lists?" card from Trips. Keep
  "Load starter lists (adds anything missing)" in Settings → Data.
- **Done when:** a new account has a full Library with no extra tap, and an
  existing account's Library is unchanged.

### 1b. Silent family group
- **How:** in `resolveProfile()` / `familySetupView()` (`app.js`): when a signed-in
  user has no profile, no pending family invite, and isn't one of the two
  original-family emails (the `claimLegacy()` attempt fails), create
  "<Name>'s family" automatically with `st().createHousehold()` instead of
  showing the setup screen. Keep joining possible: a small "Joining someone's
  family? Paste an invite" link (Trips footer already has "Join with an invite
  link"; make sure it can join a *family*, not only a trip). Family name stays
  editable in Settings → Your family → Rename.
- **Careful:** the original family's two emails must still land in the
  `family` household (claimLegacy runs first). An invite link opened before
  sign-up must still join that family, not create a new one.
- **Done when:** a new user goes from Create account straight to the next step;
  `share-test.js` and `justme-test.js` still pass (update them: they currently
  expect the "Start a family group" screen for Kyle).

### 1c. "Who travels with you?" step
- **Why:** people are needed for per-person lists, and today they're buried in
  Settings.
- **How:** right after a new family is created, show one screen: you (prefilled
  with the user's name), plus "Add a person or pet" with the Adult / Kid / Pet
  choice (reuse the add-person controls from Settings → Travelers), and a
  "Done" / "Skip for now" button. Saves to `meta/settings.people`.
  Not shown to people who join an existing family.
- **Done when:** after sign-up, a new user can add their family in one place and
  the New trip sheet shows them as travelers.

## 2. Packing: DONE 2026-12-08

Built: the Pack tab shows the progress strip, one scrolling row of person
chips and a **Filter** button ("Filter · 2" when filters are on). The Filter
sheet (`packFilterSheet()` in `trip.js`) has search, categories, status,
group by, Manage bags and the bulk actions. In category or bag view with more
than one person shown, the same item shows once with a check chip per person
(`mergedRow()`); the box packs everyone, a chip packs one person, and tapping
the name lets you edit one person's entry. The tab opens on "My list" (you +
Shared) the first time a trip is opened in a session. Starter Library trimmed
from 200 to 123 items (a 2-adult, 2-kid ski trip goes from 190 to 147 items).
New test: `tests/pack-test.js`.


### 2a. Pack tab: person chips + one Filter button
- **Why:** search, person chips, category chips, status chips, the
  Category/Person/Bag switch and two buttons take ~45% of the screen before the
  first item (`packTab()` in `trip.js`).
- **How:** keep visible: the progress strip, one row of person chips
  (Everyone / each person / Shared), and a **Filter** button (show a count badge
  when filters are active, e.g. "Filter · 2"). Move into a Filter sheet:
  search, categories (multi-select), status (All / To pack / To buy / Packed),
  group by (Category / Person / Bag), Manage bags, and the bulk actions
  ("Mark shown items packed" etc.). Keep the filter state in `S.f` as today.
- **Done when:** the first item is visible in the top half of an iPhone 13
  screen; every filter still works from the sheet.

### 2b. Merge duplicate per-person rows
- **Why:** grouped by category, "Lift tickets" appears once per person.
- **How:** when grouping by category or bag and more than one person is shown,
  render items with the same name and category as **one row** with a small
  check chip per person (e.g. `Lift tickets  [Alex ✓] [Sam] [Mia]`). Tapping a
  chip packs/unpacks that person's entry (entries stay separate in Firestore;
  this is display only). The row counts as packed when all its chips are.
  Grouped by person, or with one person selected, show normal rows.
  Make sure the game hooks still fire per entry (`onCheck` in `game.js`), and
  claim buttons / To-buy pills still work.
- **Done when:** a 4-person trip shows each shared-name item once in category
  view; packing via chips updates progress, the person bars on Overview, and
  the race.

### 2c. Pack tab opens on "My list"
- **How:** when opening a trip's Pack tab, preselect the signed-in user's
  traveler name in the person chips if they're a traveler on the trip
  (match `S.user.name` to a person in `people()`); otherwise Everyone. Only on
  first open per trip per session, so a chosen filter isn't reset while
  switching tabs. Shared items: **Decided:** "My list" also includes Shared items
  (they're everyone's job).
- **Done when:** David opening a family trip sees his items first; one tap on
  Everyone shows all.

### 2d. Trim the starter library
- **How:** edit `starter-data.js` from 200 to roughly 120 items, using judgment
  (David said "just trim it"). Cut niche or duplicate items and merge
  near-duplicates; keep the essentials for each trip type, plus the
  "Before You Leave" tasks. Report what was cut in the commit message and to
  David afterward. Existing Libraries aren't affected (only new families and
  "Load starter lists").
- **Done when:** a 4-person ski trip from the starter Library is noticeably
  shorter than today's 166 items; David gets the cut list.

## 3. New trip form: DONE 2026-12-08

Built: `whereField()` in `trip.js` replaces Destination + Find + Address on the New trip and Edit trip sheets. Typing searches for the weather location automatically (0.6 s after you stop typing); other matches show as chips. A street address (digits in the first part) is saved as `address` with its town as `destination`; a plain place name is saved as `destination`. Existing trips keep both fields until the Where text is edited. The checklist source now says "Library items for these trip types".

David chose **just fix the confusing bits** (keep the other fields).

- **Merge the two location fields:** today there's Destination (+ a "Find"
  button that sets the weather location) and a separate Address. Make one
  "Where" field. Typing a place searches automatically (debounced geocode,
  pick from the results) to set the weather; a street address still works for
  directions. Check `destinationField()` and `editTripSheet()` in `trip.js` for
  how `destination`, `place` and `address` are stored. Keep existing trips
  working (they may have both).
- **Fix "Library items for the trip types below"**: the trip types are *above*
  this dropdown. Reword (e.g. "Library items for these trip types") or move
  the dropdown above the trip types.
- **Done when:** one location field sets both weather and directions; the
  wording matches the layout; the Edit trip sheet matches.

## 4. Navigation and menus: DONE 2026-12-08

Built: no floating + on Trips or Library; Templates is a fold-out section at the top of Library (tap one for Rename / Delete / Start a trip; #/templates redirects); trip ••• menu drops Manage categories (still in the Library header and Edit trip) and says "Refresh list from Library"; Settings has one Games row that opens #/settings/games; trip tabs are Overview, Pack, Itinerary, Notes, with a Day by day / Reservations switch and one + that offers a plan or a booking type. Old /plan and /bookings links open the matching view. Guide updated. SW v10u.

### 4a. Remove duplicate add buttons
- Trips: remove the floating + (`fab` in `tripsView`); keep "New trip" in the
  header; "Plan a trip" only in the empty state.
- Library: remove the floating +; keep "Add" in the header.
- Keep the floating + inside a trip's tabs (it's the only add button there).

### 4b. Templates out of the tab bar
- Tab bar becomes Trips, Library, Settings.
- Show saved templates as a section in Library (with Rename / Delete /
  "Start a trip from this").
- New trip already has "Build the checklist from: Template …"; keep it.
- Update the guide (`guide.js`) and anything linking to `#/templates`
  (make the old route redirect to Library).

### 4c. Trip ••• menu
- Remove "Manage categories" (it's also in Settings and the Edit trip sheet).
- Rename "Update checklist for travelers & trip types" to
  "Refresh list from Library".

### 4d. Games settings on their own screen
- Settings shows one "Games" row (with the current default, e.g. "Games · Off").
  It opens a page or sheet with everything in today's Games card
  (`gameSettingsCard()` in `game.js`): default game, hide on this phone,
  attitude, Kid mode, family medals, gnome collection.

### 4e. Merge Plan + Bookings into "Itinerary"
- Trip tabs go from 5 to 4: Overview, Pack, Itinerary, Notes.
- The Plan tab already shows bookings on its day-by-day timeline
  (`tripEvents()` includes bookings). Itinerary = that timeline plus a
  "Reservations" list (today's booking cards) below or as a toggle at the top.
- The + button offers "Add booking" (with the type chips from today's empty
  Bookings screen) or "Add plan".
- Old links `#/trip/<id>/plan` and `#/trip/<id>/bookings` must open Itinerary.
- Update the guide and the Overview "Full plan" link.
- **Done when:** everything reachable from the old two tabs is reachable from
  Itinerary; addresses, phone and email links still work.

## 5. Polish: DONE 2026-12-08

Built: the invite card says "Joining someone’s crew?"; the Directions card is hidden until there's an address; toasts sit at the top between the header's corner buttons; every screen reviewed in dark mode (tour.js dark), which looked readable. Fixed a stray "null" under the New trip Where field and in the trip Game sheet. SW v10v.

- **Text:**
  - ~~The starter card says "about 150" but loads 200~~: the card is gone (1a)
    and the Library now has 123 items.
  - "Joining your partner's family?" → neutral, e.g. "Joining someone's family?"
- **Hide the empty Directions card:** `placesCard()` in `trip.js` shows an
  "Add address" card when no address exists. Hide it then (address can still
  be added from Edit trip).
- **Toast overlap:** the toast ("Loaded 200 starter items") covered the
  "Plan a trip" button. Position toasts so they don't cover buttons (e.g. above
  the tab bar with no overlap, or top of screen). `.toast` is in `styles.css`.
- **Dark mode and empty states:** not reviewed in detail yet. Screenshot every
  screen in dark mode (`node tour.js dark` takes `light`/`dark` as an argument)
  plus empty Plan / Itinerary / Notes, and fix anything hard to read.

## 6. Games: DONE 2026-12-08

Built: Games shows Friendly and Heckle. "Show more attitudes" (hidden in Kid mode) asks "Savage swears (no slurs or sexual content). Turn it on for this phone?" and then adds Savage. Phones already on Savage keep it. SW v10w.

- Keep all modes for now; beta testers decide.
- **Savage attitude becomes a hidden opt-in:** in Games settings, show Friendly
  and Heckle. Savage appears only after an explicit step (e.g. "Show more
  attitudes" → confirm "Savage swears (no slurs or sexual content). Turn it
  on?"). Existing phones that already picked Savage keep it.
- **Why:** I believe frequent profanity raises the App Store age rating (verify
  with Apple's age-rating questions), which clashes with Kid mode and family
  positioning.

## 7. New features: DONE 2026-12-08

Built (tests/wx-test.js, tests/features-test.js): 7a: the Weather card offers "Pack for this forecast" rows (rain ≥50%, low <32°F, high >85°F, snow) with Add N and a per-trip dismiss; items already on the list are skipped; tips only show once the forecast covers the trip dates. 7b: a reminder banner on Trips for trips leaving within 3 days (dismiss for today), and trip ••• → Add to calendar downloads an .ics with alarms at 6 pm two days before and 6 pm the night before. 7c: a Library quantity like "1 per day" becomes ×N for the trip's days (max 7); changing dates updates quantities not edited by hand. 7d: New trip's "Build the checklist from" lists past trips ("Copy list from: …"), copied unchecked for the chosen travelers. SW v10x.

### 7a. Weather suggestions
- **How:** the forecast is already loaded for the trip (`forecastFor()`,
  `weather.js` daily data: weather code, max/min temp, precipitation
  probability, snowfall). On Overview (and/or the top of Pack), show
  suggestions such as: rain chance ≥ 50% on any trip day → rain jackets /
  umbrella; low below freezing → warm layers, gloves, hat; high above ~85°F →
  sunscreen, sun hats, water bottles; snow → snow gear. One tap adds the items
  (for each traveler or Shared as appropriate), skipping anything already on
  the list. Dismissible per trip.
- **Decided:** David approved these thresholds (tune after beta). Forecasts only exist
  ~7–16 days out; say so in the UI when the trip is further away.
- **Done when:** a rainy, cold forecast produces sensible suggestions that add
  correctly and don't duplicate existing items.

### 7b. Packing reminders
- **Limits to explain to David first:** real push notifications on iPhone need
  the app installed to the Home Screen and a server to send them (likely
  Firebase Cloud Messaging plus a scheduled Cloud Function, which I believe
  needs Firebase's paid Blaze plan; verify current pricing). Some of that may
  be easier after the native wrapper.
- **Ask David** which to do before beta:
  1. In-app reminders only (a banner when you open the app: "Pack tonight:
     you leave in 2 days", "Before you leave" checklist on departure day).
  2. "Add to calendar" for the trip (an .ics file with reminder alarms): works
     on any phone with no server.
  3. Real push notifications (server work, possible cost).
- **Decided:** build 1 (in-app reminders) and 2 (Add to calendar) before
  beta; push notifications after beta.

### 7c. Quantity by trip length
- **How:** let Library items have a per-day quantity (e.g. socks: 1 per day,
  max 7; underwear: 1 per day). When a trip is created or its dates change,
  set the entry's `qty` from the number of days. Add the setting to the
  Library item sheet; set it for the obvious starter items (socks, underwear,
  shirts…).
- **Done when:** a 5-day trip shows "Socks ×5" per person, and changing the
  dates updates quantities that the user hasn't edited by hand.

### 7d. Start from last trip
- **How:** New trip's "Build the checklist from" gains past trips
  ("Copy list from: Tahoe ski week (Dec 2025)"). Copies items (unchecked) for
  the chosen travelers, like templates do (`entriesFromTemplate`).
- **Done when:** a new trip can start from any past trip's list, unchecked.

## 8. Store prep

### 8a. Delete account (before beta): DONE 2026-12-08

Built (tests/delete-test.js, emulator): Settings → Data → Delete account asks for DELETE plus the password (reauthenticates), then deletes the person's "Just me" trips, removes them from the crew (or, for the last member, deletes the crew's trips, Library, templates, settings and the crew itself, and removes the crew's per-person items from other crews' shared trips), deletes users/{uid}, then the sign-in. Other crews' shared trips survive. Rules: users can delete their own profile; only the last member can delete a household. Also fixed a gap: households/{h}/{document=**} matched the household doc itself, so any member could delete or overwrite it; now /{sub}/{document=**} like trips. vendor/firebase.js rebuilt from firebase@10.14.1 with esbuild, adding reauthenticateWithCredential, EmailAuthProvider and deleteUser. Rules published 2026-12-08 2:41 PM via the console (live matches the repo apart from the two emails). SW v10y.
- **Why:** I'm fairly confident Apple requires in-app account deletion for apps
  with sign-up (verify in the App Store Review Guidelines).
- **How:** Settings → "Delete account", with a clear confirmation (type DELETE
  or similar). Delete: the user's `users/{uid}` doc; their name from the
  family's `members`; if they're the last member, the household and
  everything under it (items, templates, meta); trips they own
  (`owner` = their family when they're the last member, or their `u:` key)
  with all sub-collections (reuse `removeTripDeep`); and remove their keys
  from other trips' `households`. Then delete the Firebase Auth user (needs a
  recent sign-in: ask for the password again and reauthenticate first).
- **Rules:** `users/{uid}` currently has no delete rule, and households can't
  be deleted. Add rules that allow a user to delete their own profile, and the
  last member to delete their household. Test in the emulator
  (`tests/justme-test.js` shows how to probe rules), then give David the
  publish steps.
- **Done when:** a test account can delete itself completely, other families'
  shared trips survive, and other members of a family keep their data.

### 8b. Privacy policy (before beta): DONE 2026-12-08

Drafted: privacy.html (noindex, NOT linked yet). Checked the code on 2026-12-08: no analytics, trackers or ad code; outside calls are Firebase (Google), Open-Meteo (place name + coordinates only) and maps links on tap. **Deferred (David, 2026-12-08):** revisit when publishing to the App Store. Then: review the wording (including "meant to be set up by adults"), replace CONTACT_EMAIL, then remove the noindex line and link it from the login screen and Settings.
- **How:** a plain-language `privacy.html` hosted with the app and linked from
  the login screen and Settings. Describe what the code actually does:
  - Account: email, name and password via Firebase Authentication (Google).
  - Data: Library, trips, bookings, notes and attached files in Firestore
    (Google), shared only with your family and people you invite to a trip.
  - Weather: destination searches and coordinates sent to Open-Meteo.
  - Directions open Google/Apple Maps in your browser; nothing is sent until
    you tap.
  - Hosting: GitHub Pages (GitHub may log IP addresses).
  - No ads; check the code before claiming no analytics or tracking
    (none found on 2026-12-08).
  - How to delete your account (8a) and a contact email. **Decided:** David
    will make a new address; use a clear placeholder until he gives it, and
    don't link the page until it's swapped in.
- **David reviews it before it's linked.** It's not legal advice; suggest he
  have it checked if he wants certainty.

### 8c. *After beta (needs a Mac):* native wrapper
Package with Capacitor for the App Store; Xcode is Mac-only.

### 8d. *After beta:* Sign in with Apple / Google
Apple sign-in is required only if Google (or another social) sign-in is offered.

## 9. Brand: DONE 2026-12-08

App icon DONE: David supplied an illustrated green duffel; the bag was cut out, made smaller (64% wide) and set in a painted mountain scene so it fits inside the rounded corners. icons/icon-192, icon-512 and apple-touch-icon are updated; docs/icon-concepts/app-store-1024.png is the App Store size. The browser-tab icon (icons/icon.svg) is a simple matching duffel. The earlier A/B/C drafts stay in docs/icon-concepts for reference.

- **Tagline: DONE.** "Get the whole crew packed" is on the login screen (above
  the old line) and at the top of the guide. App Store subtitle: "Group packing lists for trips"
  (was "Shared family packing lists"). Runner-up: "Even the kids pack" (kid mode?).
- **Family-first copy: DONE.** Description (manifest, guide intro):
  "Everyone's packing list in one place, so nothing gets left behind." Family
  invite: "Join our crew on PackTogether so we can pack together."
- **Mascot / app icon: changed.** David decided *not* to use the gnome as the
  brand mascot (confusing next to the games). The gnome stays in the games
  only. App icon: draft a couple of **duffel bag** concepts for David to pick
  from. Don't replace `icons/` without his OK.

## 10. Housekeeping: DONE 2026-12-08

SETUP.md rewritten: crews and invites, rules publishing (emails only in the console), GitHub Pages, install steps, what's in a trip, tests and the emulator, the Firebase bundle.

- Update `SETUP.md`: it says the app can't create accounts and describes the
  old two-person setup. Rewrite for family groups, invites, rules publishing
  and the emulator tests.

## 11. Second review (consumer + marketing): DONE 2026-12-08

David asked for a second review once the rebuild was done, then said to work
through all of it. Built:

- **Simpler first run.** Settings has a "Help & account" card; Categories,
  Trip types, starter lists, backups and Delete account fold under
  "Advanced". The Templates card hides until you have a template. Library rows
  show trip types as short text instead of icon dots. The New trip form drops
  the "own bag" checkbox (bags live under Pack → Filter → Manage bags) and asks
  "Who sees it" after Travelers. The login screen shows the app icon.
- **Pack counts the list you're looking at** ("12 of 30 packed · your list"),
  and rows don't repeat the name of the one person you're viewing. Empty
  itinerary days stay quiet; an empty itinerary shows one "Add a plan / Add a
  booking" card. Snow days no longer also count as rain days.
- **Try it first.** "Try it first, no account needed" on the login screen runs
  the app on the phone only. A banner offers "Create account"; after sign-up a
  "Bring over your trial?" card copies the trips and Library into the account.
- **Before You Leave is a to-do list.** Those entries live in an Overview card,
  not on the Pack list, and stay out of packing counts and games. On the day
  before and the day of departure, a "Leaving today" card opens the **Last
  sweep**: everything still to pack or do, to-dos first, with big check boxes.
  The day-of reminder links there.
- **"Did you forget anything?"** For a month after a trip, a banner on Trips
  and a card on the Overview ask what you wished you'd packed (added to the
  Library for that trip type) and what you never used (taken off that trip
  type; it stays in the Library).
- **Store listing.** Subtitle "Group packing lists for trips". Five captioned
  screenshots in `docs/store/` (1290x2796): the list builds itself, everyone's
  own list, live check-offs, weather tips, kid mode. The itinerary is left out
  on purpose. `tests/store-shots.js` remakes them.

Deferred: Sign in with Apple/Google (needs a Mac, an Apple developer account
and provider setup in the Firebase console; after beta). Privacy review waits
for the App Store submission.

## 12. Third review (consumer, marketing, programmer): DONE 2026-12-08

David picked groups 1–3 and 5 of the third review; group 4 (push reminders,
store keywords, pricing, name check) waits for his decisions.

- **Fixes.** Add item no longer defaults to the "Before You Leave" category
  (new items were vanishing from Pack into the to-dos). The login icon is in
  the offline cache. "Try it first" sits under the logo, above the sign-in
  form. To-dos sort last in the Library. The Pack header only mentions buying
  when something is left to buy.
- **To-do timing.** Library items and trip entries carry `todo: 'early'`
  (weeks before: book, arrange, hold the mail) or `'day'` (the day you go).
  Older data is recognized by its category and the timing is guessed from the
  name. The Overview card splits "Weeks before" / "Day you leave"; the last
  sweep shows "Not done yet", "On the way out", "Still to pack". Trips 4–21
  days away with early to-dos left get a nudge on the Trips screen. Editing a
  to-do (in a trip or the Library) shows a "When" picker.
- **Growth prompts.** After making a crew trip with adults who aren't in the
  crew yet: "Pack together with Sam?" with a one-tap invite. "Enjoying
  PackTogether?" is asked once, after a post-trip review or a finished last
  sweep: Love it → share the app; Could be better → feedback form. Settings
  has "Send feedback" too.
- **Beta signals** (`telemetry.js`). Anonymous funnel events (trial start,
  trial carried over, sign-up, trip created, invite sent/joined, all packed,
  review done, enjoy yes/no), crash reports (message, stack, which tab) and
  feedback text, written to `events`, `errors` and `feedback`. No user ids,
  emails or list contents. The rules only accept those exact shapes and
  nobody can read them from the app; read them in the Firebase console.
  (Feedback changed in section 18.)
  privacy.html must mention this before the App Store review.
- **Update bar.** When a new version installs in the background, "A new
  version of PackTogether is ready. Refresh" appears; the app also checks for
  updates each time it comes back to the foreground.
- **Tests.** Every test now asserts (PASS/FAIL, exit code) through
  `tests/lib.js`. `tests/run-all.js` runs the suite and starts its own static
  servers; `--emulator` adds the account tests. GitHub Actions runs everything,
  emulator included, on each push. New: `beta-test.js`.
- **Housekeeping.** `prefs.js` lists every localStorage key; signing out
  forgets the person's game settings, dismissed tips and pending invite.
  `trip.js` is split into `trip.js` (core + Overview), `pack.js`,
  `itinerary.js` and `tripsheets.js`. The Firebase bundle drops the unused
  sign-in popup code (520 KB → 409 KB raw; about 5 KB less over the wire).
  Rules size-check trip entries, files and Library items.
- **Bug found by the tests.** Delete account (last member of a crew) could leave
  a fresh copy of the crew settings behind, people names included: the settings
  listener saw the doc disappear and treated it as a brand-new crew. It now
  stands down while the deletion runs.
- **Fix (v11c).** A booking saved without a date was invisible on Itinerary →
  Day by day (only the Reservations count changed). Undated bookings now show
  under "No date yet" with their booking icon.

## 13. Trip themes: DONE 2026-12-09

- **Five looks by trip type** (`themes.js`): Snow (ski), Sand (beach), Earth
  (camping, backpacking), Water (lake, boating) and Trailhead (everything else,
  the app's own look). Each sets the page colors and a light background pattern
  while a trip is open; the trip list and Settings stay Trailhead.
- **Header scene.** Light mode shows the place by day (sun, clouds), dark mode
  at night (moon, stars, glowing tent). Title, type and dates sit on the left on
  one line each; the art sits on the right.
- **Header gnome.** A small gnome dressed for the trip stands in the scene and
  switches to his winning pose when everything is packed. Hidden when games are
  hidden on this phone.
- **Shrinking header.** Scrolling turns the scene into a slim bar with the trip
  name, back and menu buttons, and the tabs below it.
- **Beach & Lake split** into "Beach" and "Lake & Boating", with a Water Gear
  category (dry bag, water shoes, boat rental). Existing crews are switched
  over once on load: settings, Library, templates and trips that had the old
  type get both new ones.
- **Fix (v12b).** Creating a trip could show "You don't have access to that":
  the trip opens before its save reaches the server, and the rules refuse its
  lists until then. The lists now retry for up to ~20 seconds before showing an
  error (`store.js` watch; `tests/race-test.js`).

## 14. Device profiles and the crew device list: DONE 2026-12-09

Decided with David: charge per crew, not per login. Sharing a login across
families means sharing everything (trips, Library, even Just me trips), so the
real limit to plan for is adult accounts per crew.

- **This device** (Settings): set a device to anyone on the crew's people list.
  Their list opens first and check-offs count for them (`myName()`). Set to a
  kid, it turns on Kid mode, points the gnome race at them and locks: no
  Library, New trip, Share, edit/delete trip or Settings, behind a 4-digit PIN
  (hashed, on the device). Forgot the PIN → sign out, which needs the password.
- **Devices** (Settings → crew): every signed-in device keeps a small doc in
  `households/{crew}/devices` (label, who it's set to, whose account, last day
  used). Remove one and it signs itself out next time it opens. Signing out
  removes the device. No rules change was needed.
- **Plan field**: each crew gets `plan: 'beta', maxAdults: 6` on its household
  doc. Shown in Settings ("1 of 6 adult accounts"), not enforced. When paid
  plans exist, the rules and app check it (needs a payment provider and server
  code; part of the pricing decision in group 4).
- **Edit every copy (v12d).** On Everyone, tapping an item several people have
  opened a person picker, so renaming, recategorizing or deleting it meant doing
  each copy. It now opens one Edit item sheet for all copies: name, category,
  timing, quantity, notes, and "Who needs it" chips that add or remove copies;
  Delete for everyone (with Undo); one person's copy is a link away.
- **Fix (v12e).** Only the item name opened that sheet; the space around the
  person chips did nothing, which is where a thumb lands. The whole row opens
  it now, except the chips (they still check off one person).
- **One edit sheet for every item (v12f).** Single items opened the old sheet
  with a one-person "For" picker, so turning Shared toothpaste into one each
  meant adding copies by hand. Every item now opens the same sheet with "Who
  needs it" chips (Shared → each person and back). It always gathers every copy
  of the item on the trip, even from a one-person view, so no duplicates. With
  one copy, Bag and Status are on the same sheet.

## 15. Fourth review (consumer + marketing): DONE 2026-12-09 (v13a)

David picked these from the fourth review. Positioning line: "Everyone's own
list, in one place, so nothing gets left behind." Cut what doesn't serve it.

1. **Remove the Overview hero card.** It repeats the trip type and dates now
   shown in the themed header. The countdown ("11 days to go") moves into the
   header meta line.
2. **Merge Itinerary and Notes & files into one "Plans" tab** (3 trip tabs:
   Overview, Pack, Plans). No data changes; old `#/trip/<id>/itinerary` and
   `/notes` links open Plans.
3. **Remove the Savage attitude.** Friendly and Heckle only; phones set to
   Savage switch to Heckle. Drop "Show more attitudes".
4. **Shorter Settings.** Travelers and Invite to crew at the top; Devices,
   This device and Games move to one "Family devices & games" screen.
5. **Review list after Create trip.** Keep the full list, but right after
   Create trip show a "Review list" screen to untick whole categories (and see
   per-person counts) before opening the trip. Fix starter notes that don't fit
   every trip type they're on (e.g. "Reservations & permits" on Ski).
6. **Pack: "All" label and search.** On Everyone, the big box on rows with
   several people gets a small "All" label; a search button sits next to Filter.
7. **Pack for home.** Trip menu item, plus an Overview card on the last day of
   the trip: clears checkmarks on personal and shared gear so everyone repacks
   for the trip back. To-dos and consumables (toiletries marked as used up) are
   left out.
8. **Share as text / Print** in the trip menu: plain text by person and
   category through the share sheet; Print opens a clean printable page.

Built as decided, with these details: the countdown sits on the trip-type line
("SKI · 11 DAYS TO GO"); Plans has Day by day / Bookings / Notes; "Pack for
home" replaces "Uncheck everything" in the menu and leaves to-dos and Food &
Water alone (trip gets `homeAt` so the card stops showing); a trip without
Shared/people still skips the review if its list is empty. Starter notes fixed:
Reservations & permits, Swimsuit, Sandals, Toothpaste, Sunscreen, Prescription
medications, pet bowls (existing Libraries keep their old notes). Also fixed:
the "Leaving tomorrow" card showed on every day of a trip; it now shows only the
day before and the day of departure. Test: `tests/fourth-test.js`.

## 16. Editable templates: DONE 2026-12-21 (v13g)

David couldn't change a template once saved ("Day Ski Trip"). Decided: build both.

- **Template editor.** Library → Templates → tap one opens `#/template/<id>`
  (`templates.js`): trip types and usual travelers (save as you tap), items by
  category showing who gets each, tap to edit (name, category, timing,
  quantity, notes, "Who needs it"), + to add, Delete with Undo, "Add from
  Library" (gives each item to the people its Library entry says), and
  ••• → Start a trip / Rename / Delete. Kid devices can't open it.
- **Update template from this trip.** Trips started from a template, or saved
  as one, keep `templateId`; their ••• menu shows "Update “<name>” template",
  which replaces the template's items (unchecked), bags, trip types and
  travelers with the trip's. Trips made before this don't know their template.
- Templates now keep to-do timing (`todo`). No rules change needed.
- Test: `tests/template-test.js`.

## 17. Templates by type, not by name: DONE 2026-12-21 (v13h)

A template made on a trip with one adult and one kid only worked for those two.
Template items now store `who` (each / adults / kids / pets / dogs / cats /
shared, or one name chosen on purpose), like Library items.

- Travelers are no longer saved on a template; New trip ticks the whole crew.
- Saving a trip as a template: the type comes from the Library when it matches
  who had the item, else from who had it (everyone / all adults / all kids...).
  Anything unclear is listed in "Check these" with a guess before saving.
- Only shared bags are kept, not "Sam's bag".
- "Update template from this trip" keeps items whose type of traveler wasn't
  on the trip, so an adults-only trip can't wipe the kids' items.
- Old templates (no `typed: 1`) convert the first time they're opened or picked
  in New trip. Guesses stay marked (`check`, `had`) until checked.
- Test: `tests/template-test.js`.

## 18. Feedback button and inbox: BUILT 2026-12-23 (v13j)

- **Button.** A speech bubble in the top bar of every screen; sign-in and crew
  setup, which have no top bar, get a "Send feedback" link. Hidden on kid
  devices, which also no longer get "Enjoying PackTogether?". Pop-up forms
  don't have their own button.
- **Form.** Sends the text plus the screen's name (never a trip id), device type
  and app version. It says "sent" only when the server has the message;
  otherwise the text stays with "Couldn't send". Trying again can't double it.
- **Inbox** (`inbox.js`). Settings → Feedback inbox: New, To work on,
  Disregarded, Done. Nothing is deleted. Only the emails in `isDev()` in the
  published rules can read or sort it (David's only, for now). It shows only what
  the server just sent, never the device's saved copy (`getLive` in store.js).
- **Rules changed:** publish before merging. Messages from older copies of the
  app are still accepted.
- Test: `tests/feedback-test.js` (emulator).

## 19. A person's list includes Shared: BUILT 2026-12-24 (v13k)

- From feedback: "Everyone should include shared as well". Everyone already did, but
  picking one name from there showed only that person's own items.
- Now a name on the Pack tab, or a person's bar on the Overview, shows their items plus
  Shared, like "My list". Tap Shared to turn it off.
- A new item added from someone else's list still starts out as theirs.
- On a trip with no Shared items, turning a name off goes back to Everyone (v13r).
- Test: `tests/pack-test.js`.

## 20. Packed items tuck away: BUILT 2026-12-24 (v13o)

- From feedback. On the Pack tab, checked-off items move into a closed "Packed · 3" row
  at the end of their section (category, person or bag). Tap it to see or uncheck them.
- A row for several people stays out until everyone's is packed.
- Search and the Packed filter show packed items right in the list.
- An opened section stays open until the app is closed; nothing is saved to the trip.
- **Actions for shown items** leaves tucked items alone, and says so before deleting.
  Only "not packed" reaches them. Deleting from one person's list warns about Shared items.
- Test: `tests/tuck-test.js`.

## 21. More fun in Kid mode: BUILT 2026-12-24 (v13m)

- Each check-off now plays one of five short shows with sound, on top of the
  stickers: fireworks, a dancing gnome in the trip's outfit, balloons, a gnome
  parade or confetti. They're shuffled, so none plays twice in a row.
- Shows never block a tap, and a new check-off replaces the last show.
- "Mia is PACKED!" now plays at 100% with no game or a Gnome race too. It used
  to need a Crew race, although Settings promised it for Kid mode.
- With the phone's Reduce Motion setting on, the gnome just appears, holding still.
- Code: `kidfun.js`. Test: `tests/kid-test.js`.

## 22. Help text and privacy draft caught up: DONE 2026-12-24 (v13n)

- `SETUP.md` and the in-app guide use today's names: Plans (Day by day, Bookings,
  Notes), Devices & games, Advanced. The guide explains setting up a kid's device.
- Crash reports have emails, ids and quoted data removed before they're sent (`scrub`).
- `privacy.html` (still a draft, still unlinked) now covers the beta counts, crash
  reports, what's sent with feedback, the crew's device list, trying it without an
  account, and that the team running the database could open stored data.
- **Fix found on the way:** deleting an account in a crew that carries on left the
  person's phones, with their name, on the crew's device list. They're removed now.
  Test: `tests/delete-test.js` (emulator).

## 23. Store screenshots retaken: DONE 2026-12-24 (v13p)

- All five in `docs/store/` show today's app: three trip tabs, the ski header, tucked-away
  packed items and the dancing gnome. The kids caption now reads "Big check boxes, a
  surprise for every item and a party at 100%."
- `tests/store-shots.js` lines each card up below the trip header, so nothing is cut off.

## 24. Landing page: LIVE 2026-12-25

The page introducing PackTogether is online at `/about.html`, with wording David
approved. Nothing in the app links to it yet.

## 25. Five more starter lists: DONE 2026-12-25 (v13s)

David picked these from eight ideas (left out: Tournament Day, Cruise, Visiting Family).

- **Day Hike, Theme Park, Beach Day:** one day out, so nothing for staying overnight.
- **Flying:** only what a flight adds, to pick along with another type (Beach + Flying).
- **Cabin:** a full list for a cabin or any vacation rental, with kitchen supplies.
- General Travel's icon is now a suitcase; Flying has the plane.
- **Crews that already have a Library** get them from Settings → Advanced → **Load starter
  lists**. It now also puts the new types on items the crew already has (Water bottle
  gets Day Hike). Types on the crew's
  list aren't touched; a type it had removed comes back with its items.
- Code: `starter-data.js`, `loadStarter()` in `app.js`. Test: `tests/lists-test.js`.
- The landing page (`about.html`) names all 11 trip types (v13t).

## 26. Seven fixes from the user review: BUILT 2026-12-25 (v13u)

The app was tried as a parent with three kids, a solo traveler, a group of friends, a
partner, a kid on their own phone and a pet owner. David approved fixing these:

- **Friends get a trip-only invite.** The prompt after New trip used to invite people to the
  whole crew, which hid their own trips. Crew invites stay in Settings, which now has
  **Leave crew** for anyone who joined someone else's.
- **"Which traveler are you?"** on joining a trip or crew, so Samantha gets Sam's list.
  Whoever already has a list keeps it: joining no longer adds every item twice.
- **Typing isn't lost** when live data redraws "Who travels with you?" or Settings.
- **Dates are local**: a trip ending today isn't under Past trips in the evening.
- **Kid devices** can't edit or delete items or bags; tapping a row checks it off.
- **The Pack list starts higher**: slim header, and Search and Filter moved up beside the
  count, which leaves the whole row for people.
- **From the code review:** joining adds no Shared items the organizer left out; two people
  joining at once both get on; ••• → **Which traveler are you?** links someone who skipped it;
  Edit trip, the post-trip review and Pack for home are closed on kid devices.
- No rules change. Tests: `crew-test.js`, `join-test.js` (emulator), `daily-test.js`.

## 27. Less on screen: BUILT 2026-12-25 (v13v)

David approved this pruning after the user review (the feedback button stays on trip screens):

- **Gnome race removed**, with its speeds and gnome collection. The Crew race, Kid mode and
  the walking gnome stay. Trips and phones still set to it show no game.
- **••• menu:** down from 11 choices to 7. Bags and Refresh list are in Edit trip details; print and
  text are one choice; updating a template is under Save as template. Pack for home shows
  from the day before the trip ends (always on trips without dates).
- **Progress shows once** on the Overview (the gnome's strip) and once on Pack (the count).
- **Empty or outdated Overview cards are hidden:** weather without a destination, Up next without
  plans; directions, weather, to-dos and plans once the trip is over (a booking or plan
  still ahead, like the flight home, keeps them).
- **Trips for one** have no person buttons, "Shared" labels or grouping by person. (A pet counts
  as a second traveler.)
- The header's sun and moon moved left, clear of the feedback and share buttons.
- **Also fixed: stuck on "Loading your lists…"** when opening the app again after signing up, or
  after leaving a crew. A safety net: seen only on a worn-out test emulator, never reported by
  a person (`tests/signup-test.js`).
- Test: `tests/simple-test.js` (replaces `gnome-test.js`).

## 28. Beta share text: BUILT 2026-12-25 (v13w)

- **Share PackTogether** and both kinds of invite now say it's a beta and ask people to tap the
  speech bubble often. All of it is in `share.js`; `BETA = false` switches to the release wording.
- **Share PackTogether** is in Settings too (it only came up once, after "Love it"), and links
  to the landing page.
- **Fixed:** the crew invite from Settings started with "[object PointerEvent]".
- In a browser without a share sheet (some computers), the message is copied along with the link.
- Test: `tests/beta-test.js` (emulator).

## 29. Smoother first run: BUILT 2026-12-26 (v13x)

Five fixes from the usability look before the beta, which David asked for:

- **New people start on Create account.** Phones that have had an account, and the Home Screen
  app, start on Sign in.
- **iPhone trials:** no "Get the app" card, and the install steps ask for an account first,
  because the Home Screen app can't see lists made in Safari.
- **Friends with a trip invite go straight to the trip**, without "Who travels with you?".
- **"Invite people"** is the name everywhere for inviting someone to a trip.
- **Feedback has an optional name.** It's added to the end of the message, so no rules change.
- Tests: `signup-test.js`, `trial-test.js`, `join-test.js`, `feedback-test.js` (emulator).
