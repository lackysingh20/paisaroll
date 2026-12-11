# PaisaRoll app (Android + iOS)

Expo SDK 58 · React Native 0.88 · Expo Router native tabs. Conventions are in [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md).

## Run it

The app embeds fonts and native modules, so it runs in a **development build**, not Expo Go.

```bash
pnpm install                                # from the repo root
cd apps/mobile
npx expo run:android                        # Android emulator or device (JDK 17, Android SDK)
npx expo run:ios                            # iOS simulator (Xcode)
pnpm lint && pnpm typecheck && pnpm test    # eslint . · tsc --noEmit · jest
```

`android/` and `ios/` are generated (Continuous Native Generation) and git-ignored. Change native behaviour in `app.json` or a config plugin, never by hand.

**iOS without an Apple team.** The app has the Associated Domains entitlement (invite links and one-time-code autofill), so `expo run:ios` asks for a signing team even for the simulator. Until the Apple account exists (D14), build for the simulator with ad-hoc signing ("Sign to Run Locally"). Don't turn signing off completely: without a signature the Keychain is unavailable and sign-in can't store tokens.

```bash
npx expo prebuild -p ios
cd ios && xcodebuild -workspace PaisaRoll.xcworkspace -scheme PaisaRoll -configuration Debug \
  -sdk iphonesimulator -destination 'name=iPhone 17' \
  CODE_SIGN_IDENTITY=- CODE_SIGNING_REQUIRED=NO CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= build
xcrun simctl install booted ~/Library/Developer/Xcode/DerivedData/PaisaRoll-*/Build/Products/Debug-iphonesimulator/PaisaRoll.app
```

Then start Metro (`npx expo start`) and open the app. Associated domains don't work in an ad-hoc build; everything else does.

**Pointing at a local API.** Set `EXPO_PUBLIC_API_URL` when starting Metro, e.g. `http://10.0.2.2:4010` on the Android emulator or `http://localhost:4010` on the iOS simulator.

## Layout

| Path | What lives there | Owner |
|---|---|---|
| `src/app/_layout.tsx` | Root stack, theme providers, status bar | WS3 |
| `src/app/(tabs)/` | Home (`index`), Spends, Goals, You on the system tab bar | WS3 shell; screens WS7/WS8 |
| `src/app/(flows)/` | Full-screen flows with no tab bar: `quiz`, `reveal`, `monthly-read`, `check-in` | WS3 stubs; WS7 |
| `src/core/` | App plumbing: i18n, shell strings, navigation theme, placeholders | WS3 |
| `src/features/<feature>/` | Feature code and strings | WS7 / WS8 |
| `@paisaroll/ui` | Text, AmountText, Button, Card, Screen, ChipGroup, EmptyState, Skeleton, `haptic()`, `useReduceMotion()`, `ThemeProvider`/`useTheme()` | WS3 |
| `@paisaroll/design-tokens` | Every colour, type style, spacing, radius, elevation and motion value | Orchestrator (v0 by WS3) |

A flow with several steps can become a folder (for example `(flows)/quiz/_layout.tsx` with a stack inside).

## Theme and colour

- `ThemeProvider` (from `@paisaroll/ui`, mounted in the root layout) follows the phone's light/dark setting and updates live. Read it with `useTheme()`: `const { colors, scheme } = useTheme()`.
- Use colour **names** (`colors.ink`, `colors['surface.cool']`), never literals. ESLint rejects hex, `rgb()`/`hsl()` and named colours in the app and in `packages/ui`. Each name resolves per theme (brand-and-tokens.md §3.4).
- Text on `surface.blue` or `surface.lavender` is `ink` (or `text.2`). Only the foreground/background pairs declared in `packages/design-tokens/src/pairs.ts` are contrast-tested; to use a new pair, add it there (orchestrator review).
- Amounts always go through `<AmountText paise={…} />`: the engine's formatter, tabular figures, read aloud in words.

## Strings

Every user-facing string lives in a string table. English (with the Hinglish voice) ships in V1; Hindi is added later as a second table with the same keys.

Each feature owns one namespace, in its own folder:

```
src/features/spends/strings/
  en.ts        export const spendsEn = { empty: { title: 'No spends yet' } } as const;
  index.ts     registers the namespace and types its keys (below)
```

```ts
// src/features/spends/strings/index.ts
import { registerStrings } from '@/core/i18n';
import { spendsEn } from './en';

export const SPENDS = 'spends';
registerStrings(SPENDS, { en: spendsEn }); // later: { en: spendsEn, hi: spendsHi }

declare module 'i18next' {
  interface ResourceNamespaceMap {
    spends: typeof spendsEn;
  }
}
```

```tsx
// in a screen
import { useTranslation } from 'react-i18next';
import { SPENDS } from '@/features/spends/strings';

const { t } = useTranslation(SPENDS);
t('empty.title'); // keys are type-checked
```

Rules:
- Namespace = feature folder name. Keys are nested by screen or component, in camelCase.
- Interpolate with `{{name}}`. Never build sentences by joining strings, and never put an amount in a string: render it with `AmountText`.
- A Hindi table is typed `Translation<typeof spendsEn>`, so a missing key fails `tsc`.
- Copy follows `docs/product/copy-style.md`. Shell placeholder copy is in `src/core/strings/en.ts`.

## Haptics and motion

- Call `haptic('selection' | 'spendSaved' | 'error' | 'celebrate')` from `@paisaroll/ui`; never import `expo-haptics` directly. It respects the in-app haptics setting: the You screen's switch calls `setHapticsEnabled` from `@/core/prefs`, which saves it on the phone and applies it at once.
- Check `useReduceMotion()` before animating; it updates live. Under Reduce Motion, swap movement for a fade or nothing.
- Durations and easings come from `@paisaroll/design-tokens` (`durations`, `easings`). Never linear.

## Entries, sync and telemetry

- **Entries** (`docs/engineering/offline-sync.md`): `useOutbox()` from `@/core/outbox` gives the signed-in user's outbox, or `null` while signed out or still opening. Writes (`createEntry`, `updateEntry`, `deleteEntry`, `markNoSpend`) save on the phone at once and sync on their own; never wait for the network to show a change. Read with `listEntries` / `getEntry` and re-read on `subscribe`. `status()` counts pending, rejected and stuck changes; each entry has its own `syncState`. Coins and streaks come from `snapshot('coins' | 'streak')`, the server's last answer. How unsynced values look is in offline-sync §10.
- **Sign-out:** before a voluntary sign-out, `await outbox.prepareSignOut()`. If it returns more than 0, warn that those changes are not saved yet (offline-sync §12); signing out then deletes this phone's copy.
- **Screen tests** can provide a fake: `<OutboxContext value={fake}>`.
- **Analytics:** `track('entry_added', { … })` from `@/core/telemetry`, only with events and properties in `docs/product/events.md` (the type checks both). Amounts go as bands, never numbers; a property that could be personal data throws in development. Nothing is sent until the user allows analytics (`useTelemetry().setAnalyticsAllowed`, from the analytics card or P-Privacy). Set screen and plan state with `setCommonProperties`. After changing events.md, run `pnpm --filter @paisaroll/mobile events:generate`.
- **Before sign-up**, count quiz steps with `useTelemetry().countStep('quiz_started')`: a name and a date, nothing else.
- **Crash reports** need nothing from features: they start at launch and are scrubbed. Never put personal data in an error message anyway.
