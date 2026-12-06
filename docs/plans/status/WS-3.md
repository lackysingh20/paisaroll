# WS-3 status: Mobile foundation + design system

_Branch `ws3/mobile-foundation` · worktree `../paisaroll-ws3` · updated 2026-12-06_

## Milestone

**M1 Shell and design system: DONE.** Code, tests, and device checks on an Android emulator and an iOS simulator, in light and dark.
**M2 Platform plumbing: in progress.** Steps 11 (typed API client) and 12 (auth screens) are done, including device checks on Android and iOS in both themes. Steps 13–15 (encrypted outbox, remote config and telemetry, Storybook) are not started.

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
| 10 | Device check on Android (API 36 emulator, Pixel 7) and iOS (iPhone 17 simulator, iOS 27.2): light, dark, full-screen flow, about 200% text | `apps/mobile/screenshots/m1/` | Screenshots below |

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
$ npx expo run:ios --device <iPhone 17>   →  › Build Succeeded · 0 error(s), and 1 warning(s); installed and opened
$ maestro test quiz.yaml / tab.yaml (4 runs)   →  every step COMPLETED; screenshots taken with simctl
```

### Screenshots: Android emulator (API 36)

| Light | Dark |
|---|---|
| ![Home light](../../../apps/mobile/screenshots/m1/android-light-home.png) | ![Home dark](../../../apps/mobile/screenshots/m1/android-dark-home.png) |
| ![Quiz stub light](../../../apps/mobile/screenshots/m1/android-light-quiz.png) | ![Quiz stub dark](../../../apps/mobile/screenshots/m1/android-dark-quiz.png) |
| ![Spends at 200% text](../../../apps/mobile/screenshots/m1/android-light-spends-200pct.png) | ![Goals dark](../../../apps/mobile/screenshots/m1/android-dark-goals.png) |

### Screenshots: iOS simulator (iPhone 17, iOS 27.2)

The tab bar is the system Liquid Glass bar, with SF Symbols that fill when selected. The flows are full-screen modals with no tab bar. Large text is the iOS `accessibility-large` size (about 194%, the closest to 200%).

| Light | Dark |
|---|---|
| ![Home light](../../../apps/mobile/screenshots/m1/ios-light-home.png) | ![Home dark](../../../apps/mobile/screenshots/m1/ios-dark-home.png) |
| ![Quiz stub light](../../../apps/mobile/screenshots/m1/ios-light-quiz.png) | ![Quiz stub dark](../../../apps/mobile/screenshots/m1/ios-dark-quiz.png) |
| ![Spends at large text](../../../apps/mobile/screenshots/m1/ios-light-spends-200pct.png) | ![Goals dark](../../../apps/mobile/screenshots/m1/ios-dark-goals.png) |

On iOS the simulator asks "Open in PaisaRoll?" before opening a `paisaroll://` link; Maestro (master plan §6) taps through it. Real users only see this when following a link from another app.

Found and fixed on the device: unselected Android tabs hid their labels (now `labelVisibilityMode="labeled"`), and a link-opened flow had no screen beneath it (now `unstable_settings.anchor = '(tabs)'`, with a test that fails without it).

## M2 so far (evidence)

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 11 | Typed API client: openapi-fetch + openapi-typescript types generated from `packages/contracts`, committed, with a staleness check; bearer tokens; **single-flight** refresh with rotation (reuse would revoke the session); sign-out when refresh is rejected; no sign-out when offline; tokens in expo-secure-store (this device only); install-scoped `deviceId` in MMKV; one `ApiError` shape; `platformFetch` for Expo's WinterCG fetch | `apps/mobile/src/core/api`, `scripts/check-api-schema.mjs` | 19 tests incl. 5 concurrent requests → 1 refresh (mutation-checked: removing single-flight fails it); `PUBLIC_ROUTES` checked against the contract; ADR 0303 |
| 12 | Auth screens: phone (+91, validation on leaving the field) → one OTP field (iOS `oneTimeCode`, Android SMS Retriever local module, resend countdown, WhatsApp after the 2nd resend, FLAG_SECURE) → consents for new users only (2 required, marketing optional, none pre-ticked; referral pre-filled from the invite link or Play Install Referrer) → name + optional email. Invite route `/r/{code}`; App Links / Universal Links configured for `paisaroll.com/r/` | `src/app/(auth)`, `src/app/r/[code].tsx`, `src/core/auth`, `src/core/session`, `modules/sms-retriever`, `packages/ui` TextField + Checkbox | Jest: new-user flow end to end (two verifies; consents and referral in the second), returning user (no consent screen), invalid number (nothing sent), wrong code (server message shown), WhatsApp after 2 resends, the first step can be closed, an unreadable Keychain means signed out; ADR 0304. **Device check below** |

### M2 step 12 device check

The API has only `/health` so far, so the device check ran against a throwaway local stand-in for the four auth endpoints (not committed), with `EXPO_PUBLIC_API_URL`. Maestro walked phone → code → consents → name → Home on the Android emulator (API 36) and the iOS simulator (iPhone 17, iOS 27.2), in light and dark. Every run reached the stand-in in the agreed order: `send` → `verify` (no consents, 422 `consents_required`) → `verify` with the same code, the two required consents and the referral code → `PATCH /me` → Home. On Android, hardware back on the name step keeps the user there.

