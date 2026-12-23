# Batch 9 release notes

_Branch `ws9/batch-9`, cut from the batch-8 release candidate (cdc5375). Batch 8 is on `main` (0d497b6). These notes cover what batch 9 adds on top of it, up to 24 December 2026. They are written by lane D from `git log origin/main..origin/ws9/batch-9` and the merged branches' own notes. Owner decisions are conflict-log row 107 ([owner-decisions-2026-12-24.md](../business/owner-decisions-2026-12-24.md))._

## For people using the app

**Getting started**

- The phone-number screen uses the PRD wording: "Enter your mobile number", or "Welcome back" when you're logging in, and the full "we never ask for passwords or PINs" line. The button stays **Send code** (E1).
- Without internet, the phone-number screen says "Needs internet to send your code." and waits, rather than failing after the tap.
- A wrong code now says how many tries are left: "That code didn't match. 2 tries left."
- Asking for too many codes says "You've asked for a few codes already." with when to try again (E2).
- The name screen's button says **Continue**.
- Unticking "I'm 18 or older" explains why: "PaisaRoll is for people 18 and over."

**Your result and plan**

- You can share your money identity from the result screen. The card shows your identity, its tagline and your next level ("Next: The Strategist"), never an amount, and it is shared as text.
- "How we calculated this" now opens from your plan and your money level as well as the result.
- When some answers were "Not sure", the Provisional chip on Home, on your goals and on the emergency-fund suggestion opens the first of those answers, in quiz order (C2).
- The quiz counts an insurance premium only when you've said you have some cover. Otherwise the premium no longer makes your result provisional.
- The next steps on the result say "plan", not "budget" (E5).

**Tracking, goals and bills**

- A deposit that moves you up a money level now opens the level-up moment after the deposit is saved.
- The emergency-fund start card shows the suggested target, for example "Reach ₹50,000 → The Strategist".
- Finished goals carry the Goal Achiever badge.
- If the quiz said you pay EMIs and you haven't added any, Bills offers to add them for reminders.
- Marking a card bill paid (a bill named "card" or "credit") asks "Did you add these card spends one by one?", so nothing is counted twice (C11).
- Spends shows a "Set up your money" card until tracking is set up.
- If a statement can't be read (or has no transactions, or a layout we don't support), you're offered to add your spends by hand. A wrong password doesn't offer it.
- If a statement shows a different salary, turning it on asks first ("Change your salary?").
- The app knows about more everyday spend words, so more entries land in the right category without a correction. "Coffee" is Food (L4). Words such as bhai, maa and ghar count only for what you type, not for statement lines (J7).
- A statement's regular payments are offered as bills; subscriptions are no longer a separate list in V1 (C10).

**Insights**

- Your money type is revealed the first time you open Insights after it unlocks (C4).
- A "Past months" row opens the month picker, so earlier monthly reads are easy to find (C5).
- The A Grade badge is awarded when a month closes (C6).
- Coin history marks only held referral coins as "Pending" (C8), and badges stay on Rewards, not on You, in V1 (C7).

**Offline**

- The four tabs show one line at the top when you're offline: "You're offline. Showing what was saved." (C1).
- Set-up, balance updates and statement upload say "Needs internet" before you tap, not after.

**Accessibility**

- Amounts and dates are read in full words, errors are announced, and focus moves to the field with the error.
- Layouts reflow at large text, and nothing runs off a small (320 dp) or split screen at 200% text.
- Focus rings show on every control, and focus returns to the control that opened a sheet.
- Turning on Reduce Motion part-way ends what is moving.

**Words**

- The quiz intro says "5 short questions" (copy-style numerals).
- Owner decisions in conflict-log 107:
  - Help says "We're available 9 am – 9 pm." (E3).
  - The Use coins row says "Themes for your month" (E6).
  - Insights says "Home & bills" (E7).

## For the API

- `GET` and `PUT /tracker/profile` return `salaryPaise`: the known salary, or `null` when it was "Not sure".
- A goal deposit may be dated in the cycle that just closed for 7 days after the close, as entries are (CL 106 Q6).
- The admin API refuses unknown keys in request bodies (`400 invalid_request`) and cross-site writes (`403 forbidden`).
- New `GET /admin/config/versions`: every published config version, newest first.
- A-11: switching a staff member off records when it happened, and switching them back on clears it.
- The OTP wrong-code message counts the tries left (`attemptsLeft` is unchanged). The send-limit messages use the PRD's words (E2).
- A consent grant is refused only for an older MAJOR notice version.
- A closed cycle's money type is locked in its summary; the grade counts 4 salary days from setup.
- Building an export no longer holds a database connection while it uploads.
- The web deletion page answers the same way when the SMS provider fails.

