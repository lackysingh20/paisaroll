# Google Play Data safety: draft answers

> **DRAFT for business and legal review. Not submitted. Not legal advice.**
> Draft 1 · 2026-12-15 · Prepared by WS9. The owner fills in the form in the Play Console (business-run, [cicd.md](../../infra/cicd.md) §6).
> Derived from the [privacy data map](../privacy-data-map.md) (DM-… IDs) and [store-policies.md](../../compliance/store-policies.md) §5, §7–§8, §12. Form questions are paraphrased from those docs, not copied from the live form; wording, options and order must be checked on the live form when filling it in (*not verified*).
> **Evidence:** [store-data-safety.md](../../compliance/store-data-safety.md) (2026-12-27) gives the file that proves each answer, and seven places where the code and this draft disagree.

## 1. Before filling it in

- [ ] The [data map](../privacy-data-map.md) has been re-checked against the release-candidate build. Rows still marked **Spec** there are either built or removed from these answers.
- [ ] The web deletion page `https://paisaroll.com/delete-account` (W-01) is live ([website-setup.md](../../infra/website-setup.md) §5).
- [ ] The privacy policy is live at `https://paisaroll.com/privacy` (store-policies §13).
- [ ] Counsel has answered open question Q24 (the rows marked **Proposed** below) and Q5.
- [ ] Plus is off and declared as no in-app purchases (store-policies §6).

## 2. Overview questions

| Question (paraphrased) | Draft answer | Basis |
|---|---|---|
| Does the app collect or share any of the required user data types? | **Yes** | Data map §2 |
| Is all user data the app collects encrypted in transit? | **Yes** | HTTPS only: the app's API URL is `https://` and the edge requires TLS 1.2+ ([MASVS checklist](../masvs-l1-checklist.md) NETWORK-1). Confirm the release build has cleartext traffic off before answering |
| Can users ask for their data to be deleted? | **Yes**, in the app (You → Privacy & consents → Delete my account) and on the web | store-policies §5; retention §7 |
| Delete-account URL | `https://paisaroll.com/delete-account` | W-01; must be live first |
| How users create an account (if the form asks) | Mobile number with a one-time code. Pick the closest option offered (*not verified*) | auth-sessions.md |
| Is any data shared with third parties? | **No.** Every vendor is a service provider acting for us, which Play doesn't count as sharing | store-policies §7; dpdp §7 |
| Independent security review | **No** (not in V1) | store-policies §7 |
| Is the app designed for children / Families policy? | **No.** Target audience 18 and over | store-policies §12 |

## 3. Data types

"Required" means the user can't turn the collection off in the app. "Ephemeral" means processed in memory only and not stored.

