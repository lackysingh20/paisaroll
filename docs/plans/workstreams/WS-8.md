# WS8: Mobile — Spends, Goals, Insights, Rewards, You

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 2 | `ws8/mobile-features` | `docs/plans/status/WS-8.md` | 0800–0899 |

## Goal

Build every tab screen after Home: adding and syncing spends (manual, typed and voice), the Spends views, statements, bills, goals, insights, the weekly check-in, the monthly read and sharing, rewards (coins, streak freezes, badges, themes, referrals), and the You tab (profile, reminders, privacy, export, deletion, help, legal, the EMI calculator). Logging must take seconds and work offline (PRD §6.1).

## Start

1. Branch from the new `main`: `git switch -c ws8/mobile-features main`. Never use or merge the old `ws1`–`ws5` branches.
2. Start once contracts pass 2 is on `main`. M1 also needs WS3's encrypted outbox (WS3 M2 step 13); until it lands, build the screens against an in-memory fake of WS3's outbox interface.

## Read first

1. Rules: `CLAUDE.md`, `apps/mobile/CLAUDE.md`, `apps/mobile/AGENTS.md` (versioned Expo SDK 58 docs), `docs/plans/workstreams/README.md`.
2. Master plan §2.3, §3 (rows C–H and the product rules), §4, §5.
3. Product: `docs/product/prd-v1.md` §6–§11, §12.3, §14; `screens.md` §5–§10; `journeys.md` J4–J6, J8–J10, J12–J14, J16–J19; `categories.md`; `notifications.md` §1.3; `copy-style.md`; `events.md` §4.4–§4.8.
4. Design: `docs/design/research.md`, `components.md`, `motion-haptics.md`, `accessibility.md` (§4 amounts, §5 charts).
5. Engineering: `docs/engineering/offline-sync.md` (all of it), `engine-spec.md` §11–§13, §15–§16.
6. Compliance: `docs/compliance/consents.md` §4.4–§4.9, `retention.md` §7–§8, `dark-patterns-checklist.md`, `regulatory-boundaries.md`.

## You own (exclusive)

- `apps/mobile/src/features/{spends,voice,statements,bills,goals,insights,checkin,monthlyread,rewards,referrals,settings,help,emi}/**`, and P-Share (`screens.md` §7), which WS7's screens also open. Build it under `monthlyread/` unless the orchestrator assigns a folder.
- The route files for your screens under `apps/mobile/src/app/`: replace the stub bodies of `(tabs)/spends.tsx`, `(tabs)/goals.tsx`, `(tabs)/you.tsx`, `(flows)/check-in.tsx` and `(flows)/monthly-read.tsx`, and add route files for your other screens. Keep route files thin.
- Your strings in per-feature i18n files.
- `docs/engineering/adr/0800-…` to `0899-…`

**Not yours:** `_layout.tsx` files, route groups, `src/core/**` (API client, outbox, session, telemetry) and the auth routes are WS3's. `packages/ui` is WS3's: build components only your screens use in your feature folders and ask WS3 for shared ones (AmountInput, BottomSheet, ConfirmSheet, ListRow, Toast, Disclaimer, SegmentedControl, BarChart). P-Home, P-Setup and the plan screens are WS7's. Contracts and tokens: `contract-change` request.

## Depends on

| From | What |
|---|---|
| WS1 | The text parser (engine-spec §15; the `in DAY_WORDS` bug fix), tracker maths, `entryDateStatus`, `eating_out`, EMI and INR formatting |
| WS3 | Outbox and sync loop (offline-sync §3, §11), API client, config client, Sentry and PostHog wiring, notification-permission helper |
| WS2 | `GET /me/moments`, `PUT /me/moments/{moment}` for one-time "seen" flags (PRD §14.1 rule 5); yours are `parser_prompt`, `money_type_reveal`, `first_checkin`, `freeze_intro` and `invite_prompt` |
| WS6 | Every route below. Use the generated client and mock responses until WS6's routes land |

## M1: Spends and adding entries (offline-first)

