# Doc and code drift audit, 2026-12-23

_Lane D. Base `ws9/batch-8` (9c418ba, then cca2968); later branches are cut from `ws9/batch-9` (2e90beb), into which lanes now merge. Status and gate output: [`docs/plans/status/lane-D-2026-12-23.md`](../../plans/status/lane-D-2026-12-23.md)._

## Summary

Docs and code were compared in six areas, ahead of the closed beta. **No product rule is broken in the code:** no score, rank or numeric level reaches the screen or the API; money is integer paise; no copy uses shame, comparison or false urgency; coins are never described as cash; no SMS, contacts or photo-library access. Both sweeps report 0 findings.

Most drift is **stale docs**, in three groups:

- **Retired storybook look.** Direction A + C (conflict-log 104) retired the bridge scene, the character, the Rive art and the medallions, but the design, product and copy docs still described them as current.
- **Batches 1–5 already built many items the docs still list as "Spec"**, especially in the QA docs, which were written against `main` at `ad8896c`.
- **Decided conflict-log rows not yet written into the docs**: rows 72, 79, 93, 94, 97, 103 and 106.

The code side is mostly **unbuilt features**, not contradictions: analytics events that are never sent, Share, and the root warning. Six small code fixes were made where the doc is clearly right.

## Counts by area

| Area | Drift table | Rows | Doc fixes | Code fixes | Owner questions | OK notes |
|---|---|---|---|---|---|---|
| Design | [design.md](design.md) | 75 | 61 | 1 | 8 | 5 |
| Product | [product.md](product.md) | 37 | 28 | 6 | 4 | 0 |
| Copy | [copy.md](copy.md) | 19 | 4 | 5 | 10 | 0 |
| Analytics | [analytics.md](analytics.md) | 22 | 2 | 9 | 8 | 3 |
| Engineering | [engineering.md](engineering.md) | 15 | 14 | 3 | 0 | 0 |
| QA docs | [qa.md](qa.md) | 80 | 55 | 0 | 8 | 17 |

Some rows need both a doc fix and a code fix, so the columns don't add up to the row count. Design's 8 owner questions include K2 and the streak-strip shape, which the draft proposed as edits to `direction-ac.md`; lane D does not edit that decided page. Product's count has its mixed row (#8) under both doc fixes and owner questions.

**Screens (screens.md, now 72 app screens):** 62 built (including P-Licences, added to the inventory), 7 partly built (P-Reveal, P-LevelUp, P-Deposit, P-Insights, P-MoneyTypeReveal, P-MonthlyRead, P-Share), 3 not built (P-RootWarning, P-Plus, P-PlusActive). **Journeys J1–J20:** 14 match; 5 drift (J1, J2, J6, J9, J16); J7 is partly built (no list of past monthly reads).

## What lane D fixed

| Branch | Head | What | Merged |
|---|---|---|---|
| `docs/drift-analytics` | 595cec6 | events.md: split the three rows that named two events, so the generator emits `theme_applied`, `daymap_opened`, `daymap_day_opened` and `export_downloaded` (83 → 87 client events); remove the stale consent-contract note | batch-9 |
| `ws8/drift-freeze-reason` | 548374d | `freeze_purchase_failed.reason` sends events.md's values (`max_held`, `insufficient_coins`, `offline`), not raw API codes | batch-9 |
| `ws7/drift-freeze-from` | c66052b | Home's freeze card sends `from=home_card` | batch-9 |
| `docs/drift-engineering` | ae08087 | offline-sync.md matches the outbox and the contract; api.md lists every name the no-score test bans | — |
| `ws7/drift-numerals` | a4c9d9d | "5 short questions" (copy-style §9.1 rule 6) | — |
| `ws2/drift-otp-messages` | dd052a1 | A wrong OTP says "{n} tries left" (PRD §5.3, auth-sessions.md §10). The API integration suite couldn't run here (no Docker) | — |
| `docs/drift-copy` | 5c7b468 | copy-style.md: no bridge; rule 5 points to DIS-5 | — |
| `docs/drift-product` | 505a465 | screens.md routes are the built paths; money rings replace the bridge; the invite field is on P-Consent; 8-character codes; no goal date picker; P-Licences | — |
| `docs/drift-design` | 98ebde2 | The storybook elements are marked retired across five design docs; the MoneyRings, Ladder, Badge and Coin sections match the code; CL 72, 93 and 94 are written in | — |
| `docs/drift-qa` | 685444c | QA status cells and storage facts match the code on `main` and batch 9. No legal position is changed | — |

