# Data map: every personal column in the database

> **Not legal advice.** This is what the code does on `ws9/batch-9` at 80506646 (2026-12-27). Whether each reason and period is enough is for the owner and counsel.

Read from `packages/db/src/schema`: 46 tables, 399 columns. 43 tables hold something about a person, in 259 columns. The rest are IDs and dates we use to keep records straight, listed under each table.

For what the app collects, in plain items with the consent behind each, see [privacy-data-map.md](../qa/privacy-data-map.md). For periods, see [retention.md](retention.md).

## 1. Columns with no retention row

[retention.md](retention.md) §3 has no row for 10 tables, 28 columns. All but two are erased with the account. `fraud_markers` is written at erasure, and `parser_corrections` has no link to a member.

| Table | Columns with personal data | Note |
|---|---|---|
| `balance_updates` | `amount_paise`, `source`, `at` | Kept until the account is erased, by the code |
| `sync_events` | `op`, `status`, `reject_code`, `received_at` | The schema and the api contract say 90 days, and nothing deletes them |
| `no_spend_days` | `day`, `occurred_at_corrected`, `cancelled_at` | Kept until the account is erased, by the code |
| `goal_milestones` | `percent`, `reached_at` | Kept until the account is erased, by the code |
| `bill_occurrences` | `due_date`, `status`, `settled_at` | Kept until the account is erased, by the code |
| `parser_corrections` | `phrase`, `category` | consents.md §4.4 says kept because it is anonymous |
| `streak_days` | `day`, `outcome` | Kept until the account is erased, by the code |
| `fraud_markers` | `kind`, `marker_hmac`, `created_at`, `expires_at` | §7.3 says 12 months. **Nothing deletes them after that**: they stop counting, but the hash stays |
| `insight_impressions` | `surface`, `shown_on`, `insight` | Kept until the account is erased, by the code |
| `user_moments` | `moment`, `seen_at` | Kept until the account is erased, by the code |

### Rows that leave something out

| Table | What the row leaves out |
|---|---|
| `devices` | The row says "attestation" and doesn’t name the App Attest key, its counter or the check time |
| `consents` | The row doesn’t name locale, surface, actor, text hash or request ID |
| `audit_log` | The row says "no personal data by design", but staff type the reason and notes, and nothing stops a name or number going in |
| `staff_users` | `created_by` holds another person’s email and stays after that person’s row is deleted (retention C9) |
| `app_config` | The staff email has no end date (retention C9) |
| `content` | The staff emails have no end date (retention C9) |
| `entries` | The 90-day deletion isn’t built |
| `statements` | The row lists "audit row only" and doesn’t name `pattern`, a summary of the member’s spending |
| `notifications` | The 90-day deletion isn’t built |

Retention rows that use an older table name: `tracker_profile`, `category_map`, `badges` and `themes_owned` are now `tracker_profiles`, `category_remaps`, `user_badges` and `user_themes`.

## 2. Who can see it

| Who | What |
|---|---|
| The member | Their own data, in the app and in the export file. Nobody else’s: an inviter sees counts, never a friend’s name or number |
| Viewer (all staff) | Masked contact details, account dates, consents, phones, coins, referrals, message log, privacy requests and the audit log. **No amounts, notes, goals, bills or quiz answers** |
| Support | The same, and can reveal a number, email or name with a reason. Each reveal is logged, at most 30 an hour |
| Admin | The same, and the staff list and audit CSV |
| Logs | The request, its result and the user ID. Never bodies, numbers, codes, emails, notes or amounts (`apps/api/src/core/logger.ts`). The load balancer logs network addresses. 400 days, in Mumbai |
| Anyone with database access | Everything as stored. Numbers are encrypted and codes are hashed. Names, emails, notes and amounts are not encrypted by us, only by Google’s disk encryption |

The internal score (`assessments.internal`) is never returned to anyone: not the member, not staff, not the export.

## 3. Where it goes

