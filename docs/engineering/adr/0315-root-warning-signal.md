# ADR 0315: Where the root warning's signal comes from

- **Status:** Proposed. Nothing is built or installed. The owner has settled the direction: Android only, from Play Integrity, with a design note first (conflict-log 107, C12 and C13). The library and the contract change below still need approval
- **Date:** 2026-12-24
- **Owner:** WS3

## Context

P-RootWarning warns, once per install, on a rooted or jailbroken phone (plan §8; PRD §12.1; screens.md §1). It never blocks. It isn't built.

**The copy exists** (PRD §12.1): "This phone's security settings have been changed, so your data may be less safe." with **Continue**. The layout is a BottomSheet with a Button (screens.md §1), and the event is `root_warning_shown` (events.md).

**The signal doesn't.** On `ws9/batch-9` at `2825eafd`:

| Needed | Today |
|---|---|
| The app asks the phone for a verdict | Nothing in `apps/mobile` requests a Play Integrity or App Attest token. The contract's `DeviceInfo.attestation` is always empty |
| The api can tell a rooted phone from other failures | `judge()` in `play-integrity.ts` returns `failed` for a rooted phone, an app not installed from Play and an old token alike |
| The app learns the result | No response carries it |
| Something for iOS | App Attest failing is not a sign of a jailbreak. An unsupported or offline phone fails too |

The missing token has a second effect. Referral rewards need a passing device (auth-sessions §3.3), so today every referral goes to the admin review queue. That stays until attestation is built (conflict-log 107, C13).

## Options

| Option | For | Against |
|---|---|---|
| **A. Play Integrity, through `@expo/app-integrity` 58.0.2 (MIT)** | Google judges the phone, not the app. The api already checks these tokens. The same token opens referral rewards | New dependency. Contract change. Android only. The verdict comes with sign-in, not at first launch as screens.md says |
| B. `expo-device` 58.0.5 (MIT), `isRootedExperimentalAsync()` | Works at first launch, offline, on both platforms. No api change | New dependency. Expo calls it experimental and "not completely reliable": some phones that aren't rooted have the file it looks for, so we would warn people wrongly |
| C. Drop the screen from V1 | No work | Changes the plan (§8) and PRD §12.1 |

## Decision (proposed)

Option A, which is what conflict-log 107 (C12) asks for.

1. Add `@expo/app-integrity`, and send its token at OTP verify in `DeviceInfo.attestation` (auth-sessions §3.1).
2. The api marks the phone as compromised only when Google returned a valid, fresh verdict for our app without `MEETS_DEVICE_INTEGRITY`. Anything else shows no warning.
3. **Contract change (orchestrator):** one optional boolean on the verify response.
4. The app shows the sheet once per install, after sign-in, on Android. iOS shows none.

## Consequences

- screens.md and PRD §12.1 change from "at bootstrap" to "after sign-in, Android".
- Play Integrity needs the Google Cloud project linked in the Play Console (owner), so neither the check nor the warning works before those accounts exist.
- It can't be tested on an emulator with a real verdict; it needs a phone and an internal Play build.
