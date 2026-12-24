# Offline sync: every rule and the test that proves it

_24 Dec 2026, read against `ws9/batch-9` b549ff82. Lane G writes this file. Rules: [offline-sync.md](../engineering/offline-sync.md) and [journeys.md](../product/journeys.md) J12, J13, J15._

**How to read it**

- "No test" means that no automated test would fail if the rule broke. "In part" says what is left out.
- "Not built" means that the code doesn't do it.
- The last column is lane G's task for the gap.
- Files are named without their folder:

| Name | Path |
|---|---|
| `sync`, `store`, `deposits`, `scheduler`, `caught-up`, `OutboxProvider` | `apps/mobile/src/core/outbox/*.test.ts(x)` |
| `db` | `apps/mobile/src/core/db/db.test.ts` |
| `api sync`, `api streaks`, `api goals` and others | `apps/api/test/integration/domain/*.test.ts` |
| `api concurrency` | `apps/api/test/integration/concurrency.test.ts` |
| `you`, `spends`, `goals`, `rewards`, `home` | `apps/mobile/src/features/…` |

## 1. What works offline and what needs internet (§1, J12, J15)

| # | Rule | Test | Gap |
|---|---|---|---|
| 1.1 | Add a spend offline | `spends/spends`: "saves offline: toast, light haptic, …"; flow `j12-offline` | |
| 1.2 | Edit and delete an entry offline | `store`: "folds edits into a create…", "queues an update…", "deleting a synced entry…"; `spends/delete-undo`: "offline: queued once the toast closes" | |
| 1.3 | Income and investments use the same outbox | `spends/investment-refund`: "Spends adds an investment…"; `spends/spends`: "adds income with its source" | |
| 1.4 | "No spend today" offline | `store`: '"No spend today": queued once…'; `home/no-spend-chip` | |
| 1.5 | Add money to a goal offline | `deposits`: "queued while offline…"; `goals/deposit-queue`: "is saved on the phone…" | |
| 1.6 | Take money out of a goal: needs internet | `goals/deposit-queue`: "offline: Add money works; taking money out still needs internet" | |
| 1.7 | Create, edit or delete a goal: needs internet | `goals/goals`: "offline: shows the saved list; New goal says Needs internet", "offline: keeps what was typed…" | |
| 1.8 | Setup and balance: need internet | `spends/online-only` | |
| 1.9 | Quiz save, plan inputs and salary change (J15 step 6): need internet | `bridge/plan-inputs` (offline case); flow `j15-offline-save` | |
| 1.10 | Bills: need internet | `bills/bills`: "offline: the saved list, with changes disabled and Needs internet" | |
| 1.11 | OTP: needs internet | `core/auth/phone-copy`; flow `j01-phone-offline` | |
| 1.12 | Consents, reminders and profile: need internet | `you/you`: "a switch change offline says it needs internet…" | |
| 1.13 | Coins and freeze: need internet | `rewards/rewards`: "offline: buying needs internet" | |
| 1.14 | "Needs internet" when connected without internet (captive portal) | No test | Task 9 |
| 1.15 | Read the last snapshots offline: tracker, bills, goals | `spends/spends`: "offline with a saved copy…"; `spends/ui-swap`: "after a restart offline, P-Bills…"; `goals/goals` | |
| 1.16 | Read coins and streak offline from a cold start | Not built (lane E, day three) | Not lane G's: screens |
| 1.17 | An action the server can't take can't be queued | No test | "If you finish" 1 |

## 2. Storage and ids (§3, §4)