| Service | Gets | When |
|---|---|---|
| Google Cloud (Mumbai; backups in Delhi) | Everything below | Always |
| MSG91 | The number, with a one-time code or the deletion date | Sign-in, export, deletion |
| Meta (WhatsApp) | The number and a one-time code | When the member picks WhatsApp |
| Expo, then Google or Apple | Push token and message text. **The text can hold a bill’s name and due date, or a goal’s name and percent** | Once the app sends a push token. On batch-9 it doesn’t yet |
| Sentry (from the app only) | Error, phone model, OS and app version, user ID after sign-in. Numbers, emails, amounts and tokens are removed first (`apps/mobile/src/core/telemetry/scrub.ts`) | When a build sets its key |
| PostHog (EU) | User ID and events with bands, never exact amounts or typed text (`apps/mobile/src/core/telemetry/events.ts`) | Only with the analytics consent, and when a build sets its key |
| Google Cloud Storage, private bucket | The export file | 7 days after it is ready |
| RevenueCat | User ID | Not while Plus is off |

The api itself sends nothing to Sentry or PostHog, except the request to delete a member’s analytics.

A bank statement’s file, password and transactions are never stored. They are held in memory while the file is read, and only what the member applies is saved.

## 4. Tables with nothing personal

| Table | Why not |
|---|---|
| `webhook_events` | IDs of events from RevenueCat; 90 days (§3.1) |
| `benchmark_versions` | Versions of our reference data (§3.2) |
| `funnel_counters` | Counts by day and step, with no user, phone or network address. The "first-party aggregate tables" row covers it (§3.2) |

## 5. Every table

"Record keeping only" columns are IDs, links between a member’s own rows, and change dates. They are personal only because the row belongs to a member, and are kept as long as the row. "Viewer" means every staff role.

## Accounts and sign-in

### `users`

**Why:** Running the account. **Kept:** §3.1 `users`: life of the account; replaced with random values on erasure.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `id` | Internal user ID | Viewer | Logs; Sentry after sign-in; PostHog and only with consent; support tools as typed | Yes |
| `phone_enc` | Mobile number, encrypted | Viewer sees it masked; support reveals it with a reason, logged | MSG91 for a code or the deletion SMS; Meta when WhatsApp is chosen | Yes, masked |
| `phone_hmac` | Keyed hash of the number | No. Used to search by full number | No | No |
| `name` | Name | Viewer sees initials; support reveals it | No | Yes |
| `email` | Email | Viewer sees it masked; support reveals it | No | Yes |
| `referral_code` | Own invite code | No. Used to search | In the invite link the member shares | Yes |
| `referred_by` | Who invited them | No. Viewer sees the pair as user IDs in the referral queue | No | No |
| `status`, `created_at`, `deleted_at` | Whether and since when they have an account | Viewer (not `deleted_at`) | No | Yes, except `deleted_at` |

Record keeping only: `updated_at`.

### `devices`

**Why:** One active phone, push, fraud checks. **Kept:** §3.1 `devices`: while signed in; 90 days once switched off.

**Gap.** The row says "attestation" and doesn’t name the App Attest key, its counter or the check time.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `install_id` | ID the app makes for this install | No | No. Hashed in rate limits and fraud markers | Yes |
| `platform`, `app_version`, `last_seen_at`, `active` | Phone type, app version, last use | Viewer | No | Yes |
| `model`, `os_version`, `first_seen_at` | Phone model, OS version, first use | No | No | Yes |
| `expo_push_token` | Address for push messages | No | Expo, then Google or Apple | No |
| `attestation`, `attested_at`, `app_attest_key_id`, `app_attest_public_key`, `app_attest_counter` | Result and keys of the device check | No | No. The check itself calls Google or Apple | Yes, except `app_attest_key_id`, `app_attest_public_key`, `app_attest_counter` |

Record keeping only: `id`, `user_id`.

### `sessions`

**Why:** Staying signed in. **Kept:** §3.1 `sessions`: 30 days after expiry.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `token_hash` | Hash of the refresh token | No | No | No |
| `created_at`, `expires_at`, `rotated_at`, `revoked_at`, `revoked_reason` | When they signed in and out, and why | Viewer sees a count of live sessions only | No | No |

Record keeping only: `id`, `family_id`, `user_id`, `device_id`.

### `otp_requests`

**Why:** Checking a one-time code. **Kept:** §3.1 `otp_requests`: 30 days.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `phone_hmac` | Keyed hash of the number | No | No | No |
| `code_hash` | Keyed hash of the code | No | No. The code itself goes to MSG91 or Meta | No |
| `purpose`, `channel`, `attempts`, `created_at`, `expires_at`, `consumed_at` | What the code was for, how it was sent, how it went | No | No | No |
| `install_id`, `ip` | Phone and network it was asked from | No | No | No |

