# Decision map: conflict-log row 107

Where each decision in [row 107](../../business/conflict-log.md) is built and tested. The decisions are in [owner-decisions-2026-12-24.md](../../business/owner-decisions-2026-12-24.md), sections A to M.

- Read from `ws9/batch-9` at `7797b8cf`. A branch that was not merged by then does not count.
- Row 107 is the last row of the conflict log, so there are no later rows to map yet.
- Every path was checked to exist, and every quoted test name was checked to be in its file.
- "Built" means the code and a test are there. It does not mean the screen was checked on a phone.

| State | Meaning | Count |
|---|---|---|
| **Built** | Code and a test exist | 79 |
| **Built, no test** | Done, but no test would fail if it broke | 5 |
| **Partly** | Part of it is missing; the note says which | 3 |
| **Not built** | No code yet | 11 |
| **Doc only** | The decision only changes a document, or asks for a design note | 18 |
| **Waits for input** | Needs something the owner has to supply | 6 |
| **No change** | The decision keeps things as they were | 3 |

E32 to E37 share one row, so the rows add up to 125.

## What still needs work

| ID | Decision | State | Note |
|---|---|---|---|
| C12 | Rooted-phone warning, Android only, from Play Integrity | Not built | Design note only. Needs C13 |
| C14 | Voice mic: design note, then on-device Android `en-IN` | Not built | The note is done and waits for approval. The voice screen takes typed text only |
| C15 | Certificate pinning, release builds, with a backup pin | Not built | The ADR is accepted |
| E8 | Replace three share-card lines that praise spending | Not built | "Salary day is treat day." is still there. Lane D proposed neutral lines and waits for the owner |
| E12 | One name-error text, once row 69 is confirmed | Not built | Row 69 is still Proposed |
| E16 | Rooted-phone warning | Not built | Same as C12 |
| E31 | Show the best streak | Not built | The api returns it and no screen shows it. Also finding F2 in `docs/qa/dark-patterns-pass.md` |
| F1 | Open P-Plan from Insights, You and Home's "See plan", with the exit to P-Bucket | Not built | P-Plan opens only from P-Level and after a plan-inputs save. Held in lane B's status file (N23). Question 2 below |
| J6 | Two separate pending numbers: held and unsynced | Not built | One combined "+N pending". The wording waits for the owner |
| M1 | Pin both of Google's certificate authorities | Not built | Same as C15 |
| M6 | Re-consent on P-Consent with "What's changed" on top | Not built | The api refuses an old major version; the app has no re-consent screen |
| D6 | Never add insurer names to our lists; a user's payee stays as named | Partly | The list still has "LIC" and "LIC Housing Finance", from before this decision. Question 1 below |
| L5 | The goal tip opens the goal editor with its suggested date in words | Partly | The tip's button names the date and opens the editor. The editor itself isn't told the date, and no test opens the tip |
| M21 | "Keep my account" before launch | Partly | The api half is built. The app has no screen: its words wait for the owner |
| C7 | No badges on You in V1 | Built, no test | Nothing to build. No test would notice a badge added there |
| C10 | No "Subscriptions" in statements; offered as bills | Built, no test | `docs/product/journeys.md` J10 step 5 still lists "subscriptions" under "We found" |
| H3 | Exports bucket for the admin api; narrow writer role | Built, no test | Terraform written, never applied. The optional always-on CPU is not set |
| K4 | No add bar until tracking is set up | Built, no test | `home.test.tsx` checks the Set up card, not that the bar is missing |
| L6 | No badges on share cards | Built, no test | Nothing to build |
| D2 | Files with damaged last pages: decide later | Waits for input | Real statements |
| E4 | Reminder times in the consent text change only at legal review | Waits for input | Legal review |
| M2 | CAA records on `api.` and `admin.` only | Waits for input | Who hosts the DNS (Q7) |
| M3 | Sentry project in the EU region | Waits for input | The project and its DSN |
| M5 | Company name and Grievance Officer in the consent notice | Waits for input | Both are placeholders in the app |
| M7 | Expo token and `eas.json` | Waits for input | The token and the file |

## A. Push to main

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| A0 | Push `ws9/batch-8` to `main` | No change | — | — | Done: `0d497b6` |

