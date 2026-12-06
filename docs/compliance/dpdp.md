# DPDP Act 2023 and Rules 2025: what PaisaRoll must do

> **Not legal advice.** These are research facts and engineering proposals. A lawyer reviews them before launch (master plan §8; open question Q5).

Draft 1 · 5 Dec 2026 · Owner: orchestrator. Each obligation names the workstream that builds it. Everything marked **Proposed** waits for legal sign-off.

**Short names used here**

| Short name | Meaning |
|---|---|
| Act | Digital Personal Data Protection Act 2023 |
| Rules | Digital Personal Data Protection Rules 2025, G.S.R. 846(E) |
| plan | `docs/plans/master-plan.md` (decisions C1–C9, D1–D20) |
| SR | `docs/engineering/stack-research-2026-12.md` |
| DR | `docs/design/research.md` |
| SH | Shugyo BRD (`docs/business/source/Shugyo-BRD.pdf`) |
| WS4 README | `infra/README.md` on branch `ws4/infra` |

Rule numbers: secondary sources disagree on how some rules are numbered (§13). This doc gives a rule number only where the sources agree (Rules 3, 4, 6, 7, 8, 9, 10). For other rules it names the topic. Check every number against the Gazette text before quoting it in a legal document.

Related docs:
- [`consents.md`](consents.md): purposes, notice text, consent ledger.
- [`retention.md`](retention.md): how long each piece of data is kept, export, deletion.
- [`store-policies.md`](store-policies.md): Apple and Google forms.
- [`regulatory-boundaries.md`](regulatory-boundaries.md): SEBI, IRDAI, RBI, CERT-In, TRAI.

---

## 1. Summary

- **Who is who.** The company behind PaisaRoll is the **Data Fiduciary**: it decides why and how personal data is used. Users are **Data Principals**. Vendors that process data on our behalf are **Data Processors** (§7).
- **Legal basis.** We rely on **consent** (Act s.6), recorded per purpose in a consent ledger. Two consents are required at sign-up (SH §4.2); every other purpose is optional and off until the user switches it on (`consents.md`).
- **Where data lives.** Core data stays in India: Cloud Run and Cloud SQL in Mumbai (`asia-south1`), backups in Delhi (`asia-south2`) (plan C8, §7; WS4 README). Vendors outside India get only the minimum (§8).
- **Children.** Under-18s are blocked (plan §2.3).
- **Significant Data Fiduciary.** We are not one unless the government designates us (§9).
- **Dates.** Core obligations apply from **13 May 2027**. We build to them now (plan §8). The Android closed beta is planned about 9–10 weeks out (plan §12), so it launches **before** that date. At launch the IT Act s.43A + SPDI Rules 2011 regime and the CERT-In Directions apply (§3).

## 2. Timeline

| Date | What happens | What it means for us | Source |
|---|---|---|---|
| Aug 2023 | Act enacted (Act No. 22 of 2023) | — | Act text |
| 13 Nov 2025 | Rules notified as G.S.R. 846(E) (PIB gives 14 Nov). Data Protection Board provisions take effect at once | The Board exists in law. Its members had not been publicly appointed as of 22 Nov 2026 | SR §5 |
| 5 Oct 2026 | Removal of Difficulties Order: changes wording only, not timelines (one secondary source) | None | SR §5 |
| 13 Nov 2026 | Consent Manager registration rules (Rule 4) take effect; the portal is open | Optional for us; not used in V1 (§5, D8) | SR §5; plan §8 |
| **13 May 2027** | **Core obligations take effect:** notice, consent, security, breach notice, retention, rights, children, cross-border | Everything in §5 must be live by then. We build it into V1 | SR §5; plan §8 |
| Until 13 May 2027 | IT Act s.43A and the SPDI Rules 2011 keep applying (majority view; see §3) | Privacy policy, grievance officer, written consent for sensitive data | §3 |
| In force since 2022 | CERT-In Directions: report incidents within **6 hours**; keep logs **180 days in India** | §10 and `regulatory-boundaries.md` | SR §5; plan §8 |

