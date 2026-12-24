# ADR 0314: Certificate pinning with native configuration

- **Status:** Accepted by the owner, 2026-12-24 (conflict-log row 107). Built in `apps/mobile/plugins/with-cert-pinning.js`, for store builds only (`EXPO_PUBLIC_APP_ENV=prod`). **Not yet tried on a phone:** do "Before it ships" first.
- **Date:** 2026-12-23
- **Owner:** WS3

## Context

The master plan (plan §8) asks the app to pin CA keys, with backups. MASVS-NETWORK-2 is the one control on the [checklist](../../qa/masvs-l1-checklist.md) with nothing built. Pinning stops an attacker whose certificate comes from another CA, or from a CA the user was talked into installing.

- `api.paisaroll.com` will use a Google-managed certificate. Google issues these from its own CA (`pki.goog`) or from Let's Encrypt, may switch between them at renewal, and recommends allowing both "for best reliability" ([Google Cloud](https://docs.cloud.google.com/load-balancing/docs/ssl-certificates/google-managed-certs)).
- Google Trust Services tells developers never to hardcode its intermediates or roots ([FAQ](https://pki.goog/faq/)). Pinning goes against that advice, so the pins need a way out when the CAs change.
- A wrong pin set cuts every installed app off from the api. The update screen can't help, because it reads `/config` from the same api.
- [security.md](../security.md) §7 proposes pinning Google's keys only, held in place by a CAA record. That depends on DNS access, which is open (Q7).

## Decision

1. **Native configuration, no library.** One config plugin in `apps/mobile/plugins` writes Android's `<pin-set>` (network security config) and iOS's `NSPinnedDomains` with `NSPinnedCAIdentities`. No new dependency.
2. **Pin the roots of both CAs**, never a leaf or an intermediate. This changes security.md §7: the pins then hold whichever CA Google uses, with or without a CAA record.
3. **Android pins expire** 12 months after each store build, set by the plugin. After that date pinning is off and normal certificate checks still apply. iOS has no expiry.
4. **Only `api.paisaroll.com`**, and only in store builds. The end-to-end and local builds talk to other hosts.
5. **CAA** stays worth adding on `api.` and `admin.`, listing both CAs. It is no longer needed before pinning ships.

Pins (SHA-256 of the public key, computed on 2026-12-23 from the certificates on pki.goog and letsencrypt.org). Recomputed from the CAs' own files on 2026-12-24 when the plugin was built: all eight are the same.

| Root | Pin |
|---|---|
| GTS Root R1 | `hxqRlPTu1bMS/0DITB1SSu0vd4u/8l8TjPgfaAp63Gc=` |
| GTS Root R2 | `Vfd95BwDeSQo+NUYxVEEIlvkOlWY2SalKK1lPhzOx78=` |
| GTS Root R3 | `QXnt2YHvdHR3tJYmQIr0Paosp6t/nggsEGD4QJZ3Q0g=` |
| GTS Root R4 | `mEflZT5enoR1FuXLgYYGqnVEoZvmf9c2bVBpiOjYQ0c=` |
| ISRG Root X1 | `C5+lpZ7tcVwmwQIMcRtPbsQtWLABXhQzejna0wHFr8M=` |
| ISRG Root X2 | `diGVwiVYbubAI3RW4hB9xU8e/CH2GnkuvVFZE8zmgzI=` |
| ISRG Root YE | `sCkq5UWXjg+7mKu9lMhhYF5bGLsy7VI/UNW3tccdR7w=` |
| ISRG Root YR | `fk6IOKit1ild5647BH06ujSIq5XbCgqlbYl6ANhhi88=` |

YE and YR are Let's Encrypt's next roots and already sign its active intermediates ([Let's Encrypt](https://letsencrypt.org/certificates/)). A phone that trusts them directly may build a chain without X1 or X2, so all four are needed.

## Before it ships

- On an Android and an iOS build: the api answers with the right pins, and every call fails with a wrong one. This also proves that React Native's network code obeys the configuration on both platforms, which this ADR has not tested.
- The app shows its normal "can't connect" state when a pin fails.
- Someone owns a check of both CAs' root lists twice a year, and before each store release.

## Consequences

- A certificate from any other CA is refused, even if the phone trusts that CA.
- A certificate wrongly issued by Google or Let's Encrypt still passes. CAA is what narrows that.
- Leaving Google-managed certificates for another CA needs an app release first, and time for people to update. iPhones that never update would lose access.

## Alternatives considered

- **Google's roots only, with a CAA record (security.md §7 today).** Tighter, but it blocks on DNS, gives up the CA Google recommends keeping as a fallback, and an edited CAA record could cut off installed apps.
- **A pinning library** (for example `react-native-ssl-pinning`). A new dependency that replaces `fetch`, for what both platforms do in configuration.
- **Pinning the leaf or an intermediate.** Google-managed certificates rotate, and intermediates change without notice.
- **No pinning.** Loses the least if a CA changes, but plan §8 asks for pinning; dropping it is the owner's call.

## Sources

Master plan §8; security.md §7; [website-setup.md](../../infra/website-setup.md) §3; [Android network security configuration](https://developer.android.com/privacy-and-security/security-config); Apple `NSPinnedDomains` (behaviour from general knowledge, the page could not be read; *not verified*).