## Code fixes left for the owning workstream

Each is a feature to build, or larger than a drift fix. The test to write first is in the area's table.

| WS | Item | Table |
|---|---|---|
| WS3 | §2 common properties (`session_id`, `identity`, `has_quiz`, `cycle_day`, `theme`, `plan_tier`, `provisional`, `online`) never set; `app_opened` never sent (D1/D7/D30 retention and monthly actives depend on it); OTP and profile events; `system_gate_shown`; forced-logout `logged_out` reasons | analytics #3, #4, #6, #7, #10 |
| WS3 | P-Phone copy is marked placeholder: title, full DIS-10, log-in mode "Welcome back", offline line | copy #5 |
| WS7 | Signed-in quiz, reveal, plan and level events are never sent; `tracker_setup_started`; `notification_permission_prompted` fires with no OS prompt | analytics #5, #7, #11 |
| WS7 | Home level card has no loading or error state; direction-ac §3.1 asks for empty rings and a kept height | design B12 |
| WS7 | Stale "still to come" comment at `HomeScreen.tsx:6` (comment only) | product #37 |
| WS8 | Bills, goals and insights events; `share_card_created` | analytics #5, #7 |
| WS8 | Logout doesn't run a final sync or count stuck changes; `prepareSignOut()` exists but nothing calls it | engineering #10 |
| WS8 | Share from the reveal and from the monthly read; the money-type reveal opened in the app on first unlock; P-LevelUp after an emergency-fund deposit; the list of past monthly reads | product #21–#25 |
| WS9 | Sweep gaps: `marks` and `tier` are missing from no-score; copy-words doesn't check the glossary's "Not" words (`budget`, `Wrap`); `packages/ui` and the API error messages are not swept; the no-score allowlist still names `BridgeScene.tsx` | copy #18, qa A39 |

## Owner questions (batched, recommendation first)

Sent to the orchestrator. Recommendations are proposals, not decisions.

**Product and copy**

