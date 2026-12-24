# Privacy data map

> **Status:** DRAFT 1, 2026-12-15, for business and legal review · Owner: WS9 · **Not legal advice.**
> **What it is:** every piece of personal data the app and the api collect, why, under which consent, where it's stored, how long it's kept and who processes it. It is the single source for the Google Play Data safety draft and the App Store privacy labels draft in `docs/qa/store-listing/`.
> **Column by column:** [data-map.md](../compliance/data-map.md) lists every personal column in the database, who sees it and which have no retention row.
> **Sources:** [consents.md](../compliance/consents.md), [retention.md](../compliance/retention.md), [dpdp.md](../compliance/dpdp.md) §6–§7, [store-policies.md](../compliance/store-policies.md) §7–§8, [events.md](../product/events.md), [observability.md](../engineering/observability.md) §5–§6, the schema in `packages/db/src/schema`, and the code on `main` at `7e2e1bc` (re-checked 2026-12-23; differences on `ws9/batch-9` marked). Periods marked **Proposed** come from those docs and still need counsel's sign-off (Q5).

The "On `main`" column says what the code shows today, so nobody declares a feature as live before it is: **Built** (in code on `main`), **Partly**, or **Spec** (specified in the docs, not built yet). The store forms describe V1 as specified; re-check every Spec row on the release build before submitting.

## 1. Summary

- **Stored in India.** Core data lives in Cloud SQL in Mumbai (`asia-south1`), backups in Delhi (`asia-south2`), logs in Mumbai for 400 days (dpdp §6; Terraform `modules/logging`).
- **Leaves India only in small pieces:** login codes (MSG91, Meta), push tokens and notification text (Expo, Google, Apple), scrubbed crash reports (Sentry), opt-in analytics with banded amounts (PostHog EU), device-integrity tokens (Google, Apple) (dpdp §7–§8).
- **Never collected:** location, contacts, SMS, photos, camera, calendar, health data, browsing history, installed apps, advertising ID, credit score, bank passwords, card PINs, UPI PINs (product rule 8; store-policies §7–§8).
- **Never sold or shared** with third parties for their own use. Every vendor is a processor acting for us (store-policies §7; dpdp §7).
- **Voice never leaves the phone.** Speech is turned into text on the device, and the mic is shown only where on-device recognition exists (store-policies §8; Q15, Proposed).
- **Statement PDFs are never stored.** They're read in memory once; only what the user applies is kept (retention §5).

## 2. Data inventory

Consent IDs are from consents.md §2. "Account life" means kept while the account is open and erased on day 30 after a deletion request (retention §7).

### 2.1 Identity and account

