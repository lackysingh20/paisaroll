# Offline sync: every rule and the test that proves it

_24 Dec 2026, read against `ws9/batch-9` b549ff82; updated on 25 Dec against 0c090c8a with lane G's overnight branches. Lane G writes this file. Rules: [offline-sync.md](../engineering/offline-sync.md) and [journeys.md](../product/journeys.md) J12, J13, J15._

**How to read it**

- "No test" means that no automated test would fail if the rule broke. "In part" says what is left out.
- "Not built" means that the code doesn't do it.
- "Test" and "**Found**" are what lane G saw on b549ff82. The last column is what lane G then did, on the branches in its status files: [day four](../plans/status/lane-G-2026-12-24.md), [day five](../plans/status/lane-G-2026-12-26.md), [overnight](../plans/status/lane-G-2026-12-28.md).
- [Section 7](#7-what-is-still-missing) lists every gap that is left.
- Files are named without their folder:

| Name | Path |
|---|---|
| `sync`, `store`, `deposits`, `scheduler`, `caught-up`, `OutboxProvider`; new: `reconnect-order`, `crash`, `retries`, `unsynced-edits`, `dates`, `two-devices`, `network-edges`, `queue-contract`; day five: `lifecycle`, `soak`; overnight: `network-switch`, `storage-full`, `open-retry`, `retry-policy`, `clock-skew`, `soak-same-entry`, `payload-size` | `apps/mobile/src/core/outbox/*.test.ts(x)` |
| `db`; new: `local-storage-upgrades`; day five: `key`; overnight: `last-week-update` | `apps/mobile/src/core/db/*.test.ts` |
| new: `useOnline` | `apps/mobile/src/core/network/useOnline.test.tsx` |
| `auth-fetch`, `refresh-races`, `stalled-answers`, `client-contract` | `apps/mobile/src/core/api/*.test.ts(x)` |
| `storage-clear-matrix`, `no-auto-retry`, and overnight `features/storage-full` | `apps/mobile/src/features/*.test.tsx` |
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
| 1.16 | Read coins and streak offline from a cold start | `spends/cached-screens` (day five): every read that keeps a copy | |
| 1.17 | An action the server can't take can't be queued | No test | Tested: `queue-contract` |
| 1.18 | Read the plan offline after a restart | Not built. **Found:** nothing kept it | **Built:** `bridge/plan-offline`, `offline-restart` (`ws3/offline-persist`) |
| 1.19 | Read coin history and a goal's deposits offline after a restart (screens.md) | Not built, and a day-five test says so | **Built**, held for the owner because that test changes: `proposal/offline-persist` |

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
| 2.8 | Data from an older app version survives an upgrade (scenario 21) | No test | Tested: `local-storage-upgrades`; with a database made by the app of 18 Dec, and the app dying at every step of the first launch: `last-week-update` |
| 2.9 | The key is made once, and shared by two opens at once (§12) | `key` | |
| 2.10 | Only an unreadable file is deleted; any other error keeps it (§12) | `key` | |
| 2.11 | Storage full: the change isn't saved and the app says so; nothing else is lost; it works again with space | No rule and no test. **Found:** nothing was said, and a form could close | **Fixed:** `storage-full`, `open-retry`, `features/storage-full` |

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
| 3.12 | `429` and `503` wait for `Retry-After` | `sync`: scenario 20 (429, seconds); `deposits` (503) | Dates and the pull: `retries`. **Found:** `0` or a past time retried without end, and months switched sync off. **Fixed:** `retry-policy` |
| 3.13 | `5xx`, timeout, network error: the same events again | `sync`: "backs off with full jitter…" (network only) | Tested: `retries` |
| 3.14 | Back-off up to `min(5 min, 2 s × 2^n)`, full jitter, reset after a success | `sync`: "backs off with full jitter, capped at 5 minutes…" | **Found:** a full resync that kept failing never waited longer than 4 s. **Fixed:** `retry-policy` |
| 3.15 | Five `5xx` in a row: split, then `stuck`; others go on; tried again at launch | `sync`: scenario 19; `deposits`: "repeated server errors set it aside" | |
| 3.16 | An answer that leaves an event out | No rule and no test. **Found:** the phone resends at once, for ever | **Fixed:** it backs off and sets the event aside after five: `retries` |
| 3.17 | One sync loop at a time | `sync`: "runs one loop at a time…" | |
| 3.18 | Syncs 2 s after a change, on foreground, every 15 minutes, and when the back-off ends | `scheduler` | |
| 3.19 | Syncs when the connection returns, within 2 s (J12 step 6) | `scheduler`: "syncs when the connection comes back" checks the call only. **Found:** the engine still waits out its back-off, up to 5 minutes | **Fixed:** `network-edges` |
| 3.20 | Syncs before logout, and warns about what is left | `you/you`: "Log out names a waiting goal deposit…"; flow `j12-log-out-unsynced` | |
| 3.21 | App killed between any two steps (§16) | `sync`: scenario 2 and the seeded runs (after the commit only) | Every statement of a sync: `crash` |
| 3.22 | Deposits go after entries and before the pull, oldest first, one each | `deposits`: "sent oldest first…" | |
| 3.23 | A refused deposit stays with its reason and Remove | `deposits`: "refused: kept with the reason…" | |
| 3.24 | Nothing new starts in the background; coming back syncs at once | `lifecycle` | |
| 3.25 | From one network straight to another while sync waits: it goes on at once | No rule and no test. **Found:** it waited out the back-off, up to 5 minutes | **Fixed:** `network-switch` |
| 3.26 | A request times out after 15 s without the whole answer, the upload after 60 s | `stalled-answers` | |
| 3.27 | Requests that get `401` together share one refresh; a late refresh answer is dropped | `refresh-races` | |
| 3.28 | Only sync tries again by itself; any other request is sent once | No rule and no test | Tested on every signed-in screen: `no-auto-retry` |
| 3.29 | At most 256 KB in a push | `api sync`: 413 (the server) | The largest the phone can make is 51 KB: `payload-size` |
| 3.30 | A poison event is reported with codes only | `core/telemetry/sentry` | |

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
| 4.9 | A first sync starts at the previous cycle and says so in `windowStart`; only entries inside it are pushed again | `api sync`: "starts a first sync from the previous cycle"; `sync`: the window tests | |
| 4.10 | A cursor past the tombstone horizon gets `410` | `api sync`: "answers 410 for another sync epoch…" | |
| 4.11 | Statement entries take corrections only; salary entries none | `api sync`: "keeps server-made entries read-only…" | |
| 4.12 | `id_conflict`: a new id and a fresh create | **Not built** (the doc says so) | It is shown with Fix and Delete |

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
| 5.9 | The clock is a day or 10 minutes wrong, at noon and around midnight: entries, the streak day and "No spend today" | In part: `dates` | A table of all: `clock-skew` |
| 5.10 | With a wrong clock, a spend counts once in ₹ a day and Lifestyle left | No rule and no test. **Found:** twice on a fast phone, not at all on a slow one until it syncs | **Fixed:** `spends/clock-skew` |
| 5.11 | Offline on salary day and after, with the last cycle's copy | No rule and no test. **Found:** Home and P-Spends crash | **Fixed:** `spends/clock-skew`. What the card should say then is an owner question |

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
| 6.11 | Any sign-out also clears the quiz draft and copies in memory; analytics leaves nothing | `storage-clear-matrix` | **Found:** offline, queued events and the analytics id stayed for about 9 s, or for good if the app was closed. **Fixed:** `core/telemetry/analytics-signout` |
| 6.12 | A guess that differs from the server is counted, without values (§10) | `rewards/prediction` | |

## 7. What is still missing

| Rule | What is missing | Who decides |
|---|---|---|
| 1.14 | Connected without internet: whether the action should say "Needs internet" first | Owner |
| 1.19 | Coin history and deposits offline: built, held | Owner |
| 2.7 | Deleting synced rows after 7 days and pruning old entries: not built. After 100,000 changes the outbox table holds about 82,500 rows | Owner: when |
| 2.11 | The words for a full phone: no doc has any | Owner |
| 4.12 | `id_conflict` with a new id: not built. Ids are random, so it isn't expected | None needed |
| 5.5 | A refused "No spend today" has no words on a screen | Owner |
| 5.9 | On a phone that is a day fast, every new entry is refused until its date is changed | Owner |
| 5.11 | The card's words offline once the cycle has ended | Owner |
| 6.10 | A lost key: no screen tells the user | Owner |
| §16 | The network-fault proxy (Toxiproxy, **Proposed**) isn't built. The faults it would make run against a stand-in server instead, not the real api | Orchestrator |
| §16 | Everything here runs in Node with a stand-in for SQLCipher. A full disk, a network change and an app update have not been tried on a phone | Lane with devices |

The scenarios that had no test on the phone before lane G, 3.8 (400), 5.7 (another time zone) and 21 (an upgrade with events waiting), all have one now.
