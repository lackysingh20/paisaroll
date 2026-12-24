# Batch 9 release notes

_Branch `ws9/batch-9`, cut from the batch-8 release candidate, which is on `main`. These notes cover what batch 9 adds on top of it, up to `3821d704`, which adds lane E's day-four tests and every day-five branch merged so far (24 December 2026). Lane D wrote them and lane Q brought them up to date three times, from `git log origin/main..origin/ws9/batch-9` and the merged branches' own notes. The commits are listed at the end. Owner decisions are conflict-log row 107 ([owner-decisions-2026-12-24.md](../business/owner-decisions-2026-12-24.md))._

## For people using the app

**Getting started**

- The phone-number screen uses the PRD wording: "Enter your mobile number", or "Welcome back" when you're logging in, and the full "we never ask for passwords or PINs" line. The button stays **Send code** (E1).
- Without internet, the phone-number screen says "Needs internet to send your code." and waits, rather than failing after the tap.
- A wrong code now says how many tries are left: "That code didn't match. 2 tries left."
- Asking for too many codes says "You've asked for a few codes already." with when to try again (E2).
- The name screen's button says **Continue**.
- Unticking "I'm 18 or older" explains why: "PaisaRoll is for people 18 and over."

**Your result and plan**

- You can share your money identity from the result screen. The card shows your identity, its tagline and your next level ("Next: The Strategist"), never an amount, and it is shared as text. You can also share it when you move up a level and at the end of a monthly read (F4).
- "How we calculated this" now opens from your plan and your money level as well as the result.
- When some answers were "Not sure", the Provisional chip on Home, on your goals and on the emergency-fund suggestion opens the first of those answers, in quiz order (C2).
- The quiz asks for an insurance premium only once you've said you have some cover, and counts it only then. Otherwise the premium no longer makes your result provisional.
- Taking the quiz again starts from what you told us before. A small caption under each filled-in answer says where it came from ("From your quiz", "From your setup") and goes once you change it (F2).
- The next steps on the result say "plan", not "budget" (E5).

**Tracking, goals and bills**

- A deposit that moves you up a money level now opens the level-up moment after the deposit is saved.
- The emergency-fund start card shows the suggested target, for example "Reach ₹50,000 → The Strategist".
- Finished goals carry the Goal Achiever badge.
- Marking a bill paid counts toward that day's streak (J4).
- On your first day of tracking, Home's money card shows Salary, Next salary and Spent.
- "See all entries" has an Investments chip (C9).
- If the quiz said you pay EMIs and you haven't added any, Bills offers to add them for reminders.
- Marking a card bill paid (a bill named "card" or "credit") asks "Did you add these card spends one by one?", so nothing is counted twice (C11).
- Spends shows a "Set up your money" card until tracking is set up.
- If a statement can't be read (or has no transactions, or a layout we don't support), you're offered to add your spends by hand. A wrong password doesn't offer it.
- If a statement shows a different salary, turning it on asks first ("Change your salary?").
- After a wrong statement password you can try again without choosing the PDF again. Before, the right password could never work after a wrong one.
- One large emergency-fund deposit that passes every step now finishes the goal. It used to stay open for good.
- The app knows about more everyday spend words, so more entries land in the right category without a correction. "Coffee" is Food (L4). Words such as bhai, maa and ghar count only for what you type, not for statement lines (J7).
- A statement's regular payments are offered as bills; subscriptions are no longer a separate list in V1 (C10).

- Plurals count as the same word, so "snacks" goes where "snack" does (G12). "Didi" joins the family words.

**Insights**

- Your money type is revealed the first time you open Insights after it unlocks (C4).
- A "Past months" row opens the month picker, so earlier monthly reads are easy to find (C5).
- A past month opens its own entries, with Spent and Income at the top. They can be read but not changed (L3). It keeps the categories you used that month, even if you've moved one since (B3).
- "Add a few more spends to unlock your insights" shows only when there are too few spends, not whenever there is nothing to say.
- The A Grade badge is awarded when a month closes (C6).
- The report card and the monthly read open from the fourth salary day on. They showed an error before.
- "vs usual" and the category jump compare a finished short month with whole months, as the rest of the screen does.
- In a past month, editing an entry can't hide another one from its day.
- Coin history marks only held referral coins as "Pending" (C8), and badges stay on Rewards, not on You, in V1 (C7).

**Offline**

- The four tabs show one line at the top when you're offline: "You're offline. Showing what was saved." (C1).
- Set-up, balance updates, plan answers and statement upload say "Needs internet" before you tap, not after.
- Home keeps showing your coins and streak when you open the app offline or a refresh fails.
- An entry sent again after a server restore keeps the time you first saved it, so it can't change today's streak.
- One entry the server refuses no longer holds up the others.
- Back online, the app syncs within 2 seconds, unless the server asked it to wait.
- Changing something the server refused no longer loses your change: it stays on show.
- Putting a wrong phone clock right no longer holds sync back, and sync can't loop when an answer settles nothing.
- After a server restore, a resync that was cut short starts over, so nothing the restore lost is missed.

**Privacy**

- Signing out clears your quiz answers and the copies of your data kept on the phone.
- It also deletes a statement PDF that was picked but not sent, and what Home remembered of your last visit.
- PostHog, our analytics provider, is loaded only when analytics starts, so less loads when the app opens.
- Deleting your account, or withdrawing consent to analytics, also deletes your data at PostHog, our analytics provider, once PostHog is switched on (E38).
- Your data export now also says which badge was for what, when each bill was settled, which statement a bill came from and why a notification wasn't sent.

**Accessibility**

