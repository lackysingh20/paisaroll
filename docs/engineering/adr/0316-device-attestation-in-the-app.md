# ADR 0316: Device attestation in the app (Play Integrity and App Attest)

- **Status:** Proposed. A design note only: nothing is built or installed (conflict-log 107, C13). Referrals stay held for manual review until this is built and the owner's Google Play and Apple developer accounts exist
- **Date:** 2026-12-24
- **Owner:** WS3 (app), WS2 (api, already built)

## Context

The api checks attestation tokens already: `apps/api/src/modules/devices/play-integrity.ts` and `app-attest.ts`, wired through the contract's optional `DeviceInfo.attestation` (`provider`, `token`; `packages/contracts/src/routes/auth.ts`). auth-sessions.md §3 says what is checked and what a result changes (§3.3).

The app never sends a token. So every device counts as "unverified": sign-in still works, but no referral is ever eligible, and each one goes to the admin review queue (auth-sessions §3.3; lane B OQ-B13). The root warning (ADR 0315, C12) waits on the same Android token.

## What the app needs

| Platform | When | What | Server side |
|---|---|---|---|
| Android | OTP verify, referral claim | A Play Integrity **standard** token: warm up once (`prepareIntegrityToken`), then request a token with `requestHash` = SHA-256 of the action, as auth-sessions §3.1 specifies | Built (`play-integrity.ts`) |
| iOS | First sign-in, then OTP verify on a new device and referral claim | Generate an App Attest key, attest it over a server challenge, then send assertions over fresh challenges (auth-sessions §3.2) | Built (`app-attest.ts`). The `devices` row has no columns for the key yet (auth-sessions §13) |
| Both | Any failure, simulator, unsupported phone, offline | Send nothing. The device stays "unverified" and sign-in is never blocked (auth-sessions §3.2, §3.3) | Built |

## Options for the app side

| Option | For | Against |
|---|---|---|
| **A. One Expo module for both, if it covers both** (ADR 0315 names `@expo/app-integrity` for Android) | One dependency; Expo-maintained; the same token serves the root warning (0315) | New dependency. **To verify before install:** that its iOS side exposes App Attest key generation, attestation and assertions over our own challenge, and that its Android side offers standard requests with a `requestHash` |
| B. A local Expo module per platform, as `modules/sms-retriever` (ADR 0304) | No third-party code; we choose exactly the calls auth-sessions §3 needs | About 150–250 lines of Kotlin and Swift to own and test; native build changes |
| C. Android only for V1 | Smallest; matches the root-warning decision (Android only, C12) | iOS referrals stay held for manual review |

## Decision (proposed)

1. **Android first**, through the library ADR 0315 picks, so the root warning and the referral check share one token. Requested at OTP verify and at referral claim, never per API call (the daily quota, auth-sessions §3.1).
2. **iOS:** option A if the check above passes; otherwise option B. Until then iOS devices stay "unverified".
3. **Contract:** none for the token, because `DeviceInfo.attestation` exists. The `devices` columns for the App Attest key (auth-sessions §13) and 0315's verify-response flag are orchestrator changes.
4. **Accounts the owner must create first:** a Google Play Console app linked to a Google Cloud project with the Play Integrity API on, and an Apple developer team with the App Attest capability. No build can get a real verdict without them.
5. **Tests:** the app's token call sits behind an interface with a test fake, the way the api's attestation adapter has a test adapter that refuses staging and prod (architecture §5).

## Consequences

- Until this ships, referral rewards are decided by staff in the admin review queue, and no rooted-phone warning is shown.
- Each sign-in and referral claim costs one token request; well within the default quota at launch (auth-sessions §3.1).
- Nothing here changes who can sign in: a failed or missing check never blocks.
