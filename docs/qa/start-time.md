# App start: what loads before the first screen

Measured on 2026-12-24 (lane P, day four). The target is a cold start under 2 seconds on a mid-range Android phone ([architecture.md](../engineering/architecture.md) §8).

**In short:** a signed-out launch loaded 2,864 of the app's 3,243 modules, 12 MB of source, before it drew "Salary aayi.". PostHog was a tenth of that and runs only for members who allowed analytics, so it now loads when analytics starts. One Metro setting would cut the rest by more than half; it needs a run on real phones first ([below](#proposed-inlinerequires)).

## How it is measured

```bash
EXPO_PUBLIC_SENTRY_DSN=https://0123456789abcdef0123456789abcdef@localhost/1 \
  pnpm --filter @paisaroll/mobile start-time
```

It exports the Android release bundle as plain JavaScript and runs it in Node with stand-ins for the phone (`apps/mobile/scripts/start-time`), until the first screen with text is drawn. The dummy Sentry key makes crash reporting start, as it does in a store build. It counts each module the first time it runs, with its size and time.

**What it can't say:** how long a phone takes. Hermes runs compiled bytecode on a slower processor, and the phone's own start-up, fonts and images are left out. The counts and sizes are exact; use the times only to compare two versions. The real cold start is still to be measured on a device ([device-matrix.md](device-matrix.md)).

## The five biggest costs

Before the change, by size:

| | Modules | Source | Time in Node | Can it wait? |
|---|---|---|---|---|
| Sentry (5 packages) | 489 | 2,754 KB | 30 ms | No: crash reports start at launch (owner, 2026-12-10) |
| Reanimated and Worklets | 323 | 1,550 KB | 20 ms | Not without `inlineRequires`: `packages/ui` loads them with its index |
| Expo Router and Screens | 490 | 1,418 KB | 24 ms | No: it draws the first screen |
| React Native | 312 | 1,253 KB | 18 ms | No |
| **PostHog** and what it brings | 193 | 1,157 KB | 18 ms | **Yes, done** |

Our own code is 155 modules, 868 KB. Everything together takes about 195 ms to load in Node.

**Already loaded only when opened:** statement upload, the EMI calculator, the quiz, sign-in, rewards, Help and every other route. Storybook isn't in a release build at all.

**Left alone:** the gesture library (157 modules, 524 KB) loads because the tab bar draws all four tabs at launch and the Spends list can be swiped. Waiting would help only people with no entries yet.

## The change

| | Before | PostHog waits | with `inlineRequires` too (proposed) |
|---|---|---|---|
| Modules before the first screen | 2,864 | 2,671 | 1,164 |
| Their source | 12,088 KB | 10,931 KB | 4,531 KB |
| Loading them in Node, middle of 5 runs | 195 ms | 181 ms | 99 ms |

`startAnalytics` now loads PostHog itself. For a member who allowed analytics that happens just after the first draw; for everybody else, never. `analytics-loading.test.ts` fails if it goes back to loading at launch. The bundle is no smaller: the code is still in it.

## Proposed: `inlineRequires`

Metro can load each module when it is first used instead of when the file naming it loads. It is one setting in `metro.config.js`, on by default in React Native's own template and off in Expo's. It is on `proposal/inline-requires` and not merged, because it changes the order in which every module in the app runs. The bundle draws the same first screen here, but only the nightly runs on Android and iOS can show that nothing depended on the old order. The cost moves rather than disappears: a screen that needs a library loads it when it opens.