The OTP and consent screenshots are blank on purpose: `expo-screen-capture` blocks capture on those screens (FLAG_SECURE on Android).

| | Phone | Code | Consents | Name |
|---|---|---|---|---|
| Android light | ![](../../../apps/mobile/screenshots/m2/android-light-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/android-light-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/android-light-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/android-light-4-profile.png) |
| Android dark | ![](../../../apps/mobile/screenshots/m2/android-dark-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/android-dark-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/android-dark-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/android-dark-4-profile.png) |
| iOS light | ![](../../../apps/mobile/screenshots/m2/ios-light-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/ios-light-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/ios-light-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/ios-light-4-profile.png) |
| iOS dark | ![](../../../apps/mobile/screenshots/m2/ios-dark-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/ios-dark-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/ios-dark-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/ios-dark-4-profile.png) |

Found and fixed on devices, each with a test that fails without the fix:
1. **Every API call failed on device:** the global fetch is Expo's WinterCG implementation, which rejects the `Request` objects openapi-fetch builds. The client now calls fetch with a URL and plain init (`platformFetch`).
2. **"Send code" needed two taps:** the first tap only closed the keyboard. `Screen` now passes taps through (`keyboardShouldPersistTaps="handled"`).
3. **The app could hang on launch** if the Keychain/Keystore can't be read (seen in an unsigned simulator build; real phones can hit it before first unlock). It now treats that as signed out.
4. **No way out of sign-in on iOS:** the first step now has Close. **No way back into a used code:** the name step has no back button, swipe or hardware back.


## Next

1. M2 step 13: encrypted offline outbox (expo-sqlite with SQLCipher, Drizzle) and MMKV preferences, after `offline-sync.md` lands (it isn't on `main` yet).
2. When `docs/design/components.md` and `brand-and-tokens.md` land on `main`: merge `main` and bring `components.md` in line with `packages/ui` (for example, the doc's `Money` is `AmountText` in code, per the brief).
3. M2 after that: encrypted outbox, remote config and telemetry, Storybook (G1).

## Blocked

- Nothing.

## Open questions

1. **Theme aliases and dark resolution** (brand-and-tokens.md §3.4): built and labelled PROPOSED, pending sign-off.
2. **Android "celebrate" haptic:** Plan §5.5 says "one success" on Android. `expo-haptics` can only do that through `notificationAsync`, which Expo says uses the older Vibrator API on Android. **Proposed:** keep it (one short success), or use `AndroidHaptics.Confirm`.
3. **Shell placeholder copy** (tab empty states, flow stubs) is PLACEHOLDER until `docs/product/copy-style.md` lands.
4. **Referral code format:** PROPOSED as 4–16 letters and digits, case-insensitive; Play Install Referrer as `code={CODE}`.
5. **Legal pages:** consent links PROPOSED as `https://paisaroll.com/terms` and `/privacy`.
6. **Button press:** a 0.97 scale while pressed with no transition, so it doesn't animate over 100ms as components.md §1 describes. **Proposed:** add the timed transition with the Storybook work in M2.

## Owner decisions for M2 (2026-12-06)

- **Sign-up order:** verify the OTP first, without consents. If the server answers that consents are required (a new user), show the consent screen and verify again with the same code, sending the consents and the referral code. Returning users never see the consent screen.
- **Consents:** `terms_privacy` and `account_updates` are required at sign-up; `marketing` is optional.
- **Referral code:** an optional field on the consent step, pre-filled from the invite link or the Play Install Referrer, and sent with verify.
- **Consent document version:** from `GET /config` (contract-change below); until then an app constant, `2026-12-01`, labelled PROPOSED.

## Notes for the team

- **iOS builds need an Apple team** now that the app has the Associated Domains entitlement: `expo run:ios` refuses to build without one, even for the simulator. Until D14's Apple account exists, use the unsigned/ad-hoc simulator build in `apps/mobile/README.md`.

## Requests (contract-change)

1. **`pnpm-workspace.yaml`:** `pnpm install` exits 1 (`ERR_PNPM_IGNORED_BUILDS`) because Jest 30 pulls in `@parcel/watcher`, whose build script pnpm 12 blocks. Proposed fix: run `pnpm approve-builds '!@parcel/watcher'` (deny; the prebuilt fallback works). Packages are installed; only the exit code fails.
2. **`.prettierignore`:** add `apps/mobile/expo-env.d.ts` (written by `expo start`, git-ignored), so a local `pnpm format:check` stays clean.
3. **Review of `packages/design-tokens` v0**, after which it becomes orchestrator-owned (brief).
4. **`POST /auth/otp/verify`:** document the error for a new user who sent no consents, for example `422` with code `consents_required`. The code must stay valid so the app can verify again with consents (owner decision above).
5. **`GET /config`:** add the current consent document versions and their URLs (Terms and Privacy, account updates, marketing), so legal can update a text without an app release.
6. **paisaroll.com `.well-known` files** (D17): `assetlinks.json` for `com.paisaroll.app` (App Links for `/r/*`) and `apple-app-site-association` with `applinks` and `webcredentials` for the app (Universal Links, and iOS one-time-code autofill from the domain-bound SMS line).
7. **SMS template:** the server's Android SMS must end with the app hash (`getAppHash()` in `modules/sms-retriever`; differs for debug, release and Play-signed builds). The iOS line is `@paisaroll.com #<code>`.