Record keeping only: `id`.

### `otp_lockouts`

**Why:** Locking a number after 3 wrong codes. **Kept:** §3.1 `otp_lockouts`: 1 day after the lock ends.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `phone_hmac` | Keyed hash of the number | No | No | No |
| `locked_until` | When the lock ends | Viewer; support can clear it | No | No |

Record keeping only: `created_at`.

### `rate_limits`

**Why:** Stopping abuse. **Kept:** §3.1 `rate_limits`: 1 day after the window.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `key` | Holds hashes of numbers, network addresses and installs | No | No | No |

Record keeping only: `window_start`, `count`.

## Consent, privacy requests and staff records

### `consents`

**Why:** Proof of consent. **Kept:** §3.1 `consents`: life of the account and 3 years.

**Gap.** The row doesn’t name locale, surface, actor, text hash or request ID.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `type`, `status`, `created_at` | What they agreed to or withdrew, and when | Viewer (latest of each) | No | Yes |
| `document_version`, `locale`, `surface`, `actor`, `app_version` | Which text, language, place and app; who recorded it | No | No | Yes |
| `text_sha256` | Meant for a hash of the text shown. Nothing writes it today | No | No | No |
| `install_id`, `ip` | Phone and network it came from | No | No | Yes |

Record keeping only: `id`, `user_id`, `request_id`.

### `privacy_requests`

**Why:** Doing and proving exports and deletions. **Kept:** §3.1 `privacy_requests`: exports 1 year, deletions 3 years.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `kind`, `status`, `requested_at`, `due_at`, `completed_at`, `download_expires_at` | What was asked, when, and how far it is | Viewer | No | Yes, except `download_expires_at` |
| `download_object` | Name of the export file | No | The file itself is in our private bucket in Mumbai | No |

Record keeping only: `id`, `user_id`.

### `audit_log`

**Why:** Who on our staff did what. **Kept:** §3.1 `audit_log`: 3 years.

**Gap.** The row says "no personal data by design", but staff type the reason and notes, and nothing stops a name or number going in.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `at`, `actor_type`, `actor`, `action`, `target_user_id` | Which staff ID did what to which user ID | Viewer; admins can export it as CSV | No | No |
| `reason`, `details` | Free text typed by staff, and notes on privacy requests | Viewer sees the reason; support sees the notes | No | No |

Record keeping only: `id`.

### `entitlements`

**Why:** Plus status (Plus is off). **Kept:** §3.1 `entitlements`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `plus_active`, `source`, `expires_at` | Whether they have Plus, and from where | No | RevenueCat once Plus is on | Yes |

Record keeping only: `user_id`, `updated_at`.

### `staff_users`

**Why:** Staff sign-in and roles. **Kept:** §3.1 `staff_users`: 3 years after leaving.

**Gap.** `created_by` holds another person’s email and stays after that person’s row is deleted (retention C9).

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `email` | Staff work email | Admin | Google, for sign-in | No |
| `sub` | Google account ID | No | No | No |
| `role`, `active`, `deactivated_at`, `created_at`, `created_by` | Role and dates; who added them, by email | Admin (not `created_by` or `deactivated_at`) | No | No |

Record keeping only: `id`.

### `app_config`

**Why:** App settings. **Kept:** §3.1 `app_config`: kept.

**Gap.** The staff email has no end date (retention C9).

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `published_by`, `reason` | Email of the staff member who published, and why | Viewer | No | No |

Record keeping only: `version`, `flags`, `values`, `min_android_version`, `min_ios_version`, `published_at`.

### `content`

**Why:** Published texts. **Kept:** §3.1 `content`: kept.

**Gap.** The staff emails have no end date (retention C9).

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `updated_by`, `published_by` | Email of the staff member who edited or published | Viewer | No | No |

Record keeping only: `key`, `locale`, `version`, `kind`, `body`, `status`, `updated_at`, `published_at`, `legal_signoff_on`.

## Quiz, plan and tracking

### `financial_profiles`

**Why:** Working out the plan and money level. **Kept:** §3.2 `financial_profiles`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `answers` | Every quiz answer: age, city, salary, other income, spending, cover held, savings, loans | No | PostHog gets the age band, city, salary band and cover held (health, family, term), only with consent | Yes |
| `source`, `created_at`, `version` | Where and when the answers came from | No | No | Yes |