## B. Earlier items

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| B1 | Deposit milestone in the app only if synced within 5 minutes; push after that | Built | `apps/mobile/src/core/outbox/sync.ts`<br>`apps/api/src/modules/goals/policy.ts` | `apps/mobile/src/core/outbox/deposits.test.ts`: "sent at 4:59 and answered at 5:01: shown in the app, since the server sends no N15"<br>`apps/api/test/integration/domain/background-deposits.test.ts`: "one crossing 50% plans one N15, and a retry of it plans no second" |  |
| B2 | Accept the test updates for the first-month wording and the See entries link | Built | — | `apps/mobile/src/features/insights/monthly-read.test.tsx`: "Your first month was short, so this read covers 12 days."<br>`apps/mobile/src/features/spends/lists.test.tsx`: "a bucket shows only its spends, by the user’s category map (PRD §6.11; IN2)" | A decision about tests |
| B3 | A past month says which categories were in each bucket | Built | `apps/api/src/modules/cycle-close/service.ts`<br>`packages/contracts/src/routes/insights.ts` | `apps/api/test/integration/domain/cycle-map.test.ts`: "GET /cycles/{start}/entries says which categories were in each bucket that month"<br>`apps/mobile/src/features/spends/past-cycle.test.tsx`: "a past month’s bucket list follows that month’s map, not today’s" |  |

## C. Builder: product gaps

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| C1 | Offline banner on the four tabs | Built | `apps/mobile/src/core/shell/OfflineBanner.tsx` | `apps/mobile/src/core/shell/offline-banner.test.tsx`: "%s offline: the banner line at the top"<br>`e2e/flows/j12-offline/02-offline-banner.yaml` |  |
| C2 | Provisional chip opens the first unknown in quiz order | Built | `apps/mobile/src/features/bridge/PlanInputsScreen.tsx` | `apps/mobile/src/features/bridge/plan-inputs.test.tsx`: "?open=unknown with several Not sure steps opens the first in quiz order (conflict-log 107 C2)" |  |
| C3 | Invite code field stays on the consent screen | Built | `apps/mobile/src/app/(auth)/consents.tsx`<br>`docs/product/prd-v1.md` | `apps/mobile/src/core/auth/sign-in.test.tsx`: "the invite code never blocks sign-up; marketing is sent only when ticked" |  |
| C4 | Money-type reveal on the first Insights visit after it unlocks | Built | `apps/mobile/src/features/home/model/prompts.ts` | `apps/mobile/src/features/insights/insights.test.tsx`: "unlocked: the reveal opens once; the next visit stays on Insights"<br>`e2e/flows/insights/07-reveal-once.yaml` |  |
| C5 | "Past months" row opens the month picker | Built | `apps/mobile/src/features/insights/InsightsView.tsx`<br>`apps/mobile/src/features/spends/CyclesScreen.tsx` | `apps/mobile/src/features/insights/insights.test.tsx`<br>`e2e/flows/insights/06-past-months.yaml` |  |
| C6 | A Grade badge only at month close | Built | `apps/api/src/modules/cycle-close/service.ts` | `apps/api/test/integration/domain/a-grade.test.ts`: "is awarded at the close of a cycle graded A, with the cycle as its ref"<br>`e2e/flows/rewards/04-a-grade-badge.yaml` |  |
| C7 | No badges on You in V1 | Built, no test | `docs/product/screens.md` | no test | Nothing to build. No test would notice a badge added there |
| C8 | Coin history "Pending" is held referrals only | Built | `apps/mobile/src/features/rewards/CoinHistoryScreen.tsx` | `apps/mobile/src/features/rewards/rewards.test.tsx`: "held referral coins come first, labelled pending with the expected date, no friend named" |  |
| C9 | Entry list: no category or bucket picker; add an Investments chip | Built | `apps/mobile/src/features/spends/EntryListScreen.tsx` | `apps/mobile/src/features/spends/lists.test.tsx`: "the Investments chip shows only investments (conflict-log 107 C9)"<br>`e2e/flows/j04-investment/02-investments-chip.yaml` |  |
| C10 | No "Subscriptions" in statements; offered as bills | Built, no test | `docs/product/prd-v1.md` | no test | `docs/product/journeys.md` J10 step 5 still lists "subscriptions" under "We found" |
| C11 | Card-bill question only for names with "card" or "credit" | Built | `apps/mobile/src/features/bills/BillsScreen.tsx` | `apps/mobile/src/features/bills/bills.test.tsx`: "a card bill asks whether its spends were added one by one"<br>`e2e/flows/j17-bills/02-card-bill.yaml` |  |
| C12 | Rooted-phone warning, Android only, from Play Integrity | Not built | not built (`docs/engineering/adr/0315-root-warning-signal.md`) | no test | Design note only. Needs C13 |
| C13 | Device attestation: design note now, build later | Doc only | `docs/engineering/adr/0316-device-attestation-in-the-app.md` | — | The note is done; the app part is not built. The api can already verify a token (`apps/api/src/modules/devices/attestation.ts`). Waits for the store accounts |
| C14 | Voice mic: design note, then on-device Android `en-IN` | Not built | not built (`docs/engineering/adr/0803-voice-speech-recognition.md`) | no test | The note is done and waits for approval. The voice screen takes typed text only |
| C15 | Certificate pinning, release builds, with a backup pin | Not built | not built (`docs/engineering/adr/0314-certificate-pinning-native-config.md`) | no test | The ADR is accepted |

