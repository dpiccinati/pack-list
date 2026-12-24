# What's next

Unfinished work as of 2026-12-23, from `docs/PLAN.md`, a check of the app
and David's requests.
Each item should fit in one chat. Remove an item when it's done.

## Start today

| # | Subproject | Done looks like |
|---|---|---|
| 1 | **Feedback button** | Testers can easily send feedback from any screen, and the development team has one easy place to read it and mark each item to work on or disregard. |
| 2 | **Test the right folder** (small) | `run-all.js` always tests the folder it's run from. Today it reuses whatever is already running on ports 8124 and 8125, so it can test the wrong copy of the app. |
| 3 | **Correct the privacy draft** | `privacy.html` describes the beta signals and device list, and no longer says the app has no analytics; it stays unlinked. |
| 4 | **Retake the store screenshots** | All five pictures in `docs/store/` show the current app (three trip tabs, themed header). |
| 5 | **Catch up the help text** | `SETUP.md` and the in-app guide match the current tabs and Settings names. |
| 6 | **Store keywords** | David has approved a keyword list for the App Store listing, saved in `docs/`. |
| 7 | **Landing page** | A page introducing PackTogether is live, with wording David approved. |
| 8 | **More fun for kids** | In Kid mode, checking off an item sets off something playful, like fireworks or a little gnome dance, beyond today's stickers and sound. |

## Waiting on David

| # | Subproject | Done looks like | Waiting on |
|---|---|---|---|
| 9 | **Check the published rules** | The rules in the Firebase console match `firestore.rules` (apart from the two emails), and a test feedback message arrives. | David, in the console |
| 10 | **Trademark search** | David has searched USPTO for "PackTogether" and confirmed or changed the name. | David |
| 11 | **Pricing plan** | The price, what's free and the adult limit per crew are written down. | David's decisions |

## Later (waiting on other work)

| # | Subproject | Done looks like | Waiting on |
|---|---|---|---|
| 12 | **Run the beta** | Testers outside David's crew have used the app on a real trip and their feedback is collected. | 1, 9 |
| 13 | **Act on beta results** | Game modes and weather-tip thresholds are kept, changed or cut based on feedback. | 12 |
| 14 | **Native wrapper** | The app runs on an iPhone as a Capacitor build from Xcode. | A Mac, 12 |
| 15 | **Push reminders** | A packing reminder reaches a phone while the app is closed. | David's OK on any Firebase cost, 12; may be easier after 14 |
| 16 | **Sign in with Apple / Google** | A new user can sign up with either one. | A Mac, an Apple developer account, 12 |
| 17 | **Paid plans** | A crew can pay, and the app and rules enforce its plan. | 11, a payment provider |
| 18 | **Publish the privacy policy** | David has approved it, it has a real contact address, and the login screen and Settings link to it. | David (new email address, review), 3 |
| 19 | **App Store submission** | PackTogether is submitted with its listing, screenshots and privacy policy. | A Mac, 4, 6, 10, 14, 18 |