- Amounts and dates are read in full words, errors are announced, and focus moves to the field with the error.
- Layouts reflow at large text, and nothing runs off a small (320 dp) or split screen at 200% text.
- Focus rings show on every control, and focus returns to the control that opened a sheet.
- After you save a goal, a bill, a deposit, an entry, a balance or your profile, focus goes back to where you were; if something is wrong it goes to that field.
- A sheet that never finishes closing can't block the next one: it is let go after 2 seconds (the time is **Proposed**).
- Turning on Reduce Motion part-way ends what is moving.
- At large text the day map opens as a list (M11), and a message at the bottom of the screen waits while you touch it (M16).
- The rings for levels you've passed, and the focus ring on dark cards, are easier to see (M12, M13).
- If a goal or your profile doesn't load, there's now a **Try again** button (M20).
- On the consent screen, the line above **Continue** names the three ticks it needs (M19).
- Every control can be tapped over at least 48 by 48 dp. A text field and a one-character chip were smaller.
- Nothing is cut off at the largest text a phone offers: the day map's dates and legend, and Home's coin and streak pills, were.
- Enter on a keyboard submits the quiz, an entry and the sign-in code.
- A screen reader says "Needs internet" on every screen that shows it.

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
- `GET /insights/summary` adds `incomePaise` and `tilesLocked`; `GET /cycles/{start}/entries` adds `bucketCategories`, the categories each bucket had that month.
- `POST /entries` rejects only the event that fails (`invalid_entry`) and applies the rest (G9). A broken envelope or event ID is still `400`.
- A goal's target date can't be in the past (`400`).
- `POST /admin/users/{id}/reveal` allows 30 reveals an hour for each staff member, then answers `429 rate_limited` with `Retry-After` (H2).
- Answers say `Cache-Control: no-store`, so no cache keeps personal data.
- A push goes out at most once, even when saving it fails, and one user's failure no longer stops everyone after them. A held "money type is ready" push waits for the next 7 pm (G7).
- Building an export no longer holds a database connection while it uploads.
- The web deletion page answers the same way when the SMS provider fails.
- A JSON body over 256 KB is refused before it is read: `400 invalid_request`, or `413 batch_too_large` on `POST /entries`. Every request field now has a maximum.
- The contract lists the statuses the api really sends. 11 routes gain the `400` a malformed ID already got, and statuses that were never sent are gone.
- A referral is checked against every phone the friend has used, not only the current one.
- The audit export's file name carries today's date in India.
- No money or statement text reaches a log line.
- Asking for a code on the web deletion page takes the same time whether or not the number has an account, so the page no longer gives that away. The page's routes refuse requests from other sites.
- The 30-second wait and the limit on codes in 10 minutes now hold over midnight. A number could get six codes in 10 minutes there, or two at once.
- Signing out, support's "Sign out everywhere" and a replayed refresh token now also end a session that a refresh is making at that moment.
- An inviter who is waiting for deletion earns no referral coins.
- An admin can't change their own staff row by writing their ID in capitals. That could have left the console with no admin.
- A content publish that waited behind a roll back is refused with `409`. It used to undo the roll back.

## For operations

- **Retention purges.** The hourly privacy job now deletes records kept past their use:
  - switched-off devices unseen for 90 days;
  - webhook events after 90 days;
  - export requests after 1 year;
  - deletion requests, the audit log and a deleted account's consents after 3 years;
  - staff accounts 3 years after they were switched off.
  
  These periods are **Proposed** in retention.md §3.1. Counsel signs them off before launch (I1).
- **Database migrations:**
  - 0005 adds `staff_users.deactivated_at`. Staff already switched off are backfilled with the migration time.
  - 0006 adds `notifications.variant`, so a push never repeats the same wording twice running (G4).
  - 0007 makes the consent ledger append-only: only the retention purge may delete from it. The migrating user needs CREATEROLE, which Cloud SQL's own users have.
  - 0008 indexes sessions by device and statements by consent, for the purges.
  - 0009 lets only the privacy job's own login, `paisaroll_privacy`, delete consents and audit rows. **Apply Terraform first:** it makes that login, and the migration stops without it.
  - 0010 indexes the foreign keys that made erasing one account read whole tables.
- **First admin:** a one-off command adds the first admin to an empty console. The steps are in the first-staging-deploy runbook (W-8).
- **Runbooks** for the first staging deploy, secret rotation and re-running a scheduled job.
- **Signing-key rotation:** the api can accept the old key alongside the new one, so nobody is signed out.
- **Phone-key rotation:** a one-off job, `rekey-phones`, re-encrypts every phone number after a key change. Terraform doesn't yet map the second key, so it can't be run on Google Cloud (secret-rotation runbook §6).
- **After a database restore:** a reviewed script raises `sync_epoch`, so every phone sends back what the restore lost.
- **Edge limit:** the limit on asking for codes now covers the web deletion page too.
- **Alert:** three failed privacy-job runs in three hours email the alert addresses, because erasure has a legal deadline.
- **More alerts:** SMS sends the provider refuses, and a surge in one-time codes, which stays switched off until the owner sets its number. Every alert links to its section in a runbook, and a check fails if one doesn't.
- **Restore drill:** one script backs up, drops and restores a throwaway database on one machine and checks that every row comes back.
- **Admin console:** an expired Google session now says to reload the page.
- **Admin console, later changes:** a failed CSV export can be tried again; only admins see the add-staff form; keyboard focus stays put when a view changes; errors are tied to their fields. Every admin answer carries a strict content policy.
- **Admin console, day five:**
  - the audit log can be filtered by every action, and config shows each key's default;
  - a member's referrals link to the review queue;
  - a page that breaks, or a next page that fails, can be tried again, and an expired sign-in says so everywhere;
  - the audit CSV's format is written down in [admin.md](../qa/conformance/admin.md) and tested.
- **Jobs:** one user's failure no longer stops a whole scheduled job. The job logs `job_user_failed` and exits with 1.
- **Jobs at 100,000 members:** `cycle-close` and `coins` now take 8 members at once, on 8 database connections each. One at a time they would have overrun their 30 minutes. The connection budget is 90 of 100. Two runs of any job at once, or a run cut short and repeated, leave the same rows as one clean run ([load-and-performance.md](../qa/load-and-performance.md)).
- **Staging api:** 10 database connections and 20 requests an instance.
- **One hour under load:** 810,000 requests at about 70% of a core, none failed, 95% answered within 14 ms. Process memory still rose by 17 MB, so it needs a day's watch on staging.
- **Infra:** the jobs service may now delete export files (H3). MSG91 and Sentry settings are wired, and production refuses to start without them. The WhatsApp, Apple and PostHog settings are wired too, empty until the owner has them. The worker no longer gets database settings or keys it doesn't use (W-6).
- **Statement parser:**
  - a narration that carries on to the next page keeps its tail;
  - chain restaurants, DMart, LIC Housing and JioHotstar get the right categories;
  - rotated or scanned pages are reported as an unsupported layout;
  - the owner's merchant mappings (D5) and insurer-name rule (D6), and "PG" after a payment gateway's name.
  - amounts printed without paise are read in the right column. In SBI, Axis, Kotak and generic layouts, such rows were lost or changed direction;
  - a badly formed upload is refused as invalid, not answered with a server error.
