# WS-3 status: Mobile foundation + design system

_Branch `ws3/mobile-foundation` · worktree `../paisaroll-ws3` · updated 2026-12-06_

## Milestone

**M1 Shell and design system: DONE_WITH_CONCERNS.** All code, tests and the Android device check are done. **The iOS simulator check is still open:** Xcode isn't installed on this Mac yet (it needs the owner's Apple ID).
**M2 Platform plumbing: not started.** It waits for contracts v0 on `main`.

## Done (with evidence)

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | App identity: `PaisaRoll` · `paisaroll` · scheme `paisaroll` · `com.paisaroll.app` (D20) on both platforms · `userInterfaceStyle: automatic` (D8) · portrait. Template code, Expo/React logos, `reset-project.js`, explore tab and web target removed; neutral token-coloured placeholder icon and splash, light and dark (D15) | `apps/mobile/app.json`, `assets/images/` | `npx expo config --type public` |
| 2 | Native tabs Home · Spends · Goals · You (SF Symbols on iOS, Material Symbols on Android, labels always shown). Full-screen flow stubs with no tab bar: `quiz`, `reveal`, `monthly-read`, `check-in`, anchored on the tabs so a link-opened flow closes back to Home | `src/app/(tabs)/`, `src/app/(flows)/` | `app-shell.test.tsx` (10 tests); Android screenshots |
| 3 | `@paisaroll/design-tokens` v0: the brief's exact values; the brand-and-tokens.md §3.4 aliases and dark resolution, labelled **PROPOSED** (owner: "Brief + proposed aliases"); WCAG 2.x contrast for 40 declared pairs × 2 themes; negative tests for violet on lavender (3.5:1) and white on `primary.light` (4.05:1) | `packages/design-tokens` | 92 Vitest tests |
| 4 | `ThemeProvider` follows the phone setting and updates live; `useTheme()`; navigation theme built from tokens; ESLint rejects hex / `rgb()` / `hsl()` / named colour literals in `apps/mobile` and `packages/ui` | `packages/ui/src/theme.tsx`, `src/core/theme/`, `packages/ui/eslint-no-color-literals.js` | `theme.test.tsx`, `navigationTheme.test.ts`; rule checked against a planted file (3/3 literals rejected) |
| 5 | Plus Jakarta Sans 400–800 embedded with the expo-font plugin (no Light or Thin); **₹ (U+20B9) present** with a real outline in every embedded weight, plus `tnum`, so Inter isn't needed; tabular figures on every amount style; font scaling never turned off | `app.json`, `packages/ui/src/fonts.ts` | fontTools check (below); ADR 0301; ₹ visible in the Android Home screenshot; 200% screenshot |
| 6 | `packages/ui`: Text, Button (primary / secondary / text; 48 min; pressed; 0.38 disabled), Card (default / outlined / hero), Screen, AmountText (engine `formatInr` + `amountToWords`), ChipGroup (single-select, radio semantics, check icon), EmptyState, Skeleton. `useReduceMotion()` reacts to live changes | `packages/ui/src` | 40 Jest/RNTL tests; mutation check: 5 planted bugs → 5 failures |
| 7 | Haptics map (Plan §5.5) on iOS and Android, with the global on/off stub `setHapticsEnabled` | `packages/ui/src/haptics.ts` | `haptics.test.ts` |
| 8 | i18n: i18next + react-i18next + expo-localization; per-feature namespaces with type-checked keys; Hindi-ready `Translation<T>`; the convention for WS7/WS8 is in `apps/mobile/README.md` "Strings" | `src/core/i18n`, `src/core/strings` | `i18n.test.ts`; ADR 0300 |
| 9 | jest-expo + RNTL 14, `lint` / `typecheck` / `test` scripts in all three packages; Prettier clean | package.json files | Commands below; ADR 0302 |
| 10 | Android device check (API 36 emulator, Pixel 7): light, dark, full-screen flow, 200% text | `apps/mobile/screenshots/m1/` | Screenshots below. **iOS: pending** |

### ₹ glyph check (2026-12-05)

