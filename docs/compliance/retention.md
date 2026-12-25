# Retention, deletion and export

> **Not legal advice.** The retention periods below are engineering proposals based on the cited sources. Every period marked **Proposed** needs counsel's sign-off before launch (master plan §8; open question Q5).

Draft 1 · 6 Dec 2026 · Owner: orchestrator. Builders:
- WS2: privacy jobs, platform tables.
- WS6: domain tables.
- WS4: logs, backups, buckets.
- WS3 and WS8: the phone, the Privacy screens.
- WS10: the admin privacy queue.

**Short names:** plan = `docs/plans/master-plan.md` · SH = Shugyo BRD · Act = DPDP Act 2023 · Rules = DPDP Rules 2025 · CERT-In = CERT-In Directions of 28 Apr 2022. Obligations D1–D25 are in [`dpdp.md`](dpdp.md) §5; consent types in [`consents.md`](consents.md) §2.

## 1. Key numbers

| What | Period | Source |
|---|---|---|
| Account deletion | Erased 30 days after the request; cancellable until then (conflict-log 62) | SH §14.2; plan §3 G; contract `DeletionRequest.scheduledFor` |
| Data export | Ready within 72 hours, downloadable for 7 days (**Proposed**) | SH §14.2; `prd-v1.md` §10.6 |
| Statement PDF | Never stored: in memory for the length of one parse | SH §11.6; `docs/engineering/statement-parser.md` |
| OTP records | 30 days (**Proposed**) | `docs/engineering/auth-sessions.md` §9 |
| Application and audit logs | 400 days, in India | WS4 `modules/logging`; Rule 8(3) (at least 1 year); CERT-In (180 days in India) |
| Database backups | 30 daily backups (`asia-south2`) + 7 days of point-in-time recovery | WS4 `modules/cloudsql-postgres` |
| Consent records | Life of the account + 3 years (**Proposed**) | `consents.md` §6; Act s.6(10) |
| Referral fraud markers | 12 months after deletion (**Proposed**) | `dpdp.md` L8; journeys J9 |
| PostHog events | 12 months (**Proposed**) | `docs/product/events.md` §3 |

## 2. Principles

1. **Keep only while the purpose lasts.** Personal data goes when the account is deleted, when the user withdraws the consent it depends on, or when its purpose is over, whichever comes first (Act s.8(7)).
2. **The law can override erasure, but only for what it names.** Rule 8(3) requires keeping "logs" of processing and the related personal data for at least 1 year (summarised from secondary sources; *not verified against the gazette text*). CERT-In requires 180 days of ICT system logs kept in India.
   - **Our reading (Proposed, `dpdp.md` L6):** account data is erased on day 30 after the request. Only logs, the consent ledger, the audit log and the deletion record are kept for their stated periods.
   - Those kept records hold no financial answers or entries.
3. **Pseudonymise what must stay.** Kept records point to a user UUID, never to a phone number, name or email.
4. **Processors erase too.** Deletion reaches every processor that holds the user's data (Act s.8(7)(b); `dpdp.md` §7). Where a processor can't delete on request, its retention period is stated here.
5. **Backups age out.** We don't edit backups. They expire on schedule, and a restore re-applies later deletions (§6).
6. **Every period is config.** Periods live in `app_config` values (for example `export.download_days`, `deletion.erase_days`; `prd-v1.md` config table) or in Terraform. Code doesn't hard-code them.

## 3. Database inventory

### 3.1 Platform tables (schema v0, migration `0000_platform`)

Columns are in `docs/engineering/data-model.md`. "On deletion" is what the erasure run does (§7.3).

