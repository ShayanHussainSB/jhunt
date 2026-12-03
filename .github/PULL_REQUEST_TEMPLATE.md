## What this changes

<!-- One or two sentences. Link the issue it closes: "Closes #12". -->

## Why

<!-- The problem it solves, for the person using Jhunt. -->

## How it was checked

<!-- The test you added, and what you tried by hand. If you touched the page, add a screenshot taken on the demo data (npm run demo), never on your own. -->

## Checklist

- [ ] `npm test` passes, and the change has a test that fails without it
- [ ] No personal details in any file, test, screenshot or commit message
- [ ] Only `store/` runs SQL, and no new dependency was added (or the description says why one is needed)
- [ ] Docs that the change makes wrong are updated, and `CHANGELOG.md` has a line under "Unreleased"
- [ ] If the landing page changed: it still loads nothing from another server, and its questions match `docs/llms.txt`
