# WS6: Backend domain

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 2 | `ws6/backend-domain` | `docs/plans/status/WS-6.md` | 0600–0699 |

## Goal

Build the domain half of `apps/api` on top of WS1's engine and WS2's platform: assessment and plan, the tracker, offline entry sync, categories, goals, bills, statements, streaks and freezes, coins, badges, themes, referrals, insights, weekly check-ins, reminder preferences and push, and every scheduled job except `privacy-requests`. The engine does the maths; you store, sync, schedule and enforce. The score never leaves the server (product rule 1).

## Start

1. Branch from the new `main`: `git switch -c ws6/backend-domain main`. Never use or merge the old `ws1`–`ws5` branches; they carry files removed from history (`docs/plans/STATUS.md`).
2. Start only after the orchestrator says contracts and schema pass 2 are on `main`.

## Read first

1. Rules: `CLAUDE.md`, `docs/plans/workstreams/README.md`, `apps/api/CLAUDE.md` (module layout, `authOf(c)`, `errors.*`, `deps.clock`, test harness).
2. Master plan: §2.3, §3 rows C–F and J, §4 (journey, notification rules), §6 (data model, API surface, offline sync, jobs).
3. The contracts and schema you implement. Read the code, then the docs:
   - `packages/contracts/src` and the generated `openapi.json`; `docs/engineering/api.md`.
   - `packages/db/src/schema`; `docs/engineering/data-model.md`. Table names may still change; read `packages/db/src/schema` on `main`.
4. `docs/engineering/engine-spec.md` §2 (public interfaces), §5, §11–§14; `offline-sync.md` (all of it); `architecture.md` §4.2–§4.5 and §5; `testing.md` §2.2; `observability.md` §2–§3.
5. Product: `docs/product/prd-v1.md` §4.10, §6–§9, §10.4, §14; `categories.md`; `notifications.md`; `journeys.md` J1–J10, J12, J15–J19; `events.md` §3 and §6.
6. Compliance: `docs/compliance/consents.md` §7 (what withdrawal does), `retention.md` §3, §5, §7–§8.

## You own (exclusive)

- `apps/api/src/modules/{assessment,plan,tracker,entries,categories,goals,bills,statements,streaks,coins,badges,themes,referrals,insights,checkins,notifications}/**`
- `apps/api/src/jobs/**`, including `registry.ts`, except WS2's `privacy-requests` handler file. Wire WS2's handler into the registry when WS2 asks.
- Integration tests for your modules under `apps/api/test/integration/` (new files only).
- `docs/engineering/adr/0600-…` to `0699-…`

**Shared files you don't own:**
- `apps/api/src/app.ts` is WS2's. Each module exports `register<Name>Routes(app, deps)`. You may add the import and the one mount line per module to `createApp`, and nothing else in that file; record each such edit in your status file. Anything more goes to WS2 as a request.
- `apps/api/src/core/**` and the shared test harness (`apps/api/test/` setup) are WS2's. Ask in your status file's Requests.
- `packages/contracts` and `packages/db`: raise a `contract-change` request. Never hand-write a path or a response shape.
- `apps/api/src/admin/**` is WS10's. WS10 calls your modules' public functions (coin adjustment, referral decision, tracker summary); keep those in each module's `index.ts`.

## Depends on (do these exist before you build on them?)

| From | What | Why it blocks you |
|---|---|---|
| WS1 | `eating_out` in `CATEGORY_IDS` with `bucketOf('eating_out')` working (CL 61); "No spend today" days counted in `salaryCreditDue` (CL 33, engine-spec §20 D-24); `entryDateStatus` (CL 63); salary change from the next salary day (§11.3 rule 3); first grade on the 4th salary day (CL 32); `goal_milestone` needs a ₹2,000 target and no 100% grant; `weekly_checkin` in `COIN_RULES`; day map `no_spend` vs `empty` | You call these functions. Until they land, don't re-implement them in the api; stub the call and leave a failing test marked with the follow-up |
| WS2 | The `err.stack` log leak fix (`STATUS.md` WS2 follow-ups); `users.status` honoured at sign-in; `referred_by` recorded at verify | No deploy until the leak is fixed. Referrals start from `referred_by` |
| WS5 | Parser HTTP contract (`@paisaroll/contracts/internal`, `docs/engineering/statement-parser.md`) | Statement upload calls it directly, in one request (retention §5: no queue) |

