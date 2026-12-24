# Open owner questions, days 3 to 6

Every question the lanes have asked the owner that is still open, taken from their status files for 24 to 27 December 2026. Each is listed once, with the recommendation first. **Nothing here is decided.** Checked against `ws9/batch-9` at 3821d704.

- **IDs** (`OD-1`…) belong to this page only.
- **Asked by** gives the lane, the day of its file and its question number: `S24.8` is question 8 in lane S's file of 24 December. Files are in [status](status/); some are still on their lane's branch.
- **Blocks** says what waits. "Nothing" means today's behaviour simply stays.
- The orchestrator's own `N` list isn't in the repo, so a question may have been answered there. If so, its row can go.
- The longer-standing business questions (Q1 to Q40) are in [open-questions.md](../business/open-questions.md) and aren't repeated.

## 1. Answer these first

These are wrong for a member today, or block other work.

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-1 | **Putting money in a goal raises "left until salary".** Follow PRD §6.18 rule 2, so it stays the same: a ₹2,000 deposit moves it from ₹31,000 to ₹33,000 today. Conflict-log 39 | H25.2, Q27 | A money figure shown on Home; an engine change |
| OD-2 | **The api stops when the database closes an idle connection.** Merge `proposal/db-idle-error` | Q26.1 | Launch: every database restart takes the api down |
| OD-3 | **Who may approve a held referral?** Admin only. J5 approved that for a failed device check; today support can decide every one | Q26.5, S27.1 | `ws2/referral-approve-role` |
| OD-4 | **"Not sure" about an expense can raise the level.** Never let it do better than the known answers allow. This ends exact parity with paisaroll.com's scoring | F24.1 | An engine rule and its spec |
| OD-5 | **Amounts misread in typed entries** (spec items D-18 and D-16, then D-15): "2 hazaar" is read as ₹2, "Lunch 250,80 auto" as ₹25,080. Settle these first of the nine places where code and spec differ | F26.5 | Engine fixes; 15 tests marked as expected failures |
| OD-6 | **What to say when the phone is online but the server can't be reached.** PROPOSED copy: "We couldn't reach PaisaRoll. Check your internet and try again." Today it says "You're offline" | E26.6 | Three iOS flows |
| OD-7 | **Staff can't find a member by support ID.** Add a search by it to the contract, the api and A-01. Members see only that ID | Q26.3 | Support work at launch |
| OD-8 | **Accept the 13 listed security advisories until 6 March 2027?** Yes | S24.7 | `proposal/dependency-audit`; `security.yml` stays red |
| OD-9 | **Withdrawing "account updates".** Treat it as deleting the account, as consents.md §4.9 says; §2 says something else. Today it is recorded and stops nothing | S26.23 | The consent matrix; counsel |

