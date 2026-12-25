# Offline sync protocol (v1)

> Status: v1 spec, Phase 0 (2026-12-05). Owner: orchestrator; implemented by WS3 (client outbox), WS6 (server push/pull) and WS1 (pure rules).
> Sources: plan §6 "Offline sync" and stack table; research §2 and §9; SH §10.5, §10.7, §13, §16, §18.3; ADR 0008. Items marked **Proposed** go beyond those sources and need orchestrator (and, where noted, product) sign-off. Endpoint paths are relative to the API base URL in `api.md`; exact schemas live in `packages/contracts`.

---

## 1. Scope

| Works offline | Needs the network ("No internet" state, SH §18.3) |
|---|---|
| Create, edit and delete **entries** (expense and income); mark **"No spend today"** (conflict-log 33; §5.1). Investment entries (prd P17, categories.md §8.4, **Proposed**) use the same outbox. **Goal deposits** (adding money, not taking it out) are queued too when the server can't be reached (conflict-log 103; §11) | OTP, profile, consents, quiz save, creating, editing and deleting goals, taking money out of a goal, bills, balance updates, statement upload, coin redemption, streak-freeze purchase, referrals, privacy requests |
| Read: current and previous cycle entries, last snapshots of tracker, plan, goals, coins, streak and config | Insights that need server data (money type, grade, monthly read) beyond what is cached |
| Quiz and reveal (engine on the device, plan §6) | — |

SH §18.3 promises offline expense add; income uses the same form and table (SH §10.4), so it is included.

## 2. Principles

1. **One writer per user.** One person, one active device (SH §4.4). That is why a custom outbox is enough (research §2; ADR 0008).
2. **Append-only events.** The device records mutations as events in an outbox; it never edits an event once it has been sent.
3. **Idempotent everywhere.** Every event carries an idempotency key; replaying it changes nothing.
4. **Server authority for derived values.** Coins, streaks, freezes, referrals, badges, money type, grade and the monthly read are computed on the server (plan §6). The device shows them as "pending" until the server confirms.
5. **IST days, UTC storage.** Days are Asia/Kolkata calendar dates; timestamps are stored in UTC (plan §6; SH §16).
6. **Money is integer paise**, carried as safe integers in JSON (research §9; product rule 4).

## 3. Client storage

The local database is expo-sqlite with SQLCipher enabled through its config plugin; the key lives in the Keychain / Keystore via expo-secure-store (plan §6; research §2). The client schema is a Drizzle schema inside `apps/mobile`, separate from `packages/db`. **Proposed:** one database file per signed-in user ID.

Every user action writes the entry row and its outbox event **in one SQLite transaction**.

**`entries`** (local mirror)

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | UUIDv7 made on the device; server-made entries keep their server ID |
| `type` | TEXT | `expense`, `income`, `investment` from the device; `salary`, `card_bill_payment`, `goal_deposit` arrive from the server and are read-only offline (SH §16) |
| `amount_paise` | INTEGER | ₹1–₹10,00,000 → 100–100,000,000 (SH §10.5) |
| `category` | TEXT | D4 category ID |
| `note` | TEXT | Optional, at most 40 characters (SH §10.5) |
| `income_kind` | TEXT | Income only (contract `IncomeKind`) |
| `entry_date` | TEXT | `YYYY-MM-DD`, an IST calendar date chosen by the user |
| `source` | TEXT | `manual`, `voice`, `text` from the device; `statement`, `system` from the server |
| `occurred_at` | INTEGER | Device clock, UTC milliseconds, when the user saved it |
| `server_version` | INTEGER | Null until the server acknowledges |
| `change_seq` | INTEGER | Server cursor position, null until pulled or acknowledged |
| `deleted` | INTEGER | 1 = tombstone |
| `sync_state` | TEXT | `pending`, `synced`, `rejected` |
| `reject_code` | TEXT | Server code when rejected |

**`outbox`**

