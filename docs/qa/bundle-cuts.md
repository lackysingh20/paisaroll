# Three bundle cuts, looked at

Lane P, 2026-12-25. Day five named the three largest things in the app's JavaScript that could go. This is what happened to each. Measured on the exported release bundles (Hermes bytecode); nothing here was seen on a phone.

| Cut | Result |
|---|---|
| The licence texts | **Done:** 36 KB off Android and 37 KB off iOS |
| Sentry's attribute descriptions, 341 KB of source | **Not done:** no supported option leaves them out |
| `expo-symbols`, 80 KB of source and a 976 KB font | **Needs the owner:** the case is in [ADR 0317](../engineering/adr/0317-tab-icons-without-expo-symbols.md) |

## The licence texts

| | Before (batch-9) | After | Saved |
|---|--:|--:|--:|
| Android bundle, bytes | 7,357,504 | 7,321,056 | 36,448 |
| iOS bundle, bytes | 7,248,960 | 7,212,288 | 36,672 |

- **What changed:** the 88 packages repeat the same few licences, so `licences.mjs` now writes each paragraph once, and the screen joins them again. `licence-texts.test.ts` checks that every text comes out letter for letter as before.
- **Less than day five promised.** Its 141 KB was source text. Hermes already keeps identical strings once, so the real cost in the app was far smaller.
- **They were already loaded lazily.** The screen's file and its texts load when the screen opens, not at start ([start-time.md](start-time.md)). So this saves download and disk, not start time.
- **A separate file was left out:** it would save at most 37 KB more, the size of what is left, and reading one needs `expo-asset` as a direct dependency.

## Sentry's descriptions

- `@sentry/react-native`'s Metro options can leave out web replay and feedback (done on day three), and nothing else. The list is `@sentry/conventions`, which Sentry's own packages load; it is one file, with the descriptions beside the names the SDK uses.
- **The other way is a stand-in of our own** in `metro.config.js` with only the names. It isn't a supported option: a Sentry update could need a field that the stand-in lacks, and that would show as a missing crash report. Not built.

## `expo-symbols`: a correction

Day five said that our source doesn't use it. **It does:** the Android tab bar names its four icons with `md`, and expo-router draws those with `expo-symbols`. Removing the package without replacing the icons would crash the tab bar on Android. ADR 0317 proposes four small pictures instead.