| Table | Personal data | Retention while active | On deletion | Basis |
|---|---|---|---|---|
| `users` | `phone_enc`, `phone_hmac`, `name`, `email`, `referral_code`, `referred_by` | Life of the account | **Pseudonymised tombstone** (§7.3): name and email set to null; phone fields and referral code replaced with random values; `status = deleted`, `deleted_at` set. Row kept as the anchor for consents and audit (C1) | Consent (`terms_privacy`) |
| `consents` | Type, status, document version, install ID, app version, IP | Life of the account | Kept for 3 years after deletion (**Proposed**), then deleted | Proving consent, Act s.6(10) (**Proposed**) |
| `devices` | Install ID, model, OS, app version, Expo push token, attestation | While signed in. Rows switched off (`active = false`) are deleted, with their sessions, 90 days after `last_seen_at` (**Proposed**). "Inactive" means switched off: an active device is kept however long it is unseen (owner, conflict-log 107) | Deleted | Consent (`terms_privacy`); security |
| `sessions` | Hashed refresh tokens, device link | Expired or revoked rows deleted 30 days after expiry (**Proposed**) | Deleted | Security |
| `otp_requests` | `phone_hmac`, code hash, install ID, IP | 30 days (**Proposed**; `auth-sessions.md` §9) | Not linked to a user ID; ages out on schedule | Security; the user's own request |
| `otp_lockouts` | `phone_hmac` | Deleted 1 day after `locked_until` (**Proposed**) | Ages out | Security |
| `rate_limits` | Keys built from `phone_hmac`, IP, install ID | Deleted 1 day after the window ends (**Proposed**) | Ages out | Security |
| `privacy_requests` | User UUID, kind, status, times, download object | Export rows: 1 year (**Proposed**). Deletion rows: 3 years (**Proposed**) as proof the request was honoured | Kept for those periods (no foreign key) | Legal obligation (Act s.8(7), s.12) |
| `entitlements` | Plus status per user (inert while Plus is off, C5) | Life of the account | Deleted. RevenueCat customer deleted (§7.4) | Contract (Plus) |
| `audit_log` | No personal data by design; `target_user_id` is a UUID | 3 years (**Proposed**; at least 1 year under Rule 8(3)) | Kept; the UUID points to the tombstone | Rule 8(3); security |
| `staff_users` | Staff work email, role | While employed. Deactivated on leaving; deleted 3 years after, so audit entries can still name the actor (**Proposed**) | — | Employment; security |
| `app_config`, `content` | None. `published_by` / `updated_by` hold staff identifiers | Kept | — | — |
| `webhook_events` | Provider event IDs only | 90 days (**Proposed**) | — | Idempotency |

### 3.2 Domain tables (schema pass 2, master plan §6)

Defaults until pass 2 defines the columns. WS6 confirms each when the table is built.

| Table | Retention while active | On deletion |
|---|---|---|
| `financial_profiles`, `assessments`, `monthly_plans` | Life of the account (history powers "Your month" and level changes) | Deleted. The internal score goes with its assessment row |
| `tracker_profile`, `entries`, `category_map`, `goals`, `goal_deposits`, `bills` | Life of the account. A user-deleted entry is soft-deleted for sync, then purged after 90 days (**Proposed**, `offline-sync.md` tombstones) | Deleted |
| `statements` | Audit row only: bank, months covered, transaction count, `file_deleted_at`, consent ID (SH §16; `consents.md` §6). No file and no raw transactions | Deleted |
| `streaks`, `streak_freezes`, `coin_ledger`, `badges`, `themes_owned` | Life of the account | Deleted. Coins are forfeited; they have no cash value (plan rule 7) |
| `referrals` | Life of both accounts | The row stays and keeps pointing at the deleted side's pseudonymised `users` row, which holds no personal data (§7.3), so the other side's history (monthly cap, Squad Builder count) stays whole. Only `coin_entry_id` is nulled when it pointed at the erased user's coins. The inviter keeps coins already earned. Fraud markers kept 12 months (§7.3). Owner, 2026-12-14 (WS-2 C4) |
| `weekly_checkins`, `monthly_summaries` | Life of the account | Deleted |
| `notifications`, `notification_prefs` | Sent-notification log: 90 days (**Proposed**). Preferences: life of the account | Deleted |
| `benchmark_versions` | Not personal data | Kept |
| First-party aggregate tables (`events.md` §6) | Counts by day and band only | Not personal data; kept |

## 4. Outside the database