```
$ uv run --with fonttools python check_glyph.py  (static files from @expo-google-fonts/plus-jakarta-sans 0.4.2)
PlusJakartaSans_400Regular.ttf   ps: PlusJakartaSans-Regular   ₹: True  Version 2.071
PlusJakartaSans_500Medium.ttf    ps: PlusJakartaSans-Medium    ₹: True
PlusJakartaSans_600SemiBold.ttf  ps: PlusJakartaSans-SemiBold  ₹: True
PlusJakartaSans_700Bold.ttf      ps: PlusJakartaSans-Bold      ₹: True
PlusJakartaSans_800ExtraBold.ttf ps: PlusJakartaSans-ExtraBold ₹: True
uni20B9: 2 contours, advance 681 · GSUB has tnum
```

### Commands run after the last change

```
$ pnpm turbo run lint typecheck test --filter=@paisaroll/mobile --filter=@paisaroll/ui --filter=@paisaroll/design-tokens
@paisaroll/design-tokens:test:  Tests  92 passed (92)
@paisaroll/ui:test:      Tests:       40 passed, 40 total
@paisaroll/mobile:test:  Tests:       17 passed, 17 total
 Tasks:    9 successful, 9 total
$ pnpm lint        →  Tasks: 4 successful, 4 total
$ pnpm typecheck   →  Tasks: 4 successful, 4 total
$ pnpm test        →  Tasks: 4 successful, 4 total
$ npx prettier --check packages/ui packages/design-tokens apps/mobile
  (clean except apps/mobile/expo-env.d.ts, which is generated and git-ignored; see Requests)
$ npx expo run:android   →  BUILD SUCCESSFUL in 12m 53s; installed on paisaroll_api36
```

### Screenshots (Android emulator, API 36)

| Light | Dark |
|---|---|
| ![Home light](../../../apps/mobile/screenshots/m1/android-light-home.png) | ![Home dark](../../../apps/mobile/screenshots/m1/android-dark-home.png) |
| ![Quiz stub light](../../../apps/mobile/screenshots/m1/android-light-quiz.png) | ![Quiz stub dark](../../../apps/mobile/screenshots/m1/android-dark-quiz.png) |
| ![Spends at 200% text](../../../apps/mobile/screenshots/m1/android-light-spends-200pct.png) | ![Goals dark](../../../apps/mobile/screenshots/m1/android-dark-goals.png) |

Found and fixed on the device: unselected Android tabs hid their labels (now `labelVisibilityMode="labeled"`), and a link-opened flow had no screen beneath it (now `unstable_settings.anchor = '(tabs)'`, with a test that fails without it).

## Next

1. iOS simulator check in light and dark once Xcode is installed (`npx expo run:ios`), with screenshots here.
2. When `docs/design/components.md` and `brand-and-tokens.md` land on `main`: merge `main` and bring `components.md` in line with `packages/ui` (for example, the doc's `Money` is `AmountText` in code, per the brief).
3. M2 after contracts v0: API client, auth screens, encrypted outbox, telemetry, Storybook (G1).

## Blocked

- iOS screenshots: Xcode not installed (owner is installing it from the App Store).

## Open questions

1. **Theme aliases and dark resolution** (brand-and-tokens.md §3.4): built and labelled PROPOSED, pending sign-off.
2. **Android "celebrate" haptic:** Plan §5.5 says "one success" on Android. `expo-haptics` can only do that through `notificationAsync`, which Expo says uses the older Vibrator API on Android. **Proposed:** keep it (one short success), or use `AndroidHaptics.Confirm`.
3. **Shell placeholder copy** (tab empty states, flow stubs) is PLACEHOLDER until `docs/product/copy-style.md` lands.
4. **Button press:** a 0.97 scale while pressed with no transition, so it doesn't animate over 100ms as components.md §1 describes. **Proposed:** add the timed transition with the Storybook work in M2.

## Requests (contract-change)

1. **`pnpm-workspace.yaml`:** `pnpm install` exits 1 (`ERR_PNPM_IGNORED_BUILDS`) because Jest 30 pulls in `@parcel/watcher`, whose build script pnpm 12 blocks. Proposed fix: run `pnpm approve-builds '!@parcel/watcher'` (deny; the prebuilt fallback works). Packages are installed; only the exit code fails.
2. **`.prettierignore`:** add `apps/mobile/expo-env.d.ts` (written by `expo start`, git-ignored), so a local `pnpm format:check` stays clean.
3. **Review of `packages/design-tokens` v0**, after which it becomes orchestrator-owned (brief).