## D. Statement parser

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| D1 | PDF only, no CSV | Built | `apps/statement-parser/app/pdfio.py` | `apps/statement-parser/tests/test_bad_inputs.py`: "test_a_bad_file_gives_its_documented_code" |  |
| D2 | Files with damaged last pages: decide later | Waits for input | — | — | Real statements |
| D3 | Blank pages stay "unreadable" | Built | `apps/statement-parser/app/extract.py` | `apps/statement-parser/tests/test_bad_inputs.py`: "test_a_bad_file_gives_its_documented_code" |  |
| D4 | Rotated pages stay "unsupported layout" | Built | `apps/statement-parser/app/pdfio.py` | `apps/statement-parser/tests/test_bad_inputs.py`: "test_a_bad_file_gives_its_documented_code" |  |
| D5 | Hard-to-categorise merchants | Built | `apps/statement-parser/app/categorise.py` | `apps/statement-parser/tests/test_categorisation_corpus.py`: "test_corpus_narration_gets_its_documented_category" | Cases in `apps/statement-parser/tests/support/narrations.py` |
| D6 | Never add insurer names to our lists; a user's payee stays as named | Partly | `apps/statement-parser/app/categorise.py` | `apps/statement-parser/tests/test_categorisation_corpus.py`: "test_a_payee_keeps_its_own_name" | The list still has "LIC" and "LIC Housing Finance", from before this decision. Question 1 below |