| # | Rule | Test | Gap |
|---|---|---|---|
| 2.1 | Encrypted database, one file per user, key in secure storage | `db`: "opens one encrypted file per user…" | |
| 2.2 | The entry and its event are written in one transaction | `store`: "saves the entry and its create event together…", "writes nothing when the event cannot be queued" | |
| 2.3 | Amounts are integer paise | `api sync` (contract checks); the column is an integer | |
| 2.4 | UUIDv7 ids made on the phone | `ids`; `store`: "…with UUIDv7 ids" | |
| 2.5 | One event id per change, the same on every retry | `sync`: "response lost after the server committed…"; `deposits`: "answer lost after the server saved it…" | |
| 2.6 | `last_error` holds a code, never data | `sync`: "isolates a poison event…" checks the reported code | |
| 2.7 | Synced rows are deleted after 7 days; old entries are pruned | Not built (the doc says so) | "If you finish" 2 measures the size |
| 2.8 | Data from an older app version survives an upgrade (scenario 21) | No test | Task 7 |

## 3. Pushing, order and retries (§6, §11)

| # | Rule | Test | Gap |
|---|---|---|---|
| 3.1 | Oldest first, at most 100 in a batch | `sync`: "sends queued events oldest first…", "1,000 queued events…" (creates only) | Task 2: mixed changes |
| 3.2 | A replay changes nothing | `sync`: scenario 1; `api sync`: "stores a create once…"; `api concurrency`: "applies one batch sent 8 times at once exactly once" | Task 2: 500 at once |
| 3.3 | Create + edits become one create; create + delete becomes nothing; edits merge | `store`: the three compaction tests | |
| 3.4 | A sent event never changes | `store`: "never changes an event that was sent" | |
| 3.5 | An edit or delete waiting behind an unanswered create | `sync`: "an entry stays pending while a later edit is unsent…" | Task 5: when the create is refused |
| 3.6 | `rejected`: kept and shown with Fix and Delete | `sync`: scenario 18; `spends/spends`: "shows a rejected entry with why…" | Task 5 |
| 3.7 | `gone`: the local entry is deleted | `sync`: scenario 5 | |
| 3.8 | `400`: the bad event is isolated | No test on the phone | Task 4 |
| 3.9 | `401` refreshes once; a revoked session stops sync and keeps the events | `sync`: scenario 15; `core/api` auth-fetch tests | |
| 3.10 | `403`: stop | `sync`: scenario 15 | |
| 3.11 | `413`: halve the batch | `sync`: "413 halves the batch" | |
| 3.12 | `429` and `503` wait for `Retry-After` | `sync`: scenario 20 (429, seconds); `deposits` (503) | Task 4: dates, and the pull |
| 3.13 | `5xx`, timeout, network error: the same events again | `sync`: "backs off with full jitter…" (network only) | Task 4 |
| 3.14 | Back-off up to `min(5 min, 2 s × 2^n)`, full jitter, reset after a success | `sync`: "backs off with full jitter, capped at 5 minutes…" | |
| 3.15 | Five `5xx` in a row: split, then `stuck`; others go on; tried again at launch | `sync`: scenario 19; `deposits`: "repeated server errors set it aside" | |
| 3.16 | An answer that leaves an event out | No rule and no test. **Found:** the phone resends at once, for ever | Task 4 |
| 3.17 | One sync loop at a time | `sync`: "runs one loop at a time…" | |
| 3.18 | Syncs 2 s after a change, on foreground, every 15 minutes, and when the back-off ends | `scheduler` | |
| 3.19 | Syncs when the connection returns, within 2 s (J12 step 6) | `scheduler`: "syncs when the connection comes back" checks the call only. **Found:** the engine still waits out its back-off, up to 5 minutes | Task 9 |
| 3.20 | Syncs before logout, and warns about what is left | `you/you`: "Log out names a waiting goal deposit…"; flow `j12-log-out-unsynced` | |
| 3.21 | App killed between any two steps (§16) | `sync`: scenario 2 and the seeded runs (after the commit only) | Task 3: before the send, and at every write |
| 3.22 | Deposits go after entries and before the pull, oldest first, one each | `deposits`: "sent oldest first…" | |
| 3.23 | A refused deposit stays with its reason and Remove | `deposits`: "refused: kept with the reason…" | |