Record keeping only: `id`, `user_id`.

### `assessments`

**Why:** Showing the money level. **Kept:** §3.2 `assessments`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `identity`, `provisional`, `result` | Money level and its explanation | No | PostHog gets the level, only with consent | Yes |
| `internal` | The score behind it | No. The api never returns it to anyone | No | No |
| `trigger`, `created_at` | Why and when it was worked out | No | No | Yes |

Record keeping only: `id`, `user_id`, `profile_id`, `engine_version`, `benchmark_version`.

### `monthly_plans`

**Why:** The month’s plan. **Kept:** §3.2 `monthly_plans`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `essentials_paise`, `emergency_paise`, `lifestyle_paise`, `roll_paise`, `investment_paise`, `deficit_paise`, `emergency_target_paise`, `roll_cap_paise`, `emergency_complete`, `extra_income_paise`, `roll_opening_paise`, `roll_contribution_paise`, `roll_spent_paise`, `roll_closing_paise`, `roll_excess_paise`, `emergency_opening_paise`, `emergency_contribution_paise` | Planned amounts and savings | No | PostHog gets only whether there is a shortfall, with consent | Yes |
| `cycle_start`, `cycle_end`, `status`, `provisional` | Salary month dates | Viewer sees this month’s dates | No | Yes |

Record keeping only: `id`, `user_id`, `assessment_id`, `created_at`, `closed_at`.

### `tracker_profiles`

**Why:** Tracking the balance. **Kept:** §3.2 `tracker_profile` (the old name): life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `salary_day`, `next_salary_day`, `tracking_since`, `set_up_at` | Salary date and when tracking began | Viewer can tell the salary day from the month’s dates | No | Yes |
| `balance_base_paise` | Last balance entered | No | No | Yes |
| `balance_base_at`, `outdated_reason` | When it was entered, and whether it is out of date | Viewer | No | Yes |

Record keeping only: `user_id`, `updated_at`.

### `balance_updates`

**Why:** Knowing when a balance is out of date; coins for keeping it fresh. **Kept:** **None**.

**No retention row.** Kept until the account is erased, by the code.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `amount_paise` | Every balance ever entered | No | No | Yes |
| `source`, `at` | How and when it was entered | No | No | Yes |

Record keeping only: `id`, `user_id`.

### `entries`

**Why:** Spends, income and savings. **Kept:** §3.2 `entries`: life of the account; a deleted entry 90 days.

**Gap.** The 90-day deletion isn’t built.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `amount_paise`, `type`, `category`, `income_kind` | What was spent, earned or saved, and on what | No. Viewer sees how many entries there are | PostHog gets an amount band, type and category, only with consent | Yes |
| `note` | Anything the member typed | No | No | Yes |
| `entry_date`, `occurred_at`, `occurred_at_corrected` | The day and time of the spend | Viewer sees the latest date | No | Yes, except `occurred_at_corrected` |
| `source`, `deleted`, `deleted_at` | How it was added; whether it was deleted | No | No | Yes |
| `goal_id`, `goal_deposit_id`, `bill_id`, `statement_id` | Links to their own goal, bill or statement | No | No | Yes, except `goal_deposit_id` |

Record keeping only: `id`, `user_id`, `received_at`, `version`, `change_seq`, `updated_at`.

### `sync_events`

**Why:** Saving each change from the phone once. **Kept:** **None**.

**No retention row.** The schema and the api contract say 90 days, and nothing deletes them.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `op`, `status`, `reject_code`, `received_at` | What was sent, when, and the result | Viewer sees the last time only | No | No |

Record keeping only: `event_id`, `user_id`, `entity_id`, `entity_version`, `change_seq`.

### `no_spend_days`

**Why:** "No spend today" and streaks. **Kept:** **None**.

**No retention row.** Kept until the account is erased, by the code.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `day`, `occurred_at_corrected`, `cancelled_at` | Days marked, and if undone | No | No | Yes, except `occurred_at_corrected` |

Record keeping only: `id`, `user_id`, `created_at`.

### `category_remaps`

**Why:** The member’s own grouping of spends. **Kept:** §3.2 `category_map` (the old name): life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `category`, `bucket` | Which group a kind of spend counts in | No | PostHog gets the change, only with consent | Yes |

