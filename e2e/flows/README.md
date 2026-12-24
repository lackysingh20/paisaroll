# End-to-end flows (Maestro)

One folder per journey in [journeys.md](../../docs/product/journeys.md). The tool and runner are in ADR 0900 (accepted). Coverage and what each journey waits on: [journey-coverage.md](../../docs/qa/test-plans/journey-coverage.md).

| Flow | Journey | Backend |
|---|---|---|
| `j01-first-open/` | J1: intro → quiz → reveal → sign in → setup → suggested goal → first spend → reminders prompt | local Compose stack |
| `j02-skip-path/` | J2: skip the quiz → sign in → setup with salary → Find your money level → the quiz, with that salary in it marked "From your setup" (F2) → quiz | local Compose stack |
| `j03-provisional/` | J3: "Not sure" for family cover and the emergency fund → provisional reveal that names what's missing | none |
| `j04-daily-habit/` | J4: + → Add a spend → amount, Food → save → toast. Runs after J1 | local Compose stack |
| `j11-returning/` | J11 case C: new install → I already have an account → phone and code → Home, with no consent or name. Runs after J1 (same number) | local Compose stack |
| `j07-salary-day/` | J7 steps 8–9: P-PlanInputs → health cover Yes → Rookie rises to Grinder → P-LevelUp → Share's identity card, no amount on it (F4), and back → Done → the invite sheet (I09) → Not now → Home's invite card, for one visit. Run after J1 and J15 (J15 leaves the user at Rookie) | local Compose stack |
| `j07-invite-once/` | J7 step 9: a second level-up brings no invite sheet; on the way, J15 step 5: the level going down shows card I08 once and no P-LevelUp. Straight after `j07-salary-day/` | local Compose stack |
| `j07-level-up-clock/` | J7 step 8 on the test clock: a rise → P-LevelUp → See what's next → P-Level. J1's user, signed in by J18. Tag `clock` | local stack, test clock |
| `j10-suggestion/` | J10 steps 1–2: Home's I05 card on tracker day 10 → Upload statement → P-StmtUpload; not shown on the next visit. J2's user. Tag `aged` | local stack, aged account |
| `j05-checkin-offline/` | J5 step 6 offline (Android only): P-CheckIn with no saved copy, Try again, then Done offline. Tag `aged` | local stack, aged account |
| `j05-checkin/` | J5 steps 4–7: Home's card → the week's strip (CI1) → the Lifestyle bar → Try next's button opens the plan inputs on health cover, then the check-in again by its link (CI2) → every card → freeze intro → Done → finished. Tag `aged` | local stack, aged account |
| `j07-monthly-read/` | J7 steps 6–9: Home's card → the closed cycle's read → Done → the invite sheet → Home. Tag `aged` | local stack, aged account |
| `j07-late-entries/` | J7, late entries: an investment dated yesterday → "Updated with late entries", listed but not in Spent. Tag `aged` | local stack, aged account |
| `j07-salary-level/` | J7 step 8 by salary day itself: Done on the closed month's read → P-LevelUp, The Grinder. Stage `level-at-close`, then the jobs. Tag `aged` | local stack, aged account |
| `j09-referral/` | J9 friend side: an invite link (`paisaroll://r/ASHA2345`) → intro → sign in → P-Consent shows the invite field open → P-Name. Uses test number 3 | local Compose stack |
| `j09-referral/02-inviter-list.yaml` | J9 step 3: P-Referral counts one friend joined and rewarded. Stage `paid-referral`, after J4 held referral coins. Tag `aged` | local stack, aged account |
| `j10-statement/` | J10 steps 3–7: P-StmtUpload keeps Show my pattern off until there's a PDF and the tick; on Android it then picks a synthetic statement in the system picker by its text, parses it, and goes through the pattern and review to Apply. Runs after J1 | local Compose stack; the nightly pushes `e2e/fixtures/make-statement.py`'s PDF to the emulator |
| `j12-offline/` | J12 (Android only): airplane mode → add a spend → Waiting to sync → network back → synced. Runs after J1 | local Compose stack |
| `j15-plan-inputs/` | J15: change home bills in plan inputs and see what changed (the Essentials line). Runs after J1 on the same device | local Compose stack |
| `j16-goals/` | J16: the Trip tile on P-Goals, with no New goal button → new Trip goal ₹6,000 → add ₹1,500 → 25% milestone sheet. Runs after J1 | local Compose stack |
| `j16-take-out/` | J16 steps 4 and 7: ₹400 in, ₹100 out, then 100%: the sheet, the goal done, the Goal Achiever badge. Test number 3, before J13 | local Compose stack |
| `j01-phone-offline/` | J1 step 12 with no internet (Android only): the message under the number, no code sent | local Compose stack |
| `j03-missing-answer/` | J3 step 5: Provisional on P-Plan and P-Level; the emergency fund answered from P-Level's step takes it away. Test number 3 | local Compose stack |
| `j04-held-coins/` | J4: held referral coins on P-Rewards and in coin history. Tag `aged` | local stack, aged account |
| `j06-money-type/` | J6 steps 4–5: the Foodie card, its reveal and its share card, with no amount on it. Tag `aged` | local stack, aged account |
| `j11-session-expired/` | J11 case B: 31 more days on the test clock → P-Welcome's logged-out banner. Tag `clock`, last | local stack, test clock |
| `j12-log-out-unsynced/` | J12 step 8 (Android only): the sheet counts the unsynced change; Stay logged in; it syncs | local Compose stack |
| `j15-offline-save/` | J15 step 6 (Android only): Save says it needs internet, nothing changes | local Compose stack |
| `j18-freeze-used/` | J18 step 2: "Freeze used" on the strip. Tag `aged` | local stack, aged account |
| `j18-late-entry/` | `01-backdated.yaml`, J18 step 5: a spend dated on the missed day reaches the server and repairs nothing. `02-late-entry.yaml`, step 4: one saved on that day that arrives late makes it Logged and returns the freeze (stage `late-entry`). After J18 freeze used; the nightly passes `MISSED_DAY`. Tag `aged` | local stack, aged account |
| `j20-account-under-18/` | J20 step 3: age 16 in plan inputs → told why → signed out. Ends J2's account. Tag `aged`, last | local stack, aged account |
| `j16-goal-date/` | GD1, GD2 on J16's Trip goal: both amount chips fill the box and save nothing; the date slider by its buttons, a tap and a drag, with the month and amount it speaks; Use this date is kept after a restart. Straight after J16 | local Compose stack |
| `j16-goal-coins/` | J16 step 5: ₹500 reaches a Trip goal 31 days old → +250 coins → Delete → the coins are taken back, both in the coin history. Stage `goal-31-days`. Tag `aged` | local stack, aged account |
| `j12-offline/02-offline-banner.yaml` | C1 (Android only): the offline line on Home, Spends, Goals and You, gone when the network is back. Straight after J12 | local Compose stack |
| `j12-offline/` `03` to `05` | J12 (Android only): `03` a waiting spend edited offline reaches the server as edited, once; `04` one deleted offline never comes back; `05` an app opened offline syncs by itself when the network returns. After `02` | local Compose stack |
| `j12-log-out-unsynced/02-two-changes.yaml` | J12 step 8 (Android only): two waiting spends, so the sheet says "2 changes" | local Compose stack |
| `j17-bills/02-card-bill.yaml` | C11: a bill named Credit card asks "Did you add these card spends one by one?" before Mark paid; No asks for a category, Yes doesn't. Straight after J17 | local Compose stack |
| `j17-bills/` | J17: add a ₹12,000 rent bill due on the 5th → Mark paid → toast. Runs after J1 | local Compose stack |
| `j19-voice-text/` | J19: type "Lunch 250, auto 80" → change Lunch to Eating out → save both. Runs after J1 | local Compose stack |
| `j19-examples/` | VO1, VO2: an example fills the box and the examples go, then come back when it is emptied; a line with no amount holds Save back until it has one. J1's user, after J19 | local Compose stack |
| `j04-note-enter/` | J4: Enter in the note saves the spend. J1's user, after J19 | local Compose stack |
| `j04-refused-spend/` | offline-sync §6, §8: a spend the api refuses says "Not saved" and why, then goes through once the tracker is set up again. Around `prd-gap/11`. Tag `aged` | local stack, aged account |
| `j20-under-18/` | J20 step 1: age 16 in the quiz is blocked and the draft is cleared | none |
| `j01-quiz-branches/` | J1 branches: Change my numbers keeps answers, Back keeps answers, the app killed mid-quiz resumes, Start again clears after a ConfirmSheet | none |
| `j01-returning-number/` | J1 branch: a new install saves the plan with J2's number (test number 2) → no consent or name → "Use these new answers?" → Use these. After J2 | local Compose stack |
| `j01-otp-errors/` | J1 step 13: a wrong code ("2 tries left"), a code a newer one replaced ("That code has expired. Get a new one."), Resend, "You've asked for a few codes already", then the third wrong code locks the number for 15 minutes. Test number 4, used by nothing else. `newer-code.js` asks the api for the newer code | local Compose stack on port 8080 |
| `j03-other-city/` | J3 step 6: Change my numbers → city Other → the reveal is provisional | none |
| `j05-freeze/` | J5 steps 4–5: P-CheckIn by its link (none yet), then P-FreezeSheet by its link → Use 50 coins → toast. J2's user (J18 needs J1's to hold no freeze) | local Compose stack |
| `j10-statement-delete/` | J10 step 8 (Android only): P-Privacy → delete data from J10's statement → ConfirmSheet → toast. After J10 | local Compose stack |
| `j13-unsynced-warning/` | J13 step 2 (Android only): airplane mode, a spend waiting → P-Delete warns → network back → the warning goes. After J12 | local Compose stack |
| `j04-pending-coins/` | J4, batch 4: a no-spend mark offline shows "+N pending" on Home's coin pill, then on P-Rewards. Android only. Test number 3, after J14 | local Compose stack |
| `j04-preselect/` | J4, batch 3: no category picked for a user with no spends; after a Food spend, the next starts on Food. Test number 3 | local Compose stack |
| `j04-investment/` | J4, batch 3: Add an investment from P-Spends; the row reads "… invested". Test number 3 | local Compose stack |
| `j04-investment/02-investments-chip.yaml` | C9: P-EntryList's Investments chip leaves only the investment. Straight after J4 investment | local Compose stack |
| `j04-refund/` | J4, batch 3: Refund asks "Which category was this for?" and needs an answer. Test number 3 | local Compose stack |
| `j04-delete-entry/` | J4, batch 3: an entry's Delete closes the form and shows "Deleted ₹… · Undo" (screenshot `j04-delete-undo`). Test number 3, before J13 | local Compose stack |
| `j13-delete/` | J13: a required consent in P-Privacy → P-Delete → code → final ConfirmSheet → P-Welcome's deleted banner. Deletes J9's friend (test number 3), last | local Compose stack |
| `j14-export/` | J14 step 1: finishes J9's friend's sign-up (name, setup), then P-Export → code → request status. After J9 | local Compose stack |
| `j15-salary-change/` | J15 step 3: P-Setup (edit) salary → ConfirmSheet → saved. J2's user | local Compose stack |
| `j19-parser-prompt/` | J19 step 3: the first correction brings the parser-improvement prompt → Allow → save. J2's user | local Compose stack |
| `j20-consent-tick/` | J20 step 2: P-Consent's Continue stays off without the 18+ tick, on with it; not tapped. Taking the tick away again says who the app is for and turns Continue off. Test number 2, before J2 | local Compose stack |
| `j04-delete-undo/` | J4, batch 7: an entry deleted from its row, Undo brings it back; deleted again, it is gone after a restart. Swiped on Android; from the edit form on iOS, where Maestro can't see the swipe's buttons, so the opened row is kept as `j04-swipe-open-ios.png`. Test number 3, before J13 | local Compose stack |
| `j04-no-spend-chip/` | J4, batch 7: Home's "No spend today" chip marks an empty day and goes. J2's user, after J1 returning number and before its first spend | local Compose stack |
| `j16-card-add-money/` | J16, batch 7: Add money on the Trip goal's card in P-Goals → P-Deposit → toast; the goal card on P-Spends opens P-Deposit too. After `spends/` | local Compose stack |
| `home/` | Home, batch 7: coin pill → P-Rewards, streak pill → P-StreakSheet; money card: Spent → entries, Lifestyle left → its bucket, the main amount → P-Spends. After J4 | local Compose stack |
| `home/02-money-level.yaml` | Home, batch 8: the money level card's label is words only; the card and its "Next step" row open P-Level; a ladder row opens its sheet. J1's user, after J7 | local Compose stack |
| `insights/` | `02-bucket-entries.yaml`, batch 7: a bucket's category opens its entries; Move a category opens P-CategoryMap. `flow.yaml`: Insights: the Spends tab's Insights view from its link → Day by day → back → the month so far (P-MonthlyRead), two cards → Close. Runs after J4 | local Compose stack |
| `insights/03-fold-row.yaml` | IN3: the row of buckets with nothing planned or spent opens them in place and closes them. J1's user | local Compose stack |
| `insights/04-monthly-read-tiles.yaml` | MR1 and the short first month's words: a swipe turns the card, also from a tile; Biggest day and Top category open their entries; Back returns to the same card. After J7 late entries. Tag `aged` | local stack, aged account |
| `insights/06-past-months.yaml` | C5: Past months → P-CyclePicker → a closed month's read. After Bucket bars. Tag `aged` | local stack, aged account |
| `insights/07-reveal-once.yaml` | C4: the money-type reveal doesn't open again on the second Insights visit. Straight after J6. Tag `aged` | local stack, aged account |
| `insights/08-monthly-read-share.yaml` | F4: Share on the read's last card → the identity card, no amount on it. Tag `aged` | local stack, aged account |
| `insights/05-bucket-bars.yaml` | IN2: the older month's bar gives its amount; See entries opens that month's entries for the bucket only. After J7 late entries. Tag `aged` | local stack, aged account |
| `links/` | Links the pushes carry (WS-3.md's link table), opened as links, since a flow can't tap a push. `01-notification-links.yaml`: `home`, `add` and `check-in/{weekId}` with the app open, `rewards/streak` with it killed; after Rewards. `02-monthly-read-link.yaml` (tag `aged`): `monthly-read/{cycleId}` for the closed cycle, whose start the nightly passes as `CYCLE` | local Compose stack; 02: aged account |
| `plan/01-monthly-roll.yaml` | PL2: P-Plan's Monthly Roll card opens and closes. J1's user | local Compose stack |
| `rewards/` | Rewards: Home's coin pill → P-Rewards → the seven-day strip, today Logged → How streaks work sheet, with the strip → close → Invite friends → back → coin history → back. Runs after J4 | local Compose stack |
| `rewards/02-badges.yaml` | The coin tiles (the balance, All ways to earn), then a locked badge in the grid → P-BadgeSheet → Close. J1's user | local Compose stack |
| `rewards/04-a-grade-badge.yaml` | C6: the A Grade badge after a month graded A closes, its tile and its sheet. Stage `a-grade`, then the jobs. Tag `aged` | local stack, aged account |
| `spends/02-past-cycle.yaml` | L3: a closed month's Spends: dates as title, Income and Spent, no add bar or balance card, its entries and its Insights; also from P-CyclePicker. The nightly passes `CYCLE`. Tag `aged` | local stack, aged account |
| `rewards/03-earned-badge.yaml` | The 7-Day Streak badge, earned: its tile and its sheet. After J5. Tag `aged` | local stack, aged account |
| `screens/` | The screenshot pass, not a journey: every screen in screens.md that J1's signed-in user can reach, in light and dark, in nine flows by area (signed out → home and plan → level up → spends → insights → goals → rewards → you → log out to P-Welcome). Tag `screens`, order in `config-screens.yaml`. Each nightly runs it once and uploads `screens-android` / `screens-ios`. Saves nothing but J1's sign-in, and a health cover answer changed and changed back for P-LevelUp | local Compose stack |
| `spends/` | Spends goal card and bills (PRD §6.6 rows 3 and 5, §6.7): the goal card → P-GoalDetail → Close; Upcoming bills' See all → P-Bills → Close; + → Add money to a goal → picker → Back, then Trip → add ₹100 → toast. Runs after J16 and J17 (their Trip goal and paid Rent bill). Selects Close, the P-Bills title and the Trip row by text: those have no testID (request to WS8; goal rows carry the server's goal ID) | local Compose stack |
| `you/` | The You area (PRD §10, §9.8), one flow each: P-You (rows, haptics, Log out cancelled), P-ProfileEdit (bad then good email), P-Reminders (master switch on, daily time from the sheet, Close, switch off), P-Privacy (marketing consent on and off; `08-privacy-parser.yaml`: the parser-improvement switch twice), P-Help → P-FAQ (search, coins article), P-Legal, P-Referral (code, share buttons, empty). Not journeys, so not named J*. Run after J1, before J11 | local Compose stack |
| `prd-gap/` | PRD rows built after their journey's flow, one flow per account and moment: `01` P-Reveal's share card, P-Phone's two titles and DIS-10 (clean installs, no backend); `02` P-Phone offline before any tap (Android only); `03` Needs internet on P-Setup, P-Balance and P-StmtUpload (J1's user, Android only); `04` P-Goals' emergency-fund start card with no quiz (test number 3, before J3 missing answer); `05` the Achieved group and `06` the Provisional chips on Home, P-Plan and P-Level and How we calculated this (test number 3, after J16 take out; `06` sets the emergency fund back to Not sure and answers it again). Titles and Needs internet have no testID, so they are selected by text; Close is `share-close` and the Achieved button `goals-achieved-toggle`. `07` (C4) uploads a scanned synthetic statement the parser can't read → "Add your spends by hand" → P-Entry, and `08` (C3) a second statement whose salary differs → its switch → the salary-change sheet → Keep my salary, nothing applied (J1's user after the J10 statement flows, Android only; the nightly pushes both PDFs from `e2e/fixtures/make-prd-gap-statements.py`). Tag `aged`, in the aged phase on J2's account, each after its `age-account.mjs` stage: `09` (D3) a ₹1,000 emergency-fund deposit raises The Rookie to The Grinder → P-LevelUp (`level-below`); `10` (C6) P-Bills' EMI prompt (`emis-answered`); `11` (C2) P-Spends' not-set-up card → Set up → P-Setup, set up again (`no-tracker`). From day three: `12` (F2) the quiz opened again by J1's signed-in user, answers in it marked "From your quiz", nothing saved, last before J11; `13` (G1) quiz step 3's premium field only with a cover set to Yes and `14` (K1) Send code on an invalid number (clean installs, no backend). `15` (D1, D4; tag `aged`, stage `no-fund`): the emergency-fund start card's "Reach … → The Strategist" with the Provisional chip, then the fund started from it | 01, 02, 13, 14: none; 09–11, 15: local stack, aged account; others: local Compose stack |

`common/` holds subflows: `clean-launch.yaml`, `quiz.yaml` (synthetic answers; callers pass `FAMILY_HEALTH` and `EMERGENCY_FUND`), `quiz-next.yaml` (scroll to a step's Next and tap it; centred on iOS only), `phone-otp.yaml`, `sign-in.yaml` (phone and code, then consent and name for a new account), `visit.yaml`, `shot.yaml`, `relaunch.yaml` and `scroll-tap.yaml` (the screenshot pass: open a link, wait for an id, save `shot-light-${NAME}.png` and `shot-dark-${NAME}.png`; restart on Home after a sheet or modal; scroll to an id and tap it), `home-again.yaml` (the screenshot pass's quicker restart), `spends-add.yaml` (P-Spends' add sheet, then the row `add-${CHOICE}`), `delete-first-entry.yaml` (P-EntryList's first row: swiped on Android, by its form on iOS), `open-you.yaml` (after the caller's `launchApp`: Home, then the You tab by its link, as there are no tab-bar testIDs) and `you-row.yaml` (scroll P-You to `ROW` and tap it).

## Rules

- Select by `testID` only, never visible text (testing.md §2.4). A missing ID is a request to the screen's owner.
- Sign in with the local Compose stack's test numbers and fixed code (`OTP_TEST_NUMBERS`, `OTP_TEST_CODE`; testing.md §6). The flows pass `TEST_PHONE` and `OTP_CODE` as env values. They are synthetic, and the stack's test adapter sends no SMS.
- Each flow that starts a journey uses `clearState`, so flows don't depend on each other, except J4, J7, J10, J11, J12, J15, J16, J17, J19, the J10 statement delete, the J13 unsynced warning and the `insights/`, `rewards/`, `spends/` and `you/` flows, which need J1's account: run J1 first. The returning-number, parser-prompt, freeze and salary-change flows need J2's account (run after J2); J14 and J13's deletion need J9's (run after J9, J13 last). `config.yaml` has the order.
- A clean launch is `runFlow: ../common/clean-launch.yaml`: `launchApp` with `clearState: true` and `stopApp: false`, then a wait for the intro. Clearing state already stops the app, and Maestro's extra stop could land just after the new process started and kill it ("remove task", then "failed to attach"; Android run 50525612146, J9 and J11). Without that stop the system still killed one new process just after the clear ("remove task", then "start not valid"; run 50534927424, J9), so when the intro hasn't shown after 30 s the subflow starts the app once more. The flow still fails if the intro doesn't show after that.

## Checks that run without a device

```bash
maestro check-syntax e2e/flows/common/*.yaml e2e/flows/j*/*.yaml \
  e2e/flows/{home,insights,links,plan,prd-gap,rewards,spends,you,screens}/*.yaml   # Maestro 2.14.0
node e2e/sweeps/flow-ids.mjs                                       # every id: exists in the app; ${VAR} ids checked with each value a flow passes; hyphenated template values (`replace(…, '-')`), own-ID suffixes and record-id patterns allowed
node e2e/sweeps/flow-order.mjs                                     # every name in a config's flowsOrder is a flow its globs pick up; no wait's time is used up by an optional step before it
node e2e/sweeps/flow-text-selectors.mjs                            # every selector by words, with the reason it has no testID (REASONS in the sweep); fails a new one with none
node e2e/sweeps/doc-links.mjs                                      # every relative link and #anchor in README.md, CLAUDE.md and docs/ points at a file and heading that exist
node e2e/sweeps/env-docs.mjs                                       # every env var an app reads has a row in docs/infra/environments.md, and every row names one still read
```

`flow-ids.mjs` fails when a flow selects an ID the app no longer has. It can't tell whether the screen shows that ID at that moment; only a device run can.

## Running on a device

```bash
docker compose -f infra/docker/compose.yml up -d     # api with the test numbers
maestro test e2e/flows                               # config.yaml picks the j*/ folders and you/
```

The app must point at the local api. `.github/workflows/e2e-nightly.yml` does all of this every night on an Android emulator: the Compose stack, a release build for x86_64 with `EXPO_PUBLIC_API_URL=http://10.0.2.2:8080` and `E2E_CLEARTEXT=1` (plain HTTP to that host, in this build only), Maestro 2.14.0, then `maestro test e2e/flows --include-tags nightly`. `config.yaml` sets the order. A second phase then moves the api to J1's next salary day with the test clock (`TEST_CLOCK_OFFSET_DAYS`), runs the `salary-credit` job and runs the flows tagged `clock` (J8, J18, then J7 level-up on the test clock); the phone keeps its real date. The job log ends with the api's log and the app's JS log; the report and screenshots are an artifact.

`.github/workflows/e2e-nightly-ios.yml` runs the same flows on an iOS simulator (macOS runner, Xcode 26.4 or later), without the ones tagged `android-only` (J12's airplane mode) and without the test-clock phase. macOS runners have no Docker, so the api, its migrations and the statement parser run natively with the Compose file's local values, against Homebrew's Postgres 17. The app is a Release simulator build pointed at `http://localhost:8080`, which Expo's Info.plist already allows (local addresses only). It runs nightly and on demand, not on PRs. The app's own log for the whole run is `app-ios.log` in the artifact `e2e-ios` (`app-js.log` on Android); `link received: <path>` in it shows a link reached the app. Its flow order is `config-ios.yaml` (the same list without J12): Maestro stops ordering at a named flow that isn't in the run.

**The aged-account phase** (both nightlies, after the screenshot pass) runs the flows tagged `aged`. They need days to have passed on the phone as well as the server, so nothing moves the clock: `e2e/fixtures/age-account.mjs` prints SQL that ages J2's account in the run's own throwaway database, one stage before each group of flows, and the real `salary-credit` and `cycle-close` jobs write the monthly read. By hand, against the Compose stack, with `PHONE_HMAC_KEY` set to its value: `node e2e/fixtures/age-account.mjs tracker-day-10 +919000000002 | docker compose -f infra/docker/compose.yml exec -T postgres psql -U paisaroll -d paisaroll -v ON_ERROR_STOP=1`, then `maestro test e2e/flows/j10-suggestion`.

When a flow of this phase fails, `e2e/fixtures/failed-flow.mjs` prints right after it, in the job log, the failed step, the ids and words on screen at that step, and the picture as base64 (`base64 -d` gives the PNG). Nothing has to be downloaded to see what went wrong.

**The screenshot pass** (`screens/`, `config-screens.yaml`) runs in both nightlies after the flows (on Android, before the test clock moves): each screen is opened once, and `common/shot.yaml` takes it in light and then in dark with Maestro's `setDarkMode` (the app follows the phone's theme while open). The workflow uploads the PNGs as `screens-android` and `screens-ios` (`light/` and `dark/`, named `shot-<theme>-<NN>-<screen id>.png`). This is the owner's device check (CLAUDE.md §7). Screens are opened by their links (`paisaroll://…`, Expo Router paths); rows keyed by a record id (a goal, an entry, a bill, a cycle) are picked by pattern, which `flow-ids.mjs` checks against the template. By hand: `maestro test e2e/flows --config e2e/flows/config-screens.yaml --include-tags screens`. Not in it: P-Consent and P-Name (new accounts only), P-FirstSpend and P-NotifPrime (once, after setup), P-StmtPattern and P-StmtReview (after a statement is read; J10), P-GoalEdit edit mode (no testID on its button), P-Splash, P-SystemGate, P-RootWarning, P-Plus. See journey-coverage.md.

**Writing a flow** (learned on the emulator):

- Close the keyboard with `runFlow: ../common/hide-keyboard.yaml`, never `hideKeyboard`: iOS number pads have no dismiss key, so on iOS the subflow taps the screen's padding instead. Open a link with `runFlow: ../common/open-link.yaml` and `env: LINK`: it answers iOS's "Open in" prompt, which otherwise covers every later launch.

- Maestro taps only what's on screen and doesn't scroll by itself. Before an element below the fold (a Next, Save or Continue button, the consent ticks under the privacy notice), add `scrollUntilVisible` for it; it returns at once when the element is already visible.
- Open a link (`openLink`) only once the app shows its first screen. A link sent while the app is still starting is lost, and the app stays on Home.
- A wait's `timeout` counts from the last tap, launch, link or `waitForAnimationToEnd`, not from the wait itself. An optional step, or a `when: visible` block, that finds nothing takes about 7 s and doesn't restart the count, so the wait after it is left with the rest: J4's 10 s wait for Home had 2.3 s (iOS run 51198346893). Put `waitForAnimationToEnd` (`timeout: 3000`) between the two; `flow-order.mjs` fails without it.
- iOS asks "Open in PaisaRoll?" at a run's first link, and can hold the link for 15 s after the answer. `open-link.yaml` waits for that; don't open links any other way.
- A flow that turns airplane mode on turns it off again in `onFlowComplete`, which runs even when a step fails, so the next flow isn't offline.
