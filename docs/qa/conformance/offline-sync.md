# Conformance: offline sync

Lane R, 2026-12-23. Base `ws9/batch-9` at `2e90beb`. Spec: `docs/engineering/offline-sync.md` (§ and scenario numbers below), conflict log (CL) 95, 103, 106 Q5. Code: `apps/mobile/src/core/outbox/` (`store.ts`, `sync.ts`, `scheduler.ts`), `apps/api/src/modules/entries/` (`sync.ts`, `pull.ts`), `apps/api/src/modules/goals/service.ts`.

Status: **covered** · **added** (lane R) · **gap** (differs from the spec) · **open** (owner question).

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| §5 | Row and outbox event written in one transaction | `store.ts` | `store.test.ts` | covered |
| §6 | The event id is the idempotency key, reused on retry; a duplicate is one row (scenario 1) | `store.ts`, api `entries/sync.ts` | `sync.test.ts` "response lost after the server committed"; api `sync.test.ts` | covered |
| §6 | Order by `seq`, at most 100 a batch; deposits after entries, before the pull | `sync.ts` | `sync.test.ts`; `deposits.test.ts` "sent oldest first" | covered |
| §5 | Compaction only while `attempts = 0` | `store.ts` | `store.test.ts` | covered |
| §11 | Backoff with full jitter, 5-minute cap, Retry-After wins | `sync.ts` | `sync.test.ts` | covered |
| §11 | Poison event: 5 × 5xx, split, `stuck` (scenario 19) | `sync.ts` `isolate` | `sync.test.ts` | covered |
| §8 | Field-level last writer wins; edit of a tombstone gives `gone` | api `entries/sync.ts` | api `sync.test.ts` | covered |
| §7 | Pull in `change_seq` order; tombstones kept 90 days, then 410 | api `pull.ts` | api `sync.test.ts` | covered |
| §7, §13 | After 410, re-push lost entries dated on or after the server's `windowStart` | `sync.ts` `resync` used the oldest live entry the server still had, never the `windowStart` it states | `sync.test.ts` "resync uses the window the server states" (3 tests) | **gap fixed**: a restore that lost every entry re-pushed nothing, and a lost entry older than every survivor was dropped |
| §13 | Local deletes the server shows as live are pushed again | `sync.ts` `resync` | `sync.test.ts` scenarios 12–13 | covered |
| §12 | Scheduler: 2 s debounce, foreground, every 15 min, on reconnect | `scheduler.ts` | `scheduler.test.ts` | covered |
| CL 103 | Deposits queue offline; taking money out is online only | `goals/DepositScreen.tsx` | `deposit-queue.test.tsx`, `deposits.test.ts` | covered |
| CL 95, CL 106 Q5 | A queued deposit's milestone: in the app when it syncs within 5 minutes, otherwise N15 from the server | `sync.ts` `pushDeposits`; api `goals/service.ts` `isBackground` | `deposits.test.ts` "sent at 4:59 and answered at 5:01" | **gap fixed**: the server measured from the send time (`clientTime`) and the app from the response time, so a deposit near 5 minutes got neither the push nor the sheet |
| CL 106 Q6 | Deposits dated in the cycle just closed get the 7-day allowance | api `goals/service.ts` | api `goals.test.ts` "taken until salary day + 6" | covered |
| Scenario 18, 23, 24 | One invalid event in a batch: the rest apply, that one is `rejected` and shown | api returns 400 for the whole batch on a schema failure; the app splits it and marks the event `stuck` | api `sync.test.ts` (expects 400) | open: question 1 |
| §13 | Re-pushed creates keep their original event ids | `sync.ts` uses a new event id (comment: deliberate) | — | open: question 2 |
| §5 (Proposed) | Acknowledged outbox rows deleted after 7 days | not built | — | open (Proposed) |
| §8 (Proposed) | `id_conflict` gets a new id and a fresh create | marked rejected only | — | open (Proposed) |

## Bugs fixed on `ws8/conf-sync`

1. **Resync window.** `resync` now reads `windowStart` from the first page of the full pull (`pull(seen, window)`). A null window, which the server sends only outside a first sync, means every date is inside it.
2. **Deposit 5-minute instant.** `pushDeposits` takes one `sentAt`. It sends it as `clientTime` and uses it for the in-app check, so the two sides split cleanly at 5 minutes.

## Owner questions

1. **Invalid events in a batch (scenarios 18, 23, 24).** Recommendation: the api validates each event and returns `rejected` with the range code for that event only, so the app shows Fix or Delete. This changes the api's 400 expectation in `apps/api/test/integration/domain/sync.test.ts`, which needs your OK. The app's own checks stop such amounts before they are saved, so it rarely happens.
2. **Original event ids on re-push (§13).** The spec says to re-push with the original entity and event ids; the app makes a new event id, because acknowledged outbox rows may be gone. Recommendation: change §13 to "original entity id, new event id". The server forgot the record in the restore, so a new key is as safe as the old one.
3. **CL 95 vs CL 106 Q5.** Q5 says a queued deposit's milestone "is announced in the app when the sync finishes, if the app is open; no push". CL 95 has the server push N15 when the deposit arrives more than 5 minutes after it was recorded, and the server can't tell whether the app is open. Today a queued deposit synced after 5 minutes while the app is open gets a push, not the sheet. Recommendation: keep the 5-minute split (the server can't know), and record that Q5 applies within 5 minutes.
