# Overnight builder, 2026-12-22/23

Builder session for the owner's overnight queue. The integrator merges these branches into `ws9/batch-8`.

Item 1 was cut from `origin/design/direction-ac` (676a7cb) before `ws9/batch-8` was pushed; later items from `origin/ws9/batch-8`.

## Branches

| # | Branch | Head | Base | STATUS |
|---|---|---|---|---|
| 1 | `docs/owner-decisions-1223` | b637a96 | `design/direction-ac` 676a7cb | DONE |
| 2 | `ws7/bridge-copy` | 7cde61d | `ws9/batch-8` 52b7428 | DONE |
| 3 | `docs/batch9-catchup` | cfd1bc7 | `ws9/batch-8` 52b7428 | DONE |
| 4 | `ws3/outbox-review` | e79d174 | `ws9/batch-8` 9b63e96 | DONE_WITH_CONCERNS |
| 5.1 | `ws7/ix-ci2` | 3c971f1 | `ws9/batch-8` 7d7ee1d | DONE |
| T1 | `docs/t1-bridge-copy` | 21c3e81 | `ws9/batch-8` 7d7ee1d | DONE |
| 5.2 | IN3 | — | — | Not mine: the orchestrator gave IN3, VO1, GL2, MR1, GD1, IN2, VO2 and GD2 to the owner's lane session |
| 5.3 | `ws7/ix-ci1` | 0e39479 | `ws9/batch-8` 519a3b1 | DONE (unblocked by the orchestrator's contract authorisation) |
| 5.4 | PL2 | — | — | BLOCKED: needs the owner's OK to change an existing test (below) |
| 5.5 | `ws3/ix-yo1` | 2cefc87 | `ws9/batch-8` d6f5c05 | DONE |
| 6 | `ws9/e2e-overnight` | 5f71002 | `ws9/batch-8` f05c072 | DONE (merge after `ws7/ix-ci1`) |
| 7 | Review of the lane's `ws8/ix-*` branches | — | — | DONE (findings below) |
| 8 | `ws8/ix-review-fixes` | 7a68aa5 | `ws9/batch-8` 251e29c | DONE: GD1's "Pick a date" link only (IN2 is an owner question; VO1 withdrawn) |
| T2 | `ws3/t2-gwpasan` | 5983d5b | `ws9/batch-8` 9bb82f5 | DONE (end-to-end builds only; store builds are owner Q21) |
| T3 | `ws2/t3-request-log-code` | 11e8258 | `ws9/batch-8` 7407455 | DONE: closed by the integrator as not a bug (every 400 was `consents_required`) |
| T4 | `ws9/t4-crash-diagnostics` | d4d1e4c | `ws9/batch-8` 76b0811 | DONE: diagnostics only; the J1 quiz-branches process death isn't explained yet |
| Q7 | `ws7/ix-pl2` | 4c6f192 | `ws9/batch-8` 0958af5 | DONE (PL2; owner approval) |
| Q8 | `ws8/entries-bucket-filter` | be53d04 | `ws9/batch-8` 0958af5 | DONE (IN2 bucket filter) |
| Q12 | `ws1/chai-food` | d7e16e8 | `ws9/batch-8` 0958af5 | DONE |
| Q14 | `ws8/vo2-add-amount` | f4cc930 | `ws9/batch-8` 0958af5 | DONE |
| Q11 | `ws8/gl2-no-new-goal` | c3f4368 | `ws9/batch-8` 0958af5 | DONE |
| Q4 | `ws8/short-first-month` | e8ec007 | `ws9/batch-8` 0958af5 | DONE |
| Q2 | `ws3/locked-grey-token` | 706e606 | `ws9/batch-8` 0958af5 | DONE |
| Q3 | `docs/drop-badge-new-tag` | 6900564 | `ws9/batch-8` 0958af5 | DONE |
| Q5 | `ws8/queued-deposit-milestone` | 5045e45 | `ws9/batch-8` 0958af5 | DONE |
| Q6 | `ws6/deposit-late-allowance` | b78a6c8 | `ws9/batch-8` 0958af5 | DONE |

## What was built

### 1. Owner decisions recorded (`docs/owner-decisions-1223`)

- `docs/business/conflict-log.md`: row 105 (bridge copy, artist brief, interaction-pass items 11–30), owner, 2026-12-23, Decided.
- `docs/design/direction-ac.md` §5: marked Decided; the table's columns now read Before / Decided.
- `docs/design/art-direction.md` §1: banner for the cut-down brief; A1–A4 and A10 struck out; A9 keeps backgrounds only (its character poses came from A1); A11–A12 pointed at the coin and badge tiles drawn in code (direction-ac §3.6–3.7); A13 kept. §15: items 1, 2, 5 and 7 closed; item 6 decided.
- `docs/design/interaction-pass.md` §5: one note listing approved and not-approved ranks.

### 2. Bridge copy (`ws7/bridge-copy`)

- `reveal/strings/en.ts` `crossed` → "You're at the top level. Keep it this way."; `insights/strings/en.ts` `levelTeaser` → "Something changed in your money level…". Only `en.ts` exists for both features, so no other locale changed.
- Tests updated to the approved copy first (red: 2 failed), then the strings (green: 55 passed): `reveal/model/copy.test.ts` (expected string and the test's name), `insights/monthly-read.test.tsx`.

### 3. Docs catch-up (`docs/batch9-catchup`)

- Lane D requests: components.md §0.5 W8 and W13 marked resolved; accessibility.md 2.2.1 and open item 3 carry CL 102; motion-haptics.md §5 "Badge earned" names the tile, §10 lists the three LottieFiles files (only the success tick is used); art-direction.md §4.3 points at the leaf coin; journeys J7 step 8 says rings.
- Lane I list (deposits queue offline, CL 103): offline-sync §1, §3 (`op`, `entity_id`), §11 (new "Goal deposits" paragraph); PRD §6.7 add sheet, §7.5, §7.7; journeys J12 step 2 and J16 step 2; screens.md P-AddSheet and P-Deposit; interaction-pass GL1; data-model `goal_deposits`; conflict-log 103 notes it was built. Taking money out is still online only everywhere.
- components.md §33 "Not in the code yet": the CL 102 rule, dismissing and the screen-reader Close are removed (built by lane H).
- `coveredDays` description: lane G's wording; `openapi.json` and mobile `schema.d.ts` regenerated (admin schema has no `coveredDays`, unchanged).
- J12's steps were not renumbered: code and flows cite "J12 step 6". The deposit line went into step 2.

### 4. Outbox review (`ws3/outbox-review`)

- Reviewed `core/outbox/sync.ts` (`pushDeposits`, ordering, backoff, poison, recover), `store.ts` (`queueDeposit`, `queuedDeposits`, `removeDeposit`, `status`), `DepositScreen.tsx` and the server's `createDeposit` replay. The idempotent path holds: a lost answer or a killed app resends the same key and the server replays it; `outbox.event_id` is unique in the migration, so a second queue with one key is a no-op. No defect found in the sync loop itself.
- Fixed: `rewards/data/prediction.ts` read "anything waiting" for the no-spend mark, so a waiting deposit kept a synced mark "syncing". It now reads `noSpendSyncState(today)`. Red: `prediction.test.ts` +2 (1 failed first). The memory fake's `noSpendSyncState` now derives the state from its own `status()`; the two existing tests that fake a synced mark (`pending-coins`, `pending-streak`) pass unchanged.
- Fixed: log-out and delete-account warnings counted deposits (and no-spend marks) as "entries". They now say "change(s)" (**PROPOSED**). Red: `you.test.tsx` +2 (both failed first). The existing delete test's expected string changed to the new copy (owner-asked wording fix). offline-sync §12 and journeys J12 step 8 quote the new copy.
- Concerns (not fixed, outside the brief or needing a decision): stuck events aren't counted in either warning (`status().pending` is queued + in flight), so a stuck change is removed at log-out without a word; a deposit to a goal deleted meanwhile is refused and shown nowhere (lane I noted it).

### 5.1 CI2 "Try next" button (`ws7/ix-ci2`)

- P-CheckIn's `try_next` card gets one secondary button from LV1's table (`reveal/model/step-action.ts`), e.g. "Start your emergency fund" → P-GoalEdit (suggested), "Add money" → P-Deposit, "I have cover now" → P-PlanInputs step 3. Investing steps get none (rule 6). Next and Done unchanged; the button doesn't finish the check-in.
- `stepAction` now takes `key` and `confirm` only; the card carries the key alone, so it is never a "Confirm…" step.
- Tests: `checkin.test.tsx` +2 (1 failed first). New test ID `check-in-try-next-action`; no flow uses it. PRD §9.6 card 4 updated.
- No browser render: P-CheckIn has no Storybook story, so it wasn't cheap.

### 5.3 CI1 pictures on the check-in (`ws7/ix-ci1`)

- First write-up: blocked, the cards lacked the data. The orchestrator (owner of `packages/contracts`) then authorised an additive change.
- **Contract:** `Checkin.weekDays` (optional; 7 `StreakDay`, oldest first, ending `weekEnding`; never `today`) and `CheckinCard` spending `lifestylePlannedPaise` (optional, nullable).
- **Deviation from the orchestrator's spec:** the days are top-level `weekDays`, not `your_week.days`. The existing integration test asserts the `your_week` card with an exact `toEqual`, so a field inside it would have meant editing that test. The orchestrator was told.
- **API:** both worked out when the check-in is made. A day is `logged` when it has a spend or a no-spend mark (the same set `daysLogged` counts, so the strip and "You logged N days" always agree), `frozen` when `streak_days` says so, else `none`. The days are stored with the `your_week` card JSON and lifted to `weekDays` in the response, so no migration. Planned = plan Lifestyle + Roll opening + Roll added, the whole that `lifestyleLeftPaise` is left of.
- **App:** `StreakStrip endsToday={false}` (no today outline or caption for a past week) on Your week, hidden when nothing was logged or on an older check-in without the days. On Spending, a static summary bar with "Lifestyle this cycle: planned ₹5,000 · spent ₹3,200" printed under it (**PROPOSED** words). Because the server clamps "left" at 0, a used-up Lifestyle says "all used" rather than a spent figure the app can't know.
- **Tests:** API integration +2 (red first, Postgres 17 in Docker); app +6 (3 failed first). PRD §9.6 cards 1–2 updated. The 3D object on each card is unchanged.

### 5.4 PL2 roll as a bar: BLOCKED

- PL2 puts "At the start" and "Added" one tap down. `bridge/plan.test.tsx` "the header, cycle, five bars, the Monthly Roll card and DIS-1/DIS-2" reads `plan-roll-opening` and `plan-roll-added` on first view. Building PL2 means changing that test to open the card first. It isn't a copy change, so under tonight's rules it needs the owner's OK. The test would keep all four labels, only after a tap.

### 5.5 YO1 icons and groups on You (`ws3/ix-yo1`)

- P-You rows sit in three groups with small headings, **Your money**, **Habits**, **App**, in the PRD's order; every row has an icon tile. Privacy, Help, Legal and Log out keep their places.
- **PROPOSED:** the group names (from interaction-pass YO1), the heading style (`subhead`, `text.2`, header role) and the icons: Your level `donut_large`, Plan inputs `tune`, Salary `payments`, My goals `flag`, Bills `receipt_long`, Categories `category`, Rewards `military_tech`, Invite `group_add`, Reminders `notifications`, Haptics `vibration`, Appearance `contrast`, Privacy `privacy_tip`, Help `help`, EMI calculator `calculate`, About & legal `gavel`.
- Icon fonts rebuilt with `build-material-symbols.py` from the pinned commit (10ecc14). 11 icons added (the commit message says 13 by mistake). A rebuild with the old list reproduced both fonts byte for byte first. Size: 7.4 KB → 10.0 KB and 10.4 KB. fontTools ran from a scratch venv, as the script documents; nothing was added to the repo's dependencies.
- Tests: `you.test.tsx` +1 (red first); the existing order test passes unchanged. PRD §10.2 notes the groups.

### 6. Maestro flows (`ws9/e2e-overnight`)

- `j05-checkin` (aged phase): asserts the strip on Your week (CI1). Then it walks to One thing to try; if the step has a button (CI2), it taps it, sees the check-in close, relaunches and reopens the check-in by its link. The rest of the flow is unchanged. The Lifestyle bar isn't asserted: it needs a plan, which the aged account may not have.
- `you/01-you-tab`: the three group headings by text (YO1).
- A new aged flow would have needed the nightly workflows' aged list (CI config, orchestrator's), so the existing J5 flow was extended instead. `e2e/flows/README.md` row updated.

### 7. Review of the lane's `ws8/ix-*` branches (report only; nothing edited)

Read against interaction-pass.md §2 and the product rules: GD1 a96bc5a, GD2 386dc8b, IN2 2c3c250, MR1 f7ef1fc, VO2 77196e5 (not merged when read), and GL2, IN3, VO1 (merged). No score, level or step count; money stays in paise; no urgency or shame words; unknown amounts are never shown as ₹0 (VO2 keeps the box empty and blocks Save; IN3 never folds an unknown plan).

| Item | Finding | Weight |
|---|---|---|
| IN2 | "See entries" under a bucket's amount ("Dec: ₹12,000") opens all of that cycle's entries, not the bucket's, so the list doesn't add up to the amount above it. Either filter `/entries` by bucket (needs a `bucket` param) or word the link as the month's entries | Medium |
| GD1 | The spec shows "Pick a date" on the slider card beside Use this date; the card has only the slider, − / + and Use this date. Pick a date is still in P-GoalEdit, so nothing is lost, but it's a tap further | Low |
| VO1 | Withdrawn on a second look: the chips' labels ("Lunch 250") have no ₹ or Indian grouping, so screen readers already say the number; the words rule is for formatted ₹ amounts. Changing them would also mean editing the lane's test, which finds the chips by those exact names | — |
| GL2 | The start tiles use the Fluent 3D goal objects (CL 97 interim art). Fine under CL 97; if the owner moves check-in art to icon tiles (my CI1 question), these would follow | Question |
| GD2, MR1, VO2, IN3 | No defect found. MR1's swipe guard records the start in the capture phase, so a tile tap doesn't also turn the card. GD2 shows only the goal's own monthly pace and the last deposit, and prefills nothing. VO2 re-reads a part where it stands, so day words carry over | — |

### Owner-approved batch (2026-12-23 morning)

The orchestrator relayed the owner's approval of every recommendation in the integrator's overnight report; the integrator records it as conflict-log 106 and builds Q1 and Q21. Each commit that changes an existing test's expectation cites "owner approval, 2026-12-23" and the question.

- **Q7 PL2:** the Monthly Roll is one bar with "₹500 used" and "₹3,000 left" (or "carried forward") printed under it. "At the start" and "Added this month" are one tap down, and the closed card reads all four aloud. The existing P-Plan test now taps the toggle first. Test IDs `plan-roll-toggle`, `plan-roll-fill`. PRD §4.6.
- **Q8 IN2:** `/entries?bucket=` keeps that bucket's spends, using the user's category map with default buckets until it loads, and is titled with the bucket's name. IN2's See entries passes the bucket. The two link-parameter expectations changed. screens.md.
- **Q12:** "chai" is in Food in `data/categories/v1`. The statement parser reads the same file; its 203 tests pass.
- **Q14 VO2:** only "Add an amount" under an empty amount box; two expectations changed. PRD §6.9, components.md §30.
- **Q11 GL2:** no New goal on the empty tile screen, and the picture stays; two expectations changed. PRD §7.2, copy-style §9.3.
- **Q4:** "Your first month was short, so this read covers {n} days."; three expectations changed.
- **Q2:** new token `surface.neutral`, #ECECEE light and #36343A dark (lock icon 5.67:1 and 5.14:1, declared pair). The locked BadgeArt tile uses it. The v0 palette test and the BadgeArt colour test changed. brand-and-tokens §3, direction-ac rule 7.
- **Q3:** no "New" badge tag in V1 (docs only; the app never built it).
- **Q5:** the sync engine reports a queued deposit's milestone when it reached the server within 5 minutes of being saved (PROPOSED: by the phone's clock; later ones keep N15 only). A root-layout host shows the existing milestone sheet, now `goals/ui/MilestoneSheet.tsx`, over any screen; no push.
- **Q6 (api):** adding money dated in the cycle just closed is accepted until salary day + 6 and updates that cycle's read (`applyLateEntries`); taking money out stays in the current cycle. One existing date case moved to an older cycle.
- **Merge note:** Q5 and Q6 both add a sentence to the same offline-sync §11 paragraph; keep both.