| ID | Data item | Purpose | Consent or basis | Required? | Where stored | Retention | Processors | On `main` |
|---|---|---|---|---|---|---|---|---|
| DM-01 | Mobile number | Sign-in code, account security, one account per number, account messages; product news only with `marketing` | Sending the code: the user's own request (dpdp D9, **Proposed**). After that `terms_privacy`, `account_updates`; `marketing` (optional) for news | Required | `users.phone_enc` (AES-256-GCM) and `users.phone_hmac` (HMAC lookup); `otp_requests.phone_hmac`; rate-limit keys use the HMAC only. Not stored on the phone | Account life. On erasure both fields are replaced with random values; the old HMAC is kept as a fraud marker for 12 months (**Proposed**) | Google Cloud; MSG91 (SMS); Meta (WhatsApp fallback after the 2nd resend) | Built (api, app sign-in) |
| DM-02 | One-time code | Proving the number | User's request | Required | `otp_requests.code_hash` (HMAC, never plain); never logged | 30 days (**Proposed**) | MSG91 or Meta deliver it | Built |
| DM-03 | Name | Greeting, labelling the account | `terms_privacy` | Required (P-Name) | `users.name` | Account life; set to null on erasure | Google Cloud | Built |
| DM-04 | Email | Contacting the user about the account | `terms_privacy`; `marketing` for news | Optional | `users.email` | Account life; null on erasure | Google Cloud | Built |
| DM-05 | User ID (internal UUID) | Linking the user's records; pseudonymous key in logs and crash reports | `terms_privacy` | Required | `users.id`; log lines; Sentry after sign-in; PostHog only with `analytics` | Account life; the pseudonymised `users` row stays as the anchor for consents and audit (retention §7.3) | Google Cloud; Sentry; PostHog (opt-in) | Built (api) |
| DM-06 | Install ID (app-made UUID, never a hardware ID) | One active device, fraud and abuse limits, consent evidence | `terms_privacy` (security and fraud checks are disclosed under it, consents.md §2) | Required | Phone: Keychain/Keystore, this device only (`apps/mobile/src/core/api/device.ts`). Server: `devices.install_id`, `consents.install_id`, `otp_requests.install_id`; hashed in rate-limit keys | Devices: deleted 90 days after last seen (**Proposed**) and on erasure; install IDs of erased accounts kept as fraud markers for 12 months (**Proposed**) | Google Cloud | Built |
| DM-07 | Session tokens | Staying signed in | `terms_privacy` | Required | Phone: Keychain/Keystore, this device only (`token-store.ts`). Server: refresh-token hashes in `sessions` | Sessions deleted 30 days after expiry (**Proposed**); tokens deleted on logout | Google Cloud | Built |
| DM-08 | Device details: platform, OS version, app version, model | One active device, support, fraud checks | `terms_privacy` | Required | `devices` (model is optional in the contract; the app on `main` sends platform, OS and app version, not model) | As DM-06 | Google Cloud | Partly |
| DM-09 | Device-integrity verdict (Play Integrity, App Attest) | Referral fraud and SMS-pumping defence; never blocks sign-in | `terms_privacy` | Required | `devices.attestation` (verdict only); App Attest public key for iOS assertions | As DM-06 | Google (Play Integrity), Apple (App Attest) | Built (api); Spec (app) |
| DM-10 | IP address | Security, rate limits, proof of consent (SH §4.2) | `terms_privacy` | Required (network) | `consents.ip`, `otp_requests.ip`; load-balancer and Cloud Armor logs; hashed only in rate-limit keys; never stored with the step counters | Consents: account life + 3 years (**Proposed**). OTP rows 30 days. Logs 400 days | Google Cloud | Built |
| DM-11 | Consent records | Proving consent and its withdrawal (Act s.6(10)) | Legal obligation (**Proposed** reading, consents.md §6) | Automatic | `consents`: type, status, version, locale, actor, surface, text hash, request ID, install ID, app version, IP, time | Account life + 3 years (**Proposed**) | Google Cloud | Built (api) |
| DM-12 | 18+ declaration | Under-18 block (DPDP s.9) | Part of the `terms_privacy` notice (consents.md §9) | Required for new users | Evidenced by the `terms_privacy` grant row; `ageConfirmed` checked at sign-up | As DM-11 | Google Cloud | Built (api, app tick) |

### 2.2 Money level, plan and tracking

