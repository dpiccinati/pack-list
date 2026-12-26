# PackTogether tests

Browser tests that drive the app on an emulated iPhone 13 (Playwright + Chromium).
Each test prints `PASS`/`FAIL` lines, ends with `ALL PASS` or `N FAILED`, and
exits 1 on any failure. Screenshots go to `tests/out/` (not committed).
GitHub Actions runs the whole suite on every push (`.github/workflows/tests.yml`).

## One-time setup (Windows, macOS or Linux)

1. Install **Node.js** (LTS).
2. For the account tests only: install a **Java JDK** (21 is a safe choice; the
   Firebase emulator needs Java).
3. In this `tests` folder:
   ```
   npm install
   npx playwright install chromium
   ```

## Run everything

From the `tests` folder:

```
node run-all.js              # demo-mode tests, no Firebase needed
node run-all.js --emulator   # plus the account tests (start the emulator first, below)
node run-all.js wx pack      # just the tests whose names contain "wx" or "pack"
```

`run-all.js` always tests the folder it's in. It starts its own two servers on free
ports (the app as is, and in demo mode) and ignores any already running. The first
line it prints is the folder being tested.

The easiest way to run one test is `node run-all.js guide`. To run a file directly, e.g.
`node guide-test.js`, start the servers yourself first, from this folder; it tests
whatever is on these ports:
```
node serve.js .. 8124
node serve.js .. 8125 demo
```

### Demo-mode tests (no Firebase needed)

| Test | Checks |
|---|---|
| `guide-test.js` | How-to guide card, ? button, Settings entry; crash reports are scrubbed |
| `install-test.js` | "Get the app" card and iPhone/Android steps |
| `pack-test.js` | My list first, merged rows, filters, group by person |
| `simple-test.js` | Progress once per tab, no empty cards, short ••• menu, solo trips, leftovers of the old Gnome race |
| `daily-test.js` | A trip stays current through its last evening, kid devices can't edit items, the Pack list starts high |
| `tuck-test.js` | Packed items tuck away in each section, open, uncheck |
| `features-test.js` | Per-day quantities, calendar file, reminders, copy from a past trip |
| `wx-test.js` | Weather packing tips: add once, dismiss |
| `family-test.js` | Crew race scoring, claims, kid mode |
| `kid-test.js` | Kid mode: a different show per check-off, the 100% celebration, Reduce Motion |
| `addr-test.js`, `fix-test-b.js` | Tappable addresses / directions, chip filters, booking links |
| `backup-test.js` | Backup export (download and share sheet) |
| `caticon-test.js` | Category icon picker |
| `sweep-test.js` | Before You Leave to-dos (weeks before / day you leave), last sweep, early nudge |
| `lists-test.js` | Day Hike, Theme Park, Beach Day, Flying and Cabin lists; Load starter lists for an older crew |
| `review-test.js` | Post-trip review, then "Enjoying PackTogether?" |
| `store-shots.js` | Not a test: makes the App Store screenshots in `docs/store/` |

### Account tests (Firebase emulator)

These use fake accounts on a local emulator; they never touch the real database.

1. Start the emulator (leave it running), from `tests/emulator`:
   ```
   node prepare-rules.js
   npx -y firebase-tools@13 emulators:start --only auth,firestore --project demo-pack
   ```
   `prepare-rules.js` copies `../../firestore.rules` and swaps the placeholder
   emails for the test accounts.
   Restart it if account tests start failing for no clear reason: after a few hours of heavy use
   it stops passing on some live updates (`device`, `signup` and `crew` failed that way).
2. `node run-all.js --emulator` loads this folder's `firestore.rules` into the emulator,
   so it doesn't matter which folder started it, and reseeds the data before each
   account test. To run a file by hand (`tour.js`, for example), start the app server
   (above), then `node emulator/seed.js`, then `node tour.js`. By hand, the emulator
   uses whichever rules were loaded last.

| Test | Checks |
|---|---|
| `share-test.js` | Crew sharing, a trip shared with another crew, privacy probes |
| `crew-test.js` | Trip-only invites, no doubled lists, which traveler you are, leaving a crew, typing survives redraws |
| `signup-test.js` | Signing up, then opening the app again: no endless loading screen |
| `join-test.js` | Two people joining at once, no Shared items brought along, linking yourself later, leaving a crew offline |
| `justme-test.js` | "Just me" trips and the rules that protect them |
| `delete-test.js` | Delete account (last member vs. not) |
| `trial-test.js` | "Try it first" and bringing the trial into a new account |
| `beta-test.js` | Funnel events, error reports, feedback, invite prompt, rules size checks |
| `feedback-test.js` | Feedback button on every screen, failed sends, the inbox and who can open it |
| `tour.js` | Not a test: walks a new user through every screen and screenshots it |