## PROPOSED choices

- art-direction §1: A11 (coin glyph) and A12 (badge medallions) were not named by the owner. I recorded them as covered by direction-ac's in-code coin and badge tiles (conflict-log 104), not as commissioned art. Correct me if they should stay in the brief.
- Log-out and delete warnings: "{n} change(s) haven't synced yet…". The alternative is two sentences, one for entries and one for goal deposits.

## Gate evidence

Item 1 (docs only):

```
$ pnpm format:check
All matched files use Prettier code style!
```

Item 2 (`ws7/bridge-copy`, 7cde61d), Node 24.24.0:

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test        → Tests: 2 failed, 1424 passed, 1426 total
    the 2: home.test.tsx:404 and bridge/level.test.tsx:95 (known, owner question)
  then by hand: API types match openapi.json · Database migrations match drizzle/ ·
    Analytics events match docs/product/events.md (83 client events) ·
    art-credits.test.mjs 7 pass · Art credits match assets/art (33 files)
$ node e2e/sweeps/no-score.mjs    → 214 files, 8977 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 214 files, 2280 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 88 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 218 files, 0 findings
$ pnpm format:check               → All matched files use Prettier code style!
```

Item 3 (`docs/batch9-catchup`, cfd1bc7):

```
$ pnpm openapi                                  → wrote openapi.json, admin-openapi.json
$ pnpm --filter @paisaroll/{mobile,admin} api:generate
$ node apps/admin/scripts/check-api-schema.mjs  → Admin API types match admin-openapi.json
$ pnpm --filter @paisaroll/contracts lint/typecheck/test → 0 / 0 / 41 passed
$ pnpm --filter @paisaroll/{mobile,admin} typecheck      → 0 / 0
$ pnpm --filter @paisaroll/mobile test → Tests: 2 failed (the known two), 1424 passed; API types match openapi.json
$ five sweeps → same as item 2, 0 findings
$ pnpm format:check → All matched files use Prettier code style!
```

Item 4 (`ws3/outbox-review`, e79d174):

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test        → Tests: 2 failed, 1428 passed, 1430 total (the known two)
  then by hand: API types match · migrations match · 83 client events match · art-credits 7 pass · 33 files
$ five sweeps → 0 findings each (88 flow files, 0 unknown IDs)
$ pnpm format:check → All matched files use Prettier code style!
```

