# WS-9 status: QA, store and release

_Branch `ws9/stmt-fixture` · updated 2026-12-20_

_Branch `ws9/a11y-sweep` · updated 2026-12-20_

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
| 27 | Accessibility sweep (`ws9/a11y-sweep`): `e2e/sweeps/a11y.mjs` reads every `.tsx` in `apps/mobile/src` and reports touchables (`Pressable`, `Touchable*`) without `accessibilityRole` or `accessibilityLabel`, the shared `Button`/`IconButton` without `label`, and hard-coded `height`/`width` under 48 after `hitSlop` (accessibility.md 2.5.8, brand-and-tokens.md §5.3). Run in `ci.yml`'s sweep loop. **Run 1: 0 findings in 107 files**, so it gates (exit 1 on any finding) rather than report-only. Self-tests 6/6 (sweep suite 35/35); 4 mutants each fail a test; a planted 40-high segment without its `hitSlop` exits 1 | `e2e/sweeps/a11y.mjs` | M3 |

## Left

- **M1:** J8 on the test clock: passed (nightly 50224017598). J18's fresh start: written; its first run (50230340432) found an app bug: after a right code P-OTP stayed mounted under Home with its field focused, so the number keyboard covered Home and swallowed scrolls. Fixed on this branch (P-OTP closes the keyboard; sign-in test red first). The rerun (50234724506) passed all 16 flows, J8 and J18 included. Next, more test-clock flows: J18's freeze once P-FreezeSheet is built, J7 steps 1–7 once P-MonthlyRead is built (J4's second day and J16's coins: see concerns). **iOS nightly** (`e2e-nightly-ios.yml`, branch `ws9/ios-nightly`, PR #8): builds and runs on a macOS runner. Found on the way: Expo SDK 58 needs Xcode 26.4 or later (26.3 fails on expo-modules-jsi), so `macos-26`; an unsigned simulator build has no keychain (signed ad hoc now); iOS number pads have no dismiss key and custom-scheme links ask "Open in" (shared subflows `hide-keyboard` and `open-link`; Android unchanged, 16/16). Best run so far: 11 of 13 flows pass on iOS (run 50311721640), after a firm wait for J1's analytics sheet and centred taps clear of the translucent tab bar (J4, J19). J19's failure there was the run order: the iOS run leaves out J12 (android-only), and Maestro stops ordering at a named flow that isn't in the run, so J19 ran after J3 and found its signed-out reveal. Fixed with `config-ios.yaml`, the same order without J12 (Android with it: 16/16, run 50324313002). The first run with it (50324333796) kept the order, but the simulator's test driver stopped during J1's code entry and the other 12 flows failed in seconds with no log; two reruns got no macOS runner. With runners back, attempt 4 passed all 13 flows; attempt 5 passed 11: J19 found Home showing Set up to J1's set-up user for about 12 s after launch, because the money card read "no local store yet" as "not set up" (an app bug on a slow phone; fixed on this branch, Home test red first, mobile 566/566), and J3 once stayed on quiz step 1 after Next (not understood yet, watching). With the fix (run 50456721327) all 13 iOS flows passed; the runner then lost contact while keeping the report, so the job shows failed. Android on the branch (50456752012): 15/16, J12 found no I10 toast because the flow turned the network back on 0.1 s after the save, before the first sync attempt, and I10 follows only a sync that couldn't reach the server; J12 now stays offline past that attempt and checks the spend is still waiting. J15's link to /plan once didn't navigate after the "Open" tap (it passed the run before): watching it, not retried in the flow.
- **M2:** a few months of synthetic entries per seeded user and 10,000 users (the seed makes up to 5,000 set-up users with no entries; history through the real sync service needs salary-day jobs replayed too, a design for WS2); staging resize and allow rule (WS4); the 500 rps and spike runs; cold start, screen times and the 30 MB check (started: the Android nightly reports cold start to first frame, median 1,435 ms on the emulator, and the release APK, 45 MB for one ABI; what the 30 MB means is Q28); `device-matrix.md`.
- **M3:** G3 run on devices per the audit plan, then `accessibility-audit.md` and the owner's sign-off; re-run the MASVS checklist on a release build (started on `ws9/apk-checks`: the Android nightly now checks the release build's merged manifest against store-policies §8's allowed list, plus backup, debuggable and cleartext. It found 34 permissions, `READ_MEDIA_IMAGES` from expo-screen-capture and the template's storage and overlay permissions among them; `app.json` now blocks them and the release carries 10 (run 50504261294, all 16 flows passed). Blocking `DETECT_SCREEN_CAPTURE` too stopped the app starting (run 50501446316), so it stays, **Proposed** in §8. Minimum API is 24, not 26: WS3. iOS: the nightly now checks the built app's Info.plist the same way, usage strings and ATS (run 50513414882: none, local networking only); the Android report names each exported component's guard. That iOS run found J2's quiz stuck on step 1: Next was half under the bottom safe area when scrolling stopped, and the tap landed outside the scroll view (J3's earlier failure too); the quiz flows now centre Next first on iOS (`common/quiz-next.yaml`). On Android centring a Next that is already on screen made Maestro swipe until its 20 s timeout ran out (run 50543193282, J1 step 1, and the 11 flows that reuse J1's user), so Android keeps a plain scroll. On Android a clean launch sometimes got no window at all (J20 twice, J18, then J9 and J11; runs 50513489135 to 50525612146). The nightly now logs the app's process events and samples the focused window every 5 s, and that showed the cause: Maestro's stop during `launchApp` could land just after the new process started and kill it ("remove task", then "failed to attach"). Clearing state already stops the app, so clean launches now skip that stop (`stopApp: false`). Two runs then passed 16/16 and 15/16: the system still killed one new process just after the clear ("remove task", then "start not valid"; run 50534927424, J9), so the shared clean-launch subflow starts the app once more if the intro hasn't shown after 30 s. In run 50537974687 the same kill happened and that second start brought the app up; all 16 flows passed. It began with the permission change, which shortens Maestro's permission grants and so shifts the timing; a probe run with the extra permissions back passed 16/16); rollback and restore drills with WS4.
- **M4:** financial-features declaration, review notes and listing copy and screenshots in `store-listing/`; the demo account (Q21) built by WS2; the forms filled in by the owner after counsel answers Q24.

## Asks of other workstreams

- **WS2:** done on `ws2/otp-test-numbers`: a fixed OTP code for listed test numbers. Still open: how the staging load test signs in synthetic users (staging refuses test adapters), and the test clock: built for WS2 on `ws2/test-clock` (`TEST_CLOCK_OFFSET_DAYS`, no route). The nightly step that restarts the api with an offset and runs the day's jobs is built (test-clock phase, `ws9/test-clock-phase`).
- **WS4:** the sweeps and `flow-ids.mjs` now run in `ci.yml` (done by the orchestrator, 2026-12-16). The nightly Maestro workflow is built (`e2e-nightly.yml`). Still open: `maestro check-syntax` in CI (Maestro publishes no checksum for its CLI zip, so pinning it needs WS4's call); the staging resize and the load generator's allow rule.
- **WS3:** ~~a debug-only fixture PDF for P-StmtUpload~~ not needed: J10 now drives the system picker by its text on Android, with a synthetic statement the nightly pushes to the emulator (`ws9/stmt-fixture`).
- **WS8 / WS3:** the offline banner once the owner gives it a layout (I10 toast built on `ws3/sync-caught-up`, PROPOSED rules in WS-3.md). **WS8:** the parser-improvement prompt (J19 step 3, consents.md §4.4) isn't built. Findings F1–F4 from the dark-patterns pass. F1: no P-Reminders screen (blocks beta). F2: best streak not shown. F3: no in-app deletion screens, though the API has them (blocks store submission). F4: no in-app export screen.

## Open questions

New: Q21 (store-review demo account), Q22 (beta testers and exit criteria), Q23 (G2 and G3 logistics, recordings in a public repo), Q24 (store privacy-form rows A1–A7), Q25 (is the closed beta the public launch), Q26 (distribution, age rating, rollout pace). Existing ones this work waits on: Q5, Q7, Q11, Q12, Q14, Q15, Q16, and store-policies §15 S1–S6.

## Concerns

- **Test-clock jumps of a month or more:** from the 27th to the end of a month (and from the 24th in February) J8's next usable salary day is the 1st after next, 29–36 days ahead. The jobs for the 1st in between don't run, and a jump of 30 days or more would sign out a phone that was already signed in. J8 and J18 sign in after the jump, so they shouldn't be affected; flows added to that phase later must also sign in afresh.
- **macOS runner capacity:** 2 of 6 `macos-26` jobs were never picked up ("not acquired… capacity constraints"), so some nights will have no iOS run. Paid larger runners or a self-hosted Mac would fix it. Owner, 2026-12-19: keep the free runners for now and accept missed nights.
- **The phone's date doesn't move:** the test clock moves only the api and the jobs. Anything keyed to the phone's own day can't be driven that way: J4's "No spend today" (the sheet offers it only when the phone's today has no spend, and marks the phone's today), and so J4 steps 4–5 on a second day. Doing it needs the emulator's date moved too (`adb root`, then `adb shell date`), which also moves token expiry on the phone. Not built; J16's achieved-goal coins (4 deposit days on a goal 30+ days old) would need four clock phases, so they stay with the api's integration tests.
- **OTP flood on staging:** testing.md says to run it on staging with the OTP test adapter, but the API refuses test adapters on staging, so it would send real SMS. The flood runs locally only; Cloud Armor's per-IP rule is checked on staging separately. testing.md needs the owner's call.
- **k6 licence:** AGPL-3.0. Used as a standalone tool, not linked or shipped; ADR 0901 asks counsel to confirm.
- **Flood count and the clock hour:** the per-IP window is fixed to the clock hour, so a flood that crosses the hour can see more than 60 accepted and fail its threshold. Start from an empty `rate_limits` table.
- **Doc drift** found while gathering evidence (MASVS checklist §5): security.md §5 says the database certificate isn't verified, but the code defaults to `verify-full` (M1); security.md says there is no CodeQL, but `ci.yml` runs it (M2); the iOS screenshot-blocking notes disagree (M3).
- **J19's example in journeys.md** doesn't hold: the dictionary already reads "auto" as travel. The flow corrects Lunch instead; the journey text is the owner's call.
- **Prettier doesn't cover these docs:** `.prettierignore` excludes `*.md`.
- **Resolved:** the consent-version mismatch (the app now reads versions from `/config`), and the Q20/Q21 numbering (merged).

## You flows (branch `ws9/you-flows`, from `ws8/you-area`, 2026-12-20)

**Written and run: 6 of 7 pass on Android and iOS; You reminders finds an app bug (below).** Seven Maestro flows in `e2e/flows/you/`, one per You screen, using the testIDs in WS-8.md "You: test IDs". They reuse J1's signed-in user and run after J19, before J11 (J11 reinstalls), in both `config.yaml` and `config-ios.yaml`.

| Flow (`name:`) | Covers |
|---|---|
| You tab | P-You: profile card, rows to Legal, haptics switch twice, footer, Log out sheet cancelled |
| You profile edit | P-ProfileEdit: a bad email stays on the screen; a synthetic good one saves and returns to P-You |
| You reminders | P-Reminders: master switch on, daily time 8:00 am from the time sheet, Close, master off (toast) |
| You privacy | P-Privacy: marketing consent on, toast, off, toast |
| You help and FAQ | P-Help: FAQ search "coins" → P-FAQ coins answer → Back |
| You legal | P-Legal: four page rows, DIS-1, version, Back (pages not opened: they load paisaroll.com) |
| You invite | P-Referral from P-You: code, both share buttons, empty state, Back (nothing shared) |

New subflows: `common/open-you.yaml` (Home, then `paisaroll://you`; the tab bar has no testIDs) and `common/you-row.yaml` (scroll P-You to a row and tap it: centred on iOS only, as `quiz-next.yaml`).

**PROPOSED** (docs silent): the folder is `you/`, not `jNN-…`, because these aren't journeys in journeys.md; each flow leaves the account as it found it (reminders off, marketing off) except the profile email and the daily time (8:00 am), which no later flow reads. Not covered: P-PhoneChange, P-Export and P-Delete (need a second OTP or end the account), Log out confirm (would sign out the later flows' user), WhatsApp, Call and the share buttons (leave the app).

**Checks run:** `node e2e/sweeps/flow-ids.mjs` → 34 flow files, 0 unknown IDs; `maestro check-syntax` (2.14.0, checksum matches the nightly's pin) on common, j* and you → 32 files, 0 errors; flow order checked by hand (both configs: every name in `flowsOrder` exists and every nightly flow is listed). `e2e/sweeps/flow-order.mjs` named in the brief doesn't exist on any branch.

**Concerns:** `flow-ids.mjs` can't check a hyphenated value in a template ID (`privacy-consent-${type…}` with `parser_improvement` or `terms_privacy`), so the privacy flow uses the marketing switch. Reminders assumes the OS notification permission is granted by `launchApp` permissions; an "Allow" tap (system UI, by text) is the optional fallback. journey-coverage.md (docs/qa) doesn't list the You flows: a request to its owner.

**Device runs (dispatched on `ws9/you-flows`, 2026-12-20):** Android nightly 50589024859: 22 of 23 flows passed (all J* flows, the clock phase's J8 and J18, and 6 You flows). iOS nightly 50589026470: 19 of 20 passed. Both failed only **You reminders**, at the same step: after the master switch tap, `reminders-daily-time` stayed disabled, with no error shown (hierarchy: master `enabled=true`, every row under it `enabled=false`).

**Cause (app bug, WS8's lane; not edited):** `GET /consents` returns only consents the user has answered (`currentConsents`, the latest ledger row per type). J1's user answers the reminders prompt with Not now, so the list has no `reminders` row. `RemindersScreen.tsx:97` updates the list with `consentList.map(...)`, which can't add the missing row, so the master switch stays off after a successful PUT. Any user who said Not now and later turns reminders on here hits it. `PrivacyScreen.tsx:93` appends (`[...others, updated]`), which is why the privacy flow passes. **Request to WS8:** append the row when it's missing (a unit test with no `reminders` row in `GET /consents` should fail first). The flow is left as is, so the nightly goes green when the fix lands.

## Lane: accessibility sweep (`ws9/a11y-sweep`, 2026-12-20)

**Findings by feature (run 1): none.** 15 `Pressable`s and 133 `Button`s in 107 files; no `Touchable*` or `IconButton` in the app yet.

| Feature | Touchables checked | Findings |
|---|---|---|
| bills | 2 Pressable (SwitchRow, BillsScreen row) | 0 |
| bridge | 1 (PlanInputsScreen row) | 0 |
| emi | 1 (SegmentedControl: 40 + `hitSlop` 4 = 48) | 0 |
| goals | 1 (GoalProgress card) | 0 |
| home | 1 (bridge card) | 0 |
| reveal | 3 (PlanBars rows; RevealChecklist and BottomSheet scrim are `accessible={false}`, skipped) | 0 |
| spends | 5 (AddSheet, MoneyCard edit, AddBar, EntryRow, CyclesScreen) | 0 |
| voice | 1 (remove ×: 48 × 48) | 0 |
| all | 133 `Button` with `label` | 0 |

Because the count is 0, the sweep fails CI on any new finding instead of reporting only.

**PROPOSED (docs silent):**
- Visible child text doesn't count as the label; every touchable needs `accessibilityLabel` (or `aria-label`/`accessibilityLabelledBy`). The app already does this everywhere.
- `accessible={false}` touchables (scrims, tap-anywhere areas) and ones with spread props are skipped; a non-literal `hitSlop` skips the size check.
- Only hard-coded numbers are sizes; `touchTarget`-based and padding-derived sizes aren't measured. The G3 device audit stays the real check.

## Lane: coverage batch 2 (`ws9/coverage-batch2`, 2026-12-20)

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | journey-coverage.md draft 4: a "Screen flows (not one journey)" table with Insights, Rewards, Spends and the seven You flows, and the run order updated | [journey-coverage.md](../../qa/test-plans/journey-coverage.md) | Closes the "doesn't list the You flows" request above |
| 2 | `flow-ids.mjs`: a template gap written by `.replace(…, '-')` (`privacy-consent-${type.replace(/_/g, '-')}-switch`) now matches words joined by single hyphens, so `privacy-consent-parser-improvement-switch` passes. No empty gap, no leading, trailing or doubled hyphen; other gaps stay one word | `e2e/sweeps/flow-ids.mjs` | Self-tests first: 2 new tests red (7 pass, 2 fail), then 9/9. Mutation check: dropping each of the 4 new conditions fails a test (the trailing-hyphen mutant survived at first; a case was added) |
| 3 | Flow `spends/` ("Spends goal card and bills"): goal card → P-GoalDetail → Close; Upcoming bills' See all → P-Bills → Close; + → Add money to a goal → picker → Back → again → Trip → P-Deposit ₹100 → toast on P-Spends. In `flows:` and `flowsOrder` of both configs, after J17 | `e2e/flows/spends/flow.yaml`, `config.yaml`, `config-ios.yaml`, `e2e/flows/README.md` | flow-ids 37 files 0 unknown; flow-order 2 configs 0 problems; check-syntax 35 files 0 errors. Not run on a device (orchestrator's batch nightly) |

**PROPOSED (docs silent):**
- The Spends flow needs J16's Trip goal (₹1,500 of ₹6,000) and J17's Rent bill (marked paid), so it runs right after J17. Adding ₹100 makes ₹1,600, under the 50% milestone, so the deposit ends with a toast, not the milestone sheet.
- After J17 the bill is paid, so Upcoming shows no bill row ("No bills due before your salary." or none) but does show See all. `upcoming-bill-<id>` and `upcoming-bills-add` aren't driven: the first needs an unpaid bill due before salary, the second a user with no bills.
- Three selectors are visible text, against README rule 1, because no testID exists: `Close` on P-GoalDetail and P-Bills, the P-Bills title "Bills & EMIs", and the Trip row in the picker (`goal-pick-<id>` carries the server's goal ID). The Trip tap is scoped with `childOf: goal-picker`.

**Requests:**
- **WS8:** testIDs for P-GoalDetail's and P-Bills' Close buttons and a screen ID on P-Bills; then the flow drops its text selectors.
- **WS9 (own, later):** `you/04-privacy.yaml` still says flow-ids can't check a hyphenated value and uses marketing. That's no longer true; switching it to parser_improvement is a change to an existing flow, so it's left for a later lane.

**Checks run (after the last change):**

```
$ node --test 'e2e/sweeps/*.test.mjs'        → tests 41, pass 41, fail 0
$ node e2e/sweeps/flow-ids.mjs               → flow-ids: 37 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs             → flow-order: 2 configs, 0 problems
$ node e2e/sweeps/{no-score,copy-words,a11y}.mjs → 0 findings each
$ maestro check-syntax (2.14.0, checksum matches the nightly's pin) common, j*, insights, rewards, spends, you
                                              → Checked 35 files: 0 with errors, 0 errors.
$ pnpm exec prettier --check e2e docs/qa docs/plans/status/WS-9.md → All matched files use Prettier code style!
$ pnpm exec eslint e2e/sweeps                 → 0 errors, 2 warnings (no-console in flow-order.mjs, there before this lane)
```

## Lane F: screens on camera and the remaining journeys (`ws9/screens-and-journeys`, 2026-12-20)

| # | Deliverable | Where |
|---|---|---|
| 1 | **Screenshot pass.** Eight flows in `e2e/flows/screens/` (tag `screens`, order in `config-screens.yaml`) open every screen in screens.md that J1's signed-in user can reach, by its `paisaroll://` link, and save one screenshot each: about 70 a theme (signed out: P-Intro, P-Quiz1, P-Reveal, P-HowCalc, P-Phone, P-OTP, the replace-plan sheet, P-AnalyticsCard; then Home and plan, Spends, Insights, Goals, Rewards, You; last, log out to P-Welcome). Both nightlies run it after the flows (Android: before the test clock moves), first in light, then in dark (`adb shell cmd uimode night`, `xcrun simctl ui … appearance`), and upload `screens-android` and `screens-ios` (`light/`, `dark/`). New subflows: `common/visit.yaml`, `shot.yaml`, `relaunch.yaml`, `scroll-tap.yaml`. Job timeouts: Android 120 → 180 min, iOS 150 → 210 min | `e2e/flows/screens/`, `.github/workflows/e2e-nightly*.yml` |
| 2 | **Journey gaps.** journey-coverage.md now lists every journey step and branch (51 rows): 30 with a flow, 21 without, each with the reason. Eleven new flows: J1 quiz branches, J1 returning number, J3 other city, J5 freeze, J10 statement delete (Android), J13 unsynced warning (Android), J13 deletion, J14 export, J15 salary change, J19 parser prompt, J20 consent tick | `e2e/flows/j*/`, [journey-coverage.md](../../qa/test-plans/journey-coverage.md) |
| 3 | **P-Privacy parser-improvement switch**: a new file, `you/08-privacy-parser.yaml` (switch flipped twice, a toast each time), after You privacy on both platforms | `e2e/flows/you/08-privacy-parser.yaml` |
| 4 | **flow-ids.mjs**, merged with main's hyphen support: a pattern ID (`goal-[0-9a-f]{8}-[0-9a-f-]+`) passes when it fits a template filled with a record id and matches no exact ID; a template that is the component's own testID plus a suffix (`${props.testID}-send-code`) passes for any exact ID plus that suffix. Tests red first | `e2e/sweeps/flow-ids.mjs` |

**PROPOSED (docs silent):**
- Screenshot names `shot-<theme>-<NN>-<screen id>.png`; the pass signs J1's user in on a clean install (one OTP send a theme; number 1 then has 4 of its 5 a day) and logs out at the end, so it is one more sign-in, not a dependency of other flows.
- Screens without a screen-level testID are taken once a control or a row of theirs shows, or (P-Share, the locked money-type reveal, P-MonthlyRead, P-CheckIn) once the link's animation ends.
- Rows keyed by a record id (goal, entry, bill, cycle) are picked by a pattern; Maestro taps the first match.
- Test numbers: number 2 carries J20's consent check, J2 and four flows after it; number 3 carries J9, J14 and J13's deletion (last; each nightly's database is new). Each number gets at most 3 sends in 10 minutes.
- J13 checks P-Welcome, not its deleted banner: the banner IDs now come from a lookup table that flow-ids can't read.

**Not in the screenshot pass:** P-Consent, P-Name (new accounts only), P-LevelUp (J7), P-FirstSpend, P-NotifPrime (once after setup), P-StmtPattern, P-StmtReview (after a statement is read; J10), P-GoalEdit edit mode (no testID on its button), P-Splash, P-SystemGate, P-RootWarning, P-Plus.

**Requests:** see journey-coverage.md "Requests from this lane" (WS8: screen-level IDs and a few controls; WS7: literal banner IDs, offline states; WS2/WS4: a fourth OTP test number). Own, later: `you/04-privacy.yaml`'s comment still says flow-ids can't check hyphenated values.

**Nightly runs on this branch:**

| Commit | Android `e2e-nightly` | iOS `e2e-nightly-ios` |
|---|---|---|
| eb96206 | 50603433220: failed. Flows 21/23. The screenshot pass stopped at Home (the replace-plan sheet covered it): 6 + 6 shots | 50603434789: failed. J1 didn't finish, so every later flow failed. 4 + 4 shots |
| 3853a5a | 50637174729: failed. Flows 41/45. Screens 4/8 a theme: 49 + 49 shots | 50637176897: failed. Flows 32/36. Screens 4/8 a theme: 49 + 49 shots |
| 1f3bce6 | 50649550343: failed. Flows 42/46; only Screens welcome failed in the pass. 64 + 64 shots | 50649552247: failed. You reminders failed; after J20 consent without the 18+ tick the simulator driver dropped, and the 12 flows after it failed in seconds each. Only Screens welcome failed in the pass. 64 + 64 shots |

**Still failing on 1f3bce6:**
- J14 data export, J13 account deletion: an app/API bug, not the flows. The app sends `POST /auth/otp/send` without a bearer token (`apps/mobile/src/core/api/auth-fetch.ts` lists it in `PUBLIC_ROUTES`), but the API requires one for every purpose except `login` (`apps/api/src/modules/auth/otp-service.ts`). Every export or delete code request fails with "Please sign in to continue." **Request (WS3/WS8 and WS2):** send the token on this route when the user is signed in, or make the route optional-auth on the app side.
- Screens welcome: after log-out and a relaunch, the app's accessibility tree is empty when P-Welcome is expected. Two fixes tried (waiting for `welcome`, then a relaunch); the cause isn't known yet.
- J13 unsynced warning (Android): `delete-unsynced-warning` shows offline, but is still there 30 s after the network returns. Either P-Delete reads the count only when it opens, or the sync didn't run. **Question for WS8:** should the warning clear while P-Delete is open?
- You reminders: the known consent-row bug (WS8). The iOS run after J20 consent without the 18+ tick looks like a dropped simulator driver; J3 provisional result failed once on iOS on 3853a5a and passed on 1f3bce6.

**Concern:** flow-ids accepted `spends-segment`, `goal-tile` and `emi-amount`, but those components render the ID with a suffix (`-activity`, `-box`, `-<value>`), so a wait on the bare ID never ends. Proposed (own, later): flow-ids reports an ID that is only ever passed to a component known to add a suffix.

## Lane E: device journeys and a stricter flow-ID check (`ws9/e2e-batch5`, from `fb0831b`, 2026-12-21)

Starting evidence: main on 898db33, Android 50656891375 (44 passed), iOS 50656893182 (38 passed).

| # | Item | Finding (evidence) | What changed |
|---|---|---|---|
| 1 | Screens welcome (Android) | **The flow.** The failure hierarchy in 50656891375 (step-030) shows `quiz-step-5`, not a blank screen: Home and plan's `quiz?step=` links leave a quiz draft, and a signed-out launch resumes it over P-Welcome (WS3's batch 4 launch path). Do it later goes to P-Phone when signed out | `screens/08-welcome.yaml` taps `quiz-back` until P-Welcome shows (third and last attempt). Passes on both platforms since 1728204 |
| 2 | J13 unsynced warning (Android) | **The sync ran; P-Delete doesn't refresh.** The Spends row's `waiting-to-sync` mark clears after the network returns (passes on 1728204). `DeleteScreen.tsx` reads `outbox?.status().pending` at render and doesn't subscribe, so an open P-Delete keeps the count it opened with. The app doesn't log syncs and the API log for that window is cut by the test-clock restart, so the Spends row is the evidence | The flow waits for the row to sync, then reopens P-Delete and checks the warning is gone |
| 3 | iOS quiz Next not found | **The flow.** iOS 50656893182 step-124: `quiz-next` fully visible (y 745–793 of 844) on a screen already scrolled to its end; `scrollUntilVisible … centerElement: true` kept swiping because it can't be centred | `common/quiz-next.yaml` tries centring with `optional: true`, then a plain scroll. J1 quiz branches, J3 other city, J3 provisional result pass on iOS since 1728204 |
| 4 | iOS You reminders | **The flow, not WS8's consent-row bug.** The sheet is 5 pages; each swipe takes about 4.5 s, and `reminders-time-close` came into view just after the 20 s default | `timeout: 60000` on that scroll. Passes on iOS since 1728204 |
| 5 | Stricter flow-ids | An ID given to a component defined in the app passes only in the forms that component renders: its own testID, `${testID}<suffix>` templates, `const id = (s) => …` helpers, forwarding to another component, `{...props}` spreads. The old loose suffix rules apply only to IDs on elements with no definition. Bare `spends-segment`, `emi-amount`, `quiz-salary` now fail; `spends-segment-activity`, `emi-amount-box`, `category-eating_out`, `you-log-out-sheet` pass. Self-tests: snippet cases and repo cases | `e2e/sweeps/flow-ids.mjs`, `flow-ids.test.mjs` |
| 6 | New journeys | Five flows, both configs except where noted: J4 pending coins offline (Android only, airplane mode), J4 preselected category, J4 investment from Spends, J4 refund category, J4 delete an entry. **P-CoinHistory "Pending": can't be automated yet** (see requests) | `e2e/flows/j04-*/`, `common/spends-add.yaml`, configs, README, journey-coverage.md |
| 7 | Screenshot pass | All 8 flows pass in both themes on both platforms since 1728204: 65 + 65 shots each. Artifacts: `screens-android`, `screens-ios` (folders `light/`, `dark/`); flow results and failure screenshots in `e2e-android`, `e2e-ios` | — |

**testID added to app code:** `apps/mobile/src/features/spends/EntryScreen.tsx`: `testID="entry-source"` on the existing income-source `ChipGroup` (chips render as `entry-source-<kind>`), for J4 refund category.

**PROPOSED (docs silent):**
- J4 pending coins offline opens P-Rewards once online before going offline: with no copy in memory, P-Rewards offline shows only "You're offline" (50729449781), so the pending line can be checked offline only after a first load.
- J4 delete an entry checks the confirm sheet's copy and takes a screenshot (`j04-delete-confirm`); the red colour itself isn't machine-checked.
- `common/relaunch.yaml` answers P-NotifPrime ("Not now") when it covers Home: it shows after a user's first entry until answered.

**flow-ids limits (listed, not solved):** a generic template such as `goal-${goal.id}` still admits `goal-tile`; helpers other than the `const id = (s) => …` form count as rendering the testID as given.

**Requests:**
- **WS8:** P-Delete's unsynced warning should follow the outbox live (`DeleteScreen.tsx` reads `outbox?.status().pending` once per render, with no subscription). Answers lane F's open question.
- **WS2/WS4 (seed):** P-CoinHistory's held-referral "Pending" needs a held referral for a test user. J9's code ASHA2345 belongs to no account, and redeeming a real one in a flow needs a fourth OTP test number. Covered for now by `rewards.test.tsx`.

**Nightly runs on this branch:**

| Commit | Android `e2e-nightly` | iOS `e2e-nightly-ios` |
|---|---|---|
| 1728204 | 50729449781: failed. 53 passed. All 8 screenshot flows pass, 65 + 65 shots. Failed: J4 pending coins offline (P-Rewards opened before the network was back), then the other new J4 flows and J13 deletion (P-NotifPrime covered Home after number 3's first entry) | 50729451734: failed. 48 passed, incl. J1 quiz branches, J3 other city, J3 provisional result, You reminders. All 8 screenshot flows pass, 65 + 65 shots. Failed: the four new J4 flows and J13 deletion (P-NotifPrime, as on Android) |
| 7b8cfa9 | 50745794608: failed. 57 passed. All 8 screenshot flows pass, 65 + 65 shots. Failed: J4 pending coins offline (back online the mark synced and became "Earned 5", so no pending line: right for the app, wrong for the flow), J4 delete an entry (waited for Delete before scrolling to it) | 50745797485: failed. 39 passed. J1 first open failed at P-Name: Continue on P-Consent was tapped at 07:22:25 and `POST /auth/otp/verify` answered 200 at 07:22:36, after the flow's 10 s wait; J1's user then wasn't set up, so the flows after it that need Home failed (screenshot pass: 49 + 49 shots). J4 delete an entry as on Android |
| d2c2875 | 50762283251: **passed**. 59/59 flows, all 8 screenshot flows in both themes, 65 + 65 shots | 50762286441: failed. 51 passed, incl. J1 first open, J1 quiz branches, J3 other city, J3 provisional result, You reminders and the other new J4 flows. 65 + 65 shots, all 8 screenshot flows pass. Failed: Rewards (coin history fully on screen at the page's end, but `centerElement` kept swiping: the quiz Next pattern), J4 preselected category (Food was selected, value "radio button, checked", but Maestro on iOS doesn't read `checked`) |
| b02700a | 50784454935: **passed**. 59/59 flows, all 8 screenshot flows in both themes, 65 + 65 shots | 50784459054: failed. 46 passed; Rewards and J4 preselected category's first check pass; all 8 screenshot flows pass, 65 + 65 shots. J9 referral (friend) failed: Skip on P-Intro was tapped 0.2 s after the link opened, the tap did nothing (17 s later P-Intro was still on card 1, no sheet), so number 3's account was never made and J14, the four J4 flows on number 3 and J13 deletion failed at sign-in or Home |
| 1f77397 | 50806717840: **passed**. 59/59 flows, all 8 screenshot flows in both themes, 65 + 65 shots | 50806721594: failed. 52 passed, incl. J9 and every new J4 flow; all 8 screenshot flows pass, 65 + 65 shots. You legal failed: About & legal fully on screen at the page's end (y 581-629, tab bar at 761) but `centerElement` kept swiping, the third case of this pattern (quiz Next, Rewards). `common/you-row.yaml` now centres if it can, then scrolls plainly |
| 3dcf119 (final) | 50833587589: failed, 58/59. All 8 screenshot flows pass, 65 + 65 shots. J18 missed day, fresh start (clock phase) failed: an app issue, see requests | 50833591918: failed, 52/53. You legal now passes; all 8 screenshot flows pass, 65 + 65 shots. J15 plan inputs failed: the `paisaroll://plan` link was opened and iOS's "Open" prompt tapped at 16:12:08, but P-Plan never opened (11 s later Home was still showing, with "Since your last visit"). Passed on 1f77397 and every earlier iOS run on this branch; not reproduced, see requests |

**Still failing on the final commit (both in flows this lane didn't change):**
- **J18 missed day, fresh start (Android, test clock).** Home showed "1-day streak. Saved on this phone, syncing." (`home-streak-syncing`) where the flow expects "Start a streak". `usePendingStreak` (`apps/mobile/src/features/rewards/data/pending.ts`, batch 4) marks the streak as syncing when the outbox has any entry dated today, synced or not. On the test clock the phone's date is still the day J1's spends were logged, while the server is 6+ days ahead and answers `todayLogged: false`, so the phone's guess wins. It passed in the five earlier Android runs, so it depends on whether the entries reach the outbox before the check.
- **J15 plan inputs (iOS, once).** A link opened from Home didn't route. No app log line explains it.

**Requests (added on the final run):**
- **WS8:** `usePendingStreak` should count only entries not yet synced (`syncState === 'pending'`) and today's unsynced no-spend mark, as its comment on Home says ("Today saved on this phone but not yet counted by the server"). Counting synced entries shows a syncing guess whenever the server's day and the phone's differ: always under the nightly's test clock, and for a real user whose phone clock is off.
- **WS3:** a `paisaroll://plan` link opened while Home was showing "Since your last visit" was dropped on iOS (run 50833591918, J15 plan inputs). Please check whether a link that arrives while Home is acknowledging its moments can be lost. Own follow-up (PROPOSED): `common/open-link.yaml` could reopen the link once when its screen doesn't show, but that would hide a real dropped link, so it isn't done.

**Pattern (own, later):** `scrollUntilVisible … centerElement: true` keeps swiping when the element sits at the end of a page and can't be centred. Fixed in quiz-next, rewards and you-row; still used in scroll-tap, insights, spends, j04-daily-habit, j04-pending-coins, j19-parser-prompt, j19-voice-text (mid-page elements, not failing today).

## Lane E, batch 6: journeys for the check-in, monthly read, invite sheet and I05 card (`ws9/e2e-batch6`, from `ws9/batch-5` 6626079, 2026-12-22)

| # | Item | Flow |
|---|---|---|
| 1 | Weekly check-in through Done, and offline (Android) | `j05-checkin/`, `j05-checkin-offline/` |
| 2 | Monthly read; "Updated with late entries"; an investment listed but not counted | `j07-monthly-read/`, `j07-late-entries/` |
| 3 | I09 invite sheet after a level-up, once; then Home's invite card, for one visit | `j07-salary-day/` (extended), `j07-invite-once/` |
| 4 | P-Rewards' Invite friends opens P-Referral | `rewards/` (extended) |
| 5 | I05 card on tracker day 10 with one logged day → statement upload; not on the next visit | `j10-suggestion/` |
| 6 | `centerElement` scrolls replaced (done on `ws9/centre-scroll-prep`, 2d32d24, in `ws9/batch-5`) | — |

**testIDs added to app code:** `home-checkin-start`, `home-monthly-read-open` (`HomeScreen.tsx`), `level-up-done` (`LevelUpScreen.tsx`). No behaviour change.

**PROPOSED: the aged-account phase.** The phone works out the I05 card, the late-entry dates and the read's cycle from its own date, and the test clock moves only the server. So `e2e/fixtures/age-account.mjs` ages J2's account in the nightly's throwaway database instead: tracking start 9 days back; 7 spends on the 7 days before today; then today as salary day. The streak, the check-in, the cycle close and the read are the api's and jobs' own work. It runs on both platforms. Not covered by it: the days in between as a user lives them (daily logging, the day-7 push).

**Requests:**
- **WS8:** P-MonthlyRead's Done doesn't offer the I09 sheet yet (`useInviteSheet('monthly_read')`, WS-8.md request 1), so only the level-up path is driven.

## Lane K, batch 7: iOS app log and notification links (`ws9/e2e-batch7`, from `ws9/batch-6` 1014d0e, 2026-12-22)

| # | Item | State |
|---|---|---|
| 1 | **iOS app log** (WS3's request). `log stream` on the simulator for the whole run, kept as `app-ios.log` in `e2e-ios`; the JS lines are also printed in Diagnostics. Streamed at info level because React Native 0.88 logs JS warnings (`link received:`) there, which the simulator doesn't keep for a later read | Built |
| 2 | **Notification links**, a sample of 5 of the 14 in WS-3.md's table: `home`, `add`, `check-in/{weekId}` with the app open, `rewards/streak` with it killed, `monthly-read/{cycleId}` for a closed cycle (aged phase) | Built: `e2e/flows/links/` |
| 3 | **I05 card analytics** | `j10-suggestion/` already shows the card and taps Upload, the two calls that matter to the flow; no new flow |
| 4 | **Batch 7 journeys**, on `ws9/batch-7` (3d3cb04) merged in: swipe delete with Undo (`j04-delete-undo/`), Add money on a goal card (`j16-card-add-money/`), Home pills and the money card (`home/`), the streak strip (`rewards/`, extended), a bucket's category → its entries (`insights/02-bucket-entries.yaml`), the "No spend today" chip (`j04-no-spend-chip/`) | Written; not run on a device yet |
| 5 | Storybook screenshots of the bridge and badges | Waits for lanes B and C: neither has stories yet |

No app code changed. `flow-ids.mjs` now also reads an ID in an object prop (`addMoney={{ testID: 'spends-goal-add' }}`), test first.

**PROPOSED:**
- The link sample is the four routes batch 6 added plus one link that starts a killed app.
- **Swipe on iOS:** the buttons behind a swiped row are hidden from screen readers on purpose (the row has actions instead), and Maestro on iOS sees only what a screen reader does. The flow swipes on Android and deletes from the edit form on iOS; Undo is checked on both. The swipe on iOS needs a check by hand.

**Nightly runs on this branch:**

| Commit | Android `e2e-nightly` | iOS `e2e-nightly-ios` |
|---|---|---|
| 51022bd (before the batch 7 journeys) | 51016296439: failed, 66 passed, 1 failed. Both notification link flows pass; `link received:` shows each link. Failed: J7 monthly read (Home doesn't show after Done), as on `ws9/batch-6` (51010077941). The batch 6 session has the fix: 41e486f on `ws9/e2e-batch6` | 51016301239: no runner was free, nothing ran |

## Lane J, batch 7: test reliability (`ws9/test-reliability`, from `ws9/batch-6` 1014d0e, 2026-12-22)

**Cause of the random failures: compiling the app on the first test's clock.** `renderRouter('./src/app')` loads the layouts, the tabs and the opened screen inside the first test that renders. With a cold Jest cache that means a React Compiler run over much of the app. Loading all 73 route files took 34 s cold and 1.3 s warm on one CPU. When the machine is busy, the first screen test in each worker passes 15 s and fails. Its app stays mounted, so the next test can fail too ("Your app mounted a second time…"). Which files fail depends on which ones the workers pick first, so it looks random, and each passes alone once the cache is warm.

**Reproduced:** goals, quiz and you suites, cold cache, 3 workers on one CPU: the same 6 tests failed in 4 of 4 runs (first tests of 26–28 s).

| Item | Where |
|---|---|
| Every route is loaded in a `beforeAll`, only in files that use the router's test library and after the file's own mocks are registered. No timeout was raised, and there are no retries or skips. | `apps/mobile/jest.setup.ts` |
| Test: the routes are loaded, with the file's mocks, before the first test (red first) | `apps/mobile/src/core/routes-preload.test.tsx` |
| Comment corrected; `testTimeout` unchanged | `apps/mobile/jest.config.js` |

**After:** the same reproduction passes 151 of 151, twice, and its slowest test takes 3.1 s. The full suite with a warm cache takes about the same time as before (58 s against 63 s). The cold, one-CPU reproduction takes about 30% longer (184 s against 142 s), because all the routes are compiled up front.

**`QuizScreen.test.tsx` not exiting: not reproduced.** 12 warm runs (Node 24) and 4 cold ones (two each on Node 22 and 24) all exited, though the cold ones failed the first test, as above. An `async_hooks` reporter over the whole suite in one process found no timer or port left by the app or the tests at the end of a run; only Jest's own reporter timers remained. `--detectOpenHandles` on this file used to fail its first test (70 s); it now passes in 14 s and reports nothing. If it happens again, please record the OS, the Node version and the output of `--detectOpenHandles`.

**Not changed:** `packages/ui` (its tests import components at the top of the file, so compiling is already outside a test's clock) and `ci.yml`.

**Acceptance (Node 24, 4 CPUs, after the last code change):** the full mobile suite in one process (`npx jest -i`), 3 times in a row: 128 suites, 1,150 tests, all passed. `pnpm exec turbo run test --concurrency=4 --force`, twice, the first with the Jest cache cleared: 8 of 8 packages passed both times (mobile 1,150, ui 340, api 1,099 including its integration tests on Docker). Lint, typecheck, the API types, migrations and events checks, the five sweeps and `pnpm format:check` are clean.
**Device runs**

| Run | Branch | Result |
|---|---|---|
| Android 51010077941 | `ws9/batch-6` 1014d0e (includes this lane) | Nightly flows 42/42, screens 8/8 twice, test clock 2/2, aged account 4/5. `J7 monthly read` failed at Home after Done: batch 6 made Done offer the I09 sheet, and the flow, written on batch 5, didn't expect it. Flow updated to check the sheet; not yet re-run |

## Lane K, batch 8: device journeys for the rings and tiles (`ws9/e2e-batch8`, from `design/direction-ac` 676a7cb, 2026-12-22)

**Lanes B and C are in.** The branch was fast-forwarded to `ws9/batch-8` (f05c072), which holds both with their conflicts resolved, and the flows below were finished on it. Every kept testID survived.

### testIDs, for lanes B and C

`flow-ids.mjs` fails on the merged branch if one of the kept IDs goes.

| ID | Where | Ask |
|---|---|---|
| `home-bridge-open`, `home-bridge`, `home-bridge-scene` | Home's level card, its content, the drawing | **Keep**, though the bridge is gone: 7 flows and the app's own tests select them. The card keeps its existing words-only label |
| `level-scene`, `level-identity`, `reveal-ladder` | P-Level | **Keep** |
| `level-up`, `level-up-scene`, `level-up-title`, `level-up-done` | P-LevelUp | **Keep** |
| `rewards-badge-<code>`, `rewards-badge-sheet`, `rewards-badge-close` | Badge grid, P-BadgeSheet | **Keep** |
| `home-coins-open`, `home-coins`, `home-coins-pending`, `coin-mark` | Coin pill | **Keep** |
| `ladder-name-<identity>`, `ladder-sheet`, `ladder-sheet-close` | The tappable ladder on `ws8/coin-badges-ladder` | **Carry over** with the logic: `ladder-name-<identity>` on the row |
| `home-next-step` | Home's "Next step" row | **New** |
| `level-up-next` | "See what's next" | **New**: added by this lane (`LevelUpScreen.tsx`, no change in behaviour) |
| ~~`level-up-tick`~~ | The tick in the rings | Not needed: the rings are one image to a phone, so a flow can't see inside. The flows wait for "See what's next", which comes in once the tick is drawn; the tick itself is in the screenshots |

A new ID goes on the pressable element itself: iOS shows a button as one element and hides the IDs inside it (`home-streak`, iOS 51034253077).

### Built

| # | Item | Where |
|---|---|---|
| 1 | The level card's label is words only (no counts, no "ring", "arc" or "plank"); the card and the "Next step" row each open P-Level; a ladder row opens a sheet with that level's name and tagline | `home/02-money-level.yaml` |
| 2 | Level-up on the test clock: the rings, the tick (by waiting for what follows it) → See what's next → P-Level | `j07-level-up-clock/`, `e2e-nightly.yml` |
| 3 | A badge in the grid opens P-BadgeSheet (the flow from `ws9/e2e-batch7`) | `rewards/02-badges.yaml` |
| 4 | Screenshots, light and dark: `18-P-Home-level`, `19-P-LevelUp`, `77-P-Rewards-badges`. P-Level (`21`) and P-Rewards (`70`) were already in the pass | `screens/` |
| 5 | iOS swipe: the opened row is kept as `j04-swipe-open-ios.png` | `j04-delete-undo/` |
| 6 | From `ws9/e2e-batch7`, without its bridge art: Travel instead of Family, the add bar, the streak pill | cherry-picked |

**Undo:** no change needed. `j04-delete-undo/` uses Undo inside its 5 s, and fails if the toast is still there 10 s after it opens.

**Coin pill:** `home/01-pills-money-card.yaml` checks its label ("N coins … Opens rewards."). The leaf is hidden from screen readers, so it is only in the shot `20-P-Home`.

### Findings

- **`expo-symbols` can't just be removed** (lane H kept it). No code of ours imports it, but `expo-router` does, for the Android tab bar: `md="home"` calls `requireExpoSymbols`, which throws when the package is missing (it is an optional peer dependency there). iOS's `sf` names don't use it. Keep the package, or first give the four Android tabs a `src` or `drawable`. The shots `20-P-Home` show the tab bar on both platforms, in both themes.
- **iOS swipe: not checked on a simulator.** This lane has none; the screenshot in item 5 needs an iOS run and someone to look at it.
- **iOS sheets** (51034253077): fix on `ws3/ios-sheets-fix`. Rewards badges opens a sheet too, so it can fail on iOS without that branch.

**PROPOSED (docs silent):** P-LevelUp in the screenshot pass, and the test-clock level-up, both change J1's health cover to No and back to Yes, so the level ends where it was.

**Device runs:** none yet with the flows finished on 2026-12-22 at about 16:40 UTC. 51100438307 (Android) and 51100444821 (iOS) are on `ws9/batch-8` 52b7428, which has this lane's first half.

## Overnight 2026-12-22/23 (integrator)

_Branch `ws9/batch-8` from `design/direction-ac` 676a7cb. Updated each hour; newest wake-up last._

### Merged into `ws9/batch-8` (in order, `--no-ff`)

| # | Branch | Head | Conflicts and how they were resolved |
|---|---|---|---|
| 1 | `ws3/ios-sheets-fix` | e8476bd | none |
| 2 | `ws3/followups-b8` (lane H) | 4401936 | none |
| 3 | `ws6/covered-days` (lane G) | 5d258fb | none |
| 4 | `docs/batch8` (lane D) | 284a52d | `WS-3.md`: both sections kept (H, then D), shared code fence closed once |
| 5 | `ws8/followups-b8` (lane I) | 0a84537 | none |
| 6 | `ws7/rings` (lane B) | 6c24572 | none |
| 7 | `ws8/coin-tiles` (lane C) | 4571d27 | `WS-8.md`: both sections kept (I, then C). `packages/ui/package.json`: union, which is B's side (C adds only `react-native-svg`, already there). `pnpm-lock.yaml`: B's side, then `pnpm install` (no change) and `--frozen-lockfile` passes. `packages/ui/src/index.ts` merged cleanly with every export of B, C and H |
| 8 | `ws9/e2e-batch8` (lane K) | 876e3dd | none (`jest.resolver.js` was identical) |

Checks after the merges: every commit since 676a7cb is authored by Lacky Singh; the commit messages carry no tool attribution; `1c76b2a` is in no fetched ref (clone unshallowed first); no commit of `ws7/bridge-v2` or `ws8/coin-badges-ladder` is in the branch, and only two flow-only commits of `ws9/e2e-batch7` are (2cd5edb, f3ecb15, by patch-id; lane K's cherry-picks).

### Gate on 52b7428 (Node 24.24.0, pnpm 12.26.0)

```
$ pnpm turbo run lint typecheck build --continue   → Tasks: 19 successful, 19 total
$ pnpm --filter @paisaroll/ui test                 → Test Suites: 40 passed; Tests: 461 passed
$ pnpm --filter @paisaroll/contracts test          → Test Files 5 passed; Tests 41 passed
$ pnpm --filter @paisaroll/mobile test             → Test Suites: 2 failed, 148 passed, 150 total
                                                     Tests: 2 failed, 1424 passed, 1426 total
    known: home.test.tsx:404 and bridge/level.test.tsx:95 (no-quiz rings, owner question 1)
  then, run by hand because jest's exit stops the chain:
    API types match openapi.json · Database migrations match drizzle/ ·
    Analytics events match docs/product/events.md (83 client events) ·
    art-credits.test.mjs 7 passed · Art credits match assets/art (33 files)
$ apps/api: vitest run --project unit              → Test Files 22 passed; Tests 187 passed
$ apps/api: integration                            → not run: no container runtime here
$ node e2e/sweeps/no-score.mjs    → 214 files, 8977 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 214 files, 2280 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 88 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 218 files, 0 findings
$ node --test e2e/sweeps/*.test.mjs → 52 pass, 0 fail
$ node apps/admin/scripts/check-api-schema.mjs → Admin API types match admin-openapi.json
$ pnpm format:check               → All matched files use Prettier code style!
$ node e2e/sweeps/bundle-size.mjs apps/mobile/dist → ios 7.5 MB, android 8.6 MB of 10.0; art 492 KB of 4096
$ (apps/mobile) node scripts/licences.mjs --check dist → match the build (90 packages)
```

**Not run:** `maestro check-syntax`, `actionlint`, `gitleaks`. Downloading the three binaries was refused by this session's permission policy; it needs the owner's OK. CI's own lint jobs cover actionlint and gitleaks on the PR.

### Device runs

| Run | Platform | Commit | Result |
|---|---|---|---|
| 51100438307 | Android (`e2e-nightly.yml`) | 52b7428 | **75 of 76 passed** (batch 7: 70 of 72). Main flows 50/50; screenshots light 9/9, dark 8/9; aged-account flows 7/7, then the clock flows 2/2 and 1/1. The one failure is T2 (app) |
| 51119287908 | Android (`e2e-nightly.yml`) | 9245d37 (before T2) | **74 of 77 passed**. Main flows 48/50; screenshots light 8/9, dark 9/9; aged 9/9. Failures: Screens spends (T2: logcat SIGSEGV at 18:08:36, the same GWP-ASan stack); J7 level-up (launcher showing 8 s after launch) and Rewards (blank `android:id/content` 2 s after launch), both probably T2 too, but logcat's buffer only starts at 18:07, so it can't show |
| 51164682285 | Android | 7407455 (T2, Rewards fix) | **77 of 77 passed**, run conclusion success. Main flows 50/50; screenshots light 9/9, dark 9/9; aged flows all passed; no `Fatal signal` in logcat. Rewards passes with the relaunch fix |
| 51164687421 | iOS | 7407455 (Rewards fix) | **69 of 69 passed**, run conclusion success (batch 7: 54 of 65). Main flows 46/46; screenshots light 9/9, dark 9/9 (68 shots each); aged flows all passed. The api log still has four `verify 400`s, each followed by a 200 (21:28:44, 21:55:46, 22:09:36, 22:20:00), so T3 still happens but didn't fail a flow this time |
| 51198346893 | iOS | 3897c13 | **66 of 69**. Main 43/46, screenshots 18/18 (aged flows not in this run's log). Failures: J15 plan inputs (`paisaroll://plan` opened, the app still on Home after the 10 s wait), J4 daily habit (Home still on `loaded-skeleton` when the 10 s wait for `add-button` ran out), Bucket category to entries (expects ₹250 spent; J4's ₹10 never saved, so a cascade of J4). All three passed in 51164687421. **The api log now names T3's 400s: `consents_required`** |
| 51198351802 | Android | 3897c13 | **76 of 77**. Main flows 49/50, screenshots 18/18, aged and clock flows all passed, no `Fatal signal`. The one failure is T4 (J1 quiz branches); OTP verifies all 200 |
| 51213069689 | Android | abb5546 (T4 diagnostics) | **77 of 77 passed**, success. Main 50/50, screenshots 18/18, aged and clock all passed; no app death, so T4's new output had nothing to print |
| 51100444821 | iOS (`e2e-nightly-ios.yml`) | 52b7428 | **49 passed, 15 failed, 7 not run** (batch 7: 54 of 65). Main flows 31/46; screenshots light 9/9, dark 9/9 (68 shots each); the aged-account step stopped at its first fixture (psql exit 3: `+919000000002` was never set up, see J2). The sheets that didn't show in batch 7 all showed (`ws3/ios-sheets-fix` works). Failures: Rewards (flow), J2 (T3), and 13 flows after J2 that were never signed in (cascade of T3) |

### Failures and verdicts

| Run | Flow | What the log shows | Verdict | Action |
|---|---|---|---|---|
| 51198351802 | J1 quiz branches (Android) | `start-again-confirm` tapped at 00:09:11, then `quiz-step-1` never shows; the hierarchy is the launcher. `focus.log`: pid 17685 with the app's window at 00:09:11, `pid=` empty and the launcher focused at 00:09:16. The app's process died. `startAgain` in `RevealScreen.tsx:178` only closes the sheet, clears the draft and `router.replace('/quiz')`. No app code changed since 7407455 (77 of 77), and this flow passed in the three Android runs before. Logcat for 00:09 isn't in the job log: Diagnostics prints only the last 200 JS lines and 150 process lines | **App** (process death, intermittent, cause unknown)  (a) **done**: `ws9/t4-crash-diagnostics` d4d1e4c merged (matches `paisaroll\.app`; tested on 51100438307's real crash line: it starts a block, another app's death doesn't). (b) open: the builder's lead is that `router.replace` unmounts the ConfirmSheet's Modal mid-exit; if the next failure shows a FATAL EXCEPTION there, navigate from the sheet's `onClosed` | T4 |
| 51100444821 | Rewards (iOS) | `home-coins-open` is in the hierarchy at [16,121][125,161], but the assert fails in 3 s, before Home had settled (correction, 07:56 IST: the `AdditionalDimmingOverlay` I first blamed is in every iOS hierarchy, passing ones too, so it wasn't a sheet). Rewards starts with a bare `launchApp`. The flow just before it, Home pills, passes because it starts with `common/relaunch.yaml`, which closes P-NotifPrime ("shows on Home after a user's first entry until it's answered") and waits for `home-greeting` | **Flow** | Fixed in 13983d0: Rewards now starts with `runFlow: ../common/relaunch.yaml`. flow-ids, flow-order and sweep tests clean |
| 51100444821 | J2 skip path (iOS) | Inside `common/sign-in.yaml`: `consents-age` never shows. The api log: `17:15:09 POST /auth/otp/send 202`, `17:15:15 POST /auth/otp/verify 400`, and no second verify. The flow types the right test code (`246810`). On iOS, 3 of 6 verifies returned 400 (J1 16:33:06, which got a 200 at 16:33:32 without the flow typing again; J20 17:00:40; J2 17:15:15). Both Android runs: no 400 | **App, probably** (iOS OTP screen); unconfirmed | T4 | (a) `ws9/t4-crash-diagnostics` 4e2ccb6 sent back: its pattern `com\.paisaroll\.app` misses native crashes, whose lines carry the truncated name `(m.paisaroll.app)` (tested on 51100438307's line: 0 matches; `paisaroll\.app`: 1). (b) The builder's lead: `router.replace` unmounts the ConfirmSheet's Modal mid-exit; if (a) shows a FATAL EXCEPTION there, navigate from the sheet's `onClosed` | The app's process died just after "Start again" on the reveal (J1 quiz branches, Android 51198351802), once in four Android runs. No cause is visible: the nightly's Diagnostics step prints only `tail -200` and `tail -150` of `app-js.log`, so a death early in the run is cut off. The same gap hid the cause of 51119287908's J7 and Rewards failures | `focus.log` 00:09:11–00:09:16; `.github/workflows/e2e-nightly.yml:326-341` | (a) CI: in Diagnostics, also print every `has died`, `Fatal signal`, `FATAL EXCEPTION` and `ANR in` line of `app-js.log` for `com.paisaroll.app`, with about 40 lines after each, whatever the tail. (b) App: once (a) shows the cause, fix it; until then, watch for it in the next runs |
| T3 | **Closed, not a bug.** Run 51198346893 names the code: every `verify 400` is `consents_required`, the api's designed answer for a new account before consents. The app then shows P-Consent and verifies again (200), as `otp.tsx` does for `consentsRequired`. The original J2 failure (51100444821) was P-Consent not showing within `sign-in.yaml`'s 20 s wait for `consents-age`, once in 4 iOS runs; no hierarchy was kept for it. Garbled typing is ruled out | 51198346893 api log 00:16:46, 00:44:44, 01:00:03, 01:11:34 | None; watch J2 on iOS |
| 51100444821 | J1 returning number, J4 ×6, J19 prompt, J5 freeze, J15 salary change, J9 friend, J14 export, J13 deletion (iOS) | Each failed in 2–17 s, right after J2. They expect J2's account (`+919000000002`) or J1's signed-in state; no hierarchy or error line for them | **Cascade of T3**, not separate faults | Re-run after T3 |
| 51119287908 | Rewards, J7 level-up (Android) | The app is blank or gone within 2–8 s of `launchApp`; no logcat for that time | **App (T2), probably** | T2 is merged; the next run checks it |
| 51100438307 | Screens insights (dark pass) | `relaunch.yaml`: `home-greeting` not visible; the hierarchy is the launcher. Logcat at 16:57:19: `Fatal signal 11 (SIGSEGV), code 2 (SEGV_ACCERR)` in `com.paisaroll.app`, process uptime 2 s; backtrace `android_unsafe_frame_pointer_chase` ← `gwp_asan::…RecordBacktrace` ← `GuardedPoolAllocator::deallocate` ← `libhermesvm.so` … `hoost_make_fcontext`. The same screens passed in the light pass | **App** (native, intermittent: 1 of about 76 launches) | T2 |

### Triage for the builder

| # | State | What | Evidence | Suggested fix |
|---|---|---|---|---|
| T3 | **diagnosing**: the builder showed it isn't a double submit (J1's second verify got 200 with no new send, so the first carried a wrong code; the iOS SMS listener is Android-only). The likely cause is garbled typing on iOS. The api's request log now records the answered error code (`ws2/t3-request-log-code`, merged), so the next iOS run shows `otp_invalid` or `invalid_request` | On iOS, `POST /auth/otp/verify` returns 400 for the correct test code in about half the sign-ins (3 of 6 in run 51100444821; 0 on Android). In J1 the app then sent a second verify that got 200, 26 s later, without the flow typing again | Run 51100444821 api log 16:33:06, 17:00:40, 17:15:15; `app/(auth)/otp.tsx:74-81` and `:108-112` | Find the 400's error code first; the e2e request log shows none for it. Suspects: two submit paths, `onChangeText` at 6 digits and `listenForOtp` (iOS `oneTimeCode`), with `busy` read from state, so two calls can pass the guard together and the second gets 400 once the first has used the code. Or Maestro's fast typing on iOS reaching `onChangeText` as a garbled 6 digits. Suggested: a ref-based in-flight guard in `submit`, with a jest test that fires both paths at once |
| T2 | **fixed for end-to-end builds; Android 51164682285 had no crash in 77 flows** (`ws3/t2-gwpasan` 5983d5b, merged); store builds wait for owner question 21 | Native crash at launch, about 1 launch in 100 on the Android 14 x86_64 emulator: Android's sampled memory checker (GWP-ASan) trips on a free inside Hermes. The same stack as batch 7's run 51034247387, reported then only on `ws9/e2e-batch7` (held out), so the request to WS3 never reached a merged branch. Matches Hermes issue #2225 (React Native 0.88.1) | Run 51100438307, logcat 16:57:19 (above); `git grep -i gwpAsan` finds nothing | **PROPOSED:** a config plugin in `apps/mobile/plugins/` (like `with-e2e-cleartext.js`) that sets `android:gwpAsanMode="never"` on `<application>`, for all builds, since phones on Android 14+ sample about 1% of launches too. The cost is losing GWP-ASan's memory-bug reports. Needs WS3's agreement; owner question 21 |
| T1 | **done**, `docs/t1-bridge-copy` 21c3e81 merged | CL 105's two strings changed in the app (`ws7/bridge-copy`), but three product docs still quote the old ones | `docs/product/copy-style.md:77`, `docs/product/prd-v1.md:282` and `:855` | Change the three quotes to "You're at the top level. Keep it this way." and "Something changed in your money level…" (docs only) |

### Builder branches merged

| Branch | Head | Gate before merge | Notes |
|---|---|---|---|
| `docs/owner-decisions-1223` | b637a96 | docs only; author, attribution and `1c76b2a` checks clean | conflict-log 105 |
| `ws7/bridge-copy` | 7cde61d | as below (a8f8834) | Changes two exact-string assertions (`monthly-read.test.tsx:332`, `reveal/model/copy.test.ts:144`) to CL 105's decided copy: a copy change, not a weakened test |
| `docs/batch9-catchup` | cfd1bc7 | as below (d451bf4) | Docs drift from lanes D and I; `coveredDays` description changed in `packages/contracts` (description text only; `pnpm openapi` regenerates with no diff; mobile `schema.d.ts` matches). Does not cover T1 |
| `ws8/ix-in3` | 4fc62b7 | as below (d451bf4) | Interaction item IN3 (CL 105). Adds 3 tests to `insights.test.tsx`; no existing test line removed or changed |
| `ws3/outbox-review` | e79d174 | as below (0e43384) | WS3's review of lane I's outbox. `prediction.ts` reads the no-spend mark's own sync state. Log-out and delete warnings say "change(s)" instead of "entry/entries", since deposits and no-spend marks wait too. Changes one existing exact-string expectation in `you.test.tsx` to the new PROPOSED wording, and adds 4 tests. The wording is a copy choice, not a decided one: owner question 12 |
| `ws7/ix-ci2` | 3c971f1 | as below (4fa7882) | CI2 (CL 105): the check-in's "One thing to try" card gets one button that opens its step. Adds tests only |
| `ws8/ix-gl2` | dc84a35 | as below (4fa7882) | GL2 (CL 105): with no custom goals, P-Goals shows the six goal tiles. Adds tests only. **Flow files changed:** `e2e/flows/j16-goals/flow.yaml` (starts from the Trip tile, `goal-start-trip`, instead of `new-goal`) and `e2e/flows/README.md`. Merge conflicts: `screens.md`, where I took GL2's P-GoalEdit row (adds `?tile=`, otherwise the same) and `docs/batch9-catchup`'s P-Deposit row; `WS-8.md`, where I kept both sections |
| `ws8/ix-vo1` | a02e421 | as below (4fa7882) | VO1 (CL 105): example chips to tap on an empty "Type it like a message", plus a new `ActionChip` in `packages/ui`. Adds tests only. `WS-8.md` conflict: kept all sections |
| `docs/t1-bridge-copy` | 21c3e81 | `pnpm format:check` clean; no-score and copy-words 0 findings; no old bridge strings left in `docs/product` | T1: copy-style.md §3.1 and prd-v1.md rows quote CL 105 |
| `ws3/ix-yo1` | 2cefc87 | as below (merge of 2cefc87) | YO1 (CL 105): icon tiles and three group headings on P-You (groups, icons and heading style PROPOSED). Rebuilds both Material Symbols fonts with 11 new icons (about 2.6 KB each; the commit message says 13). Any later font change must rerun `build-material-symbols.py` with the union icon list, not merge the binaries. Adds tests only |
| `ws7/ix-ci1` | 0e39479 | as below | CI1 (CL 105): pictures on the check-in's first two cards. **Contract change** (additive, optional, no migration): `Checkin.weekDays` (7 × `StreakDay`) and `spending.lifestylePlannedPaise` (`Paise`, nullable) in `packages/contracts/src/routes/rewards.ts`. The orchestrator confirmed it authorised both fields (16:26 UTC). Adds tests only, including an api integration test I couldn't run here (no Docker); the builder reports the full api vitest at 1110 passed with Postgres |
| `ws9/e2e-overnight` | 5f71002 | as below | Flows for CI1, CI2 and YO1. **Flow files changed:** `e2e/flows/j05-checkin/flow.yaml` (Your week's strip; the try-next button when it shows, then relaunch and reopen by link), `e2e/flows/you/01-you-tab.yaml` (YO1's three headings by text), `e2e/flows/README.md`. Every test ID it uses exists in `apps/mobile/src` |
| `ws8/ix-in2` | 2c3c250 | as below (10da08b) | IN2 (CL 105): tap a bucket's bars to see the amount and that month's entries. Adds tests only |
| `ws8/ix-gd1` | a96bc5a | as below (10da08b) | GD1 (CL 105): slide a goal's finish date and see the monthly amount. Adds tests; the one removed line in `goals.test.tsx` is its import, now with `fireEvent` |
| `ws8/ix-mr1` | f7ef1fc | as below (10da08b) | MR1 (CL 105): the monthly read's biggest day and top category open their entries. Adds tests only |
| `ws8/ix-vo2` | 77196e5 | as below (10da08b) | VO2 (CL 105): fill a missing amount in the message's list (`AmountInput` change in `packages/ui`). Adds tests only |
| `ws8/ix-gd2` | 386dc8b | as below (10da08b) | GD2 (CL 105): this month's amount and the last deposit offered when adding money. Adds tests only |
| `ws8/ix-review-fixes` | 7a68aa5 | as below (1d63da7) | The builder's review of the lane's branches. Adds GD1's specified "Pick a date" link on the slider card, which opens P-GoalEdit and is off when offline, with test ID `goal-date-pick`. Adds 1 test. The IN2 finding is owner question 18; the VO1 finding was withdrawn |
| `ws3/t2-gwpasan` | 5983d5b | as below (5f3f28e) | T2. `plugins/with-e2e-gwp-asan.js` sets `android:gwpAsanMode="never"` only when `E2E_CLEARTEXT=1`, the flag the nightly already sets at prebuild, so store builds are unchanged. The `android-manifest` sweep now fails `never` unless `--e2e`. The app's test script also runs the plugin's 3 tests. Adds tests only |
| `ws9/e2e-batch8` (again) | dfbdc50 | as below (41a71fd) | Lane K's finish on lanes B and C: journeys for the Next step row, the ladder sheet and the level-up rings. The one app change adds `testID="level-up-next"` to P-LevelUp's button. **Flow files changed:** `home/01-pills-money-card.yaml`, `home/02-money-level.yaml`, `j07-level-up-clock/flow.yaml`, `j07-salary-day/flow.yaml`, `screens/02-home-plan.yaml`, `screens/09-level-up.yaml`, `e2e/flows/README.md` |
| `ws2/t3-request-log-code` | 11e8258 | as below (079c508) | T3 diagnosis: the api's request log line carries the `code` of an error answer, and nothing from the request. Adds 3 integration tests (not runnable here, no Docker; the builder reports 1113 passed with Postgres) and an observability.md row |
| `ws9/t4-crash-diagnostics` | d4d1e4c | YAML parses; Prettier clean; its awk run on a sample with 51100438307's real crash line; the builder ran actionlint and shellcheck (only the existing SC2337) | T4 (a): the Android Diagnostics step prints every death or crash of the app with the 40 lines after it |

Gate on a8f8834 (both merged): mobile lint and typecheck exit 0; `pnpm --filter @paisaroll/mobile test` → Tests: 2 failed, 1424 passed, 1426 total (the known two only); no-score 8977 strings 0 findings; copy-words 2280 strings 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; a11y 218 files 0 findings; `pnpm format:check` clean. No flow file changed.

### Owner questions (open; nothing built for them)

1. No-quiz rings: empty, or 8 filled pieces (`home.test.tsx:404`, `bridge/level.test.tsx:95`). Still open.
2. Locked badge tile: grey needs a new colour token; the tile is pale blue now.
3. The "New" tag on badges: build it, or drop it?
4. Wording for a short first month on the monthly read.
5. A milestone from a queued deposit that syncs within 5 minutes is never announced.
6. Deposits that cross salary day are refused: same 7-day allowance as entries?
7. ~~The two strings that name the bridge.~~ Decided (CL 105), built in `ws7/bridge-copy`, merged.
8. ~~Trimming the artist brief.~~ Decided (CL 105): A1–A4 and A10 dropped.
9. Interaction-pass items 11–27: 11–18, 21, 23, 26, 27 approved (CL 105); 19, 20, 24, 25 not approved.
10. ~~Allow this session to download `maestro`, `actionlint` and `gitleaks`.~~ **Closed:** the orchestrator ran them on 9b63e96: `maestro check-syntax` 85 files, 0 errors; actionlint clean apart from the known SC2337; gitleaks over `origin/main..HEAD` no leaks. They are re-run on the final head in the morning.
12. **New (copy):** the unsynced warnings on Log out and Delete my account now say "N change(s) hasn't/haven't synced yet" (`ws3/outbox-review`), because the count includes goal deposits and no-spend marks, not only entries. Both the old and new wording are PROPOSED (offline-sync §12, journeys J12 step 8). The builder says the owner asked for it; this log can't confirm that. **Recommendation:** keep "changes"; "entries" was wrong whenever a deposit was waiting.
13. **New (from IN3):** show the bucket amount as "₹780 of ₹8,500" (the sketch) or keep "Planned ₹8,500 · Spent ₹780"? Changing it means changing an existing test and components.md §17. **Recommendation:** keep the current line until the owner looks at the renders in `WS-8.md`.
14. **New (from GL2):** drop the picture and **New goal** from the tile screen? "Something else" does nearly the same job. Changing it means changing three existing tests. **Recommendation:** drop **New goal** and keep the picture.
15. **New (from VO1):** "chai" isn't in the category dictionary, so tapping the doc's own example gives "Other · Check category". Add chai to Food, or change the example? **Recommendation:** add it to the dictionary (WS5/WS1).
16. ~~**(CI1, blocked)**~~ **Unblocked:** built with an additive contract change in `ws7/ix-ci1`, merged; the orchestrator confirmed the contract change. Original note: the check-in cards have no per-day week states and no planned lifestyle amount, so CI1 needs a contract change (orchestrator, `contract-change`). Build it in a later batch?
17. **New (PL2, blocked):** PL2 folds the "At the start" and "Added" rows, but an existing `plan.test.tsx` expectation reads them on first view. Changing that test needs the owner's OK. **Recommendation:** allow it; the test describes the old layout, not a rule.
18. **New (from IN2):** **See entries** opens all of that cycle's entries, not only the bucket's. PRD §6.11's bucket filter on P-EntryList isn't built. Build it? **Recommendation:** yes, as a small follow-up.
19. **New (from GD1):** should P-GoalEdit get a date picker? Without one a goal can't finish more than 24 months out (12 at creation). **Recommendation:** keep the slider for V1 and revisit if users ask.
20. **New (from VO2):** with the amount box there, should the line under it be only "Add an amount"? It needs two existing tests changed. **Recommendation:** yes.
21. **New (T2):** turn off Android's sampled memory checker (GWP-ASan) for the app, to stop a rare Hermes crash at launch? It loses that checker's memory-bug reports. **Recommendation:** yes for all builds until Hermes fixes #2225; revisit on the next React Native upgrade.
11. ~~(docs)~~ **Closed:** `docs/batch9-catchup` updated components.md §33 (line 628 now says the CL 102 rule is built). Original note: lane D's components.md §33 still lists CL 102 under "Not in the code yet", and lane D's concern 1 says the same; lane H built it, and both are now in this branch. One line for the docs owner to update.

Gate on d451bf4 (`docs/batch9-catchup` and `ws8/ix-in3` merged): contracts 41 passed; `pnpm openapi` → no diff; mobile lint 0, typecheck 0; `pnpm --filter @paisaroll/mobile test` → Tests: 2 failed, 1427 passed, 1429 total (the known two only); API types match openapi.json; Admin API types match; no-score 8996 strings 0 findings; copy-words 2283 strings 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; a11y 218 files 0 findings; `pnpm format:check` clean. No flow file changed.

`docs/plans/STATUS.md` rewritten on this branch (Job 5) to match `main` (batch 5), `ws9/batch-7` and `ws9/batch-8`.

Gate on 0e43384 (`ws3/outbox-review` merged): mobile lint 0, typecheck 0; `pnpm --filter @paisaroll/mobile test` → Tests: 2 failed, 1431 passed, 1433 total (the known two only); no-score 8996 strings 0 findings; copy-words 2283 strings 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; a11y 218 files 0 findings; `pnpm format:check` clean. No flow asserts the warning text.

Gate on 4fa7882 (`ws7/ix-ci2`, `ws8/ix-gl2`, `ws8/ix-vo1` merged): ui and mobile lint 0, typecheck 0; `pnpm --filter @paisaroll/ui test` → Tests: 468 passed; `pnpm --filter @paisaroll/mobile test` → Tests: 2 failed, 1438 passed, 1440 total (the known two only); API types, migrations, events (83) and art credits (33) match; no-score 9032 strings, copy-words 2294 strings, a11y 219 files, all 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; sweep tests 52 pass; `pnpm format:check` clean. The orchestrator re-ran the binary checks on 3fd31c1: `maestro check-syntax` 85 files, 0 errors, including `j16-goals`; gitleaks found no leaks.

Interaction items split (orchestrator, 2026-12-22 16:06 UTC): builder CI2, CI1, PL2, YO1; owner lane IN3, VO1, GL2, MR1, GD1, IN2, VO2, GD2.

Gate after merging `ws3/ix-yo1`: ui and mobile lint 0, typecheck 0; ui Tests: 468 passed; mobile Tests: 2 failed, 1439 passed, 1441 total (the known two only); API types, migrations, events (83) and art credits (33) match; no-score 9076 strings, copy-words 2298 strings, a11y 219 files, all 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; `pnpm format:check` clean; rebuilt mobile (`turbo run build --force`): bundle-size android 8.6 MB, ios 7.5 MB of 10, art 492 KB of 4096; licences match the build (90 packages).

Gate after merging `ws7/ix-ci1`: contracts, api, mobile and admin typecheck 0; contracts, api and mobile lint 0; contracts Tests 41 passed; `pnpm openapi` gives no diff; api unit Test Files 22 passed, Tests 187 passed (integration not run: no Docker here); mobile Tests: 2 failed, 1445 passed, 1447 total (the known two only); API types, migrations, events (83), art credits (33) and admin API types match; no-score 9092 strings, copy-words 2304 strings, a11y 219 files, all 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; `pnpm format:check` clean.

Gate after merging `ws9/e2e-overnight`: flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; no-score and copy-words 0 findings; sweep tests 52 pass; `pnpm format:check` clean. `maestro check-syntax` was not run here; the orchestrator runs it.

Gate on 10da08b (`ws8/ix-in2`, `ix-gd1`, `ix-mr1`, `ix-vo2`, `ix-gd2` merged; only conflicts were `WS-8.md` sections, all kept): ui and mobile lint 0, typecheck 0; ui Tests: 471 passed; mobile Tests: 2 failed, 1465 passed, 1467 total (the known two only); API types, migrations, events (83) and art credits (33) match; no-score 9201 strings, copy-words 2324 strings, a11y 221 files, all 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; `pnpm format:check` clean. No flow file changed. All 12 approved interaction items are now merged except PL2 (blocked, question 17).

Orchestrator binary checks on fbe8f0e: `maestro check-syntax` 85 files, 0 errors (including `j05-checkin` and `you/01-you-tab`); gitleaks no leaks; authors and commit messages clean.

Gate on 1d63da7 (`ws8/ix-review-fixes` merged): mobile lint 0, typecheck 0; mobile Tests: 2 failed, 1466 passed, 1468 total (the known two only); API types and events match; no-score 9207 strings, copy-words 2325 strings, a11y 221 files, all 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; `pnpm format:check` clean.

**Wake-up 22:07 IST:** setup fine (Node 24.24.0, pnpm 12.26.0, clone in step with origin). No new code branches. `ws9/overnight-builder-report` (the builder's running report) gets merged with the morning report. Nightlies 51100438307 (Android) and 51100444821 (iOS) are still in their first flow step on 52b7428.

Gate on 5f3f28e (`ws3/t2-gwpasan` merged): mobile lint 0, typecheck 0; mobile Tests: 2 failed, 1466 passed, 1468 total (the known two only); API types, migrations, events and art credits match; `node --test scripts/art-credits.test.mjs plugins/with-e2e-gwp-asan.test.mjs` → 10 pass, 0 fail; `E2E_CLEARTEXT=1 npx expo config --type introspect` shows `gwpAsanMode: 'never'`, and without the flag there is no `gwpAsanMode`; sweep tests 53 pass; five sweeps 0 findings; `pnpm format:check` clean. Android run 51119287908 started before this merge; the next Android run checks T2.

**Wake-up 23:07 IST.** Setup fine. Merged lane K's two new commits (above). Gate on 41a71fd: mobile lint 0, typecheck 0; mobile Tests: 2 failed, 1466 passed, 1468 total (the known two only); five sweeps 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; sweep tests 53 pass; `pnpm format:check` clean. `maestro check-syntax` not run here (the orchestrator's check). iOS 51100444821: its main-flow step has failed and the job is now in the screenshot pass, so the log can be read once the job ends. Android 51119287908 is in its main flows.

**Wake-up 02:07 IST (23 Dec).** The container survived; Node 24 is on `/opt/node24`. No new branches to merge. Read iOS 51100444821 and Android 51119287908 (rows above). Fixed the Rewards flow (13983d0). Sent T3 to the builder. Re-running both nightlies on the head, which has T2 and the Rewards fix.

Gate on 079c508 (`ws2/t3-request-log-code` merged): api lint 0, typecheck 0, build 0; api unit Test Files 22 passed, Tests 187 passed; `pnpm format:check` clean. iOS 51164687421, already running on 7407455, doesn't have this; the iOS run after it will.

**Wake-up 03:07 IST (23 Dec).** Setup fine; nothing new to merge apart from the builder's running report (it goes in with the morning report). Android 51164682285: its main-flows step passed, and it is in the screenshot pass. iOS 51164687421 is in its main flows.

**Wake-up 04:07 IST (23 Dec).** Nothing new to merge apart from the builder's running report. iOS 51164687421: its main-flows step passed (the run before had 15 failures there, J2 and its cascade), so T3 is intermittent; the run is in the screenshot pass.

**05:00 IST (23 Dec): morning report** written (`docs/plans/status/overnight-2026-12-23.md`). Merged `ws9/overnight-builder-report`. iOS 51164687421 passed 69 of 69. Full gate on d10be2f clean apart from the known two. Runs 51198346893 (iOS) and 51198351802 (Android) are going on 3897c13.

**Wake-up 05:07 IST (23 Dec).** Nothing new to merge. Runs 51198346893 (iOS) and 51198351802 (Android) on 3897c13 are still building the app. The orchestrator's final checks on 2251d61 passed (recorded in the overnight report).

**Wake-up 06:07 IST (23 Dec).** Nothing new to merge. Android 51198351802 (3897c13): its main-flows step failed, and the log can be read once the job ends (it is in the screenshot pass). iOS 51198346893 is in its main flows.

**06:40 IST.** Merged the T4 diagnostics. Started Android on db89cea so that the next death, if any, is visible.

**Wake-up 07:07 IST (23 Dec).** Merged the builder's updated report. iOS 51198346893 (3897c13): its main-flows step failed; the log can be read when the job ends (it is in the screenshot pass). Android 51213069689 (abb5546) is in its main flows.

**07:56 IST (23 Dec).** iOS 51198346893 read: 66 of 69, with two intermittent iOS timeouts (J15's link, J4's Home skeleton) and one cascade. Neither is a flow fault I can fix without lengthening waits on a single failure, so I left the flows as they are. T3 closed (`consents_required` is the designed answer).

**Wake-up 08:07 IST (23 Dec).** Merged the builder's report update (its T3 diagnosis corrected to `consents_required`). No other new branches; no runs in flight.

**08:40 IST (23 Dec).** The orchestrator merged conflict-log row 106 (the owner's decisions on questions 1–21), Q1, Q21, PL2 (`ws7/ix-pl2`), Q18 (`ws8/entries-bucket-filter`) and the manifest-sweep fix for Q21 itself, up to 873302d; its nightlies are Android 51232033673 and iOS 51232037125. I merged `ws1/chai-food` d7e16e8 (Q15: chai is Food; engine test +1; no `1c76b2a`, author Lacky Singh). The same code, without the sweep fix, was gated green on 1c85266: turbo 19/19; engine 505 passed, 1 skipped; ui 471; contracts 41; api unit 187; mobile exit 0, Test Suites 150 passed, Tests 1470 passed; five sweeps 0 findings; admin API types match; format clean. After the sweep fix: sweep tests 53 pass, 0 fail; engine 505.

**09:00 IST (23 Dec).** The orchestrator cancelled its runs on 132175f (51232033673, 51232037125) and re-dispatched them on 873302d: Android 51232960125, iOS 51232963485. 873302d has the same code as the head apart from chai (Q15) and status docs.

**09:05 IST (23 Dec).** Merged `ws8/vo2-add-amount` f4cc930 (Q20: only "Add an amount" under an empty amount box; two `voice.test.tsx` expectations changed per row 106) and `ws8/gl2-no-new-goal` c3f4368 (Q14: no **New goal** on the empty tile screen; two empty-state expectations changed per row 106; `j16-card-add-money` and `screens/05-goals` wait for `new-goal` only once goals exist, so they are unaffected). No `1c76b2a`, author Lacky Singh. Gate on a954006: mobile lint 0, typecheck 0, `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 150 passed, Tests 1470 passed; five sweeps 0 findings; flow-ids and flow-order clean; format clean. No new nightly until the remaining branches are in (orchestrator).

**09:10 IST (23 Dec).** Merged `ws8/short-first-month` e8ec007 (Q4: J7's wording "Your first month was short, so this read covers {n} days."; three expectations follow the wording, and the "not shown" check's pattern is lowercased so it still matches the new sentence). Gate: mobile lint 0, typecheck 0, mobile test exit 0 (see below); sweeps 0; format clean.
Tests:       1470 passed, 1470 total

**09:15 IST (23 Dec).** Merged `ws3/locked-grey-token` 706e606 (Q2: new token `surface.neutral`, light #ECECEE, dark #36343A, declared contrast pair; locked badge tiles use it; two expectations changed, each citing owner question 2 and row 106) and `docs/drop-badge-new-tag` 6900564 (Q3: no "New" tag in V1, docs only). Gate on 2a2be49: turbo lint and typecheck 16/16; design-tokens Tests 107 passed; ui Tests 471 passed; mobile test exit 0, Tests 1470 passed; sweeps 0 findings; format clean. New today (orchestrator): lane S (security) and lane A (accessibility) branches, to be gated the same way. A branch that edits an existing test without citing an owner decision is rejected.

Lanes E (end-to-end coverage and reliability: `ws9/e2e-reliability`, `ws9/e2e-ix-batch8`, `ws9/e2e-coverage-*`, `ws7/testid-*`, `ws8/testid-*`) and P (load and performance: `ws9/load-*`, `ws2/perf-*`, `ws6/perf-*`, `ws8/perf-*`) also start today (orchestrator). `db-proposal/*` branches are never merged here; they wait for the orchestrator.

**09:20 IST (23 Dec).** Merged `ws8/queued-deposit-milestone` 5045e45 (Q5: a queued deposit that reaches the server within 5 minutes of being saved shows its milestone sheet in the app; later ones keep N15 only; no push. Touches `core/outbox` and `app/_layout.tsx`. Adds tests only). Gate on c3e9474: mobile lint 0, typecheck 0, mobile test exit 0, Test Suites 151 passed, Tests 1474 passed; sweeps 0 findings; flow-ids 88 files 0 unknown (the milestone sheet keeps its test IDs); flow-order clean; format clean. PROPOSED in it: the 5 minutes are measured by the phone's clock.

Lanes R (rules conformance: `ws1/conf-*`, `ws6/conf-*`, `ws8/conf-*`), M (statement parser: `ws5/*`), D (doc/code drift: `docs/drift-*`, `ws*/drift-*`) and W (admin and platform: `ws10/*`, `ws2/*`) also start today (orchestrator). `proposal/*` and `db-proposal/*` branches are never merged here.

**09:30 IST (23 Dec).** Merged `ws6/deposit-late-allowance` b78a6c8 (Q6: a deposit dated in the cycle just closed is accepted until salary day + 6, as entries are, per CL 63; withdrawals stay in the current cycle). One existing integration test moves its refused date to an older cycle and now also checks that the late date is accepted, citing owner question 6 and row 106. In the merge, `offline-sync.md` §11's deposit paragraph kept both new sentences (Q5's and Q6's). **That completes the owner-approved builder queue:** Q2, Q3, Q4, Q5, Q6, Q7 (PL2), Q8 (Q18), Q11 (Q14), Q12 (Q15), Q14 (Q20). The builder's Q numbers are the orchestrator's order; the owner-question numbers are in brackets.

Full gate on 861b86d, all green: `pnpm install --frozen-lockfile` done; turbo lint, typecheck and build 19/19; engine 505 passed, 1 skipped; design-tokens 107; ui 471; contracts 41; api unit 187; `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 151 passed, Tests 1474 passed; five sweeps 0 findings; flow-ids 88 files 0 unknown; flow-order 3 configs 0 problems; sweep tests 53 pass; admin API types match; `pnpm format:check` clean; bundle ios 7.6 MB, android 8.6 MB of 10, art 492 KB; licences match (90). Every author since 676a7cb is Lacky Singh; no attribution lines; `1c76b2a` absent. Not run here: api integration tests (no Docker; the builder reports 1114 passed with Postgres).

**09:35 IST (23 Dec). Batch-8 release candidate: d0a97ae.** Merged the builder report e341029 (docs only). The code is identical to 861b86d, gated green above. RC nightlies on cdc5375 (same code): Android 51236722317, iOS 51236726003.

**09:52 IST (23 Dec).** The orchestrator's runs on 873302d were cancelled: Android 51232960125 after 15 flows passed and 0 failed (no app death in the new crash section), and iOS 51232963485. The release-candidate runs on cdc5375 are live: Android 51236722317 running, iOS 51236726003 pending.

**10:00 IST (23 Dec). Release candidate: cdc5375** (orchestrator). Its checks pass: `maestro check-syntax` 85 files, 0 errors; actionlint clean apart from SC2337; gitleaks on `origin/main..HEAD` no leaks; 283 commits, all Lacky Singh, no attribution lines; `1c76b2a` absent. The commits after it on this branch (the builder report and these status notes) are docs only. From now on, lane branches go to `ws9/batch-9`, off cdc5375, so the candidate stays fixed. `ws9/batch-8` gets only the result of its two nightlies (51236722317, 51236726003).

**12:15 IST (23 Dec). Release-candidate nightlies on cdc5375:**

| Run | Platform | Result |
|---|---|---|
| 51236722317 | Android | **77 of 77, success.** Main 50/50, screenshots 18/18, aged and clock flows all passed |
| 51236726003 | iOS | **60 of 69.** Main flows **46/46**, the first full iOS main pass. Dark screenshots 9/9; aged flows all passed. **Light screenshot pass 0/9**: "Screens signed out" tapped `reveal-how` at y 794–842 of an 844-pt screen, the bottom edge, where the home-indicator zone can swallow a tap, and the How-we-calculated sheet never opened. The other 8 light flows then failed because J1's user wasn't signed back in (cascade). The same flows passed in the dark pass |

Verdict: a **flow** fault, not the app. It's fixed on `ws9/batch-9` (eb1ef99: `centerElement: true` on that scroll), so the release candidate is unchanged. Release-candidate verdict: every app journey passed on both platforms. The only failures were one screenshot tap at the screen's edge, and the cascade behind it.

## Batch 9 (integrator), `ws9/batch-9` from the batch-8 release candidate cdc5375

_Started 23 Dec. Lane branches from lanes A, B, D, E, M, P, R, S and W go here, so cdc5375 stays fixed._

**Merged (12:40 IST):** `ws1/conf-engine` (R), `ws10/config-versions` (W), `docs/drift-analytics` (D), the integrator's flow fix eb1ef99 (`screens/01-signed-out` centres `reveal-how`), `ws9/overnight-builder-report`, `ws9/lane-b-status`, `docs/masvs-rebaseline`, `docs/masvs-doc-differences`, `docs/a11y-plan-refresh`, `ws3/sec-consent-age`, `ws3/sec-permissions`, `ws3/sec-release-checks`, `ws3/sec-capture-tags`, `ws3/sec-sentry-user`, `ws3/a11y-shell-ui`, `ws3/a11y-sweep` (which carried `ws7/a11y-onboarding-home` and `ws8/a11y-{spends,goals,insights,rewards-you}`), `ws7/prd-home-provisional` (B), `ws2/perf-queries`, `ws2/perf-jobs`, `ws2/perf-concurrency`, `ws9/load-history-seed`, `ws9/load-report`, `ws8/testid-e2e-flows`, `ws9/e2e-reliability` (it carries the T4 sheet fix and the iOS first-link wait), `ws9/e2e-ix-batch8` and `ws9/e2e-coverage-journeys`. Every branch: no `1c76b2a`, author Lacky Singh, no attribution lines. The only existing-test lines removed were import lines that gained names. No new dependency, contract or schema change.

**Conflicts resolved by hand:**
- `e2e/sweeps/android-manifest.test.mjs` (`sec-permissions` and `sec-release-checks`): kept both sets of new tests and one import of `ALLOWED, check, checkBuild, read`. 9 base tests + 2 + 5 = 16, all pass.
- `statements/ui/BarChart.tsx`: kept the a11y lane's `wide` style and the testid lane's `-bar-N` test ID.
- `voice/VoiceTextScreen.tsx`: kept the a11y lane's `LineError` and gave it an optional `testID`, so the error text carries `item-N-problem`, which `j19-examples` checks with its text.

**Held, not merged:**
- `ws6/perf-entry-list` (P): it restructures `EntryListScreen` for a virtualised list, and the a11y lane edited the same JSX. Too large to merge by hand; it needs a rebase on `ws9/batch-9`.
- `docs/adr-cert-pinning` (S): an ADR for a new dependency, which waits for the owner.

**Gate on c3af308:** `pnpm install --frozen-lockfile` done; turbo lint, typecheck and build 19/19; engine 555 passed, 1 skipped; design-tokens 107; ui 525; contracts 41; api unit 189; admin 78; `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 160 passed, Tests 1724 passed, with the API types, migrations, events (87) and art credits matching; no-score, copy-words and a11y 0 findings; flow-ids 105 files 0 unknown; flow-order 3 configs 0 problems; sweep tests 77 pass; admin API types match; `pnpm format:check` clean; bundle android 8.6 MB, ios 7.6 MB of 10; licences match (90). Not run here: api integration tests (no Docker).

**12:50 IST.** The orchestrator checked b20d954: `maestro check-syntax` 102 files, 0 errors; actionlint clean apart from SC2337; gitleaks no leaks; 92 commits, all Lacky Singh, no attribution lines; `1c76b2a` absent; no `.skip` or `.only` added. Lane P will port `ws6/perf-entry-list` onto a new branch, `ws6/perf-entry-list-2`, off `ws9/batch-9`, keeping lane A's accessibility props (no rebase). `docs/adr-cert-pinning` stays held for the owner. No batch-9 nightlies yet. `ws9/batch-8` waits for the owner's yes to push to main.

**12:55 IST.** Merged `ws8/conf-premium` 4dbc44d (R): `toEngineAnswers` sends the premium as not applicable (a confirmed ₹0) when no cover answer is Yes, per engine-spec §4.1 rule 2 and §8.3 rule 1. Before, a typed premium went into Essentials, and "Not sure" made the result provisional. Adds one test; no existing expectation changed.
Gate: mobile lint 0, typecheck 0, mobile test exit 0, Tests:       1725 passed, 1725 total

**13:10 IST.** Merged `ws6/conf-notifications` e6003d5 (R): the CL 80 rule refuses digits after ₹, Rs or INR whatever the white space between them (`\s?` becomes `\s*`), and a §5 criterion 6 test checks that every push copy variant has no amount. Adds tests only. In lane R's status file, the two merged copies of its progress table are now one table with the newest rows. Gate: api lint 0, typecheck 0, api unit Test Files 24 passed, Tests 232 passed; sweeps 0; format clean. Lane R ran the api integration tests on Postgres 16: 964 passed.

**13:20 IST.** Merged `ws5/synthetic-statements` 47c48a0 (M): a seeded synthetic-statement generator for 6 bank layouts, plus property and fuzz tests. Three parser fixes, each red first: a rotated or scanned page gives `unsupported_layout` instead of a partial result; a damaged file gives `unreadable` instead of a raw error or lost pages; a signed layout keeps an unsigned first-row credit. No dependency change; only a test helper's formatter was rewritten. Gate: `cd apps/statement-parser && uv run pytest` → 498 passed in 49.40s; sweeps 0; format clean. Lane M's known limit: with `PARSER_FUZZ_CASES=600`, 2 of 600 damaged files lose their last pages without a warning (the default run is fixed and green). Owner questions M-Q1 to M-Q4 went to the orchestrator.

**13:30 IST.** Merged `ws5/categorisation` 860066d (M): a 79-narration corpus measured against categories.md went from 71/79 to 79/79, from merchant-list fixes only: the chains' operating companies are eating out (CL 86), DMart is food, LIC Housing Finance is EMIs, JioHotstar is fun. 14 words missing from WS1's dictionary are pinned as known gaps. Gate: `uv run pytest` → 593 passed; sweeps 0; format clean. Owner questions M-Q5 and M-Q6 went to the orchestrator.

**13:40 IST.** Merged `ws8/drift-freeze-reason` 548374d (D: `freeze_purchase_failed.reason` sends the events.md §4.6 values `max_held`, `insufficient_coins` or `offline` instead of raw API codes, and other failures send no event) and `ws7/drift-freeze-from` c66052b (D: Home's freeze card opens the sheet with `from=home_card`, as events.md §4.6 allows). Each adds tests only. Gate: mobile lint 0, typecheck 0, mobile test exit 0, Test Suites 160 passed, Tests 1729 passed, events match (87); sweeps 0; flow-ids 105 files 0 unknown; format clean. No flow uses the old `from=home`.

**13:50 IST.** Merged `ws7/prd-provisional-chip` 29ca878 (lane B, A2: the Provisional chip on P-Plan and P-Level opens the "Not sure" answers; `ProvisionalChip` in `packages/ui` takes `onPress` and `hint`; tests added, one import widened) and `ws5/hardening` 687de23 (M: 21 tests through the sandboxed parse process covering size and page limits, decompression and nesting bombs, timeouts, passwords kept out of logs, temp files and error bodies; no app code changed). Gate: ui and mobile lint 0, typecheck 0; ui Tests 527 passed; mobile test exit 0, Test Suites 160 passed, Tests 1732 passed; `uv run pytest` → 614 passed; sweeps 0 findings; format clean.

**14:05 IST.** Merged six more branches:
- `docs/drift-engineering` ae08087 (D): `offline-sync.md` and `api.md` brought in line with the code; docs only.
- `ws6/conf-no-score` 54bbecf (R): a test that walks every response schema in both OpenAPI files for score-like fields. 0 findings; the 4 open maps are allowlisted with reasons.
- `ws7/prd-howcalc-entries` 039a528 (lane B, A3): "How we calculated this" on P-Plan and P-Level opens P-HowCalc.
- `ws5/contract-conformance` d5c7c4c (M): parser output matches the published model, and all 10 parser error codes are handled by the api.
- `ws7/drift-numerals` a4c9d9d (D): "Five short questions" and "the five questions" now use numerals, per copy-style §9.1 rule 6.
- `ws2/drift-otp-messages` dd052a1 (D): a wrong OTP now says "2 tries left" or "1 try left", per PRD §5.3 and auth-sessions §10.

None removes an assertion. The one conflict was `bridge/plan.test.tsx`, where A2 and A3 each added a test in the same place; I kept both (8 base + 1 + 1 = 10, all pass). No flow or test asserts the old OTP or "five" wording.

**Gate on 27e8446, all green:** `pnpm install --frozen-lockfile` done; turbo lint, typecheck and build 19/19; engine 555 passed, 1 skipped; ui 527; contracts 41; api unit Test Files 27 passed, Tests 253 passed; admin 78; `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 161 passed, Tests 1737 passed; `uv run pytest` → 656 passed; five sweeps 0 findings; flow-ids 105 files 0 unknown; sweep tests 77 pass; admin API types match; `pnpm format:check` clean; bundle android 8.6 MB, ios 7.6 MB of 10; licences match (90); authors only Lacky Singh; `1c76b2a` absent. Not run: api integration tests (no Docker).

**14:20 IST.** Merged `ws7/prd-engine-error-copy` 6a2ba52 (lane B, A5: P-Reveal's engine-error title is "We couldn't work this out", per PRD §4.11; adds a test; no flow checks the title), `ws9/lane-b-status` 204b85d, and lane D's docs branches `docs/drift-copy` 5c7b468, `docs/drift-product` 505a465, `docs/drift-qa` 685444c, `docs/drift-design` 98ebde2, `docs/drift-offline-stuck` 2acde82, `docs/drift-summary` de59097 and `docs/lane-d-status` 8918c28.

`docs/drift-qa` edits compliance docs, so I checked it cell by cell. In `privacy-data-map.md` only the "Where stored" and "On `main`" columns changed: no purpose, basis, retention or processor changed. The one storage fact that changed (DM-06: the install ID is in Keychain/Keystore, this device only) matches `core/api/device.ts`. In the store-listing drafts, only the Sentry status note changed.

One conflict: `screens.md` P-HowCalc. A3 says `/reveal/how`, drift-product says "no route". The code has no such route: P-Plan and P-Level open `HowCalcFromSaved` as a sheet. The row now reads "sheet (no route): inside P-Reveal, and on the saved assessment from P-Plan and P-Level".

Gate on f671d0a: mobile lint 0, typecheck 0, `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 162 passed, Tests 1738 passed; five sweeps 0 findings; flow-ids 105 files 0 unknown; sweep tests 77 pass; format clean.

**14:35 IST.** Merged:
- `orch/deposit-date-doc` ba237a1 (orchestrator contract change: the `depositDate` description adds "or up to 7 days after the previous cycle closed", per row 106 Q6). Contracts 41 pass; `pnpm openapi` gives no diff; mobile API types match.
- `ws9/lane-b-status` 7f2b065.
- `ws5/narrations-and-docs` d654d23 (M, code fix in 3d03532: a narration that continued onto the next page lost its tail; it no longer does, and a new property test was red first. Plus a support matrix in statement-parser.md).

**Held, sent back: `ws7/prd-share-identity` 394ca5f (lane B, A7).** Merged with lane A's work, its new `reveal/IdentityShareScreen.tsx` fails the a11y sweep's `text-scale` rule 6 times: it caps text with `maxFontSizeMultiplier={1.3}`, as the insights share card does. But only `features/insights/ShareScreen.tsx` is exempt in `e2e/sweeps/a11y.mjs` `OWN_SIZE`. A7 was cut before that rule landed. Either drop the caps, or add the identity card to `OWN_SIZE` with lane A's agreement. That's the lanes' call, so I didn't loosen the sweep. The merge is kept locally on `local/batch-9-with-a7`.

Gate on bbf32cd: turbo lint and typecheck 16/16; contracts 41; `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 162 passed, Tests 1738 passed; `uv run pytest` → 696 passed; five sweeps 0 findings; format clean.

**14:50 IST.** The orchestrator's checks on 8450c59: api integration (Docker, Postgres 17) 80 files, 964/964 passed; `maestro check-syntax` 102 files, 0 errors; gitleaks no leaks; 129 commits all Lacky Singh; `1c76b2a` absent; no `.skip` or `.only`.

Merged:
- `ws10/admin-security` 736deb4 (W): admin-api refuses cross-site writes and unknown top-level body keys; 26 new tests. No contract or dependency change.
- `ws7/prd-home-chip-wire` 02a9ad1 (lane B): Home's Provisional chip opens `/plan/inputs?open=unknown`. Lane B notes a concern for lane A: the chip sits inside the level Card, which is one button, so a screen reader may not reach the chip on its own.
- `ws8/conf-sync` 317d700 (R), two sync fixes, each red first:
  - After a 410, the app re-pushes lost entries from the server's `windowStart`, not from the oldest entry it still has. Before, a restore that lost every entry re-pushed nothing.
  - The deposit 5-minute check now uses the send time, as the server does.
- `ws5/lane-p-seed-measure` 2ae0632 (M, status only).
- `ws6/tracker-salary` 82d5559 (the builder's contract change, authorised by the orchestrator): a nullable `TrackerProfile.salaryPaise` on the GET and PUT responses. The request body `SaveTrackerProfileRequest` is unchanged, so the change is additive for clients.

None removes a test line. Lane R's progress table merged into duplicate rows again; it is now one table with the newest row for each area.

**Gate on e051bc0, all green:** `pnpm install --frozen-lockfile` done; turbo lint, typecheck and build 19/19; contracts 41; `pnpm openapi` gives no diff; api unit 253; admin 78, admin API types match; ui 527; engine 555 passed, 1 skipped; `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 162 passed, Tests 1743 passed, API types match; five sweeps 0 findings; flow-ids 105 files 0 unknown; sweep tests 77 pass; format clean; bundle android 8.6 MB, ios 7.6 MB of 10; licences match (90); authors only Lacky Singh; `1c76b2a` absent.

**15:00 IST.** Merged `ws7/prd-share-identity` at 740bb80 (lane B, A7, now passing the a11y sweep: the six `maxFontSizeMultiplier` caps are dropped and nothing is exempted, as the orchestrator asked; "Share on WhatsApp" on P-Reveal opens the identity share card, text only, with no amounts) and `ws2/export-retry-wiring` b3b8c83 (W: an admin-api wiring test of the export retry with the real GCS adapter on a fake fetch; test only, and two mutations proved it). **Not merged:** `ws7/prd-share-identity-v2` (the same change) and `ws7/prd-share-identity-b9` (commit 3dd1892 has committer "Claude <noreply@anthropic.com>"; never merge it; deleting it from origin is the owner's call).

**New check, before every push:** committers as well as authors (`git log --format='%cn <%ce>'`). Run now over both batch branches: `ws9/batch-8`, 190 commits since 676a7cb, and `ws9/batch-9`, 360, are all committed by Lacky Singh.

**Privacy data map (orchestrator, 14:38 IST):** `docs/drift-qa` stays merged. Its "On `main`" cells become true when batch-9 merges as a whole. **If batch-9 is ever split, re-check those cells first.**

**Owner/WS4 item from lane W (I-1):** the exports bucket grants `run-jobs` only objectCreator. Today the hourly export-expiry and erasure deletes fail with 403, and a retry after an upload-then-commit failure can't overwrite `<id>.json`. Details are in `lane-W-2026-12-23.md` (I-1 to I-4).

Gate on the merge: mobile and api lint 0, typecheck 0; `pnpm --filter @paisaroll/mobile test` exit 0, Test Suites 163 passed, Tests 1744 passed; five sweeps 0 findings (a11y 227 files); flow-ids 105 files 0 unknown; format clean; authors and committers only Lacky Singh.

**15:10 IST.** Merged `ws6/conf-cycles-coins` 1ee699b (R: tests and docs only. A late goal deposit marks the closed cycle's read without moving the Roll, and coins carry no money anywhere in either API document; no bugs found). Lane R's progress table is lane R's current version. Gate: api lint 0, typecheck 0, api unit Test Files 28 passed, Tests 263 passed; sweeps 0; format clean.

**15:15 IST.** The orchestrator's checks on 85795cb: api integration tests (Postgres 17) 81 files, 992/992 passed; all 459 commits have Lacky Singh as author and committer; gitleaks no leaks. A7 (740bb80) was already merged at 15:00. The orchestrator is passing the Provisional-chip screen-reader note to lane A.

**15:25 IST.** Merged `ws10/admin-conformance` adc621f (W: `docs/qa/conformance/admin.md` and `apps/admin/test/states.test.tsx`, 33 tests of loading, empty and error states on 11 views. No source change; a mutation turned 19 red). In the `docs/qa/README.md` conflict, kept batch-9's newer accessibility-audit and device-matrix rows and added the admin conformance row. Gate: admin lint 0, typecheck 0, admin Test Files 9 passed, Tests 111 passed; admin API types match; sweeps 0; format clean.

**15:35 IST.** Merged `ws2/retention-periods` 5a2c0bb (W, the end of lane W):
- `purgeKeptRecords` in the hourly privacy-requests job deletes devices switched off and unseen for 90 days, `webhook_events` after 90 days, export requests after 1 year, deletion requests after 3 years, `audit_log` after 3 years, and a deleted account's consents 3 years after deletion. 6 tests, red first.
- The INTERIM `otpLockedUntil` moves into `otp-service.ts`, with no behaviour change.
- Lane W's list of what waits on owner accounts.

No test line removed.

**Owner/legal flag:** these deletion periods are all **Proposed** in `retention.md` §3.1, which says every Proposed period needs counsel's sign-off before launch. The code applies them now (as `purgeExpired` already does for OTP records); the legal review must confirm or change them before launch, in the release gates.

Lane W's status says "the Sentry SDK isn't in code". The mobile app has it (`core/telemetry/sentry.ts` imports `@sentry/react-native`); the api has none. Worth correcting in lane W's file.

Gate: api lint 0, typecheck 0, api unit Test Files 28 passed, Tests 263 passed (integration not run here; lane W reports 1152 passed on Postgres 16); admin Tests 111 passed, admin API types match; sweeps 0; format clean.

**15:40 IST.** The orchestrator's checks on 91e3f4c: api integration tests (Postgres 17) 83 files, 1001/1001 passed; all 477 commits have Lacky Singh as author and committer; gitleaks no leaks. The retention-period flag is on the owner's legal-review list.

**15:50 IST.** Merged `ws10/admin-strict-bodies` 80c9d95 (W, **contract change**, proposal P-1, which lane W says the orchestrator authorised; confirmation asked). Every admin request body in `packages/contracts/src/admin/routes.ts` is now `z.strictObject`, nested ones included, so an unknown key anywhere gives 400. App routes and all responses are unchanged, and only `admin-openapi.json` changed. admin-api's own top-level `refuseUnknownKeys` guard is removed, because the contract now does it, and its existing tests still pass. New tests: contracts `admin-strict.test.ts` (17) and admin-security "unknown key nested inside a body". No test line removed. Gate: turbo lint and typecheck 16/16; contracts Test Files 6 passed, Tests 58 passed; `pnpm openapi` gives no diff; api unit 263; admin 111; admin and mobile API types match; sweeps 0; format clean.

**16:00 IST.** Merged `ws3/prd-phone-copy` 99debc7 (lane B, B1, per PRD §5.2: P-Phone's title is "Enter your mobile number", or "Welcome back" when opened with `?from=login`; the line under it is "We'll send a code to save your plan."; the full DIS-10 replaces the shortened helper). Adds 2 tests; no existing test changed; no flow asserts the old strings. "Get OTP" for the button stays an owner question. Gate: mobile lint 0, typecheck 0, mobile test exit 0, Test Suites 164 passed, Tests 1746 passed; sweeps 0; flow-ids 105 files 0 unknown; format clean.

**17:15 IST (wake-up after a 3 h 20 min session pause).** Merged the updated `docs/lane-d-status` ce767a5, `ws9/lane-b-status` 22c6bdc, `ws9/overnight-builder-report` cf3f6a4 and `ws9/e2e-coverage-journeys` d2bfe4c. Lane E fixed the same edge-of-screen tap in `screens/01-signed-out.yaml` with the shared `common/scroll-tap.yaml`, which centres on iOS and falls back at a page's end. I took lane E's version over my eb1ef99. In `journey-coverage.md`, kept the batch 6/7/8 sentence and took lane E's updated "draft 6" sentence (Android run 51255353292 passed). flow-ids 105 files 0 unknown; flow-order 3 configs 0 problems; sweep tests 77 pass; format clean.

**Held:** `ws1/conf-seed-words` b90b451 (R) adds 16 seed words to the category dictionary. Lane M's 14 `test_dictionary_gaps_are_still_gaps` cases pin those gaps, so they fail with it. Lane R asks to merge it together with lane M's matching change, which hasn't been pushed. Still never merged: `ws7/prd-share-identity-b9` (committer "Claude").

**Wake-up prompt conflict:** the newer hourly prompt says to merge lane branches into `ws9/batch-8`, but the orchestrator froze `ws9/batch-8` as the release candidate at 08:51 IST and sends lanes to `ws9/batch-9`. Lanes keep going to batch-9; the orchestrator has been asked to correct the prompt.

**17:25 IST.** The orchestrator confirmed P-1 (`ws10/admin-strict-bodies`). api integration on 5136f41: 1002/1002; all 481 commits are Lacky Singh as author and committer. Both wake-up prompts now say lanes go to `ws9/batch-9`. **Batch-9 nightlies dispatched on 6d6b87e:** Android 51323013200, iOS 51323017126.

**17:22 IST.** Correction: the 17:25 stamp above ran ahead of the clock, and the wake-up prompts did *not* change. The scheduler refused the edit, so they still say batch-8. The orchestrator's standing instruction is that batch-8 is frozen and every wake-up merges into `ws9/batch-9`. Merged `ws1/conf-seed-words` (b90b451, lane R) and then `ws5/corpus-seed-words-2` (fb464e4, lane M), in lane M's stated order. Both are all Lacky Singh as author and committer, and neither contains `1c76b2a`. Lane M's edit to the existing gap pins follows the test's own documented contract: the list shrinks when WS1 adds the word. The 14 cases move into the measured corpus, which strengthens them; 8 still-missing §9.1 words become the new gaps. The `<gateway> PG` narrations (RAZORPAY PG etc.) are pinned at today's answer, Rent. That's a miscategorisation kept visible on purpose; it's owner question M-Q7. The merge duplicated lane R's progress table and broke a code fence in its status file, so I rebuilt it from both sides: batch-9's table, lane R's row 7 and lane R's seed-words gate block. Gate: parser 709 passed; engine 557 + 1 skipped; mobile 1746/1746; lint+typecheck (engine, mobile, api) 6/6; prettier clean; sweeps no-score/copy-words/flow-ids/flow-order/a11y all 0; sweep tests 77/0. The nightlies on 6d6b87e are still running (Android in progress, iOS queued).

**17:48 IST.** The builder ran the api tests against real Postgres (Testcontainers) at 12:10Z. `ws9/batch-8` @ 0d497b6: 96/96 files, 1114/1114 tests (integration alone 74/74 files, 927/927). `ws9/batch-9` @ 8398f34: 111/111 files, 1265/1265 tests. No failures. Both nightlies on 6d6b87e are now running.

**17:58 IST.** Merged lane B's `ws8/prd-spends-setup` (089e3f8, C2: the P-Spends not-set-up card gets a "Set up" button to `/setup`, with copy from PRD §6.19) and `ws8/prd-statement-by-hand` (be5b8b2 + a4003bc, C4: when the parser returns 422, an "Add your spends by hand" link opens `/entry/new?type=expense`, PRD §6.19 table). Both are all Lacky Singh as author and committer, and neither contains `1c76b2a`. No existing test line is removed: a4003bc renames a test that be5b8b2 itself added. Gate on the merge: mobile lint+typecheck 2/2; mobile 1749/1749 (+3); prettier clean; sweeps no-score/copy-words/flow-ids/flow-order/a11y all 0. Not built and sent to the owner through the orchestrator: B2 and B7 (button labels pinned by existing tests), B4 (needs a connectivity library and an ADR), B5 (API copy conflicts with auth-sessions.md), C5 (a test pins the hidden add bar). B6 already matches the PRD.

**18:05 IST.** Merged lane W's `ws10/staff-deactivated-at` (3dcece7). It's a packages/db change, authorised and reviewed by the orchestrator as P-2. The net change on batch-9 is 12 files: migration 0005 adds a nullable `staff_users.deactivated_at` and backfills it with now() for staff already switched off; A-11's PATCH sets and clears it; the new `purgeLeftStaff` deletes staff 3 years after they were switched off (PROPOSED); and `purgeKeptRecords` now uses rowCount. All Lacky Singh as author and committer; no `1c76b2a`; no existing test line removed (the three-dot diff misleads here because there are several merge bases, so I checked the diff of the merge itself). No table has a foreign key to `staff_users`, so the purge can't cascade. Gate: turbo lint+typecheck+build 19/19; api unit 263/263; db 6/6; admin 111/111; prettier clean; sweeps all 0. api integration (needs Postgres) goes to the orchestrator. **Legal flag:** this adds another deletion that runs on a PROPOSED period (staff, 3 years). It belongs with `ws2/retention-periods` on the owner's legal-review list.

**18:12 IST.** **Held:** lane B's `ws8/prd-money-card-day1` (c0a6aa0, C1: on the first day of tracking the money card shows Salary · Next salary · Spent, PRD §6.2; it brings C2 with it, which is already in). Identity, `1c76b2a` and removed-test checks pass, and on a local merge mobile is 1751/1751. But it would break the nightly flow `home/01-pills-money-card.yaml`: that flow runs with J1's account, which starts tracking that same day, and waits for and taps `card-lifestyle`, which the day-1 variant doesn't render. Fixing it means changing an existing e2e flow, for example moving the Lifestyle step into the aged phase or seeding `tracking_since` earlier before the home flows. That needs an owner or orchestrator decision under the no-test-edit rule. The local merge was undone before any push; a backup is kept locally. Builder's own concern, also noted: MoneyCard now fetches `/tracker/profile` each time Spends gains focus.

**18:12 IST wake-up** (the prompt still says batch-8; following the orchestrator's standing note, I merged into batch-9). Merged `ws9/lane-b-status` 6a24e46 (docs only) and lane B's `ws8/prd-statement-salary-confirm` f53de8e: on P-StmtReview, turning on a salary that differs from the saved one asks first with the salary-change sheet (PRD §6.15, §6.19 AC6). The J10 flows never turn that switch on. All Lacky Singh; no `1c76b2a`; no test line removed. Gate: mobile lint+typecheck 2/2; mobile 1750/1750 (+1); prettier clean; sweeps all 0. Still held: C1 (`ws8/prd-money-card-day1`), `ws7/prd-share-identity-v2` (duplicate of the merged A7), `-b9`. Both nightlies on 6d6b87e are still running.

**18:12 IST (cont.).** The orchestrator ran api integration (Postgres 17) on 9f0e80c: 84 files, 1005/1005. All 517 commits have Lacky Singh as author and committer, and gitleaks found no leaks. The staff purge is on the owner's legal list. C1 stays held: changing an existing flow needs the owner, so it's in front of them as **L1**, with option (a) recommended. C3 was cleared by the orchestrator and was already merged after the gate above.

**18:15 IST.** Merged lane B's `ws8/prd-bills-emi-prompt` cdbe1eb (C6): when the saved quiz has Loans & EMIs known and above ₹0, and there's no bill in EMIs, P-Bills shows "You told us you pay EMIs. Add them for reminders." (PRD §6.16, Proposed). An unknown EMI answer doesn't trigger it. Every nightly quiz answers `quiz-emis-chips-zero`; grep found no other `quiz-emis` choice. All Lacky Singh; no `1c76b2a`; no test line removed. Gate: mobile lint+typecheck 2/2; mobile 1751/1751 (+1); prettier clean; sweeps all 0.

**18:20 IST.** Merged lane B's `ws3/prd-phone-offline` 64df981 (B4, which the orchestrator released per the builder): with no connection, P-Phone shows "Needs internet to send your code." in the number's error slot and disables Send code (PRD §5.2). It uses a new `core/network/useOnline()` on `expo-network`. That package is already a dependency with ADR 0307, and ACCESS_NETWORK_STATE is already on the manifest allowlist, so there's no new dependency or permission. The shared jest mock gains `getNetworkStateAsync` (online by default). The only test line removed is an import that gained names. `j01-phone-offline` still holds: no error before airplane mode, the error after it, no OTP screen, and the submit button visible. All Lacky Singh; no `1c76b2a`. Gate: mobile lint+typecheck 2/2; mobile 1752/1752 (+1); prettier clean; sweeps all 0; sweep tests 77/0.
The orchestrator confirmed it released B4 (12:47Z).

**18:25 IST.** Merged lane B's `ws8/prd-online-only-actions` 85097a4 (C7; the builder first gave 6bb6d74 by mistake; scope set by the orchestrator: P-Setup, P-Balance and P-StmtUpload). While offline, setup-save, balance-save and statement-submit are disabled, with "Needs internet" under them (PRD §3.2). P-PlanInputs is left alone until the owner decides **L2**. No airplane-mode flow opens these three screens: I scanned every `setAirplaneMode: enabled` window, and the only match was `rewards-balance`, the coin balance. All Lacky Singh; no `1c76b2a`; no test line removed. Gate: mobile lint+typecheck 2/2; mobile 1757/1757 (+5); prettier clean; sweeps all 0.

**18:30 IST.** Merged lane B's `ws8/prd-ef-card-target` c0e3fb6 (D1): P-Goals' "Start your emergency fund" card shows the suggested target (PRD §7.2), using P-GoalEdit's words: "Reach ₹X → <identity name>", or "Target: one month's salary" on the skip path. There's no numeric level. The shared code moved into `useSuggestedAssessment()` and `reachLine()`, and P-GoalEdit's existing tests pass unchanged. J1 already has an emergency-fund goal, so it never sees the card, and no flow asserts the card's text. All Lacky Singh; no `1c76b2a`; no test line removed. Gate: mobile lint+typecheck 2/2; mobile 1759/1759 (+2); prettier clean; sweeps all 0. Builder's concern, noted: P-Goals now also requests `/assessment` when there's no emergency-fund goal.

**18:32 IST.** Merged lane B's `ws8/prd-achieved-badge` a345c98 (D2): each row in P-Goals' opened Achieved group carries the "Goal Achiever" caption, the same label P-GoalDetail shows (PRD §7.2). No flow opens that group. It merged cleanly on top of D1. All Lacky Singh; no `1c76b2a`; no test line removed. Gate: mobile lint+typecheck 2/2; mobile 1760/1760 (+1); prettier clean; sweeps all 0.

**18:40 IST.** Merged lane R's `ws1/conf-seed-words-2` c7cbc30 (86 more categories.md §9.1 words, appended with no reordering, plus an engine test per word; the parse-result fixture regenerated: SUNRISE TIFFIN goes to food, RENT/landlord to rent), then lane M's `ws5/corpus-seed-words-3` c8f3aac (the 7 gap pins those words now satisfy move into the measured corpus; the coffee pin stays for owner item **L4**). Held back by lane R: coffee (L4), 8 words with the owner, the orchestrator's 8 skips, 2 conditional entries, and plurals (G12). All Lacky Singh; no `1c76b2a`. The only test lines removed are the 7 gap pins, re-added word for word in CORPUS. E2E check: `j19-examples` types "Lunch 250, milk" (milk is now Food) but asserts only the missing amount, not a category. Gate: parser 709 passed; engine 558 + 1 skipped; turbo lint+typecheck+build 19/19; api unit 263; mobile 1760/1760; prettier clean; sweeps all 0; sweep tests 77/0.

**18:45 IST.** Merged lane B's `ws8/prd-deposit-levelup` 3efcef0 (D3: when a deposit raises the level, P-Deposit opens P-LevelUp with `?from=` set to the old *identity key* (not a number) after the toast or milestone sheet; a level-down never opens it; PRD §7.5) and `ws8/prd-ef-suggestion-provisional` 0929216 (D4: a provisional assessment puts the Provisional chip on the emergency-fund suggestion in P-GoalEdit and on P-Goals' start card, opening `/plan/inputs?open=unknown`; PRD §7.7). No nightly deposit is large enough to raise J1's level, and the flows find goal suggestions by ID. All Lacky Singh; no `1c76b2a`; no test line removed. Gate: mobile lint+typecheck 2/2; mobile 1764/1764 (+4); prettier clean; sweeps all 0.

**18:50 IST.** Merged lane B's `ws3/chip-focus-ring` a2344cc (packages/ui: the pressable Provisional chip now uses the ui `Pressable` with its focus ring instead of React Native's, fixing accessibility.md 2.4.7 for A2's chip). All Lacky Singh; no `1c76b2a`; no test line removed. Gate: ui+mobile lint+typecheck 4/4; ui 528/528 (+1); mobile 1764/1764; prettier clean; no-score and a11y sweeps 0. The builder is writing the prd-gap Maestro flows next. Neither of us can run `maestro check-syntax` (the download host is blocked), so syntax goes to the orchestrator or the nightly.
The orchestrator will run `maestro check-syntax` on each prd-gap flow branch. I hold each one until it reports.

**18:55 IST. Batch-9 Android nightly 51323013200 (6d6b87e): 91/92.** Main flows 59/59; screenshots 9/9 light and 9/9 dark; aged phase 12/13; test clock 2/2. Release manifest check and diagnostics green. **One failure, `rewards/03-earned-badge` (aged): a flow/app mismatch, not a broken screen.** The sheet shows "7-Day Streak", "Log 7 days in a row." and "Earned 23 Dec" (spoken "Earned 23 December"). The flow's check inside the sheet looks for the old grouped label "7-Day Streak badge, earned .*". Lane A's a11y commit `df7fbd2` (merged on batch-9) deliberately removed that grouping so the header role and the date line are read separately. The same check on the P-Rewards tile still passes. The flow fix (match "7-Day Streak" and "Earned .*" inside `rewards-badge-sheet`) edits an existing flow, so I've sent it to the orchestrator for a decision and haven't applied it. `ws9/prd-gap-flows` 1f4d9b9 (6 flows) passed pre-check (Lacky Singh, no `1c76b2a`, flow-ids and flow-order) and is held for the orchestrator's syntax check. iOS 51323017126 is still running.

**19:00 IST.** Merged `ws9/prd-gap-flows` at aa0682c (the orchestrator cleared it: maestro check-syntax 108 files, 0 errors; gitleaks clean). The builder gave 5c4ee8c; the real head is aa0682c. It adds 6 flows in `e2e/flows/prd-gap/` and only adds lines, plus entries in config, config-ios and the README. Flow 06 restores the emergency-fund answer in onFlowComplete. All Lacky Singh; no `1c76b2a`. Gate: flow-ids 111 files, 0 unknown; flow-order 0 problems; no-score and copy-words 0; sweep tests 77/0; prettier clean. The next nightly pair goes on the batch-9 head once iOS 51323017126 finishes, so the two iOS runs don't compete for a runner.

**19:05 IST.** The earned-badge flow fix is with the owner as **L7** (the orchestrator agrees with the diagnosis). It's ready but not merged, on `ws9/flow-earned-badge-sheet` 34990ed, based on dbb6294: inside `rewards-badge-sheet` it checks '7-Day Streak' and 'Earned .*' separately instead of the old grouped label; flow-ids 0 unknown; prettier clean. Until then, `rewards/03-earned-badge` may fail again. The orchestrator approved dispatching the next nightly pair once iOS 51323017126 finishes.
The orchestrator's check-syntax passed on 34990ed (108 files, 0 errors). It's held for L7.

**19:07 IST wake-up** (the prompt says batch-8; merged into batch-9 per the orchestrator's standing note). Merged status branches `ws9/lane-b-status` f30ed92 and `docs/lane-d-status` b5c1b82 (docs only; prettier clean). Not merged: C1 (L1) and `ws9/flow-earned-badge-sheet` (L7). iOS 51323017126 on 6d6b87e is still running. The next pair goes once it finishes.

**20:07 IST wake-up.** No new branches. iOS 51323017126 is on its aged-account phase. Held: C1 (L1), `ws9/flow-earned-badge-sheet` (L7).

**20:25 IST. Batch-9 iOS nightly 51323017126 (6d6b87e): 80/82.** Main flows 51/52; screenshots 9/9 light and 9/9 dark; aged phase 11/12. Info.plist check and diagnostics green. Failures:
- `rewards/03-earned-badge` (aged): the same flow/app mismatch as Android (lane A's df7fbd2 split the grouped label). The fix is on `ws9/flow-earned-badge-sheet`, waiting for L7.
- **T9, new** (first logged as T5; renamed because lane E uses T5 for the Maestro iOS driver crash): `rewards/02-badges`: `coin-glyph` above `rewards-streak` isn't found. The iOS hierarchy shows the balance card's texts ("75 coins", "No cash value", expiry) but no node for its 48-pt `CoinGlyph`. The task rows' 16-pt glyphs are present. It passed on the batch-8 RC iOS run 51236726003 and on Android 51323013200. The balance card markup and `CoinGlyph` are unchanged between cdc5375 and 6d6b87e. `CoinGlyph` sets `accessibilityElementsHidden`, which iOS can leave out of the hierarchy, so this is unexplained and possibly flaky. The next pair will show whether it repeats. If it does, it goes to the builder (the flow could select the balance glyph by its own testID, or the app could keep it in the tree).
**Next pair dispatched on 23a1a5f** (it includes the prd-gap flows, all lane B items and seed words batch 2): Android **51361734396**, iOS **51361739557**.
**20:42 IST.** iOS 51361739557 attempt 1 never ran: "The job was not acquired by Runner of type hosted even after multiple attempts" (macOS arm64 capacity), so no step executed. I re-ran the failed job (attempt 2, queued). Android 51361734396 is running.

**21:07 IST wake-up.** No new branches. Android 51361734396 is on its main flows; iOS 51361739557 attempt 2 got a runner and is building the app. Held: C1 (L1), `ws9/flow-earned-badge-sheet` (L7).

**22:07 IST wake-up (last scheduled). Batch-9 Android nightly 51361734396 (23a1a5f): 98/100.** Main flows 64/65; screenshots 9/9 light and 9/9 dark; aged phase 12/13; test clock and later phases 4/4. PRD-gap flows: 5/6 passed (offline saves, reveal share and phone titles, goals start card, achieved goals, provisional chips and How we calculated). Failures:
- `rewards/03-earned-badge`: the known L7 mismatch; the fix waits on `ws9/flow-earned-badge-sheet`.
- **`prd-gap/02-phone-offline`: a flow fault in the new flow, not an app bug.** The screen is right: under `phone-input-error` the child text reads "Needs internet to send your code." and `phone-submit` is disabled. The flow puts `id` and `text` on one selector, but the text is on a child node. Sent back to the builder to fix its own new flow (e.g. `text` with `childOf: id: phone-input-error`); it needs check-syntax again before merging.
iOS 51361739557 attempt 2 is still on its main flows; T9 (Rewards badges coin glyph on iOS; first logged as T5) waits for it. No new branches. Held: C1 (L1), `ws9/flow-earned-badge-sheet` (L7).

**22:10 IST.** Merged the builder's `ws9/prd-gap-flow-02-fix` ef5ba2a: prd-gap/02 waits for `phone-input-error`, then checks its offline words with `childOf`. The orchestrator cleared it (check-syntax 108 files, 0 errors; one file; no assertion removed; the flow was added today and had never passed). Lacky Singh; no `1c76b2a`; flow-ids 0 unknown; flow-order 0 problems; prettier clean.

**00:06 IST (24 Dec).** The orchestrator pushed `ws9/batch-8` to `main` with the owner's approval (7e2e1bc..0d497b6, fast-forward). Main CI on 0d497b6: mobile 51407858759 passed; ci 51407858685 is running and I'm watching it. Batch-9 stays the next candidate. New hand-off rules: lanes R, M, D and W hand off by message until 07:00 IST; lanes S, A, E and P write `docs/plans/status/lane-{S,A,E,P}-2026-12-24.md` on their branches until 10:00 IST, and I read those at each wake-up. Held until the orchestrator clears them: any edit to an existing flow, lane E's home-bar tap fixes, and lane M's prd-gap 07+ flows. No hand-off files or new branches yet. iOS 51361739557 attempt 2 is still running.

**00:12 IST wake-up.** Merged two doc-only branches. `docs/engine-late-window` 7b117b6 relabels the late-entry window in engine-spec §11.7, G26 and D-19 as decided; I checked the cited owner decisions: CL 63 (receipt date, "whether made offline before the close or typed afterwards") and CL 83 ("salary day + 6"). Keeping the rule in the engine stays PROPOSED. Also merged lane B's status note `ws9/lane-b-status` 16f21f2. Lacky Singh; no `1c76b2a`; prettier clean; no-score 0 findings. No lane-{S,A,E,P}-2026-12-24 hand-off files yet. No nightly dispatch: the last pair was at 20:24 IST and iOS 51361739557 is still running. Main ci 51407858685 is still running.

**00:20 IST.** The owner approved the whole decision list ("approve all", conflict-log row 107, recorded on `docs/owner-decisions-1224` c1d64be). Merged, in this order:
- `docs/owner-decisions-1224` c1d64be: row 107 and `docs/business/owner-decisions-2026-12-24.md`.
- `ws9/flow-earned-badge-sheet` 34990ed (L7). The orchestrator had already run check-syntax on it. The flow now checks the badge name and its "Earned" line separately inside `rewards-badge-sheet`.
- `docs/adr-cert-pinning` 219f3f7 (C15/M1, ADR 0314). The ADR and its README row still read "Proposed; the owner decides". Row 107 accepts it, so lane S should change both to Accepted.

Gate: Lacky Singh; no `1c76b2a`; prettier clean; flow-ids 0 unknown; flow-order 0 problems; no-score and copy-words 0 findings. C1 `ws8/prd-money-card-day1` c0a6aa0 waits for the builder's flow-move branch for L1 (option a), which needs the orchestrator's check-syntax, so the two merge together. Approved edits to existing flows are L1, L2, L7 and M11, each after check-syntax. Approved test changes from row 107 are B2, G9, L4, M4, M10 and M11; each branch must say which item it applies.

**00:23 IST.** Merged the orchestrator's `docs/adr-0314-accepted` 3c6244b: ADR 0314 and its README row now read Accepted (conflict-log 107). Lacky Singh; no `1c76b2a`; prettier clean.

**00:35 IST.**
- Main ci 51407858685 on 0d497b6 passed, so main is green.
- Pushed `ws9/l1-lifestyle-aged` ff0616b (L1 + C1, conflict-log 107). The orchestrator cleared it: check-syntax 109 files, 0 errors. My gate: mobile 1766/1766; tsc and eslint clean; sweeps 0 findings; flow-ids 112 files, 0 unknown; flow-order 0 problems; no removed test lines. `home/01` now checks the day-1 card (`card-next-salary`, no `card-lifestyle`). The Lifestyle tap moves to the aged flow `home/03-lifestyle-left` in both nightlies, after J10.
- Merged lane R's `ws6/conf-notifications-b3` ea6f6b8. It adds one api integration test: a withdrawal of reminders stops class N, and N04 still goes out. It also adds a batch-3 conformance section. The test is new; no existing test changed. Api unit 263, tsc and eslint clean, prettier clean. Lane R ran integration on Postgres 16: 1006/1006. Owner question **B3-N1** (from lane R): `consents.md` §2 says withdrawing reminders stops bill reminders, but N07/N08 are class T and still go out. Lane R recommends following `consents.md`.
- Lane D's fixes to my files: the iOS coin-glyph triage item is renamed T5 → T9, since lane E uses T5. The parser fix is credited to code commit 3d03532, not d654d23. STATUS.md owner questions 1–6 are marked decided (CL 106, item 5 refined by CL 107 B1/G11).

**00:42 IST.** Merged the builder's `ws7/l2-planinputs-offline` d12bfb0 (L2, conflict-log 107). Offline, P-PlanInputs disables Save and shows "Needs internet". `j15-offline-save` now checks `plan-inputs-needs-internet` and the disabled Save; the orchestrator cleared it (check-syntax 108 files, 0 errors). The only removed test line is a widened import. Gate: Lacky Singh; no `1c76b2a`; mobile 1767/1767; tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; flow-order 0 problems; prettier clean.

**00:47 IST.** Merged lane W's `ws4/exports-bucket-delete` 6f54e9c (owner item H3, conflict-log 107). This is Terraform code only; nothing is applied.
- The exports bucket's run-jobs binding moves from objectCreator to a custom role with `storage.objects.create` and `storage.objects.delete` only, so expiry and erasure deletes stop getting 403.
- Gate: Lacky Singh; no `1c76b2a`; prettier clean. Terraform isn't installed here. Lane W reports fmt, validate (staging, prod, bootstrap), tflint and checkov (90 passed, 0 failed) all clean, and api 1268 on Postgres.
- **Flag before apply:** bootstrap also gives the apply accounts project-wide `roles/storage.admin` and `roles/iam.roleAdmin`. H3 doesn't name these. Lane W says the apply accounts couldn't create the bucket without them. Whoever reviews the bootstrap apply should confirm them.
- Small doc gap: the `storage-bucket` row in `docs/infra/terraform.md` doesn't list the new `object_writers` and `writer_role_id` inputs.

**00:55 IST.** Merged lane D's two copy branches for row-107 items:
- `ws7/e5-plan-not-budget` 5017891 (E5): the reveal says "plan", not "budget". It adds a new `glossary.test.ts`.
- `ws8/e-copy` 2244b70: E3 Help hours "9 am – 9 pm", E6 "Themes for your month", E7 "Home & bills". It adds two new names tests. The two test titles and one assertion that change in `you.test.tsx` and `rules.test.ts` are the two tests E3 names, and the assertion cites E3.

No e2e flow uses the old strings. Gate: Lacky Singh; no `1c76b2a`; mobile 1770/1770; tsc and eslint clean; sweeps 0 findings; prettier clean.

**01:05 IST.**
- Merged the builder's `ws2/k2-otp-limit-copy` 0f4a54f (K2, also lane D's E2; conflict-log 107). It changes the OTP send-limit wording to the PRD's "You've asked for a few codes already. Try again in {n} minutes." At the IST daily limit it says "Try again tomorrow, or contact support." The code is still `otp_rate_limited` with Retry-After, so the contract doesn't change. It adds one integration test and removes none. Gate: Lacky Singh; no `1c76b2a`; api unit 263, tsc and eslint clean; sweeps 0 findings; prettier clean. The builder reports api 1269 on Postgres. No mobile string or e2e flow quotes the old text.
- Orchestrator confirmed batch-9 ca47006: api integration 1006/1006 on Postgres 17; 327 commits since main, all Lacky Singh; gitleaks clean. B3-N1 is with the owner as N3. The apply-account roles in lane W's bootstrap change are owner item **N4**, which is a gate before any `terraform apply`.

**iOS nightly 51361739557 on 23a1a5f, attempt 2: cancelled by the 210-minute job timeout** (18:51 UTC).
- Phase timings: build 15:24–16:03 (39 min); main flows 16:06–17:43; screenshots 17:43–18:37; aged phase from 18:37 until it was cut off.
- Results: main flows 54/56, screenshots 18/18, aged 2/5 of those it reached. 14 aged flows and the test-clock phase never ran.
- Failures:
  - `J15 plan inputs`: `plan-inputs-changed` showed after an offline Save, which is iOS only. Android passed it on the same SHA, and iOS passed it on 6d6b87e. L2 (merged since) now disables Save offline, but the new check depends on the app seeing itself offline on iOS. Sent to the builder to confirm with the next iOS run.
  - **T9 repeats** (`rewards/02-badges`, `coin-glyph` above `rewards-streak`). Two iOS runs in a row, never on Android. Sent to the builder.
  - `Earned badge`: the known L7 issue. Its fix 34990ed was merged after this SHA.
  - **New, iOS only:** `J7 monthly read` and `links/02-monthly-read-link`: "Spent, seven hundred rupees" isn't visible. Android passed both on the same SHA, and iOS passed J7 on 6d6b87e. The run was cancelled before the hierarchy dump, and the e2e-ios artifact (17696940854) is 965 MB, too large to fetch here. Sent to the builder as **T10**.
- The timeout is now the main iOS risk: the job grows with every flow added. It needs either a longer `timeout-minutes` or a phase split. That's a workflow change, so I've sent it to the orchestrator.

**01:12 IST.** Merged lane R's `ws6/conf-insights` cdc9bf2. It fixes two api bugs:
- A closed cycle's summary now returns the money type stored at the cycle close (`lockedMoneyType`; engine-spec §13.5).
- In the setup cycle, the count of salary days until the first grade is now 4 (CL 73).

It adds three integration tests and removes no test line except an import. Gate: Lacky Singh; no `1c76b2a`; api unit 263, tsc and eslint clean; no-score 0 findings; prettier clean. Lane R reports integration 1008 on Postgres 16. The keep-both merge left the lane R status file with duplicated "Batch 3 progress" rows and an odd fence count. I rebuilt it from batch-9's side, took lane R's newer rows as asked, and appended its `conf-insights` gate block; it now has 18 fences.

Holding the builder's `ws3/k3-name-continue` 1ebd752 (K3, "Continue" on P-Name). It changes six existing tests (sign-in 4, error-shown 1, capture-blocking 1). Each change only swaps the button label they press, and the commit cites K3. K3 isn't on the orchestrator's list of approved test changes, so I've asked the orchestrator to confirm.

**01:25 IST.**
- **iOS timeout to 240 minutes** (owner, conflict-log 107 M24). It's on `ws9/ios-timeout-240` ee8c0e0, a one-line change to `timeout-minutes` in `e2e-nightly-ios.yml`, and merged. actionlint can't be installed here (its download host is blocked), so I parsed the YAML with python and ran prettier, both clean. The orchestrator is asking the owner for 330 (N5); the phases stay as one job until then.
- Merged lane M's `ws5/prd-gap-flows` ad02336. It includes `ws5/e2e-testids` 92b4ab7: testIDs `review-salary` and `card-set-up`, with no visible change. It adds the prd-gap flows 07–11, PDF fixtures, three new `age-account.mjs` stages with an integration test, and the steps in both nightlies.
  - The orchestrator cleared it: check-syntax 113 files, 0 errors; actionlint only SC2337; gitleaks clean.
  - My gate: Lacky Singh; no `1c76b2a`; no removed test lines; mobile 1772/1772; tsc and eslint clean (mobile, api); parser 711 passed; flow-ids 117 files, 0 unknown; flow-order 0 problems; sweeps 0 findings; node --test 77/77; prettier clean.
  - No Postgres here, so the orchestrator runs the age-account integration tests on the next head.
  - Lane M's concerns: 07 and 08 use 2 more of J1's 5 daily parse attempts, and `level-below` fails loudly if J2 isn't The Rookie.
- T9 and T10 are with the builder. K3 is held, waiting for the orchestrator.

**01:45 IST.** Merged 12 branches; each was checked for author and committer, `1c76b2a` and removed test lines.
- Builder:
  - `ws3/k3-name-continue` 1ebd752 (K3: P-Name's button says "Continue"). The orchestrator confirmed its six label-only test changes follow from K3 (OQ-B22). Flows press `profile-submit`.
  - `ws8/fix-ef-card-chip` 8e4dfde: the Provisional chip shows on any provisional EF result (D4).
  - `ws9/lane-b-status` 5b1a1b6.
- Lane D:
  - `ws3/e28-event-value-types` 7aa106b (E28): exact event value types. It adds `events-catalogue.test.mjs` to the mobile test script; `freeze` narrows `from=`.
  - `docs/e-decisions` 508d625 (E1, E3, E6, E7, E9–E26 and E29–E37). It changes consents and store-policies only for the "Send code" name. The data map gets DM-34–37 tables, labelled "Proposed, for counsel".
  - `docs/b9-sync` e336848.
  - `docs/doc-links` 8efd57b.
  - `docs/server-analytics-note` 48d7d68 (E27, Proposed).
  - `docs/releases-batch-9` 891f1fa.
  - `docs/adr-0901-seed-path` 259bb97.
- Lane M: `ws5/bank-narrations` 8cc7a16, parser test data only. The orchestrator cleared it.
- Lane W: `ws4/provider-settings` 579419f. MSG91 and Sentry are wired with empty DLT ids and no secret values. `checkProductionSettings()` stops prod from starting while a setting is missing. It adds 10 api unit tests. Terraform is code only and nothing is applied; the N4 gate still stands.

Gate on the merged head:
- frozen install Done; turbo lint+typecheck 16/16.
- Mobile test script: jest 1775/1775, analytics events match (87), node --test 17/17.
- Api unit 273, admin 111, parser 780.
- Sweeps 0 findings; flow-ids 117 files, 0 unknown; flow-order 0 problems; node --test 77/77; format:check clean.
- Lane status files all have an even fence count.

Waiting: the builder's `ws8/fix-by-hand-password` 185e347, until its promised follow-up for two more error codes.

Correction to my 01:05 note on J15: the iOS failure was the online flow `j15-plan-inputs`, whose check is that `plan-inputs-changed` *is* visible, and it wasn't. `j15-offline-save` is `android-only`. So on iOS an online Save didn't show the changed state. Sent back to the builder: does `useOnline` (expo-network) read the iOS simulator as offline, so that Save is blocked? L2 would make that worse. T9 stays with lane E, per the orchestrator.

**03:20 IST wake-up** (the session sat idle 01:45–03:07, so the 01:07 and 02:07 wake-ups were read late).
- **Nightly pair dispatched on 389e5f4:** Android 51444075091, iOS 51444079090 (240-minute limit). It's the first device run for L1/L2, K3, prd-gap 07–11 and E28.
- **Orchestrator confirmed e384b09:** actionlint clean except SC2337; api integration 1018/1018 on Postgres 17; 352 commits, all Lacky Singh; gitleaks clean.
- **Merged 19 branches** from the hand-off files `lane-S-2026-12-24.md` (on `docs/masvs-batch-9`), `lane-A-2026-12-24.md` (on `docs/a11y-day2`) and `lane-E-2026-12-24.md` (on `ws9/lane-e-day-two`), plus lanes R, M, D and the builder:
  - Lane S:
    - `docs/masvs-batch-9` b01d12f
    - `ws2/sec-web-delete-same-answer` 62b8ac7
    - `ws3/sec-app-log` a981566, which brings `ws3/sec-deep-links` 5896aa5
    - `ws3/sec-app-switcher` 20cdd6d (M9)
    - `ws3/sec-store-ats` 8da9b18 (M8)
    - `ws3/sec-sentry-native-user` 9f1dca7 (M4). Two `setUser(null)` assertions become `{ id: '' }`, an approved M4 test change, and the test cites it.
    - `ws2/sec-admin-authz` 363d89d (77 tests)
    - `ws2/sec-limit-tests` 1fd61d5 (14 tests)
    - `docs/adr-root-signal` 305592a (ADR 0315, Proposed)
  - Lane A:
    - `ws7/a11y-new-screens` 27d6a54
    - `ws3/a11y-focus-return` 5761004
    - `ws3/a11y-reduced-motion` 7dadacc
    - `ws3/a11y-narrow-width` dc4728c
    - `docs/a11y-day2` 70ec547
    - Their only removed test lines are import widenings.
  - Lane E: `ws9/lane-e-day-two` bf33a95, docs only.
  - Lane R: `ws6/conf-consent` f833bb7. A MINOR consent bump is accepted (consents §5), with a new unit test. In the status file I kept batch-9's newer Batch 3 rows and appended its gate block; it now has 20 fences.
  - Lane M: `ws5/gateway-pg` bca6664 (J2, M-Q7 answered). "<gateway> PG" is the gateway, not rent. The pinned corpus answers change as the old comment asked, and they cite J2.
  - Lane D: `docs/lane-d-status` e43ac1d.
  - Builder: `ws8/fix-by-hand-password` 185e347. Its follow-up for two more codes hasn't been pushed yet.
- **Gate on the merged head:**
  - Lacky Singh; no `1c76b2a`; frozen install Done; turbo lint+typecheck 16/16.
  - Mobile test script: jest 2111/2111, events match (87), node --test 20/20.
  - ui 546; api unit 277; admin 111; parser 782.
  - Sweeps 0 findings; flow-ids 117 files, 0 unknown; flow-order 0 problems; sweep self-tests 79/79; format:check clean.
- **Held:**
  - Lane E `ws9/e2e-home-bar-taps` 4b9d925: home-bar taps are held by the orchestrator. It also sets 240 minutes, which is already merged.
  - Lane E `ws9/rewards-badges-ios` 3a1634f: T9, an edit to an existing flow, needs the orchestrator's check.
  - Lane E `ws9/j18-card-check` 8a57d0e: a proposal waiting for the owner.
  - Never merged: lane E `ws9/e2e-ios-day-two` and `ws9/e2e-coverage-red-check-2`.
  - Lane P's `ws2/perf-export-connection` 53bc357, `ws6/perf-entry-list-2` dc278bc and `ws9/load-soak` 69bf28f: there's no `lane-P-2026-12-24.md` hand-off yet.
  - `proposal/*`: never.
- **New owner questions** from lane S's file: Q1 (the quiz-draft key) and Q2 (keep a coded device marker for 12 months after the device purge, so referrals can't be earned twice; recommended yes). From lane E's file: J18 card check, and T9 on Android only (both recommended yes).

**03:25 IST.** Merged lane R's `ws6/conf-goals-bills` d9a1509. It adds one api integration test (two bills due the same day get one reminder each, PRD §6.19) and the goals and bills conformance tables, with no source change. Lacky Singh; no `1c76b2a`; no removed test lines; api tsc and eslint clean; no-score 0 findings; prettier clean. Lane R reports integration all passed on Postgres 16.

**03:35 IST.** Merged the builder's `ws3/c1-offline-banner` a4396a3 (C1, conflict-log 107). While offline, Home, Spends, Goals and You show "You're offline. Showing what was saved." (`offline-banner-{tab}`). `offline_banner_shown` is sent once per session and is already in events.md. `useOnline` now keeps one shared connection state. It adds a new test and removes no lines. Gate: Lacky Singh; no `1c76b2a`; mobile 2117/2117, events match (87), node --test 20/20; tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; prettier clean. The offline flows (j05-checkin-offline, prd-gap/02) will show the banner from the next pair. The builder says `useOnline` wasn't in P-PlanInputs at 23a1a5f, so the iOS J15 online-save failure has another cause; 51444079090 will tell.

**03:40 IST.** Merged the builder's `ws8/fix-by-hand-password` follow-up 73d7a7a. The by-hand link now also shows for `statement_unsupported_layout` and `statement_no_transactions`; a wrong or missing password is still excluded. It adds two tests and removes none. Gate: Lacky Singh; no `1c76b2a`; statements tests 31/31; mobile tsc and eslint clean; copy-words 0 findings; prettier clean.

**03:50 IST.** Merged lane E's `ws9/e2e-home-bar-taps` 4b9d925, which the orchestrator cleared: check-syntax on the merge 115 files, 0 errors. It adds a `common/clear-home-bar.yaml` step before 100 iPhone taps near the home bar. It adds 433 flow lines and removes none, so no selector or assertion changes. `e2e-nightly-ios.yml` conflicted only on the timeout line, where both sides say 240 (M24); I kept batch-9's side. Gate: Lacky Singh; no `1c76b2a`; YAML parses, timeout 240; flow-ids 118 files, 0 unknown; flow-order 0 problems; sweep self-tests 79/79; prettier clean.
- Orchestrator confirmed c82bd90: api integration 1110/1110 on Postgres 17; gitleaks clean; 434 commits, all Lacky Singh; check-syntax 114 files, 0 errors; actionlint only SC2337.
- Still held: `ws9/rewards-badges-ios` (owner, T9); `ws9/j18-card-check` (owner); lane P's three branches, which the orchestrator is checking now.

**03:58 IST.** Merged lane P's three branches, which the orchestrator cleared at 03:50 (lane P's brief is owner-approved, so no hand-off file is needed):
- `ws2/perf-export-connection` 53bc357: an export no longer holds a DB connection while it uploads. Adds a new integration test.
- `ws6/perf-entry-list-2` dc278bc: the entry list draws only the rows near the screen. Changes ui `AnimatedRows`; adds new tests.
- `ws9/load-soak` 69bf28f: a k6 soak scenario.

Gate: Lacky Singh; no `1c76b2a`; no removed test lines; turbo lint+typecheck 16/16; mobile 2126/2126, events match (87), node --test 20/20; ui 550; api unit 277; sweeps 0 findings; flow-ids 0 unknown; format:check clean. **Watch in the next pair:** j04, j07 and any flow that scrolls to an older entry. If a flow there fails with "element not found", the windowed list is the likely cause; it goes to lane P and the builder.

**04:05 IST.** Merged the builder's `docs/c3-invite-field` fad7396 (C3): PRD PQ-14 now says the invite code field is on P-Consent (§5.4). Docs only; Lacky Singh; no `1c76b2a`; prettier clean. Holding `ws7/c2-first-unknown` c2e738f (C2) until the orchestrator confirms its test change: the several-unknowns case in plan-inputs.test now expects `/plan/inputs/2` instead of the list. That test was written to describe owner question OQ-B2, which C2 answers. Not for merge yet: `ws8/c4-money-type-reveal` d79ba32d, which waits for the orchestrator.

**04:12 IST.** Merged lane M's `ws5/merchant-mappings` b4d0e20 (D5, D6; `gateway-pg` and `bank-narrations` were already in).
- Mappings: Bundl Technologies → eating_out; Amazon Fresh and JioMart → food; Ola Electric → shopping; Google Play → fun; wallet top-ups → self_transfer (non-spend).
- Restaurant, hotel, cafe and dhaba words beat meal words. Eternal alone and Reliance Retail stay other. No insurer names are added.
- The old "Ambiguous" pins become the approved answers, with the corpus changes citing D5 and D6.
- Gate: Lacky Singh; no `1c76b2a`; parser 798 passed; no-score 0 findings; prettier clean; lane M status file has 12 fences.
- Nit: ruff (not in CI) finds one new ISC004 in `app/categorise.py:28`, the wallet regex split over two lines inside the tuple. That's style, not a bug; the batch-9 count goes from 20 to 21. Passed to lane M.
- Lane M's open LIC question goes to the owner.

**04:16 IST.** Merged lane M's `ws5/ruff-isc004` ed602e9, which parenthesises the self_transfer pattern with no behaviour change. Parser ruff findings are back to 20, all older than lane M's work. Parser 798 passed; Lacky Singh; no `1c76b2a`.

**04:25 IST.** Merged three builder branches for row-107 C items:
- `ws7/c2-first-unknown` c2e738f (C2): the Provisional chip opens the first Not sure step. The orchestrator cleared its one test change, OQ-B2 → `/plan/inputs/2`.
- `ws8/c5-past-months` 05b70db (C5): a "Past months" row on Insights opens `/cycles?from=insights`.
- `ws6/c6-a-grade-at-close` 0c8158e (C6): the cycle close grants `a_grade` the first time. It adds an engine-spec row and a new integration test; the builder reports api 1390 on Postgres.

Gate: Lacky Singh; no `1c76b2a`; C5 and C6 remove no test lines; turbo lint+typecheck 16/16; mobile 2128/2128, events match (87), node --test 20/20; api unit 277; sweeps 0 findings; flow-ids 0 unknown; format:check clean.
- Approved test changes now: B2, G9, L4, M4, M10, M11, E3, K3, L1, L2, C2 and C4. C4's j06 edit still needs check-syntax.
- Orchestrator confirmed d8a879c: api integration 1115/1115 on Postgres 17; 461 commits, all Lacky Singh; gitleaks clean; check-syntax 115 files, 0 errors.

**04:32 IST.** Merged the builder's `ws8/c4-money-type-reveal` 578e5bc (C4, cleared by the orchestrator: check-syntax 114 files, 0 errors). The money-type reveal opens on the first Insights visit after the unlock. `j06-money-type` gains only the wait for the reveal and the "See my insights" tap. The insights a11y test setup marks the reveal as seen, and no assertion changes. Nothing is removed in tests or flows. Gate: Lacky Singh; no `1c76b2a`; mobile 2130/2130, events match (87); tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; flow-order 0 problems; prettier clean. C5 and C6, merged at 04:25, edit no existing test or flow: they only add lines. Lane M's LIC pattern stays as it is; it's with the owner as N22.

**04:40 IST.** Merged the builder's `docs/c7-no-badges-on-you` b2b2d40 (C7) and `docs/c8-pending-held-only` ea54f9d (C8), docs only. Lacky Singh; no `1c76b2a`; no-score 0 findings; format:check clean. **Sent back:** `ws8/c9-investment-chip` e78d924 (C9). The app change is fine (mobile 2131/2131 on a trial merge), but it reformats every table divider in `prd-v1.md` (`|---|` → padded). That's 1,184 changed lines for a one-line doc edit, unrelated to C9, and it would conflict with every other PRD branch. I undid my local trial merge (unpushed; kept as local/batch-9-with-c9) and asked the builder for a branch with only the C9 lines.

**04:45 IST.** Pre-checked lane R's `ws1/conf-dictionary-1224` 9dd30da (L4 coffee → Food; J7 typed-only words in categories.json). Lacky Singh; no `1c76b2a`; its one changed expectation is the L4-approved "2 coffee 300" → food, and it cites L4. **Holding** it until lane M's companion branch arrives: alone, it turns two of lane M's coffee pins red in the parser, by design. "didi" (in J7) is held back because `parser.test.ts` expects "gift didi" to stay Other; sent to the orchestrator.

**04:48 IST.** Orchestrator confirmed 8c5df0a: api integration 1117/1117 on Postgres 17, including a-grade; 474 commits, all Lacky Singh; gitleaks clean.

**04:50 IST.** The orchestrator confirmed that J7 covers "didi": "gift didi" leaving Other is the approved change. J7 is added to the approved test changes. Lane R will add didi to `keywords_typed_only` with a J7 comment on the changed `parser.test.ts` line. `ws1/conf-dictionary-1224` merges together with lane M's companion branch. C9 stays sent back (the orchestrator agrees).

**04:52 IST.** Merged the builder's `docs/c10-no-subscriptions` 97f85aa (C10): PRD §6.14 "We found" no longer lists subscriptions. One line, docs only; Lacky Singh; no `1c76b2a`; prettier clean. C11 is waiting for its head.

**04:57 IST.** Merged the builder's `ws8/c11-card-bill-question` 28de77c (C11). Marking paid a bill named "card" or "credit" asks whether its spends were added one by one: Yes sends `card_bill_payment`, No sends a spend in the picked category. categories.md §8.5 is now decided. It adds three tests and removes no test lines; no flow changes, since j17's bill is Rent. Gate: Lacky Singh; no `1c76b2a`; mobile 2133/2133, events match (87); tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; prettier clean.

**05:05 IST.** Merged three branches:
- **Lane M `ws5/dictionary-1224` 126852d** (L4, J7). It brings lane R's `ws1/conf-dictionary-1224` 9dd30da: coffee → Food; `keywords_typed_only` for family words and "food", read by the engine and ignored by the parser.
  - Lane M's corpus pins move to the approved answers: coffee is food, and on statements bhai, ghar and maa read Other.
  - A new parser test checks that typed-only words are ignored.
  - Lane R's didi addition (J7) comes as a separate head.
- **Lane R `ws8/conf-permissions` 7130751** (P5, product rule 8): `blockedPermissions` gains READ_SMS, RECEIVE_SMS and READ_CONTACTS. Adds a new permissions test.
- **Builder `docs/c12-c14-design-notes` 0ea5aea:** ADR 0316 device attestation (C13) and ADR 0803 voice recognition (C14). Both are Proposed design notes; nothing is built or installed.

Gate: Lacky Singh; no `1c76b2a`; engine 560 passed + 1 skipped; parser 800; mobile 2135/2135, events match (87), node --test 20/20; turbo lint+typecheck 16/16; sweeps 0 findings; flow-ids 0 unknown; sweep self-tests 79/79; format:check clean.

**05:10 IST.** Merged lane D's `docs/releases-batch-9-merged` e13455f (release notes catch up to 069a8dc) and `docs/b9-sync-2` 8cf6417 (PRD, screens and journeys for C1, C2, C4 and C5). Docs only; Lacky Singh; no `1c76b2a`; prettier clean; no-score and copy-words 0 findings. Since 069a8dc, the release notes still lack C7, C8, C10, C11, L4/J7, P5 permissions and ADRs 0316/0803; sent to lane D.

**05:15 IST.** Merged lane B's `ws7/f4-share-levelup-monthly` f282bdc (F4). Share buttons on P-LevelUp (`level-up-share`) and the monthly read's last card (`monthly-read-share`) open `/share/identity?from=assessment`, which reads the saved assessment. It adds new tests and removes no test lines; no flow edits. Gate: Lacky Singh; no `1c76b2a`; mobile 2137/2137, events match (87); tsc and eslint clean; no-score, copy-words and a11y 0 findings; flow-ids 0 unknown; prettier clean.

**05:22 IST.** Merged three branches:
- Lane R `ws6/conf-premium-api` 8554ce2 (G2): `storeAssessment` counts a premium only when some cover is Yes (engine-spec §4.1 rule 2). The engine is untouched. Adds a new integration test.
- Lane R `ws8/conf-premium-field` c5789ab (G1): quiz step 3 shows the premium field only once a cover is Yes, and the PRD §4.3 row says so. Adds a new test. No e2e flow refers to the premium field.
- Lane D `docs/releases-batch-9-pass3` ea60471: the release notes add C7, C8, C10, C11, ADRs 0316/0803, L4, J7 and P5.

Gate: Lacky Singh; no `1c76b2a`; no removed test lines; turbo lint+typecheck 16/16; mobile 2139/2139, events match (87); api unit 277; sweeps 0 findings; flow-ids 0 unknown; format:check clean. No emulator here for G1's screenshots; the next nightly's screenshot pass covers quiz step 3.

**05:30 IST.** Merged lane B's `ws8/l3-past-cycle-spends` ef0d7f7 (L3). A closed cycle's `/entries?cycle=X` is P-Spends read-only:
- the range as the title, plus Spent;
- an Activity/Insights segment (`past-cycle-segment`);
- no add bar and no balance card.

PRD §6.12 is updated. It adds new tests and removes no test lines; no flow edits. Gate: Lacky Singh; no `1c76b2a`; mobile 2142/2142 (with lane P's windowed list), events match (87); tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; prettier clean. **Watch** `j07-late-entries` in the next pair: it scrolls the past cycle's list, which now has lane P's windowing and L3's new header.

**05:35 IST.** Merged lane R's `ws8/conf-resync-time` 0994bee (lane D item 1). A re-pushed lost entry now sends its own saved `occurredAt`, not now; the entry id stays and the event id is new (G10). Adds a new test. Gate: Lacky Singh; no `1c76b2a`; mobile 2143/2143; tsc and eslint clean; prettier clean. Owner caveat, coming on lane R's docs branch: the server's 48-hour rule (engine-spec §12.2 rule 2) still dates an old re-pushed entry by the day it arrives.

**05:42 IST.** Merged two branches:
- **Lane W `ws4/env-crosscheck` 6109fd2.** Code and Terraform only; nothing applied.
  - `docs/infra/env-crosscheck.md` checks code reads against Terraform, both ways.
  - Fix: the jobs now read `EXPO_ACCESS_TOKEN` and the dispatcher sends it. Adds a new integration test.
  - H3: admin-api gets `EXPORTS_BUCKET` and joins the bucket's create/delete-only writers. The api gets the WhatsApp and Apple provider IDs, empty until the owner has them.
  - My terraform.md nit is fixed, and lane W fixed its own WS-10.md:56.
  - The N4 gate still stands before any apply.
- **Lane R `ws6/conf-markpaid-streak` 2dec717** (J4): a bill marked paid counts for that day's streak (source `bill`). Adds a new integration test.

Gate: Lacky Singh; no `1c76b2a`; no removed test lines; api unit 277, tsc and eslint clean; no-score 0 findings; format:check clean; lane status files have even fence counts. Lane W reports terraform fmt, validate, tflint and checkov clean, and api 1279 on Postgres 16. Lane R reports 1112.

**05:48 IST.** Merged lane B's `ws7/f2-prefill-caption` 4cece40 (F2/B17, with A6). A signed-in quiz pre-fills known answers with a grey caption ("From your quiz" or "From your setup") that goes once the field is edited. PRD §4.3 rule 9 is updated. It merged cleanly with G1's premium-field change in `steps.tsx`. It adds a new test and removes no test lines; no flow edits (common/quiz.yaml erases the salary first). Gate: Lacky Singh; no `1c76b2a`; mobile 2147/2147, events match (87); tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; prettier clean. **Watch** J2 and J3 in the next pair.

**05:55 IST.** Merged the builder's clean C9, `ws8/c9-investment-chip-v2` 289e2b0: P-EntryList's type chips gain Investments, also in L3's past-cycle view. It's 4 files, +20/−2, with one PRD §6.11 line and no table reformat. The old `ws8/c9-investment-chip` e78d924 is dropped. Gate: Lacky Singh; no `1c76b2a`; mobile 2148/2148, events match (87); tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; prettier clean.
- Orchestrator confirmed a1d96d1: api integration 1118/1118 on Postgres 17; 517 commits, all Lacky Singh; gitleaks clean; check-syntax 115 files, 0 errors. The engine's one skip is the existing `benchmarks.test` skipIf(!HAS_WORKBOOK).
- Coming: L3 Income, which adds `incomePaise` to InsightsSummary. The contract change is authorised by the orchestrator; I'll check the openapi regen when it arrives.

**04:10 IST wake-up** (07:37 UTC trigger read at 22:39 UTC; logged at 04:15 IST).
- **iOS 51444079090 attempt 1 never ran:** "not acquired by Runner of type hosted", the macOS arm64 capacity problem again. I re-ran the failed job; attempt 2 is running. Android 51444075091 is still running.
- Merged from lane P's hand-off (`lane-P-2026-12-24.md` on `ws9/load-report-2`):
  - `ws6/perf-push-senders` 9dd0b0e: one user's failure no longer stops later users' pushes or job steps. Adds a new integration test `push-failures.test.ts`, and the architecture.md rule changes with it. It merged cleanly with lane W's Expo token change: `notifications-dispatch.ts` still passes `accessToken: config.expoAccessToken`.
  - `ws9/load-report-2` 819065c: the load report and the hand-off file.
- Merged lane B's `ws9/lane-b-status` bd88403.
- Gate: Lacky Singh; no `1c76b2a`; no removed test lines; api unit 277, tsc and eslint clean; no-score 0 findings; format:check clean.
- Lane P asks for P-EntryList in the Android nightly, in both themes and with TalkBack, for the windowed list. That's in the 09:08 pair's screenshot pass; TalkBack needs a person.

**04:16 IST.** Correction to the line above: that wake-up fired at 22:37 UTC (04:07 IST), not 07:37 UTC.

**04:20 IST.** Merged lane R's `ws6/conf-goal-date` d87f316 (G5): goal create and edit refuse a `targetDate` before today (IST) with the existing `invalidRequest` error, so there's no contract change. Adds a new integration test. Lacky Singh; no `1c76b2a`; api tsc and eslint clean; prettier clean.

**04:24 IST.** Merged lane W's `ws4/runbooks` 8000e2d. Docs only: runbooks for the first staging deploy, secret rotation and job re-runs, plus a database-restore fix. Lacky Singh; no `1c76b2a`; format:check clean; no secret-looking values. The first-staging-deploy §0 lists 7 owner items before any deploy (bootstrap with N4, 11 repo vars, 3 secrets, the production environment, the first infra apply, third-party values, DNS). New gaps: W-8 (nothing creates the first admin) and W-9 (`JWT_SIGNING_KEY_PREVIOUS` can't be mapped in Terraform); both go to the orchestrator.

**04:32 IST.** Merged lane B's `ws6/l3-income-contract` d254484, a **contract change** authorised by the orchestrator (L3 Income).
- Additive `incomePaise: Paise` on InsightsSummary.
- A past month's Spends shows Income beside Spent.
- Adds a new integration test (insights-summary) and a new mobile test. Two typed mobile fixtures gain `incomePaise: 0`, with no assertion changed and no test lines removed.

Gate: Lacky Singh; no `1c76b2a`; `pnpm openapi` and `api:generate` reproduce the committed openapi.json and schema.d.ts byte for byte, and the mobile `check-api-schema` passes. Contracts 58; turbo lint+typecheck 16/16; mobile 2149/2149 (merged with C9 v2 in EntryListScreen), events match (87); api unit 277; admin 111; sweeps 0 findings; flow-ids 0 unknown; format:check clean. Lane B reports api 1398 on Postgres.

**04:42 IST.**
- Merged lane B's `docs/k1-send-code-enabled` 97964e3 (K1): PRD §5.2 says Send code is always enabled, offline aside. One line; Lacky Singh; no `1c76b2a`; prettier clean.
- Not merging lane B's `docs/m21-keep-account-proposed` 017ae7e: it waits for N17.
- **Sent back:** lane R's `ws6/conf-tiles-locked` 6c0004e (I1, a contract change the orchestrator authorised).
  - Alone it is sound: openapi and schema regenerate exactly, mobile jest 2150, contracts 58, api unit 277.
  - On batch-9 it **fails mobile typecheck**: `past-cycle.test.tsx(54)`, lane B's L3 fixture, lacks the new required `tilesLocked`. The two branches were cut before each other.
  - Jest passes, because it doesn't type-check, so only `tsc` caught it.
  - I undid my unpushed trial merge (kept as local/batch-9-with-tiles-locked) and asked lane R for a commit on top of batch-9 that adds the field to that fixture.
  - Its own test edits only supply the new required field (`tilesLocked: false`, or `true` on the two existing locked cases), with expectations unchanged; I've noted them for the orchestrator.
- Orchestrator confirmed 6c169b6: api integration 1136/1136 on Postgres 17; 544 commits, all Lacky Singh; gitleaks clean; check-syntax 115 files, 0 errors. L3 Income d254484 is cleared and merged.

**04:50 IST.** Merged lane R's `ws6/conf-n16-evening` 668ad7b (G7): a capped N16 defers to the next 7 pm 'evening' slot, for up to 2 days, and notifications.md §1.2 says so. Adds a new unit test. Lacky Singh; no `1c76b2a`; api unit 278 (in a single run here, so lane R's two timeouts with parallel gates didn't recur); tsc and eslint clean; format:check clean. Holding lane W's `ws10/reveal-rate-limit` edc85e9 (H2: admin reveal limited to 30/hour per staff member) for the orchestrator. It changes `packages/contracts` (the admin reveal route declares 429; admin-openapi.json regenerated).

**04:55 IST.** Orchestrator confirmed 8a0b5de: api integration 1138/1138 on Postgres 17 (insights-summary income, goals, streaks, push-failures); 554 commits, all Lacky Singh; gitleaks clean.

**08:10 IST.** The session sat idle 04:57–08:07, so the 05:07, 06:07, 07:07 and 08:07 wake-ups were read late.
- Merged lane W's `ws10/reveal-rate-limit` edc85e9 (H2, row 107; the orchestrator cleared its admin contract change). POST /admin/users/{id}/reveal is limited to 30 an hour per staff member; the 31st gets a 429 with no audit row. Adds a new integration test.
- Gate: Lacky Singh; no `1c76b2a`; no removed test lines. `pnpm openapi` and the admin `api:generate` reproduce `admin-openapi.json` and the admin `schema.d.ts` exactly, and the app `openapi.json` is unchanged. Contracts 58; turbo lint+typecheck 16/16; api unit 278; admin 111 plus check-api-schema; no-score 0 findings; format:check clean; lane W status file has 22 fences.
- The orchestrator cleared I1's fixture-only test lines; tiles-locked merges once lane R brings in batch-9 and fixes the past-cycle fixture.

**Nightly pair on 389e5f4** (dispatched 03:08 IST; iOS was re-run after a runner-capacity miss):
- **Android 51444075091: 104/106.** Job 21:38–23:31 UTC.
- **iOS 51444079090 attempt 2: 86/90.** Job 22:40–01:45 UTC, 185 of the 240 minutes; every phase ran.
- Fixed since the last pair: J15 plan inputs, the monthly read and its notification link (T10 doesn't repeat), Earned badge (L7) and the aged Lifestyle flow (L1). All four now pass on iOS.
- Failures:
  - **`prd-gap/09-deposit-level-up`, both platforms: a flow fault in lane M's new flow.** It waits for `new-goal`, but J2's account has only the emergency fund, and GL2 (CL 106, `goals.test.tsx` "no New goal") removes that button in exactly that case. The hierarchy shows the EF card loaded and no New goal button. Sent to lane M: wait for the EF card (or `loaded-content`) instead. It needs the orchestrator's check-syntax.
  - **`J4 held referral coins`, Android only:** failed after 2 minutes with no assertion text and no hierarchy group in the log. It passed on iOS here and on Android on 23a1a5f. Unexplained for now. The e2e-android artifact (17717712254) has the Maestro output, but its host is blocked here. Watch the next pair.
  - **`J3 missing answer added later`, iOS only:** stuck on P-Reveal with `reveal-save` at y 793–841, on the home bar. This SHA predates lane E's home-bar fix (912e548, merged 03:50), which covers exactly `j03-missing-answer` `reveal-save`.
  - **`prd-gap/06-provisional-chips`, iOS only:** a knock-on from J3. It expects J3 to have answered the emergency fund, so P-Plan still showed Provisional.
  - **T9 `rewards/02-badges`, iOS only:** known; waits for the owner's answer on `ws9/rewards-badges-ios`.

**08:35 IST.** Merged from lane E's updated hand-off (`lane-E-2026-12-24.md` on `ws9/lane-e-day-two-2`):
- `ws6/home-pills-keep` 1a2eca2, an **app fix**: Home keeps the coin and streak pills when a refresh fails (PRD §3.2), instead of hiding them. Lane E found it in iOS run 51412895791. Adds a new test in `pills.test.tsx`; the only removed test line is an import widening.
- `ws9/lane-e-day-two-2` 386a881: lane E's triage and journey-coverage draft 8.

Also merged lane P's `ws9/load-report-2` follow-up 9c5d8e6 (status only).

Lane E's triage of the 389e5f4 pair agrees with mine. **J4 held referral coins on Android is explained:** Maestro's Android driver died before the flow's first step ("Device server died during 'deviceInfo' … DEADLINE_EXCEEDED"), and the next flow passed. That's not an app or flow bug unless it repeats.

Not fixed, per lane E: opened offline from a cold start, Home still has no pills (offline-sync.md §1). That's for the builder.

Gate: Lacky Singh; no `1c76b2a`; mobile 2150/2150, events match (87); tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; format:check clean; lane status files have even fence counts.

**08:40 IST.** Merged lane M's `ws5/lane-m-final` fc43353 (status only). Lacky Singh; no `1c76b2a`; format clean. Lane M stopped at 07:00 without the prd-gap/09 fix. Its final report to the orchestrator has the one-step change (wait for text 'Add money, Emergency fund' instead of `new-goal`), and the orchestrator decides who makes it.

**08:45 IST.** Merged the orchestrator's `ws5/prd-gap-09-ef-only` b0f4783 (its check-syntax: 115 files, 0 errors). `prd-gap/09` waits for text 'Add money, Emergency fund' instead of `new-goal`, which GL2 hides when only the EF goal exists. One step plus a comment; no assertion removed; the flow is new today and has never passed. Lacky Singh; no `1c76b2a`; flow-ids 0 unknown; flow-order 0 problems; prettier clean. Lane M's `ws5/lane-m-final` was already merged at 08:40.

**08:55 IST.** Merged lane R's final two branches. Lane R has now stopped.
- `ws6/conf-batch-reject` a5c86b1 (G9): POST /entries rejects a bad event alone (`invalid_entry`, already in the contract's list) and applies the rest in order. The one changed expectation in `sync.test.ts` is the owner-approved G9 change, and it cites G9. Adds two new tests; offline-sync.md scenarios 23 and 24 follow.
- `ws6/conf-docs-1224` 24adc60: the owner's doc decisions (G5, G6, G8, G11, J5), `docs/qa/conformance/owner-decisions-1224.md` with the 48-hour caveat, and lane R's final status.

Gate: Lacky Singh; no `1c76b2a`; api unit 278, tsc and eslint clean; no-score 0 findings; format:check clean; lane R status file has 20 fences.

Left by lane R (in its status file), with no owner yet:
- `ws6/conf-tiles-locked` 6c0004e (I1), which needs batch-9 merged in plus `tilesLocked` on lane B's `past-cycle.test.tsx` fixture;
- "didi" under J7;
- three branches committed locally but not pushed: `ws6/conf-n12-variant` (G4, migration 0006), `ws1/conf-plurals` (G12) and `ws6/conf-goal-takeout`.

**09:00 IST.** Merged lane B's `ws7/home-pills-offline-start` 37d7a0f, the fix lane E flagged: on a cold start offline, Home shows the kept coins and streak from the outbox's `coins` and `streak` snapshots (offline-sync.md §1). No new wording. Adds two new tests and removes no test lines; no flow edits. Gate: Lacky Singh; no `1c76b2a`; mobile 2152/2152, events match (87); tsc and eslint clean; sweeps 0 findings; flow-ids 0 unknown; prettier clean.

**09:03 IST.** The orchestrator assigned all of lane R's loose ends to the builder: the I1 tiles-locked rework, "didi" (J7), and rebuilding G4 (migration 0006), G12 and goal-takeout. home-pills-offline-start is merged (09:00). The orchestrator is running Postgres on the current head.

**09:05 IST.** Orchestrator confirmed 4528a3b: api integration 1144/1144 on Postgres 17, including G9, G7 and H2; 589 commits, all Lacky Singh; gitleaks clean.

**09:10 IST.** Merged `ws6/conf-tiles-locked` 6cc4663 (I1, a contract change the orchestrator authorised). Lane R wrote it; lane B finished it by merging in batch-9 and adding `tilesLocked: false` to its own `past-cycle.test.tsx` fixture.
- InsightsSummary gains the required `tilesLocked`. "Add a few more spends" shows only under 10 spends.
- Test edits only supply the new field, with no expectation changed; the orchestrator cleared them. Adds a new api test and a new mobile test.

Gate: Lacky Singh; no `1c76b2a`; `pnpm openapi` and `api:generate` reproduce the committed files exactly; contracts 58; turbo lint+typecheck 16/16 (the earlier tsc clash is gone); mobile 2153/2153; api unit 278; sweeps 0 findings; flow-ids 0 unknown; format:check clean.

**08:28 IST (02:58 UTC). Correction:** my stamps from 08:35 to 09:10 above ran ahead of the clock. Those entries were written between 08:12 and 08:27 IST, in the order shown. The next nightly pair is still due at 09:09 IST (03:39 UTC).

**08:35 IST.** Merged `ws1/conf-didi` 4405466 (J7; lane B took it over from lane R). "didi" joins Family's `keywords_typed_only`. The one changed expectation, parser.test "gift for didi 2000" → family, is the approved J7 change and cites it. categories.md §9.1 is updated. Gate: Lacky Singh; no `1c76b2a`; engine 560 passed + 1 skipped, tsc clean; parser 800 (typed-only words never reach statements); format:check clean; no-score 0 findings.

**08:48 IST.** Merged `ws6/conf-n12-variant` 2e99b5f (G4; lane B rebuilt it for lane R). This is a **database migration** the orchestrator authorised; row 107 approves the nullable `notifications.variant`.
- `0006_n12_variant.sql` is one `ALTER TABLE "notifications" ADD COLUMN "variant" text;`, plus its snapshot and journal entry.
- markSent records the push variant, and N12 starts after the last one; SMS rows stay null. data-model.md is updated.
- Adds two new integration tests and removes no test lines.

Gate: Lacky Singh; no `1c76b2a`; `pnpm db:generate` reports no schema changes (the migration matches the schema); db 6; turbo lint+typecheck 16/16; api unit 278; mobile 2153; admin 111; format:check clean. Lane B reports api 1424 on Postgres. The orchestrator should confirm the migration with integration on this head.

**08:58 IST.** Merged `ws1/conf-plurals` fa2d229 (G12; lane B rebuilt it for lane R).
- 52 plurals of §9.1 English count nouns go into categories.json; no brand names, Hinglish words or mass nouns.
- Lane M's corpus pins move as G12 asked: the snacks narration goes from DICTIONARY_GAPS (now empty, hence parser's 1 skip) to Food. Every other pin keeps its answer.
- `categories.md` §9.1 conflicted with didi's edit to the same sentence. I resolved it by keeping batch-9's text and appending the plurals sentence; both facts are kept.

Gate: Lacky Singh; no `1c76b2a`; categories.json parses and still has didi; engine 561 passed + 1 skipped; parser 800 + 1 skipped; mobile 2153; turbo lint+typecheck 16/16; no-score 0 findings; format:check clean.

**09:00 IST.** Merged `ws6/conf-goal-takeout` 49f41428 (lane B rebuilt it for lane R): one new goals.test case, in which an EF withdrawal re-runs the assessment and lowers the level. Conformance goals.md row 28 is now covered. Tests and docs only; Lacky Singh; no `1c76b2a`; api tsc and eslint clean; prettier clean. That completes lane R's list. Orchestrator confirmed 325df20: migration 0006 is exactly the one ALTER TABLE; api integration 1147/1147 on Postgres 17 with the real migrations; 606 commits, all Lacky Singh; gitleaks clean.

**09:05 IST.** The orchestrator checked the owner lanes' day-two reports: every cleared head is in batch-9. Not merged, correctly:
- `ws9/rewards-badges-ios` (owner N18) and `ws9/j18-card-check` (owner N19);
- `proposal/dependency-audit` (owner N30);
- `proposal/sessions-device-index`, whose migration 0006 clashes with G4; lane P is redoing it as 0007.

Day three starts for lanes S, A, E and P, with hand-offs in their status files. Migration order: lane P's index 0007, then the builder's consents migration 0008.

**09:08 IST.** Merged lane W's `ws2/posthog-erasure` 5b3bb9a (E38, row 107). Account erasure asks PostHog to delete the member's person, events and recordings, inside the erasure transaction; a failure rolls back for the next hourly run. It's a no-op until `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID` are set. It uses `fetch`, with no new dependency, and logs only the status. Terraform adds the secret, with nothing applied. Adds 4 new unit tests and 4 new integration tests; removes no test lines. Gate: Lacky Singh; no `1c76b2a`; api unit 282, tsc and eslint clean; no-score 0 findings; format:check clean; lane status files have even fence counts. Lane W reports api 1291 on Postgres 16 and Terraform checks clean.

**09:12 IST.** Merged lane B's `ws10/first-admin-bootstrap` fce38ec (W-8, reassigned from lane W). No contract or DB change.
- A one-off `dist/bootstrap-admin.js` reads FIRST_ADMIN_EMAIL and inserts one active admin under an advisory lock.
- It refuses when an active admin exists or the email is taken. It writes a `staff.bootstrap` audit row with no email.
- The runbook, the Dockerfile comment and apps/api/CLAUDE.md's entry list (now seven entry files) are updated.
- Adds new tests; the only removed test line is an import widening.

Gate: Lacky Singh; no `1c76b2a`; turbo lint+typecheck 16/16; api unit 283; api build produces all 7 entry files including bootstrap-admin; format:check clean. Lane B reports api 1430 on Postgres. Lane W's leftovers: B3, W-8 and P2 to the builder; W-9 and P6 to the owner's lane S.

**09:10 IST wake-up.** **Nightly pair dispatched on ad3cfb9:** Android 51502228807, iOS 51502231532. It's the first device run for the home-bar taps, lanes S, A and P, C1–C11, F2, F4, L3 with Income, G1/G2/G4/G7/G9/G12, I1, J7, K1, K3, H2, E38, W-8, the Home pills fixes and the prd-gap/09 fix. Watch list: j04/j07 and older-entry scrolls (windowed list plus L3), J2/J3 (F2 pre-fill), offline flows (C1 banner), quiz step 3 screenshots (G1), Home pills, prd-gap/06 and /09.

**09:12 IST.** Orchestrator confirmed the nightly head ad3cfb9: api integration 1156/1156 on Postgres 17 (privacy-erasure-analytics, admin-bootstrap, goals take-out); 619 commits, all Lacky Singh; gitleaks clean; `1c76b2a` absent. The apps/api/CLAUDE.md entry-list edit is fine (WS2's file).

**09:22 IST.** Merged lane B's `ws6/b3-cycle-map` 3d8810e (B3, row 107), a **contract change** the orchestrator authorised (ruling a).
- A closed cycle is read with the category map stored on its monthly summary. GET /cycles/{start}/entries gains `bucketCategories` (additive); the summary and /insights/year use each cycle's own map.
- A past month's See entries filters buckets by that map.
- Adds new tests and removes no test lines; `query-counts.test` is unchanged.

Gate: Lacky Singh; no `1c76b2a`; `pnpm openapi` and the mobile and admin `api:generate` reproduce the committed files exactly; contracts 58; turbo lint+typecheck 16/16; mobile 2154/2154; api unit 283; admin 111; sweeps 0 findings; flow-ids 0 unknown; format:check clean. Lane B reports api 1429 on Postgres. It lands after the pair on ad3cfb9 was dispatched, so the next pair covers it.

**09:24 IST.** The orchestrator cleared B3 after my merge, so no action was needed. **Migration rule:** lane P's index is meant to be 0007 and the builder's P2 0008. Whichever lands first takes 0007, and the second regenerates so the journal stays linear. Never merge two migrations with the same number; I'll check `packages/db/migrations/meta/_journal.json` on every db branch.

**09:28 IST.** Two db branches both claim **migration 0007**: lane P's `ws2/sessions-device-index` 99cef3e (2 indexes) and lane B's `ws2/consents-append-only` e573027 (P2: purge role, revoke and a trigger making consents append-only). Holding both for the orchestrator's db clearance. Planned order: lane P's index as 0007, then lane B renumbers P2 to 0008. Never two of the same number.

**09:30 IST.** Orchestrator confirmed 281381b: api integration 1159/1159 on Postgres 17, including cycle-map; gitleaks clean. B3's app side first runs on a device in the next pair.

**09:32 IST.** Merged lane B's `ws2/consents-append-only` e573027 (P2) as **migration 0007**, as the orchestrator cleared it. Its review: an idempotent NOLOGIN purge role; REVOKE UPDATE, DELETE; a trigger refusing UPDATE always and DELETE except as the purge role; the only consents DELETE is purge.ts under SET LOCAL ROLE. Its trial merge passed integration 1162/1162 on the real migrations. Gate: Lacky Singh; no `1c76b2a`; the journal is linear (0005, 0006, 0007); `db:generate` reports no schema changes and `drizzle-kit check` passes; db 6; turbo lint+typecheck 16/16; api unit 283; format:check clean. **Lane P's `ws2/sessions-device-index` 99cef3e must now regenerate as 0008** before I can merge it.

**09:34 IST.** The orchestrator's two messages crossed: one cleared P2 as 0007 (acted on at 09:32), the other cleared lane P's index as 0007 with P2 renumbered. P2 is already pushed as 0007 (4072a94), and pushed history isn't rewritten. I've recommended that lane P regenerate its index as 0008 on top. Holding `ws2/sessions-device-index` 99cef3e, because merging it as it is would put two 0007s in the journal.

**09:36 IST.** Holding the builder's `ws4/worker-env-trim` c440d73 (W-6: the worker loses db settings and keys it doesn't use; Terraform in both envs, nothing applied). Two reasons: W-6 wasn't in the leftovers assigned to the builder, and `terraform validate` wasn't run (registry.terraform.io is blocked). Asked the orchestrator for clearance and a validate/tflint/checkov run.

**09:40 IST.** Merged the orchestrator's `ws2/sessions-device-index-0008` 6ee9e38, lane P's index regenerated as **migration 0008** on top of P2's 0007. It has two CREATE INDEX statements (sessions.device_id, statements.consent_id), lane P's schema change and its test. The orchestrator's integration on migrations 0000–0008 passed 1162/1162. Gate: Lacky Singh; no `1c76b2a`; the journal is linear (0006, 0007, 0008); `db:generate` reports no schema changes and `drizzle-kit check` passes; db 8; turbo lint+typecheck 16/16; api unit 283; format:check clean. **Never merge** lane P's old `ws2/sessions-device-index` 99cef3e (a duplicate 0007).

**09:42 IST.** The orchestrator confirmed P2 stays 0007, and the 0008 index is merged. W-6 c440d73 is authorised (given to the builder at 09:31) but stays held until lane S runs terraform fmt, validate, tflint and checkov on it. Don't dispatch infra.yml by hand. W-5, the builder's next task: remove GCP_REGION from common_env and add a test that every env var Terraform sets is read by the config. It also needs lane S's validate.

**09:46 IST.** Merged the builder's `ws2/analytics-withdrawal-erase` 816cf63. It builds consents.md §7's existing rule that analytics withdrawal triggers PostHog person and event deletion by a job.
- The hourly privacy-requests job erases each unhandled analytics withdrawal with E38's eraser and records an `analytics.erased` audit row naming the consent row only.
- A failure is retried next hour. It does nothing while PostHog is unconfigured.
- No contract or DB change. Adds a new integration test and removes no test lines.

Gate: Lacky Singh; no `1c76b2a`; api unit 283, tsc and eslint clean; no-score 0 findings; format:check clean. The builder reports api 1444 on Postgres.

**09:48 IST.** Orchestrator confirmed b611c9d: api integration 1164/1164 on Postgres 17 with migrations through 0008, including consents-append-only and privacy-analytics-withdrawal; 641 commits, all Lacky Singh; gitleaks clean.

**10:20 IST wake-up (day three).** Merged 17 branches from the day-three hand-offs of lanes A (`docs/a11y-day3`), S (`docs/masvs-day-three`), P (`ws9/load-report-3`) and E (`ws9/lane-e-day-three`), plus lane B's status:
- Lane A:
  - `ws3/a11y-hero-focus-ring` 30b6783 (M13)
  - `ws8/a11y-try-again` c0188d4 (M20)
  - `ws3/a11y-colour-pairs` c5f1e18 (M14)
  - `ws3/a11y-toasts-and-rules` a3a6f26 (M15–M18)
  - `ws3/a11y-dates-in-full` 01271ae (M10). Its 94 changed test lines are the M10-approved change, cited in the commit.
  - `ws8/a11y-daymap-list` 879e923 (M11, an approved test change)
  - `ws3/a11y-focus-return-flows` 4f4d5e6
  - `ws3/a11y-day3-screens` 4b26d56
  - `docs/a11y-day3` b1f312b
- Lane S: `docs/masvs-day-three` e8851c3, docs.
- Lane P:
  - `ws6/push-once` 4e36814
  - `ws6/sentry-bundle` 8a999a8 (M26). No new dependency; the build gains a bundle-modules check.
  - `ws2/settings-test-time` d4995b2: the start tests' timeout becomes a named constant.
  - `ws2/otp-limit-docs` 2a5c08f (M25). Its two doc lines conflicted with lane S's wording of the same fact; I kept lane S's.
  - `ws9/load-report-3` 8dae49e
- Lane B `ws9/lane-b-status` 80e9834; lane E `ws9/lane-e-day-three` 00e9ed0.

Gate: Lacky Singh; no `1c76b2a`; frozen install Done; turbo lint+typecheck 16/16; mobile 2219/2219, events match (87), node --test 20/20; ui 595; api unit 283; flow-ids 118 files, 0 unknown; flow-order 0 problems; sweeps 0 findings; sweep self-tests 86/86; format:check clean.

**Held:**
- Lane A `ws3/a11y-rings-contrast` 915548b (M12) and `ws3/a11y-consent-hint` 0c80388 (M19). Each changes an existing assertion to what the decision prescribes (rings at 1, not 0.7; the hint naming the three ticks). M12 and M19 aren't on the approved test-change list, so they're with the orchestrator.
- Lane E `ws9/e2e-day3-main` c14deb5 (6 new flows; edits j02, j07, j12 and the configs), `ws9/e2e-day3-aged` c7cdc16 (5 new flows, an `a-grade` stage, both nightlies) and `ws9/e2e-aged-evidence` 270a377 (workflows). They need check-syntax, and the edits to existing flows need clearance.
- Builder W-6 `ws4/worker-env-trim`, now e3ad4b6, waits for lane S's terraform validate.

**10:25 IST.** The orchestrator cleared these, and I merged them:
- Lane A `ws3/a11y-rings-contrast` 915548b (M12) and `ws3/a11y-consent-hint` 0c80388 (M19). M12 and M19 join the approved test changes.
- Lane E `ws9/e2e-day3-main` c14deb5, with 6 new flows covering C1, C9, C11, F2, G1, K1 and F4 level-up. Existing flows: j02 gains an F2 check, j07 gains F4 Share, j12 changes only a comment.
- Lane E `ws9/e2e-day3-aged` c7cdc16, with 5 aged flows (C4, C5, C6, F4 monthly read, L3), the `a-grade` stage with 5 integration tests, and both nightlies.
- Lane E `ws9/e2e-aged-evidence` 270a377: a failed aged flow is explained in the job log.

Each was check-syntax clean alone. No flow assertion was removed.

Gate on the combined head: Lacky Singh; no `1c76b2a`; both nightly workflows parse, iOS timeout still 240; flow-ids 129 files, 0 unknown; flow-order 0 problems; sweeps 0 findings; sweep self-tests 91/91; turbo lint+typecheck 16/16; mobile 2220; ui 595; api unit 283; format:check clean. Sent to the orchestrator for check-syntax and actionlint on the combined workflows.

**10:22 IST.** Orchestrator confirmed 8a43703: api integration 1170/1170 on Postgres 17, including push-once; 689 commits since main, all Lacky Singh; gitleaks clean; no AI mentions in commit messages. The combined check on d2afb3c (lane E's workflows plus the a-grade stage) is pending.

**10:27 IST.** Orchestrator confirmed d2afb3c: check-syntax 126 files, 0 errors; actionlint only SC2337; flow-ids 129, 0 unknown; flow-order 0; api integration 1175/1175 on Postgres 17, including the a-grade stage; 707 commits, all Lacky Singh; gitleaks clean. It wants a fresh pair on d2afb3c once the ad3cfb9 pair finishes, before batch-9 goes to the owner for main. Under the 6-hour rule that pair can go at 15:09 IST (09:39 UTC) at the earliest, unless the owner overrides.

**10:28 IST.** The orchestrator agrees: keep the 6-hour rule and dispatch at 15:09 IST (09:39 UTC) on whatever the head is then, with no hold on merges. I'll report the dispatched SHA so it can run the pre-push checks on that exact commit.

**10:40 IST.** Merged lane S's day-three hand-off and the builder's W-5/W-6, all cleared by the orchestrator (trial merge: integration 1176/1176, mobile 2224, admin 116):
- `ws3/sec-forget-on-sign-out` 5850496, merged first as a **privacy fix**: signing out now clears the last member's quiz answers and name from the phone.
- `ws2/hono-patch` c26d776: hono 4.13.23 → 4.13.27 in api and contracts, plus the lockfile. A patch to an existing dependency, so no ADR.
- `ws4/jwt-previous-key` 1905301 (W-9).
- `ws4/erasure-failure-alert` 20c7f49 (P6).
- `ws2/sec-admin-session` 20cd678.
- `docs/masvs-day-three` 00a460b and `docs/lane-s-day-three` f739eb6.
- `ws4/worker-env-trim` e3ad4b6 (W-5, W-6). Lane S ran terraform fmt, validate, tflint and checkov at e3ad4b65, and all pass. Nothing is applied.

Gate: Lacky Singh; no `1c76b2a`; no removed test lines; frozen install Done (hono 4.13.27 installed); turbo lint+typecheck 16/16; mobile 2224/2224, events match (87); api unit 296; admin 116; contracts 58; sweeps 0 findings; flow-ids 0 unknown; format:check clean. Known load timeouts (production-settings, admin-export-wiring): none in this run.

**10:48 IST.** Orchestrator confirmed ab450aa: frozen install OK; api integration 1176/1176 on Postgres 17; gitleaks clean; 730 commits, all Lacky Singh. **New owner lanes from today:** F (statement parser and engine; ws5/ws1 branches) and Q (docs and admin console; docs/ws10 branches). Their hand-offs come through the owner, like lanes E, A, S and P; proposal/* waits for the orchestrator.

**10:55 IST.** Two more owner-run lanes: G (phone offline sync and local data; ws3/outbox-*, ws3/local-storage-upgrades and similar) and H (api business rules and data rights; ws2/export-complete, ws2/erasure-complete, ws6/*-rules and similar). That makes eight owner lanes: E, A, S, P, F, Q, G and H. All hand-offs are relayed by the owner. proposal/* waits for the orchestrator's clearance, and any packages/db change waits for its Postgres run.

**11:10 IST wake-up.** **Android 51502228807 on ad3cfb9: 106/106 passed, the first fully green Android nightly on batch-9** (job 03:39–05:21 UTC). That includes prd-gap/09 and the home-bar taps. iOS 51502231532 is still running. New day-four branches from the owner lanes (a11y, e2e, masvs-crypto, authz-matrix, log-redaction, testids-day4 and others) aren't in any hand-off file yet; lane Q's hand-off table is still empty. Nothing merged. The next pair goes out at 15:09 IST.

**12:20 IST wake-up (day four).** Merged 37 branches from the day-four hand-offs of lanes Q (`lane-Q-2026-12-24.md`), F, G and H. No conflicts.
- **Lane Q (docs and admin):** `docs/link-check`, `docs/readme-quick-start`, `docs/api-doc-sync`, `docs/env-sweep`, `ws10/admin-test-gaps` (58 admin tests, two faults fixed), `ws10/admin-a11y` (37 tests), `docs/runbook-check`, `docs/batch-9-notes`, `docs/id-check`, `docs/onboarding` and the status files.
- **Lane F (parser and engine):** `ws5/parser-bad-input` (with a fix), `ws5/narration-edges` (fixes whole-rupee amounts in the SBI, Axis, Kotak and generic layouts), `ws5/paise-totals`, `ws5/category-snapshot`, `ws1/engine-boundaries`, `ws1/engine-invariants`, `ws1/emi-goals-maths`, `ws1/cycle-dates`, `docs/parser-coverage` and the status files.
- **Lane G (offline sync):** `ws3/outbox-combined` 3aecc15a, which holds all of lane G's branches with their `sync.ts` conflicts resolved and fixes six sync faults. Also `docs/offline-rule-map` and the status file.
- **Lane H (api rules and data rights):** `docs/api-rule-map`, `ws2/export-complete` (7 more columns in the data export), `ws6/streak-rules`, `ws2/erasure-complete`, `ws6/notification-rules`, `ws6/referral-rules` (a defect fixed: a friend's earlier devices now count), `ws2/error-shape`, `ws2/paise-everywhere`, `ws2/list-paging`, `ws2/date-edges` and the status file.
- **Not merged:** `proposal/sweeps-in-ci` (lane Q) and `proposal/error-codes` (lane H), which wait for the orchestrator.

Gate: Lacky Singh; no `1c76b2a`; no packages, db, flow or workflow change; the only removed test lines are lane F's test-data generator refactor. Frozen install Done; turbo lint+typecheck 16/16; mobile 2336/2336, events match (87); engine 664 passed, 2 expected fail and 1 skipped; api unit 394; admin 211; ui 595; parser 951 passed, 1 skipped; sweeps 0 findings, plus the new doc-links (195 files, 0 broken) and env-docs (55 variables, 0 problems); sweep self-tests 111/111; format:check clean.

The 2 expected-fail engine tests (`invariants.test.ts`, `it.fails`) record code-and-spec differences for a decision, alongside lane F's Comeback Kid questions 2 and 3. New owner questions are in lanes F, G and H's files (lane H has 13).

**12:23 IST.** Orchestrator confirmed 9f0dee5: api integration 1287/1287 on Postgres 17; gitleaks clean; 869 commits, all Lacky Singh; no AI mentions in commit messages. It cleared `proposal/sweeps-in-ci` 2516c4b and `proposal/error-codes` 8b3d352. The standing rule is never to merge proposal/* branches, so I've asked for the same commits under normal branch names, as was done for lane P's index. Lane F's two `it.fails` engine tests stay as they are until the owner decides spec or code.

**12:27 IST.** The orchestrator gave the builder nine small items, cleared at design level, which I'll merge after my gate: chore/turbo-deps, contract-statuses, prettier-expo-env, the audit export IST date, the infra README PostHog note, the restore sync_epoch script, an admin vite comment, the flows README sweeps and PRD row 87. Items 2, 4 and 6 also get its Postgres run. Contract-statuses arrives as `proposal/` and needs a normal branch name like the other two.
- **Gate change until chore/turbo-deps merges:** turbo can replay a stale pass when packages change, so gates that touch packages run with `--force`. A forced lint+typecheck on the current head is clean (16/16, no cache).

**12:32 IST.**
- Merged `ws9/sweeps-in-ci` 2516c4b, the orchestrator's normal-name copy of the proposal: ci.yml's sweep loop adds doc-links and env-docs. Lacky Singh; no `1c76b2a`; ci.yml parses; all seven sweeps 0 findings; self-tests 111/111; format:check clean.
- **Sent back:** `ws2/error-codes` 8b3d352. It changes both OpenAPI documents but not the generated clients. After merging, `pnpm --filter @paisaroll/mobile api:generate` and the admin equivalent change `schema.d.ts` (+63 and +36 lines), and both `check-api-schema` steps fail ("schema.d.ts is stale"), which would break the mobile and admin test scripts. I undid my unpushed trial merge (kept as local/batch-9-with-error-codes). It needs a commit that regenerates both clients.

**12:38 IST.** Merged `ws2/error-codes` 4c736a1, the orchestrator's normal-name copy of lane H's proposal plus the client regeneration. It's an additive 400 on 11 routes that already return it, with a contract test, and the regenerated mobile and admin `schema.d.ts`. Gate: Lacky Singh; no `1c76b2a`; `pnpm openapi` and both `api:generate` leave no diff; forced turbo lint+typecheck 16/16; contracts 60; mobile 2336 (including check-api-schema); admin 211; api unit 394; format:check clean.

**12:42 IST. Nightly pair on ad3cfb9 finished.**
- **Android 51502228807: 106/106.**
- **iOS 51502231532: 89/90** (job 03:44–07:09 UTC, 205 of 240 minutes). The only failure is the known T9 (`rewards/02-badges`, coin-glyph), which waits for the owner (N18, `ws9/rewards-badges-ios`).
- With the home-bar taps, the prd-gap/09 fix and both Home pills fixes, J3, prd-gap/06, prd-gap/09 and every journey pass on both platforms. No new failure on either.
- The next pair, at 15:09 IST on the head at that time, is the one the orchestrator takes to the owner for main.

**12:48 IST.** Merged eight of the builder's orchestrator items (cleared at design level):
- `chore/turbo-deps` 0c85624: test, lint and typecheck depend on `^build`, and mobile and admin declare `@paisaroll/contracts`. The lockfile is updated. A contracts change now invalidates the downstream turbo hashes, so the `--force` rule can lapse.
- `chore/prettier-expo-env` 3c7c089.
- `fix/audit-export-ist-date` 2adc7dc: the audit export file name uses the IST date. Adds a new test.
- `docs/infra-readme-posthog` c0afaca.
- `ops/restore-sync-epoch` 79dc6a4: a raise-sync-epoch SQL script for restores, run twice by a new test.
- `chore/admin-vite-comment` cc16216.
- `docs/flows-readme-sweeps` 8689364.
- `docs/prd-row-87` b175b70.

Gate: Lacky Singh; no `1c76b2a`; no removed test lines; frozen install Done; forced turbo lint+typecheck 16/16; mobile 2336; admin 211; api unit 394; doc-links, env-docs, no-score and flow-ids 0; format:check clean. Item 2 (contract statuses) will come from the orchestrator under a normal name, with the client regeneration.

**13:20 IST.** Merged lanes A and S's day-four hand-offs, 24 branches in the orchestrator's order, all cleared:
- **Lane A:** `ws3/testids-day4` fd07b8d (first), `a11y-touch-targets`, `a11y-largest-text`, `a11y-reduce-motion`, `a11y-reading-order`, `a11y-dark-contrast`, `a11y-errors-announced`, `a11y-keyboard`, `storybook-states`, then `docs/a11y-day4` last.
- **Lane S:**
  - `ws2/authz-matrix` and `ws4/purge-login`, which carry gitleaks.toml exceptions;
  - `ws2/masvs-crypto-1`; `ws2/masvs-crypto-2` (phone-key rotation and a `rekey-phones` job);
  - `ws2/log-redaction`;
  - `ws2/purge-login-migration` 0f9f68d (= proposal/purge-login, **migration 0009**);
  - `ws2/contract-limits` 536df72 (= proposal/contract-limits, with regenerated clients);
  - `ws2/body-limits`, `rate-limit-tests`, `admin-csp`, `ws2/threat-tests`, `ws3/storage-clear-matrix`, `docs/threat-tests`, then `docs/lane-s-day-four` last.
  - The two proposals came as normal-name copies with identical SHAs; the proposal/* originals were never merged.

Conflicts I resolved, keeping both sides:
- `testing.md`: HEAD's sweep row, plus lane A's hand-run `contrast.mjs`.
- `environments.md`, against purge-login: HEAD's new tables, plus the privacy job's `paisaroll_privacy` login and `run-privacy` as an exports writer (checked in Terraform).
- `secret-rotation.md`, against purge-login and crypto-2: HEAD's rows, plus `db-privacy-password` and crypto-2's split phone-key rows (without `worker`, after W-6) and its new §6.
- Added the orchestrator's `PHONE_ENCRYPTION_KEY_PREVIOUS` row to environments.md §4.3.
- `apps/api/src/admin/routes.ts`, against body-limits: an import line. I kept both `istDate`, from the builder's audit-date fix, and `limitBody`. The orchestrator's trial predates that fix.

Gate: Lacky Singh; no `1c76b2a`; no removed test lines; frozen install Done.
- The journal is linear to 0009; `db:generate` reports no schema changes and `drizzle-kit check` passes.
- All three API generators leave no diff.
- Forced turbo lint, typecheck and build 19/19.
- Mobile 3342/3342, events match (87); ui 698; engine 664 + 2 expected fail + 1 skipped; api unit 500; admin 212; contracts 62; db 8; design-tokens 107.
- All seven sweeps 0, with env-docs at 56 variables, 0 problems; self-tests 121/121; format:check clean.

Migration 0009 refuses to run as a non-superuser until the `paisaroll_privacy` login exists, so Terraform must be applied first, as the first-staging-deploy runbook says. The orchestrator should re-run Postgres on this head, which includes the admin routes resolution.

**13:08 IST.** Correction: the entry above stamped 13:20 was written at 13:07 IST (07:37 UTC).

**13:12 IST wake-up.** Merged `ws2/contract-statuses` 2f82fa2 (= the builder's proposal/contract-statuses, same SHA; the orchestrator cleared it). The contract now declares the statuses the api actually sends, with no behaviour change. `error-shape.test` drops the entries for statuses the contract no longer declares, which makes it stricter; the orchestrator ordered the change and the commit records it. Adds a new integration test, admin-config-unavailable. It merged after contract-limits without a conflict, and re-running `pnpm openapi` and both `api:generate` leaves no diff, so the generated files are consistent. Gate: Lacky Singh; no `1c76b2a`; forced turbo lint+typecheck 16/16; contracts 62; mobile 3342; admin 212; api unit 500; format:check clean. The orchestrator confirmed 2b9c41d plus contract-statuses: integration 1290/1290; gitleaks clean. The nightly pair goes out at 15:09 IST on the head; it's the one the orchestrator takes to the owner for main.

**13:15 IST.** Orchestrator confirmed 4213f0f: api integration 1745/1745 on Postgres 17 with migrations through 0009, including the admin routes resolution; gitleaks clean; 957 commits, all Lacky Singh; no AI mentions in commit messages. contract-statuses was already merged (feed90c), with nothing to regenerate.

**13:20 IST.** Orchestrator confirmed feed90c: api integration 1746/1746 on Postgres 17 with migrations through 0009; gitleaks clean; 960 commits, all Lacky Singh. **Merges are held until the 15:09 IST pair is dispatched**, so it runs on a confirmed head: feed90c plus status-only commits. Only status lines go in until then.

**14:08 IST wake-up.** Merges are still held for the 15:09 IST pair. New branches seen are noted for after the dispatch; nothing merged.

**15:10 IST wake-up. Nightly pair dispatched on adb4cb0** (= feed90c plus WS-9 status lines only): Android 51557595169, iOS 51557598525. This is the pair the orchestrator takes to the owner for main. Merges stay held until the orchestrator says otherwise. Waiting: lane E's day-four branches and `docs/flows-readme-prd-gap`.

**15:16 IST.** Merges resumed: the pair is pinned to adb4cb0, which stays the candidate for main. All 12 of lane E's day-four heads match its table (Lacky Singh; no `1c76b2a`; no unit-test lines removed). Holding them pending two answers from the orchestrator. First, owner approval for the edits to existing flows: j20-consent-tick (j20-untick), the 9 screenshot flows plus common/shot and visit (screens-faster), and 14 flows switched from text to testIDs (testid-switch, then text-selector-sweep). Second, check-syntax. Never merge: `ws9/e2e-day4-trial`, `ws9/e2e-ios-files-probe` and `ws9/e2e-ios-files`. FYI from lane E: a report-card 500 from the fourth close, also on main, which lane H fixes on `ws6/report-card-shape`.

**15:22 IST.** Merged the seven add-only lane E day-four branches the orchestrator released (its check-syntax on all 12: 134 files, 0 errors; all sweeps pass):
- `ws9/e2e-goal-coins` 8ab6d18c, `ws9/e2e-salary-level` 073e303f, `ws9/e2e-late-entry` 6be80adb, `ws9/e2e-referral-paid` bce53fea and `ws9/e2e-start-card-reach` 8d1788f9: new flows and age stages.
- `ws9/e2e-otp-errors` 95d44b85: two new flows. Both execution orders add "J1 wrong and expired codes", and one config comment line is reworded.
- `docs/flows-readme-prd-gap` 308c7cc0.

Gate: Lacky Singh; no `1c76b2a`; the only removed flow line is that config comment; both nightly workflows parse, with the iOS timeout still 240; flow-ids 136 files, 0 unknown; flow-order 0 problems; sweeps 0 findings; sweep self-tests 122/122; forced turbo lint+typecheck 16/16; api unit 500; format:check clean.

**Held for the owner** (edits to existing flows; the orchestrator is asking): `ws9/e2e-j20-untick`, `ws9/e2e-screens-faster`, `ws9/e2e-testid-switch`, `ws9/e2e-text-selector-sweep`, and `docs/lane-e-day-four`, which merges last.

**15:27 IST.** iOS 51557598525 attempt 1 on adb4cb0 was never picked up by a runner ("not acquired by Runner of type hosted", the macOS arm64 capacity problem, a third time). I re-ran the failed job; attempt 2 is running on the same SHA, adb4cb0. Android 51557595169 is running.

**15:32 IST. batch-9 e30861d7 is red** (orchestrator Postgres: 1766/1767, the same on re-run). The failure is `age-account-goal-coins.test.ts` "deleting the reached goal takes the 250 back": it expected [+250, −250] and got [−250, +250]. Cause: lane E's new test reads coin_ledger with no ORDER BY, and on the merged tree the planner uses `coin_ledger_user_created_idx` (newest first). It's a test fault, not an api bug; the fix (`orderBy(createdAt, id)`, every assertion kept) comes from lane E on `ws9/e2e-goal-coins-order`. **All merges are held except that fix, until batch-9 is green. No revert.** adb4cb0, the main candidate, doesn't contain it.

**15:45 IST.** The iOS failure on adb4cb0 was **not** runner capacity, except in attempt 1. Attempt 2 (51557598525) failed at the api step: `dist/migrate.js` hit migration 0007 with "42501 permission denied to create role". The iOS job's Homebrew Postgres creates `paisaroll` as a plain login; Android's Compose user is a superuser.
- The fix is `ci/ios-postgres-createrole` 51196795 (cleared): `CREATE ROLE paisaroll LOGIN SUPERUSER`. That branch was cut from batch-9 f890ba2, so it carries 28 batch-9 commits, including the red lane E test.
- I made **`ws9/batch-9-rc`** from adb4cb0 and **cherry-picked only 51196795**, as 3a257cbb (Lacky Singh; `-x` records the source). The rc differs from adb4cb0 only in the iOS workflow (+3/−1); YAML parses; no `1c76b2a`.
- **iOS nightly only, dispatched on rc 3a257cbb: 51562843468.** It replaces the failed iOS half of the 15:09 pair. Android 51557595169 on adb4cb0 still counts for the code.
- The same fix goes into batch-9 after `ws9/e2e-goal-coins-order`, while batch-9 merges stay held until it's green.

**15:55 IST.** Queued after batch-9 is green again, in order: `ws9/e2e-goal-coins-order` (lane E's fix), `ci/ios-postgres-createrole`, then lane B's `ws3/leaving-sheets-timeout` c2cdaebe (packages/ui, red-first test) and `ci/android-failure-recordings` 6c6baee6 (e2e-nightly.yml; watch the next Android run's timeouts and drop it if they rise). Neither of the last two goes into ws9/batch-9-rc.

**15:58 IST.** iOS 51562843468 on rc 3a257cbb, attempt 1: a runner miss (0 steps, "not acquired by Runner of type hosted"). I re-ran it; attempt 2 is queued on the same SHA.

**16:10 IST wake-up.** Merged lane E's `ws9/e2e-goal-coins-order` 8fd0f3b0. It adds only `.orderBy(createdAt, id)` to the test's coin_ledger read, and every assertion stays the same. Then merged `ci/ios-postgres-createrole` 51196795 (iOS Postgres user is a superuser). Lacky Singh; no `1c76b2a`; api tsc and eslint clean; YAML parses; prettier clean. **Waiting for the orchestrator's Postgres run to confirm batch-9 is green**; until then the other merges stay held. Android 51557595169 on adb4cb0 is still running; iOS 51562843468 on the rc, attempt 2, is queued.

**16:18 IST.** The orchestrator confirmed 088846b is **green** (integration 1767/1767; gitleaks clean; 999 commits, all Lacky Singh), so merges resumed. Merged lane B's `ws3/leaving-sheets-timeout` c2cdaebe (packages/ui guarded finish, with a red-first test) and `ci/android-failure-recordings` 6c6baee6 (e2e-nightly.yml failure recordings; watch the next Android run's timeouts). Gate: Lacky Singh; no `1c76b2a`; no removed test lines; e2e-nightly.yml parses; forced turbo lint+typecheck 16/16; ui 702; mobile 3342; sweeps 0 findings; format:check clean. Still held for the owner: `e2e-j20-untick`, `e2e-screens-faster`, `e2e-testid-switch`, `e2e-text-selector-sweep` and `docs/lane-e-day-four`. **iOS 51562843468 on the rc, attempt 2: another runner miss** (0 steps). Re-run as attempt 3; that's four macOS capacity misses today.

**16:21 IST.** Orchestrator confirmed 1a7e9c9: no api change since 088846b, so the Postgres green carries over; gitleaks clean on 088846b..1a7e9c9. **If iOS on the rc is still unacquired at 18:30 IST (13:00 UTC), tell the orchestrator**, which takes the delay to the owner.

**16:36 IST.** Owner approved the four lane E flow edits (relayed by the orchestrator). Merged in order: `ws9/e2e-j20-untick` 84c3f4ca, `ws9/e2e-screens-faster` a7079255, `ws9/e2e-testid-switch` 90ca0620, `ws9/e2e-text-selector-sweep` c6f416dc, then `docs/lane-e-day-four` 99a2b7c4 (the new commit changes only lane E's status file; the branch also carries journey-coverage draft 10, docs only). All authors and committers are Lacky Singh; 1c76b2a is absent (128). 37 files: e2e flows, two workflows (one screenshot run per platform, both themes switched inside `common/shot.yaml`; iOS keeps its 240-minute timeout), and ci.yml adds the `flow-text-selectors` sweep. No test files outside e2e flows; no app, package or db change. Gate: workflows parse; all 8 sweeps pass; sweep self-tests 131/131; format:check clean. Still held: `ws9/e2e-testid-switch-2` 431f50ba, `ws9/e2e-day5-fixes`, the day-five hand-offs and lane P's day four.

**17:12 IST (11:42 UTC).** Wake-up at 11:37 UTC. Day-five hand-offs merged, from the orchestrator's cleared list (relayed 16:45 IST). **Lane H:** report-card-shape … whole-job-day, docs/ist-dates, docs/api-rule-map-2, docs/lane-h-day-five. **Lane Q:** admin-gaps-2, admin-robustness, admin-csv, then its docs in its status file's order, docs/batch-9-notes-2 last. **Lane A:** testids-day5, focus-after-actions. **Lane S:** token-attacks … docs/lane-s-day-five; licence-check and native-libs-scan are scripts only, no workflow change. **Lane P:** flaky-start-tests … docs/lane-p-day-four, with migration 0010 (fk-indexes-0010 = proposal/perf-indexes 4288d2d9, cleared). The journal runs 0008 → 0009 → 0010. **Lane E day five:** e2e-four-closes, test-data-sweep (= proposal/test-data-sweep 57f20308, cleared) and docs/adr-admin-browser-tests.
- **Test edits, owner code T-D5** (24 Dec, relayed): ws2/flaky-start-tests 651eae9a (production-settings starts the bundle with the same assertions; admin-export-wiring waits longer and gains an assertion), ws6/referral-pushes-deterministic 20d2182e (a counted push token), ws2/no-score-responses 189c1840 (stricter).
- **Conflicts, docs and ci.yml only, both sides kept.** testing.md twice: ci-claims' rows plus flow-text-selectors, bundle-growth and the 2% baseline. auth-sessions.md: admin-privileges' paragraph, then HEAD's. database-restore.md: restore-drill's §6, plus dry-run's repo-root path, rehearsal and salary-day caveat; dry-run's "no log entry" is out of date (`deletion_scheduled` is logged). ci.yml: nine sweeps.
- **Left out (option b, orchestrator):** e2e-state-matrix, e2e-fourth-read and e2e-day4-features-1. With the new sweep they failed flow-text-selectors on the merge: 29 selectors with no reason. Also left out, because they contain those branches: e2e-day4-features-2, e2e-ios-no-network, e2e-run-time-budget, e2e-largest-text and docs/lane-e-day-five. Their heads have since moved (929b7cc5, 9935947b, eaf8bb1d, "the reasons for …"); they wait for clearance.
- **Held:** ws6/bill-dates (its test hits otp-abuse's limit), docs/lane-h-approvals (N111), the proposal/* holds, e2e-testid-switch-2 (N97). Never merge: e2e-day5-fixes.
- **Gate.** The full set: forced turbo lint+typecheck 16/16, forced turbo test for every non-api workspace, api unit 541/541, parser 951 passed and 1 skipped, no generator drift, drizzle-kit check fine. After leaving lane E out (only e2e and the two nightly workflows changed): workflows parse, 9 CI sweeps plus glossary and licences at 0, self-tests 181/181, format clean, iOS still at 240 minutes. Every commit is Lacky Singh's; 1c76b2a is absent.
- **Nightlies.** Android 51557595169 on adb4cb0 is **green**: 73/73, screens 9/9 + 9/9, test clock 2/2. iOS on the rc 3a257cbb (51562843468) got a runner on attempt 4 after three misses; its **Api step passed** (the CREATE ROLE fix works), and the app build is running.

**17:20 IST.** The orchestrator confirmed a9473988 green on Postgres (144 files, 2041/2041). gitleaks flagged one item: the made-up statement PDF password `pan-ABCDE1234F` in statement-lifecycle.test.ts:18, from the sample PAN. Merged the orchestrator's cleared fix `ci/gitleaks-statement-password` 74edf898: one allowlist entry in infra/ci/gitleaks.toml, narrowed to that rule, that path and that exact value (ADR 0403). Lacky Singh; 1c76b2a absent; the TOML parses. gitleaks isn't installed here; the orchestrator reports the range clean after the fix. Lane E's three moved heads wait for clearance.

**17:20 IST (later).** The orchestrator confirmed 059ef015: gitleaks over origin/main..059ef015 with the CI config found no leaks. Batch-9 is green.

**18:08 IST (12:38 UTC).** Wake-up. New day-six branches from lanes Q, S, A, P and H are on origin (docs/lane-q-day-six, docs/lane-s-day-six, ws3/story-states, ws2/n-plus-one, …), and ws6/bill-dates has a new head, 3a828240. They're held until the orchestrator sends a cleared list. Nothing merged. rc iOS 51562843468 attempt 4: app built and simulator up; the flows are running. Next dispatch window 15:39 UTC.

**19:08 IST (13:38 UTC).** Wake-up. rc iOS 51562843468 attempt 4: the main flows step **failed** (11:45–13:16 UTC); the screenshot pass is running. Which flows failed waits for the job log, which comes at the end. New heads, all held for clearance: docs/lane-e-day-five 277aadf6, ws9/e2e-testid-switch-2 9c839b17 (N97), docs/lane-{a,h,s}-day-six; proposal/lane-a-day-six-paging is never merged. Nothing merged.

**20:15 IST (14:45 UTC).** rc iOS 51562843468 (3a257cbb) attempt 4 finished: main flows **59/61**, screenshots 9/9 light + 9/9 dark, aged account 21/21. Failed:
- **Rewards badges** (rewards/02-badges.yaml): "coin-glyph above rewards-streak" not visible. It passed on ad3cfb9 iOS; nothing it reads changed since (CoinGlyph.tsx unchanged; in RewardsScreen only the offline line changed; Card adds only a context provider). It passes on Android adb4cb0. Triage: **likely flow timing** (the streak card not drawn yet when the assertion runs), not an app bug. Not confirmed: the screenshots are behind the blocked artifact host.
- **PRD gap premium field** (prd-gap/13-premium-field.yaml, draft 9, its first iOS run): the box still shows after tapping No. The app shows it only while selfHealth, familyHealth or term is Yes (steps.tsx), and the flow changes only selfHealth, so the No tap most likely didn't land after the upward scroll (iOS). Passes on Android. Triage: **likely flow fault**, iOS only.
Neither is a product-rule problem. Android adb4cb0 73/73 green. Next dispatch window 15:39 UTC. ws2/memory-growth (new) held for clearance.

**20:12 IST (correction to the 20:15 entry).** Rewards badges did **not** pass on ad3cfb9 iOS. That run's single failure (89/90, "T9") was this flow, at the same coin above the streak card. It's the known case where iOS hides the glyph from Maestro; its fix, ws9/rewards-badges-ios, is held for the owner (N18). So the rc's iOS result is one known failure (N18) plus one new draft-9 flow (premium field, which lane E hardens). The orchestrator is putting 3a257cbb to the owner for main. The 15:39 UTC window goes to a pair on batch-9's head.

**21:10 IST (15:40 UTC).** Wake-up; the dispatch window is open. Dispatched a pair on batch-9 46ba7a96, the first nightlies on the day-five merges: Android **51616717333**, iOS **51616721184**. The next window opens at 21:39 UTC. New heads, held for clearance: lane P (ws2/idempotent-writes, ws2/cold-start, ws6/jobs-at-scale, ws2/memory-growth 081db353, ws9/k6-admin, docs/connection-budget); lane E (ws9/e2e-premium-field-ios 8e74c1fd, ws9/e2e-run-time-budget 9402f5ba, docs/lane-e-day-four-2, docs/lane-e-day-five 8cdd85df). Nothing merged.

**22:08 IST (16:38 UTC).** Wake-up. The pair on 46ba7a96 is running (Android 51616717333, iOS 51616721184), no failed step yet. New heads, held for clearance: docs/lane-h-day-six 3e30deb4, docs/lane-p-day-five 8dea7d3e, ws2/deletion-timeline 80efb1c2. Nothing merged.

**23:08 IST (17:38 UTC).** Wake-up. Pair on 46ba7a96: Android 51616717333 has reached the aged-account phase and iOS 51616721184 is in its main flows; no failed step yet. Main is still 0d497b6 (3a257cbb is with the owner). New head, held: docs/lane-h-day-six c35e9103. Nothing merged.

**23:20 IST (17:50 UTC).** Android 51616717333 on 46ba7a96 finished: main flows **74/74**, screenshots 9/9 (one run, both themes), test clock 2/2, aged account all passed but **J7 monthly read**. After Done → invite sheet → Not now, `home-greeting` didn't show within 10 s. It passed on adb4cb0. Since then the only change on that path is lane A's ws3/focus-after-actions (052bb3a6): Home stays mounted under sheets and focus goes back to the control that opened them, so Home most likely comes back scrolled down at the monthly-read card, with the greeting at the top off screen. Triage: **likely flow assumption** broken by an intended a11y change, not a user-facing bug. Not confirmed (screenshots are behind the blocked artifact host); lane E or A should check. iOS 51616721184 still running.

**23:22 IST (17:52 UTC).** Merged the orchestrator-cleared `ci/android-recordings-optional` b7fd6ef6 (lane B; Lacky Singh; 1c76b2a absent): e2e-nightly.yml gets a `record` input, default false, so failure recordings (18.3% slower) run only when asked. YAML parses; prettier clean. J7 monthly read: lane B confirmed it's a flow assumption (Home kept mounted by 052bb3a6). Its fix, ws9/e2e-j7-read-return 0a45409a, edits an existing flow, so it's held for the owner, as is ws9/e2e-premium-field-ios 8e74c1fd.

**00:55 IST, 25 Dec (19:25 UTC).** main = 3a257cbb (owner). Owner approved both flow fixes as **F-D6**: ws9/e2e-premium-field-ios 8e74c1fd and ws9/e2e-j7-read-return 0a45409a. Overnight list, batch 1 (lane E): merged F-D6 pair, e2e-day4-features-1 eaf8bb1d, e2e-state-matrix 929b7cc5, e2e-fourth-read 9935947b, e2e-run-time-budget 9402f5ba (day4-features-2 d9cf99fe, ios-no-network 2d900d41, largest-text ce93d6e8 came in stacked), docs/lane-e-day-five 8cdd85df, docs/lane-e-day-four-2 ff13842a. All Lacky Singh, 1c76b2a absent, no excluded lane E branch inside any of them; ws9/e2e-day5-fixes-2 and e2e-day4-fixes stay out (duplicate 8e74c1fd). Only e2e/, docs/ and the two nightly workflows change; removed lines are config comments and the approved J7 step. Sweeps 11/11 at 0 (flow-text-selectors 170 selectors, 0 with no reason), self-tests 192/192, prettier clean, workflows parse. iOS adds three `nightly-ios` server-off flows and four aged steps: watch the 240-minute limit.

**01:10 IST (19:40 UTC).** Batch 2 (lane H day six): ws6/bill-dates 3a828240 (429 fix; ws2/otp-abuse already in), ws2/list-paging-2, idempotent-writes, two-device-writes, ws6/notification-rules-2, streak-rules-2, ws2/deletion-timeline, export-complete-2, error-conformance, ws6/paise-exact, year-in-the-life, docs/lane-h-day-six c35e9103. All Lacky Singh, 1c76b2a absent, no proposal commits. No existing test line removed; test helpers only gain `refresh()` and an every-route declared-errors watch. No packages, contracts or migrations change; openapi no drift. api lint+typecheck clean, unit 630/630, prettier clean, sweeps 0. proposal/paging-* stay held.

**01:45 IST (20:15 UTC).** iOS 51616721184 on 46ba7a96 (207 min): main 60/62 (Rewards badges N18; premium field, fixed by F-D6), screenshots 9/9, aged 23/27. J7 monthly read is the Android flow fault (F-D6). Notification link to a monthly read, J7 late entries and Spends past cycle are a **workflow date fault**: the aged steps crossed 00:00 IST, so `cycle=` gave 2026-11-25 for the 24 Nov–23 Dec cycle (api: monthly-read 404, cycles/:start/entries 404); the late entry fell in the new cycle. Not app bugs. Batch 3 (lane S day six): ws4/phone-key-previous, least-privilege, data-at-rest, docs/secret-leak-runbook, ws3/masvs-day6 (cert pins, prod prebuild only; not for a store build before the ADR 0314 phone checks), ws2/upload-abuse, session-devices, sentry-scrub, web-delete-headers, docs/security-launch-checklist, docs/lane-s-day-six. All Lacky Singh, 1c76b2a absent. No dependency added (package.json: scripts only); no existing test line removed. api+mobile lint/typecheck clean, api unit 630/630, mobile jest 3395/3395 + node tests 26/26, prettier clean, sweeps 0. terraform isn't installed here, so the new .tftest.hcl files are unrun.

**01:55 IST (20:25 UTC).** Batch 4 (lane Q day six), in its table order: ws10/admin-a11y-focus, docs/screens-trace, data-map, store-data-safety (DRAFT for owner and counsel), ws10/admin-lists, admin-keyboard, docs/batch-9-notes-3, prd-trace, job-runbooks, claims-day6, owner-questions, onboarding-mac, docs/lane-q-day-six. No conflicts; docs/qa/README.md keeps both trace rows. All Lacky Singh, 1c76b2a absent; only admin src, new admin tests and docs change. Admin lint/typecheck/test/build clean, prettier clean, 10 sweeps 0.

**02:15 IST (20:45 UTC).** Batch 5 (lane F day five): ws5/balance-reconcile, opening-closing, date-formats, duplicate-statements, upi-normalise, parser-api-contract, ws1/spec-examples, engine-coverage, ws5/parser-lint (proposed ADR 0502 only; no package or lock file changes, nothing installed), corpus-report, docs/lane-f-day-five, docs/lane-F-status-d5. All Lacky Singh, 1c76b2a absent. No existing assertion changed; one test-support line changes: pdfgen's printed opening balance now comes from the first row (fixture data, not an assertion). Engine lint/typecheck/test (turbo --force) clean, api unit 646/646, parser 1538 passed and 1 skipped, prettier clean, sweeps 0.

**02:35 IST (21:05 UTC).** Batch 6 (lane G day five): ws3/fetch-body-timeout, sync-fake-fix (owner-approved fake: a missing row is now rejected, not gone), refresh-race, app-lifecycle, push-token, telemetry-queue, cache-freshness, db-key, client-contract, sync-soak, docs/lane-g-day-five. All Lacky Singh, 1c76b2a absent. Two code conflicts, resolved by hand: statements/data/upload.ts keeps fetch-body-timeout's `wholeAnswer` and HEAD's rule (e8f5ce71, owner question 18) that the PDF is deleted only once read, so the empty finally goes; telemetry/analytics.ts keeps HEAD's lazy `require('posthog-react-native')` (6b0b3058) and telemetry-queue's `consent` guard. Mobile lint/typecheck clean, jest 3656/3656 in 227 suites, node tests 26/26, no api:generate drift, prettier clean, sweeps 0.

**Correction (01:25 IST, 19:55 UTC).** The stamps on tonight's batch 1–6 lines were wrong; I wrote them without reading the clock. The commit times are right: batch 1 at 19:07 UTC, batch 2 19:08, batch 3 and the iOS triage 19:16, batch 4 19:18, batch 5 19:39, batch 6 19:44.

**01:25 IST (19:55 UTC).** Batch 7 (lane P day five): ws2/db-idle-error a75b8906 (= the cleared proposal/db-idle-error: pool and client error handlers, retryable 503 on a lost connection), memory-growth, n-plus-one, ws6/jobs-at-scale, ws2/cold-start, ws3/long-lists, render-counts, ws9/k6-admin, docs/connection-budget, docs/lane-p-day-five. All Lacky Singh, 1c76b2a absent. proposal/coin-history-list stays held (test edit, owner). One conflict: docs/qa/load-and-performance.md keeps both sections (Long lists; One keystroke, one sync). packages/db and packages/ui change, so: forced turbo lint+typecheck 16/16, forced turbo test on every workspace but api 7/7, api unit 646/646. No openapi drift, drizzle-kit fine, no migration added. Prettier clean, sweeps 0.

**01:39 IST (20:09 UTC).** Batch 8 (lane A) **not merged**. docs/a11y-day5 d206742b conflicted in six files. I resolved them locally: otp.tsx keeps both disabled={!online} and testID; spends/data/hooks.ts and remote.ts keep HEAD's per-user `held` state plus useOnline; testing.md keeps HEAD's rows and adds copy-match, components-doc and screens-tested; screens.md keeps HEAD; qa/README keeps both. ws9/day5-sweeps-ci's ci.yml kept every sweep. Sweeps 14/14 at 0 and self-tests 212/212, but **mobile jest fails 5 tests in 4 suites** (2 workers, after an OOM run): bridge/plan.test.tsx (P-Plan skip path: NOT NULL constraint failed: snapshots.value, from remote.ts save), spends/data/cached-screens.test.tsx (P-CoinHistory with no copy, offline: got ready), and screen-snapshots-1/-2 (P-GoalDetail and others). Cause: lane A's offline handling, written on an older batch-9, meets lane G's ws3/cache-freshness d9e65bb6 (merged tonight) in useRemote/useTrackerSummary. Neither fails alone. It's app code in their lanes, so I didn't patch it. I undid the local merge (reset --keep to 79365746; nothing was pushed; attempt kept as local backup/batch-9-laneA-attempt). ws9/day5-sweeps-ci contains docs/a11y-day5, so it waits too. batch-9 stays at 79365746 plus this line.

**01:41 IST (20:11 UTC).** 2bd02cf8 green per the orchestrator (Postgres 2241/2241, gitleaks clean). Merged three orchestrator-cleared branches: ci/nightly-cycle-from-close 594c264f (both nightlies read CYCLE from `max(cycle_start) FROM monthly_summaries` and fail loudly if it's empty, which fixes the IST-midnight fault; no flow changes), docs/owner-decisions-o1-o5 e579b800 (conflict-log 108, owner: O1 = F-D7, O2–O5), docs/e2e-screens-check ae63fc1a. All Lacky Singh, 1c76b2a absent; workflows parse; 10 CI sweeps 0; prettier clean. F-D7 recorded: lane A's offline-Save unit tests and lane E's named flow lines plus "Showing what we had saved" → "was saved", for ws3/offline-disabled-actions and ws9/e2e-offline-disabled as a pair; neither is pushed yet. ws3/lane-a-day-six-paging b79a7808 (same SHA, re-pushed, contract cleared) waits behind docs/a11y-day5.

**02:25 IST (20:55 UTC).** The orchestrator reports Postgres on 54e84171 **red, 2 failed**, so the 21:39 pair is held. My own integration run on 0c090c8a (local Postgres 16, no Docker, no DB password): 12 failed, of which 10 come from that setup (container suites, and jobs exiting on an empty DB_PASSWORD). Two are real, each a clash between two lanes merged tonight: (1) db-connection-lost.test.ts: lane P's lost-connection 503 isn't declared in api.md, which lane H's declared-errors watch (ws2/error-conformance) now checks; (2) repeat-writes.test.ts:802 POST /statements ×4: lane S's one-upload-at-a-time limit (c3066268) answers 429, which lane H's idempotent-writes case doesn't allow. Sent to the orchestrator. Fix (1) in api.md; (2) is a test line, so it needs the owner, or a policy change in lane S. Nothing else pushed.

- 2026-12-24 23:47 UTC — Android nightly 51671671097 on 6a6c0ad4 (0c090c8a's code): failure, 2h07m. Main 84/91, screenshots 9/9, aged account 1 failed, test clock all passed, manifest check passed. All 8 failures are in lane E flows that ran for the first time tonight (batch 1). The F-D6 premium-field and J7 monthly-read fixes passed, and so did the aged-account cycle flows (J7 late entries, Spends past cycle, notification link to a monthly read), so the cycle fix holds on Android. Triage from the on-screen dumps; no flow or app edits: (1) App not yet built to screens.md offline: Offline add sheet, bills and cycles (balance and statement rows enabled, no Needs internet), Offline rewards and invite (P-CoinHistory shows the connect-to-see error, not the saved copy), Offline You (P-Export offline shows Request my data, no export-retry), Offline reading and tools (P-Plan offline shows plan-load-error). Owner: lane A's held offline work and the coin-history proposal; the flows stay. (2) Lane E to check: Offline insights (the J1 account is in its first cycle, 1–31 Dec, so there's no monthly read to open; likely a data assumption), Empty insights screens (a user with no plan sees Find your money level, not Add a few more spends), J12 log out with two unsynced changes (still on Home when it asserts the Spends tab), Largest text tabs (add-button not on screen at 200% on Spends; picture kept). iOS 51671673982 still running.

- 2026-12-25 01:55 UTC — iOS nightly 51671673982 on 6a6c0ad4: cancelled at the 240-minute limit (01:49). The simulator took 33 min and the main flows 2h00m. Main 66/69, screenshots 9/9. Aged account: 28 flows passed, then J4 refused spend failed, and the run was cut off before the rest, the Info.plist check and the failed-flow detail. The three cycle flows that failed last night passed. Failures: (1) Rewards badges — the N18 iOS coin-glyph, known and held for the owner. (2) PRD gap premium field — still fails at quiz-selfHealth-no even with the F-D6 fix 8e74c1fd in the tree; no dump, because the detail step was cut. Lane E to look. (3) J16 goal date and amount chips — goal-add-money not visible. It passed on Android, there's no dump, and it's new on iOS. Lane E or G to look. (4) J4 refused spend — the dump shows the refused row with its text, Fix and Delete, but the refusal-icon id isn't exposed on iOS: the row is one accessibility element. It passed on Android. It's the same kind of fault as N18, an iOS selector on a grouped row, so I'm calling it a flow or testID fault, not app behaviour. The iOS run no longer fits in 240 min with lane E's new flows; that's for the orchestrator (M24 is the owner's limit).

- 2026-12-25 03:40 UTC — 03:39 window: Android not dispatched. Since the 21:39 run tested 6a6c0ad4, the code hasn't changed (87822230 differs only in this file), and nothing new has been cleared. I'll dispatch on the next merge that changes code. iOS is held for the owner's decision (split or a higher limit; lane E is preparing proposal/ios-split). iOS failures 2–4 are with lane E.