| Play category → type | Collected | Shared | Ephemeral | Required or optional | Purposes | Data map | Note |
|---|---|---|---|---|---|---|---|
| Personal info → Name | Yes | No | No | Required | Account management | DM-03 | |
| Personal info → Email address | Yes | No | No | Optional | Account management; Developer communications (**Proposed**, A1) | DM-04 | Developer communications only for users who tick `marketing` |
| Personal info → User IDs | Yes | No | No | Required | Account management; Fraud prevention, security and compliance | DM-05 | Internal UUID |
| Personal info → Phone number | Yes | No | No | Required | Account management; App functionality; Fraud prevention, security and compliance; Developer communications (**Proposed**, A1) | DM-01, DM-02 | Sign-in codes go through MSG91 and, as a fallback, WhatsApp (service providers) |
| Personal info → Other info | Yes | No | No | Optional | App functionality | DM-13 | Age and city; "Prefer not to say" exists. Confirm "Other info" is the right type (store-policies §7, *not verified*) |
| Financial info → Other financial info | Yes | No | No | Required | App functionality | DM-14, DM-15, DM-17, DM-18, DM-20 | Salary, spends, savings, investments, loans, insurance answers, balance, goals, bills. "Not sure" is allowed, but the plan needs salary |
| Financial info → Purchase history | No | — | — | — | — | DM-33 | Declare only in the release that turns Plus on |
| Files and docs | Yes | No | **Yes** | Optional | App functionality | DM-19 | Bank statement PDF and its file password, read once in memory and never stored |
| App activity → App interactions | Yes | No | No | Required (**Proposed**, A2) | Analytics | DM-27, DM-28 | PostHog events are opt-in, but the anonymous step counters before sign-up are always sent, so the type can't be optional (*not verified*: check how the form treats mixed cases). Fact for counsel (conflict-log 107, E32): PostHog can receive more than DM-27 lists, including cover held, money identity, deficit, loan type, and OS and app version (data map §2.4 notes) |
| App activity → Other user-generated content | Yes | No | No | Optional | App functionality | DM-16, DM-25 | Spend text and notes, goal and bill names; anonymised parser corrections only with `parser_improvement` |
| App activity → Other actions | Yes | No | No | Required | App functionality; Fraud prevention, security and compliance | DM-22, DM-23 | Coins, streaks, badges, referrals (**Proposed**, A6) |
| App info and performance → Crash logs | Yes | No | No | Required | App functionality; Analytics | DM-26 | Sentry, scrubbed. Built in the app (`core/telemetry/sentry.ts`); active once a store build sets its DSN. It starts before sign-in (release gate G-5; conflict-log 107, E35) |
| App info and performance → Diagnostics | Yes | No | No | Required | App functionality | DM-26, DM-08 | Device model, OS and app version (**Proposed**, A4) |
| Device or other IDs | Yes | No | No | Required | App functionality; Fraud prevention, security and compliance | DM-06, DM-09, DM-24 | App-made install ID and the Expo push token. The app doesn't collect a push token yet (DM-24; conflict-log 107, E36). Never a hardware ID or advertising ID. Integrity verdicts folded in here (**Proposed**) |

**Not collected** (answer "No" for each): approximate and precise location; address and the sensitive personal-info types; user payment info; credit score; health and fitness; emails, SMS or MMS, other in-app messages; photos and videos; voice or sound recordings, music and other audio; calendar; contacts; in-app search history; installed apps; web browsing.

Notes on three of them:
- **Voice:** speech is turned into text on the phone; the mic is shown only where on-device recognition exists (store-policies §8; Q15 is still open). If Q15 is answered "allow cloud recognition", this answer changes.
- **SMS:** the Android SMS Retriever hands the app only our sign-in message, without an SMS permission; the app sends back only the code the user would type ([MASVS checklist](../masvs-l1-checklist.md) PRIVACY-1).
- **Location:** IP addresses are kept for security and consent records and never turned into a location (A3; check whether the form wants IP declared, *not verified*).

## 4. To confirm on the live form

| # | Check | Why |
|---|---|---|
| F1 | The exact list of types and purposes, and their wording | This draft paraphrases; Play changes the form (store-policies, header note) |
| F2 | Whether "Other info" fits age and city | store-policies §7 marks it *not verified* |
| F3 | How to answer a type that is opt-in for most users but always sent for some (App interactions) | A2 |
| F4 | Whether IP addresses need a declaration when never used for location | A3 |
| F5 | Where device model and OS version belong | A4 |
| F6 | The account-creation and deletion questions and the URL field | Play added these after store-policies §7 was written (*not verified*) |

## 5. Differences from store-policies §7

store-policies §7 is the orchestrator's mapping. This draft adds the rows the data map found (data map §5): marketing purposes (A1), anonymous counters (A2), IP (A3), device details (A4), parser corrections (A5), rewards and referrals (A6), the statement password (A7). Each is labelled **Proposed** above and listed in open question Q24. When counsel answers, store-policies §7 and this draft are updated together.

## 6. When to update

Re-submit before any release that adds a data type or processor, turns Plus on, integrates PostHog, Sentry, push or the microphone in a way that differs from this draft, or turns on a Phase 2 flag (`credit_bureau` and `lender_sharing` would make data **shared** and add Credit score) (store-policies §7 "Update triggers").