CI2 (`ws7/ix-ci2`, 3c971f1): mobile lint 0, typecheck 0; jest 1429 passed, 2 failed (the known two); chained checks pass; sweeps 0 findings (no-score 9000 strings); format clean.

T1 (`docs/t1-bridge-copy`, 21c3e81): `pnpm format:check` clean; no-score and copy-words sweeps 0 findings.

YO1 (`ws3/ix-yo1`, 2cefc87): mobile and ui lint 0, typecheck 0; `@paisaroll/ui` test 461 passed; mobile jest 1432 passed, 2 failed (the known two); chained checks pass; sweeps 0 findings; format clean.

CI1 (`ws7/ix-ci1`, 0e39479), Node 24.24.0:

```
$ pnpm --filter @paisaroll/{contracts,api,mobile} lint      → 0 / 0 / 0
$ pnpm --filter @paisaroll/{contracts,api,mobile,admin} typecheck → 0 / 0 / 0 / 0
$ pnpm --filter @paisaroll/contracts test        → Tests 41 passed
$ apps/api: vitest run (unit + integration, Postgres in Docker) → Test Files 95 passed; Tests 1110 passed
$ pnpm openapi; mobile + admin api:generate
$ node apps/admin/scripts/check-api-schema.mjs   → Admin API types match admin-openapi.json
$ pnpm --filter @paisaroll/mobile test           → Tests: 2 failed (the known two), 1444 passed
  then by hand: API types match · migrations match · 83 events · art-credits 7 pass · 33 files
$ five sweeps → 0 findings each; format:check clean
```

