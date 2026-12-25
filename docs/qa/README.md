# QA

Quality, performance and release records. The owner is WS9 (wave 3). Until then, other workstreams add their test notes here, and WS9 consolidates them.

- **Strategy:** `docs/engineering/testing.md`
- **End-to-end flows:** `e2e/` (Maestro)
- **Load tests:** `load/` (k6)

## What lives here

| File | State | Contents |
|---|---|---|
| [offline-rule-map.md](offline-rule-map.md) | Done (lane G, 2026-12-24) | Every rule in offline-sync.md and the test that proves it, with the gaps |
| [masvs-l1-checklist.md](masvs-l1-checklist.md) | Draft | OWASP MASVS L1 controls with status, evidence and the gaps to close before the closed beta |
| [privacy-data-map.md](privacy-data-map.md) | Draft | Every personal data item: purpose, consent, where stored, retention, processors |
| [store-listing/play-data-safety-draft.md](store-listing/play-data-safety-draft.md) | Draft, for business and legal review | Google Play Data safety answers, from the data map |
| [store-listing/app-store-privacy-labels-draft.md](store-listing/app-store-privacy-labels-draft.md) | Draft, for business and legal review | App Store privacy label answers, from the data map |
| [release-checklist.md](release-checklist.md) | Draft | Play internal → closed testing → production and TestFlight → App Store, with the business release gates and owners |
| [accessibility-audit-plan.md](accessibility-audit-plan.md) | Plan | G3 per-screen and per-flow checklist to run on devices |
| [conformance/admin.md](conformance/admin.md) | Done (lane W, 2026-12-23) | Admin console: every A-screen and admin route, spec → built → tests, role and audit checks, masking, security, SPA states and accessibility |
| [conformance/numbers-shown.md](conformance/numbers-shown.md) | Done in Jest (lane A, 2026-12-27) | Every place the app shows rupees, coins or days, and whether it uses the shared formatter |
| [conformance/screens-trace.md](conformance/screens-trace.md) | Done (lane Q, 2026-12-27) | Every screen and state in screens.md → code → test, with the gaps first |
| [accessibility-audit.md](accessibility-audit.md) | Draft | G3 results, code level so far: contrast in both themes. On devices, still to come: TalkBack, VoiceOver, 200% text, Reduce Motion, haptics off, landscape |
| [start-time.md](start-time.md) | Done in Node; a phone is still to come | What the app loads before its first screen, and the five biggest costs |
| [bundle-cuts.md](bundle-cuts.md) | Done | What became of the three largest cuts to the app's JavaScript |
| [accessibility-device-checklist.md](accessibility-device-checklist.md) | Draft, not run | What to do on a phone for each screen: screen reader, 200% text, switch or keyboard |
| [accessibility-device-checklist-print.md](accessibility-device-checklist-print.md) | Draft, not run | Its §3 on one page, to print for testers |
| [accessibility-admin-checklist.md](accessibility-admin-checklist.md) | Draft, not run | The admin console with NVDA or VoiceOver, step by step |
| [`device-matrix.md`](device-matrix.md) | Started (size, emulator cold start) | Phones and OS versions we test on, mid- and low-end Android first. Cold start under 2 s; app size under 30 MB |
| [conformance/prd-trace.md](conformance/prd-trace.md) | Done (lane Q, 2026-12-27) | Every numbered PRD line → code → test → flow, with the gaps first, by size |
| [onboarding-findings.md](onboarding-findings.md) | Done (lane R, 2026-12-25) | onboarding.md and the local stack followed word for word on a fresh clone: what failed, what was unclear, what worked |
| [query-plans.md](query-plans.md) | Done (lane P, 2026-12-24) | The Postgres plan of every query behind Home, the entry list, insights, cycle close, the purges and the export, at 100,000 members |
| [parser-coverage.md](parser-coverage.md) | Done (lane F, 2026-12-24) | Statement parser: every bank, layout and error branch with no test |
| [uploads.md](uploads.md) | Done here; Cloud Run is still to come | Why large statements failed when several members uploaded at once, and what changed |
| [command-check.md](command-check.md) | Done (lane R, 2026-12-25) | Every command in the READMEs and docs/engineering, run: the ones that fail, the ones that can't run here, the ones that work |
| `load-test-reports/` | Planned | k6 runs. Target: 500 rps with p95 under 300 ms |
| `store-listing/` (listing copy, screenshots) | Planned | Store listing copy and screenshots from real builds |
| `test-plans/` | Started (G2 plan, journey coverage) | Feature test plans, including the G2 usability test with 5 target users |

## Rules

- Every UI change is checked on an Android emulator and an iOS simulator, in light and dark themes, with screenshots in the PR.
- A bug fix starts with a failing test that reproduces it.
- Never delete, skip or weaken a test to make it pass.
