# WS3: Mobile foundation + design system

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 1 | `ws3/mobile-foundation` | `docs/plans/status/WS-3.md` | 0300–0399 |

## Goal

Build the foundation that WS7 and WS8 build every screen on:
- the PaisaRoll app shell on Android and iOS (Expo SDK 58)
- the design system: tokens plus base components
- theming that follows the phone's light/dark setting
- i18n
- later: the auth screens, the typed API client, the encrypted offline outbox and the telemetry wiring

## Read first

1. Rules and guidance:
   - `CLAUDE.md`
   - `apps/mobile/CLAUDE.md` and `apps/mobile/AGENTS.md`. Expo changes every SDK, so read the **versioned SDK 58 docs** and don't code from memory.
   - `docs/plans/workstreams/README.md`
2. Master plan:
   - §4: journey and navigation
   - §5: the UI/UX system, all of §5.1–5.8
   - §6: the mobile stack rows
   - §3: product rules
3. `docs/design/research.md`. It holds the cited research behind every pattern; use it and don't invent UI.
4. These are being written now. Merge `main` when the orchestrator says they've landed:
   - `docs/design/{brand-and-tokens,components,motion-haptics,accessibility,art-direction}.md`
   - `docs/product/{screens,journeys,copy-style}.md`
   - `docs/engineering/{offline-sync,auth-sessions,security}.md`

   If `brand-and-tokens.md` differs from the values below, stop and ask. Don't pick one silently.

## You own (exclusive)

- **`apps/mobile/**`**, except the feature folders other workstreams own:

  | Folders under `src/features/` | Owner |
  |---|---|
  | `intro`, `quiz`, `reveal`, `plan`, `home`, `bridge`, `levelup` | WS7 |
  | `spends`, `voice`, `statements`, `bills`, `goals`, `insights`, `checkin`, `monthlyread`, `rewards`, `referrals`, `settings`, `help`, `emi` | WS8 |

  You own everything else in the app: app config, `src/app/_layout*`, the tab layout and route-group skeleton, `src/core/**`, i18n setup, auth routes, placeholder assets, and the mobile test, lint and typecheck setup.
- **`packages/ui/**`**.
- **`packages/design-tokens/**`**: v0 is delegated to you by the orchestrator. Once the orchestrator has reviewed v0, the package becomes orchestrator-owned, and later changes go through `contract-change`.
- **`docs/design/components.md`**: you keep it in sync with `packages/ui`, once it is on `main`.
- **`docs/engineering/adr/0300-…` to `0399-…`**.

## M1: Shell and design system (start now)

1. **App identity.** Set in `app.json`:

   | Field | Value |
   |---|---|
   | `name` | `PaisaRoll` |
   | `slug` | `paisaroll` |
   | `scheme` | `paisaroll` |
   | iOS `bundleIdentifier` and Android `package` | `com.paisaroll.app` (D20) |
   | `userInterfaceStyle` | `automatic` (D8) |
   | Orientation | Portrait |

   - Remove the Expo template code and assets you don't need: the explore tab, example components, `scripts/reset-project.js`, and the Expo and React logos. The template LICENSE is already removed.
   - Rewrite whatever you keep rather than keeping template files verbatim.
   - Use neutral placeholder icon and splash images until the commissioned art arrives (D15). Don't ship Expo's logo.
2. **Navigation.**
   - Expo Router native tabs, which use the system tab bar and Liquid Glass on iOS 26.
   - Four tabs, each a placeholder screen with an empty state:
     - Home (`index`)
     - Spends
     - Goals
     - You
   - Stub route groups for the full-screen flows that hide the tab bar: quiz, reveal, monthly read, check-in.
   - Icons: SF Symbols on iOS, Material Symbols on Android.
