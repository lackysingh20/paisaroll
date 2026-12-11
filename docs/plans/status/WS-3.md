# WS-3 status: Mobile foundation + design system

_Branch `ws3/mobile-m2` · worktree `../paisaroll-ws3-m2` · updated 2026-12-11_

## Milestone

**M1 Shell and design system: DONE.** Code, tests, and device checks on an Android emulator and an iOS simulator, in light and dark.
**M2 Platform plumbing: in progress.** Steps 11 (typed API client) and 12 (auth screens) are done. The review follow-ups and pass 2 items are done in code and tests (below); their device check runs once with steps 13–14, which add native modules. Steps 13–14 (encrypted outbox; remote config and telemetry) are in progress; step 15 (Storybook, G1) comes after.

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


## M2 review follow-ups and pass 2 (2026-12-11)

Commits `61f2753` (ui) and `c802190` (mobile) on `ws3/mobile-m2`, after merging `main` at `192e715`.

| # | Item | Where | Evidence |
|---|---|---|---|
| R1 | **Consent screen to consents.md §4.1 and PRD §5.4 (release blocker):** itemised notice (what we use and why, never asked for, where data goes, how long, your choices, questions or complaints), Terms and Privacy in the in-app browser, four ticks (18 or older, terms and privacy, account updates required; marketing optional; none pre-ticked; the reason shows while Continue is off) | `src/app/(auth)/consents.tsx`, `src/core/auth/strings/en.ts`, ADR 0305 | `sign-in.test.tsx`: 18+ gate, every notice row, both links open `openBrowserAsync` |
| R2 | Sign-up sends `ageConfirmed: true` and each consent's `documentVersion` (from `GET /config`, `consent.<type>.version`) and `locale`; `consents_required` and `age_confirmation_required` both show the consent screen | `src/core/auth`, `src/core/config` | `consents.test.ts`, `config.test.tsx`, new-user flow test |
| R3 | **Invite code (owner, 2026-12-10; ADR 0200 #3):** 8 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, any case. The field trims, upper-cases and keeps 8 (paste-safe, no native `maxLength`). A bad code shows a hint on leaving the field, is left out, and never blocks sign-up | `src/core/auth/referral.ts`, `consents.tsx` | `referral.test.ts` (look-alikes 0/O/1/I rejected); paste test fails without the cleaner (checked) |
| R4 | `deviceId` is a UUIDv7 (RFC 9562) in secure storage, this device only. Android `allowBackup: false`; a fresh install clears Keychain items an earlier install left behind | `src/core/ids.ts`, `src/core/api/device.ts`, `src/core/install.ts`, `app.json` | RFC 9562 test vector; `device.test.ts`, `install.test.ts` |
| R5 | `signOut` refreshes first, then sends the current refresh token; a forced sign-out (refresh 400/401/403) returns the user to the start; a 5xx keeps the session | `src/core/session`, `src/core/api/auth-fetch.ts` | `sign-out.test.tsx`, `useLeaveWhenSignedOut.test.tsx`, `auth-fetch.test.ts` (late 401, 403, 5xx) |
| R6 | Requests follow the caller's `request.signal` and time out after 15 s; network, timeout and abort are told apart, and only a network failure reads "You're offline" (copy-style §9.2) | `platform-fetch.ts`, `errors.ts` | `platform-fetch.test.ts`, `client.test.ts` |
| R7 | The Keychain is written before the memory cache | `token-store.ts` | A failed write or delete keeps the old cache |
| R8 | Pasted phone numbers (`+91 98765 43210`) and codes are cleaned before any length cap | `src/core/auth/phone.ts` | `phone.test.ts`, paste test |
| R9 | Errors are announced on iOS (`useAnnounce`; iOS has no live regions) | `packages/ui/src/useAnnounce.ts`, TextField, auth screens | `useAnnounce.test.tsx`, `TextField.test.tsx` |
| R10 | Landscape unlocked (CL 65): `orientation: default` | `app.json` | Device check pending (below) |
| R11 | Tests for the used-code back navigation (hardware back on the name step is consumed), a late 401 and `signOut` | `sign-in.test.tsx`, `auth-fetch.test.ts`, `sign-out.test.tsx` | Included above |
| R12 | `onError` and `tint.pressed` in use: Button `destructive` / `destructiveText`, IconButton `standard` / `tonal` / `filled` | `packages/ui` | `Button.test.tsx`, `IconButton.test.tsx`; components.md §0.5 W2, W13, W14 |
| R13 | Reviewed the orchestrator's `PUBLIC_ROUTES` edit (`7112e2b`) and `schema.d.ts`: match the contract; no change | `src/core/api` | Route sync test and the schema staleness check pass |

One existing test changed its input, not its intent: in `client.test.ts` "a missing connection" now throws `TransportError('network')` instead of a raw `TypeError`, because `platformFetch` now classifies transport failures; a raw `TypeError` maps to `unknown`.

### Commands run after the last change (2026-12-11)

```
$ pnpm turbo run lint typecheck test --filter=@paisaroll/mobile --filter=@paisaroll/ui --filter=@paisaroll/design-tokens --force
@paisaroll/design-tokens:test:  Tests  101 passed (101)
@paisaroll/ui:test:      Tests:       62 passed, 62 total
@paisaroll/mobile:test:  Tests:       117 passed, 117 total
 Tasks:    9 successful, 9 total
$ npx prettier --check apps/mobile packages/ui   →  All matched files use Prettier code style!
```

The act() warning seen earlier came from two un-awaited `fireEvent` calls (async in RNTL 14); fixed, and the run above has none.

### Device check: pending

`expo-web-browser` is a new native module, and steps 13–14 add more (SQLCipher, Sentry), so one native build after step 14 covers all of them: every changed screen on the Android emulator and the iOS simulator, light and dark, portrait and landscape, and `allowBackup="false"` in the merged manifest.

## Next

1. M2 step 13: encrypted offline outbox (expo-sqlite with SQLCipher, Drizzle) and MMKV preferences (`offline-sync.md`).
2. M2 step 14: config client (built), Sentry from launch with scrubbing, PostHog after the analytics consent, typed `track()`, push-token stub.
3. Tell the orchestrator when 13–14 are ready to merge (WS7's M2 waits on them), then the device check above, then step 15 (Storybook, G1).
4. When WS7 asks: promote AmountInput, StepProgress, Disclaimer, BottomSheet, ConfirmSheet and the provisional chip into `packages/ui`; review WS7's `app-shell.test.tsx` edit once it is on `main`.

## Blocked

- Nothing.

## Open questions

1. **Theme aliases and dark resolution** (brand-and-tokens.md §3.4): built and labelled PROPOSED, pending sign-off.
2. **Android "celebrate" haptic:** Plan §5.5 says "one success" on Android. `expo-haptics` can only do that through `notificationAsync`, which Expo says uses the older Vibrator API on Android. **Proposed:** keep it (one short success), or use `AndroidHaptics.Confirm`.
3. **Shell placeholder copy** (tab empty states, flow stubs) is PLACEHOLDER until `docs/product/copy-style.md` lands.
4. **Play Install Referrer format:** PROPOSED as `code={CODE}` (the code format itself is decided, R3).
5. **Legal pages:** consent links PROPOSED as `https://paisaroll.com/terms` and `/privacy`. consents.md §11 also asks for three links (withdraw, rights, Board) that have no URLs yet; the notice shows them as text.
6. **Button press:** a 0.97 scale while pressed with no transition, so it doesn't animate over 100ms as components.md §1 describes. **Proposed:** add the timed transition with the Storybook work in M2.
7. **Company and grievance officer** in the notice are placeholders until legal supplies them.
8. **Notice text vs version:** the notice text ships in the app, but its version comes from `GET /config`. A version bump without an app release would record a version whose text the user never saw. **Proposed:** serve the notice text with its version, or bump the version only with a release.

## Release gates

- **Sentry legal basis (owner, 2026-12-10):** Sentry runs from launch, scrubbed (no user ID before sign-in, internal ID only after; IP not stored; no name, number, amount or token). Legal confirms the basis before release.
- **Consent notice:** legal signs off the §4.1 notice text, the company name and the grievance officer.

## Owner decisions for M2 (2026-12-10)

- **Sentry:** from launch, scrubbed, as in Release gates.
- **PostHog:** the distinct ID is the user UUID, set only after analytics is allowed. No install ID and no PostHog identity before sign-up.
- **Order:** outbox (13) and config + telemetry (14) first, then Storybook (15).
- **Invite code:** 8 characters from ADR 0200's alphabet, case-insensitive; trim, upper-case, max 8; never block sign-up.

## Owner decisions for M2 (2026-12-06)

- **Sign-up order:** verify the OTP first, without consents. If the server answers that consents are required (a new user), show the consent screen and verify again with the same code, sending the consents and the referral code. Returning users never see the consent screen.
- **Consents:** `terms_privacy` and `account_updates` are required at sign-up; `marketing` is optional.
- **Referral code:** an optional field on the consent step, pre-filled from the invite link or the Play Install Referrer, and sent with verify.
- **Consent document version:** from `GET /config` (built, R2).

## Notes for the team

- **iOS builds need an Apple team** now that the app has the Associated Domains entitlement: `expo run:ios` refuses to build without one, even for the simulator. Until D14's Apple account exists, use the unsigned/ad-hoc simulator build in `apps/mobile/README.md`.

## Requests (contract-change)

1. ~~`pnpm-workspace.yaml` `@parcel/watcher` build~~: done on `main` (`allowBuilds`).
2. **`.prettierignore`:** add `apps/mobile/expo-env.d.ts` (written by `expo start`, git-ignored), so a local `pnpm format:check` stays clean.
3. ~~Review of `packages/design-tokens` v0~~: done in contracts pass 2.
4. ~~`consents_required` error~~: done in pass 2 (400).
5. **`GET /config`:** versions are done; still wanted: the document URLs (Terms, Privacy, and the withdraw, rights and Board links of consents.md §11), and the notice text with its version (open question 8).
6. **paisaroll.com `.well-known` files** (D17): `assetlinks.json` for `com.paisaroll.app` (App Links for `/r/*`) and `apple-app-site-association` with `applinks` and `webcredentials` for the app (Universal Links, and iOS one-time-code autofill from the domain-bound SMS line).
7. **SMS template:** the server's Android SMS must end with the app hash (`getAppHash()` in `modules/sms-retriever`; differs for debug, release and Play-signed builds). The iOS line is `@paisaroll.com #<code>`.
8. **screens.md route names and the invite field:** screens.md names the routes `/(auth)/consent` and `/(auth)/name` (built: `consents`, `profile`), and puts the invite code on P-Name (also PRD §5.10 #6), while PRD §5.4 and the owner put it on P-Consent. The app follows the owner; the docs need aligning.
9. **Follow-ups not built yet:** back on P-Consent should return to P-Welcome (WS7's route); the re-consent screen for a MAJOR notice bump; the force-update screen; certificate pinning; dark `error.strong` resolves to `error`, so the destructive pressed fill matches its rest fill in dark.
