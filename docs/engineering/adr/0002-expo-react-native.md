# ADR 0002: Expo and React Native for Android and iOS

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- Android and iOS are built together; Android launches in the stores first (D9).
- The quiz, plan and text parser must work offline on the phone using the same engine as the API (plan §6).
- The app needs rich motion (bridge, ladder, coins) and over-the-air fixes between store releases.
- App ID `com.paisaroll.app` on both stores (D20); Android 8+ and under 30 MB (SH §18.3).

## Decision

- **Expo SDK 58** with React Native 0.88 and React 19.3, New Architecture only; Expo Router with native tabs (plan §6). Routes live in `apps/mobile/src/app` (the scaffold on `main`).
- Development builds rather than Expo Go, because the app uses native modules (SQLCipher, Skia, Rive).
- Motion: Reanimated 4, react-native-skia 2, Rive (`@rive-app/react-native` 0.5, View Models) behind a `<BridgeScene>` abstraction with a static fallback, and Lottie 7 (plan §6, §8).
- Builds and releases with **EAS Build, Submit and Update**, triggered from GitHub Actions, with **fingerprint runtime versions** so an update only reaches binaries with matching native code (plan §6, §7; [infra/cicd](../../infra/cicd.md)).

## Consequences

- One TypeScript codebase; the engine package is tested once and used on both sides.
- Each SDK upgrade gets a soak test first: Hermes V1 once caused a memory regression with Reanimated (plan §6; research §1). Expo supports each SDK for about a year, so plan roughly one upgrade a year.
- Rive's React Native runtime is pre-1.0; the abstraction and fallback contain that risk (plan §8 risks).
- EAS costs grow with users: around 30k monthly users the Production plan (about $199 a month) beats Starter (plan §6).
- The size budget (< 30 MB) is checked in CI (plan §8 risks).

## Alternatives considered

| Option | Why not |
|---|---|
| Flutter 3.50 | Strong rendering, but the TypeScript engine would need a Dart rewrite or an embedded JS engine: two implementations to keep in sync (research §1) |
| Bare React Native without Expo | More native build maintenance; loses EAS Update and config plugins |
| Two native apps | Twice the work for a small team; no shared engine |

## Sources

Master plan §6 (Mobile, Motion, Builds rows), §7, §8; research §1; SH §18.3; D9, D20.
