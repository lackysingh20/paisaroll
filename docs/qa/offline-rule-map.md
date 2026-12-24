# Offline sync: every rule and the test that proves it

_24 Dec 2026, read against `ws9/batch-9` b549ff82. Lane G writes this file. Rules: [offline-sync.md](../engineering/offline-sync.md) and [journeys.md](../product/journeys.md) J12, J13, J15._

**How to read it**

- "No test" means that no automated test would fail if the rule broke. "In part" says what is left out.
- "Not built" means that the code doesn't do it.
- "Test" and "**Found**" are what lane G saw on b549ff82. The last column is what lane G then did, on the branches in its [status file](../plans/status/lane-G-2026-12-24.md).
- Files are named without their folder:

| Name | Path |
|---|---|
| `sync`, `store`, `deposits`, `scheduler`, `caught-up`, `OutboxProvider`; new: `reconnect-order`, `crash`, `retries`, `unsynced-edits`, `dates`, `two-devices`, `network-edges`, `queue-contract` | `apps/mobile/src/core/outbox/*.test.ts(x)` |
| `db`; new: `local-storage-upgrades` | `apps/mobile/src/core/db/*.test.ts` |
| new: `useOnline` | `apps/mobile/src/core/network/useOnline.test.tsx` |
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
| 1.14 | "Needs internet" when connected without internet (captive portal) | No test | Tested: `network-edges`, `useOnline`. The action stays open and says what happened when it fails; whether it should say "Needs internet" first is an owner question |
| 1.15 | Read the last snapshots offline: tracker, bills, goals | `spends/spends`: "offline with a saved copy…"; `spends/ui-swap`: "after a restart offline, P-Bills…"; `goals/goals` | |
| 1.16 | Read coins and streak offline from a cold start | Not built (lane E, day three) | Not lane G's: screens |
| 1.17 | An action the server can't take can't be queued | No test | Tested: `queue-contract` |

## 2. Storage and ids (§3, §4)

| # | Rule | Test | Gap |
|---|---|---|---|
| 2.1 | Encrypted database, one file per user, key in secure storage | `db`: "opens one encrypted file per user…" | |
| 2.2 | The entry and its event are written in one transaction | `store`: "saves the entry and its create event together…", "writes nothing when the event cannot be queued" | |
| 2.3 | Amounts are integer paise | `api sync` (contract checks); the column is an integer | |
| 2.4 | UUIDv7 ids made on the phone | `ids`; `store`: "…with UUIDv7 ids" | |
| 2.5 | One event id per change, the same on every retry | `sync`: "response lost after the server committed…"; `deposits`: "answer lost after the server saved it…" | |
| 2.6 | `last_error` holds a code, never data | `sync`: "isolates a poison event…" checks the reported code | |
| 2.7 | Synced rows are deleted after 7 days; old entries are pruned | Not built (the doc says so) | Load times with 1,000 and 10,000 entries are in lane G's status file |
| 2.8 | Data from an older app version survives an upgrade (scenario 21) | No test | Tested: `local-storage-upgrades` |

## 3. Pushing, order and retries (§6, §11)

| # | Rule | Test | Gap |
|---|---|---|---|
| 3.1 | Oldest first, at most 100 in a batch | `sync`: "sends queued events oldest first…", "1,000 queued events…" (creates only) | Mixed changes: `reconnect-order` |
| 3.2 | A replay changes nothing | `sync`: scenario 1; `api sync`: "stores a create once…"; `api concurrency`: "applies one batch sent 8 times at once exactly once" | 500 at once: `reconnect-order` |
| 3.3 | Create + edits become one create; create + delete becomes nothing; edits merge | `store`: the three compaction tests | |
| 3.4 | A sent event never changes | `store`: "never changes an event that was sent" | |
| 3.5 | An edit or delete waiting behind an unanswered create | `sync`: "an entry stays pending while a later edit is unsent…" | **Fixed** when the create is refused: `unsynced-edits` |
| 3.6 | `rejected`: kept and shown with Fix and Delete | `sync`: scenario 18; `spends/spends`: "shows a rejected entry with why…" | **Fixed** for a refused edit, which a pull overwrote: `unsynced-edits` |
| 3.7 | `gone`: the local entry is deleted | `sync`: scenario 5 | |
| 3.8 | `400`: the bad event is isolated | No test on the phone | Tested: `retries` |
| 3.9 | `401` refreshes once; a revoked session stops sync and keeps the events | `sync`: scenario 15; `core/api` auth-fetch tests | |
| 3.10 | `403`: stop | `sync`: scenario 15 | |
| 3.11 | `413`: halve the batch | `sync`: "413 halves the batch" | |
| 3.12 | `429` and `503` wait for `Retry-After` | `sync`: scenario 20 (429, seconds); `deposits` (503) | Dates and the pull: `retries` |
| 3.13 | `5xx`, timeout, network error: the same events again | `sync`: "backs off with full jitter…" (network only) | Tested: `retries` |
| 3.14 | Back-off up to `min(5 min, 2 s × 2^n)`, full jitter, reset after a success | `sync`: "backs off with full jitter, capped at 5 minutes…" | |
| 3.15 | Five `5xx` in a row: split, then `stuck`; others go on; tried again at launch | `sync`: scenario 19; `deposits`: "repeated server errors set it aside" | |
| 3.16 | An answer that leaves an event out | No rule and no test. **Found:** the phone resends at once, for ever | **Fixed:** it backs off and sets the event aside after five: `retries` |
| 3.17 | One sync loop at a time | `sync`: "runs one loop at a time…" | |
| 3.18 | Syncs 2 s after a change, on foreground, every 15 minutes, and when the back-off ends | `scheduler` | |
| 3.19 | Syncs when the connection returns, within 2 s (J12 step 6) | `scheduler`: "syncs when the connection comes back" checks the call only. **Found:** the engine still waits out its back-off, up to 5 minutes | **Fixed:** `network-edges` |
| 3.20 | Syncs before logout, and warns about what is left | `you/you`: "Log out names a waiting goal deposit…"; flow `j12-log-out-unsynced` | |
| 3.21 | App killed between any two steps (§16) | `sync`: scenario 2 and the seeded runs (after the commit only) | Every statement of a sync: `crash` |
| 3.22 | Deposits go after entries and before the pull, oldest first, one each | `deposits`: "sent oldest first…" | |
| 3.23 | A refused deposit stays with its reason and Remove | `deposits`: "refused: kept with the reason…" | |

