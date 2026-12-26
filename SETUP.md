# PackTogether: setup guide

PackTogether is a shared packing list and trip planner that installs on a phone's
Home Screen (a web app, or PWA). It runs in two modes:

- **Demo mode:** when `firebase-config.js` holds `null`. Everything is saved on
  that one device. Good for trying the design.
- **Shared mode:** people create accounts, join a crew, and every phone updates
  live. It keeps working with no signal and syncs when you're back online.

Shared mode needs a free Google Firebase project and somewhere to host the files
(GitHub Pages works). Plan on 20 to 30 minutes the first time. Firebase renames
buttons now and then, so a label may differ slightly from what's written here.

---

## 1. Create the Firebase project

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Create a project** (or **Add project**), name it (for example
   `pack-list`), turn Google Analytics off, and click **Create**.

## 2. Turn on email sign-in

1. Open **Build → Authentication** and click **Get started**.
2. Under **Sign-in method**, switch on **Email/Password** and click **Save**.

People create their own accounts in the app, so you don't add users here.

## 3. Create the database and publish the rules

1. Open **Build → Firestore Database** → **Create database**. Pick a location
   near you (it can't be changed later) and **Start in production mode**.
2. Open the **Rules** tab, delete what's there and paste in all of
   `firestore.rules` from this folder.
3. Two placeholder emails, `you@example.com` and `regan@example.com`, may claim
   the original crew's data (`households/family`, from before crews existed).
   Replace them with the two sign-in emails that should own that data, in
   lowercase. On a brand-new project you can leave them as they are.
4. Near the end, `isDev()` lists who can open the Feedback inbox. Replace its
   `you@example.com` with your own sign-in email, in lowercase. Add someone
   else only after they've created their PackTogether account.
5. Click **Publish**.

**Important:** the real emails live only in the Firebase console. The repo is
public, so keep the placeholders in `firestore.rules`. Whenever the rules
change, paste the new file into the console, put the emails back in, and
publish **before** pushing app code that depends on the change.

## 4. Connect the app to Firebase

1. Click the gear next to **Project Overview** → **Project settings**.
2. Under **Your apps**, click the web icon `</>`, give it a nickname and click
   **Register app** (leave Firebase Hosting unchecked).
3. Copy the `firebaseConfig = { ... }` object and paste it into
   `firebase-config.js` in place of `null`.

This config isn't a secret; it's normal for it to be visible in a web page.
Sign-in plus the security rules are what protect the data.

## 5. Put the app online (GitHub Pages)

1. Push this folder to a GitHub repository.
2. In the repository, open **Settings → Pages**, choose the `main` branch and
   `/ (root)`, and save. The site appears at
   `https://YOUR-USERNAME.github.io/REPO-NAME/` after a minute or two.
3. In Firebase, open **Authentication → Settings → Authorized domains** and add
   `YOUR-USERNAME.github.io`.

## 6. Install it on a phone

- **iPhone:** open the site in Safari → **Share** → **Add to Home Screen**.
- **Android:** open it in Chrome → menu → **Install app** (or **Add to Home screen**).

The app has a built-in guide for this too: Settings → **How to install on a phone**.

---

## Crews, invites and shared trips

- **Create account:** a new person gets their own crew automatically, picks who
  travels with them, and gets the starter Library (173 items). Someone who came
  from a trip invite goes straight to the trip instead, and can add the people
  they travel with in Settings → Travelers.
- **Invite to crew:** Settings → your crew card → **Invite to crew**. The
  person opens the link, creates an account and joins your crew. A crew shares
  one Library, templates, travelers and trips.
- **Invite friends or another crew to one trip:** open the trip → people icon →
  **Send invite link**. When they join, they choose which of their travelers are
  coming, and those travelers' items come from *their* Library. Both crews see
  and edit the whole trip; nothing else is shared.
- **Just me trips** are visible only to the person who made them, until they
  invite someone.
- If a link opens in the browser instead of the installed app, copy it and use
  **Got an invite? Paste the link** at the bottom of the Trips screen.
- Invite links don't expire; anyone with one can join. Send them only to
  people you mean to.
- The trip's owner can delete it; others can **Leave this trip** from the ⋯ menu.
- **Delete account:** Settings → **Advanced** → **Delete account** (type DELETE
  and re-enter the password). See `privacy.html` for exactly what it removes.

## What's in a trip

- **Overview:** countdown, weather (with packing tips for rain, cold, heat and
  snow), packing progress, what's next and pinned notes.
- **Pack:** the checklist. Opens on your own list. The magnifying glass
  searches; **Filter** narrows by category or status and groups by category,
  person or bag.
- **Plans:** three views. **Day by day** is the schedule, **Bookings** holds
  flights, lodging, rentals and more (with confirmations and attachments), and
  **Notes** holds door codes, Wi-Fi and other details, plus files.
- **⋯ menu:** edit (bags and Refresh list from Library are in there), share,
  game, Save as template (or update the one the trip came from), **Add to
  calendar** (an .ics file with two packing reminders), print or send the list,
  **Pack for home** near the end of the trip (unchecks the list so everyone
  repacks), delete or leave.

## Settings

- **Travelers:** the people and pets you pack for.
- **Your crew:** who's in it, **Invite to crew** and rename.
- **Devices & games:** who uses this device (set it to a kid and a PIN locks the
  grown-up settings), every device signed in to the crew, Kid mode, the default
  game and the gnome's attitude.
- **Feedback inbox:** only for the emails listed in `isDev()` in the rules.
- **Your account:** your name, the guide, install help, feedback and sign out.
- **Advanced:** categories, trip types, starter lists, backups and Delete account.

## Good to know

Weather comes from Open-Meteo (no account or key). A forecast for the trip
dates appears about two weeks before the trip.

Attachments are stored in Firestore, so Firebase Storage (which needs the paid
Blaze plan) isn't required. Photos are shrunk automatically; PDFs can be up to
about 700 KB.

## Updating the app

Change the files, bump `VERSION` in `sw.js` (for example `pack-list-v13z`), and
push. Phones pick up the new version the next time the app opens, or the time
after that. If the change touches `firestore.rules`, publish the rules first
(step 3).

## Tests

The tests use Playwright and live in `tests/`. Run `npm install` there once.
`node run-all.js` runs the demo-mode tests and starts the servers it needs; see
`tests/README.md` for the rest.

- **Demo-mode tests** need no Firebase. Run one with `node run-all.js <name>`
  from `tests/`, e.g. `node run-all.js pack`.
- **Emulator tests** cover accounts, crews, sharing and rules. `tour.js` isn't a
  test: it takes screenshots of every screen (`node tour.js dark` for dark
  mode). They need Java and the Firebase emulator:

  ```
  cd tests/emulator
  node prepare-rules.js        # copies firestore.rules with test emails
  npx firebase-tools@13 emulators:start --only auth,firestore --project demo-pack
  ```

  Then, in another terminal, run `node run-all.js --emulator` from `tests/`. It
  loads the rules and resets the fake data for you. For `tour.js`, see
  `tests/README.md`.

`vendor/firebase.js` is the Firebase 10.14.1 SDK bundled with esbuild (app,
auth and firestore, only the functions the app imports). To add a function,
rebuild it with the export added.

## Cost

As far as I know, Firebase's free Spark plan comfortably covers a few families,
and GitHub Pages is free for public repositories. Check Firebase's pricing page
for current limits. Open-Meteo's free tier is for non-commercial use; an App
Store release would need their commercial plan or another weather provider.