- **Crash reports:** no install ID is sent to Sentry before sign-in, from JavaScript errors or native crash reports (M4).
- **iOS:** store builds allow no local HTTP (M8), and screens with a code are blurred in the app switcher (M9). Links open only listed routes.
- **App size:** Sentry's web replay and feedback code is left out, about 150 KB (M26).
- **Nightly tests:** the iOS nightly may run up to 240 minutes (M24). New flows cover the offline banner, the new chips and questions, Share, past months and badges. A failed aged flow prints what it saw in the job log. The last full Android nightly, on `adb4cb05`, passed: 73 of 73 flows, both screenshot passes and both test-clock flows. The iOS half needed a database fix (`51196795`) and was still running on `ws9/batch-9-rc` when these notes were written. Nothing merged after `adb4cb05` has run on a device yet.
- **Android:** minimum Android 8 (API 26). The advertising-ID, SMS and contacts permissions are blocked in `app.json`, so no library can add them (P5).
- **Design notes (Proposed, nothing installed):** ADR 0316 (device attestation in the app, C13) and ADR 0803 (the voice mic's speech recognition, C14).
- **Checks on every pull request:** broken links in the docs, and environment variables the docs miss, now fail CI.
- **More checks in CI:** a flow that finds a control by its words must say why; real-looking personal data in flows or fixtures fails; and so does an app bundle that grows by more than 2%.
- **Scripts to run by hand:** the licence of every production dependency, against a list that is **Proposed** until the owner confirms it, and known vulnerabilities in the native libraries a build uses.
- **Tests:** who may call each route, each route's rate limit, account deletion and export against the database schema, every documented error, 500 mixed offline changes, two phones on one account, app data saved by every older version, and the engine's rules at every boundary.
- **Docs:** a page for setting up a new computer ([onboarding.md](../engineering/onboarding.md)), every environment variable ([environments.md](../infra/environments.md)), and maps from each api, offline and security rule to its test.
- **Analytics (developers):**
  - The event catalogue now covers `theme_applied`, `daymap_opened`, `daymap_day_opened` and `export_downloaded`.
  - The freeze events send the values events.md lists.
  - With E28, typecheck rejects an event value the doc doesn't list.

## Known issues

| ID | What | State |
|---|---|---|
| T5 | On iOS, Maestro's driver can die mid-run (`kAXErrorInvalidUIElement`), failing the flows after it with no assertion. This is in the test tool, not the app. | Open, outside the app |
| T9 | `rewards/02-badges` can't find the 48-pt coin on iOS, and never could: the coin is hidden from screen readers there. The flow fix is ready on `ws9/rewards-badges-ios` | Waiting for the owner |
| M21 | Signing back in during the 30 days before deletion shows errors, until "Keep my account" has its own screen | Waiting for the owner's wording |
| — | When the database closes an idle connection (a restart, failover or maintenance), the api process stops and Cloud Run has to start a new one. Found in the runbook rehearsal on the local stack | Open; the fix is in `packages/db` |
| — | A new month can open with ₹0 rolled over: if the app is opened on salary day before the 00:10 close, the new month starts at 0 and stays there. Proven on day six | Open, with lane H |
| — | If the nightly close misses a night, that month is never closed, and its monthly read never appears | Open, with lane H |
| — | Not built yet, though approved: the rooted-phone warning (Android, Play Integrity, C12); server analytics events and aggregates (E27; design note [server-analytics-note.md](../engineering/server-analytics-note.md)) | Scheduled |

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
- **Held branches:** `ws9/rewards-badges-ios` (T9, above) and `ws9/j18-card-check`, a stricter last check in one flow.

## Commits

Batch 8's release candidate is `cdc5375`, on `main` as `0d497b6`. Batch 9 is read here at `3821d704`: 757 commits without merges. The 293 that only update a status file are left out.

### App

- `87ceb3b9` fix(mobile): keep the code screen blocked after going back from P-Consent
- `eff24e95` fix(mobile): send no install id to Sentry before sign-in
- `9092bbc7` feat(mobile): say who PaisaRoll is for when the 18+ tick is removed
- `72f145d7` fix(ui): announcements, focus rings and large text in the shared kit
- `548374da` fix(rewards): send events.md reasons in freeze_purchase_failed
- `350099c5` fix(ui): keep the sheet's frame a stacking context while it leaves (T4)
- `73f4ba7e` feat(ui): a form can move focus to the field in error
- `c66052b4` fix(home): freeze card opens the sheet with from=home_card
- `e6052ac0` feat(mobile): Provisional chip and DIS-5 on Home's level card
- `21785ec5` fix(ui): read every rupee amount as words, wherever it is shown
- `b6310a18` fix(ui): only the screen in front announces its status
- `2e9c0ca0` fix(mobile): accessibility of sign-in, the quiz, the reveal, P-Level, P-Plan and Home
- `d8998236` fix(mobile): spends, bills, message and statement screens say dates in full, announce errors and reflow
- `5b483002` fix(mobile): goals say dates in full, announce errors and new dates, show their questions and reflow
- `f06c777c` fix(mobile): make the Insights screens announce, read in full and reflow
- `df7fbd24` fix(mobile): name, announce and reflow the Rewards, You, check-in and EMI screens
- `1e753f4d` fix(mobile): keep the reminder time IDs where the flow sweep reads them
- `4dbc44da` fix(mobile): count the quiz premium only when some cover is Yes
- `29ca878c` feat(mobile): the Provisional chip opens the Not sure answers (J3 step 5)
- `a4c9d9de` fix(copy): write the quiz length as a numeral
- `039a5280` feat(mobile): How we calculated this on P-Plan and P-Level
- `6a2ba52b` fix(mobile): P-Reveal engine-error title follows PRD v1 §4.11
- `394ca5f7` feat(mobile): P-Share identity variant from P-Reveal
- `02a9ad1a` feat(mobile): Home's Provisional chip opens the Not sure answers
- `317d7002` fix(mobile): resync within the server's window; one instant for a deposit's 5 minutes
- `740bb802` fix(mobile): identity share preview scales text like the rest of the app
- `99debc73` feat(mobile): P-Phone wording from PRD v1 §5.2
- `089e3f88` feat(mobile): P-Spends not-set-up card opens P-Setup
- `be5b8b29` feat(mobile): offer adding spends by hand when a statement can't be read
- `9a0d58be` feat(mobile): money card day-1 variant
- `f53de8ea` feat(mobile): statement salary-change asks first
- `cdbe1eb0` feat(mobile): P-Bills suggests adding EMIs the quiz mentioned
- `64df9816` feat(mobile): P-Phone waits for internet before sending a code
- `85097a4b` feat(mobile): online-only actions say Needs internet up front
- `c0e3fb69` feat(mobile): emergency-fund start card shows the suggested target
- `a345c98e` feat(mobile): Achieved goals carry the Goal Achiever badge
- `3efcef0a` feat(mobile): a deposit that raises the level opens P-LevelUp
- `0929216f` feat(mobile): provisional emergency-fund suggestion shows the chip
- `a2344cc2` fix(ui): the pressable Provisional chip shows the focus ring
- `5017891a` fix(reveal): "plan", not "budget", in the next steps (E5)
- `2244b708` fix(copy): Help hours, Themes for your month, Home & bills (E3, E6, E7)
- `5896aa5f` feat(mobile): open only listed routes from links
- `d12bfb00` feat(mobile): P-PlanInputs disables Save offline with Needs internet
- `92b4ab74` feat(mobile): test IDs for the statement salary switch and the Set up button
- `7134a176` feat(mobile): one scrubbed way to write to the phone's log
- `6eb7bae8` fix(mobile): batch-9 screens for screen readers
- `7aa106b7` feat(telemetry): the events generator emits exact value types (E28)
- `1ebd752a` fix(mobile): P-Name's button says Continue
- `185e3473` fix(mobile): by-hand link only when the statement couldn't be read
- `8e4dfde6` fix(mobile): EF start card shows the Provisional chip on any provisional result
- `a8ef5ec3` fix(ui): focus goes back to the control that opened a sheet or modal
- `de9463b8` feat(mobile): blur screens with a code in the iOS app switcher (conflict-log 107, M9)
- `7bf388b8` feat(mobile): store builds allow no local HTTP on iOS (conflict-log 107, M8)
- `7dadacc3` fix(mobile): Reduce Motion turned on part-way ends what is moving
- `9f1dca77` fix(mobile): no install id on native crash reports before sign-in (conflict-log 107, M4)
- `93149406` fix(mobile): nothing runs off a 320dp screen or a split one at 200% text
- `dc4728c2` fix(mobile): a chart scrolls only where an amount would be cut
- `dc278bc2` perf(mobile): the entry list draws only the rows near the screen
- `a4396a34` feat(mobile): offline banner on the four tabs
- `73d7a7ae` fix(mobile): by-hand link for unsupported layouts and no transactions too
- `c2e738fd` feat(mobile): the Provisional chip opens the first Not sure step
- `d79ba32d` feat(mobile): the money-type reveal opens on the first Insights visit after the unlock
- `71307519` fix(mobile): block SMS and contacts permissions in app.json
- `05b70dbe` feat(mobile): Past months row on Insights opens the month picker
- `c5789ab6` fix(mobile): show the quiz premium field only once some cover is Yes
- `0994beea` fix(mobile): a re-pushed entry keeps the time it was first saved
- `28de77ca` feat(mobile): a card bill asks whether its spends were added one by one
- `f282bdc7` feat(mobile): Share on P-LevelUp and P-MonthlyRead
- `ef0d7f7e` feat(mobile): a past cycle opens Spends read-only (conflict-log 107 L3)
- `4cece407` feat(mobile): pre-fill a signed-in user's known quiz answers, with a caption (conflict-log 107 F2)
- `289e2b0d` feat(mobile): an Investments chip on P-EntryList
- `d2544842` feat(mobile): a past month's Spends shows its Income (conflict-log 107 L3)
- `b52a8488` fix(mobile): Home keeps the coins and streak when a refresh fails
- `1e218451` fix(mobile): name the types of the values Home keeps
- `1a2eca27` fix(mobile): build Home's kept values outside the hook
- `37d7a0f8` fix(mobile): Home shows the kept coins and streak on a cold start offline
- `915548b5` fix(ui): draw passed money rings at full strength
- `30b67835` fix(ui): a focus ring that shows on hero cards and toasts
- `0c803888` fix(auth): the consent hint comes before Continue and names the three ticks
- `c0188d46` fix(app): Try again on the load errors of goal detail and You
- `a3a6f265` fix(ui): a toast waits while it is touched; reading rules settled
- `3d8810e1` feat(mobile): a past month's bucket list uses that month's map (B3)
- `58504960` fix(mobile): signing out clears the quiz answers and copies of server data
- `97e98381` perf(mobile): leave Sentry's web replay and feedback out of the bundle (conflict-log 107 M26)
- `01271ae3` fix(app): dates and amounts are read in full everywhere
- `879e9239` feat(insights): the day map opens as a list at large text
- `4f4d5e60` fix(app): focus returns when a modal screen closes by its own button
- `4b26d56c` fix(spends): an empty filter is said, and batch 9's newer screens are audited
- `6d5f05e3` feat(mobile): test IDs for the controls the flows find by wording
- `fd07b8d4` feat(mobile): a test ID for Start your emergency fund on P-Goals
- `419f5911` fix(ui): every control takes a tap over 48 by 48 dp
- `2ad7c9e2` fix(mobile): nothing is cut off at the largest text a phone offers
- `0474ea96` fix(mobile): a resync cut short starts over, so what a restore lost still goes back
- `316366b3` fix(mobile): sync never resends in a loop when an answer settles nothing
- `f7945577` fix(mobile): an edit behind a refused create isn't lost, and a refused edit stays on show
- `f8fe4758` fix(mobile): screen readers hear Needs internet on every screen that says it
- `e78ba4bb` fix(mobile): putting the phone's clock right no longer holds sync back
- `e1dca029` feat(mobile): Enter on a keyboard submits P-Quiz, P-Entry and P-OTP from the last box
- `4d8105b5` feat(ui): a story for every state the design names
- `0c08ba5a` fix(mobile): delete unsent statement copies and the last visit when a session ends
- `3124dc36` fix(mobile): sync within 2 seconds of being back online instead of waiting out the back-off
- `96a8d61e` feat(mobile): fail the build when a JS bundle grows over 2%
- `6b0b3058` perf(mobile): load PostHog when analytics starts, and measure what a launch loads
- `ac846843` feat(mobile): test IDs for Delete on P-GoalDetail and Resend code on P-OTP
- `4b4ec002` chore(mobile): move the start-time script away from the build line
- `e8f5ce71` fix(mobile): a refused statement can be sent again without choosing it again
- `c2cdaebe` proposal(ui): a sheet that never finishes leaving can't block the next forever
- `052bb3a6` fix(mobile): focus goes back after a save, and to the field in error

### API and database

- `db254d99` fix(api): one user failing no longer stops a scheduled job for everyone after them
- `a78b8320` perf(api): fewer queries per request: streaks write only changes, insights read cycles at once
- `f67afc29` fix(api): the retention purge no longer loads every deleted row into memory
- `e6003d5d` fix(api): refuse digits after ₹ in push text whatever the white space
- `dd052a1f` fix(api): a wrong OTP says how many tries are left
- `82d5559b` feat(api): TrackerProfile carries the known salary
- `90c461a6` feat(api): purge rows retention.md keeps past their use
- `e1fc77b7` refactor(api): OTP lock reader moves to the OTP module
- `80c9d953` feat(contracts): admin request bodies are strict objects
- `3dcece7d` feat(db): staff_users.deactivated_at and its 3-year purge
- `9dd0b0e8` fix(api): one user failing no longer stops the pushes for everyone after them
- `0f4a54f0` fix(api): OTP send limits use the PRD's words
- `cdc9bf2f` fix(api): lock a closed cycle's money type in the summary; count 4 salary days from setup
- `62b8ac70` fix(api): the web deletion page answers the same when the SMS provider fails
- `f833bb7b` fix(api): refuse a consent grant only on an old MAJOR notice version
- `53bc3576` fix(api): building an export no longer holds a database connection while it uploads
- `8554ce24` fix(api): apply the premium rule when the assessment is recomputed
- `2dec7170` fix(api): a bill marked paid counts toward that day's streak
- `d87f316a` fix(api): refuse a goal target date in the past
- `668ad7bb` fix(api): a deferred N16 waits for the next 7 pm
- `0c8158e6` feat(api): the A Grade badge is awarded at the cycle close
- `a5c86b1d` fix(api): reject only the bad event in a sync batch
- `6c0004e7` feat(api): say when insight tiles are locked; the app says "add more spends" only then
- `33a21aaf` fix(api): jobs send the Expo access token; wire the api's provider ids
- `880b7288` feat(contracts): incomePaise on InsightsSummary (contract-change, conflict-log 107 L3)
- `2e99b5f1` feat(api): notifications.variant, so N12 never repeats a variant (conflict-log 107 G4)
- `5b3bb9ae` feat(api): account erasure deletes the member's PostHog data
- `fce38ecb` feat(api): a one-off first-admin bootstrap (W-8)
- `bef4de4d` fix(api): answers say no-store, so no HTTP cache keeps personal data
- `5a46bed5` feat(api): a past month keeps the category map it closed with (contract-change, B3)
- `4e36814e` fix(api): a push goes out at most once, even when saving it fails
- `5dbdfb96` feat(db): the consent ledger is append-only (P2; migration 0007, to be 0008)
- `e573027a` chore(db): add migration 0007's snapshot (P2)
- `6ee9e383` perf(db): index sessions by device and statements by consent, for the purges
- `816cf636` feat(api): withdrawing analytics consent deletes the member in PostHog
- `d8b6db96` feat(api): re-encrypt phone numbers after a key change (MASVS-CRYPTO-2)
- `55a34a7c` fix(api): keep money and statement text out of log lines, and test the paths that carry it
- `0f9f68d7` feat(db): only the privacy job's login can purge consents and audit rows
- `ab65b2c5` fix(api): refuse an oversized request body before reading it
- `21b61658` feat(contracts): give every request field a maximum
- `f022300c` fix(api): the data export carries every field it should, checked against the schema
- `8e79df84` fix(api): a referral checks every phone the friend has used, not only the current one
- `533c3d24` fix(api): give devices seen at the same moment a fixed order, and test paging on every cursor list
- `8b3d3525` feat(contracts): declare the 400 a malformed id already gets on 11 routes
- `4c736a1e` chore(api-clients): regenerate the mobile and admin schemas for the declared 400s
- `2adc7dcf` fix(api): the audit export's file name carries today's date in India
- `2f82fa2c` proposal(contracts): declare the statuses the api actually sends (contract change)
- `c4d7ce6e` perf(db): index the foreign keys that made erasing an account scan whole tables
- `96a261de` fix(api): claim a withdrawn-analytics deletion, and test every job for overlap and crashes
- `0f82eab7` perf(api): close cycles and streaks for several members at once
- `78696f10` fix(api): store the report card in the contract's shape when a cycle closes
- `96dd687e` fix(api): an old cycle lists each day by when entries were saved, so an edit can't hide one
- `2d8c47e7` fix(api): an inviter waiting for deletion earns no referral coins
- `420db47f` fix(api): end the session a refresh is still making when sessions are revoked
- `6894d50c` fix(api): keep the resend wait and the 10-minute code limit over IST midnight
- `bee6ded2` fix(api): an emergency-fund deposit past every step achieves the goal
- `2480253a` fix(api): compare a finished short month with whole months in the insight tiles
- `5f8afbfd` fix(api): a content publish waiting behind a roll back no longer undoes it
- `a64b652e` fix(admin-api): refuse a change to your own staff row however the id is written
- `8f17c390` fix(api): the web deletion page no longer shows which numbers have an account

### Admin console

- `6ea55a7f` feat(admin): GET /admin/config/versions
- `736deb4e` feat(admin): refuse cross-site writes and unknown body keys
- `edc85e92` feat(admin): limit reveals to 30 an hour per staff member
- `20cd6783` fix(admin): an expired IAP session asks for a reload
- `f9f3b523` feat(admin): send a strict content policy on every admin-api answer
- `a837156a` fix(admin): recover from a failed CSV export, hide the add-staff form from non-admins, and test every action's roles and errors
- `29edd664` fix(admin): keep keyboard focus when a view changes and tie errors to their fields
- `536df723` chore(admin): regenerate the api types for the new maximums
- `cc162169` chore(admin): the vite config names the real admin-api dev command
- `2bbe2f65` feat(admin): filter the log by every action, show config defaults, link referrals to review
- `c18d5331` fix(admin): recover from a broken page, a failed next page and an expired sign-in

### Engine and categories

- `69f9d8e2` feat(engine): add the categories.md §9.1 seed words the dictionary was missing
- `5dc7020c` feat(engine): add 86 more categories.md §9.1 seed words
- `9dd30da3` feat(engine): coffee is Food; typed-only words for family names and food
- `4405466f` feat(engine): didi is a typed-only Family word (conflict-log 107 J7)
- `fa2d2291` feat(engine): plurals in the category dictionary (conflict-log 107 G12)

### Statement parser

- `860066d9` fix(parser): categorise chain operators, DMart, LIC Housing and JioHotstar
- `3d03532f` fix(parser): keep a narration that carries on at the top of the next page
- `bca6664d` fix(parser): read PG after a payment gateway's name as the gateway
- `b4d0e204` fix(parser): the owner's merchant mappings and insurer-name rule
- `ed602e9f` style(parser): parenthesise the self_transfer pattern (ruff ISC004)
- `b3173edc` fix(parser): an over-long form boundary is an invalid request, not a 500
- `41303fa6` fix(parser): read whole-rupee amounts in their own column

### Infrastructure and CI

- `6f54e9c8` fix(infra): run-jobs may delete export files
- `579419fd` feat(infra): wire MSG91 and Sentry settings; production refuses to start without them
- `6109fd20` feat(infra): admin-api exports setting and provider ids
- `c26d776a` chore(deps): hono 4.13.27, a patch release
- `20c7f49d` feat(infra): alert after three failed erasure runs
- `1905301b` feat(infra): map the previous JWT signing key during a rotation
- `c440d736` chore(infra): the worker gets no database settings or keys it doesn't use (W-6)
- `e3ad4b65` chore(infra): drop GCP_REGION, which nothing reads (W-5)
- `b4a23787` feat(infra): give the privacy-requests job its own database user and service account
- `d9b4d8f3` fix(infra): cover the web deletion page's codes with the edge OTP limit
- `ef3203c2` chore(ci): tell gitleaks the authz test's made-up idempotency key isn't a secret
- `94fe0660` chore(ci): tell gitleaks db-privacy-password is a secret's name, not its value
- `2516c4b1` ci: run the doc-links and env-docs sweeps with the others
- `3c7c0891` chore: Prettier skips apps/mobile/expo-env.d.ts
- `0c856248` chore: a contracts change invalidates the api, mobile and admin checks
- `bf359d9e` ops: a reviewed script to raise sync_epoch after a restore
- `de258a3f` perf(infra): give the staging api 10 connections and 20 requests an instance
- `7bc869bd` feat(infra): a restore drill that runs on one machine
- `29087eb3` feat(infra): every alert links to its runbook section, with a check
- `aee2cbe5` feat(sweeps): check the licence of every production dependency
- `c95d3778` feat(infra): a surge alert on one-time codes, proposed and switched off
- `6c6baee6` proposal(ci): keep a screen recording around each failed Android flow
- `9f69fab0` feat(sweeps): report known vulnerabilities in the native libraries a build resolves
- `74edf898` ci(gitleaks): allow the made-up statement password in the statement lifecycle test
- `51196795` ci(e2e-ios): the local Postgres user is a superuser, as on Android

### Tests

- `74c57c49` feat(e2e): block AD_ID and count uses-permission-sdk-23 in the manifest check
- `0a6b1c5e` test(api): outbox, deposit and limit behaviour under concurrent requests
- `7adde26d` test(e2e): give every wait its whole time, and wait for iOS's held first link
- `bf81262c` ci(e2e): print the deaths of Maestro's iOS driver in the failed flow detail
- `de4dbf70` test(engine): conformance tests for caps, provisional, unrounded classification and allocation
- `c561a75e` test(mobile): an audit that reads a rendered screen as a screen reader would
- `fcb22e6b` test(mobile): the audit counts visible names and skips read-only rows
- `1599bab4` test(mobile): add the testIDs the batch 8 device flows need
- `6625738c` test(e2e): flow-ids knows IDs picked by a condition or read from a table
- `f69bdca3` feat(e2e): check SDK levels, exported components and backup rules in the release manifest
- `0dc56ce4` test(mobile): a testID for P-EntryList's Back
- `796ee808` test(e2e): flow-ids knows a component's default testID
- `a05626a0` test(e2e): flows for the batch 8 interaction items
- `a9907c56` test(api): aged-account stages for held coins, a used freeze and the money type
- `676c71d7` test(e2e): flows for the journeys that had none
- `837d0aad` test(mobile): P-LevelUp starts on its heading, the quiz total waits for a pause
- `ef76a779` test(load): a 10,000-user history seed, and refreshes, saved entries and every read in the k6 runs
- `f86fa0c4` test(e2e): make the a11y sweep catch what the code audit found
- `dc00c0b5` test(mobile): check the reading order and every area on its side
- `8a6172d5` test(mobile): audit the sheets that open over Home, the reveal and goals
- `edf6af7a` test(e2e): find the balance's coin by position, not as the card's child
- `a20d0606` test(e2e): keep the reveal's How we calculated this clear of the home bar
- `eb1ef995` fix(e2e): centre How we calculated this before tapping it on the signed-out screens
- `47c48a0d` test(parser): synthetic statement generator, property and fuzz tests
- `687de23a` test(parser): limits, bombs, timeouts, passwords, temp files and error bodies
- `54bbecf0` test(api): walk every response schema for score, weight, threshold, rank or level
- `d5c7c4c2` test(parser): real parser outputs and every error code against the contract
- `b3b8c83a` test(api): A-05 retry build through admin-api's production wiring
- `1ee699b4` test(api): conformance for cycles, streaks and coins
- `b90b4515` test(statement-parser): regenerate the parse-result fixture for the new seed words
- `fb464e43` test(parser): measure lane R's seed words, pin payment-gateway PG lines
- `a4003bcb` test(mobile): name the by-hand refusal test for what it checks (413)
- `c7cbc303` test(statement-parser): regenerate the parse-result fixture for seed words batch 2
- `c8f3aac8` test(parser): measure lane R's second batch of seed words
- `1f4d9b9e` test(e2e): flows for lane B's PRD-gap screens
- `aa0682cd` test(e2e): prd-gap 06 restores the emergency-fund answer on any outcome
- `34990ed4` test(e2e): earned-badge sheet checks its name and earned line separately (L7)
- `ef5ba2a7` test(e2e): prd-gap 02 finds the offline words inside the field's error
- `ff0616b2` test(e2e): Lifestyle left moves to the aged phase; home/01 checks the day-1 card
- `1baad837` test(e2e): lift scrolled-to buttons clear of the iPhone's home bar, shared steps
- `e4927153` test(e2e): J1 to J7 taps clear of the iPhone's home bar
- `de47fc48` test(e2e): J9 to J20 taps clear of the iPhone's home bar
- `f44d2409` test(e2e): Insights, links, Rewards, screens, Spends and You taps clear of the iPhone's home bar
- `ea6f6b8a` test(api): reminders withdrawal stops class N; class T needs no consent or switch
- `f6972860` test(e2e): prd-gap 07 and 08, a statement read by hand and the salary confirm sheet
- `27d6a54f` test(a11y): the sweep lists a control inside one that is read as one
- `363d89d7` test(api): who can't use admin-api, on every route
- `70161d5a` ci(e2e): the iOS nightly gets 270 minutes, batch 9 needs more than 210
- `1fd61d59` test(api): OTP limits and the lock are shared by every route
- `7316ccce` test(e2e): prd-gap 09 to 11, deposit level-up, the EMI prompt and Set up
- `4b9d9259` ci(e2e): 240 minutes for the iOS nightly, as decided (conflict-log 107, M24)
- `ee8c0e03` ci(e2e): iOS nightly job may run 240 minutes (conflict-log 107 M24)
- `8cc7a166` test(parser): pin today's answers on the main banks' narration shapes
- `69bf28f1` test(load): a soak scenario that renews sessions and prints p95 for each window
- `a3f78866` test(mobile): the salary switch has a test ID now
- `57610042` test(mobile): focus comes back from sign-in, the quiz and the balance too
- `d9a1509a` test(api): two bills due the same day get one reminder each; goals and bills tables
- `578e5bcd` test: C4's approved test and flow changes
- `126852d7` test(parser): measure coffee, keep typed-only words off statements
- `b0f4783c` fix(e2e): prd-gap 09 waits for the emergency fund's Add money
- `6cc46634` test(mobile): past-cycle fixture gains tilesLocked (conflict-log 107 I1)
- `49f41428` test(api): taking money out of the emergency fund can lower the level
- `c5f1e18f` test(ui): declare and test the colour pairs the tokens' list lacks
- `a11f8e5a` test(e2e): the offline banner on the four tabs (conflict-log 107 C1)
- `ff553735` test(e2e): the Investments chip and the card-bill question (conflict-log 107 C9, C11)
- `aa0841e0` test(e2e): pre-filled quiz answers, the premium field and an invalid number (conflict-log 107 F2, G1, K1)
- `c14deb5e` test(e2e): Share on the level-up; run order and README for the new flows (conflict-log 107 F4)
- `b0ef5d32` test(e2e): age-account stage a-grade, with the closed month the past-cycle flows read (conflict-log 107 C6, L3)
- `784a584d` test(e2e): past months, a past cycle, Share on the read, the A Grade badge and the reveal once (conflict-log 107 C4, C5, C6, F4, L3)
- `c98b6f37` ci(e2e): run the day-three aged flows in the aged phase
- `c7cdc16c` test(api): type the day-three fixture test's user
- `d4995b2a` test(api): give the entry-point start tests a stated 35 s limit
- `48a1303d` test(e2e): print what a failed flow saw: the step, the screen and the picture
- `270a377e` ci(e2e): the aged phase logs a failed flow's evidence right after it
- `f5aa5530` test(api): check tokens and phone crypto against Web Crypto (MASVS-CRYPTO-1)
- `8e633376` test(api): who may call each route, checked against the OpenAPI specs
- `8b680998` test: nothing moves on any screen with Reduce Motion on
- `902b1036` test(mobile): screen readers read the twelve busiest screens in the documented order
- `06414646` test(docs): a sweep for broken doc links and anchors
- `9ffa8e75` test(e2e): check words against their background on every screen, in both themes
- `86588fa9` test(api): check the rate limit of every write route
- `6e22fb4d` test(api): account deletion is complete, checked against the schema on Postgres
- `8eeed21a` test(parser): amounts are integer paise and add up to the statement's totals
- `514ef8ac` test(mobile): 500 mixed offline changes sync in order, each once
- `d0142a61` test(parser): freeze today's category for every corpus line
- `fc2809a4` test(api): streak, freeze and late-entry rules from the PRD and J18
- `b4a0a5cc` test(engine): every spec boundary just below, at and just above
- `f708000c` test(api): notification rules follow the catalogue tables, and consent at send time
- `a7bcb31e` test(engine): seeded invariants over whole quiz profiles
- `1fc4865f` test(engine): EMI, goal and emergency-fund maths to the paisa
- `1f147139` test(engine): dates and salary cycles at the calendar's edges
- `dc779424` test(api): every documented failure answers in the contract's error shape
- `165d227b` test(mobile): data saved by every older app version still loads after an update
- `b7eebb39` test(api): money is whole paise in every response, with no float arithmetic
- `7c18a1df` test(api): dates are instants or IST calendar dates, and the day and cycle turn at 18:30 UTC
- `7e585663` test(mobile): everything the app can queue has an api route and passes its contract
- `097b3aa7` test(mobile): two phones on one account follow the documented conflict rules
- `79dc6a47` test(api): restore-sync-epoch.test passes lint
- `84c3f4ca` test(e2e): J20, the 18+ tick taken away says who the app is for
- `fe8f063a` test(e2e): J16 step 5, the 250 coins for a goal 31 days old and their reversal
- `8ab6d18c` ci(e2e): run the goal coins flow in the aged phase
- `d7428cfb` test(e2e): J7 step 8, a level raised by salary day itself
- `eb5089a6` ci(e2e): run the salary-day level-up flow in the aged phase
- `073e303f` test(api): the salary level test moves its clock on before the jobs
- `89fdbde8` test(e2e): J18 steps 4 and 5, a late entry repairs a day and a backdated one doesn't
- `6be80adb` ci(e2e): run the late-entry flows in the aged phase
- `2210c94d` test(e2e): flow-ids reads IDs that hyphenate camelCase
- `36eb63b5` test(e2e): J9 step 3, the inviter's list with a rewarded friend
- `bce53fea` ci(e2e): run the inviter's list flow in the aged phase
- `da487492` test(e2e): the start card's Reach line and its Provisional chip (PRD gaps D1, D4)
- `f6e3c0bd` ci(e2e): run the start card flow in the aged phase
- `6a5e132e` test(e2e): wrong code, expired code and the send limit on a fourth test number (J1)
- `8d1788f9` chore(e2e): move the no-fund stage beside a-grade, where it runs
- `41d29e90` test(e2e): a sweep that asks a reason for every flow selector by words
- `ab724ea2` test(e2e): the screenshot pass opens each screen once and takes it in both themes
- `8ade31c4` test(api): coin ledger rules from the PRD, on real responses
- `651eae9a` test(api): start the bundle, and wait for the notice, in the two flaky start tests
- `ea4b9384` test(api): seed 100,000 members and record every hot query's plan
- `95d44b85` fix(e2e): ask once for the newer code, after the 30-second wait
- `a7079255` test(e2e): a quicker restart in the screenshot pass, and no more black screens after P-PhoneChange
- `e8bda49d` test(parser): time the largest synthetic statements
- `63a868dd` test(load): hold each route to its own p95
- `a7bef87f` test(mobile): a reconnect sends 500 waiting entries in order, once each
- `90ca0620` test(e2e): find controls by their new testIDs instead of their words
- `c6f416dc` test(e2e): two checked texts are no longer how a control is found
- `c31c5eea` test(api): goal and bill limits, the ₹10K Saver badge and the theme of a closed month
- `220e06d2` test(e2e): add the four-closes stage, the first month with a graded report card
- `20d2182e` test(api): give the referral push tests a counted push token, not a random one
- `c8ae1eba` test(api): one closed month, every number worked out by hand
- `09df80ca` test(api): a statement's life, every state against apply and delete
- `1ef19e53` test(api): purchase webhook rules: the secret, repeats, order, unknown products, never coins
- `189c1840` test(api): read every response in the integration run for a score
- `79e579a2` chore(qa): format the glossary sweep's test
- `616eb68f` test(api): a matrix of what each consent's withdrawal stops, and what it leaves running
- `57f20308` ci(e2e): fail on real-looking personal data in flows and fixtures
- `8fd0f3b0` test(api): read the goal's coins in the order they were written
- `9bcb5fc4` test(api): one whole day of jobs on the production schedule, each run twice

### Docs

- `e0ea9259` docs(qa): refresh the accessibility audit plan against batch 8
- `0b4038bc` docs(events): split two-event rows and drop stale consent note
- `219f3f70` docs(adr): propose certificate pinning with native configuration
- `6ee33135` docs(security): align iOS capture, CodeQL and database TLS notes with the code
- `d1924cfd` docs(qa): re-baseline the MASVS checklist on batch 8
- `595cec67` docs(qa): analytics drift table names its base
- `ae080872` docs(engineering): offline-sync and api.md match the outbox and contract
- `7bc66cb4` docs(ui): a story for Pressable
- `7e759acd` docs(qa): accessibility audit results at code level, with open questions and hand-off
- `afa0ac41` docs(qa): load and performance results, nightly figures and lane P status
- `5c7b4680` docs(copy): copy-style drops the retired bridge and points to DIS-5
- `505a4658` docs(product): screens, journeys and PRD match the built app
- `685444ca` docs(qa): status cells match the code on main and batch 9
- `98ebde29` docs(design): retire the storybook elements and match the components
- `9dc56be8` docs(qa): drift audit summary, owner questions and proposed STATUS changes
- `2acde828` docs(engineering): stuck events block only their own entity and retry at launch
- `de590977` docs(qa): drift summary lists the offline-sync follow-up
- `ba237a1e` docs(contracts): depositDate accepts 7 days after the previous cycle closed
- `d654d231` docs(parser): support matrix, provisional list, limits and tests
- `adc621f2` docs(qa): admin console conformance table; SPA state tests
- `d2bfe4c4` docs(qa): lane E red check and device results
- `7b117b67` docs(engine): the late-entry window is decided, not proposed
- `8efd57bf` docs: fix broken doc links and a code path that doesn't exist
- `c1d64be9` docs(business): owner decisions of 2026-12-24 (conflict-log 107)
- `3c6244bd` docs(adr): 0314 accepted (conflict-log 107)
- `576ee9d9` docs(adr): propose where the root warning's signal comes from
- `508d625a` docs: apply the owner's E decisions (conflict-log 107)
- `e3368482` docs: catch the docs up with batch 9's behaviour changes
- `48d7d683` docs(engineering): design note for server events and aggregates (E27)
- `891f1fa7` docs(releases): batch 9 release notes
- `259bb979` docs(adr): ADR 0901 points at the api's load-seed entry
- `e840d049` docs(qa): journey coverage for batch 9; lane E day-two status
- `8e712338` docs(qa): MASVS checklist on batch 9; threat model for admin and retention
- `b40d853c` docs(qa): name the branches for row 107's M8 and M9 in the MASVS checklist
- `f7417213` docs(qa): name the branch for row 107's M4 in the MASVS checklist
- `70ec5478` docs(qa): accessibility day two: audit, device checklist and lane A status
- `fad7396e` docs(product): the invite code field is on P-Consent
- `b2b2d403` docs: badges aren't on P-You in V1
- `ea54f9d7` docs(product): coin history's Pending is held referrals only
- `97f85aa3` docs(product): statements offer subscriptions as bills
- `0e02dd95` docs(releases): batch 9 notes, lane D branches now merged
- `e13455f3` docs(releases): batch 9 notes cover the later merges
- `0ea5aea5` docs(adr): design notes for device attestation and the voice mic
- `8cf6417a` docs(product): later batch-9 merges in the PRD, screens and journeys
- `ea604719` docs(releases): batch 9 notes, third pass
- `819065cf` docs(qa): day-two load results: soaks, purges, batch-9; lane P status
- `8000e2db` docs(infra): runbooks for the first staging deploy, secret rotation and job re-runs
- `97964e37` docs(product): Send code is always enabled on P-Phone (conflict-log 107 K1)
- `9c5d8e69` docs(qa): lane P status, combined build checked on the latest batch-9
- `1ccd955f` docs(qa): lane E day two: iOS results, the Home pills bug, coverage draft 8
- `9b6928f3` docs: record the owner's conflict-log 107 doc decisions
- `f45b3ace` docs(qa): track lane R's conflict-log 107 items, their branches and tests
- `2a5c08f4` docs(auth): the per-device code limit as built, 10 sends to any numbers (conflict-log 107 M25)
- `8a999a86` docs(testing): the bundle-modules sweep
- `4b42163d` docs(qa): MASVS checklist draft 4; threat model for batch 9's new screens
- `00e9ed0b` docs(e2e): day-three status, coverage draft 9 and the iOS time proposal
- `e8851c37` docs(qa): MASVS draft 4 covers PostHog deletion and the first-admin job
- `2379eddc` docs(qa): lane P day three, first results
- `b1f312b4` docs(qa): accessibility audit and lane A status, day three
- `00a460b1` docs(qa): MASVS draft 4 covers analytics withdrawal and the append-only consent ledger
- `ec31c933` docs(qa): lane P day three, the slow spells and hand-off
- `8dae49ec` docs(qa): say what the slow-spell measurements show, no more
- `44cd4546` docs(status): lane A gate evidence for the plan refresh
- `880651a1` docs(status): lane S status, and correct the microphone row
- `386a881b` docs(status): lane E iOS result on batch-9 and end of day two
- `24adc60a` docs(status): lane R stop at 07:00 IST; conflict-log 107 items' final state
- `e84fcd8e` docs(qa): map the statement parser's untested branches
- `8a978975` docs(qa): offline sync rules and the test that proves each
- `a396dd8c` docs(qa): map every PRD rule for the api to its test
- `2ac1119f` docs: README quick start matches the repo and the Compose stack
- `db168387` docs(engineering): list every route's sign-in, statuses and error codes in api.md
- `04f3f63d` docs(security): link every mitigated threat to the test that proves it
- `782fb08e` docs(infra): document every environment variable and add a sweep that fails on drift
- `9319e096` docs(engineering): lane F tests in the parser and testing docs
- `42085f60` docs(qa): date formats the longer parser run covers
- `b05e73b6` docs(security): the open point left after the purge job's own login
- `d61d2dd9` docs(security): leave the open point to the branch that edits its neighbour
- `7664e746` docs(api): say that every request field has a maximum
- `1e685421` docs(qa): MASVS checklist draft 5, and the privacy job's login in security.md
- `108f2550` docs(admin): move the accessibility notes into the quality list
- `9d3ff5b4` docs(a11y): day four audit, device steps and status
- `b60e6fc9` docs(qa): the offline rule map names the new tests and what was fixed
- `2e6b95c3` docs(qa): the time zone test covers UTC only
- `6a794fcb` docs(infra): fix stale names in the runbooks and list what only Google Cloud can prove
- `817c8e9d` docs(releases): batch 9 notes up to 24 December, with the commit list
- `99f2bb53` docs: use screen IDs that screens.md defines
- `6e4293ce` docs(engineering): from a fresh computer to a green gate
- `cf5bd8ce` docs(engineering): say how long the gate takes
- `c0afaca3` docs(infra): posthog-personal-api-key is one of the UNSET secrets
- `b175b700` docs(product): coin adjustments are admin only in V1 (conflict-log 87)
- `86893644` docs(e2e): the flows README lists the doc-links and env-docs sweeps
- `e0d5a90a` docs(qa): journey coverage draft 10, the day-four flows
- `9ff76f8c` docs(qa): the index migration is 0010
- `b8d2d5cb` docs(status): lane E day four, check run and test ID switch
- `308c7cc0` docs(e2e): name the test IDs of Close and Achieved in the prd-gap row
- `654896cf` docs(qa): an hour at about 70% of a core, read every minute
- `1265390e` docs(qa): map each row 107 decision to its code and tests
- `eafbb0a0` docs(business): mark the open questions the conflict log has answered
- `557a71fc` docs(admin): write down the audit CSV's format, with a test that holds it
- `3ee5914c` docs(adr): index 0305 to 0310 and list the dependencies no ADR names
- `99933248` docs(qa): match the CI claims to the workflows and mark what is planned
- `0d4d7836` docs(infra): rehearse the runbooks on the local stack and fix the wrong steps
- `c3fb890c` docs(qa): the rule map names the day-five tests and the coin rules
- `1da19e82` docs(qa): one glossary for every screen, journey, decision, notification and job ID
- `5bbdfa44` docs(releases): batch 9 notes cover everything merged on day four
- `a780a3de` docs(status): lane P, day four
- `c1b22256` docs(adr): propose browser end-to-end tests for the admin console
- `5ed53dd6` docs(runbooks): access tokens last 30 minutes
- `ca935388` docs(engineering): correct the onboarding install steps after a run in an empty Ubuntu
- `41307da0` docs(qa): admin console checklist for NVDA and VoiceOver
- `bdb95b07` docs: threat model and MASVS checklist after lane S's day five
- `b1886130` docs(qa): every place the api decides by a date, and the IST helper it uses

