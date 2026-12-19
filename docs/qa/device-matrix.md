# Device matrix

Phones and OS versions PaisaRoll is tested on, and the performance results (WS9 brief item 9; [testing.md](../engineering/testing.md) §2.3). Targets: Android 8+ (API 26) and iOS 16.4+ ([architecture.md](../engineering/architecture.md)); cold start under 2 s on a mid-range Android; screens under 1 s; app under 30 MB.

## App size

The JS bundle (Hermes bytecode) plus assets, per platform, from `expo export`. CI checks it on every PR that touches the app (`apps/mobile` `build`, then `e2e/sweeps/bundle-size.mjs`). Budget: 10 MB a platform (**PROPOSED**, WS9). The native part changes only with a dependency, which needs an ADR; the store build's full size is checked by WS4's nightly job once it exists.

| Date | Commit | Android | iOS |
|---|---|---|---|
| 2026-12-17 | main 62b4be9 | 7.8 MB | 6.7 MB |

## Devices

Not chosen yet: mid- and low-end Android first. Filled in with the first emulator run (WS4's nightly job) and the store-build smoke run ([release-checklist.md](release-checklist.md) step 5).

### The release APK

The Android nightly (`e2e-nightly.yml`, step "Performance figures") reports the release APK's size and its largest entries. That APK holds one ABI (x86_64, for the emulator), so it is near what one phone gets from a store split; the store's own figure comes from WS4's store build.

| Date | Run | APK, x86_64 only | Largest entries (compressed bytes in the APK) |
|---|---|---|---|
| 2026-12-19 | 50445125105 (main 9c35ff6 + this step) | 45 MB (47,483,318 bytes) | libreactnative.so 7.3 MB, JS bundle 5.8 MB, libcrypto.so 5.3 MB (SQLCipher's OpenSSL, ADR 0306), classes.dex 3.6 MB, libhermesvm.so 2.8 MB, libavif_android.so 1.9 MB (expo-image), libexpo-sqlite.so 1.8 MB, libreanimated.so 1.7 MB |

**Over the 30 MB budget** if the budget means the installed app. testing.md doesn't say whether 30 MB is the Play download size (compressed, what the store listing shows) or the installed size; native libraries are stored uncompressed in the APK, so the two differ a lot. Open question Q28, with a proposal.

## Cold start and screen times

### Emulator (report only)

The Android nightly launches the app 6 times after the flows, killing it first each time (`am start -W -S`), and drops the first launch. The figure is the activity's first frame, before the JS draws Home, on an x86_64 emulator on a shared runner: not the mid-range phone the 2 s budget is for, so it doesn't pass or fail anything.

| Date | Run | Median to first frame | Launches |
|---|---|---|---|
| 2026-12-19 | 50442227566 | 1,450 ms | 1450, 1421, 1595, 1457, 1383 ms |
| 2026-12-19 | 50445125105 | 1,435 ms | 1414, 1556, 1616, 1429, 1435 ms |

### Devices

Not measured yet: needs a release build on a mid-range phone, and screen times need a JS-side mark (Home drawn), which the app doesn't record yet.