3. **`packages/design-tokens` v0.**
   - Typed light and dark tokens with the exact values below.
   - A contrast unit test for every declared foreground/background pair, using the WCAG 2.x formula. Required ratios: 4.5:1 for text, 3:1 for large text and UI.
   - Negative tests that document the two banned pairs:
     - Violet on lavender: 3.5:1.
     - White on `primary.light`: 4.05:1, banned for small text.
4. **Theming.**
   - `ThemeProvider` follows the phone's setting and updates live; `useTheme()` reads it.
   - The navigation theme is built from tokens.
   - No colour outside tokens, enforced by a lint rule or a test.
5. **Typography.**
   - Plus Jakarta Sans via expo-font. The package choice needs an ADR.
   - **Check that the ₹ glyph (U+20B9) renders in Plus Jakarta Sans** and record the result. If it doesn't, amounts use Inter (OFL licence).
   - `fontVariant: ['tabular-nums']` on every amount.
   - Font scaling stays on; layouts hold at 200%.
   - No Light or Thin weights.
6. **`packages/ui` base components, each with tests:**

   | Component | Requirements |
   |---|---|
   | `Text` | Follows the type scale |
   | `Button` | Primary, secondary and text styles; at least 48dp; pressed state; disabled at 0.38 opacity |
   | `Card` | — |
   | `Screen` | Safe area and scroll |
   | `AmountText` | Uses the engine's INR formatter, with the engine's amount-to-words as its accessibility label |
   | `Chip` | Single-select, e.g. Yes / No / Not sure |
   | `EmptyState` | — |
   | `Skeleton` | — |

   Respect Reduce Motion and react to live changes to the setting. `react-native-reanimated`'s hook only reads the setting at start.
7. **Haptics helper.** Implement the map in master plan §5.5:

   | Event | Haptic |
   |---|---|
   | Chip or segment change | Selection |
   | Spend saved | Light |
   | Error | Error |
   | Reveal or level-up | One success |

   Add a stub for the global haptics on/off setting.
8. **i18n.**
   - Every string is externalised: English, with the Hinglish voice in copy, and ready for Hindi.
   - The library choice needs an ADR.
   - Define the per-feature string-file convention WS7 and WS8 will follow.
9. **Tests and tooling.**
   - jest-expo and React Native Testing Library, both pre-approved.
   - A test per component, plus an app-shell render test.
   - `typecheck` (`tsc --noEmit`) and `lint` (the `eslint-config-expo` flat config) scripts, so root `pnpm lint`, `pnpm typecheck` and `pnpm test` pass for `apps/mobile`, `packages/ui` and `packages/design-tokens`.
   - Format your files with the root Prettier config.
10. **Device check.** Run it on an Android emulator and an iOS simulator, in light and dark themes. Put screenshots in your status file (`CLAUDE.md` §7).

## M2: Platform plumbing (after the orchestrator says contracts v0 is on `main`)

11. **Typed API client** generated from `packages/contracts` with openapi-typescript and openapi-fetch. Keep tokens in expo-secure-store and handle refresh-token rotation.
12. **Auth screens:**
    - Phone entry.
    - A single OTP field: Android SMS Retriever with the app hash; iOS `oneTimeCode` plus the domain-bound SMS line.
    - The two required consents.
    - Name, plus optional email.
    - Referral code, pre-filled from the link or the Play Install Referrer.
    - `FLAG_SECURE` on the OTP screens.
13. **Encrypted offline outbox** on expo-sqlite (SQLCipher) and Drizzle; MMKV for preferences.
14. **Remote-config client and telemetry:**
    - Sentry with PII scrubbing.
    - PostHog with no PII, and autocapture and replay off.
    - A stub for push-token registration.
15. **Storybook** (on-device) showing the components and static compositions of the six hero screens. This is gate G1, reviewed by the owner.

## Design tokens v0 (exact values)

### Light colours