## E. Docs against code

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| E1 | Keep "Send code" | Built | `apps/mobile/src/core/auth/strings/en.ts` | `apps/mobile/src/core/auth/sign-in.test.tsx` |  |
| E2 | Send-limit wording from the PRD | Built | `apps/api/src/core/errors.ts` | `apps/api/test/integration/otp.test.ts`: "words the limits as PRD §5.2 says (conflict-log 107 K2)" | Same as K2 |
| E3 | Help hours "9 am – 9 pm" | Built | `apps/mobile/src/features/you/strings/en.ts` | `apps/mobile/src/features/you/you.test.tsx`: "WhatsApp carries only the support ID; Call is open 9 am – 9 pm" |  |
| E4 | Reminder times in the consent text change only at legal review | Waits for input | — | — | Legal review |
| E5 | "budget" in the reveal becomes "plan" | Built | `apps/mobile/src/features/reveal/strings/en.ts` | `apps/mobile/src/features/reveal/glossary.test.ts`: "never shows the word "budget"" |  |
| E6 | "Themes for your month" | Built | `apps/mobile/src/features/rewards/strings/en.ts` | `apps/mobile/src/features/rewards/strings/names.test.ts`: "the Use coins row names the themes "Themes for your month"" |  |
| E7 | "Home & bills" | Built | `apps/mobile/src/features/insights/strings/en.ts` | `apps/mobile/src/features/insights/strings/names.test.ts`: "bucket names are in sentence case" |  |
| E8 | Replace three share-card lines that praise spending | Not built | not built (`apps/mobile/src/features/insights/strings/en.ts`) | no test | "Salary day is treat day." is still there. Lane D proposed neutral lines and waits for the owner |
| E9 | "2 of 5" is banned only as progress toward a level | Built | `docs/product/copy-style.md`<br>`e2e/sweeps/no-score.mjs` | `e2e/sweeps/no-score.test.mjs`: "passes ordinary copy, identity names and the shadow token" |  |
| E10 | Drop the unused "Monthly Roll (surprise buffer)" rule | Doc only | `docs/product/copy-style.md` | — |  |
| E11 | Update four PRD quotes to the code's wording | Doc only | `docs/product/prd-v1.md` | — |  |
| E12 | One name-error text, once row 69 is confirmed | Not built | not built (`apps/mobile/src/core/auth/strings/en.ts`) | no test | Row 69 is still Proposed |
| E13 | "Get the code on WhatsApp" | Built | `apps/mobile/src/core/auth/strings/en.ts` | `apps/mobile/src/core/auth/sign-in.test.tsx`: "offers WhatsApp after the second resend" |  |
| E14 | P-HowCalc and P-Plan entry points in the docs; no "Your plan" row on You | Doc only | `docs/product/screens.md` | — | Conflicts with F1 for You. Question 2 below |
| E15 | P-Plus and P-PlusActive are "not built in the app" | Built | `docs/product/screens.md`<br>`apps/mobile/src/features/testing/every-screen.tsx` | `apps/mobile/src/features/testing/every-screen.tsx`: "not built in the app (conflict-log 107, E15)" | The app's screen list records them as not built |
| E16 | Rooted-phone warning | Not built | not built | no test | Same as C12 |
| E17 | `overline` is caption in upper case; no new token | Doc only | `docs/design/direction-ac.md` | — |  |
| E18 | Streak strip uses circles | Doc only | `docs/design/direction-ac.md` | — |  |
| E19 | Home heading "You are {identity}" | Built | `apps/mobile/src/features/reveal/strings/en.ts`<br>`docs/design/direction-ac.md` | `apps/mobile/src/features/bridge/level.test.tsx`: "You are The Grinder. Next: emergency fund" |  |
| E20 | Keypad amount uses `amountL` | Doc only | `packages/ui/src/AmountInput.tsx` | — | As built |
| E21 | ConfirmSheet documented as built | Doc only | `docs/design/components.md` | — | Its unbuilt states are listed there |
| E22 | CoinPill states and the Disclaimer link checked | Doc only | `docs/design/components.md` | — | Missing ones are marked not built |
| E23 | `entry` is null on the first screen | Doc only | `docs/product/events.md` | — |  |
| E24 | `text_parsed` fires once per visit | Built | `apps/mobile/src/features/voice/VoiceTextScreen.tsx`<br>`docs/product/events.md` | `apps/mobile/src/features/voice/parser-prompt.test.tsx`: "Save sends text_parsed, parse_saved and an entry_added per spend" |  |
| E25 | Band values the code already uses | Doc only | `docs/product/events.md` | — |  |
| E26 | `was_offline_hours` bands | Doc only | `docs/product/events.md` | — |  |
| E27 | Server events and aggregate tables: design note | Doc only | `docs/engineering/server-analytics-note.md` | — | The note is done; the events and tables are not built |
| E28 | Events generator emits exact value types | Built | `apps/mobile/scripts/events-catalogue.mjs` | `apps/mobile/scripts/events-catalogue.test.mjs`: "a property whose brackets list only codes gets exactly those values"<br>`apps/mobile/src/core/telemetry/event-values.test.ts`: "event values are checked at compile time" |  |
| E29 | Keep "built on batch-9, not on main" notes until the merge | Doc only | — | — | `main` reached `3a257cbb` on 2026-12-24. The notes left in `docs/qa` were about code it has, so they are gone |
| E30 | MASVS ratings: WS9 decides | Doc only | `docs/qa/masvs-l1-checklist.md` | — |  |
| E31 | Show the best streak | Not built | not built (`apps/mobile/src/features/rewards/RewardsScreen.tsx`) | no test | The api returns it and no screen shows it. Also finding F2 in `docs/qa/dark-patterns-pass.md` |
| E32–E37 | Data-map and store-form differences follow the facts | Doc only | `docs/qa/privacy-data-map.md` | — | No legal position changed; counsel still reviews them |
| E38 | Account deletion deletes the member's PostHog data | Built | `apps/api/src/core/analytics-eraser.ts`<br>`apps/api/src/modules/privacy/erasure.ts` | `apps/api/test/integration/privacy-erasure-analytics.test.ts`: "asks PostHog to delete the member, by user ID, when the account is erased"<br>`apps/api/test/unit/posthog-eraser.test.ts`: "asks PostHog to delete the member's person, events and recordings by distinct ID" |  |