## 4. Pulling and conflicts (§7, §8, §13)

| # | Rule | Test | Gap |
|---|---|---|---|
| 4.1 | Page until `hasMore` is false; keep the cursor | `sync`: "pages until hasMore is false"; `api sync`: "pages in change order…" | |
| 4.2 | A waiting edit isn't overwritten by a pull | `sync`: "a pull never overwrites an edit…" | |
| 4.3 | Edits merge field by field, last to arrive wins | `api sync`: "merges edits field by field in arrival order" | From two phones: `two-devices` |
| 4.4 | A delete wins over a later edit | `api sync`: scenarios 4 and 5; `sync`: scenario 5 | From two phones: `two-devices` |
| 4.5 | An entry id already used: `id_conflict` | `api sync` | |
| 4.6 | Server-made entries are read-only | `store`: "keeps server-made entries read-only…"; `api sync` | |
| 4.7 | `410`: full resync, then what the server lost is pushed again | `sync`: scenarios 12–13 and the window tests | **Fixed:** a resync cut short starts over: `crash` |
| 4.8 | Two phones, one account | One active phone (§2); `api new-phone-push`, `api sync` (403) | Tested: `two-devices`. Goal edits have no rule: owner question |

## 5. Days and clocks (§5.1, §9)

| # | Rule | Test | Gap |
|---|---|---|---|
| 5.1 | The save time is corrected by the phone's clock skew | `api sync`: scenario 8 | From the phone's side: `dates` |
| 5.2 | Saved at 23:59 IST, synced after midnight: the day it was made | `api streaks`: S-11 (the server) | From the phone's side: `dates` |
| 5.3 | Over 10 minutes of skew or 48 hours late: the streak day is the day it arrived | `api late-salary` (48 hours); `api streaks` | `dates` |
| 5.4 | Entry dates: this cycle, or the last one for 7 days | `api sync`: "takes the cycle that just closed…"; engine `tracker` | Refused on the phone: `dates` |
| 5.5 | "No spend today" only for its own day, once | `api streaks`: "counts as the day, pays 5 coins once…" | Synced after midnight: `dates`. The refused mark has no words on a screen: owner question |
| 5.6 | Backdating never repairs a streak | `api streaks`: scenario 11 | |
| 5.7 | IST days on a phone in another time zone (scenario 9) | `features/spends/model` date tests | One other zone, UTC: `dates`, "it is still the evening before in UTC: the IST day counts" |
| 5.8 | The phone's clock is put right while a retry waits | No rule and no test. **Found:** sync waits until the old time comes round | **Fixed:** `dates` |

## 6. What the user sees (§10, §12, J12, J13)

| # | Rule | Test | Gap |
|---|---|---|---|
| 6.1 | Offline banner | `core/shell/offline-banner`; flow `j12-offline` | |
| 6.2 | "Waiting to sync" on the row | `spends/spends` | |
| 6.3 | "+N pending" coins, never in the balance | `rewards/pending-coins`, `rewards/rewards` | |
| 6.4 | Today's streak: "saved on this phone, syncing" | `rewards/pending-streak`, `home/no-spend-chip` | |
| 6.5 | "All caught up. {n} spends synced." | `caught-up` | After flapping, the entries sync once: `network-edges` |
| 6.6 | Logging out removes the database; a forced logout keeps it | `OutboxProvider` | |
| 6.7 | Another user signs in: the previous database goes first (scenario 16) | `db`: "deletes the previous user's database…" | |
| 6.8 | Deleting the account warns about unsynced changes (J13 step 2) | `you/you`: "warns about unsynced entries…"; flow `j13-unsynced-warning` | |
| 6.9 | Lost key: start again empty, resync (scenario 22) | `db`: "starts empty and says so when the key is lost" | |
| 6.10 | Lost key: the user is told | **Not built:** the outbox reports `wasReset` and no screen reads it | Owner question |

## 7. §16 scenarios with no test on the phone before lane G

3.8 (400), 5.7 (another time zone, in the outbox; now UTC only) and 21 (an upgrade with events waiting): all three now have one. The network-fault proxy (Toxiproxy, **Proposed** in §16) isn't built.