| Column | Type | Notes |
|---|---|---|
| `seq` | INTEGER PK AUTOINCREMENT | Send order |
| `event_id` | TEXT | UUIDv7; **also the idempotency key** |
| `entity_id` | TEXT | Entry ID, the marker ID for `day.no_spend`, or the goal ID for `goal.deposit` |
| `op` | TEXT | `entry.create`, `entry.update`, `entry.delete`, `day.no_spend` (§5.1), `goal.deposit` (conflict-log 103; payload `amountPaise`, `depositDate`) |
| `base_version` | INTEGER | Server version the change was made against (null for create) |
| `payload` | TEXT | JSON (see §5) |
| `occurred_at` | INTEGER | Device clock, UTC ms |
| `status` | TEXT | `queued`, `inflight`, `acked`, `rejected`, `stuck` |
| `attempts`, `next_attempt_at`, `last_error`, `acked_at` | | `last_error` holds a code only, never data |

**`sync_meta`**: `user_id`, `pull_cursor`, `sync_epoch`, `last_push_ok_at`, `last_pull_ok_at`. The local schema version is kept by Drizzle's migrator.
**`snapshots`**: one JSON row each for coins, coin history, streak, referrals, tracker profile, current plan, goals, each goal's deposits, and bills, with `fetched_at`. Remote config is cached separately (MMKV), not in this table.

**Storage full.** A change that can't be written is not saved, and the app says so: the form stays as it was, nothing counts as added, and the same tap works once there is space. Several spends from one message are saved all together or not at all. What was saved earlier stays, and so does its place in the queue. A copy of a server answer (`snapshots`) that can't be written is skipped: the screen still shows the answer, and the older copy stays. If the database itself can't be opened, the app tries again each time it comes to the front.