`ws9/e2e-overnight` (5f71002): flow-ids 88 files, 0 unknown IDs; flow-order 3 configs, 0 problems; `node --test e2e/sweeps/*.test.mjs` 52 pass; both YAML files parse; format clean. Maestro itself isn't installed here: the integrator runs check-syntax.

`ws8/ix-review-fixes` (7a68aa5): `goals.test.tsx` +1 (red first). mobile lint 0, typecheck 0; jest 1466 passed, 2 failed (the known two); chained checks pass; sweeps 0 findings; format clean.

T2 (`ws3/t2-gwpasan`, 5983d5b): plugin tests 3 and manifest sweep +1, both red first; `node --test e2e/sweeps/*.test.mjs` 53 pass; `expo config --type introspect` shows `gwpAsanMode: never` with `E2E_CLEARTEXT=1` and nothing without it; mobile lint 0, typecheck 0; jest 1466 passed, 2 failed (the known two); chained checks pass (art-credits and plugin tests 10 pass); sweeps 0 findings; format clean.

T3 (`ws2/t3-request-log-code`, 11e8258): `apps/api` vitest (unit + integration, Postgres in Docker) 96 files, 1113 passed; api lint 0, typecheck 0; no-score and copy-words sweeps 0 findings; format clean.

Owner-approved batch, each on `ws9/batch-8` 0958af5, Node 24.24.0:

