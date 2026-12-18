# WS-9 status: QA, store and release

_Branch `ws9/j18-fresh-start` · updated 2026-12-18_

## State

**Documentation part: DONE.** On `main`.
**Testing part, started 2026-12-16: in progress.** Sweeps, dark-patterns pass, ADRs 0900/0901 (accepted 2026-12-16), journey coverage and k6 scenarios are committed on `ws9/qa-release`. The 14 nightly flows (J1, J2, J3, J4, J7, J9, J10, J11, J12, J15, J16, J17, J19, J20) run every night on an Android emulator (WS4's `e2e-nightly.yml`). On 2026-12-18 they all passed together for the first time, after the J2 skip-path fix (WS7) and the J12 stale-row fix (WS8) reached main. J8 runs in a second, test-clock phase of the nightly (merged 2026-12-18, passed on its first run). J18's fresh start is added to that phase on `ws9/j18-fresh-start`. The device runs in M3 and the listings in M4 are not started.

## Done

| # | Deliverable | Where | Brief item |
|---|---|---|---|
| 1 | OWASP MASVS L1 checklist: every control with status, evidence paths and gaps. 2 Met, 14 Partly, 3 Not yet, 5 N/A; §3 lists the gaps to close before the closed beta | [masvs-l1-checklist.md](../../qa/masvs-l1-checklist.md) | M3 item 11 (evidence read, not re-run) |
| 2 | Privacy data map: DM-01 to DM-33 with purpose, consent, storage, retention, processors and build state; additions A1–A7 beyond store-policies §7 | [privacy-data-map.md](../../qa/privacy-data-map.md) | M4 item 15 (input) |
| 3 | Play Data safety draft, marked DRAFT for business and legal review | [play-data-safety-draft.md](../../qa/store-listing/play-data-safety-draft.md) | M4 item 15 |
| 4 | App Store privacy labels draft, marked DRAFT for business and legal review | [app-store-privacy-labels-draft.md](../../qa/store-listing/app-store-privacy-labels-draft.md) | M4 item 15 |
| 5 | Release checklist: Play internal → closed testing → production, TestFlight → App Store; business gates G-1 to G-12 with owners; every external step marked business-run | [release-checklist.md](../../qa/release-checklist.md) | M4 items 17–18 |
| 6 | G3 accessibility audit plan: all 71 screens and 18 flows against passes A–F, both themes and landscape. A plan, not results | [accessibility-audit-plan.md](../../qa/accessibility-audit-plan.md) | M3 item 10 (plan) |
| 7 | QA file list updated | [docs/qa/README.md](../../qa/README.md) | — |
| 8 | Open questions Q21–Q26 added, each with a labelled proposal | [open-questions.md](../../business/open-questions.md) | "Ask, don't guess" |
| 9 | No-score sweep: every user-facing literal (mobile strings, reveal copy, screens, engine assessment copy, push catalogue, OTP SMS) checked for score, rank, points, numeric level, "of 20", plank, and rupee amounts in push. Run 1: 0 findings in 5,150 literals from 135 files. `node e2e/sweeps/no-score.mjs`; self-tests in `e2e/sweeps/*.test.mjs` | [no-score-sweep.md](../../qa/no-score-sweep.md) | M3 |
| 10 | Banned-words sweep (copy-style §6): 0 bans, 2 review lines, both benign | `e2e/sweeps/copy-words.mjs` | M3 |
| 11 | Dark-patterns pass, checklist §3 per surface. Findings F1–F4 (below) | [dark-patterns-pass.md](../../qa/dark-patterns-pass.md) | M3 |
| 12 | ADR 0900 Maestro 2.14.0 (Apache-2.0), ADR 0901 k6 2.4.0 (AGPL-3.0, standalone binary). Both **Accepted** 2026-12-16 | [0900](../../engineering/adr/0900-maestro-e2e.md), [0901](../../engineering/adr/0901-k6-load-tests.md) | M1, M2 |
| 13 | Journey coverage: 9 journeys drivable end to end now, 6 partly, 5 not (J8 corrected: it needs the test clock); what each needs | [journey-coverage.md](../../qa/test-plans/journey-coverage.md) | M1 |
| 14 | k6 scenarios: smoke, steady (500 rps), spikes (3×), local-only OTP flood; a guard that stops any run aimed at production. Local results: smoke 600 requests, 0 failed, p95 under 7 ms; flood 60 accepted, 60 limited, 0 failed; prod guard exit 108 with 0 requests | [load/README.md](../../../load/README.md) | M2 |
| 15 | Maestro flows J1, J2, J15, J20 with shared quiz and sign-in subflows; `maestro check-syntax` (2.14.0) passes on all 6 files; `flow-ids.mjs` checks every selected ID exists in the app (0 unknown; self-tests 4/4) | [e2e/flows/README.md](../../../e2e/flows/README.md) | M1 |
| 16 | Maestro flows J3 (provisional reveal), J4 (add a spend), J11 case C (new install, returning user), J16 (goal to 25% milestone), J19 (typed entry with a correction). `quiz.yaml` takes the family-cover and emergency-fund answers; `phone-otp.yaml` split out of `sign-in.yaml`. `flow-ids.mjs` now expands `${VAR}` ids with every value flows pass and fails an unset one, and accepts snake_case chip values (self-tests 7/7). check-syntax: 12 files, 0 errors. Test IDs from `ws8/e2e-test-ids` | [e2e/flows/README.md](../../../e2e/flows/README.md) | M1 |
| 17 | Maestro flow J17 (add a bill, Mark paid); bill IDs added on `ws8/bills-test-ids` (2 new tests, mobile 546/546) | [e2e/flows/README.md](../../../e2e/flows/README.md) | M1 |
| 18 | `ci.yml` runs the sweep self-tests, no-score, copy-words and flow-ids on every PR and push to `main`, reporting all four before failing. actionlint 1.7.12 exit 0; dry run: clean tree exit 0, a planted bad flow ID exit 1 | `.github/workflows/ci.yml` | M1 |
| 19 | Found while planning the 10,000-user seed: nothing purged `rate_limits`, `otp_requests`, `sessions` or `otp_lockouts` (retention.md §3.1), so the load test would grow `rate_limits` without bound. Built for WS2 on `ws2/retention-purge`. Also found: Docker Hub refused GitHub's runners on 2026-12-16 (main CI red); fixed for WS4 on `ws4/docker-mirror` | [WS-2.md](WS-2.md), [WS-4.md](WS-4.md) | M2 |
| 20 | Maestro flow J12 on Android (airplane mode, Waiting to sync, synced); `waiting-to-sync` ID on `ws8/sync-test-ids`. Found: no offline banner (no layout in docs/design) and no I10 "All caught up" toast; their events are declared but never sent | [e2e/flows/README.md](../../../e2e/flows/README.md), [WS-8.md](WS-8.md) | M1 |
| 21 | Maestro flow J10, step 3's gate (Show my pattern off until a PDF and the tick); statement IDs on `ws3/statement-test-ids` (1 new test, mobile 556/556). Found: the system document picker can't be driven by testID, so steps 4–7 need a debug-only fixture file. Also found: main CI on 1c76c82 red on admin-web Trivy because the layer cache kept an old `apk upgrade` (busybox CVE-2026-38754); fixed for WS4 on `ws4/os-patch-daily`. The same run's `packages/ui` Skeleton timeout passed on rerun | [e2e/flows/README.md](../../../e2e/flows/README.md), [WS-4.md](WS-4.md) | M1 |
| 22 | Maestro flow J9, friend side (invite link → P-Consent shows the invite field open → P-Name); no new IDs needed. Found: journeys.md J9 step 1 still says a 6-character code, but conflict-log 79 settled 8 | [e2e/flows/README.md](../../../e2e/flows/README.md) | M1 |
| 23 | Maestro flow J7, step 8 (P-LevelUp) through P-PlanInputs. Checked with the engine: J1's answers give Rookie at an emergency fund of ₹0 or ₹50,000 and Grinder at ₹1,50,000, so J15 alone never shows P-LevelUp and this flow does. **Corrected in 26:** on a device the emergency-fund answer can't raise the level once the goal exists | [e2e/flows/README.md](../../../e2e/flows/README.md) | M1 |
| 24 | Size budget in CI (testing.md §2.3): `apps/mobile` gets a `build` (`expo export` for Android and iOS, about 60 s), so turbo now also catches a bundling error on PRs; `e2e/sweeps/bundle-size.mjs` fails a platform's JS bundle plus assets over 10 MB (PROPOSED). Today 7.8 MB Android, 6.7 MB iOS. Self-tests 4/4; a 7 MB mutant fails | [device-matrix.md](../../qa/device-matrix.md) | M2 |
| 25 | Test clock for the cycle and streak journeys, built for WS2 on `ws2/test-clock`: `TEST_CLOCK_OFFSET_DAYS` moves the api's and the jobs' clock by whole days; refused unless test adapters; no route. Unit tests 6 (2 mutations caught), unit suite 173/173. Found: the refresh token's 30 days means steps under 30 days | [WS-2.md](WS-2.md), [journey-coverage.md](../../qa/test-plans/journey-coverage.md) | M1 |
| 26 | First device runs of the flows (`e2e-nightly.yml`, Android emulator, 13 runs): 12 of 14 pass. Flow fixes: scroll to off-screen elements, open links once the app is up, tap a field before typing, wait out a clean first launch, airplane mode off in `onFlowComplete`. J7 now rises through health cover (once the emergency-fund goal exists the server uses its saved amount, PRD §4.10 rule 9); J15 changes home bills. Found two app bugs: bill mark-paid and goal deposits did nothing on a phone (`crypto.randomUUID` is missing in Hermes; fixed on `ws8/idempotency-key`), and J12's synced spend keeps "Waiting to sync" (open). J2 fails on a skip-path gap against journeys J2 steps 3–4 (open) | [WS-4.md](WS-4.md), [e2e/flows/README.md](../../../e2e/flows/README.md) | M2 |

## Left

- **M1:** J8 on the test clock: passed (nightly 50224017598). J18's fresh start: written, waiting for its first nightly run. Next, more test-clock flows: J4's second day, J16's achieved goal and reversal, J18's freeze once P-FreezeSheet is built, J7 steps 1–7 once P-MonthlyRead is built. Then iOS.
- **M2:** a few months of synthetic entries per seeded user and 10,000 users (the seed makes up to 5,000 set-up users with no entries; history through the real sync service needs salary-day jobs replayed too, a design for WS2); staging resize and allow rule (WS4); the 500 rps and spike runs; cold start, screen times and the 30 MB check; `device-matrix.md`.
- **M3:** G3 run on devices per the audit plan, then `accessibility-audit.md` and the owner's sign-off; re-run the MASVS checklist on a release build; rollback and restore drills with WS4.
- **M4:** financial-features declaration, review notes and listing copy and screenshots in `store-listing/`; the demo account (Q21) built by WS2; the forms filled in by the owner after counsel answers Q24.

## Asks of other workstreams

- **WS2:** done on `ws2/otp-test-numbers`: a fixed OTP code for listed test numbers. Still open: how the staging load test signs in synthetic users (staging refuses test adapters), and the test clock: built for WS2 on `ws2/test-clock` (`TEST_CLOCK_OFFSET_DAYS`, no route). The nightly step that restarts the api with an offset and runs the day's jobs is built (test-clock phase, `ws9/test-clock-phase`).
- **WS4:** the sweeps and `flow-ids.mjs` now run in `ci.yml` (done by the orchestrator, 2026-12-16). The nightly Maestro workflow is built (`e2e-nightly.yml`). Still open: `maestro check-syntax` in CI (Maestro publishes no checksum for its CLI zip, so pinning it needs WS4's call); the staging resize and the load generator's allow rule.
- **WS3:** a debug-only way to hand P-StmtUpload a fixture PDF without the system picker (like the debug network switch), so J10 steps 4–7 can run. PROPOSED: a dev-build-only deep-link parameter naming a bundled synthetic PDF.
- **WS8 / WS3:** the offline banner once the owner gives it a layout (I10 toast built on `ws3/sync-caught-up`, PROPOSED rules in WS-3.md). **WS8:** the parser-improvement prompt (J19 step 3, consents.md §4.4) isn't built. Findings F1–F4 from the dark-patterns pass. F1: no P-Reminders screen (blocks beta). F2: best streak not shown. F3: no in-app deletion screens, though the API has them (blocks store submission). F4: no in-app export screen.

## Open questions

New: Q21 (store-review demo account), Q22 (beta testers and exit criteria), Q23 (G2 and G3 logistics, recordings in a public repo), Q24 (store privacy-form rows A1–A7), Q25 (is the closed beta the public launch), Q26 (distribution, age rating, rollout pace). Existing ones this work waits on: Q5, Q7, Q11, Q12, Q14, Q15, Q16, and store-policies §15 S1–S6.

## Concerns

- **Test-clock jumps of a month or more:** from the 27th to the end of a month (and from the 24th in February) J8's next usable salary day is the 1st after next, 29–36 days ahead. The jobs for the 1st in between don't run, and a jump of 30 days or more would sign out a phone that was already signed in. J8 and J18 sign in after the jump, so they shouldn't be affected; flows added to that phase later must also sign in afresh.
- **OTP flood on staging:** testing.md says to run it on staging with the OTP test adapter, but the API refuses test adapters on staging, so it would send real SMS. The flood runs locally only; Cloud Armor's per-IP rule is checked on staging separately. testing.md needs the owner's call.
- **k6 licence:** AGPL-3.0. Used as a standalone tool, not linked or shipped; ADR 0901 asks counsel to confirm.
- **Flood count and the clock hour:** the per-IP window is fixed to the clock hour, so a flood that crosses the hour can see more than 60 accepted and fail its threshold. Start from an empty `rate_limits` table.
- **Doc drift** found while gathering evidence (MASVS checklist §5): security.md §5 says the database certificate isn't verified, but the code defaults to `verify-full` (M1); security.md says there is no CodeQL, but `ci.yml` runs it (M2); the iOS screenshot-blocking notes disagree (M3).
- **J19's example in journeys.md** doesn't hold: the dictionary already reads "auto" as travel. The flow corrects Lunch instead; the journey text is the owner's call.
- **Prettier doesn't cover these docs:** `.prettierignore` excludes `*.md`.
- **Resolved:** the consent-version mismatch (the app now reads versions from `/config`), and the Q20/Q21 numbering (merged).
