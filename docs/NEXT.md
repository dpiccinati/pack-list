# What's next

Unfinished work as of 2026-12-24, from `docs/PLAN.md`, a check of the app,
David's requests and the in-app feedback inbox.
Each item should fit in one chat. Remove an item when it's done.

## Waiting on David

| # | Subproject | Done looks like | Waiting on |
|---|---|---|---|
| 6 | **Store keywords** | David has approved the keyword list drafted in `docs/store-keywords.md`. | David's OK |
| 7 | **Landing page** | A page introducing PackTogether is live, with wording David approved. The draft is `about.html` on the `landing-and-keywords` branch; merging its pull request puts it online. | David's OK on the wording |
| 9 | **Check the published rules** | The rules in the Firebase console match `firestore.rules` (apart from the emails). (Feedback reaches the inbox: confirmed 2026-12-24.) | David, in the console |
| 10 | **Trademark search** | David has searched USPTO for "PackTogether" and confirmed or changed the name. | David |
| 11 | **Pricing plan** | The price, what's free and the adult limit per crew are written down. | David's decisions |

## Later (waiting on other work)

| # | Subproject | Done looks like | Waiting on |
|---|---|---|---|
| 12 | **Run the beta** | Testers outside David's crew have used the app on a real trip and their feedback is collected. | 9 |
| 13 | **Act on beta results** | Game modes and weather-tip thresholds are kept, changed or cut based on feedback. | 12 |
| 14 | **Native wrapper** | The app runs on an iPhone as a Capacitor build from Xcode. | A Mac, 12 |
| 15 | **Push reminders** | A packing reminder reaches a phone while the app is closed. | David's OK on any Firebase cost, 12; may be easier after 14 |
| 16 | **Sign in with Apple / Google** | A new user can sign up with either one. | A Mac, an Apple developer account, 12 |
| 17 | **Paid plans** | A crew can pay, and the app and rules enforce its plan. | 11, a payment provider |
| 18 | **Publish the privacy policy** | David has approved it, it has a real contact address, and the login screen and Settings link to it. The draft was brought up to date 2026-12-24. | David (new email address, review) |
| 19 | **App Store submission** | PackTogether is submitted with its listing, screenshots and privacy policy. | A Mac, 6, 10, 14, 18 |
