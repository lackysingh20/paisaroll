# App Store privacy labels: draft answers

> **DRAFT for business and legal review. Not submitted. Not legal advice.**
> Draft 1 · 2026-12-15 · Prepared by WS9. The owner fills in App Privacy in App Store Connect (business-run, [cicd.md](../../infra/cicd.md) §6), after Apple approves the organisation account (D9).
> Derived from the [privacy data map](../privacy-data-map.md) (DM-… IDs) and [store-policies.md](../../compliance/store-policies.md) §7–§8, §10, §12. Category and purpose names follow store-policies §7; check them on the live form when filling it in (*not verified*).
> **Evidence:** [store-data-safety.md](../../compliance/store-data-safety.md) (2026-12-27) gives the file that proves each answer, and seven places where the code and this draft disagree.

## 1. Before filling it in

- [ ] The [data map](../privacy-data-map.md) has been re-checked against the release-candidate build; rows still marked **Spec** are built or removed from these answers.
- [ ] The privacy policy is live at `https://paisaroll.com/privacy` (store-policies §13).
- [ ] The app's privacy manifest (`PrivacyInfo.xcprivacy`, set through `ios.privacyManifests`) agrees with these answers, and each SDK's own manifest is included (store-policies §10; WS3).
- [ ] Counsel has answered open question Q24 (the rows marked **Proposed** below) and Q5.

## 2. Overview

| Question (paraphrased) | Draft answer | Basis |
|---|---|---|
| Do you or your third-party partners collect data from this app? | **Yes** | Data map §2 |
| Is any data used to track the user? | **No.** We don't link our data with other companies' data for advertising and don't share it with data brokers. No IDFA, no App Tracking Transparency prompt; `NSUserTrackingUsageDescription` is on the blocked list | store-policies §7–§8 |
| Third-party advertising | **None** | Product: no ads in V1 |

## 3. Data types

"Linked" means linked to the user's identity. Where some data of a type is linked and some isn't, the draft declares **Linked** (the stricter answer).

| Apple category → type | Collected | Linked | Tracking | Purposes | Data map | Note |
|---|---|---|---|---|---|---|
| Contact Info → Phone Number | Yes | Linked | No | App Functionality; Developer's Advertising or Marketing (**Proposed**, A1) | DM-01, DM-02 | Marketing only for users who tick `marketing` |
| Contact Info → Name | Yes | Linked | No | App Functionality | DM-03 | |
| Contact Info → Email Address | Yes | Linked | No | App Functionality; Developer's Advertising or Marketing (**Proposed**, A1) | DM-04 | Optional field |
| Financial Info → Other Financial Info | Yes | Linked | No | App Functionality | DM-14, DM-15, DM-17, DM-18, DM-20 | Salary, spends, savings, investments, loans, insurance answers, balance, goals, bills |
| User Content → Other User Content | Yes | Linked | No | App Functionality | DM-16, DM-25 | Spend text and notes, goal and bill names (linked); parser corrections are stored without a user ID |
| Identifiers → User ID | Yes | Linked | No | App Functionality | DM-05 | Internal UUID |
| Identifiers → Device ID | Yes | Linked | No | App Functionality | DM-06, DM-24 | App-made install ID and push token; never IDFA or a hardware ID. The app doesn't collect a push token yet (DM-24; conflict-log 107, E36) |
| Usage Data → Product Interaction | Yes | Linked | No | Analytics | DM-27, DM-28 | PostHog events only with `analytics` (linked by user UUID); anonymous step counters before sign-up (not linked). Fact for counsel (conflict-log 107, E32): PostHog can receive more than DM-27 lists, including cover held, money identity, deficit, loan type, and OS and app version (data map §2.4 notes) |
| Diagnostics → Crash Data | Yes | Linked | No | App Functionality | DM-26 | Sentry; the internal user ID after sign-in, none before. Built in the app (`core/telemetry/sentry.ts`); active once a store build sets its DSN. It starts before sign-in (release gate G-5; conflict-log 107, E35) |
| Diagnostics → Performance Data | Decide | — | — | — | DM-26 | store-policies §7 lists it. Declare only if the app's Sentry set-up sends performance data; observability §5 turns tracing off on the server (**Proposed**) and says nothing for the app. Fact (conflict-log 107, E34): the app's Sentry set-up sends errors only, no performance data (`core/telemetry/sentry.ts`). The answer stays with counsel |
| Diagnostics → Other Diagnostic Data | Yes | Linked | No | App Functionality | DM-08 | Device model, OS and app version (**Proposed**, A4) |
| Other Data → Other Data Types | Yes | Linked | No | App Functionality | DM-13, DM-22, DM-23 | Age and city (store-policies §7); coins, streaks, badges and referral links (**Proposed**, A6) |
| Purchases → Purchase History | No | — | — | — | DM-33 | Declare only in the release that turns Plus on |

**Not collected:** Health & Fitness; Payment Info; Credit Info; Precise and Coarse Location; Sensitive Info; Contacts; Emails or Text Messages; Photos or Videos; Audio Data; Gameplay Content; Customer Support; Browsing History; Search History; Advertising Data; Other Usage Data; Surroundings; Body; Physical Address; Other User Contact Info.

Notes:
- **Statement PDF:** not "collected" under Apple's exception for data kept only as long as needed to serve the request in real time; what the user applies from it is Financial Info above (store-policies §7; DM-19, DM-20).
- **Audio:** speech becomes text on the phone and the mic is shown only where on-device recognition exists (store-policies §8; Q15 still open). If Q15 allows cloud recognition, add Audio Data.
- **Customer Support:** support happens in WhatsApp or by phone, outside the app (DM-32), so it isn't collected through the app (**Proposed**; confirm with counsel).
- **IP address:** kept for security and consent records, never used to work out location (A3; *not verified* whether Apple wants it declared).

## 4. To confirm on the live form

| # | Check | Why |
|---|---|---|
| A-F1 | Category, type and purpose names | This draft follows store-policies §7, which paraphrases Apple's page |
| A-F2 | Whether "linked" is answered per type or per purpose | Decides how mixed rows (Product Interaction, Other User Content) are entered |
| A-F3 | Performance Data | Depends on the app's Sentry settings (WS3) |
| A-F4 | Age rating: content-based answers vs choosing 18+ | store-policies §12, S3; counsel advises |

## 5. Differences from store-policies §7

The same additions as the Play draft (data map §5, A1–A7), labelled **Proposed** above and listed in open question Q24. Store-policies §7 and both drafts are updated together once counsel answers.

## 6. When to update

Before any release that adds a data type or processor, turns Plus on, changes the Sentry, PostHog, push or microphone behaviour described here, or turns on a Phase 2 flag (store-policies §7 "Update triggers"). The privacy manifest changes in the same release.