## F. Builder: new questions

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| F1 | Open P-Plan from Insights, You and Home's "See plan", with the exit to P-Bucket | Not built | not built (`apps/mobile/src/features/bridge/LevelScreen.tsx`) | no test | P-Plan opens only from P-Level and after a plan-inputs save. Held in lane B's status file (N23). Question 2 below |
| F2 | Caption under a pre-filled quiz field | Built | `apps/mobile/src/features/quiz/QuizScreen.tsx`<br>`apps/mobile/src/features/quiz/steps.tsx` | `apps/mobile/src/features/quiz/prefill.test.tsx`: "on the skip path, the salary from setup is pre-filled, marked, and unmarked once edited"<br>`e2e/flows/prd-gap/12-quiz-retake-prefill.yaml` |  |
| F3 | Next level's name on the share card | Built | `apps/mobile/src/features/reveal/IdentityShareScreen.tsx` | `apps/mobile/src/features/reveal/share-identity.test.tsx`: "P-Reveal "Share on WhatsApp" opens the identity share card, with no amounts" |  |
| F4 | Share on the monthly read and level-up | Built | `apps/mobile/src/features/reveal/IdentityShareScreen.tsx` | `apps/mobile/src/features/insights/monthly-read.test.tsx`: "Share on the last card opens the identity card from the saved assessment (CL 107 F4)"<br>`apps/mobile/src/features/bridge/level-up-share.test.tsx`: "Share opens the identity card of the new level, with no amounts"<br>`e2e/flows/insights/08-monthly-read-share.yaml` |  |

## G. Rules conformance, batch 1

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| G1 | Hide the premium field until some cover is Yes | Built | `apps/mobile/src/features/quiz/steps.tsx` | `apps/mobile/src/features/quiz/premium-field.test.tsx`: "P-Quiz step 3: the premium field" |  |
| G2 | The api applies the premium rule on recompute | Built | `apps/api/src/modules/assessment/service.ts` | `apps/api/test/integration/domain/assessment.test.ts`: "a premium counts only when some cover is Yes, also for answers saved before the app fix" |  |
| G3 | Keep reveal reasons such as "below 3 months' salary" | No change | `apps/mobile/src/features/reveal/strings/en.ts` | — | Already so |
| G4 | N12 never repeats a variant; `notifications.variant` | Built | `apps/api/src/modules/notifications/rules.ts`<br>`packages/db/src/schema/engagement.ts` | `apps/api/test/integration/domain/pushes.test.ts`: "never sends the same N12 variant twice in a row" |  |
| G5 | No push for the first check-in | Built | `apps/api/src/modules/notifications/producers.ts` | `apps/api/test/integration/domain/pushes.test.ts`: "pushes each new weekly check-in with its link, not the first one" |  |
| G6 | "In-app first" can't hold for N13, N16, N18 and N19 | Doc only | `docs/product/notifications.md` | — |  |
| G7 | A deferred N16 goes at the next 7 pm | Built | `apps/api/src/modules/notifications/rules.ts` | `apps/api/test/unit/notification-rules.test.ts`: "defers a capped N16 to the next day at 7 pm" |  |
| G8 | Numbers without ₹ allowed in names in push | Built | `apps/api/src/modules/notifications/rules.ts` | `apps/api/test/unit/notifications.conformance.test.ts`: "still allows the feature name "₹ a day" and coin counts" | The test covers ₹ amounts and coin counts, not a name such as "Bike 80000" |
| G9 | Reject only the bad event in a batch | Built | `apps/api/src/modules/entries/` | `apps/api/test/integration/domain/sync.test.ts`: "rejects one bad event and applies the rest of the batch (scenario 18)" |  |
| G10 | Re-pushed entries keep their id, with a new event id | Built | `apps/mobile/src/core/outbox/sync.ts`<br>`docs/engineering/offline-sync.md` | `apps/mobile/src/core/outbox/sync.test.ts`: "a re-pushed entry keeps the time it was first saved" | The test is about the saved time |
| G11 | In-app milestone within 5 minutes, push after | Built | — | — | Same as B1 |
| G12 | Plurals in the dictionary | Built | `packages/engine/src/categories.ts` | `packages/engine/test/categories.test.ts`: "conflict-log 107 G12: the dictionary lists plurals, so a plural matches as its word does" |  |