Cross-session rulings that apply to you (`STATUS.md`): `/health` never `/healthz`; `nudges` every 15 minutes and `notifications-dispatch` every 5 minutes (CL 60); deletion is a cancellable 30-day wait (CL 62); late entries for the cycle just closed are accepted for 7 days, locked money type and grade stay locked (CL 63); success haptic and share card rules (CL 66, 67) affect only copy you return.

## M1: Assessment, tracker and offline sync

1. **Module pattern.** A module writes only its own tables and exposes a public `index.ts`; other modules call those functions (architecture §5 rule 4).
2. **Assessment and plan:** `getFinancialProfile`, `saveFinancialProfile` (`PUT /profile/financial`), `GET /assessment`, `GET /plan/current`, `GET /plan/history`.
   - Each save adds a versioned `financial_profiles` row (one source of truth per answer, PRD §14.1 rule 1) and an `assessments` row with the engine and benchmark versions, the public result and the internal part. Only the public result is ever returned.
   - Recalculate on every trigger in PRD §4.10 rule 7. A salary change updates the identity at once and the plan lines from the next salary day (rule 8).
   - Under 18: refuse with a stable code; on an existing account start deletion through WS2's privacy module (rule 12; consents §9).
3. **Tracker:** `GET/PUT /tracker/profile` (setup asks salary only if it isn't known, PRD §6.3; +50 coins once), `PUT /tracker/balance`, `GET /tracker/summary` (PRD §6.18 rules 1–7; engine-spec §11), `GET /cycles`, `GET/PUT /categories/map` (categories §5).
4. **Entries sync:** `POST /entries`, `GET /entries`, `GET /cycles/{start}/entries`, exactly as `offline-sync.md` §4–§13:
   - Per-user advisory lock; `change_seq` from a database sequence inside the lock; event ids stored with their outcome so a replay returns `duplicate`.
   - The column default only covers inserts: **every update and every delete (tombstone) also sets `change_seq = nextval('entry_change_seq')`**, or the pull cursor misses the change (`data-model.md`).
   - Validation §5; conflict rules §8; entry-date window §9 with `entryDateStatus`; clock correction and the streak-credit day §9.
   - The `day.no_spend` marker §5.1 (CL 33): one per IST day, today only. A later spend for that day cancels the coins but keeps the streak day (Proposed; ask before building).
   - `authoritative` block in the push response; `410` for an old cursor or a new sync epoch; the limits in §6.
   - Server jobs only create entries, never edit the user's (§8 invariant, with a test).
5. **Tests** (`testing.md` §2.2): integration against Postgres 17 with Testcontainers; `expectContract` on every response; an authz entry and an IDOR case for every new operation; the sync suite (concurrent pushes, cursor completeness under concurrent writers, idempotent replays, every conflict rule).

## M2: Goals, bills, statements, habits and rewards

6. **Goals** (PRD §7.6): the emergency fund as a system goal, created only when accepted; 5 custom goals; deposits and withdrawals online with an `Idempotency-Key`; milestones on first crossing; coin rules and the goal-achieved checks; reversal of unspent coins within 30 days (CL 34); an emergency-fund deposit re-runs the assessment; each deposit appears in the pull stream as a read-only `goal_deposit` entry.
7. **Bills** (PRD §6.16–§6.17; categories §8.5): monthly occurrences; **Mark paid** creates a spend (source `bill`) or a `card_bill_payment`; **Skip this month**.
8. **Statements** (PRD §6.13–§6.15; retention §5; architecture §4.3): require a fresh `statement_processing` grant per upload and store its `consents.id` on the statement; at most 5 a day and 10 MB; never write the file anywhere; record `file_deleted_at`; keep only the pattern summary and what the user applies. **Delete data from this statement** removes the bills and entries it created.
9. **Streaks and freezes** (PRD §9.5; engine-spec §12.2; offline-sync §10): recompute the last 3 IST days on every push and in the 01:00 job; a freeze costs 50 coins, at most 2 held, used automatically; a late qualifying entry within 48 hours returns the freeze. The late-entry vectors S-9 and S-10 in engine-spec §17.8 (lines 1363–1364; the IDs are used twice there) are your acceptance tests.
10. **Coins, badges, themes** (PRD §9.2–§9.4, §9.7, §9.9): balance only from the ledger; unique award keys per user, reason and period; the 200-a-day habit cap; FIFO expiry. `GET /coins`, `/coins/history`, `/badges`, `/themes`, `POST /themes/{theme}/purchase`, `PUT /themes/selected`, `POST /streak/freezes`. Coins never convert to money (product rule 7).
11. **Referrals** (architecture §4.5; master plan §2.3; PRD §9.8): qualify at the friend's tracker setup with the engine's `referralCheck`; read the 12-month fraud markers (retention §7.3); 5 rewards a month; Squad Builder at 3; uncertain or failed cases go to WS10's review queue. `GET /referrals` shows counts by status only.

## M3: Insights, check-ins, jobs and push

12. **Insights** (PRD §8; engine-spec §13): `GET /insights/summary`, `/insights/today` (pool, cooldowns, never the same insight on consecutive days), `/insights/daymap`, `/insights/money-type`, `/insights/report-card`, `/insights/monthly-read`, `/insights/monthly-reads`. The monthly read is computed once per cycle and notes late entries. `POST /parser/corrections` only with the `parser_improvement` consent, storing anonymised phrases only (categories §9.4).
13. **Weekly check-in** (PRD §9.6): `GET /checkins/current`, `POST /checkins/{id}/complete`; cards only with data; +10 coins once a week (Proposed).
14. **Jobs** (architecture §4.4; notifications §4): `salary-credit` 00:05, `cycle-close` 00:10 (waits for a per-user salary-credit marker), `coins` 01:00, `coin-expiry` 02:00, `bill-reminders` 10:00, `nudges` every 15 minutes, `notifications-dispatch` every 5 minutes, `weekly-checkin`. Every job is idempotent and skips users whose status is `deletion_scheduled` (retention §7.2 step 5). Tests run each job twice for the same IST day, at 23:59 and 00:00 IST, and on salary days 29–31 in short months.
15. **Reminders and push:** `GET/PUT /notification-prefs` (notifications §1.3). The dispatcher applies G1–G14: class N needs the `reminders` consent, quiet hours, the 2-a-day cap, priority, dedupe, variant rotation, active device only. Expo Push behind an adapter with a test adapter; receipts remove dead tokens through WS2's devices module.
16. **Privacy hooks:** give WS2's privacy job one function that erases your tables for a user (retention §7.3) and one that returns your data for an export (retention §8). Never the internal score.

## Ask, don't guess

These are Proposed in the docs. Build them as config labelled `PROPOSED` and list them in your status file; stop and ask if one changes data shape:
- Push text with no rupee amounts at all (notifications G2) and the ignored-reminder backoff (G11).
- Check-in content and its +10 coins (PRD §9.6); investment, refund and card-bill entries (categories §8.3–§8.5).
- Importing this cycle's spends from a statement (CL 47, Q13).
- The emergency-fund target stepping up (PRD §7.6 rule 1) and `tracker.reserve_planned_investing`.
- Whether a later spend cancels a "No spend today" marker's coins (offline-sync §5.1).

## Done when

- `pnpm turbo run lint typecheck test build --filter=@paisaroll/api` passes after your last change; paste the output.
- No response in the API suite contains `score`, `weight`, `threshold`, `rank`, `plank`, `points` or a bare `level` (testing §2.2 recorder, built by you for your routes).
- Every new operation is in the authz matrix and validated against its contract.
- Your status file is current, and you've reported `STATUS: DONE` with evidence.