Record keeping only: `user_id`, `updated_at`.

### `goals`

**Why:** Saving goals. **Kept:** §3.2 `goals`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `name` | Goal name the member typed | No | **Expo and Google or Apple**, in the "You’re 50% of the way to…" push | Yes |
| `kind`, `tile`, `target_paise`, `opening_paise`, `target_date`, `status`, `achieved_at`, `deleted_at` | Goal amounts, dates and progress | No | The percent is in the same push | Yes |

Record keeping only: `id`, `user_id`, `created_at`, `updated_at`.

### `goal_deposits`

**Why:** Money put into goals. **Kept:** §3.2 `goal_deposits`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `amount_paise`, `deposit_date`, `level_change` | Each deposit, its day and any level change | No | PostHog gets nothing about the amount | Yes, except `level_change` |

Record keeping only: `id`, `goal_id`, `user_id`, `idempotency_key`, `created_at`.

### `goal_milestones`

**Why:** Celebrating 25, 50, 75 and 100%. **Kept:** **None**.

**No retention row.** Kept until the account is erased, by the code.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `percent`, `reached_at` | Milestones reached | No | The percent, in the push above | Yes |

Record keeping only: `goal_id`.

### `bills`

**Why:** Bill reminders. **Kept:** §3.2 `bills`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `name` | Bill name the member typed | No | **Expo and Google or Apple**, in the reminder push | Yes |
| `amount_paise` | Bill amount | No | No | Yes |
| `due_day`, `repeats_monthly`, `category`, `remind`, `source`, `deleted_at` | When it is due, and its kind | No | The due date, in the reminder push | Yes |

Record keeping only: `id`, `user_id`, `statement_id`, `created_at`, `updated_at`.

### `bill_occurrences`

**Why:** Which bills are paid. **Kept:** **None**.

**No retention row.** Kept until the account is erased, by the code.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `due_date`, `status`, `settled_at` | Each due date, and when it was paid or skipped | No | No | Yes |

Record keeping only: `bill_id`, `entry_id`.

### `statements`

**Why:** Record of each statement upload. **Kept:** §3.2 `statements`: life of the account (no file, no transactions).

**Gap.** The row lists "audit row only" and doesn’t name `pattern`, a summary of the member’s spending.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `bank`, `period_from`, `period_to`, `months_covered`, `transaction_count` | Bank and dates covered | No | No | Yes |
| `pattern` | Summary of spending found in it | No | No | Yes |
| `status`, `failure_code`, `uploaded_at`, `applied_at`, `file_deleted_at`, `data_deleted_at` | What happened to the upload, and when | No | No | Yes |

Record keeping only: `id`, `user_id`, `consent_id`.

### `parser_corrections`

**Why:** Better reading of typed spends. **Kept:** **None**.

**No retention row.** consents.md §4.4 says kept because it is anonymous.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `phrase`, `category` | Words a member typed and the category they chose. Stored with no user ID, and never with a digit or @ in them | No | No | No |

Record keeping only: `id`, `engine_version`, `created_at`.

## Rewards, reads and messages

### `streaks`

**Why:** Streaks. **Kept:** §3.2 `streaks`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `current`, `best`, `last_closed_day` | Days in a row | Viewer (not the last day) | No | Yes, except `last_closed_day` |

Record keeping only: `user_id`, `updated_at`.

### `streak_days`

**Why:** Late entries giving back a freeze. **Kept:** **None**.

**No retention row.** Kept until the account is erased, by the code.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `day`, `outcome` | Whether each day was logged, frozen or missed | No | No | Yes |

Record keeping only: `user_id`, `closed_at`.

### `streak_freezes`

**Why:** Freezes bought. **Kept:** §3.2 `streak_freezes`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `purchased_at`, `used_for_day`, `returned_at` | When a freeze was bought and used | No | No | Yes |

Record keeping only: `id`, `user_id`, `coin_entry_id`.

### `coin_ledger`

**Why:** Coins. **Kept:** §3.2 `coin_ledger`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `type`, `reason`, `coins`, `on`, `expires_on`, `detail` | Coins earned, spent and why | Viewer | No | Yes |
| `actor` | Who gave them: system, member or staff ID | Viewer | No | No |

