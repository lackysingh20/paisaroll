# 0902: PROPOSED: browser end-to-end tests for the admin console

- **Status:** Proposed. For the owner to decide. Nothing is installed.
- **Date:** 2026-12-26
- **Workstream:** WS9, with WS10

**Context.** The admin console is tested in two halves that never meet. The screens run in Vitest with jsdom against a fake `fetch` ([ADR 1001](1001-admin-spa.md)). admin-api runs in the api suite with no browser. testing.md §2.7 says a browser tool would be a new dependency and needs an ADR (CLAUDE.md §7).

## What it would catch that Vitest doesn't

| Risk | Why today's tests miss it |
|---|---|
| The console and admin-api disagree about a real answer | The screens' answers come from the fake `fetch`. The types are generated from the contract, but values and errors aren't checked against the real api |
| The page breaks under `Content-Security-Policy: default-src 'self'` | jsdom applies no such policy. nginx sends it (`infra/docker/admin-web/nginx.conf`) |
| A direct link or a refresh on `/users/:id` fails | The tests use a memory history. In production nginx has to serve the page for that path |
| The CSRF guard refuses the console's own requests | It reads headers that only a browser sends |
| A dialog doesn't open, trap focus or close on Escape | jsdom has no `showModal`: the test set-up adds a stand-in |
| Text is hidden, overlaps or lacks contrast | jsdom draws nothing |
| The CSV of the audit log doesn't download | jsdom downloads nothing |

It would **not** check Google's own sign-in (IAP). As now, a local run signs each request with a test key, so the api's check still runs.

## Options

| | Dependencies | For | Against |
|---|---|---|---|
| **A. Playwright** (`@playwright/test` 1.66.1, Apache-2.0) | Three packages, one of them its own runner; a browser download on the runner | Waits for elements by itself; a report with pictures on failure; finds controls by role and label, as our tests do; three browser engines | A second test runner beside Vitest |
| **B. Cypress** (16.7.0, MIT) | A long list of packages, and its own app | Well known; good for debugging by hand | The heaviest to install and scan; its own command style |
| **C. Puppeteer** (26.3.0, Apache-2.0) | A few packages and a browser download | Small | No test runner, waits or reports: we would write them |
| **D. No new tool** | None | Nothing to maintain | The table above stays unchecked, except by hand before a release |

## Recommendation

**A, Playwright, as a dev dependency of `apps/admin`, in Chromium only.** Staff use one browser, so three engines would add time and catch little.

- **Where it runs:** a nightly job and every release candidate, as for Maestro ([ADR 0900](0900-maestro-e2e.md)). Not on each PR at first.
- **What it runs against:** the built admin-web image behind nginx, so that the policy and the paths are the real ones, with admin-api signed by the test key (`apps/api/test/support/admin-dev.ts`).
- **First tests, five:**
  1. Search for a user, open them, and refresh the page.
  2. Reveal contact details with a reason, then find the entry in the audit log.
  3. Adjust coins, and see the new ledger row.
  4. Publish a config change through its confirm dialog, by keyboard only.
  5. Sign in as a viewer, and find no button that changes anything.
- **Data:** synthetic only (testing.md §6).

## Cost

- **Money:** none while the repo is public. GitHub's Linux runners are free for it.
- **Time per night:** not measured. To be measured on the first run.
- **Upkeep:** a version to update, and its browser with it. The five tests change when a screen's flow changes.
- **One thing to build first:** admin-dev.ts is run by hand today and starts its own database. The job needs it to start and stop on its own, and nginx has to pass `/admin` to it.

## If the answer is no

Keep D. Add the seven rows above to the release checklist, to be checked by hand in a browser before each release.