1. **OTP button:** "Get OTP" (PRD §5.2) or "Send code" (the app)? *Recommend "Send code"*: copy-style discourages jargon.
2. **Send-limit message:** PRD §5.2 says "You've asked for a few codes already. Try again in {n} minutes." / "Try again tomorrow."; auth-sessions.md says "Too many codes. Try again in N minutes." *Recommend the PRD wording* (kinder, and SH §4.2's). WS2 then distinguishes the daily limit.
3. **Help hours "9am–9pm":** copy-style §8 wants "9 am – 9 pm", but the PRD quotes "9am–9pm" and two existing tests assert it. *Recommend the copy-style form*, changing the PRD line and those two tests together (lane D did not edit them).
4. **Reminder times "9pm", "10pm and 8am":** they copy the consents §4.2 legal draft. *Recommend changing them at legal review*, not before.
5. **"budget" in three reveal next steps** (site wording) against the glossary's "plan". *Recommend the glossary.*
6. **"Wrap themes"** on P-Rewards against the glossary's "Your month". *Recommend "Themes for your month"* (it waits on Q4).
7. **"Home & bills" vs "Home & Bills":** *Recommend sentence case everywhere* (categories.md, the PRD, `insights/strings`).
8. **Share-card lines that praise spending** ("Salary day is treat day." and two more). *Recommend neutral facts.*
9. **copy-style's ban on "2 of 5":** *Recommend scoping it to progress toward a level.* "Step 2 of 5" and "3 of 5 buckets within plan" are the user's own counts.
10. **Unused rule "Monthly Roll (surprise buffer)":** *Recommend dropping it.* P-Plan explains the Roll.
11. **Four PRD quotes that the code reworded** without changing their meaning. *Recommend updating the PRD to the code.*
12. **Two name-error texts** while CL 69 is Proposed. *Recommend one text once CL 69 is confirmed.*
13. **"Get it on WhatsApp" (PRD, notifications.md) vs "Get the code on WhatsApp" (code, components.md).** *Recommend the code's wording.*
14. **P-HowCalc and P-Plan entry points:** only the reveal opens How-we-calculated, and only P-Level opens P-Plan. *Recommend fixing the docs*, and deciding whether You needs a "Your plan" row.
15. **P-Plus and P-PlusActive** are "built, hidden" in the docs but have no app screens. *Recommend the docs say "not built in the app; api only".*
16. **P-RootWarning** is not built and needs a device signal. *Recommend Play Integrity* (WS-3.md:428). That needs an ADR.

**Design**

17. **`overline`** in direction-ac §3.2 is not a token; the code uses `caption` in upper case. *Recommend a doc fix to direction-ac* (owner's page) rather than a new token.
18. **Streak strip:** direction-ac §3.8 says "square", but the code draws circles. *Recommend the doc say circles*, unless squares were meant.
19. **Home heading:** direction-ac §3.2 says the identity name; the code shows "You are {identity}". *Recommend the code.*
20. **AmountInput keypad size:** the code uses `amountL`, components.md says `amountM`. *Recommend the code.*
21. **ConfirmSheet:** the safe choice is the filled button, and Acknowledge, confirming and error states are not built. *Recommend documenting the code and listing the missing states as not built.*
22. **CoinPill offline and loading states** and the **Disclaimer link:** *Recommend a WS7/WS3 check, then mark them as not built.*

**Analytics**

23. **`screen_viewed.entry`** never sends `push` or `deep_link`. *Recommend the doc say "null for the first screen".*
24. **`text_parsed`** fires once per visit. *Recommend the doc say so.*
25. **Undefined bands and values** (`age_days`, `rate_band`, `entry_edited.fields`, `referral_screen_viewed.from`): *Recommend adding the code's values to events.md §3.1.*
26. **`was_offline_hours` band**, which blocks `sync_completed`: *Recommend `lt_1`, `1_5`, `6_23`, `24_plus`.*
27. **Server events:** the API sends none (no emitter), and the §6 aggregate tables aren't built. *Recommend WS6/WS2 schedule them with an ADR for the server client.*
28. **Generator types:** *Recommend that the events generator emit literal unions for enum properties*, so typecheck catches wrong values (this is how analytics #8 and #9 slipped through).

**QA, and legal (report only; lane D changed no legal position)**

29. **"On `main`" labels (OQ-1):** lane D wrote "Built on `ws9/batch-9` (not on `main`)" for cells true only on the batch branch. *Recommend keeping this until the merge*; it is reversible.
30. **MASVS upgrades to Met** (STORAGE-1, PRIVACY-2 and others) are WS9's call under the checklist's own rule.
31. **F2: the best streak is never shown** (dark-patterns pass). *Recommend a WS8 fix.*
32. **Legal C1:** PostHog gets more than the data map lists: health, family-health and term-cover flags, money identity, deficit, loan type, OS and app version.
33. **Legal C2:** PostHog's state is in plain MMKV; whether queued events sit there is unverified.
34. **Legal C3:** the app's Sentry sends no performance data. This settles the Apple draft's "Decide" row on the facts.
35. **Legal C5:** Sentry starts before sign-in (already release gate G-5).
36. **Legal C6:** the app never registers a push token today, but the store drafts say one is collected.
37. **Legal C7:** four tables with personal or pseudonymous data aren't named in the data map.
38. **Legal, analytics #18:** account deletion doesn't delete the user's PostHog data. *Recommend that WS2 build it before any build sets the PostHog key.*

## Proposed STATUS.md changes (for the orchestrator)

STATUS.md is the orchestrator's file; lane D doesn't edit it. Proposed:

- Add a "Doc and code drift (lane D, 2026-12-23)" line pointing to this file. It would say that no product-rule breach was found, list the ten branches above, and note that the owner questions were sent.
- Under known gaps for the closed beta, add:
  - the analytics gaps that block KPIs: `app_opened`, the common properties, and no server events;
  - the push token not being registered (C6);
  - the missing Share paths;
  - P-RootWarning.
- Record that `docs/qa` status cells now distinguish `main` from `ws9/batch-9` (OQ-1).
- **Contract change for the orchestrator** (`packages/contracts`): the `depositDate` description in `routes/goals.ts` still says "within the current cycle", but `ws6/deposit-late-allowance` (merged) accepts the 7 days after the cycle closes (CL 106 Q6). Proposed: open a `contract-change` issue. api.md rule 8 should mention the window too, once the contract text changes.
- **Deferred doc edit:** offline-sync.md line 285 (engineering row 12, stuck deposits only block their own goal and get one retry per launch). Lane D left it alone while `ws6/deposit-late-allowance` was open; that branch has now merged, so it can follow in a later lane D branch.
