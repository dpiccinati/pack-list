# PackTogether tests

Browser tests that drive the app on an emulated iPhone 13 (Playwright + Chromium).
Each script prints what it saw and ends with `errors []` when nothing broke.
Screenshots go to `tests/out/` (not committed).

## One-time setup (Windows, macOS or Linux)

1. Install **Node.js** (LTS) and **Python 3** (or use any static file server).
2. For the sharing tests only: install a **Java JDK** (21 is a safe choice; the
   Firebase emulator needs Java).
3. In this `tests` folder:
   ```
   npm install
   npx playwright install chromium
   ```

## Every time

1. Serve the app from the repo root on port 8124 (leave it running):
   ```
   python -m http.server 8124
   ```
2. Run a test from the `tests` folder, e.g. `node guide-test.js`.

### Demo-mode tests (no Firebase needed)

| Test | Checks |
|---|---|
| `guide-test.js` | How-to guide card, ? button, Settings entry |
| `install-test.js` | "Get the app" card and iPhone/Android steps |
| `family-test.js` | Family race scoring, claims, kid mode, medals |
| `gnome-test.js` | Packing gnome race and quips |
| `addr-test.js`, `fix-test-b.js` | Tappable addresses / directions, chip filters |
| `backup-test.js` | Backup export (download and share sheet) |
| `caticon-test.js` | Category icon picker |
| `sweep-test.js` | Before You Leave to-dos on the Overview, departure-day last sweep |
| `review-test.js` | Post-trip review: wishes go into the Library, unused items leave the trip type |
| `store-shots.js` | Not a test: makes the App Store screenshots in `docs/store/` |

### Sharing tests (Firebase emulator)

These use fake accounts on a local emulator; they never touch the real database.

1. Start the emulator (leave it running), from `tests/emulator`:
   ```
   node prepare-rules.js
   npx -y firebase-tools@13 emulators:start --only auth,firestore --project demo-pack
   ```
   `prepare-rules.js` copies `../../firestore.rules` and swaps the placeholder
   emails for the test accounts. Rerun it (and restart the emulator) after
   changing the rules: the emulator's hot reload was unreliable in testing.
2. Before **each** run, reset and seed the data: `node emulator/seed.js`
3. Run `node share-test.js` (family sharing, another family, privacy probes)
   or `node justme-test.js` ("Just me" trips and the rules that protect them).
   `delete-test.js` checks Delete account; `trial-test.js` checks "Try it first" and bringing the trial into a new account.
   `tour.js` walks a brand-new user through every screen and screenshots it.
