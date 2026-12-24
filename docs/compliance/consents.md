# Consent catalogue

> **Not legal advice.** The notice text below is a plain-language draft for a lawyer to review before launch (master plan §8; open question Q5).

Draft 2 · 6 Dec 2026 (IDs aligned with contracts v0) · Owner: orchestrator (purpose IDs, schema, copy). WS2 builds the ledger and API, WS3 and WS7 the sign-up screens, WS8 the Privacy & consents screen.

**Short names:** plan = `docs/plans/master-plan.md` · SH = Shugyo BRD · SR = `docs/engineering/stack-research-2026-12.md` · DR = `docs/design/research.md` · Act = DPDP Act 2023 · Rules = DPDP Rules 2025. Obligations D1–D25 are in [`dpdp.md`](dpdp.md) §5.

## 1. Rules every consent follows

1. **One purpose, one consent.** Each purpose below is granted and withdrawn on its own (Act s.6(1); SH §18.1 "separate, specific consent per purpose").
2. **The notice comes first.** It stands on its own, in plain language, and lists each piece of data with its purpose. It links to withdrawing consent, using your rights and complaining to the Data Protection Board (Rule 3; DR §B).
3. **Required means truly necessary.** Only the two sign-up consents (SH §4.2; plan §3 B) are required. Everything else is optional, off by default and never pre-ticked. Saying no never blocks the core app.
4. **Equal prominence.** "Allow" and "Not now" get the same size, weight and contrast. No guilt copy (`dark-patterns-checklist.md`).
5. **Withdrawing is as easy as giving.** One place, You → Privacy & consents, with one tap and one confirm (Act s.6(4)).
6. **Every change goes in the ledger.** Every grant and withdrawal becomes an append-only ledger row (§6) so we can prove consent (Act s.6(10)).
7. **Ask in context.** Optional purposes are asked at the moment they matter, with the benefit stated (plan §4 stage 5; DR §B, Hopper).

## 2. Purposes at a glance

IDs follow the contract and schema: `ConsentType` in `packages/contracts/src/routes/account.ts` and the `consent_type` enum in `packages/db/src/schema/platform.ts` (`terms_privacy`, `account_updates`, `marketing`, `reminders`, `analytics`, `parser_improvement`, `statement_processing`, `credit_bureau`, `lender_sharing`). Shugyo's names (SH §16) map as follows: `updates` → `account_updates`, `statement` → `statement_processing`, `bureau` → `credit_bureau`, `lender_share` → `lender_sharing`.

`reminders`, `analytics` and `parser_improvement` were added in contracts pass 2 (2026-12-07; §12, C1). `score_refresh` (Phase 2) is still not in the contract.