```
Q7, Q8, Q14, Q11, Q4, Q5: mobile lint 0, typecheck 0; jest 1466–1470 passed + the known 2;
  chained checks pass; five sweeps 0 findings; format:check clean
Q12: engine lint/typecheck/test 505 passed; mobile 1466 + known 2; api unit 187;
  statement-parser pytest 203 passed
Q2: design-tokens 107, ui 471, mobile 1466 + known 2; lint/typecheck 0 (tokens, ui, mobile, admin)
Q3: format:check clean (docs only)
Q6: apps/api vitest (unit + integration, Postgres in Docker) 96 files, 1114 passed; lint/typecheck 0
```

## T-items handled

- **T4** (Android 51198351802: the app's process died after "Start again" on the reveal, with no crash line in view). (a) The Android nightly's Diagnostics step now prints every death, native crash, Java crash or ANR of `com.paisaroll.app` with the 40 lines after it, wherever it is in the log; the old tails had dropped them in long runs. The integrator found that native crash lines cut the name to `m.paisaroll.app`, so the match is now on `paisaroll.app` (d4d1e4c). Checked by running the step's script, extracted from the YAML, on a sample log that includes that real line; actionlint 1.7.7 with shellcheck finds nothing in the step. (b) `RevealScreen.startAgain` shows nothing obvious. One candidate: `router.replace('/quiz')` unmounts the screen while the ConfirmSheet's RN Modal is still closing, which has crashed Android apps before. If the next run shows a FATAL EXCEPTION there, navigating from the sheet's `onClosed` would fix it. Not changed, as the integrator asked.
- **T3** (iOS: `POST /auth/otp/verify` 400 for the right code in 3 of 6 sign-ins). From run 51100444821's job log: in J1 the same code verified 200 26 s after the 400 with no new send, so the first verify carried a wrong code. J2 sent one verify only. So it isn't the suspected double submit, and on iOS the SMS listener is a no-op (Android-only module). Garbled typing into the controlled field fits the evidence. The 400's code wasn't in any log: the api's request line had no `code`, so the nightly's code column was always empty. **Built:** the request line now carries the answered error's stable code (error answers only); `observability.md` lists it; integration tests +3, red first. **Not built:** the ref-based in-flight guard, which the evidence doesn't support. If the next iOS nightly shows `otp_invalid`, I suggest typing the code in two `inputText` steps in `phone-otp.yaml`, or making the code field uncontrolled.
  - **Correction (iOS 51198346893, with the new log field):** every verify 400 was `consents_required`, the api's normal answer for a new account whose consents haven't been given; the app then shows P-Consent and verifies again with them. So my inference above ("the first verify carried a wrong code") was wrong: J1's second verify was the one with consents. The integrator closed T3 as not a bug. Still unexplained: in J2 (run 51100444821) `consents-age` never showed after that 400; worth a look if it happens again.
- **T2** (Android launch crash, about 1 in 100 on the nightly's Android 14 emulator: GWP-ASan trips inside Hermes): `apps/mobile/plugins/with-e2e-gwp-asan.js` sets `android:gwpAsanMode="never"` only when `E2E_CLEARTEXT=1`, the flag the nightly already sets at prebuild, so no workflow change was needed. **My call as WS3:** end-to-end builds only. Turning it off for store builds would hide real memory bugs from phones' reports and is owner question 21. `e2e/sweeps/android-manifest.mjs` now fails `gwpAsanMode="never"` on a store build. Confirmed: Android nightly 51164682285 passed 77 of 77 with no launch crash.
- **T1** (three docs still quoted the old bridge copy): `copy-style.md` §3.1 High Roller app line, `prd-v1.md` P-Reveal row 5 and monthly-read card 5. The "PR-BR original" column keeps the source quote. Branch `docs/t1-bridge-copy`.

## Owner questions (not built; my recommendation in brackets)

- **IN2 "See entries":** under a bucket's amount it opens the whole cycle's entries, as interaction-pass IN2 says, so the list doesn't add up to the amount above it. Options: (a) a `bucket` filter on `/entries` (the bucket's categories; title = bucket name), a new link parameter; (b) keep it and word the link "See this month's entries". [(a).] The orchestrator ruled it a product decision; nothing built.
- **PL2:** may `plan.test.tsx` open the Roll card before reading "At the start" and "Added"? [Yes: all four amounts are still asserted, and screen readers hear all four on the closed card.]
- **CI1 art:** should the check-in's 3D objects become icon tiles ("icon tiles, Material Symbols, no cartoon art")? [Keep them until the owner reviews A + C on device; CL 97 allows them.]

- No-quiz rings: empty, or 8 filled pieces. [Empty rings with the "take the quiz" line: unknown is not zero, and filled pieces would show a level the user hasn't earned.]
- The locked badge tile colour (grey needs a new token). [Use the existing muted `ink` at low opacity; no new token.]
- The badge "New" tag. [Keep it, as a text tag only, cleared on first view; no dot or count.]
- Short-first-month wording on the monthly read. [Say how many days it covers in words, e.g. "Your first 12 days", without comparison.]
- An unannounced milestone when a queued deposit syncs within 5 minutes. [Show the in-app celebration the next time the goal is opened; no notification (CL 95).]
- A 7-day allowance for deposits that cross salary day. [Count a deposit in the cycle of its recorded time, not its sync time, for up to 7 days.]

## Day extension: lane B (PRD v1 gap build), to 08:30Z

The full list and the owner questions (OQ-B1 to OQ-B20) are in `docs/plans/status/lane-B-2026-12-23.md` (`ws9/lane-b-status`). Branches since 03:16Z, each with the full gate:

- A1 `ws7/prd-home-provisional` e6052ac and A2 `ws7/prd-provisional-chip` 29ca878: merged. The Home chip wiring is `ws7/prd-home-chip-wire` 02a9ad1.
- A3 `ws7/prd-howcalc-entries` 039a528; A5 `ws7/prd-engine-error-copy` 6a2ba52 (merged).
- A7 `ws7/prd-share-identity` 740bb80, or `-v2` 0f415e6 on batch-9: the P-Reveal identity share card. The first cut failed lane A's text-scale sweep; the fix drops the caps. **Slip:** `ws7/prd-share-identity-b9` has a cherry-pick with committer "Claude" (the clone's local git config). It is unmerged, I didn't force-push, and the owner decides on deleting it. The local config is fixed, and a local pre-push hook now refuses any non-Lacky author or committer.
- A6 contract `ws6/tracker-salary` 82d5559: nullable `TrackerProfile.salaryPaise`, authorised by the orchestrator. The app side waits for OQ-B17.
- B1 `ws3/prd-phone-copy` 99debc7: P-Phone copy, "Welcome back" and DIS-10. The "Get OTP" label is OQ-B20.
- Not built, waiting for the owner: A4 (OQ-B16), the A6 labels (OQ-B17), the B18 wording, and Share on P-MonthlyRead and P-LevelUp (OQ-B19).