## H. Admin console and infra

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| H1 | No page listing every config version in V1 | No change | `apps/admin/src/screens/Config.tsx` | `apps/admin/test/config-spec.test.tsx`: "A-08 per-key change history" | Each key has its change history |
| H2 | Reveals limited to 30 an hour per staff member | Built | `apps/api/src/admin/routes.ts`<br>`apps/api/src/core/policy.ts` | `apps/api/test/integration/admin-reveal-limit.test.ts`: "allows 30 in an hour, refuses the 31st with 429 and writes no audit row for it" |  |
| H3 | Exports bucket for the admin api; narrow writer role | Built, no test | `infra/terraform/envs/prod/main.tf`<br>`infra/terraform/modules/storage-bucket/main.tf` | no test | Terraform written, never applied. The optional always-on CPU is not set |
| H4 | An inactive device is one that was switched off | Built | `apps/api/src/modules/privacy/purge.ts` | `apps/api/test/integration/retention-records.test.ts`: "deletes a device that is switched off and unseen for 90 days; keeps the rest" |  |
| H5 | Staff switched off earlier get the migration day as their leaving date | Built | `packages/db/migrations/0005_staff_deactivated_at.sql` | `apps/api/test/integration/staff-deactivated-at.test.ts`: "deletes staff switched off more than 3 years ago, and no one else" | The migration's back-fill has no test of its own |

## I. For legal review

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| I1 | Automatic deletion after the proposed periods | Built | `apps/api/src/modules/privacy/purge.ts`<br>`docs/compliance/retention.md` | `apps/api/test/integration/retention-records.test.ts`: "deletes audit rows older than 3 years"<br>`apps/api/test/integration/retention-records.test.ts`: "deletes a deleted account's consents 3 years after the deletion, and no one else's"<br>`apps/api/test/integration/retention-records.test.ts`: "deletes export requests after 1 year and deletion requests after 3 years"<br>`apps/api/test/integration/retention-records.test.ts`: "deletes webhook events received more than 90 days ago" | Counsel still confirms the periods |

## J. Rules conformance, batch 2

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| J1 | Two-word category words | Built | `packages/engine/src/categories.ts` | `packages/engine/test/categories.test.ts`: "a two-word keyword matches two words in a row, and only together" |  |
| J2 | "PG" after a gateway's name means the gateway | Built | `apps/statement-parser/app/categorise.py` | `apps/statement-parser/tests/test_categorisation_corpus.py`: "test_payment_gateway_pg_narrations_keep_todays_answer" |  |
| J3 | Late window no longer "proposed" | Doc only | `docs/engineering/engine-spec.md` | — |  |
| J4 | Marking a bill paid counts toward the streak | Built | `apps/api/src/modules/streaks/service.ts` | `apps/api/test/integration/domain/streaks.test.ts`: "marking a bill paid logs the day for the streak" |  |
| J5 | A-07 can approve a payout after a failed device check | Built | `docs/engineering/engine-spec.md`<br>`apps/api/src/admin/` | `apps/api/test/integration/admin-referrals.test.ts`: "approves through the referral module: 100 coins to the referrer and one audit row" | The code allows support too, but the decision says admin only. Question 3 below |
| J6 | Two separate pending numbers: held and unsynced | Not built | not built (`apps/mobile/src/features/rewards/RewardsScreen.tsx`) | no test | One combined "+N pending". The wording waits for the owner |
| J7 | Family words and "food" for typed entries only | Built | `packages/engine/src/categories.ts` | `packages/engine/test/categories.test.ts`: "conflict-log 107 J7: typed-only words count for typed entries, never as statement keywords"<br>`apps/statement-parser/tests/test_categorisation_corpus.py`: "test_typed_only_words_never_categorise_a_statement" |  |

## K. Sign-in copy and the add bar

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| K1 | "Send code" is always enabled; invalid numbers show an error | Built | `apps/mobile/src/app/(auth)/phone.tsx` | `apps/mobile/src/core/auth/sign-in.test.tsx`: "an invalid number shows how to fix it and sends nothing" |  |
| K2 | OTP limit wording | Built | `apps/api/src/core/errors.ts` | `apps/api/test/integration/otp.test.ts`: "words the limits as PRD §5.2 says (conflict-log 107 K2)" |  |
| K3 | The name screen says "Continue" | Built | `apps/mobile/src/core/auth/strings/en.ts` | `apps/mobile/src/core/auth/sign-in.test.tsx`: "new user: code, then the notice and ticks with the invite pre-filled, then name" |  |
| K4 | No add bar until tracking is set up | Built, no test | `apps/mobile/src/features/home/HomeScreen.tsx` | no test | `home.test.tsx` checks the Set up card, not that the bar is missing |
| K5 | Offline message on the phone screen | Built | `apps/mobile/src/core/network/useOnline.ts`<br>`apps/mobile/src/app/(auth)/phone.tsx` | `apps/mobile/src/core/auth/phone-copy.test.tsx`: "offline: says it needs internet under the number and the button waits (PRD §5.2)" |  |

