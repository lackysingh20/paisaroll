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
| 5.2 | IN3 | — | — | SKIPPED: `ws8/ix-in3` was built by another session and is merged (d451bf4). GL2 and VO1 likewise have branches from another session |
| 5.3 | CI1 | — | — | BLOCKED: needs a contract change (below) |
| 5.4 | PL2 | — | — | BLOCKED: needs the owner's OK to change an existing test (below) |
| 5.5 | `ws3/ix-yo1` | 2cefc87 | `ws9/batch-8` d6f5c05 | DONE |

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

### 5.3 CI1 pictures on the check-in: BLOCKED

- The 7-day strip needs each day's state for the check-in's own week. The `your_week` card carries `daysLogged` and `streak` only, and `GET /streak` gives the 7 days ending today; a check-in stays open a week, so opened on a later day the strip and "You logged N days" would disagree.
- The Lifestyle bar needs the planned amount. The `spending` card carries `lifestyleLeftPaise` only; `GET /plan/current` gives today's numbers, not the card's.
- **Proposal (contract change, orchestrator):** `your_week.days` (7 × `{date, state: logged | frozen | none}`, oldest first, ending `weekEnding`) and `spending.lifestylePlannedPaise` (integer paise, nullable like `lifestyleLeftPaise`). Then CI1 is `StreakStrip` (with a "last day is today" flag turned off) and a summary `PlanBar`. The owner's A + C note fits: both are drawn in code, no cartoon art.
- Separate question: should the per-card Fluent Emoji 3D objects on P-CheckIn (`checkinArt`, CL 97 interim art) become icon tiles too? I read "icon tiles, Material Symbols, no cartoon art" as possibly meaning that, but it removes approved interim art, so I left it.

### 5.4 PL2 roll as a bar: BLOCKED

- PL2 puts "At the start" and "Added" one tap down. `bridge/plan.test.tsx` "the header, cycle, five bars, the Monthly Roll card and DIS-1/DIS-2" reads `plan-roll-opening` and `plan-roll-added` on first view. Building PL2 means changing that test to open the card first. It isn't a copy change, so under tonight's rules it needs the owner's OK. The test would keep all four labels, only after a tap.

### 5.5 YO1 icons and groups on You (`ws3/ix-yo1`)

- P-You rows sit in three groups with small headings, **Your money**, **Habits**, **App**, in the PRD's order; every row has an icon tile. Privacy, Help, Legal and Log out keep their places.
- **PROPOSED:** the group names (from interaction-pass YO1), the heading style (`subhead`, `text.2`, header role) and the icons: Your level `donut_large`, Plan inputs `tune`, Salary `payments`, My goals `flag`, Bills `receipt_long`, Categories `category`, Rewards `military_tech`, Invite `group_add`, Reminders `notifications`, Haptics `vibration`, Appearance `contrast`, Privacy `privacy_tip`, Help `help`, EMI calculator `calculate`, About & legal `gavel`.
- Icon fonts rebuilt with `build-material-symbols.py` from the pinned commit (10ecc14). 11 icons added (the commit message says 13 by mistake). A rebuild with the old list reproduced both fonts byte for byte first. Size: 7.4 KB → 10.0 KB and 10.4 KB. fontTools ran from a scratch venv, as the script documents; nothing was added to the repo's dependencies.
- Tests: `you.test.tsx` +1 (red first); the existing order test passes unchanged. PRD §10.2 notes the groups.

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

## T-items handled

- **T1** (three docs still quoted the old bridge copy): `copy-style.md` §3.1 High Roller app line, `prd-v1.md` P-Reveal row 5 and monthly-read card 5. The "PR-BR original" column keeps the source quote. Branch `docs/t1-bridge-copy`.

## Owner questions (not built; my recommendation in brackets)

- **PL2:** may `plan.test.tsx` open the Roll card before reading "At the start" and "Added"? [Yes: all four amounts are still asserted, and screen readers hear all four on the closed card.]
- **CI1:** the contract change above, and whether the check-in's 3D objects become icon tiles. [Add the two fields; keep the 3D objects until the owner reviews A + C on device.]

- No-quiz rings: empty, or 8 filled pieces. [Empty rings with the "take the quiz" line: unknown is not zero, and filled pieces would show a level the user hasn't earned.]
- The locked badge tile colour (grey needs a new token). [Use the existing muted `ink` at low opacity; no new token.]
- The badge "New" tag. [Keep it, as a text tag only, cleared on first view; no dot or count.]
- Short-first-month wording on the monthly read. [Say how many days it covers in words, e.g. "Your first 12 days", without comparison.]
- An unannounced milestone when a queued deposit syncs within 5 minutes. [Show the in-app celebration the next time the goal is opened; no notification (CL 95).]
- A 7-day allowance for deposits that cross salary day. [Count a deposit in the cycle of its recorded time, not its sync time, for up to 7 days.]
