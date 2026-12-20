# Journey coverage for end-to-end flows

> **Status:** draft 4, 2026-12-20 · Owner: WS9 (brief M1 item 5)
> **Rule:** one Maestro flow per journey in [journeys.md](../../product/journeys.md) that the app can drive (ADR [0900](../../engineering/adr/0900-maestro-e2e.md)). Flows live in `e2e/flows/<journey>/` ([README](../../../e2e/flows/README.md)). J1, J2, J3, J4, J7, J9, J10, J11, J12, J15, J16, J17, J19 and J20 are written and pass `maestro check-syntax` and `flow-ids.mjs`. The screen flows that aren't one journey (Insights, Rewards, Spends and the You flows) are listed [below](#screen-flows-not-one-journey).

**Drivable** means every screen in the journey is built on `main`:
- **Yes:** a flow can be written now.
- **Partly:** a flow covers the built part and stops at a placeholder.
- **No:** a key screen isn't built.

| # | Journey | Drivable | Blocked by (owner) | Flow |
|---|---|---|---|---|
| J1 | First open → quiz → reveal → save → setup → first spend | Yes | — | `e2e/flows/j01-first-open/` (written) |
| J2 | Skip path and taking the quiz later | Yes | — | `j02-skip-path/` (written) |
| J3 | Provisional result ("Not sure") | Yes | — | `j03-provisional/` (written; steps 1–3: the reveal. Steps 4–5 need sign-in; J15 covers P-PlanInputs) |
| J4 | Days 1–6: the daily habit | Yes | — | `j04-daily-habit/` (written; step 3 by + → P-Entry. The no-spend marker and the 9 pm push need a second day: test clock) |
| J5 | Day 7: check-in, badge, freeze | No | P-CheckIn is a placeholder (WS8/WS6); P-BadgeSheet and P-FreezeSheet not built | — |
| J6 | Money type unlocks | No | P-MoneyTypeReveal and P-Insights not built (WS8) | — |
| J7 | Salary day: monthly read and level-up | Partly | P-MonthlyRead is a placeholder (WS8). P-LevelUp is built (WS7) | `j07-salary-day/` (written; step 8 only, reached through P-PlanInputs: with J1's answers, health cover Yes moves Rookie to Grinder, checked against the engine; the emergency-fund answer can't, since the server uses the goal's saved amount once the goal exists (PRD §4.10 rule 9). Passes on the emulator. Steps 1–7 need the test clock) |
| J8 | Salary day: balance outdated | Partly | Step 2's 9 am notice, step 5's coins and step 6's monthly read aren't checked (P-MonthlyRead is a placeholder, WS8) | `j08-balance-outdated/` (written; steps 1, 3 and 4 in the nightly's test-clock phase: the api moves to J1's next salary day at least 6 days ahead and the salary-credit job runs, then the flow signs J1 back in, sees the outdated card and clears it from P-Balance) |
| J9 | Referral | Partly | The invite link and the consent screen's code field are built; P-Referral isn't (WS8) | `j09-referral/` (written; friend side, steps 4–5 from the custom-scheme link. The store page and the Play Install Referrer aren't covered) |
| J10 | Statement upload → apply | Partly | The upload, pattern and review screens are built. The statement-suggestion card isn't (WS7, threshold question). Steps 4–7 run on Android: the nightly pushes a synthetic statement (`e2e/fixtures/make-statement.py`, the parser's test generator) to the emulator, and the flow picks it in the system picker by its visible text, so no debug-only file in the app is needed. iOS covers step 3 only | `j10-statement/` (step 3's gate from the link; steps 4–7 on Android) |
| J11 | Returning user, session expiry, new phone | Yes | — | `j11-returning/` (written; case C, new install. A, B, D, E need a second device or the test clock) |
| J12 | Offline use and sync | Partly | Needs the debug network switch (ADR 0900; WS3) for iOS; Android can use airplane mode | `j12-offline/` (written, Android only; steps 1, 4 and 6 with the I10 toast (`ws3/sync-caught-up`). Not built: the offline banner (no layout in docs/design)) |
| J13 | Account deletion (app and web) | No | P-Privacy and P-Delete not built (WS8). The API and W-01 exist | — |
| J14 | Data export | No | P-Export not built (WS8). The API exists | — |
| J15 | Plan inputs or salary change; level change | Yes | — | `j15-plan-inputs/` (written) |
| J16 | Goal deposits, milestones, achieved, reversal | Yes | — | `j16-goals/` (written; steps 1–3 to the 25% milestone. Achieved and reversal need 30 days: test clock) |
| J17 | Bill reminder → mark paid | Partly | The bills screens are built. A flow can't tap a real push; it opens the deep link instead | `j17-bills/` (written; steps 1 and 3, from the link to P-BillEdit. IDs on `ws8/bills-test-ids`) |
| J18 | Missed day: freeze or fresh start | Partly | The fresh-start card is built (WS7). P-StreakSheet and P-FreezeSheet aren't (WS8), so step 2 (a freeze used) isn't driven. Steps 4–5 (late entry, backdating) are covered by the api's integration tests | `j18-missed-day/` (written; step 3 in the nightly's test-clock phase: at least 6 days past J1's spends, with no freeze held, J1 signs back in and sees I03 and "Start a streak", with no repair or purchase offer on the card) |
| J19 | Voice or text entry with a correction | Yes | — | `j19-voice-text/` (written; text only, simulators have no microphone. Step 3, the parser-improvement prompt, isn't built: WS8) |
| J20 | Under-18 block | Yes | — | `j20-under-18/` (written; step 1 only) |

**Totals:** 9 drivable now, 7 partly, 4 not yet; the 4 wait on WS8 screens.

## Screen flows (not one journey)

Flows for screens on `main` that no journey drives end to end. Each reuses J1's signed-in user and is named in `flowsOrder` in both `config.yaml` and `config-ios.yaml` (`flow-order.mjs` checks the names).

| Flow (`name:`) | Screens (source) | File | What it checks |
|---|---|---|---|
| Insights | P-Insights, P-DayMap (screens.md) | `insights/flow.yaml` | Spends' Insights view from `paisaroll://spends?view=insights`, Day by day, Back |
| Rewards | P-Rewards, How streaks work, coin history (screens.md §8) | `rewards/flow.yaml` | Home's coin pill → P-Rewards; the streak sheet and coin history open over it and close back to it |
| Spends goal card and bills | P-Spends rows 3 and 5, P-AddSheet goal row (PRD §6.6, §6.7) | `spends/flow.yaml` | The goal card (J1's emergency fund) → P-GoalDetail → back; Upcoming bills' See all → P-Bills → back; + → Add money to a goal → picker → Back, then Trip → P-Deposit, ₹100 added, toast on P-Spends. Needs J16's Trip goal and J17's paid Rent bill (no Upcoming row, See all shown) |
| You tab | P-You (PRD §10.2) | `you/01-you-tab.yaml` | Profile card, rows to Legal, haptics switch, Log out's sheet cancelled |
| You profile edit | P-ProfileEdit (PRD §10.3) | `you/02-profile.yaml` | A bad email caught on Save, a good one saved, Back to P-You |
| You reminders | P-Reminders (PRD §10.4) | `you/03-reminders.yaml` | Master switch on, daily time from the sheet, master off (toast). Fails until WS8's consent-row fix (WS-9.md) |
| You privacy | P-Privacy (PRD §10.5) | `you/04-privacy.yaml` | The marketing consent on and off, each with its toast |
| You help and FAQ | P-Help, P-FAQ (PRD §10.8) | `you/05-help-faq.yaml` | FAQ search, the coins article, back to Help |
| You legal | P-Legal (PRD §10.9) | `you/06-legal.yaml` | The four page rows, DIS-1 and the version (pages aren't opened: no network) |
| You invite | P-Referral from P-You (PRD §9.8) | `you/07-invite.yaml` | The code, both share buttons, the empty state (nothing shared) |

## Test IDs

testing.md §2.4 says flows select by `testID`. Before each flow is written, WS9 lists the IDs it needs and asks the screen's owner for any that are missing. The IDs the first four flows needed were added on `ws3/e2e-test-ids`: the auth buttons and consent ticks, the quiz's chip questions, and the suggested goal's buttons. `ChipGroup` now gives each chip `<testID>-<value>`. The next five flows' IDs were added on `ws8/e2e-test-ids`: category chips, goal tile, by-when and save, add money and take out, deposit save, the milestone sheet's OK, and each parsed voice item's category button (`item-<n>-category`, by position).

**Order on one device:** J1 first (it creates the test user), then J15, J7 (after J15: it raises the level J15 leaves), J4, Insights, Rewards, J10, J12, J16, J17, Spends (after J16 and J17: it uses their goal and bill), J19, the seven You flows and J11, which reuse that user. J3, J20, J2 and J9 start from a clear install and can run anywhere in the order; J2 and J9 have their own numbers.

**journeys.md J19 example:** step 3 says "auto" is changed from Other to Travel, but the category dictionary already reads "auto" as travel (`data/categories/v1/categories.json`). The flow corrects Lunch (food → eating out) instead. The journey's example needs a different word (product doc; owner's call).

## What the backend needs (WS2)

- **Fixed OTP code for listed test numbers** (testing.md §6): built on `ws2/otp-test-numbers` (`OTP_TEST_NUMBERS`, `OTP_TEST_CODE`; refused outside test adapters). The local Compose stack lists three numbers.
- **A way to move the server's clock** for J7, J8 and J18 (salary day, a missed day): built on `ws2/test-clock`. `TEST_CLOCK_OFFSET_DAYS` (whole days, 0–366, **PROPOSED**) moves every time the api and the jobs read; refused unless test adapters, like the OTP numbers, so never in staging or prod. No route: a harness restarts the Compose `api` with a new value and runs the day's jobs (`docker compose run --rm api dist/jobs.js salary-credit`). The phone's clock isn't moved: the server already logs an entry on its own day when the phone's clock is more than 10 minutes off (offline-sync.md §9). The nightly's test-clock phase is that harness step (J8, 2026-12-18): after the main flows it restarts the api ahead, runs `salary-credit` and runs the flows tagged `clock` (J8, and J18's fresh start since 2026-12-18). Still needed: steps under 30 days: the refresh token lasts 30 days and slides at each refresh (policy.ts, SH-BRD §4.4), so a jump of 30 days or more signs the phone out. Reach a salary day a month away in two steps, opening the app in between.
