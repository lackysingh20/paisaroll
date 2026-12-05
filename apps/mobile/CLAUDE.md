# apps/mobile: conventions

The PaisaRoll Android + iOS app, built on Expo SDK 58, React Native 0.88 and Expo Router.

**Owners**

| Workstream | Area |
|---|---|
| WS3 | Foundation, design system, auth |
| WS7 | Onboarding → Home |
| WS8 | Spends, Goals, Insights, Rewards, You |

@AGENTS.md

## Dependencies

- Add native-compatible packages with `npx expo install <pkg>`, run from `apps/mobile`, so versions match the SDK. Never use plain `pnpm add` for them.
- Any library not named in master plan §6 needs a one-line ADR first.

## Where code lives

| Kind of code | Location |
|---|---|
| Routes | `src/app` (Expo Router) |
| Feature code | `src/features/<feature>` |
| Shared app plumbing | `src/core` |
| Reusable UI | `@paisaroll/ui` |
| Colours, type, spacing, radii, motion | `@paisaroll/design-tokens` only. No hard-coded colours |
| Money logic | `@paisaroll/engine`. Never re-implement a formula in the app |

## Product rules

- Users never see a score, weight, threshold or numeric level (`CLAUDE.md` §6).
- Every string is externalised: English now, with a Hinglish voice, and ready for Hindi. Each feature keeps its own string file.

## Accessibility

- Meet WCAG 2.2 AA in light and dark themes.
- Touch targets are at least 48dp.
- Screen readers read amounts as words.
- Text scales to 200%.
- Respect Reduce Motion.

## Permissions

- Never request SMS, contacts or photo-library access.
- Ask for notification permission in context, at the first spend. Never at launch.

## Verification

Check every UI change on an Android emulator and an iOS simulator, in both themes, with screenshots (`CLAUDE.md` §7).