| Store | What | Where | Retention | Deletion method | Source |
|---|---|---|---|---|---|
| Statement PDF and password | The uploaded file | statement-parser memory (`asia-south1`) | One parse, about 1 second; never written to disk, bucket or log | Process memory freed; child process exits | `statement-parser.md` §"Memory only" |
| Application logs | Request lines, user UUID, route template, status; never bodies, phone numbers, OTPs or tokens | Cloud Logging bucket, `asia-south1` | 400 days | Bucket retention | WS4 `modules/logging`; `observability.md` §2.6 |
| Admin Activity and System Event audit logs | GCP control-plane actions | Google's `_Required` bucket | 400 days (fixed by Google) | Google | `observability.md` §2.6 |
| Load balancer and Cloud Armor logs | IP, path, status, rule matched | Same India bucket | 400 days | Bucket retention | WS4 |
| Sentry | Scrubbed errors with the internal user UUID only | Sentry (outside India) | Plan default. **Not verified:** confirm the Team plan's event retention when the account is created | Ages out. User-level deletion isn't practical; the UUID alone doesn't identify a person | `observability.md` §5 |
| PostHog | Events of users who allowed analytics | PostHog Cloud EU | 12 months (**Proposed**) | Person-and-events deletion on withdrawal and on account deletion (§7.4) | `events.md` §3 |
| MSG91 | Phone number, message template, delivery report | MSG91 (India) | **Not verified:** vendor's retention and any DLT record-keeping rule. Ask MSG91 at contract time | Vendor contract | `accounts-checklist.md` item 10 |
| Meta (WhatsApp OTP and support chats) | Phone number, messages | Meta | **Not verified:** Meta's retention. Support chats in our inbox tool: 1 year after the last message (**Proposed**) | Support deletes the chat thread on account deletion | `accounts-checklist.md` item 11 |
| Expo push service | Push token, notification payload (no balance or salary, plan §4) | Expo (US) | **Not verified:** Expo's receipt retention | Token removed from `devices` on logout and deletion | ADR 0010 |
| Data export files | The user's export | Private Cloud Storage bucket, `asia-south1` (**Proposed**; not in WS4's Terraform yet, C6) | 7 days after ready (**Proposed**) | Bucket lifecycle rule, plus the job deletes on expiry | `prd-v1.md` §10.6 |
| Support phone calls | Caller number, call notes | Telephony provider | Calls not recorded (**Proposed**). Notes in the admin privacy/support queue follow `audit_log` | — | D12 |
| The phone | Local database, tokens, quiz draft | User's device | §10 | §10 | `offline-sync.md` §3, §12 |

## 5. Statement files and derived data

**The file.**
1. The app reads the PDF with the system document picker and uploads it over TLS. The app stores no copy (`prd-v1.md` R8).
2. The api passes it to statement-parser, which reads it **in memory only**. No temporary file is created: Starlette's spooling is avoided, and a test fails if a temporary file appears. The parse runs in a short-lived child process with no files (`statement-parser.md`).
3. The password, if any, is used once and never logged or kept (`consents.md` §4.5).
4. The api records `statements.file_deleted_at` when the parse returns. With nothing written, this records the moment the file left memory (SH §16).

**Derived data.**
- **Decided (owner, 2026-12-12; conflict log 47):** the parser's response is held only for the review screen. The api then saves only what the user applies (salary, salary day, bills, today's balance, and this cycle's spends if ticked) and the pattern summary. Past transactions are never stored.

**Withdrawal for one statement.** "Delete data from this statement" (P-Privacy) deletes the bills and entries that upload created. The `statements` audit row stays until account deletion (`consents.md` §7).