## L. Test changes and the day-1 card

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| L1 | Day 1 shows Salary · Next salary · Spent | Built | `apps/mobile/src/features/spends/ui/MoneyCard.tsx` | `apps/mobile/src/features/spends/spends.test.tsx`: "day 1 of the tracker: Salary · Next salary · Spent (PRD §6.2 money card variants)"<br>`e2e/flows/home/03-lifestyle-left.yaml` |  |
| L2 | Online-only buttons are disabled offline with "Needs internet" | Built | `apps/mobile/src/features/bridge/PlanInputsScreen.tsx` | `apps/mobile/src/features/bridge/plan-inputs.test.tsx`: "offline: Save is disabled with "Needs internet" up front (PRD §3.2; conflict-log 107 L2)"<br>`e2e/flows/j15-offline-save/flow.yaml` |  |
| L3 | A past cycle opens Spends read-only | Built | `apps/mobile/src/features/spends/EntryListScreen.tsx` | `apps/mobile/src/features/spends/past-cycle.test.tsx`: "has the range as its title, the cycle’s Spent, and its entries read-only"<br>`e2e/flows/spends/02-past-cycle.yaml` |  |
| L4 | "coffee" is Food | Built | `packages/engine/src/categories.ts` | `packages/engine/test/categories.test.ts`: "conflict-log 107 L4: coffee is a Food word (categories.md §9.1)" |  |
| L5 | The goal tip opens the goal editor with its suggested date in words | Partly | `apps/mobile/src/features/insights/InsightsView.tsx` | no test | The tip's button names the date and opens the editor. The editor itself isn't told the date, and no test opens the tip |
| L6 | No badges on share cards | Built, no test | `apps/mobile/src/features/reveal/IdentityShareScreen.tsx` | no test | Nothing to build |
| L7 | The badge flow checks title and date separately | Built | — | `e2e/flows/rewards/03-earned-badge.yaml` | A decision about tests |

## M. The four lanes' reports

