# Open owner questions, days 3 to 6 and the night of 25 December

Every question the lanes have asked the owner that is still open, taken from their status files for 24 to 28 December 2026 (the 28th is the overnight run). Each is listed once, with the recommendation first. **Nothing here is decided** unless its row says so. Checked against `ws9/batch-9` at 87822230, at 08:00 on 25 December.

- **IDs** (`OD-1`…) belong to this page only, and don't change when a row moves. OD-121 to OD-146 were added on day six, OD-147 on during the night of 25 December.
- **Asked by** gives the lane, the day of its file and its question number: `S24.8` is question 8 in lane S's file of 24 December. Files are in [status](status/); some are still on their lane's branch. **R** is lane R, the release-candidate check. A branch marked *not pushed* is only on its lane's computer: batch-9's red gate holds it back (OD-147).
- **Blocks** says what waits. "Nothing" means today's behaviour simply stays.
- **Answered** questions leave the lists and go to [§10](#10-no-longer-open), with where the answer is.
- The orchestrator's own `N` list isn't in the repo, so a question may have been answered there. If so, its row can go.
- The longer-standing business questions (Q1 to Q40) are in [open-questions.md](../business/open-questions.md) and aren't repeated.

## 1. Answer these 10 first

In this order. The first six hold finished work or are wrong for a member today; the rest hold the launch.

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-147 | **batch-9's gate is red: may two test lines change?** Yes. Two pairs of merged branches disagree, and the merged behaviour is right in both. Merge `proposal/batch-9-green`, which has both edits. `proposal/declared-503` and `proposal/statement-upload-overlap` and lane S's `proposal/upload-overlap-test` are the same edits, one each: merge the first and drop those three | H28.1, R28.1, S28.1, A28.1 | **Everything.** No lane can gate green without it. Then `proposal/lane-a-held`, which already contains it |
| OD-1 | **Putting money in a goal raises "left until salary".** Follow PRD §6.18 rule 2, so it stays the same: a ₹2,000 deposit moves it from ₹31,000 to ₹33,000 today. The same goes for investments. Conflict-log 39 | H25.2, Q27, F28.2, R28.2 | A money figure shown on Home. Lane F has built it: `proposal/goal-deposit-balance`, *not pushed* |
| OD-121 | **A cycle close missed for a day is never made up.** Let lane E's `age-account-four-closes.test.ts` change: it expects only the newest of three unclosed months to close, and catching up closes all three (`closed: 1, caughtUp: 2`) | H27.1, H28.2 | `proposal/cycle-close-catch-up`. Until then a month missed by one night's run is never closed |
| OD-3 | **Admin-only approval of held referrals: may four tests change?** Yes. The rule is decided (J5); two api tests and two console tests still approve as support. Merge both branches together, or support sees a button that answers "no access" | S27.1, S28.3, Q28.1 | `proposal/referral-approve-role` and `proposal/approve-admins-only`, ready to merge together |
| OD-146 | **Do the paging changes go in before the first store build?** Yes. Lists that send everything today would send one page, so an installed app that doesn't follow the cursor would lose rows | Q28.2 | `proposal/paging-goals`, `-history`, `-account` and `-admin`, each with its app half (`-mobile`, on top of `proposal/lane-a-held`) or console half (`proposal/paging-admin-console`) |
| OD-57 | **May N03, the new-phone alert, be sent in quiet hours?** Yes, it is a security alert. Answer OD-58 and OD-59 with it: together they settle who gets a push | H24.9, H25.4 | Launch; push going live |
| OD-70 | **A separate database login for migrations.** Yes, before the first deploy. It needs one command by hand in each environment | S25.14, S28.4 | Launch; `proposal/migration-login` |
| OD-87 | **Who publishes the web deletion page, and when?** Needs a name and a date from you | Q27 | Google's form needs its address, so the Play submission |
| OD-78 | **Ten tables have no retention row.** Take the draft in [§11](#11-draft-retention-rows-for-the-owner-and-counsel) to counsel, with OD-86, OD-129 and OD-130 | Q27 | retention.md; release gate on retention; `sync_events` deletion |
| OD-8 | **Accept the 13 listed security advisories until 6 March 2027?** Yes | S24.7 | `proposal/dependency-audit`; `security.yml` stays red |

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
| OD-23 | **Six roundings have no spec line.** Add them as the code is today, except Comeback Kid's | F26.7, F28.9 | `docs/engine-rounding-lines` |
| OD-24 | **Two equal payments on one day are both marked as likely duplicates.** Keep it | F26.3 | A doc line |
| OD-25 | **An inviter who keeps their account isn't paid later for a friend who joined meanwhile.** Keep it | H25.6 | Nothing |
| OD-26 | **The invite screen promises coins that never come (E-AC8).** It says friends who join after the monthly limit count from the 1st, but they are never paid. Change the words, not the rule | Q27 | Copy |
| OD-4 | **"Not sure" about an expense can raise the level.** Never let it do better than the known answers allow. This ends exact parity with paisaroll.com's scoring | F24.1 | An engine rule and its spec |
| OD-5 | **Amounts misread in typed entries:** "2 hazaar" is read as ₹2, "Lunch 250,80 auto" as ₹25,080. Accept lane F's fixes with their test edits: the tests asserted the old answers. One side effect, as the spec has it: "500 petrol 2 litre" reads ₹2, marked for checking | F26.5, F28.1 | `proposal/amount-words`, and `proposal/spec-diffs` (*not pushed*). Spec differences D-2, D-6, D-7, D-8 and D-23 are still open |
| OD-122 | **How far back the catch-up looks.** 3 cycles (PROPOSED): it covers a missed run, a long outage and the 30-day deletion wait | H27.2, H28.3 | With OD-121 |
| OD-123 | **A month closed late sends no salary-day push** (N09, N10). Keep it so | H27.3 | Nothing |
| OD-128 | **A Sunday check-in that doesn't run is lost,** and a first check-in on a Saturday is followed by the weekly one on Sunday: 10 coins two days running. Leave both | H27.8 | Nothing |
| OD-148 | **A better answer should never lower the level.** Agree the rule. Today, finishing the emergency fund can move a member from The Money Master to The Strategist, and a raise or a lower rent can cost a level too: investing is scored against the plan's amount, and that amount changes. Goes with OD-4 | F28.3 | An engine rule and its spec |
| OD-150 | **Three rules for typed amounts.** Add up "1 hazaar 5 sau" (today it is marked for checking); leave "lakh" unread in V1, as the spec says; keep "&" inside a name, so "H&M 500" is one item | F28.5, F28.6, F28.7 | An engine-spec line |
| OD-151 | **"Salary 500" typed in the add bar is saved as a spend.** Hold income and investment words back, or at least ask first. Also add "fees" to Family, or change the doc | F28.8 | An engine change |
| OD-160 | **A salary changed between 00:00 and 00:10 on salary day,** after the app opened the new month, leaves that month's plan on the old salary. Accept it: ten minutes a month | H28.6 | Nothing |
| OD-163 | **When do the 7th day's coins and badge arrive?** With that day's first entry, as journey J5 says. Today they come after midnight, when the day closes. If midnight is wanted, J5 changes instead | R28.3 | Test on `ws9/rc-repro-seventh-day` |
| OD-164 | **A balance that began the day outdated and is updated the same day still earns the 20 "fresh balance" coins.** Don't pay, or say in J8 step 5 that it is forgiven | R28.4 | Test on `ws9/rc-repro-balance-fresh` |

## 3. What people see in the app

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-28 | **Big amounts break in two at large text.** Shrink them just enough to stay on one line, at large text only | A24.OQ-A, A25 | Accessibility sign-off |
| OD-6 | **What to say when the phone is online but the server can't be reached.** PROPOSED copy: "We couldn't reach PaisaRoll. Check your internet and try again." Today it says "You're offline" | E26.6 | Three iOS flows |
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
| OD-41 | **P-Privacy's statements after a server error.** Say "Couldn't load", not "You're offline" | A26.A4, A28.10 | One existing test |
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
| OD-56 | **What works offline after a restart.** `ws3/offline-persist` saves the plan. For coin history and goal deposits, which screens.md also promises, merge `proposal/offline-persist`: it changes a day-five test that says these two keep no copy | G26.3, G28.1, A28.2 | `proposal/offline-persist`; screens.md is wrong until then |
| OD-131 | **What the app says after a server fault.** Use copy-style's "Something went wrong on our side. Try again in a moment." The server says "Please try again." | H27.11, H28 error words 1, A27.B1 | One line in the api; `deposit-times.test.tsx` changes with it |
| OD-132 | **"Not found." and "Some details are missing or not valid."** Say what to do next, as copy-style §9.2 rule 1 asks. About ten messages have this gap (`docs/api-error-words`). Add a next step only where there is one | H27.12, H28 error words 3, A27.B2 | Copy |
| OD-133 | **P-FreezeSheet can say "You need 50 coins. You have 120."** when the phone's balance is out of date. Show the server's words then | A27.B3 | `rewards.test.tsx` |
| OD-134 | **P-Balance before setup** shows the generic error. Show the server's words, which say to set up first | A27.B4 | Nothing |
| OD-135 | **Screens that work from saved data but have no offline entry in screens.md.** Add "O (cached)" to P-Level, P-CyclePicker, P-MoneyType, P-MoneyTypeReveal and P-Grade | A27.B5 | screens.md |
| OD-136 | **Screens that can fail to load but have no error entry in screens.md.** Add it to P-Level, P-MoneyType, P-Grade, P-CyclePicker, P-Insights, P-DayMap, P-Bucket and P-CategoryMap. All show Try again already | A27.B6 | screens.md |
| OD-137 | **P-Share's money type, when it can't load,** says "This card isn’t ready yet." Show the usual error with Try again | A27.B7 | Nothing |
| OD-138 | **Coins of 1,000 or more have no comma.** Group them like rupees, and say so in copy-style §8 | A27.B8 | Copy |
| OD-152 | **What a full phone says.** PROPOSED copy: "Your phone is full. Free up some space and try again." For now the branch uses "We couldn't save that. Please try again." | G28.2 | Copy |
| OD-154 | **A phone whose clock is a day fast.** Let the app take today's date from the server once it has heard it. Today every entry with the offered date is refused until the member changes it on each | G28.4 | offline-sync §9 |
| OD-155 | **Home's money card offline, once the month has ended.** Say that these are last month's amounts. Today it shows them with "1 day to salary" | G28.5 | Copy |
| OD-162 | **Four wording choices.** Wrong code: keep "That code didn't match. {n} tries left." Empty statement: "We couldn't find any spends in this statement. Try another month's PDF." Date outside the month: "Pick a date since your last salary day." And let copy-style.md link to the full list of server messages | H28 error words 2, 4, 5, 6 | Copy |
| OD-175 | **When is the code offered on WhatsApp?** After the second send. The app waits for the third, following the PRD's text; the PRD's acceptance line B-AC3 and the server say earlier or allow it | Q28.3 | `sign-in.test.tsx` changes with it (lanes A and H) |
| OD-177 | **Three small app changes, each with an edit to an existing test.** Accept them: `bills-add`, a missing test ID on P-Bills; a loading and error state for P-Bucket's category map (add Er to its row in screens.md); and counting a notification prompt only when the phone shows one | A28.3, A28.4, A28.6 | `proposal/testids-overnight`, `proposal/bucket-map-error`, `proposal/permission-prompt-event` |
| OD-178 | **The offline line is shown twice on Home, Spends and Goals** once O3's wording is in: in the banner and on the card. Drop the card's. Merge the wording together with lane E's flows, which assert the old words | A28.5 | `proposal/offline-wording`; tests that look for the card's line |
| OD-179 | **Focus and names.** Keep "slider" in slider names; let Return in earlier boxes only leave the box, as accessibility.md §6.1 says; leave focus on the button after a wrong code or statement password | A28.7, A28.8, A28.9 | A line in accessibility.md |
| OD-180 | **P-Bucket's "Last 3 months" vanishes when it can't load.** Say so. Needs your words | A28.11 | Copy |
| OD-181 | **P-Plan, P-PlanInputs and P-Level have no way back on screen while they load.** Show the title and Close from the start | A28.12 | Nothing |

## 4. Notifications

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-58 | **Do bill reminders need the `reminders` consent?** No; counsel confirms | H24.9, H25.4 | Launch |
| OD-59 | **Push tokens need both the phone's permission and `reminders`,** so without it nobody gets service messages by push. Keep it, and decide before push goes live | G26.1 | Push going live |
| OD-60 | **Privacy texts once push is on.** Update them in the release that adds the EAS project ID | G26.2 | Push going live |
| OD-61 | **The deletion notice SMS (N05) can go twice if the job dies between sending and saving.** Two lanes disagree. Recommended: keep it so, since a lost deletion notice is worse than a repeated one (lane H). Lane P would protect it like pushes: lost rather than sent twice | P24.1, H28.4 | Nothing |
| OD-127 | **N14 is dropped once the check-in is finished, not once it is opened.** Leave it: "opened" needs a new column | H27.7 | Nothing |
| OD-141 | **50 pushes at a time.** Yes. The reminder for 100,000 members takes about 14 minutes | P26.3 | Nothing |
| OD-159 | **"Your data is ready" (N04) is lost if the job dies just after the export is ready.** Accept it for now: the export is in the app, and the notice is never sent twice | H28.5 | Nothing |
| OD-161 | **Easing off after 5 ignored reminders (G11) is Proposed and not built.** Decide before the beta. Until then a member who leaves on day one gets a reminder every day | H28.7 | The beta |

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
| OD-71 | **Alert on a surge of OTP messages.** Built and switched off. Set its number after two weeks of beta | S25.16 | The alert |
| OD-72 | **A daily code limit per internet address.** Yes; the number comes from beta traffic | S26.19 | The number |
| OD-73 | **Anyone can block a number from signing in for a while.** Accept for launch; support can unlock | S26.20 | Nothing |
| OD-74 | **A sign-in code and a deletion code can both be live.** Keep it and correct auth-sessions.md | S26.21 | A doc line |
| OD-75 | **Threshold for "codes the provider refuses".** Keep 20% over 5 minutes for the beta | S26.26 | Nothing |
| OD-76 | **Allowed licences.** Confirm the list with counsel | S26.25 | `proposal/licence-check` |
| OD-77 | **Switches for an OTP outage.** Build the two in lane H's design (`docs/otp-outage`) before launch: send codes by WhatsApp first, and put new codes on hold. Admins only, with two people holding the role. Also approve "We sent it to {{phone}} on WhatsApp." and "Codes are delayed right now. Please try again in a little while." | Q26.17, H28 OTP 1–5 | Without the first, a full SMS outage stops every sign-in even while WhatsApp works |
| OD-144 | **A way to end everyone's sessions at once.** Yes, before launch. Today support ends one member's at a time, and a leaked signing key means changing the key | S27.4 | Launch, if you agree |
| OD-142 | **One statement upload at a time per member,** with "try again in 30 seconds". Yes, as built. It is counted per api instance | S27.2 | Nothing |
| OD-143 | **A statement with a script or an attachment inside.** Don't refuse it: neither is run or stored, and real bank files may have them | S27.3 | Nothing |
| OD-153 | **A random wait on top of the server's "try again after".** Merge it, so phones turned away together don't all return together. Six existing tests expect the exact time and were edited | G28.3 | `proposal/retry-after-jitter` |
| OD-157 | **Limits lane G chose.** A "try again after" counts for at most 24 hours, and a clock difference counts from 2 minutes. Accept both | G28.7 | Nothing |
| OD-167 | **A lost answer to a session renewal signs the member out.** Accept the fix, with four test edits. Cost: someone who copied both the old token and the device ID could use it for up to 30 days instead of 60 seconds, but only if the answer really was lost | S28.2 | `proposal/refresh-grace` |
| OD-169 | **Check the app's build for secrets.** Yes | S28.6 | `proposal/bundle-secrets-sweep` |
| OD-171 | **Should an export link stop after its first download?** No: a download that breaks off would mean asking again | S28.8 | Nothing |
| OD-173 | **Leave Expo's WebView out of the native builds.** Yes, tried on a nightly first: Expo's development error screen may use it | S28.10 | Nothing |
| OD-174 | **A daily limit on uploads that aren't PDFs.** Yes, 20 a day per member. Today only the edge limit holds them | S28.11 | Nothing |

## 6. Privacy, retention and counsel

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-79 | **Coded marker of a phone after the device purge.** Keep one for 12 months; counsel confirms | S24.2 | A second referral reward is possible without it |
| OD-9 | **Withdrawing "account updates".** Treat it as deleting the account, as consents.md §4.9 says; §2 says something else. Today it is recorded and stops nothing | S26.23 | The consent matrix; counsel |
| OD-129 | **Deleted entries and old notification records should go after 90 days** (retention.md §3.2, PROPOSED), and nothing deletes them. Build it once counsel agrees the period | H27.9 | Two retention rules that aren't built |
| OD-130 | **Counsel: keeping an erased member's fraud marker for 12 months.** Accept it. They are deleted after that now; before 24 December they never were | H27.10 | retention.md C2 |
| OD-80 | **Former staff emails on records they made.** Replace with the staff ID after 3 years | S24.4 | Nothing |
| OD-81 | **Phone numbers and emails typed into admin notes.** Have the api refuse them | S26.22 | An api change |
| OD-82 | **Withdrawn consents after a restore.** Add the member ID to the log line; counsel agrees first | S26.24 | Restores lose them |
| OD-83 | **Deletion requests after a restore.** Use the server log as the copy, with an hourly line and a script (`docs/deletion-durability`), built before launch. Add the cancelled-deletion warning to the restore runbook now, and send no second notice. Counsel: may the member ID stay in the log for 400 days after erasure? | Q26.18, H28 deletion 1–4 | Restores lose them |
| OD-84 | **Raising the sync epoch after a restore.** A small reviewed SQL script, before the first drill on staging | Q24.7 | A restore step with no tool in the console |
| OD-85 | **Store privacy forms.** Answer from the exact build submitted; declare the step counts before sign-up as required | Q27 | Store submission |
| OD-86 | **For counsel:** is "cover held" health data, must a network address be declared, and what is the basis for crash reports before sign-up? | Q27 | Store submission, gate G-5 |
| OD-156 | **The saved analytics answer stays on the phone after a sign-out,** with the member's ID. Delete it at sign-out; two cells of a day-five test change | G28.6 | Nothing |
| OD-158 | **Delete sent changes from the phone after 7 days** (offline-sync §3, not built). Build it before launch | G28.8 | Launch, if you agree |
| OD-170 | **Remember a number the member gave up,** as a keyed hash for 12 months, so it can't earn a second referral reward. Yes, once counsel agrees (dpdp.md L8) | S28.7 | `proposal/referral-number-change` |

## 7. Admin console

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-88 | **Page titles.** Name the page first: "Users · PaisaRoll admin" | Q24.14, Q26.11 | Telling screen readers the page changed |
| OD-7 | **Staff can't find a member by support ID.** Add a search by it to the contract, the api and A-01. Members see only that ID | Q26.3 | Support work at launch |
| OD-89 | **Missing names in the audit log.** Approve the ten proposed, and word `session.refresh_reused` and `analytics.erased` | Q24.5 | The Action filter |
| OD-90 | **Retry dialog text (A-05).** "The export starts again now. If it fails, the next hourly run tries again. Its due time stays the same." | Q24.6 | Copy that is wrong today |
| OD-91 | **A line asking staff not to type names or numbers.** Approved; product still owes the words | H24.3 | Copy |
| OD-92 | **Referrals held 7 days.** Mark them in the review queue, not by email | H25.3 | Copy |
| OD-93 | **Missing parts.** Build export and deletion requests by staff first, then a grievance queue if D16 stands. Drop "Request detail" | Q26.8 | Support work at launch |
| OD-94 | **Audit CSV.** Keep UTC, add a byte order mark for Excel, and tell staff about the cut at 10,000 rows | Q26.9 | Copy |
| OD-95 | **Words added: "Default: …" and "Referral review".** Approve both | Q26.12 | Nothing |
| OD-96 | **A half-filled form when sign-in expires.** Accept: the text stays until a reload | Q26.13 | Nothing |
| OD-97 | **The staff-ID filter needs the full ID, but the list shows 8 characters.** Let it accept the 8 | Q27 | A contract change |
| OD-126 | **Admin lists send 25 rows when not asked for a number; api.md rule 9 says 50.** Keep 25 and write it in api.md | H27.6 | A doc line |
| OD-140 | **How many staff will use the console?** Confirm 5. The load test uses ten times that | P26.2 | Nothing |
| OD-176 | **When a page has loaded and a later refresh fails, the error replaces the data.** Keep the data, with the error above it | Q28.4 | Nothing |

## 8. Statement parser

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-98 | **Real statements.** One anonymised statement from each of the five supported banks before the beta | F24.6 | Confidence in the parser |
| OD-99 | **Cover pages.** Look for the bank's name on every page up to the table | F24.4 | Nothing |
| OD-100 | **Which banks next?** Bank of Baroda, Union Bank, Punjab National Bank and Canara Bank | F24.5 | Parser work |
| OD-101 | **"Sept" and dates with no year.** Wait for the real statements | F26.9 | OD-98 |
| OD-102 | **"LIC" and "LIC Housing Finance".** Keep both; they are different payees | Q26.7 | Nothing |
| OD-103 | **Faster bill detection.** Yes, as a small task with the same results. The upload test of day five makes it more pressing | P25.3, P26.4 | Two very long statements at once can be refused |
| OD-104 | **A spreadsheet export for members.** Keep the one JSON file (ADR 0202) | F26.4 | Nothing |
| OD-149 | **Rows dated more than 92 days outside the printed period.** Leave them out, with a warning, when the statement would otherwise run past 6 months | F28.4 | A PROPOSED rule in statement-parser.md |

## 9. Tests, devices, tools and hosting

| ID | Question and recommendation | Asked by | Blocks |
|---|---|---|---|
| OD-105 | **J18's last check.** Merge `ws9/j18-card-check`; today's step can't fail on Android | E24.1 | That branch |
| OD-106 | **Rewards badges on iOS.** Merge `ws9/rewards-badges-ios`: check two hidden pictures on Android only. It is brought up to batch-9 at 2bd02cf8 | E24.2 | That branch; one iOS failure every night |
| OD-107 | **One iOS nightly on `ws9/e2e-ios-files`.** Yes, about 3½ hours of runner time | E25.2 | Three statement flows on iOS |
| OD-108 | **Splitting the iOS nightly (N5).** Decide after its first run with the faster screenshots | E24 (day three).1, E25.4 | Nothing yet |
| OD-109 | **The quiz's Next on iOS.** Use the home-bar step, about 9 minutes less a run | E25.3 | An existing flow step |
| OD-110 | **ADR 0902, Playwright for the console.** Accept: nightly and release candidates, Chromium only | E26.9 | Console tests in a browser |
| OD-111 | **ADR 0502, ruff and mypy for the parser.** Accept | F26.8 | Those checks |
| OD-112 | **The engine test that times out on a busy machine.** Give `invariants.test.ts` 30 seconds | F26.1, F28.10, Q26.10, R28 | An existing test. Lane R followed the onboarding page and never got a green gate because of it |
| OD-113 | **A person with one Android phone and one iPhone.** Run accessibility checklist §3 before the release candidate | A24.OQ-E | Accessibility sign-off |
| OD-114 | **`inlineRequires`.** Turn it on after one nightly pass on each platform: 1,164 modules at launch, not 2,671 | P25.1 | `proposal/inline-requires` |
| OD-115 | **Prod's api size.** Use staging's (6 instances, 20 requests, 10 connections) once staging confirms it | P25.2 | The master plan's figure of 30 |
| OD-116 | **50 to 150 entries a member each month.** Confirm it | P25.4 | The load test's numbers |
| OD-117 | **Breaking-change check on the OpenAPI file.** Build it before the first store release | Q24.2 | testing.md says it exists |
| OD-118 | **Packages with no ADR.** One short ADR for all; sign off 0801 and 0802, whose code is already on `main` | Q26.14 | Nothing |
| OD-119 | **CI fails when a new ID has no glossary line.** Yes, and tell every lane | Q26.15 | Nothing |
| OD-120 | **Where the 18 colour pairs live.** Move them into `packages/design-tokens` | A24.OQ-H | Nothing |
| OD-124 | **May `error-shape.test.ts` follow two contract changes?** Yes. It lists every declared failure, so a new one needs its line: a 409 on `POST /goals` and `POST /bills`, and a 400 on two routes for a body over 256 KB | H27.4, H28.2 | `proposal/idempotent-creates` and `proposal/error-conformance`, both pushed now |
| OD-125 | **Leave `GET /insights/monthly-reads` and `GET /coins/pending` without paging?** Yes. They are short, and existing tests assert the whole answer | H27.5 | Nothing |
| OD-139 | **May the coin-history test change?** Yes, to "no more than the new page". A member with 750 rows then holds 388 nodes instead of 9,927 | P26.1 | `proposal/coin-history-list` |
| OD-145 | **May `ws9/e2e-testid-switch-2` merge?** Yes. It changes nine selectors in three existing flows from words to IDs | E26.8 | That branch |
| OD-165 | **Two fields the api never fills in.** `GET /me` always says the quiz and tracker aren't done, and a salary taken from a statement is recorded as an ordinary change. Fill both in. The second is fixed on `proposal/lane-h-held` | R28.5 | Nothing: the app doesn't read them yet |
| OD-166 | **CLAUDE.md §10's "one package, one pattern" command** doesn't do what it says. Change it to `pnpm --filter @paisaroll/engine exec vitest run allocation` | R28.6 | CLAUDE.md is yours to change |
| OD-168 | **Job alerts: email after one failed run, even for the job that runs every 5 minutes?** Yes to start, then 3 failures in 15 minutes if it is noisy | S28.5 | Nothing |
| OD-172 | **Server errors in Google Error Reporting, not Sentry (ADR 0203).** Yes: free, no new processor, and it reads the logs already kept in Mumbai. It changes the plan's "Sentry (app + API)" | S28.9 | ADR 0203 |
| OD-182 | **Analytics events that can't be sent as events.md says.** Correct the doc: give `cold_start_ms` its bands, leave `source` out of `app_opened`, drop `had_reward` from `goal_deleted` and `network` from `sync_failed`, and accept the seven events the app doesn't send | A28.13–16 | events.md |
| OD-183 | **May three merged flows change with `proposal/lane-a-held`?** Yes. They tap offline buttons that O1 now disables, so the Android nightly fails until lane E changes them: `screen-states/04-insights`, `05-you` and `08-offline-forms` | Q28.5 | The first green Android nightly after that merge |
| OD-184 | **The iOS nightly no longer fits in 240 minutes** with the new flows. Split it in two, rather than raise the limit again (M24) | WS-9, 25 December 07:25 IST | A finished iOS run. Goes with OD-108 |
| OD-185 | **The premium-field flow, again.** Accept the second fix: on iOS the test tool can't read "checked", so the flow reads the value | B, 25 December | `ws9/e2e-fix-premium-field`, one existing flow |

## 10. No longer open

Asked in those files and since settled, so left out above.

| Question | How it was settled |
|---|---|
| OD-2 (Q26.1, P26) | Fixed on batch-9 (`ws2/db-idle-error`): the api keeps running when the database closes a connection |
| H24.1–16 | Approved on 24 December (lane H's 25 December file). What is left of 3, 6 and 9 is OD-91, OD-92, OD-57 and OD-58 |
| OD-27 (E26.7) | Yes: offline, Save on P-GoalEdit, P-BillEdit, P-CategoryMap and P-ProfileEdit, and Send code on P-Delete, are turned off with a reason (conflict-log 108, O1). The app and its flows still have to change |
| OD-3 (Q26.5), the rule | Admin only, for every held referral (J5, confirmed in lane Q's and lane S's briefs). Only the four tests are still a question |
| E26.8, as first asked | `ws9/e2e-screens-faster` is merged. OD-145 took its number |
| Q26.17 (OD-77), the runbook half | `docs/otp-runbook-truth` marks what isn't built. Which switches to build is still open |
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

## 11. Draft retention rows, for the owner and counsel

For OD-78. **Every row is PROPOSED and nothing in [retention.md](../compliance/retention.md) has changed.** Once agreed, paste the rows into its §3.2, whose three columns these are; the reason goes in the pull request. Where a row says "as today", the code already does it.

| Table | Retention while active | On deletion |
|---|---|---|
| `balance_updates` | Life of the account (**Proposed**) | Deleted |
| `no_spend_days` | Life of the account (**Proposed**) | Deleted |
| `goal_milestones` | Life of its goal (**Proposed**) | Deleted with the goal |
| `bill_occurrences` | Life of its bill (**Proposed**) | Deleted with the bill |
| `streak_days` | Life of the account (**Proposed**) | Deleted |
| `insight_impressions` | Life of the account (**Proposed**) | Deleted |
| `user_moments` | Life of the account (**Proposed**) | Deleted |
| `sync_events` | 90 days after `received_at` (**Proposed**) | Deleted |
| `parser_corrections` | Kept: no link to a member (**Proposed**; `consents.md` §4.4) | Not linked to a user ID; nothing to delete |
| `fraud_markers` | Written only at erasure | Kept 12 months, then deleted (**Proposed**; §7.3, C2) |

**Why each one:**

| Table | Reason | Today |
|---|---|---|
| `balance_updates` | The live balance is counted from the last one, and the export lists them | As today |
| `no_spend_days` | Streaks, insights and the monthly read are worked out from them, as from `entries`, which §3.2 already keeps for the life of the account | As today |
| `goal_milestones` | Stops a milestone's coins being paid twice. Follows `goals` | As today |
| `bill_occurrences` | Whether a month's bill was paid. Follows `bills` | As today |
| `streak_days` | The streak and the check-in are counted from them. Follows `streaks` | As today |
| `insight_impressions` | Stops an insight repeating. **A shorter period would also do:** counsel may prefer one, since old rows serve no purpose once the no-repeat window has passed | As today |
| `user_moments` | Stops a one-time screen showing again. A shorter period would show it twice | As today |
| `sync_events` | Stops a change from the phone being saved twice. offline-sync.md §4 proposes at least 90 days, and a phone away for longer does a full resync | **Not built:** nothing deletes them |
| `parser_corrections` | Kept only with the parser-improvement consent, with digits, UPI IDs and emails removed and no user ID. **For counsel:** a typed name could still be in the words. If that makes it personal data, it needs an end date | As today |
| `fraud_markers` | Stops an erased number or phone earning a second referral reward. Two keyed hashes | As today, since 24 December |

This corrects day six's advice of "life of the account for eight": `parser_corrections` can't follow an account it isn't linked to.
