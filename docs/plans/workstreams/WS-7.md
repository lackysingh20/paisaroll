# WS7: Mobile — onboarding → Home

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 2 | `ws7/mobile-onboarding` | `docs/plans/status/WS-7.md` | 0700–0799 |

## Goal

Build the first-run journey and Home: the intro, the 5-step quiz, the reveal with the ladder, the plan, the bridge and level screens, saving the plan, tracker setup, the guided first spend, and Home itself. The quiz and reveal work offline on the device's engine. You finish with gate G2: a clickable quiz → reveal → Home build that the business tests with 5 target users.

## Start

1. Branch from the new `main`: `git switch -c ws7/mobile-onboarding main`. Never use or merge the old `ws1`–`ws5` branches.
2. Start M1 now: it needs only WS1's engine and WS3's shell, both on `main`. Start M2 once contracts pass 2 is on `main` and WS3 has landed M2 steps 13–14 (outbox, config client, telemetry).

## Read first

1. Rules: `CLAUDE.md`, `apps/mobile/CLAUDE.md`, `apps/mobile/AGENTS.md` (read the versioned Expo SDK 58 docs, don't code from memory), `docs/plans/workstreams/README.md`.
2. Master plan §3 (product rules), §4 (journey stages 0–5, skip path, anti-repetition, navigation), §5 (all of it).
3. Product: `docs/product/prd-v1.md` §3, §4, §5.6, §6.2–§6.5, §14; `screens.md` §2–§4; `journeys.md` J1–J3, J7, J15, J20 and §2–§4; `copy-style.md`; `events.md` §3 and §4.2.
4. Design: `docs/design/research.md`, `components.md`, `motion-haptics.md` §6 (hero moments), `accessibility.md`, `art-direction.md` §6 (View Model contract) and §13 (until the art arrives).
5. Engineering: `docs/engineering/engine-spec.md` §2, §8–§10; `offline-sync.md` §1.
6. Compliance: `docs/compliance/consents.md` §4.2–§4.3, §9, §10; `dark-patterns-checklist.md`.

## You own (exclusive)

- `apps/mobile/src/features/{intro,quiz,reveal,plan,home,bridge,levelup}/**`.
- P-Setup, P-FirstSpend, P-NotifPrime and P-AnalyticsCard are yours (`screens.md` §4). Build them under `src/features/home/` unless the orchestrator assigns them a folder.
- The route files for your screens under `apps/mobile/src/app/`: replace the stub bodies of `(tabs)/index.tsx`, `(flows)/quiz.tsx` and `(flows)/reveal.tsx`, and add new route files for your screens. Keep route files thin: they render a feature screen.
- Your strings in per-feature i18n files (WS3's convention).
- `docs/engineering/adr/0700-…` to `0799-…`

**Not yours:**
- `_layout.tsx` files, the tab layout, route groups, `src/core/**` and the auth routes are WS3's. Ask WS3 in your status file's Requests.
- `packages/ui` is WS3's. Build a component that only your screens use inside your feature folder; ask WS3 to add shared ones (AmountInput, BottomSheet, ConfirmSheet, ListRow, Toast, Disclaimer, StepProgress) to `packages/ui`.
- P-Share and P-GoalEdit are WS8's; you navigate to them.
- `packages/contracts`, `packages/design-tokens`: `contract-change` request.

## Depends on

| From | What |
|---|---|
| WS1 | `assess()` on the device; the INR formatter and amount-to-words; parity with paisaroll.com |
| WS3 | M2 steps 13–14 (outbox; config client and telemetry); the consent-screen rework with the "I'm 18 or older" tick (`STATUS.md` WS3 follow-ups); landscape unlocked (CL 65); `deviceId` fixes |
| WS2 | `GET /me/moments`, `PUT /me/moments/{moment}`: one-time "seen" flags kept on the server (PRD §14.1 rule 5); yours are `analytics_card`, `reminders_prompt` and `reminders_prompt_retry` |
| WS6 | `PUT /profile/financial`, `GET /assessment`, `GET /plan/current`, `GET/PUT /tracker/profile`, `GET /tracker/summary`, `GET /insights/today`, `GET /streak`, `GET /coins`. Build against the generated client and mock responses until WS6's routes land |

Rulings: the success haptic is for the reveal and a level-up only (CL 66); the share card shows identity, tagline and next milestone only (CL 67); portrait and landscape (CL 65).

## M1: Intro, quiz and reveal (offline)

1. **P-Intro and P-Welcome** (PRD §4.2): 3 cards, shown once per install, skippable.
2. **Quiz** P-Quiz1–5 (PRD §4.3; plan §5.2):
   - Slider plus an editable amount box with the numeric keypad (D1); the track can be tapped (WCAG 2.5.7).
   - No pre-filled amounts. "Not sure" on every question is stored as unknown, never ₹0. Next stays disabled until there's an answer.
   - Back keeps answers. The draft stays on the device and resumes after the app is killed.
   - Under 18: "PaisaRoll is for people 18 and over." The draft is cleared (PRD §4.10 rule 12; J20).
   - **Do it later** starts the skip path (D2; J2).
3. **P-Reveal and P-HowCalc** (PRD §4.4–§4.5): staged real checks, at most 2 s, tap to skip, no fake progress bar; identity and ladder; the personal reason; plan bars with values printed; "What you might be missing"; 3 next steps with one highlighted; milestone and ETA; one success haptic; disclaimers; the provisional chip.
4. **Parity:** the plan §11 example shows The Grinder, ₹23,500 / ₹7,500 / ₹5,000 / ₹2,500 / ₹11,500 and about 7 months.
5. **Analytics before sign-up:** nothing goes to PostHog (events §3 rule 5). Anonymous step counters need an API route that contracts pass 2 doesn't have yet; leave a typed stub and ask.

## M2: Save, setup and Home

6. **Save my plan** → WS3's phone, OTP and consent screens → `saveFinancialProfile`. A known answer is never asked again (J1; WCAG 3.3.7).
7. **P-Setup** (PRD §6.3): salary only if unknown, salary date, today's balance; then P-GoalEdit (suggested) or Home. Edit mode from You.
8. **P-Home** (PRD §6.2): greeting, CoinPill with "+N pending", StreakChip, "what changed", the money card and its variants, the add bar (opens WS8's P-AddSheet and P-VoiceText), the bridge card, one contextual card at a time (journeys §4), the insight slot. Skip path: the no-quiz bridge and the persistent **Find your money level** card.
9. **P-FirstSpend** (PRD §6.4): works offline; celebrates the habit, not the spend.
10. **P-NotifPrime** (PRD §6.5; consents §4.2; notifications G13): records `reminders` before the OS dialog. **P-AnalyticsCard** (PRD §5.6; consents §4.3): equal-weight Allow and Not now.
11. **Bridge:** a `<BridgeScene>` abstraction with a static fallback per stage until the Rive art arrives (plan §5.8; art-direction §13). The API sends only the stage key; plank counts live in the renderer. Screen readers get words only ("You're The Grinder. Next: …").

## M3: Plan, level, level-up and G2

12. **P-Plan, P-PlanInputs, P-Level, P-LevelUp** (PRD §4.6–§4.9): saving inputs needs internet and shows "Here's what changed"; the level-up plays once per change; a level-down shows I08 once on Home, never a celebration.
13. **Checks on every screen:** Android emulator and iOS simulator; light and dark; portrait and landscape; 200% text; Reduce Motion (fades only); TalkBack and VoiceOver labels; amounts read in words. Screenshots in your status file.
14. **G2** (plan §5.8): a preview build of quiz → reveal → Home on Android, plus a short test script in `docs/qa/test-plans/` (ask WS9 or the orchestrator for write access if WS9 hasn't started). The business runs the 5-user test, including the "The High Roller" name check (D11). Fix what it finds.

## Tests

RNTL for every screen's states (loading, empty, error, offline, provisional; `screens.md` legend); unit tests for quiz validation, draft resume and the skip path; a test that no screen text, label or hint contains a numeric score, rank, level number or plank count (accessibility §15).

## Ask, don't guess

Proposed items to confirm with the owner before you build them as fixed behaviour:
- Quiz draft life (`quiz.draft_ttl_days` 30) and the age maximum (100) (PRD §14.2).
- The contextual card order (journeys §4) and the early insight pool (PRD §8.11 rule 2).
- P-NotifPrime's single retry after the first check-in (PRD §6.5).

## Done when

- `pnpm turbo run lint typecheck test --filter=@paisaroll/mobile` passes after your last change; paste the output.
- Screenshots for every screen: Android and iOS, light and dark, plus landscape and 200% text for P-Reveal and P-Home.
- G2 has run and its findings are fixed or listed with the owner's decision.
- The dark-patterns PR checklist is filled in for each UI PR. Your status file is current, and you've reported `STATUS: DONE`.