## 4. Pulling and conflicts (§7, §8, §13)

| # | Rule | Test | Gap |
|---|---|---|---|
| 4.1 | Page until `hasMore` is false; keep the cursor | `sync`: "pages until hasMore is false"; `api sync`: "pages in change order…" | |
| 4.2 | A waiting edit isn't overwritten by a pull | `sync`: "a pull never overwrites an edit…" | |
| 4.3 | Edits merge field by field, last to arrive wins | `api sync`: "merges edits field by field in arrival order" | Task 8: from two phones |
| 4.4 | A delete wins over a later edit | `api sync`: scenarios 4 and 5; `sync`: scenario 5 | Task 8 |
| 4.5 | An entry id already used: `id_conflict` | `api sync` | |
| 4.6 | Server-made entries are read-only | `store`: "keeps server-made entries read-only…"; `api sync` | |
| 4.7 | `410`: full resync, then what the server lost is pushed again | `sync`: scenarios 12–13 and the window tests | Task 3: a resync cut short. **Found:** the lost entries are then never pushed |
| 4.8 | Two phones, one account | One active phone (§2); `api new-phone-push`, `api sync` (403) | Task 8 |

## 5. Days and clocks (§5.1, §9)

| # | Rule | Test | Gap |
|---|---|---|---|
| 5.1 | The save time is corrected by the phone's clock skew | `api sync`: scenario 8 | Task 6: from the phone's side |
| 5.2 | Saved at 23:59 IST, synced after midnight: the day it was made | `api streaks`: S-11 (the server) | Task 6 |
| 5.3 | Over 10 minutes of skew or 48 hours late: the streak day is the day it arrived | `api late-salary` (48 hours); `api streaks` | Task 6 |
| 5.4 | Entry dates: this cycle, or the last one for 7 days | `api sync`: "takes the cycle that just closed…"; engine `tracker` | Task 6: refused on the phone |
| 5.5 | "No spend today" only for its own day, once | `api streaks`: "counts as the day, pays 5 coins once…" | Task 6: synced after midnight |
| 5.6 | Backdating never repairs a streak | `api streaks`: scenario 11 | |
| 5.7 | IST days on a phone in another time zone (scenario 9) | `features/spends/model` date tests | Task 6 |
| 5.8 | The phone's clock is put right while a retry waits | No rule and no test. **Found:** sync waits until the old time comes round | Task 6 |

## 6. What the user sees (§10, §12, J12, J13)

| # | Rule | Test | Gap |
|---|---|---|---|
| 6.1 | Offline banner | `core/shell/offline-banner`; flow `j12-offline` | |
| 6.2 | "Waiting to sync" on the row | `spends/spends` | |
| 6.3 | "+N pending" coins, never in the balance | `rewards/pending-coins`, `rewards/rewards` | |
| 6.4 | Today's streak: "saved on this phone, syncing" | `rewards/pending-streak`, `home/no-spend-chip` | |
| 6.5 | "All caught up. {n} spends synced." | `caught-up` | Task 9: after flapping |
| 6.6 | Logging out removes the database; a forced logout keeps it | `OutboxProvider` | |
| 6.7 | Another user signs in: the previous database goes first (scenario 16) | `db`: "deletes the previous user's database…" | |
| 6.8 | Deleting the account warns about unsynced changes (J13 step 2) | `you/you`: "warns about unsynced entries…"; flow `j13-unsynced-warning` | |
| 6.9 | Lost key: start again empty, resync (scenario 22) | `db`: "starts empty and says so when the key is lost" | |
| 6.10 | Lost key: the user is told | **Not built:** the outbox reports `wasReset` and no screen reads it | Owner question |

## 7. §16 scenarios with no test on the phone before lane G

3.8 (400), 5.7 (another time zone, in the outbox) and 21 (an upgrade with events waiting). The network-fault proxy (Toxiproxy, **Proposed** in §16) isn't built.
