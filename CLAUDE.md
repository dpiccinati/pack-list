# PackTogether

A packing-list web app. One person makes a packing list, then shares it with the
others on the trip: usually family, but also friends.

**Read `docs/HANDOFF.md` before starting any work.**

## Where to work

Edit only this folder (`Claude Codes\Pack List`). The Google Drive copy is old:
don't edit it or copy from it.

## Finishing a change

Each subproject gets its own branch. Small docs-only edits can go straight to `main`.

1. Run the tests from `tests/`: `node run-all.js` (add `--emulator` for account,
   sharing or rules changes; setup is in `tests/README.md`).
2. Bump `VERSION` in `sw.js`. Add any new app file to `SHELL` there.
3. Update the docs the change affects (`docs/HANDOFF.md`, `docs/PLAN.md`).
4. Commit, push the branch, and give David the link to open a pull request.
5. Never merge it yourself. A separate fresh chat reviews it, and David merges.
   Merging to `main` puts the change live on GitHub Pages.

## How David likes to work

- Text people see in the app says "crew", not "family".
- Once a plan is approved, work through it without asking before each section.
- Only David publishes Firebase rules. If `firestore.rules` changes, say so, and
  wait for David to publish before pushing code that depends on the new rules.

## Privacy

This repo is public. Never include real emails or family details in code, docs,
tests, screenshots or commit messages. Use placeholders like `you@example.com`.