## For operations

- **Retention purges.** The hourly privacy job now deletes records kept past their use:
  - switched-off devices unseen for 90 days;
  - webhook events after 90 days;
  - export requests after 1 year;
  - deletion requests, the audit log and a deleted account's consents after 3 years;
  - staff accounts 3 years after they were switched off.
  
  These periods are **Proposed** in retention.md §3.1. Counsel signs them off before launch (I1).
- **Database migration 0005** adds `staff_users.deactivated_at`. Staff already switched off are backfilled with the migration time.
- **Jobs:** one user's failure no longer stops a whole scheduled job. The job logs `job_user_failed` and exits with 1.
- **Infra:** the jobs service may now delete export files (H3). MSG91 and Sentry settings are wired, and production refuses to start without them.
- **Statement parser:**
  - a narration that carries on to the next page keeps its tail;
  - chain restaurants, DMart, LIC Housing and JioHotstar get the right categories;
  - rotated or scanned pages are reported as an unsupported layout;
  - the owner's merchant mappings (D5) and insurer-name rule (D6), and "PG" after a payment gateway's name.
- **Crash reports:** no install ID is sent to Sentry before sign-in, from JavaScript errors or native crash reports (M4).
- **iOS:** store builds allow no local HTTP (M8), and screens with a code are blurred in the app switcher (M9). Links open only listed routes.
- **Nightly tests:** the iOS nightly may run up to 270 minutes.
- **Android:** minimum Android 8 (API 26). The advertising-ID, SMS and contacts permissions are blocked in `app.json`, so no library can add them (P5).
- **Design notes (Proposed, nothing installed):** ADR 0316 (device attestation in the app, C13) and ADR 0803 (the voice mic's speech recognition, C14).
- **Analytics (developers):**
  - The event catalogue now covers `theme_applied`, `daymap_opened`, `daymap_day_opened` and `export_downloaded`.
  - The freeze events send the values events.md lists.
  - With E28, typecheck rejects an event value the doc doesn't list.

## Known issues

| ID | What | State |
|---|---|---|
| L1 | Home's money card on the first day of tracking (Salary · Next salary · Spent) is built but held: it would break the nightly flow `home/01-pills-money-card`, and changing an existing flow needs the owner | Waiting for the owner; option (a) recommended |
| L7 | The nightly flow `rewards/03-earned-badge` fails because the app now reads the badge name and "Earned …" separately. The flow fix is ready on `ws9/flow-earned-badge-sheet` | Waiting for the owner |
| T5 | On iOS, Maestro's driver can die mid-run (`kAXErrorInvalidUIElement`), failing the flows after it with no assertion. This is in the test tool, not the app. Separately, `rewards/02-badges` can't find the 48-pt coin on iOS; the status files also call that "T5" | Open, outside the app; the second issue needs its own ID |
| — | Not built yet, though approved: Share on the monthly read and on level-up (F4); the rooted-phone warning (Android, Play Integrity, C12); server analytics events and aggregates (E27; design note [server-analytics-note.md](../engineering/server-analytics-note.md)); deleting a user's PostHog data on account deletion (E38, WS2 before PostHog is switched on) | Scheduled |
| — | P-PlanInputs still fails only after the tap when offline, rather than saying "Needs internet" up front (L2) | Open |

## Open owner items

- **Accounts and keys:**
  - Expo (`EXPO_TOKEN`, `eas.json`);
  - Google Cloud;
  - Play Console and App Store Connect (D-U-N-S);
  - MSG91 (auth key, DLT templates, SMS app hash);
  - the Sentry DSN;
  - the PostHog project.
- **Legal review:** Q5, Q24, release gates G-1 to G-5, the retention periods (I1), and the data-map facts for counsel (E32–E37):
  - PostHog can receive more than the data map lists;
  - its queue is stored unencrypted;
  - Sentry sends errors only;
  - Sentry starts before sign-in;
  - no push token yet;
  - four tables are new to the map.
- **Waiting on inputs:**
  - the reminder times in the consent text (E4, at legal review);
  - one name-error text (E12, once CL 69 is confirmed);
  - three neutral share-card lines (E8, proposed by lane D, not yet approved);
  - statements from 5 banks.
- **Held branches:** L1 and L7 (above).