| Token | Value |
|---|---|
| `bg` | #FBFBFB |
| `surface.cool` | #E8F9FF |
| `surface.blue` | #C4D9FF |
| `surface.lavender` | #C5BAFF |
| `tint` | #EEEAFF |
| `primary` | #5B45E0 |
| `primary.pressed` | #4B36C8 |
| `primary.light` | #7B66FF (decoration and large text only) |
| `onPrimary` | #FFFFFF |
| `ink` | #1B1640 |
| `text.2` | #45416B |
| `text.3` | #5A5785 |
| `muted` | #7D79AD (large text and non-text only) |
| `onDark.muted` | #C9C6E8 |
| `border.subtle` | #E4E1F2 |
| `success` | #0B7559 |
| `warning` | #8A5601 |
| `error` | #C93A30 |
| `error.strong` | #A3291F |

Pastels are surfaces only, and all text on a pastel is `ink`.

### Dark colours

| Token | Value |
|---|---|
| `bg` | #141218 |
| `surface` | #1D1B22 |
| `surface.raised` | #2B2930 |
| `ink` | #E6E0E9 |
| `text.2` | #CAC4D0 |
| `text.3` | #ABA5B5 |
| `primary` | #C5BAFF |
| `onPrimary` | #381E72 |
| `primary.pressed` | #B3A6FF |
| `border.subtle` | #49454F |
| `success` | #7CD591 |
| `warning` | #EEB154 |
| `error` | #F2B8B5 |

In dark mode the pastels become accents, not large fills. Never use pure white text.

### Contrast reference

| Pair | Ratio | Allowed |
|---|---|---|
| Ink on `bg` | 16.4:1 | Yes |
| White on `primary` | 6.2:1 | Yes |
| White on `primary.light` | 4.05:1 | No, for small text |
| Violet on lavender | 3.5:1 | No |

### Type scale

Plus Jakarta Sans. Sizes are font size / line height.

| Style | Size | Weight |
|---|---|---|
| `display` | 34/41 | 800 |
| `title1` | 28/34 | 700 |
| `title2` | 22/28 | 700 |
| `title3` | 20/25 | 600 |
| `headline` | 17/22 | 600 |
| `body` | 16/24 | 400 |
| `callout` | 15/20 | 500 |
| `subhead` | 14/20 | 500 |
| `footnote` | 13/18 | 400 |
| `caption` | 12/16 | 500 |
| `amountXL` | 40/48 | 800 |
| `amountL` | 28/34 | 700 |
| `amountM` | 20/26 | 700 |

### Layout, elevation and motion

| Group | Values |
|---|---|
| Spacing | 0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 |
| Radii | xs 6 · sm 8 · md 12 · lg 16 · xl 24 · pill 999 |
| Touch target | Minimum 48 |
| Disabled opacity | 0.38 |
| Elevation | level1 `0 1 2 rgba(27,22,64,0.06)` · level2 `0 4 12 rgba(27,22,64,0.08)` · level3 `0 8 24 rgba(27,22,64,0.12)` |
| Durations (ms) | micro 100 · short 200 · medium 300 · long 450 · xlong 700 · hero 1000 |
| Easing | standard `(0.2,0,0,1)` · emphasizedDecelerate `(0.05,0.7,0.1,1)` · emphasizedAccelerate `(0.3,0,0.8,0.15)`. Never linear |

## Rules you'll hit often

- **No numbers that judge.** Never show a score, weight, threshold, rank or numeric level. No leaderboards, comparisons, shame or false urgency. The dark-patterns checklist applies to every UI PR.
- **Materials and charts.** No glass behind numbers. No pie charts. Never use pastel colour alone to separate chart series.
- **Permissions.** Never request SMS, contacts or photo-library access. Ask for notification permission at the first spend, not at launch.

## Done when

- M1 checks pass. Paste the output of:

  ```bash
  pnpm turbo run lint typecheck test --filter=@paisaroll/mobile --filter=@paisaroll/ui --filter=@paisaroll/design-tokens
  ```
- Screenshots in light and dark, on Android and iOS, are in your status file.
- Your status file is current, and you've reported `STATUS: DONE`.
