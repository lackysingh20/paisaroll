# Device matrix

Phones and OS versions PaisaRoll is tested on, and the performance results (WS9 brief item 9; [testing.md](../engineering/testing.md) §2.3). Targets: Android 8+ (API 26) and iOS 16.4+ ([architecture.md](../engineering/architecture.md)); cold start under 2 s on a mid-range Android; screens under 1 s; app under 30 MB.

## App size

The JS bundle (Hermes bytecode) plus assets, per platform, from `expo export`. CI checks it on every PR that touches the app (`apps/mobile` `build`, then `e2e/sweeps/bundle-size.mjs`). Budget: 10 MB a platform (**PROPOSED**, WS9). The native part changes only with a dependency, which needs an ADR; the store build's full size is checked by WS4's nightly job once it exists.

| Date | Commit | Android | iOS |
|---|---|---|---|
| 2026-12-17 | main 62b4be9 | 7.8 MB | 6.7 MB |

## Devices

Not chosen yet: mid- and low-end Android first. Filled in with the first emulator run (WS4's nightly job) and the store-build smoke run ([release-checklist.md](release-checklist.md) step 5).

## Cold start and screen times

Not measured yet: needs a release build on a device.