1. **P-AddSheet, P-Entry** (PRD §6.7–§6.8): keypad first; the user's 5 most-used categories, then all 11 (CL 61); date within the current cycle or the cycle just closed for 7 days (CL 63); saves to the outbox with a toast within 400 ms and a light haptic. Income (with source) and investment use the same form; investment is Proposed (categories §8.4). **No spend today** only while today has no entries (CL 33; offline-sync §5.1).
2. **P-VoiceText** (PRD §6.9): on-device speech only (`en-IN`); the rules parser on the device (D7); edit before save; at most 10 items (Proposed). The first category correction shows the parser-improvement prompt once (consents §4.4) and posts `POST /parser/corrections` only after `parser_improvement` is granted.
3. **P-Spends, P-EntryList, P-CyclePicker, P-Balance** (PRD §6.6, §6.10–§6.12): "Waiting to sync" chips; rejected entries show **Fix** and **Delete**, never dropped silently (offline-sync §6); past cycles read-only.

## M2: Goals, bills, statements, tools

4. **Goals** (PRD §7): P-Goals, P-GoalDetail, P-GoalEdit (including the suggested emergency fund from WS7's setup), P-Deposit. Online only, with "Needs internet" offline. Milestone sheet without the success haptic (CL 66).
5. **Bills** (PRD §6.16–§6.17): **Mark paid** and the credit-card question (categories §8.5, Proposed); no "overdue" alarm wording.
6. **Statements** (PRD §6.13–§6.15): the system document picker only (no photo library, product rule 8); the password never stored or logged; the statement tick on every upload; the parser's error messages shown as given; P-StmtReview applies only ticked items.
7. **P-EMI** (PRD §11): fully on the device; the loan button stays hidden (C6).

## M3: Insights, check-in, monthly read and sharing

8. **P-Insights, P-Bucket, P-CategoryMap, P-DayMap, P-MoneyType, P-MoneyTypeReveal, P-Grade** (PRD §8.2–§8.8): labelled bars, no pies (plan §5.7); the heatmap legend in words; "Building your baseline" before the 4th salary day (CL 32); the no-plan state on the skip path.
9. **P-MonthlyRead** (PRD §8.9): 5 story cards, each only with enough data; the selected theme styles them; "Updated with late entries"; ends on next month's milestone.
10. **P-Share** (PRD §8.10; CL 67): identity, tagline and next milestone only, or the money type name from the money-type reveal; never amounts, salary, balance or grade details.
11. **P-CheckIn** (PRD §9.6): full screen; cards only with data.

## M4: Rewards and You

12. **Rewards** (PRD §9.2–§9.8): P-Rewards, P-CoinHistory, P-Themes, P-FreezeSheet, P-StreakSheet, P-BadgeSheet, P-Referral. Coins are never shown as rupees; affordable items say **Use**, others say how many coins are missing, with no urgency; a broken streak gets the fresh-start card with nothing to buy (PRD §9.5 rule 6).
13. **You** (PRD §10): P-You, P-ProfileEdit, P-PhoneChange, P-Reminders (`GET/PUT /notification-prefs`; the master switch is the `reminders` consent), P-Privacy (consents §4.8: every optional consent, statements shared, export, delete), P-Export, P-Delete (unsynced-entries warning, offline-sync §12; the 30-day wait, CL 62), P-Help (WhatsApp, call 9am–9pm, FAQ from `content`), P-Legal.
14. **Plus screens** (PRD §12.3): built and hidden while `plusEnabled` is false.

## Checks and tests

- RNTL for every screen's states (`screens.md` legend), including pending and rejected sync states.
- Every UI PR: Android emulator and iOS simulator screenshots in light and dark; landscape and 200% text for P-Spends, P-Entry, P-Insights and P-MonthlyRead (CL 65; accessibility §7).
- TalkBack and VoiceOver: amounts read in words; charts have a descriptive label (accessibility §4–§5).
- The dark-patterns PR checklist on every UI PR. Disclaimers DIS-8 to DIS-12 where `copy-style.md` §7 places them.
- Your screens feed gate G3 (accessibility §15), which WS9 runs.

## Ask, don't guess

Proposed items to confirm with the owner before treating them as fixed:
- Investment entries, refunds and the card-bill question (categories §8.3–§8.5).
- The 10-item limit per message and per-user phrase memory (PRD §6.9; categories §9.4).
- Voice on phones without on-device recognition (Q15): hide the mic until answered.
- Money-type renames ("Shopping Lover", "Payday Treater") and theme names (PRD §8.6; Q4).
- Paid bills resetting at the next due date (PRD §6.16).

## Done when

- `pnpm turbo run lint typecheck test --filter=@paisaroll/mobile` passes after your last change; paste the output.
- Screenshots for every screen in your status file (Android and iOS, light and dark).
- An offline add → reconnect → sync round trip works on both platforms against the local Compose stack.
- Your status file is current, and you've reported `STATUS: DONE`.