| ID | Data item | Purpose | Consent or basis | Required? | Where stored | Retention | Processors | On `main` |
|---|---|---|---|---|---|---|---|---|
| DM-13 | Age (or "Prefer not to say") and city | Compare the plan with typical costs; under-18 block | `terms_privacy` | Optional answers ("Prefer not to say", "Not sure") | Before sign-up: phone only, encrypted quiz draft. After: `financial_profiles.answers` | Draft: cleared at sign-up, 30-day expiry (`DRAFT_TTL_DAYS`). Server: account life | Google Cloud; PostHog gets only the age band and city code, with `analytics` | Built (quiz, draft, save) |
| DM-14 | Quiz answers: salary, other income, five spend groups, insurance yes/no/not sure and premium, emergency fund, investments, loans and EMIs | Plan, money level, next steps | `terms_privacy` | Required for the plan; "Not sure" allowed | As DM-13; derived `assessments` (internal score never leaves the server) and `monthly_plans` | Account life | Google Cloud; PostHog only bands (`salary_band`), with `analytics` | Built (quiz, draft, save) |
| DM-15 | Tracker data: salary day, balances, spends, income, no-spend days, category changes | Tracking the month, insights, reminders | `terms_privacy` | Required for tracking | `tracker_profiles`, `balance_updates`, `entries`, `no_spend_days`, `category_remaps`; on the phone in the SQLCipher outbox | Account life; a deleted entry is purged after 90 days (**Proposed**) | Google Cloud; PostHog only `amount_band`, with `analytics` | Built (api, app) |
| DM-16 | Free text the user types: spend text and notes ("lunch 240"), goal names, bill names | Recording the entry the user's way | `terms_privacy` | Optional | `entries.note`, `goals.name`, `bills.name` | Account life | Google Cloud. A goal’s or bill’s name is in the text of its push, so Expo, FCM and APNs get it once push tokens are sent (`notifications/catalogue.ts` N07, N08, N15). Never sent to PostHog (events.md §3) | Built (api, app) |
| DM-17 | Goals and deposits | Saving goals, milestones | `terms_privacy` | Optional | `goals`, `goal_deposits`, `goal_milestones` | Account life | Google Cloud | Built (api, app) |
| DM-18 | Bills and EMI reminders | Reminders | `terms_privacy`; push needs `reminders` | Optional | `bills`, `bill_occurrences` | Account life | Google Cloud; Expo, FCM, APNs for the push | Built (api, app) |
| DM-19 | Bank statement PDF and its file password | Find salary, bills and pattern once | `statement_processing`, one consent per upload | Optional | Memory of `api` and `statement-parser` only, for one parse; never on disk, in a bucket, a queue or a log | About one second | Google Cloud (in memory) | Built (api, parser, app) |
| DM-20 | What comes from a statement: bank, period, months, transaction count, pattern summary, and only the items the user applies | Set-up from a statement; audit of the upload | `statement_processing` | Optional | `statements` (audit row, linked to its consent row), plus the applied bills and entries | Account life; "Delete data from this statement" removes the derived bills and entries (retention §5) | Google Cloud | Built (api, app) |
| DM-21 | Voice | Saying a spend instead of typing | OS microphone and speech permissions only | Optional | **Not collected:** turned into text on the phone; only the text is used, as DM-15/16 | — | None | Spec |

### 2.3 Rewards, referrals and notifications