## 2. Money, goals, bills and coins

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-10 | **Moving a bill's due day earlier mixes up two months.** Match a payment to the due date in the same calendar month | H26.2 | Nothing |
| OD-11 | **EMI end dates.** Leave them out of V1; add an optional last month later | H26.1 | Nothing |
| OD-12 | **A bill found in two statements is added twice.** Turn it off by default when the name, category and due day match an existing bill | F26.2 | A PRD §6.15 line, then lane H |
| OD-13 | **An emergency fund opened with six months' salary already saved can never be achieved.** Mark it achieved at once, with the badge and no coins | H26.3 | Nothing |
| OD-14 | **Lowering a goal's target to what is already saved.** Keep "no coins", but give the badge | H26.4 | Nothing |
| OD-15 | **Goal dates.** Leave the api open to any date; the app keeps 3, 6 or 12 months | H25.5 | Nothing |
| OD-16 | **Same goal edited on two phones.** Keep "last save wins, field by field", and write it in offline-sync §8 | G24.3 | A doc line |
| OD-17 | **A month with 9 spends or fewer earns no "within plan" coins.** Approve it, as built | H26.6 | Nothing |
| OD-18 | **A maximum for one coin adjustment.** 5,000 (lane H's proposal). Today the only limit is about 214 crore | H26.7, S25.15 | A contract change |
| OD-19 | **₹10 crore as the most any one money field takes.** Confirm; it is merged | S25.15 | Nothing |
| OD-20 | **A category moved between 00:00 and 00:10 on salary day changes the month just ended.** Accept it | H26.5 | Nothing |
| OD-21 | **Comeback Kid.** Wait for 3 full past cycles (today 1), and compare exact amounts, so 14.996% isn't 15% | F24.2, F24.3, F26.7 | Two engine fixes |
| OD-22 | **Bridge obstacle within a rupee of a plan line.** Round the plan to the rupee for these two checks, as the site does | F26.6 | The parity test can fail a gate now and then |
| OD-23 | **Six roundings have no spec line.** Add them as the code is today, except Comeback Kid's | F26.7 | A doc change |
| OD-24 | **Two equal payments on one day are both marked as likely duplicates.** Keep it | F26.3 | A doc line |
| OD-25 | **An inviter who keeps their account isn't paid later for a friend who joined meanwhile.** Keep it | H25.6 | Nothing |
| OD-26 | **The invite screen promises coins that never come (E-AC8).** It says friends who join after the monthly limit count from the 1st, but they are never paid. Change the words, not the rule | Q27 | Copy |

## 3. What people see in the app

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-27 | **Offline on P-CategoryMap, P-ProfileEdit and P-Delete.** Turn the button off with "Needs internet", as PRD §3.2 says | E26.7 | Lane A or G |
| OD-28 | **Big amounts break in two at large text.** Shrink them just enough to stay on one line, at large text only | A24.OQ-A, A25 | Accessibility sign-off |
| OD-29 | **An achieved goal as one stop for screen readers.** Yes; `goals.test.tsx` and flow `prd-gap/05` change with it | A24.OQ-B | Two existing tests |
| OD-30 | **Day map as a list below 360 dp too.** Yes; the calendar needs 332 dp | A24.OQ-C | Nothing |
| OD-31 | **Weekday chart.** Keep whole amounts and correct `interaction-pass.md` | A24.OQ-D | A doc line |
| OD-32 | **P-Consent's hint.** Approve "Tick all three to continue: I'm 18 or older, the Terms of Use, and account messages." | A24.OQ-F | Copy |
| OD-33 | **Toasts with a screen reader on.** Keep 4 seconds; drop "longer" from accessibility.md | A24.OQ-G | A doc line |
| OD-34 | **An empty Income or Investments filter.** Say "Nothing here this cycle." | A24.OQ-I | Copy |
| OD-35 | **Reading order of P-Entry's Close.** Correct accessibility.md §6: it comes after the title | A25.OQ-J | A doc line |
| OD-36 | **Enter in P-Entry's amount.** Keep it from saving | A25.OQ-K | Nothing |
| OD-37 | **Block screenshots only once a code has been sent.** Yes. Today P-PhoneChange and nine later screens are black in every nightly | A25.OQ-L | Screenshot and contrast checks of ten screens |
| OD-38 | **Disabled buttons are faded twice on Android.** Fade once, as the design says | A25.OQ-M | Nothing |
| OD-39 | **P-FreezeSheet has no load error.** Add one | A25.OQ-N | Copy |
| OD-40 | **Rows in screens.md with nothing behind them.** Take out P-Splash's error, P-Quiz3 Er, P-HowCalc P, and the loading states of P-StmtPattern, P-Help and P-FAQ; give P-OTP the button's busy state | A26.A1–A3 | screens.md |
| OD-41 | **P-Privacy's statements after a server error.** Say "Couldn't load", not "You're offline" | A26.A4 | One existing test |
| OD-42 | **Back from P-Consent.** Go to P-Welcome, as PRD §5.4 rule 7 says; today it opens P-OTP, whose code is used | A26.A6 | One existing test |
| OD-43 | **Exits.** Add the built ones to screens.md, and take out the two nothing leads to | A26.A7, A8 | screens.md |
| OD-44 | **Unfinished setup.** Change the docs to "Home, with its Set up card" | A26.A9 | screens.md |
| OD-45 | **A link to `/share/identity`.** Use the saved result when the phone has no answers | A26.A10 | Nothing |
| OD-46 | **PRD quotes the app words differently.** Keep the app's words, except the microphone line, which waits for Q15 | A26.A11 | PRD |
| OD-47 | **Component variants never built.** Mark them "later" in components.md | A26.A12 | A doc change |
| OD-48 | **Focus.** Let a row of chips take focus when it is what's missing. After Try again or a delete, send focus to the heading | A26.A13, A14 | `packages/ui` |
| OD-49 | **Does You open P-Plan?** No, only Insights and Home. Decisions E14 and F1 disagree | Q26.6 | One of the two decisions |
| OD-50 | **Pending coins wording (J6).** "+N syncing" for offline coins, "+N on hold" for held referrals | G24.2 | J6 is approved but held for its words |
| OD-51 | **A deposit for a goal deleted on another phone.** Show it on P-Goals with its reason and Remove | G24.4 | A deposit nobody can see |
| OD-52 | **A refused "No spend today".** Treat "already marked" as synced; give the late case a line of copy | G24.5 | Copy |
| OD-53 | **Wi-Fi with no internet.** Keep actions open and explain a failure | G24.6 | Nothing |
| OD-54 | **A deposit that times out.** Save it to the outbox, as with no network | G24.7 | Nothing |
| OD-55 | **Lost database key.** Show a one-time notice; the outbox already reports it | G24.8 | Copy |
| OD-56 | **What works offline after a restart.** Save the plan first. screens.md promises P-Plan, P-CoinHistory and goal deposits, and nothing saves them | G26.3 | screens.md is wrong until then |

## 4. Notifications

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-57 | **May N03, the new-phone alert, be sent in quiet hours?** Yes, it is a security alert | H24.9, H25.4 | Launch |
| OD-58 | **Do bill reminders need the `reminders` consent?** No; counsel confirms | H24.9, H25.4 | Launch |
| OD-59 | **Push tokens need both the phone's permission and `reminders`,** so without it nobody gets service messages by push. Keep it, and decide before push goes live | G26.1 | Push going live |
| OD-60 | **Privacy texts once push is on.** Update them in the release that adds the EAS project ID | G26.2 | Push going live |
| OD-61 | **The deletion notice SMS.** Protect it like pushes: lost rather than sent twice if a job dies | P24.1 | Nothing |

## 5. Security and sign-in

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-62 | **Quiz-draft key.** Let one expectation in `draft-store.test.ts` change, for a stronger key | S24.1 | That fix |
| OD-63 | **Screens that links may not open.** Confirm the list as built | S24.5 | Nothing |
| OD-64 | **ADR 0315,** `@expo/app-integrity` and a yes/no field at sign-in. Accept, when the Google accounts exist | S24.6 | Device checks; automatic referral rewards |
| OD-65 | **Console sign-out button, and a 12-hour staff session.** Yes to both; the button needs words and a place in the design | S24.8, S24.9 | Copy, design and WS4 |
| OD-66 | **A forced sign-out clears an unfinished retake.** Keep it | S24.10 | Nothing |
| OD-67 | **Rotating the phone lookup key.** Only after a compromise; check old markers with the old key until they expire | S25.11 | The rotation runbook |
| OD-68 | **Scan the built app's native libraries.** Yes, reporting only at first: merge `proposal/native-libs-nightly` | S25.12 | That branch |
| OD-69 | **Limits for routes with none.** 120 writes a minute per member, 100 phrase corrections a day, none for the RevenueCat webhook | S25.13 | The api change |
| OD-70 | **A separate database login for migrations.** Yes, before launch. The privacy job already has its own | S25.14 | Launch |
| OD-71 | **Alert on a surge of OTP messages.** Built and switched off. Set its number after two weeks of beta | S25.16 | The alert |
| OD-72 | **A daily code limit per internet address.** Yes; the number comes from beta traffic | S26.19 | The number |
| OD-73 | **Anyone can block a number from signing in for a while.** Accept for launch; support can unlock | S26.20 | Nothing |
| OD-74 | **A sign-in code and a deletion code can both be live.** Keep it and correct auth-sessions.md | S26.21 | A doc line |
| OD-75 | **Threshold for "codes the provider refuses".** Keep 20% over 5 minutes for the beta | S26.26 | Nothing |
| OD-76 | **Allowed licences.** Confirm the list with counsel | S26.25 | `proposal/licence-check` |
| OD-77 | **Quick switches for an OTP outage.** The runbook names five that don't exist. Decide before launch which to build | Q26.17 | The OTP-outage runbook |

## 6. Privacy, retention and counsel

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-78 | **Ten tables have no retention row.** Life of the account for eight, 90 days for `sync_events`, 12 months for `fraud_markers`, whose deletion also needs building | Q27 | retention.md |
| OD-79 | **Coded marker of a phone after the device purge.** Keep one for 12 months; counsel confirms | S24.2 | A second referral reward is possible without it |
| OD-80 | **Former staff emails on records they made.** Replace with the staff ID after 3 years | S24.4 | Nothing |
| OD-81 | **Phone numbers and emails typed into admin notes.** Have the api refuse them | S26.22 | An api change |
| OD-82 | **Withdrawn consents after a restore.** Add the member ID to the log line; counsel agrees first | S26.24 | Restores lose them |
| OD-83 | **Deletion requests after a restore.** Keep a copy outside the database; accept that some members sign in again | Q26.18 | Restores lose them |
| OD-84 | **Raising the sync epoch after a restore.** A small reviewed SQL script, before the first drill on staging | Q24.7 | A restore step with no tool in the console |
| OD-85 | **Store privacy forms.** Answer from the exact build submitted; declare the step counts before sign-up as required | Q27 | Store submission |
| OD-86 | **For counsel:** is "cover held" health data, must a network address be declared, and what is the basis for crash reports before sign-up? | Q27 | Store submission, gate G-5 |
| OD-87 | **Who publishes the web deletion page, and when?** Needs a name and a date from you | Q27 | Google's form needs its address |

## 7. Admin console

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-88 | **Page titles.** Name the page first: "Users · PaisaRoll admin" | Q24.14, Q26.11 | Telling screen readers the page changed |
| OD-89 | **Missing names in the audit log.** Approve the ten proposed, and word `session.refresh_reused` and `analytics.erased` | Q24.5 | The Action filter |
| OD-90 | **Retry dialog text (A-05).** "The export starts again now. If it fails, the next hourly run tries again. Its due time stays the same." | Q24.6 | Copy that is wrong today |
| OD-91 | **A line asking staff not to type names or numbers.** Approved; product still owes the words | H24.3 | Copy |
| OD-92 | **Referrals held 7 days.** Mark them in the review queue, not by email | H25.3 | Copy |
| OD-93 | **Missing parts.** Build export and deletion requests by staff first, then a grievance queue if D16 stands. Drop "Request detail" | Q26.8 | Support work at launch |
| OD-94 | **Audit CSV.** Keep UTC, add a byte order mark for Excel, and tell staff about the cut at 10,000 rows | Q26.9 | Copy |
| OD-95 | **Words added: "Default: …" and "Referral review".** Approve both | Q26.12 | Nothing |
| OD-96 | **A half-filled form when sign-in expires.** Accept: the text stays until a reload | Q26.13 | Nothing |
| OD-97 | **The staff-ID filter needs the full ID, but the list shows 8 characters.** Let it accept the 8 | Q27 | A contract change |

## 8. Statement parser

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-98 | **Real statements.** One anonymised statement from each of the five supported banks before the beta | F24.6 | Confidence in the parser |
| OD-99 | **Cover pages.** Look for the bank's name on every page up to the table | F24.4 | Nothing |
| OD-100 | **Which banks next?** Bank of Baroda, Union Bank, Punjab National Bank and Canara Bank | F24.5 | Parser work |
| OD-101 | **"Sept" and dates with no year.** Wait for the real statements | F26.9 | OD-98 |
| OD-102 | **"LIC" and "LIC Housing Finance".** Keep both; they are different payees | Q26.7 | Nothing |
| OD-103 | **Faster bill detection.** Yes, as a small task with the same results | P25.3 | Two very long statements at once can be refused |
| OD-104 | **A spreadsheet export for members.** Keep the one JSON file (ADR 0202) | F26.4 | Nothing |

## 9. Tests, devices, tools and hosting

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-105 | **J18's last check.** Merge `ws9/j18-card-check`; today's step can't fail on Android | E24.1 | That branch |
| OD-106 | **Rewards badges on iOS.** Merge `ws9/rewards-badges-ios`: check two hidden pictures on Android only | E24.2 | That branch; one iOS failure every night |
| OD-107 | **One iOS nightly on `ws9/e2e-ios-files`.** Yes, about 3½ hours of runner time | E25.2 | Three statement flows on iOS |
| OD-108 | **Splitting the iOS nightly (N5).** Decide after its first run with the faster screenshots | E24 (day three).1, E25.4 | Nothing yet |
| OD-109 | **The quiz's Next on iOS.** Use the home-bar step, about 9 minutes less a run | E25.3 | An existing flow step |
| OD-110 | **ADR 0902, Playwright for the console.** Accept: nightly and release candidates, Chromium only | E26.9 | Console tests in a browser |
| OD-111 | **ADR 0502, ruff and mypy for the parser.** Accept | F26.8 | Those checks |
| OD-112 | **The engine test that times out on a busy machine.** Give `invariants.test.ts` 30 seconds | F26.1, Q26.10 | An existing test |
| OD-113 | **A person with one Android phone and one iPhone.** Run accessibility checklist §3 before the release candidate | A24.OQ-E | Accessibility sign-off |
| OD-114 | **`inlineRequires`.** Turn it on after one nightly pass on each platform: 1,164 modules at launch, not 2,671 | P25.1 | `proposal/inline-requires` |
| OD-115 | **Prod's api size.** Use staging's (6 instances, 20 requests, 10 connections) once staging confirms it | P25.2 | The master plan's figure of 30 |
| OD-116 | **50 to 150 entries a member each month.** Confirm it | P25.4 | The load test's numbers |
| OD-117 | **Breaking-change check on the OpenAPI file.** Build it before the first store release | Q24.2 | testing.md says it exists |
| OD-118 | **Packages with no ADR.** One short ADR for all; sign off 0801 and 0802 | Q26.14 | Nothing |
| OD-119 | **CI fails when a new ID has no glossary line.** Yes, and tell every lane | Q26.15 | Nothing |
| OD-120 | **Where the 18 colour pairs live.** Move them into `packages/design-tokens` | A24.OQ-H | Nothing |

## 10. No longer open

Asked in those files and since settled, so left out above.

| Question | How it was settled |
|---|---|
| H24.1–16 | Approved on 24 December (lane H's 25 December file). What is left of 3, 6 and 9 is OD-91, OD-92, OD-57 and OD-58 |
| H25.1, E25.1 | `ws6/report-card-shape` is merged. Old rows matter only if a real member has closed four months; there are none yet |
| E24 (day three).2, E26.8 | The nightly pair ran; the faster screenshots are merged |
| G24.1 | Built in `ws3/fetch-body-timeout`, not merged yet |
| S24.3 | `ws2/web-delete-hardening` removed the timing difference |
| S25.17, S25.18 | Confirmed, and built in `ws3/statement-retry-pdf` |
| P24 (second list).1 | Migration 0008 |
| P24 (second list).2 | M25 and M26 were already approved, and are merged |
| Q24.1, .3, .4, .8–.13, .15 | Not in lane Q's list of what was still with the owner on 26 December |
| Q26.2, Q26.4 | Given to lanes H and S on day six |
| Q26.11, first and last | Fixed in `ws10/admin-a11y-focus` |
| Q26.16 | Doc corrections for the orchestrator; no decision needed |
