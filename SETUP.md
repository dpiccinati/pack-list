# PackTogether: setup guide

PackTogether is a shared packing checklist that installs on your iPhone home screen. It does two things:

- **Demo mode** (how it ships). Lists are saved on one device only. Use this to try the design.
- **Shared mode.** You and Regan sign in, and both phones update live. It also works with no signal at the mountain or campsite and syncs when you're back online.

Shared mode needs a free Google Firebase project and somewhere to host the files. Plan on about 20 to 30 minutes the first time. Firebase's screens change from time to time, so a button may not be named exactly as written here.

---

## 1. Create the Firebase project

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Create a project** (it may say **Add project**). Name it something like `pack-list`. You can turn Google Analytics off. Click **Create**.

## 2. Turn on email sign-in and create both accounts

1. In the left menu, open **Build → Authentication**, then click **Get started**.
2. Under **Sign-in method**, choose **Email/Password**, switch it on and click **Save**.
3. Open the **Users** tab and click **Add user**. Add yourself (email and password), then add Regan the same way.

The app only lets you sign in. It doesn't let anyone create a new account, so these two users are the only accounts.

## 3. Create the database and lock it to your family

1. In the left menu, open **Build → Firestore Database** and click **Create database**.
2. Pick a location near you, such as `us-central` or `us-east`. You can't change this later.
3. Choose **Start in production mode** and click **Create**.
4. Open the **Rules** tab. Delete what's there and paste in the contents of `firestore.rules` from this folder.
5. Replace `you@example.com` and `regan@example.com` with your two sign-in emails, in lowercase. Click **Publish**.

## 4. Connect the app to Firebase

1. Click the gear icon next to **Project Overview**, then **Project settings**.
2. Under **Your apps**, click the web icon `</>`. Give it a nickname such as `pack-list-web` and click **Register app**. Leave Firebase Hosting unchecked here.
3. Firebase shows a block of code containing `const firebaseConfig = { ... }`. Copy only the part between the braces, braces included.
4. Open `firebase-config.js` in this folder and replace `null` with what you copied, so it reads:

```js
export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "pack-list-xxxx.firebaseapp.com",
  projectId: "pack-list-xxxx",
  storageBucket: "pack-list-xxxx.appspot.com",
  messagingSenderId: "...",
  appId: "..."
};
```

This config isn't a password. It's normal for it to be visible on the web page. What protects your data is the sign-in plus the rules from step 3.

## 5. Put the app online

The app must be served over `https://` before an iPhone will install it. Pick one of these options.

### Option A: GitHub Pages (no terminal needed)
1. Create a free account at https://github.com.
2. Click **New repository**, name it `pack-list`, set it to **Public** and click **Create**.
3. Click **uploading an existing file**. Drag in everything in this folder, including the `icons` folder, then click **Commit changes**.
4. Go to **Settings → Pages**. Under **Branch**, choose `main` and `/ (root)`, then click **Save**.
5. After a minute or two, the site is live at `https://YOUR-USERNAME.github.io/pack-list/`.

### Option B: Firebase Hosting (uses the Mac's Terminal)
1. Install Node.js from https://nodejs.org (the LTS version).
2. In Terminal, run `npm install -g firebase-tools`, then `firebase login`.
3. `cd` into this folder, then run `firebase use --add` and pick your project.
4. Run `firebase deploy --only hosting`. It prints your address, something like `https://pack-list-xxxx.web.app`.

After either option, go back to **Authentication → Settings → Authorized domains** in Firebase and add your site's domain, such as `your-username.github.io`. Email sign-in may work without this step, but adding it avoids problems later.

## 6. Install it on both iPhones

1. Open your site's address in **Safari**. Other browsers on iPhone may not offer this option.
2. Tap the **Share** button, then **Add to Home Screen**, then **Add**.
3. Open **PackTogether** from the home screen and sign in. Enter your name the first time so packed items show who packed them.
4. On the first phone, go to **Trips** and tap **Load starter lists**. Do this on one phone only.

---

## Everyday use

- **New trip.** Pick the trip types and who's going. The list builds itself from the Library. Items set to "Each traveler" get one copy per person, and "Shared" items get one for the group.
- **Check off an item.** Tap the circle. It records who packed it.
- **Open or edit an item.** Tap its name to change the person, quantity, notes or status, or to delete it.
- **To buy.** Set an item's status to To buy and it works like a grocery list. Tap the yellow "To buy" tag once you've bought it.
- **Filter.** Use the chip rows to filter by person, category or status. Switch between grouping by category and grouping by person.
- **⋯ menu on a trip.** Save the trip as a template, add Library items that are missing, uncheck everything, or delete the trip.
- **Library.** Your master list. Edits here affect future trips only, never existing ones.
- **Settings.** Add or remove people, categories and trip types. You can also export a backup or import one, which is how you'd move demo-mode data into shared mode.

## Trip details: bookings, plans, notes and files

Each trip has five tabs:
- **Overview:** countdown, weather, packing progress for each person, what's next and pinned notes.
- **Pack:** the checklist. Group it by category, person or bag. The bag button sets up bags, and ⋯ moves every item currently shown into a bag in one step.
- **Plan:** a day-by-day timeline. Booking times show up there automatically.
- **Bookings:** flights, lodging, cars, lift tickets, lessons and restaurants. Each one can hold a confirmation number, address, phone, website, notes and attachments.
- **Notes:** door codes, Wi-Fi details and other key info, plus a Files section.

**Weather** comes from Open-Meteo. It needs no account or key. To get it, give the trip a destination and tap **Find** to choose the exact place. A forecast for your trip dates only appears within about 16 days of the trip.

**Attachments** are saved in Firestore along with everything else, so they don't need Firebase Storage. As far as I know, Firebase now requires the paid Blaze plan for Storage. The trade-off is a size limit: photos are shrunk automatically, and PDFs can be up to about 700 KB. For a larger PDF, attach a screenshot instead. In demo mode, attachments use the browser's small local storage, so add only a few.

## Updating the app later

Change the files, bump `VERSION` in `sw.js` (for example to `pack-list-v3`), and upload or deploy again. The phones pick up the new version the next time the app opens, or the time after that.

## Cost

As far as I know, Firebase's free Spark plan covers a family checklist with room to spare. Its daily limits on database reads and writes are far above what two people packing will use. GitHub Pages is free for public repositories. Check Firebase's pricing page if you ever want to confirm the current limits.

## Accounts, family groups and shared trips

- **Create account** on the sign-in screen, then **Start a family group**. Each
  family has its own private Library, templates, travelers and trips.
- **Add your partner:** Settings → your family card → **Invite to family**.
  Text them the link. They open it, create an account, and land in your family.
- **Share a trip with another family:** open the trip and tap the people icon
  (top right) → **Send invite link**. When they join, they pick who from their
  family is coming and those travelers' items come from *their* Library. Both
  families see and edit the whole trip (checklist, plan, bookings, notes, files).
  Nothing else of yours is visible to them.
- Links open in Safari. If you use the home-screen app, copy the link and use
  **Join with an invite link** at the bottom of the Trips screen.
- The organizer can delete a shared trip; other families can **Leave this trip**
  from the ⋯ menu.
- Invite links don't expire. Anyone with one can join, so only send them to people you mean to.

**Rules:** `firestore.rules` enforces all of this. Your original family data is
claimed automatically by the two emails listed in the rules file.