| ID | Status | Required? | Covers | Where it's asked | If withdrawn |
|---|---|---|---|---|---|
| `terms_privacy` | V1 | **Required** | Agreeing to the Terms, and consenting to the processing that runs the account (§4.1) | Sign-up, after OTP: "Save my plan" → OTP → consents (journey stage 3; SH S-Login). Same on the skip path | This is closing the account: it leads into account deletion (`retention.md` §7) |
| `account_updates` | V1 | **Required** (SH §4.2) | Account messages by SMS and WhatsApp: login codes, security alerts | Sign-up, same screen | **Proposed:** stops non-OTP SMS/WhatsApp; a login code is still sent when you ask for one. Legal to confirm (`dpdp.md` L3) |
| `reminders` | V1 | Optional | Push reminders: 9pm log nudge, weekly check-in, bill reminders, goal milestones, salary-day message | At the first spend (stage 5), a pre-prompt before the OS dialog. Also You → Reminders | Reminder pushes stop at once. Service pushes (for example "your data export is ready") continue |
| `analytics` | V1 | Optional · **Proposed — legal sign-off** (§10) | Product analytics in PostHog EU | One card after tracker setup (stage 4), shown once. Also You → Privacy & consents | The SDK stops sending at once. PostHog person and events deleted (Proposed: within 30 days) |
| `parser_improvement` | V1 | Optional | Saving anonymised corrections to improve the Hinglish parser (plan §8 risks: "consented, anonymised corrections") | The first time the user corrects a parsed entry. Also Privacy & consents | Collection stops. Corrections already anonymised can't be linked back to you, so they stay |
| `statement_processing` | V1 | Optional · **one consent per upload** | Reading one bank statement once (SH §11.5) | Statement upload screen (SH S-StmtUpload), on every upload | Proposed: delete the data that came from that statement. The audit row stays until account deletion (`retention.md` §5) |
| `marketing` | V1 (owner, 2026-12-07; conflict-log 64) | Optional, never pre-ticked | PaisaRoll product news by SMS, WhatsApp, push or email (SH §4.2: "a separate optional marketing opt-in can be added later") | Sign-up, same screen, below the required ticks; P-Privacy switch | Messages stop |
| `credit_bureau` | **Phase 2: defined, unused** | Optional · one consent per fetch | Fetching a credit report to show the score (SH §18.1) | Not shown in V1 (flag off; plan C6) | Future fetches stop |
| `score_refresh` | **Phase 2 · not in the contract** (add in Phase 2, or fold into `credit_bureau`) | Optional | Monthly automatic credit-score refresh (SH §14.1–14.2) | Not shown in V1 | Future refreshes stop; the last score is kept (SH §14.2) |
| `lender_sharing` | **Phase 2: defined, unused** | Optional · one consent per lender per share | Sharing named fields with a named lender (SH §14.2, §18.1) | Not shown in V1 | Future sharing stops. Data already shared sits with that lender; we show their contact |

**Covered by `terms_privacy`.** These are disclosed in the notice (§4.1) and rest on the required `terms_privacy` consent; they have no tick of their own. The one proposed exception is sending a login code to the number the user typed, which relies on the user's own request under DPDP s.7(a) (legal to confirm: `dpdp.md` D9, L4, L8):
- Sending a login code to the number the user typed.
- Security and fraud checks: rate limits, Play Integrity / App Attest, referral checks.
- Crash diagnostics in Sentry: scrubbed, carrying only the internal user ID (`docs/engineering/observability.md` §5). Crash reports also run from app launch, before sign-up, with no user ID at all (owner, 2026-12-10, conflict log 77). Legal confirms the basis for those pre-sign-up reports before release (a release gate).
- Server and security logs.
- Support conversations the user starts on WhatsApp or by phone.
- Matching a referral code the user typed.
- Voice entry: speech is turned into text **on the phone**, so audio never reaches us. Only the OS microphone and speech permissions apply (`store-policies.md` §8).

## 3. Where consent appears in the journey

| Journey stage (plan §4) | Consent moment |
|---|---|
| 0–2: intro, quiz, reveal | No account and no consent yet. Quiz answers stay on the phone until "Save my plan" (§10 covers anonymous counters) |
| 3: Save | OTP → **notice (§4.1)** → ticks for `terms_privacy` + `account_updates` + 18+ confirmation (§9), with the optional `marketing` tick and invite code on the same screen → verify again (creates the account) → name (PRD §5.4–5.5) |
| 4: Setup | After setup: the **analytics** card (§4.3), shown once |
| 5: First spend | **Reminders** pre-prompt (§4.2), then the OS notification dialog only if the user taps "Turn on" |
| First correction of a parsed entry | **Parser improvement** prompt (§4.4), shown once |
| Each statement upload | **Statement** tick (§4.5) |
| Any time | You → Privacy & consents (§4.8) |

## 4. Draft notice text

Plain language, short sentences. "We" means the company named in the Terms. Placeholders are in `<angle brackets>`. Every text is stored in the `content` table under a version (§5).

### 4.1 Sign-up notice and the two required ticks (`terms_privacy`, `account_updates`)