**Queue caution.** A Cloud Tasks payload is stored by Google until the task runs, so putting the PDF in a task would break "never stored". WS4 has dropped the `statement-parse` queue and the api calls the parser directly in one request (commit 96c7fc5 on `ws4/infra`; lands on `main` with WS4's PR) (C5).

## 6. Backups and point-in-time recovery

| Item | Setting | Source |
|---|---|---|
| Daily backups | 30 kept, stored in `asia-south2` | WS4 `retained_backups = 30` |
| Point-in-time recovery | 7 days of transaction logs | WS4 `transaction_log_retention_days = 7` |
| Encryption | Google default encryption at rest | `security.md` §6 |

- **Effect on erasure.** A deleted user's data can remain inside backups for up to 30 days after erasure. Backups are never restored to serve users except in disaster recovery. The Privacy Policy should say so (**Proposed** wording: "Deleted data may stay in encrypted backups for up to 30 more days before it is overwritten").
- **Restores re-apply deletions.** The erasure run writes a log entry `privacy_deletion_completed` with the user UUID and time (`runbooks/database-restore.md` §6). After any restore, operators replay every such entry newer than the restore point before reopening traffic. Logs are kept 400 days, so they cover every backup.
- **Exports in backups.** Export files live in Cloud Storage, not the database, so backups don't hold them.

## 7. Account deletion

### 7.1 Routes

| Route | How |
|---|---|
| App | You → Privacy & consents → Delete my account (P-Delete) → fresh OTP → confirm (`prd-v1.md` §10.7; journeys J13) |
| Web | `paisaroll.com/delete-account` (W-01) → phone → OTP → confirm. Google Play requires a web route ([`website-setup.md`](../infra/website-setup.md) §5; [`store-policies.md`](store-policies.md) §5) |
| Withdrawing `terms_privacy` or `account_updates` | Leads to P-Delete (`consents.md` §4.9) |
| Under-18 found on an existing account | Starts automatically (`consents.md` §9; `prd-v1.md` §4.10 rule 12) |
| Support request | A verified user asks by phone or WhatsApp. Support opens the request in the admin privacy queue; it's recorded with the staff actor (`consents.md` §6) |

API: `POST /privacy/delete` with `OtpProof`; returns `DeletionRequest {status: scheduled, scheduledFor}` (`packages/contracts/src/routes/privacy.ts`). The web page calls `POST /web/privacy/delete/otp` and `POST /web/privacy/delete`; the api answers CORS for them only from `https://paisaroll.com`.

### 7.2 Day 0: on request

1. Create a `privacy_requests` row: kind `delete`, status `scheduled`, `due_at` = `scheduledFor`.
2. Set `users.status = deletion_scheduled`.
3. Revoke every session and clear the push token. The app wipes its local database and returns to P-Welcome with a banner giving the deletion date (journeys J13; copy in §7.5).
4. Send N05 by SMS: "Your data will be erased by {date}" (`notifications.md` N05).
5. Stop all jobs for this user: reminders, coins, salary credit, nudges.

### 7.3 The erasure run

The `privacy-requests` job runs hourly (WS4, **Proposed**). It picks up deletion requests whose `due_at` has passed, in one transaction per user:

| Data | Action |
|---|---|
| `users` | Pseudonymise:<br>- `name`, `email` → null<br>- `phone_enc` → ciphertext of a random value<br>- `phone_hmac` → HMAC of a random UUID, which frees the number for a new sign-up (`prd-v1.md` PQ-51)<br>- `referral_code` → random<br>- `status = deleted`, `deleted_at = now()` |
| Domain tables (§3.2) | Delete every row for the user, except the referral handling in §3.2 |
| `devices`, `sessions`, `entitlements` | Delete |
| Fraud markers | Before the phone HMAC is replaced, write its old value and the user's install IDs to a fraud-marker store, kept 12 months (**Proposed**; `dpdp.md` L8; journeys J9). Referral checks read it, so a re-registered number earns no referral reward. The store is `fraud_markers`; the hourly `privacy-requests` job deletes each row when its 12 months are up (`purgeFraudMarkers`) |
| `consents`, `audit_log`, `privacy_requests` | Keep for their periods (§3.1) |
| Processors | §7.4 |
| Evidence | Log `privacy_deletion_completed`; set the request to `completed`; count `deletion_completed` in first-party aggregates (`events.md`) |

If any step fails, the run exits non-zero and the job retries next hour. After 3 failed runs in a row, Cloud Monitoring emails the alert addresses (`job_failure_alerts` in `infra/terraform/envs/*/main.tf`; approved by the orchestrator, 2026-12-24). It counts runs, not accounts, and a failed data export fails the run too; the logs name the request (`privacy_deletion_failed`). The admin privacy queue shows the timer against the 30-day limit (`prd-v1.md` §13.5, admin A-05).

### 7.4 Processor deletion

| Processor | Action at erasure |
|---|---|
| PostHog | Delete the person, their events and recordings: `POST /api/projects/<project>/persons/bulk_delete/` with `distinct_ids: [<user id>]`, `delete_events` and `delete_recordings` (PostHog persons API, read 2026-12-24; a personal API key with `person:write`; deletion is queued and runs in the background). The `privacy-requests` job calls it inside each account's erasure, so a failure retries the whole account next hour (`core/analytics-eraser.ts`, CL 107 E38). Off until `POSTHOG_PERSONAL_API_KEY` and `POSTHOG_PROJECT_ID` are set |
| RevenueCat | Delete the customer through its API (inert while Plus is off) |
| Expo / FCM / APNs | Token already removed at day 0; nothing further we can call |
| Sentry | No call. Events age out (§4) |
| MSG91, Meta | No API for deleting delivery logs (**not verified**). Covered by the vendor contract. Support deletes the WhatsApp support thread |

### 7.5 The 30-day cancel window (owner decision)

Owner decision, conflict log row 62; counsel confirms the wording. Account deletion is a **cancellable 30-day wait**:

1. **Day 0.** The account is switched off and signed out at once (§7.2).
2. **Days 0–30.**
   - Signing in with an OTP on that number offers **Keep my account**, which cancels the deletion (`POST /privacy/delete/cancel`), and **Continue deleting**, which signs out again.
   - **Decided (owner, 2026-12-10, conflict log 76):** while the account is `deletion_scheduled`, the session that sign-in creates may call only `/privacy/delete/cancel`, `/auth/logout` and `GET /me`. Every other secured route refuses with 403 and the code `deletion_scheduled`.
3. **Day 30.** Everything in §7.3 is erased. **Only then** can the same number open a new account, because `phone_hmac` stays unique until erasure.

**Timing.**
- **Proposed:** `scheduledFor` = 00:00 IST on day 30. The hourly run then finishes on day 30, inside the 30-day promise (SH §14.2), never on day 31.
- Built by WS2; the contract's `DeletionRequest.scheduledFor` now says "00:00 IST on day 30" (contracts pass 3).

**Copy that follows from the decision.** Day-0 messages must say the account **will be** deleted on a date, not that it **has been**:
- the P-Welcome banner: journeys J13 now says "Your account will be deleted on {date}. Sign in before then to keep it." and `prd-v1.md` §5 P-Welcome follows it;
- N05;
- the web page (`website-setup.md` §5).

Product updates the banner (C7).

## 8. Data export

| Step | Rule | Source |
|---|---|---|
| Request | P-Export → fresh OTP → `POST /privacy/export` → `202` with `readyBy` = request + 72 hours | contract `privacy.ts`; SH §14.2 |
| One at a time | A second request while one is open shows its status (**Proposed**) | `prd-v1.md` PQ-50 |
| Build | The `privacy-requests` job (hourly, through the `exports` queue). One JSON file, `paisaroll-data.json` (every field below), in the private `exports` bucket (owner's Q2 ruling, 2026-12-10) | WS4 queues; `prd-v1.md` §10.6; ADR 0202 |
| Contents | Profile (name, masked phone, email), quiz answers, identity names and plans over time, the assessment explained in words, entries, goals and deposits, bills, coin ledger, streaks, badges, referral status (no friend details), notification preferences, consent history (`consents.md` §6), statement audit rows | journeys J14; `dpdp.md` D17 |
| Never included | The internal score, weights, thresholds or plank counts (product rule 1). Whether a score is "personal data" the user may request is `dpdp.md` L7, counsel to confirm. Also left out (**Proposed**): sign-in session records (`sessions`), sync receipts (`sync_events`) and the audit log (`audit_log`), each with its reason written in the file; and `monthly_summaries.money_type_proof`. Every other table or column left out is listed with its reason in `apps/api/test/unit/export-complete.test.ts`, which fails when a new one has no decision (**Proposed**). `export-values.test.ts` proves that each value read reaches the file | `prd-v1.md` R1; ADR 0202 |
| Delivery | N04 push → **Download** in the app through a short-lived signed URL (`downloadUrl`). Not by email (`prd-v1.md` P12). The link requires the signed-in user. Each `GET /privacy/export/{id}` makes a fresh link that lasts 15 minutes (**Proposed**), never past the file's expiry. A download doesn't end the file: it can be taken again until then. Anyone holding a link can use it until it runs out, signed in or not, so it is never logged or stored (`export-links.test.ts`) | `notifications.md` N04; ADR 0202 |
| Expiry | File deleted 7 days after ready (**Proposed**). Request status `expired` | `prd-v1.md` config `export.download_days` |

## 9. OTP records, audit logs and application logs

- **OTP records.**
  - `otp_requests` stores only a keyed hash of the code (`HMAC-SHA-256` with `otp-hmac-key`, **Proposed**; `auth-sessions.md` §2.1), the phone HMAC, purpose, channel, attempts and times.
  - Rows go after 30 days (**Proposed**). That's long enough to investigate SMS-pumping or takeover reports, and short enough to hold little.
  - A daily purge job does it (WS2).
- **Audit log.**
  - `audit_log` records every staff write and reveal, and system actions. It holds no personal data (`data-model.md`).
  - Kept 3 years (**Proposed**; at least 1 year under Rule 8(3)).
  - Read-only to everyone. Purged only by a job that deletes rows older than the period.
- **Application and infrastructure logs.**
  - 400 days in the `asia-south1` bucket. This covers Rule 8(3) (1 year) and CERT-In (180 days in India) with margin (`observability.md` §2.6).
  - Logs never contain bodies, phone numbers, OTPs, tokens, amounts or statement contents (`observability.md` §2.3).
  - A deleted user's UUID stays in old log lines until they age out. That is the "logs" retention Rule 8(3) asks for (`dpdp.md` L6).
- **Admin Activity audit logs in India.**
  - They are in India only if a Google Cloud organisation sets India as the default storage location before projects are created (`observability.md` §2.6; Q12).
  - Without an organisation, they stay global. Counsel should confirm whether that meets CERT-In's "in India" rule.

## 10. On the phone

| Item | Storage | Rule | Source |
|---|---|---|---|
| Quiz draft before sign-up | Encrypted local storage | Cleared when the account is created; expires after 30 days (**Proposed**). A retake while signed in puts the saved answers in the same place, so it is also cleared whenever a signed-in session ends | `prd-v1.md` §4 |
| Copies of server data in memory (profile, insights, past months, what a statement showed) | Memory only | Cleared whenever a signed-in session ends | `apps/mobile/src/features/forget-user.ts` |
| A statement PDF picked for upload | A copy in the app's cache, not encrypted | Deleted once it has been read, when the upload screen closes (until then a refused one can be sent again), when a session ends and at the next launch | `apps/mobile/src/features/statements/data/picked-copies.ts` |
| Last visit to Home (coins, streak, ids still syncing) | App storage, not encrypted | Cleared whenever a signed-in session ends | `apps/mobile/src/features/forget-user.ts` |
| Member id, "shown once" flags, the last export's id, the analytics answer | App storage, not encrypted; no personal data or money | Kept at sign-out, so the same member isn't asked twice; cleared when the account is deleted | `apps/mobile/src/features/forget-user.ts` |
| Local database (entries, plan, goals) | expo-sqlite with SQLCipher; key in Keystore / Keychain via expo-secure-store | Kept while signed in | `offline-sync.md` §3; `security.md` §7 |
| Tokens | Keystore / Keychain | Deleted on logout | `auth-sessions.md` §7 |
| Voluntary logout | — | Final sync, warning for unsynced entries, then local data cleared. Consent state is unchanged (`consents.md` §8) | `offline-sync.md` §12 |
| Forced logout (sign-in on another phone) | — | Local database stays encrypted. If another user signs in, it's deleted first | `offline-sync.md` §12 |
| Account deletion | — | Local database and tokens wiped at day 0 | journeys J13 |
| Device backups | — | **Proposed:** exclude the database and secure storage from Android Auto Backup; Keychain items this-device-only (`security.md` §7). WS3 confirms the exact settings | `security.md` §7 |
| Uninstall | — | The OS removes app data. Server data stays until the user deletes the account; uninstalling is not deletion. The Privacy Policy and FAQ say so | — |

Every item the app stores, with what is left after each way a session ends, is in `apps/mobile/src/features/storage-clear-matrix.test.tsx`; a new one fails it until it has a row.

## 11. Inactive accounts and support data

- **Inactive accounts.**
  - The Rules set an erase-after-inactivity duty with a 48-hour warning, but only for listed classes: large e-commerce, online gaming and social media platforms (Third Schedule, per secondary sources; *not verified*). We don't believe PaisaRoll is in a listed class at launch (`dpdp.md` §9).
  - **Proposed:** no automatic deletion in V1.
  - Revisit if counsel disagrees or the purpose ends (for example, an account inactive for 3 years).
- **Support data.**
  - WhatsApp chats and call notes: 1 year after the last contact (**Proposed**), and deleted earlier on account deletion (§7.4).
  - Grievance records: 3 years (**Proposed**), to show complaints were handled (Act s.13; `dpdp.md` D16).

## 12. Tests (definition of done)

| Test | Type | Owner |
|---|---|---|
| Erasure run: after it, no row in any domain table refers to the user; `users` has null name and email and random phone fields; `consents` and `audit_log` rows remain | Integration (Testcontainers) | WS2 / WS6 |
| A new sign-up with the deleted number succeeds after erasure and is refused a referral reward | Integration | WS2 |
| Erasure completes on day 30 after the request, even after one failed run of the hourly job | Integration with a fake clock | WS2 |
| During the 30 days no job changes the account's data or sends anything but N05; cancelling on day 29 leaves it as it was. After the erasure only `users` (pseudonymised), `consents`, `audit_log` and `privacy_requests` name the account, and each goes on its date. **Built** (`deletion-timeline.test.ts`) | Integration with a fake clock | WS2 / WS6 |
| Export excludes every score-like field (same walker as the API contract test) and includes the consent history | Contract test | WS2 |
| Export file is unreachable after 7 days; the bucket lifecycle rule exists | Integration; Terraform check | WS2 / WS4 |
| statement-parser leaves no temporary file; logs contain no file name, amount or password | Existing parser tests | WS5 |
| Purge jobs remove `otp_requests` older than 30 days and expired `sessions`, `otp_lockouts` and `rate_limits` rows. **Built** in the hourly `privacy-requests` job (`modules/privacy/purge.ts`; `retention-purge.test.ts`) | Integration | WS2 |
| The same job removes the rows §3.1 keeps past their use: devices switched off and unseen for 90 days, `webhook_events` after 90 days, export requests after 1 year and deletion requests after 3 years, `audit_log` rows after 3 years, and a deleted account's consents 3 years after the deletion (a year is 365 days). **Built** (`purgeKeptRecords`; `retention-records.test.ts`). Also `staff_users` 3 years after `deactivated_at`, which A-11's switch-off sets (`purgeLeftStaff`; `staff-deactivated-at.test.ts`); staff switched off before migration 0005 count from that migration. Not yet: the domain tables of §3.2 | Integration | WS2 |
| Restore drill replays `privacy_deletion_completed` entries | Drill | WS4 |
| The log bucket has 400-day retention in `asia-south1` | Terraform check | WS4 |

## 13. Conflicts and open questions

| # | Item | Proposal | Who decides |
|---|---|---|---|
| C1 | Schema v0 cascades `consents` (and `devices`, `sessions`, `entitlements`) when a `users` row is deleted. Consent records must outlive the account | Keep a pseudonymised `users` tombstone (§7.3) | Orchestrator (`consents.md` §12 C6) |
| C2 | Referral fraud markers after deletion | Built: `fraud_markers` holds the two keyed hashes and `expires_at`, and is purged when it passes (`deletion-timeline.test.ts`). Still open: whether counsel accepts keeping them | Counsel (`dpdp.md` L8) |
| C3 | Cancel window decided (conflict log row 62); the restricted session is decided (conflict log 76, §7.5). Still open: `scheduledFor` timing | `scheduledFor` = 00:00 IST on day 30 | WS2; orchestrator |
| C4 | Storing raw statement transactions (SH §11.6) vs storing only what the user applies | **Decided** (owner, 2026-12-12; conflict log 47): only applied items and the pattern summary, with an optional current-cycle import (§5) | — |
| C5 | `statement-parse` queue could store the PDF in a task payload | Direct api → parser request | Fixed on `ws4/infra` (96c7fc5, queue dropped); lands with WS4's PR |
| C6 | No exports bucket in WS4's Terraform | Private bucket in `asia-south1`, uniform access, 7-day lifecycle delete | WS4 |
| C7 | journeys J13 and `prd-v1.md` §10.7 said "no restore" and "Your account has been deleted" | Done: updated to the row 62 decision on 2026-12-06 | Orchestrator (product docs) |
| C8 | Deleting a switched-off device after 90 days (§3.1) also deletes the only record that the phone had an account. Checked on 2026-12-24: with the same install, a new number that passes attestation is refused a referral reward 1 day after sign-out and earns one after 91 days. Erased accounts don't have this gap, because of their fraud markers (§7.3) | **Proposed:** when the purge deletes a device, write the same keyed install marker, kept 12 months | Owner; counsel (`dpdp.md` L8) |
| C9 | `staff_users` rows go 3 years after leaving, but the work email also stays in `staff_users.created_by`, `app_config.published_by`, `content.updated_by` and `content.published_by`, which are kept | **Proposed:** the staff purge replaces that email with the staff ID in those columns | Owner; counsel |
| C10 | §9 says the audit log is read-only to everyone. That holds in the api and the admin console, not in the database: every service uses the same database user | A separate database user for the purge job ([security.md](../engineering/security.md) §8.1, A6) | Orchestrator, WS4 |
| C11 | Changing number leaves no record of the old one, so it looks new. Checked on 2026-12-25: a member who moves their account to a second number, then signs up again with the first one on another phone and with their own code, is paid for the invite. Erased accounts don't have this gap (§7.3) | **Proposed:** a number change writes the same keyed marker for the old number, kept 12 months (built on `proposal/referral-number-change`) | Owner; counsel (`dpdp.md` L8) |
| Q-a | Consent records 3 years, audit 3 years, deletion records 3 years | Confirm or shorten | Counsel |
| Q-b | Vendor retention for MSG91, Meta, Expo, Sentry | Ask at contract time; record here | Teammate (accounts checklist) |
| Q-c | Admin Activity audit logs outside India without an organisation | Create a Workspace organisation (Q12) | Owner; counsel |

## 14. Sources

- Contracts and schema v0: `packages/contracts/src/routes/privacy.ts`, `account.ts`; `packages/db/src/schema/platform.ts`; `docs/engineering/data-model.md`, `api.md`.
- Engineering: `docs/engineering/auth-sessions.md` §2.1, §7, §9; `security.md` §6–7; `observability.md` §2.3, §2.6, §5–6; `offline-sync.md` §3, §12–13; `statement-parser.md`; `runbooks/database-restore.md` §6; ADR 0010.
- Product: `docs/product/prd-v1.md` §4, §10.5–10.7, config table, PQ-50/51; `journeys.md` J9, J13, J14; `notifications.md` N04, N05; `events.md` §3, §6.
- Infra: WS4 `infra/terraform/modules/logging` (400 days), `modules/cloudsql-postgres` (30 backups in `asia-south2`, 7-day PITR), `envs/prod/main.tf` (queues, `privacy-requests` hourly).
- SH §11.5–11.6, §14.2, §16, §18.1–18.2. plan §3 G, §6, §8.
- DPDP Rule 8 and CERT-In summaries: as cited in `dpdp.md` §13.
