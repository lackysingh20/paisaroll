# App Store and Google Play policy checklist

> **Not legal advice.** Store guidelines are paraphrased from Apple's and Google's public pages as read in December 2026. Both stores change them often, so re-check each linked page before every submission. Anything marked *not verified* must be confirmed on the live page or form.

Draft 1 · 6 Dec 2026 · Owner: orchestrator. WS3 handles the manifest, Info.plist and SDK settings; WS9 does release QA and the submission evidence; the owner and teammate fill in the console forms (plan §11 release row).

**Short names:** plan = `docs/plans/master-plan.md` · SH = Shugyo BRD · ASRG = [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) · Play = Google Play Console Help.

## 1. Summary

| Topic | Apple | Google | Status |
|---|---|---|---|
| Developer account | Organisation, with D-U-N-S (ASRG 5.1.1(ix)) | Organisation, with D-U-N-S | Not created (D14; `accounts-checklist.md` items 3, 6, 7) |
| Review risk | Money-management apps (ASRG 3.2.1(viii)) | Financial features declaration | Positioning in §3 |
| Account deletion | In the app (ASRG 5.1.1(v)) | In the app **and** a web link | §5 |
| Plus subscription | In-App Purchase (ASRG 3.1.1) through RevenueCat; flag off at launch | Play Billing through RevenueCat; flag off | §6 |
| Privacy forms | App Privacy details | Data safety form | §7 |
| Permissions | Microphone, speech recognition, notifications | Notifications, microphone, install referrer | §8 |
| Build targets | Xcode 26 / iOS 26 SDK | Target API 36 | §10 |
| Audience | 18+ in the app | Target audience 18+ | §12 |

App ID `com.paisaroll.app` on both stores (D20). Android launches first; iOS follows Apple's organisation approval (D9).

## 2. Developer accounts