Record keeping only: `id`, `user_id`, `ref`, `award_key`, `reverses_id`, `idempotency_key`, `created_at`.

### `user_badges`

**Why:** Badges. **Kept:** §3.2 `badges` (the old name): life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `badge`, `earned_at` | Badges earned | No | No | Yes |

Record keeping only: `user_id`, `ref`.

### `user_themes`

**Why:** Card themes. **Kept:** §3.2 `themes_owned` (the old name): life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `theme`, `selected`, `acquired_at` | Themes owned and chosen | No | No | Yes |

Record keeping only: `user_id`, `coin_entry_id`.

### `referrals`

**Why:** Invite rewards and fraud checks. **Kept:** §3.2 `referrals`: life of both accounts.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `referrer_id`, `friend_id` | Who invited whom, as user IDs | Viewer, in the referral queue | No. The inviter sees counts only | Yes |
| `attribution`, `status`, `flags`, `created_at` | How they joined, and any fraud flag | Viewer (not how they joined) | No | Yes, except `flags` |
| `reviewed_by`, `review_reason` | Staff ID and the reason typed | No. The same reason is in the audit log | No | No |

Record keeping only: `id`, `coin_entry_id`, `updated_at`.

### `fraud_markers`

**Why:** No second referral reward for an erased number or phone. **Kept:** §7.3 only: 12 months. No row in §3.

**No retention row.** §7.3 says 12 months. **Nothing deletes them after that**: they stop counting, but the hash stays.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `kind`, `marker_hmac`, `created_at`, `expires_at` | Keyed hash of an erased member’s number or install ID | No | No | No |

Record keeping only: `id`.

### `weekly_checkins`

**Why:** The Sunday check-in. **Kept:** §3.2 `weekly_checkins`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `cards` | What the check-in said, with amounts | No | No | Yes |
| `week_ending`, `first`, `completed_at` | Which week, and when they finished it | No | No | Yes, except `first` |

Record keeping only: `id`, `user_id`, `available_at`, `available_until`, `created_at`.

### `monthly_summaries`

**Why:** The monthly read and report card. **Kept:** §3.2 `monthly_summaries`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `spent_paise`, `income_paise`, `saved_paise`, `roll_carried_paise`, `actuals`, `category_map` | What the month came to | No | No | Yes |
| `money_type`, `money_type_also`, `money_type_proof`, `report_card`, `identity_before`, `identity_after` | Money type, grades and level | No | PostHog gets the type and grade seen, only with consent | Yes, except `money_type_proof` |
| `cycle_start`, `cycle_end`, `days_logged`, `no_spend_days`, `theme`, `updated_with_late_entries` | Dates and habits | No | No | Yes |

Record keeping only: `id`, `user_id`, `late_entries_until`, `created_at`, `updated_at`.

### `notification_prefs`

**Why:** Reminder settings. **Kept:** §3.2 `notification_prefs`: life of the account.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `daily`, `daily_time`, `bills`, `salary_day`, `checkin`, `goals_levels`, `coins_invites` | Which reminders, and at what time | No | PostHog gets a change, only with consent | Yes |

Record keeping only: `user_id`, `updated_at`.

### `notifications`

**Why:** Limits, quiet hours and no repeats. **Kept:** §3.2 `notifications`: 90 days.

**Gap.** The 90-day deletion isn’t built.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `kind`, `channel`, `status`, `scheduled_for`, `sent_at`, `skip_reason`, `created_at` | Which messages were planned or sent. No message text | Viewer | No | Yes, except `created_at` |

Record keeping only: `id`, `user_id`, `dedupe_key`, `variant`.

### `insight_impressions`

**Why:** Not repeating an insight. **Kept:** **None**.

**No retention row.** Kept until the account is erased, by the code.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `surface`, `shown_on`, `insight` | Which insight was shown, and when | No | PostHog gets the insight tapped, only with consent | Yes |

Record keeping only: `user_id`.

### `user_moments`

**Why:** Not repeating a one-time screen. **Kept:** **None**.

**No retention row.** Kept until the account is erased, by the code.

| Columns | What they hold | Staff console | Leaves our servers to | In the member’s export |
|---|---|---|---|---|
| `moment`, `seen_at` | Which one-time screens they have seen | No | No | Yes |

Record keeping only: `user_id`.