> **Before we save your plan**
>
> PaisaRoll is run by `<Company legal name>`. This notice explains what we use to run your account, and why. It's separate from our Terms.
>
> **What we use, and why**
>
> | What | Why |
> |---|---|
> | Your mobile number | To send your login code, keep your account secure and send you account messages; product news only if you tick the last box |
> | Your name | To greet you and label your account |
> | Your email, only if you add it | To contact you about your account |
> | Your age and city | To compare your plan with typical costs for your age and city. You must be 18 or older |
> | Your salary, expenses, savings, investments, loans and insurance answers ("Not sure" is fine) | To build your monthly plan, your money level and your next steps |
> | Spends, income, balance, goals and bills you add | To track your month, show insights and send reminders you set up |
> | Coins, streaks, badges and referral codes | To run rewards and stop reward fraud |
> | Phone details (model, system, app version, an app-made device ID) and network address | To keep one active device, stop fraud and fix crashes |
>
> **What we never ask for:** your net-banking password, card PINs, UPI PINs, your SMS, contacts, photos or your phone's location.
>
> **Where your data goes:** We store it in India (Google Cloud, Mumbai). A few service providers handle small parts for us:
> - login codes: MSG91, WhatsApp;
> - notifications: Expo, Google, Apple;
> - crash reports: Sentry, without your name or number.
>
> The full list is in our Privacy Policy. We don't sell your data.
>
> **How long:** While your account is open. If you delete it, we switch it off at once and erase your data after 30 days, except a few records we keep for a set time to meet legal duties and stop fraud (listed in our privacy policy). Until then you can sign in and keep your account.
>
> **Your choices:** In You → Privacy & consents you can see, correct, download or delete your data and withdraw consent at any time. To nominate someone to use these rights for you if you die or can't act, write to our Grievance Officer. Withdrawing doesn't undo what was already done.
>
> **Questions or complaints:** Contact our Grievance Officer, `<name>`, at grievance@paisaroll.com. If you're not happy with our answer, you can complain to the Data Protection Board of India.
>
> ☐ I'm 18 or older. *(required; §9)*
> ☐ I agree to the [Terms of Use](https://paisaroll.com/terms), and I consent to PaisaRoll using my details as described above. *(required)*
> ☐ Send me account messages, like login codes and security alerts, by SMS and WhatsApp. *(required)*
> ☐ Send me PaisaRoll news about new features by SMS, WhatsApp, push or email. You can stop any time. *(optional; §4.6)*
>
> **[Continue]** *(enabled only when all three are ticked; SH §4.2)*

Notes:
- **Fill-ins:** `<Company legal name>` comes from `docs/plans/accounts-checklist.md` item 1, and the Grievance Officer's name from item 17. The mailbox `grievance@paisaroll.com` is a Proposed role address (item 2).
- The OTP is sent **before** this screen, when the user taps "Send code" on the number they typed. That rests on the user's own request (`dpdp.md` D9). The ticks cover everything after.
- **Contract v0:** the ticks travel inside `POST /auth/otp/verify` (`VerifyOtpRequest.consents`, an array of `{type, documentVersion}`), so the screen must be filled in before the code is verified. That clashes with product's order (code verified → P-Consent, `prd-v1.md` §5.4) for new numbers. See §12, C3.
- The 18+ tick is a declaration, not a consent purpose, so it has no ledger type. See §9 and §12, C5.
- "Loan updates" in SH §4.2 is **removed** from tick 3. Loans are Phase 2 (plan C6), and Phase 2 sharing has its own consents.
- **Proposed — legal sign-off:** tick 2 combines agreeing to the Terms (a contract) with consent to processing (`dpdp.md` L2). If counsel wants them separate, split tick 2 into two required ticks.

### 4.2 Reminders pre-prompt (`reminders`)

Shown at the first spend (plan §4 stage 5). The OS dialog appears only after "Turn on reminders".

> **Want a 9pm nudge?**
> If you haven't logged anything by 9pm, we'll remind you. At most 2 reminders a day, never between 10pm and 8am. Notifications never show your balance or salary.
> **[Turn on reminders]** **[Not now]**

### 4.3 Analytics card (`analytics`) — Proposed — legal sign-off

> **Help us improve PaisaRoll?**
> If you allow it, the app sends us usage events, like "quiz finished" or "spend added". Amounts go in ranges (for example "₹500–₹1,000"), never exact. Your name, number and email are never sent. We use this to see which features help people save and to fix confusing screens. Our analytics provider, PostHog, stores it in the EU.
> You can switch this off any time in You → Privacy & consents. We'll then stop and delete the events linked to your account.
> **[Allow]** **[Not now]**

### 4.4 Parser improvement prompt (`parser_improvement`)

> **Help PaisaRoll understand Hinglish better?**
> You just fixed how we read "`<entry text>`". If you allow it, we save the words and the category you chose, without your name, number, amounts or account, to improve the dictionary for everyone.
> **[Allow]** **[No thanks]**

Before saving, the app strips digits, anything that looks like a phone number, UPI ID or email, and the amount. Saved examples carry no user ID. The exact rules are WS6's to define.

### 4.5 Statement upload tick (`statement_processing`)

Adapted from SH §11.5. Shown on every upload.

> ☐ I allow PaisaRoll to read this statement **once** to find my salary, bills and spending pattern. The file is deleted right after reading, and the PDF's file password is never saved. It won't be shared with anyone.
>
> Checklist (SH §11.5): Download from your bank app or net banking · Last 3–6 months, PDF only · We read it once, then delete the file.

**Decided (owner, 2026-12-12; conflict log 47):** SH §11.6 said "save transactions with source = statement". Only what the user applies is kept (salary, bills, today's balance, and this cycle's spends if the optional row is ticked), plus the pattern summary and the audit row (`retention.md` §5). Past transactions are never stored, so the tick text above stays accurate.

### 4.6 Marketing (`marketing`) — optional tick at sign-up

Owner decision 2026-12-07 (conflict-log 64): the optional tick WS3 built stays.

> ☐ Send me PaisaRoll news about new features by SMS, WhatsApp, push or email. You can stop any time.

- Never pre-ticked, never bundled with a required tick, and Continue works without it (DPDP s.6; `dark-patterns-checklist.md`).
- Sent with verify only when ticked; switched off again in P-Privacy as easily as it was given (§4.8).
- **Proposed** copy above. WS3's built copy ("Send me money tips and PaisaRoll news") changes: "money tips" reads as financial advice (SEBI, `regulatory-boundaries.md` §2) and isn't a specific purpose.
- Collecting the consent sends nothing. No promotional SMS, WhatsApp or email goes out until promotional DLT templates and header, preference scrubbing and a legal check are in place (`regulatory-boundaries.md` §8).

### 4.7 Phase 2 drafts — defined, not used (flags off; plan C6)

| ID | Draft text | Rules that apply |
|---|---|---|
| `credit_bureau` | "I allow PaisaRoll to fetch my credit report from `<bureau>` once, using my PAN `<masked>`, to show my score and what affects it. PaisaRoll keeps only the score and its factors." | Consent before **every** fetch. Store score and factors only; delete the raw report (SH §18.1). Non-lenders may keep bureau data at most 6 months (SR §5, secondary source; *not verified*) |
| `score_refresh` | "Refresh my credit score every month. Stop any time in Privacy & consents." | "Stop" keeps the last score (SH §14.2) |
| `lender_sharing` | "Share `<fields>` with `<lender name>`, RBI registration `<no.>`, to check if I can get a loan." | One consent per lender per share. Fields listed. Lender name and RBI registration shown (SH §18.1). Partner offers only after 3 months of saving (plan rule 9) |

### 4.8 You → Privacy & consents screen

Adapted from SH §14.2 for V1:
- **What you agreed to.** Each purpose with version, date and status:
  - Terms and privacy: Accepted, required. Link: "Delete my account".
  - Account messages: On, required.
  - Reminders, analytics, parser improvement and product news (`marketing`): toggles.
- **Statements you shared.** Each upload with date, bank and status. Action: "Delete data from this statement".
- **Download my data.** Ready within 72 hours, in the app (`retention.md` §8).
- **Delete my account.** OTP; switched off at once, erased on day 30, cancellable by signing in before then (conflict log row 62; `retention.md` §7).
- **Who we share with.** The processor list (`dpdp.md` §7).
- **Privacy contact / Grievance Officer.** Name and email.
- **Hidden in V1:** "Shared with lenders" and credit score rows. They appear only when the Phase 2 flags are on.

### 4.9 Withdrawal confirmations

| Purpose | Confirmation text |
|---|---|
| `reminders` | "Reminders are off. You can turn them back on here any time." |
| `analytics` | "Analytics is off. We've stopped sending usage events and will delete the ones linked to your account." |
| `parser_improvement` | "Done. We won't save your corrections from now on. Examples already saved can't be linked to you." |
| `statement_processing` (one upload) | "Delete the spends and bills that came from this statement? Your other entries stay." **[Delete]** **[Cancel]** |
| `terms_privacy` / `account_updates` | "These are needed to run your account. To stop them, delete your account." **[Delete my account]** **[Keep my account]** |

## 5. Version scheme

- **Format (Proposed).** `documentVersion` is `<MAJOR>.<MINOR>`, for example `1.0`, counted per consent type. The contract uses this format since pass 2 (§12, C4); the seed publishes `1.0` for every V1 type.
- **Storage.** The text lives in the `content` table: kind `legal`, key `consent.<type>`, with the version in the table's `version` column, locale `en` or `hi` (schema v0 `content_locale`). A published version is never edited. A fix becomes a new MINOR. The Hindi text uses the version number of the English text it translates.
- **MAJOR bump** (re-consent needed): a new data item or purpose, a new processor or country receiving data, longer retention, or a change in what is required.
  - Required types: shown again at next open, and the app waits for an answer.
  - Optional types: shown again and treated as **off** until the user answers.
- **MINOR bump** (no re-consent): wording, typos, contact details. Listed under "What's changed" on the Privacy screen.
- **Who approves.** The orchestrator, after legal approval. The change log lives in this doc's history.
- **The API's job.**
  - It publishes the current version of each type in `GET /config` as `values["consent.<type>.version"]`. `values` is already an open record, so this needs no contract change.
  - It rejects a grant against an old MAJOR version, but always accepts a withdrawal.

## 6. What each ledger row stores

The ledger is the `consents` table (`docs/engineering/data-model.md`; `packages/db/src/schema/platform.ts`). SH §4.2 asks for "user ID, consent type, document version, timestamp, device ID, app version, IP".

**Columns** (schema v0, plus `locale`, `actor`, `text_sha256`, `surface` and `request_id` from pass 2):

| Column | Example | Why |
|---|---|---|
| `id` | UUID | Unique |
| `user_id` | UUID | Whose consent |
| `type` | `account_updates` | §2 |
| `status` | `granted` / `withdrawn` | Append-only history; the latest row per type is the current state |
| `document_version` | `1.0` | SH §4.2 "document version" (§5) |
| `install_id` | app-made installation ID | SH §4.2 "device ID". Never a hardware ID (`store-policies.md` §7). Platform, model and OS version come from the matching `devices` row, so they aren't repeated here |
| `app_version` | `1.4.0 (112)` | SH §4.2 |
| `ip` | full address, as received at the load balancer | SH §4.2 |
| `created_at` | UTC timestamp | SH §4.2 "timestamp". Shown in IST |

**Added in pass 2** (§12, C2):

| Column | Need | Why |
|---|---|---|
| `locale` (`en` / `hi`) | Needed | Shows which language was on screen. `prd-v1.md` §5.4 already expects it |
| `actor` (`user` / `system` / `staff:<id>`) | Needed | Records a withdrawal that support handles for a verified user (`prd-v1.md` admin privacy queue). Staff never grant consent for a user |
| `text_sha256` | Useful | Proves the exact text shown even if a `content` row is changed by mistake. `prd-v1.md` §5.4 expects a "text hash" |
| `surface` (`app` / `web` / `admin`) | Useful | Where it was given, for example the web deletion page |
| `request_id` | Useful | Links the row to logs |

**Per-upload link.** Each `statement_processing` grant must point to one upload.
- **Built (pass 2):** `statements.consent_id` stores the `consents.id` of the grant that allowed the upload (restrict on delete).
- This needs no new column on `consents`. Phase 2 can do the same for `lender_sharing`.

**Rules:**
- **Append-only.** The app's database role may only `INSERT` into `consents`. Built (P2, migration `0007_consents_append_only`): a row trigger refuses UPDATE and DELETE for every role except the NOLOGIN purge role the retention purge uses (data-model.md).
- **Kept for** the life of the account plus **3 years** after deletion. **Proposed — counsel to confirm**, so we can prove consent in a dispute (Act s.6(10)).
  - Since pass 2, `consents.user_id` restricts deletes, so the database refuses to delete a user who has consent rows.
  - The deletion job keeps a pseudonymised `users` row with status `deleted` (§12, C6; `retention.md` §7).
- **In the export.** The consent history is in every data export (`dpdp.md` D17).

## 7. What withdrawal does, purpose by purpose

| Purpose | Immediate effect | Background effect | Data kept |
|---|---|---|---|
| `terms_privacy` | Routes to account deletion: sessions revoked, account locked | Hard deletion on schedule (`retention.md` §7) | Ledger, minimal audit, logs until their expiry |
| `account_updates` | Proposed: no non-OTP SMS/WhatsApp | — | Ledger |
| `reminders` | Reminder jobs skip this user | Push token kept while logged in, for service messages | Ledger |
| `analytics` | `posthog.optOut()`; no more events | Job calls PostHog's person and event deletion (Proposed ≤ 30 days). Built: the hourly `privacy-requests` job, with account erasure's PostHog eraser (E38); each withdrawal is erased once and recorded as an `analytics.erased` audit row, retried on failure, and claimed so that two overlapping runs don't both do it | Ledger |
| `parser_improvement` | No more corrections saved | — | Anonymised examples (not personal data) |
| `statement_processing` (one upload) | — | Proposed: delete that statement's derived entries and bills | Audit row (bank, months, count) until account deletion |
| `marketing` | Promotional sends skip this user; the DLT preference is updated (**Proposed**) | — | Ledger |

## 8. Re-consent and edge cases

- **New install or new device.** Consent belongs to the account, not the device. Logging in on a new device does not ask again, unless the notice version changed (§5).
- **Logout.** Consent state is unchanged. Local data is cleared (`retention.md` §10).
- **Offline.** Consent changes are online-only, because the server is the source of truth. The toggle shows a "needs internet" message instead of queueing.
- **Admin.** Staff can see consent state (masked view) but can't grant on a user's behalf. A withdrawal requested through support is recorded with the proposed `actor = staff:<id>` (§6) and the support ticket reference in `audit_log`.

## 9. Age confirmation (Proposed — product and legal)

- **The gap.** Under-18s are blocked (plan §2.3). The quiz asks age, but the skip path (D2) never does (plan §4 skip path).
- **Proposal:**
  1. A required "I'm 18 or older" tick on the sign-up consent screen (§4.1).
  2. If the quiz answer is under 18, or the user unticks: "PaisaRoll is for people 18 and over." No account is created.
  3. If a later quiz answer says under 18 on an existing account: block the account and start deletion, with a support route if it was a typo.
- **How it is recorded (Proposed):** the API requires `ageConfirmed: true` from new users. The declaration's wording is part of the `terms_privacy` notice, so that grant row is the evidence. Contract v0 has no such field yet (§12, C5).
- The over-60 rule is unchanged: allowed, with benchmarks flagged "unsupported reference" (plan §2.3).

## 10. Analytics approach (Proposed — legal sign-off)

Product analytics is a separate, optional purpose. It isn't strictly necessary to run the service, so it can't sit inside the required consent (Act s.6(1)). Options:

| Option | What it means | Verdict |
|---|---|---|
| A. **Opt-in PostHog + anonymous counters** | PostHog starts only after `analytics` is granted. Before sign-up (quiz → reveal), the app sends **anonymous step counters** to our own API: step name and date only, with no user ID, device ID or install ID, and IP not stored with the counter. Retention, logging-days and saving KPIs (plan §3) come from our own database as aggregate counts. Counsel to check whether this fits the statistical-purpose exemption (Act s.17(2)(b)) or needs the core notice to mention it | **Recommended** |
| B. Analytics bundled into the required consent | Users can't refuse | Not recommended: consent must be limited to what's necessary |
| C. On by default with opt-out | No clear affirmative action | Not recommended: pre-ticked or default-on isn't valid consent |

Effect on KPIs: PostHog funnels cover only users who opt in, so read them as a sample. Totals come from the aggregate counters. Tell the orchestrator before `docs/product/events.md` is finalised.

## 11. Tests (definition of done)

| Test | Type | Owner |
|---|---|---|
| Sign-up API rejects missing `terms_privacy`, `account_updates` or the 18+ confirmation | Integration | WS2 |
| No consent control renders pre-checked; "Allow" and "Not now" have equal styles | RNTL + design-token test | WS3 / WS8 |
| Notice snapshot lists every data row and the three links (withdraw, rights, Board) | RNTL snapshot | WS3 |
| A grant against an old MAJOR `document_version` is rejected; a withdrawal is accepted | Integration | WS2 |
| Ledger rows have every §6 schema column; the app role can't `UPDATE` or `DELETE` `consents` | Integration (Testcontainers) | WS2 |
| Analytics withdrawal → zero PostHog calls afterwards; deletion job queued | E2E with mock | WS8 / WS6 |
| No PostHog call before `analytics` is granted, including during the quiz | E2E with network mock | WS3 / WS7 |
| Statement upload is blocked without its tick; the `statements` row stores the grant's `consents.id` | Integration | WS2 / WS8 |
| Skip path can't create an account without the 18+ tick; age 17 → block | Maestro | WS7 / WS9 |
| MAJOR notice bump → re-consent screen at next open | Maestro | WS9 |
| Withdrawing each type stops only what §7 lists, from the app and from support; a new type fails until it has a row | Integration: `domain/consent-matrix.test.ts` | WS2 |

## 12. Differences from the contract and other docs (for the orchestrator)

These were found while aligning this doc with contracts v0 and schema v0 (2026-12-06). Nothing was renamed silently: the IDs above follow the contract, and every remaining difference is listed here.

Status as of contracts pass 2 (2026-12-07) is in the last column.

| # | Difference | Where | Proposal | Status |
|---|---|---|---|---|
| C1 | `reminders`, `analytics` and `parser_improvement` are V1 purposes but not in `ConsentType` or the `consent_type` enum. `score_refresh` (Phase 2) is also missing | `packages/contracts/src/routes/account.ts`; `packages/db/src/schema/platform.ts`. Product already relies on the first three (`docs/product/events.md` §3, `prd-v1.md` §10.5, `notifications.md` G13) | Add the three V1 types in contracts pass 2. Decide `score_refresh` in Phase 2. Without `reminders`, the evidence would be the OS permission plus `notification_prefs` alone. That proves less, so it is not recommended | **Done** for the three V1 types. `score_refresh` waits for Phase 2 |
| C2 | The ledger lacks `locale` and `actor` (needed) and a text hash, surface and request ID (useful) | `consents` table | Add `locale` and `actor` at least (§6) | **Done,** except the hash: `locale`, `actor`, `surface` and `request_id` are written. The `text_sha256` column exists, but nothing writes it yet |
| C3 | Contract v0 sends the ticks with `POST /auth/otp/verify`. Product verifies the code first and then shows P-Consent to new numbers (`prd-v1.md` §5.3–5.4). The app can't know a number is new before verifying | `VerifyOtpRequest.consents` | **As built (WS3 M2):** for a new number with no consents, verify answers `422 consents_required`. The code stays valid, and the reply doesn't count as a wrong code. The app shows P-Consent and verifies again with the same code and the consents. The contract documents this error in pass 2 | **Documented as built by WS2: `400 consents_required`** (not 422), plus `400 age_confirmation_required`. The code stays valid. Owner to confirm 400 or ask WS2 to change it |
| C4 | `documentVersion` example is a date (`2026-12-01`). A date can't mark a change as needing re-consent | `ConsentGrant`, `SetConsentRequest` | `<MAJOR>.<MINOR>` (§5). The field is already a free string, so only the example and the description change | **Done:** example `1.0`, description says MAJOR.MINOR |
| C5 | The required 18+ declaration (§9) has no field in `VerifyOtpRequest` and no ledger type | `VerifyOtpRequest` | Add `ageConfirmed: true` (required for new users). Put the declaration's wording in the `terms_privacy` notice text, so that grant row is the evidence | **Done:** `ageConfirmed: true` in `VerifyOtpRequest`; required for new users |
| C6 | Consent rows are deleted with the user (`onDelete: 'cascade'`). `auth-sessions.md` §9, `prd-v1.md` §10.7 and journeys J13 say consent records outlive deletion | `consents.user_id` foreign key | The deletion job keeps a pseudonymised `users` row with status `deleted` (`retention.md` §7). Alternatively, drop the cascade | **Done:** foreign key is `restrict`; the deletion job pseudonymises |
| C7 | Product docs used the old IDs `updates` and `statement` | `docs/product/` | Done: `events.md`, `prd-v1.md` and journeys use `account_updates` and `statement_processing` (2026-12-06) | Done |
| C8 | Analytics distinct ID: `events.md` §2 uses the user UUID after opt-in. `observability.md` §6 proposes a random per-install ID that resets on logout | Both docs | Either works with §10 option A. The user UUID makes deleting on withdrawal and on account deletion simpler | **Done:** the user UUID, set only after opt-in (owner, 2026-12-10, conflict log 78); `observability.md` §6 updated |

## 13. Sources

- Contracts and schema v0: `packages/contracts/src/routes/account.ts` (`ConsentType`, `ConsentGrant`, `setConsent`), `packages/contracts/src/routes/auth.ts` (`VerifyOtpRequest`), `packages/contracts/src/routes/platform.ts` (`AppConfig.values`), `packages/db/src/schema/platform.ts` (`consents`, `content`), `docs/engineering/data-model.md`, `docs/engineering/api.md`.
- SH §4.2 (ticks, consent fields), §11.5 (statement consent), §14.2 (Privacy screen), §16 (`consents` table), §18.1 (DPDP, bureau, messaging).
- plan §3 B and G, §4 (journey, notifications), §5.2 (consent UX), §8 (DPDP), C6 (Phase 2).
- DR §B (Act s.6 wording; Rule 3 per SCC Online).
- SR §5 (DPDP; bureau retention, secondary source).
- `dpdp.md` (obligations D1–D25, legal questions L1–L12).
- Product: `docs/product/prd-v1.md` §5.4, §10.5–10.7; `docs/product/events.md` §2–3; `docs/product/notifications.md` G13; `docs/product/journeys.md` J13–J14.
- Engineering: `docs/engineering/auth-sessions.md` §2, §9; `docs/engineering/observability.md` §5–6.