**Apple**
- ASRG 5.1.1(ix): apps in highly regulated fields, financial services among them, or that need sensitive user information, should be submitted by a legal entity, not an individual. PaisaRoll collects salary, debts and spending, so enrol as an **organisation**.
- Organisation enrolment needs:
  - a legal entity (no trade names; sole proprietors enrol as individuals);
  - a D-U-N-S number;
  - a public website on the organisation's domain;
  - a work email on that domain;
  - an enrolling person with legal authority to bind the company ([Apple D-U-N-S help](https://developer.apple.com/support/D-U-N-S/); the website and work-email requirements are on Apple's [enrolment page](https://developer.apple.com/programs/enroll/)).
- Steps are in `accounts-checklist.md` item 7.

**Google**
- Organisation accounts need a D-U-N-S number, with no exemptions.
- The legal name and address must match Dun & Bradstreet's record and the payments profile.
- The developer email and phone are verified and must keep working ([Play answer 13628312](https://support.google.com/googleplay/android-developer/answer/13628312)).
- Steps are in `accounts-checklist.md` item 6.

**Closed-testing rule.**
- Personal developer accounts created after 13 Nov 2023 must run a closed test with at least **12 testers opted in for 14 continuous days** before applying for production ([Play answer 14151465](https://support.google.com/googleplay/android-developer/answer/14151465)).
- Organisation accounts are not subject to it. That is one more reason not to use a personal account.
- The D16 closed beta still runs, as a product choice.

## 3. Positioning and review risk

ASRG 3.2.1(viii) says apps for financial trading, investing or money management should be submitted by the financial institution performing those services. A reviewer could read "money-habits coach" as money management.

**Positioning statement** (use the same words in the review notes, the store description and the website):

> PaisaRoll is a personal budgeting and savings-habit app. Users enter their own salary and spends, and PaisaRoll turns them into a monthly plan, goals and streaks. PaisaRoll does not hold, move, lend, invest or manage anyone's money. It does not connect to bank accounts. It does not recommend or sell any financial product. It is not a bank, NBFC, insurer or SEBI-registered adviser.

| Do | Don't |
|---|---|
| "Budget", "plan your salary", "track spends", "build a savings habit" | "Manage your money", "grow your wealth", "invest smarter", "best returns" |
| Say the investing line is an amount the user could set aside (`regulatory-boundaries.md` §2) | Name or rank any fund, stock, insurer or policy (product rule 6) |
| Show the disclaimer in the app and in the store description | Mention loans, credit scores or cards in V1 (plan C6) |

If Apple still rejects under 3.2.1(viii), reply through App Review with the positioning statement and the organisation's details. Precedent for other budgeting apps is not documented here (*not verified*).

## 4. Review notes and demo account

Both stores need full access to every feature for review (ASRG 2.1; Play's app access declaration). Reviewers can't receive our SMS, so they need a demo account.

**Demo account (Proposed):**
- One phone number the company owns, so no real person's data is involved. It is listed on the API's review allow-list.
- For that number only, the API accepts one fixed 6-digit code and sends no SMS.
- Every other rule still applies: rate limits, lockouts and the audit log.
- The code lives in Secret Manager (new secret, proposed name `review-demo-otp`; not in WS4's set yet, see §15). It goes into the review form only.
- Rotate the code after each review.
- Turn the allow-list off between reviews through `app_config` (WS2 builds; WS10 shows the switch).
- The account is seeded with a finished quiz, a month of entries, a goal and a bill, so reviewers see a populated Home.

**Review notes template** (fill in, paste into App Store Connect "Notes" and Play "App access"):

```
What PaisaRoll does
PaisaRoll is a personal budgeting and savings-habit app for salaried people in India.
Users enter their own salary and spends; the app builds a monthly plan, goals and streaks.
It does not hold, move, lend or invest money, does not link bank accounts, and does not
recommend financial products. The company is not a bank, NBFC, insurer or investment adviser.

How to sign in
1. Tap "I already have an account".
2. Phone: <demo number>. Tap "Send code".
3. Code: <demo code>. No SMS is sent to this demo number.

What to try
- Home: the monthly plan and streak.
- Add a spend: type "lunch 240" or tap the mic (speech is converted on the device).
- Statement upload (optional): use the attached sample PDF; the file is read once and deleted.
- You > Privacy & consents: consent switches, Download my data, Delete my account.

Notes
- Plus (subscription) is switched off in this version; nothing is for sale.
- Coins are an in-app reward with no cash value and cannot be bought.
- The app is for users aged 18 and over and is distributed in India only.
Contact: <support email>, <support phone>
```

The sample statement must be synthetic (WS5 fixtures), never a real customer's (CLAUDE.md §9).

## 5. Account deletion

| Requirement | Apple (ASRG 5.1.1(v)) | Google ([Play answer 13327111](https://support.google.com/googleplay/android-developer/answer/13327111)) | PaisaRoll |
|---|---|---|---|
| In-app path | Required if the app supports account creation | A prominent in-app path, or an in-app link to the web resource | You → Privacy & consents → Delete my account (`prd-v1.md` §10.7) |
| Web path | Not required | **Required:** a working web page, entered in the Data safety form | `paisaroll.com/delete-account` (W-01; [`website-setup.md`](../infra/website-setup.md) §5) |
| Web page content | — | Names the app or developer as shown on Play; lets users ask without reinstalling; explains any extra steps (for example cancelling a subscription); says what data is kept, and for how long | §5 of `website-setup.md`; retention list from [`retention.md`](retention.md) §7 |
| Deletes the account, not just deactivates it | Yes | Yes | Erased on day 30 after the request (`retention.md` §7) |
| Subscriptions | Tell users how to cancel billing (Apple's "Offering account deletion in your app" guidance, which supports ASRG 5.1.1(v)) | Explain the subscription step | While Plus is off: none. When on: link to the store's subscription settings before deletion |

## 6. Payments

- **Plus** is a digital subscription, so it must use In-App Purchase on iOS (ASRG 3.1.1) and Play Billing on Android. RevenueCat wraps both (C5; conflict log #7). Plus is behind the `plusEnabled` flag, **off at launch**.
- **When Plus is switched on**, ASRG 3.1.2(a) applies to auto-renewing subscriptions:
  - ongoing value;
  - a clear statement of what the user gets;
  - price and period shown before purchase;
  - no feature taken away that the user already paid for.

  The paywall follows [`dark-patterns-checklist.md`](dark-patterns-checklist.md) §3 as well.
- **Coins** are earned only and never bought, and can't buy Plus (plan rule 7; `regulatory-boundaries.md` §5).
- Nothing in V1 links to an outside payment page. No external purchase links.
- Store forms: while Plus is off, declare **no in-app purchases** in Play's listing and set no price tiers in App Store Connect. Update both forms in the release that turns the flag on.

## 7. Privacy forms: Google Data safety and Apple App Privacy

**Definitions that matter.**
- **Google:**
  - "Collected" means sent off the device. Data processed only ephemerally is still declared in the form, marked as ephemeral.
  - Transfers to service providers acting for us are **not** "sharing".
  - Source: [Play answer 10787469](https://support.google.com/googleplay/android-developer/answer/10787469).
- **Apple:**
  - "Collect" excludes data kept only as long as needed to serve the request in real time.
  - "Tracking" means linking our data with other companies' data for ads, or sharing it with data brokers. We do neither.
  - Source: [Apple App Privacy details](https://developer.apple.com/app-store/app-privacy-details/).
- **Device IDs.** The app uses an **app-generated install ID** and the Expo push token. It never reads a hardware ID, IMEI, advertising ID or IDFA. `AD_ID` is removed from the Android manifest (§8).

**Mapping.** Purposes use each store's terms. "Linked" means linked to the user's identity (Apple).

| Our data | Google type · collected? · shared? · optional? · purpose | Apple type · linked? · tracking? · purpose |
|---|---|---|
| Mobile number | Personal info → Phone number · Yes · No · Required · Account management, App functionality, Fraud prevention | Contact Info → Phone Number · Linked · No · App Functionality |
| Name | Personal info → Name · Yes · No · Required · Account management | Contact Info → Name · Linked · No · App Functionality |
| Email (optional) | Personal info → Email address · Yes · No · Optional · Account management | Contact Info → Email Address · Linked · No · App Functionality |
| Age, city | Personal info → Other info · Yes · No · Optional ("Prefer not to say" exists) · App functionality (*not verified*: confirm "Other info" is the right type) | Other Data → Other Data Types · Linked · No · App Functionality |
| Salary, expenses, savings, investments, loans, insurance answers, spends, balance, goals, bills | Financial info → Other financial info · Yes · No · Required for core features · App functionality | Financial Info → Other Financial Info · Linked · No · App Functionality |
| Typed spend text ("lunch 240") | App activity → Other user-generated content · Yes · No · Optional · App functionality | User Content → Other User Content · Linked · No · App Functionality |
| Statement PDF | Files and docs · Yes, **processed ephemerally** · No · Optional · App functionality | Not "collected" under Apple's real-time exception. The results are Financial Info above |
| Voice | **Not collected:** speech is converted on the device (§8) | Not collected |
| User ID (our UUID) | Personal info → User IDs · Yes · No · Required · Account management, Fraud prevention | Identifiers → User ID · Linked · No · App Functionality |
| Install ID, push token | Device or other IDs · Yes · No · Required · App functionality, Fraud prevention, Security | Identifiers → Device ID · Linked · No · App Functionality |
| Crash reports (Sentry) | App info and performance → Crash logs, Diagnostics · Yes · No · Required · Analytics / App functionality (crash fixing) | Diagnostics → Crash Data, Performance Data · Linked (internal UUID) · No · App Functionality |
| Product analytics (PostHog, opt-in) | App activity → App interactions · Yes · No · **Optional** · Analytics | Usage Data → Product Interaction · Linked · No · Analytics |
| Plus purchase (only when Plus is on) | Financial info → Purchase history · Yes · No · Optional · App functionality | Purchases → Purchase History · Linked · No · App Functionality |
| Location, contacts, SMS, photos, calendar, health, browsing, installed apps, credit score | Not collected | Not collected |

**Other Data safety answers:**
- Data encrypted in transit: **Yes**.
- Users can request deletion: **Yes**, with the W-01 link.
- Independent security review (MASA): not in V1.
- Shared with third parties: **No** (processors only; `dpdp.md` §7).

**Update triggers.** Re-submit both forms before any release that:
- adds a processor or a data type;
- turns Plus on;
- turns on any Phase 2 flag. `lender_sharing` and `credit_bureau` would make data **shared** and add Credit score.

## 8. Permissions

Product rule 8: no SMS, contacts or photo-library access. CI fails if the merged Android manifest or the iOS Info.plist holds any permission outside the allowed list (`dpdp.md` D5). Android: built, `e2e/sweeps/android-manifest.mjs` on the release build in the Android nightly; libraries' extras are removed with `android.blockedPermissions` in `app.json`. iOS: built, `e2e/sweeps/ios-info-plist.mjs` on the built app's Info.plist in the iOS nightly (usage strings outside the list, and ATS turned off or excepted).

| Permission | Platform | Why | When asked | Notes |
|---|---|---|---|---|
| `POST_NOTIFICATIONS` | Android 13+ | Reminders the user turns on | After the pre-prompt at the first spend (`consents.md` §4.2) | Never at launch |
| Notifications | iOS | Same | Same | No usage string. The system dialog follows our pre-prompt |
| `RECORD_AUDIO` | Android | Voice entry | First tap on the mic | Speech turned into text on the device |
| `NSMicrophoneUsageDescription` | iOS | Voice entry | First tap on the mic | Draft: "PaisaRoll uses the microphone when you tap the mic, so you can say a spend instead of typing it. Your voice is turned into text on your phone and isn't sent to us." |
| `NSSpeechRecognitionUsageDescription` | iOS | Voice entry | First tap on the mic | Draft: "Speech recognition turns what you say into a spend entry. It runs on your phone." |
| `INTERNET`, `ACCESS_NETWORK_STATE` | Android | API calls; offline detection | Install-time | Normal permissions |
| `VIBRATE` | Android | Haptics | Install-time | Normal permission |
| Install referrer bind permission | Android | Pre-filling an invite code from Play (journeys J9) | Added by the Play Install Referrer library | Library needs its own ADR (`prd-v1.md` §5) |
| Library-added: `WAKE_LOCK`, FCM `RECEIVE`, `RECEIVE_BOOT_COMPLETED` | Android | Push delivery | Merged by Firebase Messaging / expo-notifications | Verified in the release build's merged manifest (nightly 50504261294) |
| `DETECT_SCREEN_CAPTURE` | Android 14+ | expo-screen-capture, which blocks capture on the OTP and consent screens | Install-time | **Proposed.** The module registers its capture callback at start-up and the app can't start without it (nightly 50501446316). It only reports that a capture happened; no image access |
| `<package>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Android | androidx core keeps the app's own receivers private | Install-time, signature | **Proposed.** The app's own permission; no other app can hold it |

**On-device voice rule.**
- Our promise is that audio never leaves the phone (`consents.md` §2; data forms above). That holds only where the platform runs recognition on the device. iOS can send audio to Apple, and Android to Google, when on-device recognition isn't available for the language.
- So the mic is shown only when on-device recognition is available for the language (**Proposed**: this narrows a V1 feature, C3, on phones without it; open question Q15):
  - iOS: `supportsOnDeviceRecognition` true, then set `requiresOnDeviceRecognition`;
  - Android: an on-device recogniser is available.
- Otherwise the app offers typing only. WS3 implements and tests this; the exact API names are *not verified* against the chosen library.

**Statements.** PDFs are picked with the system document picker: Android Storage Access Framework, iOS `UIDocumentPickerViewController`. Neither needs a storage or photo permission.

**OTP autofill.** Android SMS Retriever and iOS `oneTimeCode` need no SMS permission (`auth-sessions.md` §2.6).

**Blocked.** CI fails on any of these, and on anything else not in the allowed list:
- `READ_SMS`, `RECEIVE_SMS`, `SEND_SMS`
- `READ_CONTACTS`
- `READ_MEDIA_*`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE`
- `CAMERA`
- `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`
- `SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM`
- `QUERY_ALL_PACKAGES`
- `com.google.android.gms.permission.AD_ID`: removed with `tools:node="remove"`, through `android.blockedPermissions` in `app.json`
- `READ_PHONE_STATE`, `READ_CALL_LOG`
- iOS `NSContactsUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSCameraUsageDescription`, `NSLocationWhenInUseUsageDescription`, `NSUserTrackingUsageDescription`

## 9. Google Play Financial features declaration

- Every app must complete it ([Play answer 13849271](https://support.google.com/googleplay/android-developer/answer/13849271)).
- The form's options include banking and loans, credit monitoring, financial advice, insurance, other features, and "My app doesn't provide any financial features". Budgeting isn't a named option (*not verified*: check the live form when filling it in). The form also lists "Rewards, points… and other incentives": whether coins fall under it needs a deliberate answer before submission (open question Q16; coins have no cash value, plan §3 rule 7).
- **Proposed answer:**
  - Choose the option that fits personal budgeting and expense tracking (likely "Other").
  - Describe it in the positioning statement's words (§3).
  - State plainly: **no loans, no lending partners, no credit, no money movement, no investment or insurance products**.
- **Not** "financial advice", unless counsel says the plan counts as advice. That's the same question as SEBI's "financial planning" (`regulatory-boundaries.md` §2; Q5).
- Phase 2 loans would need the personal-loan declaration and India's lending rules (`regulatory-boundaries.md` §4). Not in V1.

## 10. Technical requirements

| Item | Requirement | Source | Status |
|---|---|---|---|
| Android target API | API 36 for new apps and updates from 31 Aug 2026 (extension to 1 Nov 2026 on request) | [Play answer 11926878](https://support.google.com/googleplay/android-developer/answer/11926878) | WS3 confirms that Expo SDK 58 targets 36 |
| 16 KB memory pages | Apps targeting Android 15+ must support 16 KB page sizes (*not verified*: date and scope) | Android developers | WS3 checks native libraries (SQLCipher, Sentry) |
| iOS SDK | Uploads built with Xcode 26 and the iOS 26 SDK since 28 Apr 2026 | Apple developer news | EAS image choice (WS3/WS4) |
| iOS privacy manifest | `PrivacyInfo.xcprivacy` declaring required-reason APIs; third-party SDKs bring their own | Apple privacy manifest docs | Expo config `ios.privacyManifests`; WS3 |
| Associated domains | `applinks:paisaroll.com` and `webcredentials:paisaroll.com` | `website-setup.md` §4 | WS3 entitlements |
| App size | 30 MB budget | SH §18.3 | WS9 |

## 11. Device attestation

| Item | Android: Play Integrity | iOS: App Attest |
|---|---|---|
| Use | Referral fraud and OTP abuse signals; never a hard block for sign-in (`auth-sessions.md` §3) | Same |
| Setup | Link the Google Cloud project in Play Console → App integrity (`accounts-checklist.md` item 6) | App Attest entitlement, production environment (item 7) |
| Quota | Default 10,000 requests a day. Ask for more through Google's form; allow up to a week (*not verified*: current turnaround). Request before launch if DAU × requests per user could pass it | No published daily quota (*not verified*). Roll out gradually as Apple advises |
| Data | Verdicts only; stored on `devices.attestation` | Same |

## 12. Age and content ratings

- **Google:**
  - Target audience: **18 and over only**. The app is not designed for children, so the Families policy doesn't apply.
  - Content rating: complete the IARC questionnaire truthfully. There's no violence, gambling or user-to-user chat.
  - *Not verified:* whether coins or streaks trigger any questionnaire item. They have no cash value and nothing can be bought.
- **Apple:**
  - Answer the age-rating questionnaire truthfully. It describes content, not the intended audience.
  - The app blocks under-18s itself (`consents.md` §9).
  - *Not verified:* whether to pick the 18+ rating anyway. Counsel to advise; DPDP treats under-18s as children.
- Don't tick "Made for Kids" on either store.

## 13. Store listing rules

| Field | Limit | Rule |
|---|---|---|
| App name | Play 30 characters; Apple 30 | "PaisaRoll" plus an optional plain descriptor. No "best", "#1", "free", prices or emoji |
| Play short description | 80 | Plain benefit, for example "Plan your salary, track spends, build a savings habit" (Proposed) |
| Apple subtitle | 30 | Same tone |
| Apple keywords | 100 | No competitor or bank names |
| Descriptions | 4,000 each | Positioning statement (§3) plus the disclaimer: "PaisaRoll is not a bank, NBFC, insurer or SEBI-registered investment adviser and doesn't recommend financial products" (product rule 6; `copy-style.md` §7) |
| Screenshots | Real app screens | No fake balances that look like bank accounts. No named funds, insurers or banks. No ranking or comparison with other users (product rule 5) |
| Privacy policy URL | Required by both | `https://paisaroll.com/privacy` (`website-setup.md` §7) |
| Support URL | Apple requires one | `https://paisaroll.com/support` |
| Distribution | — | **Proposed:** India only. The product, the law and the benchmarks are India-specific |

Copy also follows [`regulatory-boundaries.md`](regulatory-boundaries.md) §12 and [`dark-patterns-checklist.md`](dark-patterns-checklist.md) (no false urgency or fake scarcity in listings).

## 14. Pre-submission checklist

- [ ] Organisation accounts approved on both stores (`accounts-checklist.md` items 6–7)
- [ ] Positioning statement and disclaimer in the description, in the app and on the website (§3)
- [ ] Demo number allow-listed, code in Secret Manager, seeded account checked on a release build (§4)
- [ ] Review notes filled in; synthetic sample PDF attached (§4)
- [ ] In-app deletion works end to end; W-01 web page live and linked in the Data safety form (§5)
- [ ] Plus flag off; no in-app purchases declared (§6)
- [ ] Data safety and App Privacy answers match §7 and the current processor list
- [ ] Merged manifest and Info.plist pass the permission check; no `AD_ID` (§8)
- [ ] Mic hidden where on-device recognition isn't available (§8)
- [ ] Financial features declaration filled in, counsel's answer on "financial advice" recorded (§9)
- [ ] Target API 36, Xcode 26 build, privacy manifest present (§10)
- [ ] Play Integrity linked; App Attest entitlement on (§11)
- [ ] Target audience 18+; content rating done (§12)
- [ ] `assetlinks.json` and the AASA file live and validated (`website-setup.md` §9)
- [ ] Screenshots from light and dark themes on real builds (CLAUDE.md §7)

## 15. Open questions and conflicts

| # | Question | Proposal | Who |
|---|---|---|---|
| S1 | Demo OTP secret (`review-demo-otp`) is not in WS4's secret list (`infra/terraform/envs/*/main.tf`) | Add it, readable by `run-api` only | WS4 / WS2 |
| S2 | Play Financial features option for budgeting apps | Check the live form; counsel confirms "not financial advice" | Owner; counsel |
| S3 | Apple age rating 18+ vs content-based rating | Counsel advises | Counsel |
| S4 | iOS and Android on-device speech availability for `en-IN` and Hindi | WS3 tests on target devices; hide the mic where unavailable | WS3 |
| S5 | Exact library-added Android permissions | Record after the first build; CI allowed list | WS3 |
| S6 | India-only distribution | Owner confirms | Owner |

## 16. Sources

- Apple: [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) 2.1, 3.1.1, 3.1.2(a), 3.2.1(viii), 5.1.1(v), 5.1.1(ix); [App Privacy details](https://developer.apple.com/app-store/app-privacy-details/); [D-U-N-S and enrolment](https://developer.apple.com/support/D-U-N-S/).
- Google Play Console Help: [Data safety 10787469](https://support.google.com/googleplay/android-developer/answer/10787469); [Account deletion 13327111](https://support.google.com/googleplay/android-developer/answer/13327111); [Financial features 13849271](https://support.google.com/googleplay/android-developer/answer/13849271); [Target API 11926878](https://support.google.com/googleplay/android-developer/answer/11926878); [Testing for new personal accounts 14151465](https://support.google.com/googleplay/android-developer/answer/14151465); [Organisation verification 13628312](https://support.google.com/googleplay/android-developer/answer/13628312).
- Repo: plan §2.3, §3, §6, §8, C5, C6, D9, D16, D20; `consents.md`; `retention.md`; `dpdp.md` §7; `docs/engineering/auth-sessions.md` §2.6, §3; `docs/product/prd-v1.md` R8, §5, §10.7; `journeys.md` J9, J13; conflict log #7; SH §18.3.
