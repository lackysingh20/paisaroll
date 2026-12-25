# Glossary of IDs

Every screen, journey, decision, notification and job, with one line on what it is. The source link holds the rule; this page only names it. When they differ, the source is right.

- For words such as Roll, bridge or paise, see [business/glossary.md](business/glossary.md).
- **The same ID can mean two things.** `C5` is a master-plan decision and also an item of the 24 December list, and `D1` is both too. Say which list you mean: "D5" alone is the master plan, "conflict-log 107 D5" the other. `D01` to `D04` are notifications.
- `node e2e/sweeps/glossary.mjs` checks that this page and its sources list the same IDs. Its self-test runs in CI, so a new screen or decision needs a row here.

## Screens

`P-` is an app screen, `A-` an admin page, `W-` a web page.

| ID | Meaning | Source |
|---|---|---|
| P-Splash | Opening screen; decides where the app goes first | [Shell](product/screens.md#1-shell-and-system-ws3) |
| P-SystemGate | "Update needed" or "paused for maintenance"; blocks everything else | [Shell](product/screens.md#1-shell-and-system-ws3) |
| P-RootWarning | Warns once on a rooted Android phone. Not built yet | [Shell](product/screens.md#1-shell-and-system-ws3) |
| P-Intro | Three story cards on first open | [Account](product/screens.md#2-intro-and-account) |
| P-Welcome | Start screen for someone signed out, with a banner saying why | [Account](product/screens.md#2-intro-and-account) |
| P-Phone | Enter a mobile number to get a code | [Account](product/screens.md#2-intro-and-account) |
| P-OTP | Enter the 6-digit code | [Account](product/screens.md#2-intro-and-account) |
| P-Consent | Notice and ticks before an account is made | [Account](product/screens.md#2-intro-and-account) |
| P-Name | Asks for the member's name and, if they like, email | [Account](product/screens.md#2-intro-and-account) |
| P-Quiz1 | Quiz step 1: age, city, salary, other income | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Quiz2 | Quiz step 2: monthly spending | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Quiz3 | Quiz step 3: insurance | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Quiz4 | Quiz step 4: emergency fund | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Quiz5 | Quiz step 5: investments | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Reveal | The quiz result: money identity, ladder, plan and next steps | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-HowCalc | Sheet explaining how the result was worked out | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Plan | This month's salary split into plan lines | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-PlanInputs | Change saved quiz answers and recalculate | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Level | The money level in detail: rings and ladder | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-LevelUp | Celebration when the level goes up | [Quiz and plan](product/screens.md#3-assessment-ws7) |
| P-Home | Home tab: money card, add bar, level, one card for the moment | [Home](product/screens.md#4-home-and-onboarding-hand-off-ws7) |
| P-Setup | Salary, salary date and balance, so tracking can start | [Home](product/screens.md#4-home-and-onboarding-hand-off-ws7) |
| P-FirstSpend | Guided first spend, over Home | [Home](product/screens.md#4-home-and-onboarding-hand-off-ws7) |
| P-NotifPrime | Asks about reminders before the phone's own question | [Home](product/screens.md#4-home-and-onboarding-hand-off-ws7) |
| P-AnalyticsCard | Asks once for permission to collect usage analytics | [Home](product/screens.md#4-home-and-onboarding-hand-off-ws7) |
| P-Spends | Spends tab, Activity view: balance and recent entries | [Spends](product/screens.md#5-spends-ws8) |
| P-AddSheet | Sheet listing everything that can be added | [Spends](product/screens.md#5-spends-ws8) |
| P-Entry | Add or edit a spend, income or investment | [Spends](product/screens.md#5-spends-ws8) |
| P-VoiceText | Type spends like a message, or say them | [Spends](product/screens.md#5-spends-ws8) |
| P-Balance | Update the bank balance | [Spends](product/screens.md#5-spends-ws8) |
| P-EntryList | All entries, with filters | [Spends](product/screens.md#5-spends-ws8) |
| P-CyclePicker | Choose a past salary cycle | [Spends](product/screens.md#5-spends-ws8) |
| P-StmtUpload | Upload a bank statement PDF | [Spends](product/screens.md#5-spends-ws8) |
| P-StmtPattern | What the statement shows about spending | [Spends](product/screens.md#5-spends-ws8) |
| P-StmtReview | Tick what to keep from the statement | [Spends](product/screens.md#5-spends-ws8) |
| P-Bills | List of bills and EMIs | [Spends](product/screens.md#5-spends-ws8) |
| P-BillEdit | Add or edit a bill or EMI | [Spends](product/screens.md#5-spends-ws8) |
| P-Goals | Goals tab: the emergency fund and other goals | [Goals](product/screens.md#6-goals-ws8) |
| P-GoalDetail | One goal: progress and deposits | [Goals](product/screens.md#6-goals-ws8) |
| P-GoalEdit | New goal, edit a goal, or the suggested first goal | [Goals](product/screens.md#6-goals-ws8) |
| P-Deposit | Add money to a goal, or take it out | [Goals](product/screens.md#6-goals-ws8) |
| P-Insights | Spends tab, Insights view | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-Bucket | One plan bucket over a week, month or year | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-CategoryMap | Choose which bucket each category belongs to | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-DayMap | Spending day by day, as a heatmap | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-MoneyType | The member's money type and its last six months | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-MoneyTypeReveal | First look at the money type when it unlocks | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-Grade | Report card: a grade per category | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-MonthlyRead | Story cards about the cycle that just ended | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-Share | Preview of a share card | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-CheckIn | Weekly check-in, five cards at most | [Insights](product/screens.md#7-insights-check-in-and-the-monthly-read-ws8) |
| P-Rewards | Coins, streak and badges in one place | [Rewards](product/screens.md#8-rewards-and-referrals-ws8) |
| P-CoinHistory | Every coin earned, spent, expired or taken back | [Rewards](product/screens.md#8-rewards-and-referrals-ws8) |
| P-Themes | Themes for the monthly read, bought with coins | [Rewards](product/screens.md#8-rewards-and-referrals-ws8) |
| P-FreezeSheet | Get a streak freeze for 50 coins | [Rewards](product/screens.md#8-rewards-and-referrals-ws8) |
| P-StreakSheet | How streaks work | [Rewards](product/screens.md#8-rewards-and-referrals-ws8) |
| P-BadgeSheet | One badge: what it is and how it is earned | [Rewards](product/screens.md#8-rewards-and-referrals-ws8) |
| P-Referral | Invite friends and see how invites are going | [Rewards](product/screens.md#8-rewards-and-referrals-ws8) |
| P-You | You tab: profile and all settings | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-ProfileEdit | Change name or email | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-PhoneChange | Change the mobile number, with a new code | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Reminders | Reminder switches and time | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Privacy | Consents, export, deletion and legal links | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Export | Ask for and download a copy of one's data | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Delete | Delete the account | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Help | WhatsApp, phone and FAQ | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-FAQ | One FAQ article | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Legal | About, terms, privacy policy, disclaimer | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Licences | Licences of the open-source software and art used | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-EMI | EMI calculator | [You](product/screens.md#9-you-help-legal-tools-ws8) |
| P-Plus | Plus offer. Not built in the app; Plus is off | [Plus](product/screens.md#10-plus-not-built-in-the-app-api-only-revenuecat-conflict-log-107-e15-hidden-while-plus_enabled--false-plan-c5-ws8) |
| P-PlusActive | Shown after buying Plus. Not built in the app | [Plus](product/screens.md#10-plus-not-built-in-the-app-api-only-revenuecat-conflict-log-107-e15-hidden-while-plus_enabled--false-plan-c5-ws8) |
| A-01 | Find a member | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-02 | One member's details, masked | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-03 | Reveal a masked detail, with a reason | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-04 | End a member's sessions, or lift a code lockout | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-05 | Export and deletion requests, with their deadlines | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-06 | Add or take back coins, with a reason | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-07 | Approve or reject referrals held for a check | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-08 | Remote settings and flags | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-09 | FAQ, insight copy and other published text | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-10 | Log of what staff and the system did | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| A-11 | Who may use the console, and their role | [Admin](product/screens.md#11-admin-console-ws10-adminpaisarollcom-iap-sign-in-plan-3-area-i) |
| W-01 | Delete an account from the web | [Web](product/screens.md#12-web-pages-on-paisarollcom-plan-d17) |
| W-02 | Landing page for an invite link | [Web](product/screens.md#12-web-pages-on-paisarollcom-plan-d17) |
| W-03 | Terms, privacy, grievance and disclaimer pages | [Web](product/screens.md#12-web-pages-on-paisarollcom-plan-d17) |

## Journeys

| ID | Meaning | Source |
|---|---|---|
| J1 | First open to first spend, through the quiz | [J1](product/journeys.md#j1-first-open--quiz--reveal--save--setup--first-spend) |
| J2 | Skipping the quiz, and taking it later | [J2](product/journeys.md#j2-skip-path-do-it-later-and-taking-the-quiz-later) |
| J3 | A result built on "Not sure" answers | [J3](product/journeys.md#j3-provisional-result-not-sure-answers) |
| J4 | The daily habit, days 1 to 6 | [J4](product/journeys.md#j4-days-16-the-daily-habit) |
| J5 | Day 7: first check-in, badge and freeze | [J5](product/journeys.md#j5-day-7-first-check-in-badge-and-freeze) |
| J6 | The money type unlocks | [J6](product/journeys.md#j6-money-type-unlocks) |
| J7 | Salary day: salary added, monthly read, maybe a new level | [J7](product/journeys.md#j7-salary-day-salary-added-monthly-read-level-up) |
| J8 | Salary day when the balance is out of date | [J8](product/journeys.md#j8-salary-day-balance-outdated) |
| J9 | Inviting a friend, seen from both sides | [J9](product/journeys.md#j9-referral-inviter-and-friend) |
| J10 | Uploading a statement and keeping what it found | [J10](product/journeys.md#j10-statement-suggestion--upload--apply) |
| J11 | Coming back: reopening, an ended session, a new phone | [J11](product/journeys.md#j11-returning-user-reopen-session-expiry-new-phone) |
| J12 | Using the app offline, then syncing | [J12](product/journeys.md#j12-offline-use-and-sync) |
| J13 | Deleting an account, in the app or on the web | [J13](product/journeys.md#j13-account-deletion-app-and-web) |
| J14 | Getting a copy of one's data | [J14](product/journeys.md#j14-data-export) |
| J15 | Changing plan answers or salary, and what that does to the level | [J15](product/journeys.md#j15-changing-plan-inputs-or-salary-level-changes) |
| J16 | A goal from first deposit to achieved, and back | [J16](product/journeys.md#j16-goal-deposits-milestones-achieved-reversal) |
| J17 | A bill reminder, then marking it paid | [J17](product/journeys.md#j17-bill-reminder--mark-paid) |
| J18 | A missed day: a freeze covers it, or the streak starts fresh | [J18](product/journeys.md#j18-missed-day-freeze-used-or-a-fresh-start) |
| J19 | Correcting a typed or spoken entry | [J19](product/journeys.md#j19-voicetext-entry-with-a-correction) |
| J20 | Someone under 18 is stopped | [J20](product/journeys.md#j20-under-18-block) |

## Master-plan decisions

| ID | Meaning | Source |
|---|---|---|
| C1 | The brand is PaisaRoll; both spec sets apply | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C2 | When docs conflict, the newest wins; the owner's word beats all | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C3 | Which habit features are in V1 | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C4 | Which insights are in V1 | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C5 | Free at launch; Plus is built behind a flag that is off | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C6 | Loans, credit score and cards wait for Phase 2 | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C7 | The JPG is the core colour palette | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C8 | Google Cloud in Mumbai, Cloud Run, Docker, Terraform, GitHub Actions | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| C9 | The code repo is public; business papers stay in a private one | [Plan §2.1](plans/master-plan.md#21-confirmed-earlier) |
| D1 | Quiz amounts: a slider plus a box to type in, and "Not sure" everywhere | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D2 | The quiz can be skipped | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D3 | Ladder on the quiz result, bridge story on Home | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D4 | Everyday spend categories, which members can re-map | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D5 | Lifestyle spend above plan draws down the Monthly Roll | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D6 | Strict daily streak, with freezes bought with coins | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D7 | Entries and statements are read by rules only, never sent to an AI provider | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D8 | Referrals, dark mode and the admin tool are in V1 | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D9 | Build both apps together; Android launches first | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D10 | English with Hinglish voice, ready for Hindi | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D11 | Keep the name "The High Roller" and test it | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D12 | Support by WhatsApp, phone (9am–9pm) and FAQ | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D13 | No fixed launch date; quality first | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D14 | A teammate creates the store, cloud and SMS accounts | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D15 | New 3D art is commissioned; placeholders until then | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D16 | Early sign-ups join the Android closed beta | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D17 | The owner controls paisaroll.com; we add subdomains and pages | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D18 | Admin sign-in is Google sign-in with an allow-list | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D19 | Whose name commits carry, and what they never mention | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |
| D20 | The app ID is `com.paisaroll.app` | [Plan §2.2](plans/master-plan.md#22-confirmed-today) |

## Conflict-log decisions

Cited as "conflict-log 34" or "CL 34". The log says which are still proposals or wait for sign-off.

| ID | Meaning | Source |
|---|---|---|
| 1 | PaisaRoll everywhere, not Shugyo | [Log](business/conflict-log.md#log) |
| 2 | The JPG palette, extended the way the site does | [Log](business/conflict-log.md#log) |
| 3 | Five plan lines, not a 50·30·20 split | [Log](business/conflict-log.md#log) |
| 4 | "Budget left" is plan against actual, per bucket | [Log](business/conflict-log.md#log) |
| 5 | Coins when lifestyle stays within plan without using the Roll | [Log](business/conflict-log.md#log) |
| 6 | Money-type and insight limits reworked for our buckets, kept in config | [Log](business/conflict-log.md#log) |
| 7 | Plus is paid through the app stores | [Log](business/conflict-log.md#log) |
| 8 | Plus renews by itself | [Log](business/conflict-log.md#log) |
| 9 | Plus is built but off at launch | [Log](business/conflict-log.md#log) |
| 10 | Everything in Plus is free while Plus is off | [Log](business/conflict-log.md#log) |
| 11 | Loans, credit score and cards are Phase 2; V1 has only the hooks | [Log](business/conflict-log.md#log) |
| 12 | Memberships are Phase 2 | [Log](business/conflict-log.md#log) |
| 13 | Both apps are built; Android launches first | [Log](business/conflict-log.md#log) |
| 14 | Strict streak, plus freezes for 50 coins, two at most | [Log](business/conflict-log.md#log) |
| 15 | Referrals are checked by phone, device and setup, never by PAN | [Log](business/conflict-log.md#log) |
| 16 | The five identity names come from the PaisaRoll document | [Log](business/conflict-log.md#log) |
| 17 | Keep "The High Roller" and test it with five people | [Log](business/conflict-log.md#log) |
| 18 | Support by WhatsApp, phone and FAQ | [Log](business/conflict-log.md#log) |
| 19 | Only the EMI calculator is in V1 | [Log](business/conflict-log.md#log) |
| 20 | Monthly-read themes use our palette; names still open | [Log](business/conflict-log.md#log) |
| 21 | Quiz amounts: a slider plus a box to type in | [Log](business/conflict-log.md#log) |
| 22 | Ladder on the quiz result, bridge on Home | [Log](business/conflict-log.md#log) |
| 23 | Everyday categories that roll up into plan buckets | [Log](business/conflict-log.md#log) |
| 24 | Lifestyle overspend draws down the Roll | [Log](business/conflict-log.md#log) |
| 25 | A statement gives a spending pattern, not suggested budgets | [Log](business/conflict-log.md#log) |
| 26 | 30-minute access tokens and a 30-day refresh token that changes on use | [Log](business/conflict-log.md#log) |
| 27 | Under-18s are blocked; over-60s are allowed | [Log](business/conflict-log.md#log) |
| 28 | The quiz can be skipped | [Log](business/conflict-log.md#log) |
| 29 | Early sign-ups join the Android closed beta | [Log](business/conflict-log.md#log) |
| 30 | The engine uses the workbook's exact formula, not its stored values | [Log](business/conflict-log.md#log) |
| 31 | Open engine rules follow the live site, else a labelled proposal | [Log](business/conflict-log.md#log) |
| 32 | The first grade appears on the 4th salary day | [Log](business/conflict-log.md#log) |
| 33 | A no-spend day counts only when the member taps it | [Log](business/conflict-log.md#log) |
| 34 | Taking a reward back takes only coins still unspent | [Log](business/conflict-log.md#log) |
| 35 | Text grows to 200% and screens scroll | [Log](business/conflict-log.md#log) |
| 36 | One field for the code, not six boxes | [Log](business/conflict-log.md#log) |
| 37 | Consent has its own screen, after the code | [Log](business/conflict-log.md#log) |
| 38 | Three wrong codes lock the number for a while | [Log](business/conflict-log.md#log) |
| 39 | The balance is spending money only | [Log](business/conflict-log.md#log) |
| 40 | No balance check before a goal reward | [Log](business/conflict-log.md#log) |
| 41 | The reveal shares identity and next milestone only | [Log](business/conflict-log.md#log) |
| 42 | Themes cost 50 or 100 coins | [Log](business/conflict-log.md#log) |
| 43 | Unlimited typed and spoken entries | [Log](business/conflict-log.md#log) |
| 44 | The member's own amounts may show on in-app monthly cards | [Log](business/conflict-log.md#log) |
| 45 | Recent entries shows the last five | [Log](business/conflict-log.md#log) |
| 46 | Data exports are downloaded in the app | [Log](business/conflict-log.md#log) |
| 47 | From a statement, only what the member ticks is stored | [Log](business/conflict-log.md#log) |
| 48 | Paying a card bill first asks whether its spends were logged | [Log](business/conflict-log.md#log) |
| 49 | The EMI calculator has no loan tip or loan button | [Log](business/conflict-log.md#log) |
| 50 | New money-type names are proposed; the old ones stay until sign-off | [Log](business/conflict-log.md#log) |
| 51 | "No spend today" and investments also work offline | [Log](business/conflict-log.md#log) |
| 52 | Changing a category's bucket needs internet | [Log](business/conflict-log.md#log) |
| 53 | The monthly read ends on the next milestone | [Log](business/conflict-log.md#log) |
| 54 | Setup asks for salary only when it isn't known | [Log](business/conflict-log.md#log) |
| 55 | Settings live on the You tab | [Log](business/conflict-log.md#log) |
| 56 | Views once meant for Plus are free | [Log](business/conflict-log.md#log) |
| 57 | Coins buy only freezes and themes | [Log](business/conflict-log.md#log) |
| 58 | Our own three-card intro replaces the old splash promise | [Log](business/conflict-log.md#log) |
| 59 | Before sign-up, only anonymous counts are kept | [Log](business/conflict-log.md#log) |
| 60 | Reminders run every 15 minutes, and sending every 5 | [Log](business/conflict-log.md#log) |
| 61 | "Eating out" is a new category, in Lifestyle | [Log](business/conflict-log.md#log) |
| 62 | A deleted account can be kept if the member signs in within 30 days | [Log](business/conflict-log.md#log) |
| 63 | A closed cycle takes late entries for 7 days | [Log](business/conflict-log.md#log) |
| 64 | An optional marketing tick on the consent screen | [Log](business/conflict-log.md#log) |
| 65 | Portrait and landscape are both supported | [Log](business/conflict-log.md#log) |
| 66 | Only the reveal and a level-up give the success vibration | [Log](business/conflict-log.md#log) |
| 67 | A share card shows identity, tagline and next milestone, nothing else | [Log](business/conflict-log.md#log) |
| 68 | The code repo is public | [Log](business/conflict-log.md#log) |
| 69 | What characters a name may hold | [Log](business/conflict-log.md#log) |
| 70 | A spend added to a "No spend today" day clears the mark and its coins | [Log](business/conflict-log.md#log) |
| 71 | Quiz sliders use the site's steps | [Log](business/conflict-log.md#log) |
| 72 | Age is typed, 18 to 100, or "Prefer not to say" | [Log](business/conflict-log.md#log) |
| 73 | Salary days for the first grade count from after setup | [Log](business/conflict-log.md#log) |
| 74 | With no plan, the day map uses fixed amounts | [Log](business/conflict-log.md#log) |
| 75 | The no-spend coin cap counts days whose coins stand | [Log](business/conflict-log.md#log) |
| 76 | What a signed-in account can do while it waits to be deleted | [Log](business/conflict-log.md#log) |
| 77 | Crash reports start at launch, with personal details removed | [Log](business/conflict-log.md#log) |
| 78 | Analytics uses the member's random ID, only after they agree | [Log](business/conflict-log.md#log) |
| 79 | Invite codes are 8 letters and digits with no look-alikes | [Log](business/conflict-log.md#log) |
| 80 | A push may say "₹ a day" but never an amount | [Log](business/conflict-log.md#log) |
| 81 | Tracker, coin and insight rules the docs left open, built as proposals | [Log](business/conflict-log.md#log) |
| 82 | The old spending limits, restated against the member's own plan | [Log](business/conflict-log.md#log) |
| 83 | Deleting statement data never changes a cycle that is final | [Log](business/conflict-log.md#log) |
| 84 | The words shown when a session was ended for safety | [Log](business/conflict-log.md#log) |
| 85 | A screen reader starts on the banner when there is one | [Log](business/conflict-log.md#log) |
| 86 | Which statement merchants count as Eating out | [Log](business/conflict-log.md#log) |
| 87 | Only admins may adjust coins | [Log](business/conflict-log.md#log) |
| 88 | "Retry" puts a late export back in the queue | [Log](business/conflict-log.md#log) |
| 89 | When the statement suggestion appears on Home | [Log](business/conflict-log.md#log) |
| 90 | Which team builds the invite sheet | [Log](business/conflict-log.md#log) |
| 91 | Batch 5's small choices, accepted as built | [Log](business/conflict-log.md#log) |
| 92 | The website's art is used until new art arrives | [Log](business/conflict-log.md#log) |
| 93 | Material icons on both phones, except the iPhone tab bar | [Log](business/conflict-log.md#log) |
| 94 | The proposed motion rules are accepted | [Log](business/conflict-log.md#log) |
| 95 | A goal deposit synced after 5 minutes is announced by push | [Log](business/conflict-log.md#log) |
| 96 | The mic shows only where speech is read on the phone itself | [Log](business/conflict-log.md#log) |
| 97 | Which free art may be used, with credit | [Log](business/conflict-log.md#log) |
| 98 | The first ten interaction changes, and Undo on delete | [Log](business/conflict-log.md#log) |
| 99 | Batch 7's small choices | [Log](business/conflict-log.md#log) |
| 100 | All art together stays under 4 MB | [Log](business/conflict-log.md#log) |
| 101 | The storybook cartoon style is rejected | [Log](business/conflict-log.md#log) |
| 102 | Undo stays until used when a screen reader is on | [Log](business/conflict-log.md#log) |
| 103 | Goal deposits wait offline; taking money out needs internet | [Log](business/conflict-log.md#log) |
| 104 | The calm-cards-and-rings visual direction | [Log](business/conflict-log.md#log) |
| 105 | New bridge wording, and which later interaction changes are in | [Log](business/conflict-log.md#log) |
| 106 | Answers to the 23 December report's questions | [Log](business/conflict-log.md#log) |
| 107 | The whole decision list of 24 December; each item is in the next section | [Log](business/conflict-log.md#log) |
| 108 | Lane E's flows against screens.md: offline actions disabled with a reason (O1), delete with Undo (O2), "was saved" (O3), the waiting-to-sync label (O4), PROPOSED wording accepted (O5) | [Log](business/conflict-log.md#log) |
| 109 | The overnight reports of 25 December: the iOS split (N90), F-D8 and the accepted proposal set | [Log](business/conflict-log.md#log) |

## Owner decisions of 2026-12-24

Cited as "conflict-log 107 C5". `H5` sits under K in the source.

| ID | Meaning | Source |
|---|---|---|
| A0 | Push batch 8 to `main` (done) | [A](business/owner-decisions-2026-12-24.md#a-push-to-main) |
| B1 | Deposit milestone in the app only if synced within 5 minutes; push after that | [B](business/owner-decisions-2026-12-24.md#b-earlier-items) |
| B2 | Accept the test changes for the first-month wording and the "See entries" link | [B](business/owner-decisions-2026-12-24.md#b-earlier-items) |
| B3 | A past month says which categories were in each bucket | [B](business/owner-decisions-2026-12-24.md#b-earlier-items) |
| C1 | Offline banner on the four tabs | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C2 | Provisional chip opens the first unknown in quiz order | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C3 | Invite code field stays on the consent screen | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C4 | Money-type reveal on the first Insights visit after it unlocks | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C5 | "Past months" row opens the month picker | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C6 | A Grade badge only at month close | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C7 | No badges on the You tab in V1 | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C8 | Coin history "Pending" is held referrals only | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C9 | Entry list: no category or bucket picker; an Investments chip instead | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C10 | No "Subscriptions" in statements; offered as bills | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C11 | Card-bill question only for names with "card" or "credit" | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C12 | Rooted-phone warning, Android only, from Play Integrity | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C13 | Device attestation: design note now, build later | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C14 | Voice mic: a design note first, then on-device Android `en-IN` only | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| C15 | Certificate pinning, release builds, with a backup pin | [C](business/owner-decisions-2026-12-24.md#c-builder-product-gaps-prd-v1) |
| D1 | PDF only, no CSV | [D](business/owner-decisions-2026-12-24.md#d-lane-m-statement-parser) |
| D2 | Files with damaged last pages: decide later | [D](business/owner-decisions-2026-12-24.md#d-lane-m-statement-parser) |
| D3 | Blank pages stay "unreadable" | [D](business/owner-decisions-2026-12-24.md#d-lane-m-statement-parser) |
| D4 | Rotated pages stay "unsupported layout" | [D](business/owner-decisions-2026-12-24.md#d-lane-m-statement-parser) |
| D5 | Hard-to-categorise merchants | [D](business/owner-decisions-2026-12-24.md#d-lane-m-statement-parser) |
| D6 | Never add insurer names to our lists; a member's own payee stays as named | [D](business/owner-decisions-2026-12-24.md#d-lane-m-statement-parser) |
| E1 | Keep "Send code" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E2 | Send-limit wording from the PRD | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E3 | Help hours "9 am – 9 pm" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E4 | Reminder times in the consent text change only at legal review | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E5 | "budget" in the reveal becomes "plan" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E6 | "Themes for your month" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E7 | "Home & bills" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E8 | Replace three share-card lines that praise spending | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E9 | "2 of 5" is banned only as progress toward a level | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E10 | Drop the unused "Monthly Roll (surprise buffer)" rule | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E11 | Update four PRD quotes to the code's wording | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E12 | One name-error text, once row 69 is confirmed | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E13 | "Get the code on WhatsApp" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E14 | P-HowCalc and P-Plan entry points in the docs; no "Your plan" row on You | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E15 | P-Plus and P-PlusActive are "not built in the app" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E16 | Rooted-phone warning | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E17 | `overline` is caption in upper case; no new token | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E18 | Streak strip uses circles | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E19 | Home heading "You are {identity}" | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E20 | Keypad amount uses `amountL` | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E21 | ConfirmSheet documented as built | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E22 | CoinPill states and the Disclaimer link checked | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E23 | `entry` is null on the first screen | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E24 | `text_parsed` fires once per visit | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E25 | Band values the code already uses | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E26 | `was_offline_hours` bands | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E27 | Server events and aggregate tables: design note | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E28 | Events generator emits exact value types | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E29 | Keep "built on batch-9, not on main" notes until the merge | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E30 | MASVS ratings: WS9 decides | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E31 | Show the best streak | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E32 | Data map: list every property PostHog receives | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E33 | Data map: say PostHog's queue is stored unencrypted | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E34 | Data map: Sentry sends no performance data | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E35 | Data map: Sentry starts before sign-in | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E36 | Data map: no push token is collected yet | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E37 | Data map: add the four missing tables | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| E38 | Account deletion deletes the member's PostHog data | [E](business/owner-decisions-2026-12-24.md#e-lane-d-docs-vs-code) |
| F1 | Open P-Plan from Insights, You and Home's "See plan", with the exit to P-Bucket | [F](business/owner-decisions-2026-12-24.md#f-builder-new-questions) |
| F2 | Caption under a pre-filled quiz field | [F](business/owner-decisions-2026-12-24.md#f-builder-new-questions) |
| F3 | Next level's name on the share card | [F](business/owner-decisions-2026-12-24.md#f-builder-new-questions) |
| F4 | Share on the monthly read and level-up | [F](business/owner-decisions-2026-12-24.md#f-builder-new-questions) |
| G1 | Hide the premium field until some cover is Yes | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G2 | The api applies the premium rule on recompute | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G3 | Keep reveal reasons such as "below 3 months' salary" | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G4 | N12 never repeats a variant; `notifications.variant` | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G5 | No push for the first check-in | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G6 | "In-app first" can't hold for N13, N16, N18 and N19 | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G7 | A deferred N16 goes at the next 7 pm | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G8 | Numbers without ₹ allowed in names in push | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G9 | Reject only the bad event in a batch | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G10 | Re-pushed entries keep their id, with a new event id | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G11 | In-app milestone within 5 minutes, push after | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| G12 | Plurals in the dictionary | [G](business/owner-decisions-2026-12-24.md#g-lane-r-rules-conformance-batch-1) |
| H1 | No page listing every config version in V1 | [H](business/owner-decisions-2026-12-24.md#h-lane-w-admin-console-and-infra) |
| H2 | Reveals limited to 30 an hour per staff member | [H](business/owner-decisions-2026-12-24.md#h-lane-w-admin-console-and-infra) |
| H3 | A bucket for data exports the admin api can write to, with a narrow role | [H](business/owner-decisions-2026-12-24.md#h-lane-w-admin-console-and-infra) |
| H4 | An inactive device is one that was switched off | [H](business/owner-decisions-2026-12-24.md#h-lane-w-admin-console-and-infra) |
| H5 | Staff switched off earlier get the migration day as their leaving date | [H](business/owner-decisions-2026-12-24.md#k-sign-in-copy-and-the-add-bar-builder-oq-b20b23) |
| I1 | Records are deleted by themselves after the proposed periods; counsel confirms them | [I](business/owner-decisions-2026-12-24.md#i-for-your-legal-review-added-to-the-release-gates) |
| J1 | Two-word category words | [J](business/owner-decisions-2026-12-24.md#j-lane-r-batch-2-no-bugs-found-in-cycles-streaks-or-coins) |
| J2 | "PG" after a gateway's name means the gateway | [J](business/owner-decisions-2026-12-24.md#j-lane-r-batch-2-no-bugs-found-in-cycles-streaks-or-coins) |
| J3 | Late window no longer "proposed" | [J](business/owner-decisions-2026-12-24.md#j-lane-r-batch-2-no-bugs-found-in-cycles-streaks-or-coins) |
| J4 | Marking a bill paid counts toward the streak | [J](business/owner-decisions-2026-12-24.md#j-lane-r-batch-2-no-bugs-found-in-cycles-streaks-or-coins) |
| J5 | A-07 can approve a payout after a failed device check | [J](business/owner-decisions-2026-12-24.md#j-lane-r-batch-2-no-bugs-found-in-cycles-streaks-or-coins) |
| J6 | Two separate pending numbers: held and unsynced | [J](business/owner-decisions-2026-12-24.md#j-lane-r-batch-2-no-bugs-found-in-cycles-streaks-or-coins) |
| J7 | Family words and "food" for typed entries only | [J](business/owner-decisions-2026-12-24.md#j-lane-r-batch-2-no-bugs-found-in-cycles-streaks-or-coins) |
| K1 | "Send code" is always enabled; invalid numbers show an error | [K](business/owner-decisions-2026-12-24.md#k-sign-in-copy-and-the-add-bar-builder-oq-b20b23) |
| K2 | OTP limit wording | [K](business/owner-decisions-2026-12-24.md#k-sign-in-copy-and-the-add-bar-builder-oq-b20b23) |
| K3 | The name screen says "Continue" | [K](business/owner-decisions-2026-12-24.md#k-sign-in-copy-and-the-add-bar-builder-oq-b20b23) |
| K4 | No add bar until tracking is set up | [K](business/owner-decisions-2026-12-24.md#k-sign-in-copy-and-the-add-bar-builder-oq-b20b23) |
| K5 | Offline message on the phone screen | [K](business/owner-decisions-2026-12-24.md#k-sign-in-copy-and-the-add-bar-builder-oq-b20b23) |
| L1 | Day 1 shows Salary · Next salary · Spent | [L](business/owner-decisions-2026-12-24.md#l-a-test-change-for-the-day-1-money-card) |
| L2 | Online-only buttons are disabled offline with "Needs internet" | [L](business/owner-decisions-2026-12-24.md#l-a-test-change-for-the-day-1-money-card) |
| L3 | A past cycle opens Spends read-only | [L](business/owner-decisions-2026-12-24.md#l-a-test-change-for-the-day-1-money-card) |
| L4 | "coffee" is Food | [L](business/owner-decisions-2026-12-24.md#l-a-test-change-for-the-day-1-money-card) |
| L5 | The goal tip opens the goal editor with its suggested date in words | [L](business/owner-decisions-2026-12-24.md#l-a-test-change-for-the-day-1-money-card) |
| L6 | No badges on share cards | [L](business/owner-decisions-2026-12-24.md#l-a-test-change-for-the-day-1-money-card) |
| L7 | The badge flow checks title and date separately | [L](business/owner-decisions-2026-12-24.md#l-a-test-change-for-the-day-1-money-card) |
| M1 | Pin both of Google's certificate authorities | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M2 | CAA (certificate) DNS records on `api.` and `admin.` only | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M3 | Sentry project in the EU region | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M4 | Sentry install ID on sessions, not on native crashes | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M5 | The owner supplies the company name and Grievance Officer for the consent notice | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M6 | Re-consent on P-Consent with "What's changed" on top | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M7 | The owner supplies the Expo token and `eas.json` | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M8 | iOS store builds drop local networking | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M9 | The iOS app switcher hides code screens | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M10 | Dates and amounts read in full | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M11 | Day map opens as a list at large text | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M12 | Passed rings drawn at 100% | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M13 | Focus ring on hero cards uses `accent.onInverse` | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M14 | Undeclared colour pairs are declared and checked | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M15 | Badges stay two to a row at large text | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M16 | Toasts wait while touched; story cards never advance alone | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M17 | Monthly read reads Close first | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M18 | Ladder rows stay tappable | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M19 | Consent hint above Continue, naming the three ticks | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M20 | "Try again" on goal detail and You load errors | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M21 | "Keep my account" before launch | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M22 | Milestone first, then the level-up | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M23 | The Provisional chip is a button | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M24 | iOS nightly limit 240 minutes | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M25 | 10 code sends a day per device, to any numbers | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |
| M26 | Leave out Sentry's web replay and feedback | [M](business/owner-decisions-2026-12-24.md#m-from-your-four-lanes-reports-s-a-e-p-recommendation-first) |

## Notifications

| ID | Meaning | Source |
|---|---|---|
| N01 | Sign-in code by SMS | [Catalogue §2.1](product/notifications.md#21-account-security-and-privacy-class-t) |
| N02 | Sign-in code by WhatsApp | [Catalogue §2.1](product/notifications.md#21-account-security-and-privacy-class-t) |
| N03 | Your account was opened on a new phone | [Catalogue §2.1](product/notifications.md#21-account-security-and-privacy-class-t) |
| N04 | Your data export is ready | [Catalogue §2.1](product/notifications.md#21-account-security-and-privacy-class-t) |
| N05 | Your deletion request is confirmed | [Catalogue §2.1](product/notifications.md#21-account-security-and-privacy-class-t) |
| N06 | The code for an export or deletion; same as N01 | [Catalogue §2.1](product/notifications.md#21-account-security-and-privacy-class-t) |
| N07 | A bill is due in 2 days | [Catalogue §2.2](product/notifications.md#22-money-due-dates-class-t) |
| N08 | A bill is due today | [Catalogue §2.2](product/notifications.md#22-money-due-dates-class-t) |
| N09 | Salary was added | [Catalogue §2.3](product/notifications.md#23-salary-day-and-the-monthly-read-class-n) |
| N10 | Please update your balance | [Catalogue §2.3](product/notifications.md#23-salary-day-and-the-monthly-read-class-n) |
| N11 | Your monthly read is ready | [Catalogue §2.3](product/notifications.md#23-salary-day-and-the-monthly-read-class-n) |
| N12 | Daily reminder to log | [Catalogue §2.4](product/notifications.md#24-daily-habit-and-streak-class-n) |
| N13 | A streak freeze covered yesterday | [Catalogue §2.4](product/notifications.md#24-daily-habit-and-streak-class-n) |
| N14 | Your weekly check-in is ready | [Catalogue §2.5](product/notifications.md#25-weekly-check-in-class-n) |
| N15 | A goal passed a milestone | [Catalogue §2.6](product/notifications.md#26-goals-levels-and-insights) |
| N16 | Your money type is ready | [Catalogue §2.6](product/notifications.md#26-goals-levels-and-insights) |
| N17 | Some coins expire soon | [Catalogue §2.7](product/notifications.md#27-coins-and-referrals-class-n) |
| N18 | A friend joined with your invite | [Catalogue §2.7](product/notifications.md#27-coins-and-referrals-class-n) |
| N19 | Coins for a friend who finished setting up | [Catalogue §2.7](product/notifications.md#27-coins-and-referrals-class-n) |
| N20 | Your level went up while you were away | [Catalogue §2.6](product/notifications.md#26-goals-levels-and-insights) |
| I01 | In the app: coins earned | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I02 | In the app: badge earned | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I03 | In the app: a streak starts fresh | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I04 | In the app: what a freeze is | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I05 | In the app: try uploading a statement | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I06 | In the app: what changed since last time | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I07 | In the app: the balance is out of date | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I08 | In the app: the level went down, and the way back | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I09 | In the app: invite a friend, after a good moment | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I10 | In the app: offline entries have synced | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| I11 | In the app: coins for setting up | [Catalogue §2.8](product/notifications.md#28-in-app-only-messages-class-i) |
| D01 | Off in V1: Plus is ending | [Catalogue §2.9](product/notifications.md#29-defined-but-off-in-v1) |
| D02 | Off in V1: credit score refreshed | [Catalogue §2.9](product/notifications.md#29-defined-but-off-in-v1) |
| D03 | Off in V1: loan offer | [Catalogue §2.9](product/notifications.md#29-defined-but-off-in-v1) |
| D04 | Off in V1: payment SMS | [Catalogue §2.9](product/notifications.md#29-defined-but-off-in-v1) |

## Scheduled jobs

Times are IST. How to run one again: [the runbook](infra/runbooks/rerun-scheduled-job.md). Three more Cloud Run jobs are started by hand or by a deploy: `migrate` (database changes), `smoke` (checks a deploy), and one-off runs of `migrate` with another entry file ([deploys](engineering/runbooks/deploy-and-rollback.md)).

| ID | Meaning | Source |
|---|---|---|
| `salary-credit` | 00:05 daily. Adds the salary for members paid today, or marks the balance out of date | [code](../apps/api/src/jobs/salary-credit.ts) |
| `cycle-close` | 00:10 daily. Closes the cycle that ended yesterday and makes its monthly read | [code](../apps/api/src/jobs/cycle-close.ts) |
| `coins` | 01:00 daily. Closes streak days, uses freezes and gives coins | [code](../apps/api/src/jobs/coins.ts) |
| `coin-expiry` | 02:00 daily. Expires coins after 12 months, oldest first | [code](../apps/api/src/jobs/coin-expiry.ts) |
| `bill-reminders` | 10:00 daily. Plans N07 and N08 | [code](../apps/api/src/jobs/bill-reminders.ts) |
| `nudges` | Every 15 minutes. Plans the daily reminder for members who chose that time | [code](../apps/api/src/jobs/nudges.ts) |
| `notifications-dispatch` | Every 5 minutes. Sends every push that is due | [code](../apps/api/src/jobs/notifications-dispatch.ts) |
| `weekly-checkin` | Sunday 19:00. Makes the weekly check-ins | [code](../apps/api/src/jobs/weekly-checkin.ts) |
| `privacy-requests` | Hourly. Builds data exports, erases accounts that are due and clears old records | [code](../apps/api/src/jobs/privacy-requests.ts) |