Retention (**Proposed**, not built yet): acknowledged outbox rows are deleted after 7 days (today's "No spend today" state reads its acknowledged row, so keep at least the current day); entries older than the previous cycle are pruned from the device and fetched online when needed.

**Copies of what the server sent** (built). A screen shows its last answer until a new one arrives.

- A copy belongs to one user: after a sign-out, a screen that is still open shows nothing of the last user's.
- A saved copy shows offline from a cold start, even if the database opens after the request has failed. An answer that arrives before the database is open is saved once it is.
- Copies in `snapshots` last through a restart. Every other cached read (Insights, Rewards, You, the monthly read, the check-in) is held in memory only and is gone when the app closes.

## 4. Identifiers and idempotency

- **Entity ID:** UUIDv7 generated on the device (plan §6). Time-ordered IDs keep the server index compact.
- **Event ID = idempotency key:** one UUIDv7 per mutation, reused on every retry of that mutation, never reused for another mutation.
- **Server record:** the server stores each processed event ID with its outcome and returns that stored outcome on a replay (`duplicate`) with no further side effects. **Proposed:** keep these records for at least 90 days (table defined in `data-model.md`; an append-only `entry_events` log would also serve audit and debugging).
- **Online-only money and coin actions** take an `Idempotency-Key` header: freeze purchase, theme purchase, goal deposits and bill paid ([api.md](api.md) rule 8). A deposit queued offline reuses its event ID as that key (§11).

## 5. Event shapes

```json
{
  "eventId": "0193a8f2-7c3e-7d4a-9f1b-2c6e8a0b5d11",
  "op": "entry.create",
  "entityId": "0193a8f2-7c3d-7b2e-8e4f-1a2b3c4d5e6f",
  "occurredAt": "2026-12-05T08:14:03.120Z",
  "payload": {
    "type": "expense",
    "amountPaise": 24000,
    "category": "food",
    "note": "lunch",
    "entryDate": "2026-12-05",
    "source": "text"
  }
}
```

```json
{ "eventId": "0193a8f9-…", "op": "entry.update", "entityId": "0193a8f2-7c3d-…", "baseVersion": 1,
  "occurredAt": "2026-12-05T09:02:11.004Z", "payload": { "amountPaise": 25000 } }
```

```json
{ "eventId": "0193a901-…", "op": "entry.delete", "entityId": "0193a8f2-7c3d-…", "baseVersion": 2,
  "occurredAt": "2026-12-05T09:30:40.500Z" }
```

Validation (server, from `contracts`). Breaking one of these schema rules, or sending an unknown field, fails the whole request with `400 invalid_request`; the phone isolates the event (§11). Per-event `rejected` codes (`SyncRejectCode`) are for the business rules: cross-field checks (`invalid_entry`), the date window, read-only entries, markers, ID conflicts and tracker setup.

| Field | Rule | Source |
|---|---|---|
| `amountPaise` | Safe integer, 100–100,000,000 | SH §10.5; research §9 |
| `category` | One of the eleven D4 IDs (conflict-log 61 added `eating_out`) | D4 |
| `note` | ≤ 40 characters | SH §10.5 |
| `entryDate` | Not in the future (IST); inside the allowed window (§9) | SH §10.5 |
| `source` | `manual`, `voice` or `text` only; the device can never claim `statement` or `system` | — |
| `type` | `expense`, `income` or `investment` from the device | SH §10.4 |

### 5.1 The "No spend today" marker

Conflict-log 33 (owner, 2026-12-06): the user taps "No spend today"; it counts as that day's streak entry and earns the no-spend coins (5, at most 8 a month, SH §13.3). A day with nothing logged earns nothing.

```json
{ "eventId": "0193a90c-…", "op": "day.no_spend", "entityId": "0193a90c-7a11-…",
  "occurredAt": "2026-12-05T15:40:12.000Z", "payload": { "day": "2026-12-05" } }
```

- Same rules as entries: UUIDv7 IDs, `eventId` as the idempotency key, and the clock correction in §9.
- At most one per IST day. The app offers it only while that day has no entry; the server rejects a second marker for the same day with `already_marked`.
- `day` must be today in IST (the corrected `occurredAt`'s IST date). It can't be backdated, so it can't repair a streak (D6).
- **Proposed:** a spend saved later for the same day cancels the marker. The streak day stays credited, but no no-spend coins are paid for that day.

## 6. Push: `POST /entries`

Batch push and cursor pull share the `/entries` resource (plan §6 API surface).

Request:

```json
{
  "deviceId": "6f1c…",
  "clientTime": "2026-12-05T08:20:00.000Z",
  "outboxOldestAgeSec": 412,
  "events": [ "… up to 100 events, oldest first …" ]
}
```

**Proposed** limits: at most 100 events and 256 KB per request; 60 batches a minute per user. 100 new entries take 27 KB without notes and at most 51 KB with the longest ones (40 characters, typed or from voice text).

Server processing:

1. Authenticate. The user is the token's subject; the device must be the session's device (otherwise `403`).
2. For each event, in array order, in its own short transaction holding a per-user lock (`pg_advisory_xact_lock` on the user ID):
   1. Look up the event ID. Seen before → `duplicate` with the stored outcome.
   2. Apply the business rules (§5.1, §8, §9). Failure → `rejected` with a `SyncRejectCode`.
   3. Apply the conflict rules (§8), increase `version`, assign `change_seq` from a database sequence, store the outcome.
3. After the batch, recompute the server-authoritative values the batch touched (streak days, pending coin awards) and return them.

Response (`200` whenever the batch was processed, even if some events were rejected):

```json
{
  "serverTime": "2026-12-05T08:20:00.412Z",
  "results": [
    { "eventId": "…", "status": "applied",   "entity": { "id": "…", "version": 1, "changeSeq": 81234 } },
    { "eventId": "…", "status": "duplicate", "entity": { "id": "…", "version": 1, "changeSeq": 81234 } },
    { "eventId": "…", "status": "rejected",  "code": "cycle_closed" },
    { "eventId": "…", "status": "gone" }
  ],
  "authoritative": { "streak": { "…": "…" }, "coins": { "…": "…" } }
}
```

| Event status | Meaning | Client action |
|---|---|---|
| `applied` | Stored | Mark synced; store `version`, `change_seq` |
| `duplicate` | Already stored earlier | Same as applied |
| `rejected` | Permanently invalid (code given) | Mark the entry `rejected`; show it with "Fix" and "Delete"; never drop it silently |
| `gone` | Entry was deleted on the server | Drop the event; mark the local entry deleted |

| HTTP status | Meaning | Client action |
|---|---|---|
| `400` | Malformed batch (a bug) | Report to Sentry (codes only); isolate the bad event (§11) |
| `401` | Access token expired, or session revoked | Refresh once; if revoked, stop ([auth-sessions §5](auth-sessions.md#5-devices-and-the-one-active-device-rule)) |
| `403` | Device does not match the session | Stop; ask the user to sign in |
| `410` | Sync epoch changed | Full resync and reconcile (§13) |
| `413` | Batch too large | Halve the batch |
| `429`, `503` | Rate limited or overloaded | Wait for `Retry-After` |
| other `5xx`, timeout, network error | Unknown outcome | Retry the same events (idempotent) |

## 7. Pull: `GET /entries?cursor=…&limit=…`

```json
{
  "changes": [
    { "id": "…", "version": 3, "changeSeq": 81240, "deleted": false,
      "type": "salary", "amountPaise": 5000000, "category": null, "entryDate": "2026-12-01", "source": "system" },
    { "id": "…", "version": 2, "changeSeq": 81241, "deleted": true }
  ],
  "nextCursor": "eyJlIjoxLCJzIjo4MTI0MX0",
  "hasMore": false,
  "syncEpoch": 1,
  "windowStart": null
}
```

- **Cursor:** opaque base64url of `{epoch, seq}`. Clients never parse it.
- **No skipped rows.** `change_seq` comes from a database sequence assigned while the per-user lock is held, so for any one user, sequence order equals commit order. Without the lock, a transaction that took a lower number could commit after a reader had already moved past it.
- **First sync** (no cursor, or after a resync): **Proposed** window of entries dated from the start of the previous cycle (today before tracker setup), plus snapshots. Older history is fetched online on demand. Every page of a first sync states the window in `windowStart`, so after a resync the phone re-pushes a lost entry only if it is dated on or after that day (§13). Later pulls carry `windowStart: null` and send every change, whatever its date.
- **Page size:** `limit` default 500, maximum 1,000 (**Proposed**).
- **Server-made changes** arrive this way: salary credits (SH §10.7), statement imports, "bill paid" expenses (SH §11.4).
- **Tombstones** carry only `id`, `version`, `changeSeq`, `deleted: true`. **Proposed:** the server keeps tombstones at least 90 days. A cursor older than that, or from another epoch, gets `410 cursor_expired`, and the client resyncs.
- **When to pull:** after every successful push, when the app comes to the foreground, and every 15 minutes in the foreground (**Proposed**).

## 8. Conflict rules

| Case | Rule | Client outcome |
|---|---|---|
| Create replayed (same event ID) | Idempotent | `duplicate` |
| Create with an entity ID that already exists under a different event | Reject `id_conflict` | Shown as rejected with Fix and Delete. **Proposed, not built:** generate a new ID and queue a fresh create |
| Create rejected while an edit or delete of the same entry waits behind it | The server has no entry for them to change (`invalid_entry`) | The phone queues what the user left as a fresh create (new event ID, first save time), or removes the entry if they deleted it. If that is refused too, it shows the create's own reason |
| Update, `baseVersion` equals server version | Apply | Synced |
| Update, `baseVersion` older than server version | Field-level last-writer-wins in arrival order: fields in the patch overwrite, other fields keep the server value | Synced; replace the local row with the returned entity |
| Update or delete after a server tombstone | Delete wins | `gone` |
| Delete | Tombstone; idempotent | Synced |
| Pull of an entry whose edit was rejected | — | The rejected edit stays on show until the user fixes or deletes it |
| Edit of a server-made entry | **Proposed:** `statement` entries may change category, note and amount (user corrections); `salary` entries are changed only through tracker settings, so edits get `read_only_entry` | Rejected with a fix hint |

Why last-writer-wins is enough: there is one human author and one active device, and server jobs only **create** rows; they never edit entries the user wrote (**Proposed** invariant for WS6, covered by a test).

## 9. Time, days and clocks

**Days.** Entry dates, streak days, no-spend days, cycle boundaries and salary days are Asia/Kolkata dates (UTC+05:30, no daylight saving). Engine functions take `now` and the time zone as inputs, so a phone set to another time zone still computes IST days (plan §6).

**Clock correction (Proposed).** Device clocks can be wrong. Each push carries `clientTime` (the device clock at send). The server computes `skew = serverReceiveTime − clientTime` and stores `occurred_at_corrected = occurredAt + skew`, clamped to the last 35 days and never later than the receive time. This is correct as long as the user did not change the clock between saving and sending.

On the phone, the money card adds the entries saved after the summary it holds. When the phone's clock is more than 2 minutes off (**Proposed**), the summary's times are moved to the phone's clock first, so an entry counts once in ₹ a day and Lifestyle left. An offline copy from a cycle that has ended shows its last amounts with 1 day to salary.

**Entry date window.** SH §10.5 lets the user pick any date in the current cycle; conflict-log 63 (owner, 2026-12-06) also allows the cycle that just closed, for 7 days after its close.

| `entryDate` | Server rule |
|---|---|
| In the future (IST) | Reject `entry_date_in_future` |
| In the current cycle | Accept |
| In the cycle that just closed | **Decided (conflict-log 63):** accept if the event arrives within 7 days of the close, whether the entry was made before the close (offline) or typed afterwards with an earlier date; update that cycle's plan-vs-actual and balance; leave its locked money type and grade unchanged (SH §12.7 locks them on salary day); the monthly read notes "updated with late entries" |
| Older | Reject `cycle_closed`; the app offers to change the date or delete |

**Streak credit (Proposed, product sign-off needed).** A streak counts days on which the user *logged* (SH §10.7) or tapped "No spend today" (§5.1). If credit followed `entryDate`, backdating an entry, which SH §10.5 allows, would repair a broken streak, which D6 forbids ("no repair after a break"). So the logged day is the IST date of `occurred_at_corrected`. If the skew is larger than 10 minutes, or the event arrives more than 48 hours after it was saved, the logged day is the IST date the server received it.

**Balance "since that time" (Proposed interpretation for `engine-spec.md`).** SH §10.7 defines balance as the last balance entered plus credits and income minus expenses "since that time". Entries are compared with `balance_base_at` using `occurred_at_corrected`, not `entryDate` or the receive time. Example: a lunch saved offline at 14:00 and synced at 19:00, after the user typed in a fresh bank balance at 18:00, does not reduce that balance again.

## 10. Server-authoritative values and the "pending" UI

| Value | Shown on the device while unsynced | Replaced when |
|---|---|---|
| Streak | Today's tick as "saved on this phone, syncing" if a local entry or "No spend today" marker exists for today; a streak is never shown as broken while entries for that day are unsynced | `authoritative.streak` in the push response |
| Coins | A separate "+N pending" chip computed with the engine's earn rules and the 200-a-day cap (SH §13.4); never added to the balance | Push response or `GET /coins` |
| Referral | "Pending: your friend needs to finish setup" | Server status |
| Streak freeze, redemptions | Not predicted; online-only | — |

Server side (**Proposed**):

- Streak days for the last 3 IST days are recomputed on every push and in the 01:00 `coins` job.
- The nightly job decides whether a freeze covers a missed day (D6). If a qualifying late entry for that day arrives within the 48-hour window, the freeze is returned and the streak restored.
- Coin awards have a unique key per user, reason and period, so re-runs and replays cannot double-award. Reversals are `reverse` ledger rows; the balance is always computed from the ledger (SH §13.7).
- The client counts mismatches between its prediction and the server value as `sync_prediction_mismatch` (a count only) to find rule drift.

## 11. Retries, backoff and ordering

**When sync runs:** 2 seconds after a new event (debounced), on app foreground, when connectivity returns, every 15 minutes in the foreground, and before logout. The 15 minutes count from app launch. There is no background sync: the operating system may not run it, so sync runs only while the app is open. In the background nothing new starts: no retry, no 15-minute sync, and none when the connection returns; coming back syncs at once.

**One loop at a time.** A mutex allows one sync loop per app; it pushes, then pulls until `hasMore` is false.

**Backoff.** Exponential with full jitter: wait a random time between 0 and `min(5 min, 2 s × 2^attempt)`. `Retry-After` always wins, with two limits: `0` or a time that has passed waits out the back-off, and nothing waits longer than 24 hours (**Proposed**). Reset after a success; a page of a full resync is not one until the whole resync is in. If the phone's clock is put back while it waits, the wait ends. Request timeout 15 s (**Proposed** values), counted until the whole answer has been read, so one that starts and then stalls times out too. The statement upload has 60 s, counted the same way.

When the last request got no answer (network error or timeout), the wait ends early if the connection returns, the phone moves to another kind of network (Wi-Fi to mobile data, which never says offline), the app comes to the foreground or the user logs out, so sync runs within 2 s of being back online ([journeys J12](../product/journeys.md)). A wait the server caused (`Retry-After`, `429`, `5xx`) is never cut short.

**Ordering.** Events leave in `seq` order; the server applies them in array order; events for one entity never overtake each other.

**Compaction** (only events never sent, `attempts = 0`):

| Queued events for one entity | Becomes |
|---|---|
| create + update(s) | one create with the merged payload |
| create + … + delete | nothing (the local row is removed) |
| update + update | one merged update |

Once an event has been sent, it is never changed, because the server may already have applied it.

**Everything else is sent once.** Only sync tries again by itself. Any other request goes when a screen opens, the app comes back or the user asks, and a failure waits for the next of those; a `401` adds one token refresh and one more try. PostHog and Sentry retry to their own servers with their libraries' limits.

**Poison events.** After 5 consecutive `5xx` failures of the same batch, the client splits it in half (keeping per-entity order) until it finds the failing event, marks it `stuck`, reports `sync_stuck` to Sentry with codes only, and carries on with other entities. Later events for the stuck entity wait behind it (**Proposed**). Stuck events are tried again once each time the outbox opens, at app launch or sign-in (`recover()`).

**Answers that settle nothing.** An answer that leaves an event out is an unknown outcome: the event goes again after the back-off, and after 5 in a row it is isolated like a poison event. A second `410` to the same push backs off instead of resyncing again. An answer the phone fails to save (for example, a full disk) is asked for again on the next sync, with the same event IDs.

**Goal deposits** (conflict-log 103). P-Deposit tries the server first; only when it can't be reached does the deposit go to the outbox, with the same idempotency key and its `recordedAt`. Sync sends queued deposits after the entry batch and before the pull, oldest first, one `POST /goals/{id}/deposits` each, with the event ID as the idempotency key and `clientTime` set at send (conflict-log 95). A refused deposit stays on the goal with its reason and Remove. A deposit that gets five `5xx` answers in a row is marked `stuck` like any poison event; later deposits to the same goal wait, and deposits to other goals go on (**Proposed**). When a sent deposit crosses a goal milestone and reached the server within 5 minutes of being saved (by the phone's clock, **Proposed**), the app shows the milestone sheet; a later one is a background deposit and gets N15 instead (CL 95; owner, 2026-12-23). A deposit dated in the cycle that just closed is accepted for 7 days after the close, as entries are (CL 63; owner, 2026-12-23), so one saved before salary day isn't refused when it syncs after it.

**Session problems.** `401` triggers one single-flight token refresh and one retry; requests that get `401` together share that refresh. Only the api's own refusal of the refresh ends the session: a `403` page from a Wi-Fi sign-in or a firewall, a `5xx` or no answer keeps it. A refresh answer that arrives after the user signed out, or after someone else signed in, is dropped. A revoked session stops sync (§12).

## 12. Sessions, logout and shared devices

- Outbox rows belong to one user and are pushed only with that user's token.
- **Voluntary logout:** run a final sync. If events remain, warn: "N changes haven't synced yet. Logging out now removes them from this phone." It says changes, not entries, because goal deposits and "No spend today" marks wait in the outbox too (conflict-log 106, question 12).
- **Forced logout** (the user signed in on another phone, SH §4.4): keep the local database encrypted on this phone. If the same user signs in here again, resume sync; if a different user signs in, delete the previous user's database first (**Proposed**).
- **Any sign-out**, voluntary or forced, also clears the quiz draft (the quiz, P-Quiz1 to P-Quiz5, opens without signing in) and the copies of server data held in memory, so the next person on this phone sees neither.
- **Lost key** (for example the Keychain was not restored to a new phone): the database cannot be opened, so the app deletes it and does a full resync. Unsynced events are lost; this is rare and the copy should say so.
- **The key** is made once, on the first open, and kept in secure storage; it outlives app updates. Two opens at once share the same key.
- **Only an unreadable file is deleted:** one the key doesn't fit, or a damaged one. Any other error on opening (a full disk, a lock, low memory) may pass, so the file and its unsent changes stay, and the next launch tries again.

## 13. Sync epochs and server restores

`sync_epoch` is a number in `app_config`, included in every cursor and pull response (**Proposed**).

After a point-in-time restore or any other server-side rewrite, operators increase the epoch ([database-restore](runbooks/database-restore.md)). Clients then get `410`, do a full resync and **reconcile**:

1. Local `synced` entries dated on or after the full pull's `windowStart` (§7) that the server no longer has are pushed again as creates with their original entity IDs and a new event ID (the server lost those records in the restore, so a new key is as safe as the old one; owner, conflict-log 107). Older ones are outside the window, not lost.
2. Local tombstones that the server still shows as live are pushed again as deletes.
3. Server-made entries come from the server.

The new cursor is saved together with these steps, not page by page. A resync cut short (no network, or the app was closed) therefore gets `410` again and starts over, so step 1 is never skipped.

So devices act as a recovery source for entries made after the restore point.

## 14. Security

- TLS with certificate pinning, like every other call ([security §7](security.md#7-mobile-hardening)).
- The server never accepts derived values from the client (balance, coins, streaks).
- User from the token only; device must match the session.
- Payload size and batch-rate limits (§6). Request and response bodies are never logged ([observability §2](observability.md#2-logging)).

## 15. What we measure

| Signal | Where |
|---|---|
| Events by status and reject code; batches; `410`s | API metrics ([observability §3](observability.md#3-metrics-and-slos)) |
| Oldest outbox age (header `outboxOldestAgeSec`) | API histogram |
| Stuck events, prediction mismatches | Sentry and PostHog counts, no data |
| Pull pages per sync, resyncs | API metrics |

## 16. Failure and fault-injection test plan

**Layers**

| Layer | Tool | What |
|---|---|---|
| Pure rules | Vitest + fast-check | Compaction, field merge, IST day maths, clock correction, backoff schedule, entry-date window |
| Model-based property test | fast-check model-based commands (`fc.commands` with a model runner) | A client model and a server model driven by random sequences of user actions and faults (below), checking the invariants after every run |
| Server integration | Vitest + Testcontainers Postgres 17 | Real migrations; concurrent pushes for one user; cursor completeness under concurrent writers; job-created entries |
| Network faults | **Proposed:** Toxiproxy container between the test client and the api | Latency, resets, timeouts after the server has committed |
| Mobile | Jest + jest-expo + RNTL with a fake transport | Pending, rejected and stuck states; logout warnings |
| End-to-end | Maestro | Airplane mode → add → kill app → relaunch → reconnect → synced (plan §11 flow) |
| Load | k6 | Push batches of 1–20 events inside the 500 requests/s mix ([testing §2.5](testing.md#25-load-k6)) |

**Soak** (built, `apps/mobile/src/core/outbox/soak.test.ts`): random changes while requests fail, answers are lost and the app is killed; then the server, the phone and a plain list of what the user did must agree. 1,000 changes run with the mobile tests. The full run takes about a minute: `SOAK_CHANGES=10000 SOAK_SEED=1 npx jest src/core/outbox/soak.test.ts` in `apps/mobile`. A second one, `soak-same-entry.test.ts`, keeps editing and deleting the newest five entries while they are on their way: 100,000 changes take 6 to 7 minutes and hold up to 120 MB more of JavaScript memory (Node, not a phone).

**Faults the model injects:** request dropped; response dropped after commit; duplicate delivery; batches delayed and reordered; `5xx`, `429` and timeouts; app killed between any two steps; device clock jumps (±1 day) and time-zone changes; access token expiring mid-sync; session revoked with a non-empty outbox; epoch bump.

**Invariants after the network heals and the outbox drains:**

1. Server entries equal client entries (IDs, fields, tombstones).
2. Every event is applied at most once; coin ledger keys are unique.
3. No user change is lost unless it was rejected with a visible reason.
4. Per user, `change_seq` only increases, and paging through the cursor sees every change (duplicates are allowed and harmless).
5. Amounts stay safe integers; totals equal the sum of live entries.

**Scenario checklist** (each is a named test):

| # | Scenario | Expected |
|---|---|---|
| 1 | Response lost after the server committed | Retry returns `duplicate`; one row |
| 2 | App killed between send and acknowledgement | Event resent on launch; one row |
| 3 | Create, edit, delete while offline, never sent | Compacted to nothing; nothing reaches the server |
| 4 | Edit sent, then delete queued offline | Update applied, then tombstone |
| 5 | Update arrives after a server tombstone | `gone`; local entry marked deleted |
| 6 | Two pushes for one user at the same time | Serialised; cursor sees both |
| 7 | Salary-credit job writes while the user pushes | Both present; cursor complete |
| 8 | Device clock a day fast | Corrected `occurredAt`; IST day right |
| 9 | Phone set to another time zone | Entry dates still IST |
| 10 | Offline across salary day; entry dated in the closed cycle | Late-entry rule (§9) |
| 11 | Entry backdated to yesterday after a missed day | No streak repair |
| 12 | Offline for longer than the tombstone horizon | `410`; full resync |
| 13 | Epoch bump after a restore | Reconcile re-pushes missing entries |
| 14 | Access token expires during a batch | One refresh, then success |
| 15 | Session revoked with 3 queued events | Sync stops; events kept for the same user |
| 16 | A different user signs in on the phone | Previous user's database deleted first |
| 17 | 1,000 queued events | Sent in batches of ≤ 100, in order |
| 18 | One event fails validation in a batch of 20 | 19 applied, 1 rejected and shown |
| 19 | Poison event causes `5xx` | Isolated as `stuck`; other entities continue |
| 20 | `429` with `Retry-After` | Waits as told |
| 21 | App upgrade with a local schema migration while the outbox has events | Events survive and send |
| 22 | SQLCipher key missing | Database reset; full resync; user told |
| 23 | Device sends `source: statement` | That event is rejected (`invalid_entry`); the rest of the batch applies (owner, conflict-log 107 G9) |
| 24 | Amount of 0 or above ₹10,00,000 | That event is rejected (`invalid_entry`); the rest of the batch applies (conflict-log 107 G9; the app's own amount check stops it first). A body whose envelope or an event id is broken is still `400` |

**Fault-injection switches** exist only in test builds and when `APP_ENV` is `local` or `test`; the API refuses to start with them enabled anywhere else (**Proposed**).