| ID | Decision | State | Built in | Tested by | Note |
|---|---|---|---|---|---|
| M1 | Pin both of Google's certificate authorities | Not built | not built (`docs/engineering/adr/0314-certificate-pinning-native-config.md`) | no test | Same as C15 |
| M2 | CAA records on `api.` and `admin.` only | Waits for input | `docs/infra/website-setup.md` | — | Who hosts the DNS (Q7) |
| M3 | Sentry project in the EU region | Waits for input | — | — | The project and its DSN |
| M4 | Sentry install ID on sessions, not on native crashes | Built | `apps/mobile/src/core/telemetry/sentry.ts` | `apps/mobile/src/core/telemetry/sentry.test.ts`: "sends no install id as the user before sign-in (conflict-log 77)" |  |
| M5 | Company name and Grievance Officer in the consent notice | Waits for input | `apps/mobile/src/core/auth/strings/en.ts` | — | Both are placeholders in the app |
| M6 | Re-consent on P-Consent with "What's changed" on top | Not built | not built (`apps/mobile/src/features/you/PrivacyScreen.tsx`) | no test | The api refuses an old major version; the app has no re-consent screen |
| M7 | Expo token and `eas.json` | Waits for input | `.github/workflows/mobile.yml` | — | The token and the file |
| M8 | iOS store builds drop local networking | Built | `apps/mobile/plugins/with-store-ats.js` | `apps/mobile/plugins/with-store-ats.test.mjs`: "removes local networking and keeps everything else"<br>`e2e/sweeps/ios-info-plist.test.mjs`: "a store build must not allow local networking (conflict-log 107, M8)" |  |
| M9 | The iOS app switcher hides code screens | Built | `apps/mobile/src/core/auth/hide-code.ts` | `apps/mobile/src/core/auth/hide-code.test.tsx`: "blurs the app switcher fully while the screen is mounted, and blocks capture" | Not checked on an iPhone |
| M10 | Dates and amounts read in full | Built | `apps/mobile/src/features/rewards/ui/labels.ts` | `apps/mobile/src/features/home/a11y.test.tsx`: "the cycle is read as "1 to 31 December" (§4)" | More in each screen's `a11y.test.tsx` |
| M11 | Day map opens as a list at large text | Built | `apps/mobile/src/features/insights/DayMapScreen.tsx` | `apps/mobile/src/features/insights/a11y.test.tsx`: "the day map opens as a list at large text (§7)" |  |
| M12 | Passed rings drawn at 100% | Built | `packages/ui/src/MoneyRings.tsx` | `packages/ui/test/MoneyRings.test.tsx`: "%s: the level’s own ring is primary, those passed are lighter, empty arcs are tint" |  |
| M13 | Focus ring on hero cards uses `accent.onInverse` | Built | `packages/ui/src/useFocusRing.ts` | `packages/ui/test/a11y.test.tsx`: "%s: `accent.onInverse` for a control on a hero card or a toast" |  |
| M14 | Undeclared colour pairs are declared and checked | Built | `packages/ui/test/pairs.test.tsx` | `packages/ui/test/pairs.test.tsx`: "every story draws its text in declared pairs" |  |
| M15 | Badges stay two to a row at large text | Built | `apps/mobile/src/features/rewards/RewardsScreen.tsx` | `apps/mobile/src/features/rewards/a11y.test.tsx`: "badges stay two to a row at 200% text" |  |
| M16 | Toasts wait while touched; story cards never advance alone | Built | `packages/ui/src/Toast.tsx` | `packages/ui/test/Toast.test.tsx`: "a toast waits while it is touched"<br>`apps/mobile/src/features/insights/a11y.test.tsx`: "a story card never moves on by itself" |  |
| M17 | Monthly read reads Close first | Built | `apps/mobile/src/features/insights/` | `apps/mobile/src/features/insights/a11y.test.tsx`: "P-MonthlyRead: Close comes before the card (§6)" |  |
| M18 | Ladder rows stay tappable | Built | `apps/mobile/src/features/reveal/ui/Ladder.tsx`<br>`docs/design/components.md` | `apps/mobile/src/features/reveal/ladder.test.tsx`: "ladder-name-grinder" |  |
| M19 | Consent hint above Continue, naming the three ticks | Built | `apps/mobile/src/app/(auth)/consents.tsx` | `apps/mobile/src/core/auth/sign-in.test.tsx`: "new user: code, then the notice and ticks with the invite pre-filled, then name" |  |
| M20 | "Try again" on goal detail and You load errors | Built | `apps/mobile/src/features/goals/`<br>`apps/mobile/src/features/you/` | `apps/mobile/src/features/goals/a11y.test.tsx`: "a load that failed can be tried again where it says so (conflict-log 107, M20)"<br>`apps/mobile/src/features/you/a11y.test.tsx`: "P-You: a profile that did not load can be tried again (conflict-log 107, M20)" |  |
| M21 | "Keep my account" before launch | Partly | `apps/api/src/modules/privacy/deletion-service.ts` | `apps/api/test/integration/privacy-deletion.test.ts`: "POST /privacy/delete/cancel ("Keep my account")" | The api half is built. The app has no screen: its words wait for the owner |
| M22 | Milestone first, then the level-up | Built | `apps/mobile/src/features/goals/` | `apps/mobile/src/features/goals/goals.test.tsx`: "rose with a milestone: the sheet first, then P-LevelUp" |  |
| M23 | The Provisional chip is a button | Built | `apps/mobile/src/features/bridge/LevelScreen.tsx` | `apps/mobile/src/features/new-screens-a11y.test.tsx`: "the Provisional chip (A1, A2, D4)" |  |
| M24 | iOS nightly limit 240 minutes | Built | `.github/workflows/e2e-nightly-ios.yml` | no test | A workflow setting, so no test |
| M25 | 10 code sends a day per device, to any numbers | Built | `apps/api/src/core/policy.ts`<br>`docs/engineering/auth-sessions.md` | `apps/api/test/integration/otp.test.ts`: "limits sends per device (10 an IST day) across numbers" |  |
| M26 | Leave out Sentry's web replay and feedback | Built | `apps/mobile/metro.config.js` | `e2e/sweeps/bundle-modules.test.mjs`: "passes a bundle with only the parts of Sentry the app uses" |  |

## Questions for the owner

1. **Insurer names in the parser (D6):** remove "LIC" and "LIC Housing Finance" from the merchant list? Recommend keeping both. They were there before the decision, they put a user's own payment in the right category, and a test relies on the "LIC" one. If they stay, D6 should say so.
2. **P-Plan from You (E14 and F1):** E14 says no "Your plan" row on You in V1; F1 says open P-Plan from Insights, You and Home. Recommend building Insights and Home, and leaving You out.
3. **Who may approve a referral after a failed device check (J5):** the decision and engine-spec §12.5 say admin only. The api, the contract and auth-sessions.md §8 let support decide every held referral. Recommend admin only for a failed or missing device check, with support keeping the rest.