## 3. Before 13 May 2027: the law in force at launch

- **Which regime applies.** Most commentary says Act s.44(2), which deletes IT Act s.43A, is in the 18-month tranche. On that view s.43A and the SPDI Rules 2011 apply until 13 May 2027 ([taxmann](https://www.taxmann.com/post/blog/spdi-rules-vs-dpdp-act), [KSK](https://ksandk.com/data-protection-and-data-privacy/what-happens-spdi-rules-after-dpdp-enforcement/)). One law-firm alert lists the omission as immediate ([AMSS alert](https://www.amsshardul.com/wp-content/uploads/2025/11/Regulatory-Alert-Enforcement-of-DPDP-Act-and-Notification-of-DPDP-Rules.pdf)). **Not verified — confirm with counsel.**
- **Why it matters.** Bank-statement contents and financial answers are likely "sensitive personal data or information" under the SPDI Rules.
- **What the SPDI Rules expect.** This summary is not verified in this research; counsel to confirm:
  - a published privacy policy;
  - consent in writing (electronic counts) before collecting sensitive data;
  - use limited to the stated purpose;
  - a grievance officer named on the website, who resolves complaints within one month;
  - "reasonable security practices".
- **Our approach.** The DPDP build already covers these, on three conditions:
  1. The privacy policy is live on paisaroll.com **before the closed beta**.
  2. A grievance officer is named **before the closed beta** (`docs/plans/accounts-checklist.md`, item 17).
  3. The statement upload keeps its own consent tick on every upload (`consents.md`, purpose `statement_processing`).

## 4. Roles

| Role | Who | Notes |
|---|---|---|
| Data Fiduciary | The PaisaRoll company (legal name from the accounts checklist, item 1) | Signs every vendor contract |
| Data Principals | Users aged 18+ | Under-18s blocked (plan §2.3) |
| Data Processors | Vendors in §7 | Each needs a valid contract (Act s.8(2)) |
| Contact person for data questions / Grievance Officer | Named by the business before beta. Proposed address: `grievance@paisaroll.com` | Published in the app and on the website (Rule 9). Named in every reply to a rights request |
| Data Protection Officer | Only required for a Significant Data Fiduciary (Act s.10) | Not required now |
| Incident lead | Engineering on call (runbook in `docs/engineering/runbooks/`, WS4) | Starts the CERT-In and DPDP clocks (§10) |
| Consent Manager | None in V1 | Monitor (§5, D8) |

## 5. Every obligation, mapped to PaisaRoll

Workstream short names: WS1 engine · WS2 backend platform · WS3 mobile foundation · WS4 infra · WS5 statement parser · WS6 backend domain · WS7 mobile onboarding → Home · WS8 mobile Spends/Goals/Insights/Rewards/You · WS9 QA and release · WS10 admin · Orch orchestrator.

| # | Obligation | Source | What we build | Data flow | Owner | Test (done when) |
|---|---|---|---|---|---|---|
| D1 | **Notice before consent.** It must stand alone, in plain language, and itemise each piece of data and its purpose. It must describe the service the data enables, and say how to withdraw consent, use your rights and complain to the Board | Act s.5; Rule 3; DR §B | At "Save my plan" (journey stage 3), a notice screen comes **before** the consent ticks. The same notice is in You → Privacy & consents and at paisaroll.com/privacy. Text: `consents.md` §4.1 | `content` table (versioned) → app. The ledger stores the notice version (`consents.document_version`; text hash Proposed, `consents.md` §12 C2) | Orch (copy, contracts); WS3 (screen); WS8 (Settings) | RNTL snapshot shows every data row plus the withdraw, rights and Board links. The API rejects a grant whose MAJOR `document_version` isn't current. Maestro: the notice is visible before the ticks |
| D2 | **Notice language.** Users must be able to read the notice in English or any Eighth Schedule language | Act s.5(3); SR §5 | English at launch, with every string externalised (plan D10). **Proposed:** a Hindi notice before 13 May 2027. Whether all 22 languages must be offered is **not verified — counsel** | i18n files | Orch; legal | Notice keys exist in i18n. Hindi copy is reviewed before 13 May 2027 |
| D3 | **Notice for data collected earlier** | Act s.5(2) | The early-access list from paisaroll.com (D16) was collected under the website's own sign-up text. The beta invite (1) carries a short notice and opt-out, and (2) uses only what that text allowed. **Business: check what the website told sign-ups.** No web-quiz data is imported (D16) | Website list → invite message | Business; WS9 (beta invites) | Legal approves the invite template. Opt-outs are removed from the list |
| D4 | **Valid consent for each purpose.** Free, specific, informed, unconditional and unambiguous, given by a clear affirmative action. No pre-ticked boxes. Optional purposes are never bundled with required ones | Act s.6(1)–(2); DR §B | Two required ticks (SH §4.2; plan §3 B). Optional purposes default to off: reminders, analytics, parser improvement, statement (per upload) | App → `VerifyOtpRequest.consents` at sign-up, then `PUT /consents/{type}` → `consents` ledger | WS2 (ledger API); WS3 (UI) | The API returns an error if a required consent is missing. Optional purposes default to false. Unit test: no checkbox starts checked |
| D5 | **Collect only what's needed** | Act s.6(1) | No PAN, SMS, contacts, photos or location in V1 (plan rule 8). Email is optional. Salary is asked once (plan §2.3) | — | Orch; WS3 | CI checks the merged Android manifest and iOS Info.plist against the allow-list in `store-policies.md` §8 |
| D6 | **Prove consent.** The Fiduciary must be able to show a notice was given and consent was given | Act s.6(10) | Append-only ledger: purpose, notice version and hash, time, device, IP, app version (SH §4.2) and more (`consents.md` §6) | `consents` table | WS2 | Integration test: every grant and withdrawal row has every field. The app's database role has no `UPDATE` or `DELETE` on the ledger |
| D7 | **Withdrawal as easy as giving.** On withdrawal, the Fiduciary and its processors stop within a reasonable time | Act s.6(4)–(6) | Toggles in You → Privacy & consents: one tap plus a confirm. Analytics withdrawal triggers deletion in PostHog. Withdrawing a required consent leads into account deletion | App → API → jobs → processors | WS8; WS2; WS6 | E2E with a mock PostHog: after withdrawal no events are sent, and the deletion job is queued |
| D8 | **Consent Managers** | Act s.6(7)–(9); Rule 4 | Not integrated in V1. Whether a Fiduciary must accept consent managed through a Consent Manager is **not verified** | — | Legal | Legal answer recorded in §12 |
| D9 | **Legitimate uses without consent** (narrow list) | Act s.7 | **Proposed:** sending an OTP to the number the user typed relies on the user's own request (s.7(a)). Everything else rests on consent | — | Legal sign-off | Sign-off recorded |
| D10 | **Accurate and complete data** when it drives decisions about the user | Act s.8(3) | Users can edit every answer, and edits trigger recalculation (plan §3 G). "Not sure" is stored as unknown, never 0 (plan rule 2). Assessments carry `engine_version` and `benchmark_version` | Profile → engine → `assessments` | WS1; WS8 | Editing the profile creates a new assessment version with the new inputs |
| D11 | **Reasonable security safeguards.** Secondary summaries list: encryption, masking or tokens; access control; logs and monitoring; backups; logs kept at least 1 year; security terms in processor contracts | Act s.8(5); Rule 6 ([EY](https://www.ey.com/en_in/insights/cybersecurity/transforming-data-privacy-digital-personal-data-protection-rules-2025), [DSCI](https://www.dsci.in/files/content/knowledge-centre/2025/Insight-Brief-on-DPDP-Rules.pdf)) | The plan §8 baseline:<br>• TLS everywhere; private-IP database.<br>• Phone numbers encrypted in the app layer, with an HMAC for lookups.<br>• Secret Manager; no service-account keys in our projects (WIF, WS4 README).<br>• Admin behind IAP, with a masked support view and reason-logged reveals.<br>• Daily backups plus PITR (WS4).<br>• Pino redaction.<br>• Security clauses in every DPA (§7) | All systems | WS2; WS4; WS10 | Authorisation/IDOR suite green. Log-redaction tests (no phone, OTP or token). Restore drill. External pen test before public launch (plan §8) |
| D12 | **Breach notice.** Tell each affected user without delay. Tell the Board without delay, then send a detailed report within 72 hours | Act s.8(6); Rule 7; SR §5 | Runbook in §10, with message templates | Incident lead → contact person → users and Board | Incident lead (WS4 runbook); business contact person | Tabletop drill before beta. Templates stored in `content`. Contact list current |
| D13 | **Erase data** when consent is withdrawn or the purpose is over, and make processors erase too, unless a law requires keeping it | Act s.8(7)–(8); Rule 8 | Account deletion 30 days after the request, cancellable until then (conflict-log 62). Deletion requests go to processors. Backups expire on schedule (`retention.md` §6–7) | Deletion job → every table → PostHog, RevenueCat | WS2; WS6 | A schema test lists every table with a `user_id`; each one must have a deletion rule. Processor deletion calls are mocked and asserted |
| D14 | **Keep processing logs at least 1 year** | Rule 8(3); SR §5 | Cloud Logging bucket in `asia-south1`, kept **400 days** (WS4 `modules/logging`). `audit_log` and the consent ledger are append-only | Services → log bucket | WS4; WS10 | Terraform check: `retention_days = 400`. No role can delete `audit_log` rows |
| D15 | **Publish a contact** who can answer questions about processing | Act s.8(9); Rule 9 | Name and email in the app (You → Help → Privacy contact) and on paisaroll.com/privacy. Every reply to a rights request names them | — | Business; WS8 | Link check in release QA. Reply templates include the contact |
| D16 | **Handle grievances.** Users must complain to us first; the Rules set a 90-day maximum | Act s.8(10), s.13; rights rule (SR §5: 90 days) | Admin privacy and grievance queue with SLA timers (plan §3 I). **Proposed SLA:** acknowledge within 48 hours, resolve within 30 days, never beyond 90 | WhatsApp / email / web → admin queue | WS10; business | Overdue items raise an alert (test with a fake clock) |
| D17 | **Right to access.** A summary of the data and the processing, plus the identity of every Fiduciary and Processor it was shared with | Act s.11 | Data export in the app; target 72 hours (SH §14.2; plan §3 G). It includes the processor list (§7) and a plain explanation of how the money level is worked out. The internal score is **not** included (plan rule 1; question L7 in §12) | Export job → private bucket → in-app download | WS2 | The export contains every user-linked table, the consent history and the processor list. No `score` field anywhere (contract test) |
| D18 | **Correct, complete, update or erase** | Act s.12 | Edit screens for profile, plan inputs, salary, entries and goals. Delete account (OTP; 30 days) in the app and on the web (plan §3 G) | App / web → API | WS8; WS2 | Maestro: edit flow and delete flow. The web deletion page is tested (`docs/infra/website-setup.md` §5) |
| D19 | **Nominate someone** to use your rights after death or incapacity | Act s.14 | **Gap: the plan has no nominee feature.** **Proposed:** support records a nomination through the grievance channel (name, relationship, phone), stored in admin. An in-app form can come later | Grievance channel → admin | Business; WS10 | Admin can record and view a nominee. The export includes it |
| D20 | **Children:** verifiable parental consent; no tracking or targeted ads aimed at children | Act s.9; Rule 10 | Under-18s are blocked (plan §2.3). The quiz's age answer blocks under-18s. **Gap:** the skip path (D2) never asks age. **Proposed:** a required "I'm 18 or older" confirmation on the consent screen (`consents.md` §9) | Quiz / consent screen → API | WS7; WS3; WS2 | Age 17 → blocked screen; the API rejects the profile. The skip path can't continue without the confirmation |
| D21 | **Use processors only under a valid contract** | Act s.8(2) | Processor list and contract register (§7) | — | Business; legal | Every row in §7 has a contract recorded before beta |
| D22 | **Transfers outside India** are allowed unless the government restricts a country. Stricter sector laws still apply | Act s.16; cross-border rule; SR §7 | §8 | — | Legal | Restricted-country notifications checked every quarter |
| D23 | **Significant Data Fiduciary duties** (only if designated) | Act s.10; SDF rule | §9 | — | Legal | — |
| D24 | **Government and Board requests for information** | Act s.36; Rules | Legal handles requests. The 1-year logs (D14) support answers | — | Legal | Request log kept |
| D25 | **Duties of users** (for example, no false information or frivolous complaints) | Act s.15 | Mentioned in the Terms | — | Legal | Terms reviewed |

**Proposed: a short impact assessment (DPIA)** for three flows before beta: statement parsing, product analytics, and referral fraud markers. The law does not require one unless we are designated an SDF.

## 6. Data flow

```
User's phone (app, 18+)
 ├─ stays on the phone: voice → text (on-device recognition), encrypted SQLite outbox,
 │   tokens in Keychain/Keystore. No SMS, contacts, photos or phone location read.
 ├─ HTTPS (certificate pinning) → api.paisaroll.com
 │     Google Cloud load balancer + Cloud Armor (Mumbai) → Cloud Run "api" → Cloud SQL (Mumbai)
 │        ├─ backups and PITR logs → asia-south2 (Delhi)
 │        ├─ statement PDF → Cloud Run "statement-parser" (internal, in memory, discarded)
 │        ├─ login code → MSG91 (SMS); WhatsApp (Meta) only as fallback after the 2nd resend
 │        ├─ push → Expo Push Service → FCM (Android) / APNs (iOS)
 │        ├─ device-integrity token → verified with Google (Play Integrity) / Apple (App Attest)
 │        └─ logs → Cloud Logging bucket in asia-south1 (400 days)
 ├─ crash reports (scrubbed) → Sentry
 ├─ usage events, only with analytics consent → PostHog EU
 ├─ Plus purchases (flag off in V1) → App Store / Google Play → RevenueCat
 └─ install referrer (Android) ← Google Play
Staff → admin.paisaroll.com (IAP: Google sign-in allow-list) → admin-api (masked; reveals logged)
Support → WhatsApp Business chat / phone line (provider not chosen) → support staff
```

| Flow | Personal data | From → to | Where stored or processed | Purpose (`consents.md`) | Kept (`retention.md`) |
|---|---|---|---|---|---|
| Sign-up and login | Mobile, OTP (hashed), device ID, IP | App → API → MSG91 / Meta | India (GCP); vendors §7 | `terms_privacy`, `account_updates` | OTP hash: minutes. Request metadata: 400 days |
| Quiz and plan | Age, city, salary, expenses, insurance yes/no, savings, investments, loans | App → API | GCP Mumbai | `terms_privacy` | While the account is open |
| Tracking | Entries, balance, goals, bills, notes | App (outbox) → API | GCP Mumbai | `terms_privacy` | While the account is open |
| Statement upload | PDF and optional password (memory only); extracted rows | App → API → parser | GCP Mumbai, in memory | `statement_processing` (per upload) | File: seconds. Derived data: see `retention.md` §5 |
| Reminders | Push token, whether you logged today | API → Expo → FCM / APNs | Expo (US), Google, Apple | `reminders` | Token: while logged in |
| Analytics | Pseudonymous user ID, event names, banded amounts | App → PostHog | EU | `analytics` (optional) | Proposed 12 months; deleted on withdrawal |
| Crash reports | Device model, OS, app version, stack trace (scrubbed) | App / API → Sentry | EU (proposed region) | `terms_privacy` (Proposed — legal sign-off) | Vendor retention (≤ 90 days, to confirm) |
| Referrals | Referral code, referrer–friend link, device and integrity results | App → API | GCP Mumbai | `terms_privacy` (the user enters a code voluntarily) | While the account is open; fraud markers Proposed 12 months after deletion |
| Admin support | Masked profile; reveal reason | Staff → admin-api | GCP Mumbai | `terms_privacy` | `audit_log` (Proposed 3 years) |
| Support chats and calls | Phone, messages, recordings | User → WhatsApp / phone provider | Meta; provider not chosen | User-initiated | Proposed: chats 1 year, recordings 90 days |

## 7. Data Processors

Contract status is unknown for every row. Before beta, legal records which agreement was accepted (version and date) and checks that it includes security terms (Rule 6, contract clause). "Region" is what we know; anything marked *not verified* must be asked of the vendor in writing.

| Processor | What it does for us | Personal data it gets | Region | Leaves India? | Active in V1 |
|---|---|---|---|---|---|
| **Google Cloud** | Hosting: Cloud Run, Cloud SQL, Logging, Secret Manager, IAP | Everything we store | `asia-south1` Mumbai; backups `asia-south2` Delhi (plan §7; WS4 README) | No (core data) | Yes |
| **MSG91** | SMS login codes (DLT-registered) | Mobile number, message text containing the OTP | Indian company; data location *not verified* | *Not verified* | Yes |
| **Meta (WhatsApp Business Platform)** | WhatsApp OTP fallback; support chat | Mobile number, OTP message, support chat content | *Not verified* (likely outside India) | Likely | Yes |
| **Expo (Expo Push Service, EAS Update)** | Relays push to FCM/APNs; serves over-the-air app updates | Push token, notification text (never balance or salary: plan §4), IP and device details on update checks | US company; *not verified* | Yes | Yes |
| **Google Firebase Cloud Messaging** | Android push delivery | FCM token, notification payload | Global | Yes | Yes |
| **Apple Push Notification service** | iOS push delivery | Device token, notification payload | Global | Yes | Yes |
| **Sentry** | Crash and error reports (app and API), PII scrubbing on | Device model, OS, app version, stack traces and the internal user UUID (pseudonymous; `observability.md` §5). **Proposed:** no IP stored | EU or US, fixed when the org is created. **Proposed: EU** | Yes | Yes |
| **PostHog (EU Cloud)** | Product analytics, only with consent | Pseudonymous user ID, event names, banded amounts (no phone, name or email; autocapture and replay off: plan §6) | EU (plan §6) | Yes | Yes, optional |
| **RevenueCat** | Plus subscription state (flag off) | App user ID (pseudonymous), store receipts | US company; *not verified* | Yes | Only when Plus is switched on. **Proposed:** don't initialise the SDK while `plus_enabled=false` |
| **Google Play Integrity / Apple App Attest** | Device-integrity verdicts (referral fraud, SMS-pumping defence) | Integrity token, app and device verdict | Global | Yes | Yes |
| **Google Play Install Referrer** | Tells the app which referral link led to the install | Referrer string (referral code only) | Global | Yes | Yes (Android) |
| **Telephony provider** (not chosen) | Support phone line, 9am–9pm (D12) | Caller number, call logs, recordings if enabled | *Unknown* | *Unknown* | Yes |
| **WhatsApp support inbox tool** (not chosen) | Lets several agents answer the support number | Chats, phone numbers | *Unknown* | *Unknown* | If chosen |
| **Google Workspace** (if chosen, D18 / Q12) | Staff email, which may contain user emails | Whatever users send us | *Not verified* | Likely | If chosen |

Not processors of user data, but listed so nobody adds user data there: **GitHub** (source code only; never real personal data: CLAUDE.md §9), **EAS Build** (builds only), the **password manager** (staff credentials only).

## 8. Cross-border transfer

- **The rule.** The Act allows transfers outside India unless the government restricts a country by notification (Act s.16). SR §7 notes no restricted list was found; **check again before launch**.
- **Stricter sector laws still win.** Phase 2 loan referrals bring RBI's rule that lending data stays on servers in India (SR §5; `regulatory-boundaries.md`).
- **What we do:**
  1. Core data never leaves India. Tables, backups and logs are in Mumbai/Delhi (WS4 README: secrets replicated only in India; logs in `asia-south1`). One caveat: without a Google Cloud organisation, admin activity audit logs stay in the global bucket (open question Q12).
  2. Vendors abroad get only identifiers and minimum content: push tokens, scrubbed crash reports, pseudonymous analytics IDs.
  3. The privacy policy lists each vendor and its country.
  4. Legal re-checks for restricted-country notifications every quarter.
- **Option to check:** whether Meta's Cloud API offers local data storage in India for the WhatsApp number. Not researched.

## 9. Significant Data Fiduciary (SDF)

- **How it happens.** The government designates SDFs based on things like data volume and sensitivity and risk to users' rights (Act s.10). We have not been designated.
- **What it would add** (SR §5): a Data Protection Officer based in India; an independent data auditor; an annual impact assessment and audit; algorithm due diligence; possibly local storage of specified data.
- **Why it could happen later.** PaisaRoll processes financial data for many people.
- **What we do:** keep the processing records (D6, D14) and the DPIA (§5) current so a designation can be met quickly. Legal watches notifications.

## 10. Breach response (DPDP + CERT-In)

Two separate clocks run: CERT-In (6 hours) and DPDP (without delay; detailed report to the Board within 72 hours).

| Step | When | Who | What |
|---|---|---|---|
| 1. Detect and log | Time zero = when we become aware | Incident lead | Open an incident record (time, systems, data types, estimated users). Preserve logs: the 400-day bucket already keeps them |
| 2. Triage | Within 1 hour | Incident lead + Orch | Is personal data affected? Is it a CERT-In reportable incident? (The type list is in the 2022 Directions; counsel confirms) |
| 3. CERT-In report | **Within 6 hours** of noticing | Incident lead | Report to CERT-In (incident email `incident@cert-in.org.in` — verify on cert-in.org.in; not verified in this research) (SR §5) |
| 4. Tell the Board | Without delay | Contact person + legal | Initial intimation through the Board's channel. The channel is **not verified**: the Board was not publicly constituted as of 22 Nov 2026 (SR §5) |
| 5. Tell affected users | Without delay | Contact person; WS6 sends | In-app message + push (+ SMS only with a DLT template). Per secondary summaries of Rule 7, the message covers: what happened (nature, extent, timing); likely consequences for them; what we've done; what they can do to protect themselves; who to contact. Template in `content`. *Contents not verified against the Gazette* |
| 6. Detailed report to the Board | **Within 72 hours** of becoming aware (or longer if the Board allows on request) | Contact person + legal | Updated facts, cause, mitigation, findings, and a report on the user notifications (secondary summaries; *verify*) |
| 7. Fix and review | After containment | Incident lead | Post-incident review; new tests; update this doc and the runbook |

Before beta: run one tabletop drill (D12) and keep the contact list (incident lead, contact person, legal, CERT-In point of contact) current.

## 11. Penalties (context)

Maximum penalties under the Act's schedule (SR §5):
- ₹250 crore for failing to keep reasonable security safeguards;
- ₹200 crore for breach-notice failures or children's-data failures;
- ₹150 crore for a Significant Data Fiduciary's additional duties (not expected to apply to PaisaRoll at launch);
- ₹50 crore for anything else.

## 12. Open questions for legal

| # | Question | Proposed answer |
|---|---|---|
| L1 | Do s.43A and the SPDI Rules apply until 13 May 2027? (§3) | Assume yes; meet both |
| L2 | Is one required tick for "Terms + Privacy Notice" valid consent for core processing, or does the notice need its own "I consent" action? | Keep the two SH ticks, with wording that separates agreeing to the Terms from consenting to processing (`consents.md` §4.1) |
| L3 | Must the `account_updates` tick (SMS/WhatsApp account messages) stay required, when V1 sends only OTPs the user asks for? | Keep required per SH §4.2 unless counsel says otherwise |
| L4 | Can crash reporting (Sentry, scrubbed, carrying only the internal user UUID) sit under the core purpose? | Yes, disclosed in the notice |
| L5 | Analytics: opt-in PostHog plus anonymous pre-sign-up counters, and aggregate KPIs from our own database (possibly the statistical-purpose exemption, Act s.17(2)(b)) | `consents.md` §10 |
| L6 | Rule 8(3) "keep logs and associated personal data 1 year" vs erasure on request: may we erase account data within 30 days and keep only logs, the ledger and audit entries for the minimum period? | Yes (`retention.md` §2) |
| L7 | Does the access right (s.11) require exporting the internal score, which the product never shows (plan rule 1)? | No. Export the inputs, identity and plan, and explain the assessment in words |
| L8 | Fraud markers (HMAC of phone and device) kept 12 months after deletion to stop referral abuse: allowed under the notice? | Yes, if disclosed |
| L9 | Does the Consumer Protection (E-Commerce) Rules 2020 grievance-officer duty apply (48-hour acknowledgement; 1-month resolution)? | Not researched. Use those SLAs anyway (D16) |
| L10 | Must the notice be offered in all Eighth Schedule languages? (D2) | English + Hindi before 13 May 2027 |
| L11 | Is the age self-declaration enough due diligence for the 18+ gate? (D20) | Yes for V1 |
| L12 | Which exact CERT-In incident types and which reporting channel apply to us? | Counsel confirms before beta |

## 13. Sources

- **Repo:**
  - plan §2.3 (age), §3 (features), §6 (stack), §7 (infra), §8 (compliance), §12 (timeline);
  - SR §5 (DPDP dates, breach, retention, rights, SDF, penalties, CERT-In), §7 (PostHog regions, cross-border);
  - DR §B (s.6 and Rule 3 wording);
  - SH §4.2, §14.2, §16, §18.1;
  - WS4 README and `infra/terraform/modules/logging` (400 days), `modules/cloudsql-postgres` (30 backups, 7-day PITR).
- **Rule numbering conflicts:** [dpdpa.dcomply.in/rules](https://dpdpa.dcomply.in/rules/) (its own table and body text disagree on Rules 12–15 and 22–23).
- **Rule 6 and Rule 7 summaries:** [EY](https://www.ey.com/en_in/insights/cybersecurity/transforming-data-privacy-digital-personal-data-protection-rules-2025), [DSCI insight brief](https://www.dsci.in/files/content/knowledge-centre/2025/Insight-Brief-on-DPDP-Rules.pdf), [dpdpa.com Rule 6](https://www.dpdpa.com/dpdparules/rule6.html), [dpdpa.com Rule 7](https://dpdpa.com/dpdparules/rule7.html). dpdpa.com reproduces the text but is not the official source.
- **s.43A / SPDI transition:** [taxmann](https://www.taxmann.com/post/blog/spdi-rules-vs-dpdp-act), [KSK](https://ksandk.com/data-protection-and-data-privacy/what-happens-spdi-rules-after-dpdp-enforcement/), [Linklaters](https://www.linklaters.com/insights/data-protected/data-protected---india), [AMSS alert (conflicting)](https://www.amsshardul.com/wp-content/uploads/2025/11/Regulatory-Alert-Enforcement-of-DPDP-Act-and-Notification-of-DPDP-Rules.pdf).