| ID | Data item | Purpose | Consent or basis | Required? | Where stored | Retention | Processors | On `main` |
|---|---|---|---|---|---|---|---|---|
| DM-22 | Coins, streaks, freezes, badges, themes, check-ins, monthly reads, moments | Rewards and the habit loop | `terms_privacy` | Automatic | `coin_ledger`, `streaks`, `streak_days`, `streak_freezes`, `user_badges`, `user_themes`, `weekly_checkins`, `monthly_summaries`, `user_moments`, `insight_impressions` | Account life; coins are forfeited (no cash value) | Google Cloud | Built (api, app) |
| DM-23 | Referral data: own invite code, who invited whom, invite code from a link or the Play Install Referrer | Referral rewards and fraud checks | `terms_privacy` (the user enters or accepts a code) | Optional | `users.referral_code`, `users.referred_by`, `referrals`; on the phone the pending code in plain MMKV until sign-up (`core/auth/referral.ts`) | Account life; the referral row stays pointing at the pseudonymised side (retention §3.2); fraud markers 12 months (**Proposed**) | Google Cloud; Google Play (install referrer, Android) | Partly (code capture and `referred_by` built; rewards per WS6's status) |
| DM-24 | Push token and notification log | Reminders and service messages | `reminders` for reminders; service messages under `terms_privacy` | Optional (OS permission) | `devices.expo_push_token`; `notifications` (sent log); `notification_prefs` | Token removed on logout and at the deletion request; sent log 90 days (**Proposed**) | Expo, FCM (Android), APNs (iOS) | Partly: the api stores and clears the token and sends through Expo (`notifications/push.ts`); the app asks the permission and opens taps (taps: built on `ws9/batch-9`, not on `main`), but doesn't register a token yet (`core/push/push-token.ts` is a stub) |
| DM-25 | Parser corrections (phrase and chosen category) | Improve the Hinglish dictionary | `parser_improvement` | Optional | `parser_corrections`, with no user ID; digits, phone numbers, UPI IDs, emails and amounts stripped first (consents.md §4.4) | Kept: anonymised, so not linked back (consents.md §2) | Google Cloud | Built (table, api, app) |

### 2.4 Diagnostics, analytics and logs

| ID | Data item | Purpose | Consent or basis | Required? | Where stored | Retention | Processors | On `main` |
|---|---|---|---|---|---|---|---|---|
| DM-26 | Crash reports: device model, OS, app version, stack trace; the internal user ID after sign-in, none before | Fixing crashes | `terms_privacy` after sign-up; before sign-up the basis is a release gate for counsel (conflict log 77) | Required (no switch in V1) | Sentry (region **Proposed**: EU); IP not stored (**Proposed** setting) | Sentry plan default (*not verified*); ages out | Sentry | Built (app: `core/telemetry/sentry.ts`, `scrub.ts`; off until a build sets `EXPO_PUBLIC_SENTRY_DSN`). Spec (api: `SENTRY_DSN` in config, no SDK) |
| DM-27 | Product analytics events (event names, banded amounts, age band, city code; user UUID as the ID) | Seeing which features help people save | `analytics` (optional, off by default; **Proposed**, legal sign-off) | Optional | PostHog Cloud EU; autocapture, replay and IP capture off | 12 months (**Proposed**); deleted on withdrawal and at erasure | PostHog | Built (app, opt-in: `core/telemetry/analytics.ts`, `TelemetryProvider.tsx`; off until a build sets `EXPO_PUBLIC_POSTHOG_KEY`) |
| DM-28 | Anonymous step counters before sign-up (step name and IST date only) | Funnel totals | consents.md §10 option A (**Proposed**; counsel checks the statistical-purpose exemption) | Automatic before sign-up | `funnel_counters` (day, step, count); no ID of any kind | Kept as aggregate counts | Google Cloud | Built (`features/quiz/model/funnel.ts`, `apps/api/src/modules/metrics/routes.ts`) |
| DM-29 | Application logs: route, status, timing, request ID, user UUID; never bodies, phone numbers, codes, tokens or amounts | Operations, security, Rule 8(3) and CERT-In | Legal obligation and security | Automatic | Cloud Logging bucket, `asia-south1` | 400 days | Google Cloud | Built (`apps/api/src/core/logger.ts`) |

Facts from the code for counsel (conflict-log 107, E32–E35). They change no answer or legal position:
- **DM-27 is narrower than what PostHog can receive.** The event catalogue the app enforces (`core/telemetry/events.ts`, checked against events.md) also allows health, family-health and term cover held (`self_health`, `family_health`, `term`: yes, no or unknown), the money `identity`, `provisional` and `deficit`, `loan_type`, `tenure_months` and `rate_band`, and `grade`. Every event also carries `platform`, `app_version`, `os_version`, `build_channel` and `locale` (`core/telemetry/analytics.ts`). Still opt-in only; the guard blocks free text and exact money.
- **Sentry in the app sends no performance data:** errors only, with no tracing, profiling, replay, screenshots or view hierarchy (`core/telemetry/sentry.ts`).
- **Sentry starts before sign-in:** `startCrashReporting()` runs when the app loads (`app/_layout.tsx`), before any session, and sends device context without the device name (`scrub.ts`). It is inert until a build sets `EXPO_PUBLIC_SENTRY_DSN`. The basis before sign-up is release gate G-5 (DM-26).
- **No push token is collected yet:** the app never gets or sends one (`core/push/push-token.ts` is a stub; see DM-24). The store drafts describe V1 as specified.

### 2.5 Privacy requests, support and admin

| ID | Data item | Purpose | Consent or basis | Required? | Where stored | Retention | Processors | On `main` |
|---|---|---|---|---|---|---|---|---|
| DM-30 | Export and deletion requests; the export file | Rights requests (DPDP s.11–12) | Legal obligation | On request | `privacy_requests`; export JSON in a private bucket in India (`infra/terraform/envs/prod/main.tf`, `exports_bucket`) | Export file 7 days (**Proposed**; the bucket deletes after 8). Export rows 1 year, deletion rows 3 years (**Proposed**) | Google Cloud | Built (api, Terraform, app) |
| DM-31 | Staff access records: who looked at or changed what, with the reason | Accountability for staff access | Security; Rule 8(3) | Automatic | `audit_log` (user referenced by UUID only) | 3 years (**Proposed**) | Google Cloud | Built (api) |
| DM-32 | Support chats and calls the user starts | Help (D12) | User-initiated (consents.md §2) | Optional | Outside the app: WhatsApp (Meta), phone provider not chosen | Chats 1 year after last contact; calls not recorded (**Proposed**) | Meta; telephony provider (not chosen) | Outside the app |
| DM-33 | Plus purchase and entitlement | Subscription (Plus is off) | Contract | Only if Plus is on | `entitlements`; RevenueCat | Account life | RevenueCat, App Store, Google Play | Inert: flag off, SDK not in the app |

### 2.6 Tables not yet in this map

These api tables hold personal or pseudonymous data but no row above names them (conflict-log 107, E37). They are storage facts from `packages/db/src/schema`; the basis and retention are left for counsel.

| ID | Data item | Purpose | Consent or basis | Required? | Where stored | Retention | Processors | On `main` |
|---|---|---|---|---|---|---|---|---|
| DM-34 | Sign-in lockouts: phone HMAC, locked-until time | Locking a number after too many wrong codes | **Proposed**, for counsel | Automatic | `otp_lockouts` (`phone_hmac`, `locked_until`) | **Proposed**, for counsel | Google Cloud | Built (api) |
| DM-35 | Fraud markers: keyed hash of an erased account's number or install ID, kind, expiry | No second referral reward for a re-registered number or device (see DM-01, DM-06, DM-23) | **Proposed**, for counsel | Automatic | `fraud_markers` (`kind`, `marker_hmac`, `expires_at`) | **Proposed**, for counsel | Google Cloud | Built (api) |
| DM-36 | Sync log: user ID, entry or goal ID, operation, outcome | Applying each change from the phone once (offline-sync.md §4) | **Proposed**, for counsel | Automatic | `sync_events` | **Proposed**, for counsel | Google Cloud | Built (api) |
| DM-37 | Staff accounts: staff email, Google account subject, role | Admin console sign-in (staff, not app users) | **Proposed**, for counsel (and whether staff data belongs in this map or a separate staff notice) | Required for staff | `staff_users` | **Proposed**, for counsel | Google Cloud | Built (api) |

## 3. On the phone

| Item | Storage | Kept |
|---|---|---|
| Session tokens | expo-secure-store, `WHEN_UNLOCKED_THIS_DEVICE_ONLY` | Until logout |
| Quiz draft | MMKV with AES-256; key in secure storage | Cleared at sign-up, under-18 block or Start again; 30-day expiry |
| Install ID | expo-secure-store, `WHEN_UNLOCKED_THIS_DEVICE_ONLY` | Until uninstall (a reinstall makes a new one) |
| "Intro seen", pending invite code | Plain MMKV (no financial data) | Until uninstall |
| Entries, plan, goals | SQLCipher database, one per user, key in Keychain/Keystore (`core/db`) | While signed in (retention §10) |

Also in plain MMKV (conflict-log 107, E33; a fact for counsel and WS3, no position changed): PostHog's client state, in `paisaroll.analytics` (`core/telemetry/analytics.ts`). Its queued events (user UUID plus bands such as `salary_band`) are stored there between sends (`analytics-queue.test.ts`). `paisaroll.telemetry` holds whether analytics was allowed for a user ID (`TelemetryProvider.tsx`). Signing out empties `paisaroll.analytics`, offline too (`analytics-signout.test.tsx`); the answer stays until the account is deleted (`storage-clear-matrix.test.tsx`).

Android backup is off (`allowBackup: false`, `app.json`), and the nightly's manifest check fails a build that turns it on (`e2e/sweeps/android-manifest.mjs`).

## 4. Processors

From dpdp.md §7; the same list is in the export file (`apps/api/src/modules/privacy/export-document.ts`, `PROCESSORS`). Contract status is unknown for every row until legal records it (dpdp D21, before beta).

| Processor | Gets | Region | Active in V1 |
|---|---|---|---|
| Google Cloud | Everything stored (DM-01 to DM-31, DM-34 to DM-37) | Mumbai; backups Delhi | Yes |
| MSG91 | DM-01, DM-02 | India company; data location *not verified* | Yes |
| Meta (WhatsApp Business Platform) | DM-01, DM-02 (fallback), DM-32 | *Not verified* (likely outside India) | Yes |
| Expo (push, EAS Update) | DM-24; IP and device details on update checks | US company, *not verified* | Yes |
| Google FCM / Apple APNs | DM-24 | Global | Yes |
| Sentry | DM-26 | EU or US, chosen at sign-up (**Proposed**: EU) | Yes (app; api not yet) |
| PostHog (EU Cloud) | DM-27, only with `analytics` | EU | Yes, optional |
| Google Play Integrity / Apple App Attest | DM-09 | Global | Yes |
| Google Play Install Referrer | DM-23 (the code only) | Global | Yes (Android) |
| RevenueCat | DM-33 | US company, *not verified* | No (Plus off) |
| Telephony provider; WhatsApp inbox tool | DM-32 | *Unknown* | When chosen |

## 5. What this map adds to store-policies §7

These rows are in the docs or the code but not in the store-policies §7 mapping. Each needs an answer before the forms are submitted (open question Q24):

| # | Item | Proposed handling |
|---|---|---|
| A1 | `marketing` opt-in (conflict log 64) uses the phone number and email for product news | Add the store's marketing purpose to DM-01 and DM-04 (Play "Developer communications"; Apple "Developer's Advertising or Marketing") |
| A2 | Anonymous step counters before sign-up (DM-28) | Declare as app interactions for analytics, not linked to the user. Play: because they're always sent, the type can't be marked optional (*not verified*: check the form's rule) |
| A3 | IP addresses in consent and OTP records (DM-10) | Never used for location. Confirm on each live form whether IP alone needs a declaration (*not verified*) |
| A4 | Device model and OS version (DM-08) | Declare as diagnostics if the form treats them as such (*not verified*) |
| A5 | Parser corrections (DM-25) | Already covered by "other user-generated content"; they're stored without a user ID |
| A6 | Rewards and referral data (DM-22, DM-23) | Declare under the closest "other" type, linked, for app functionality and fraud prevention |
| A7 | Statement file password (DM-19) | Covered by the ephemeral "Files and docs" answer; never stored |

## 6. Keeping it current

Update this map, then both drafts, in the same PR as any change that:
- adds a data item, a table with personal data, or a processor;
- changes a purpose, a consent or a retention period;
- integrates Sentry, PostHog, push or the microphone (each moves rows from Spec to Built);
- turns on Plus or any Phase 2 flag (store-policies §7 "Update triggers").

WS9 re-checks every "On `main`" value against the release-candidate build before each store submission.
