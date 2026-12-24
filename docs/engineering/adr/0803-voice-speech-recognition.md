# ADR 0803: Speech recognition for the voice mic

- **Status:** Proposed. A design note only: nothing is built or installed (conflict-log 107, C14). Building it waits for this note's approval
- **Date:** 2026-12-24
- **Owner:** WS8

## Context

P-VoiceText's field has a mic (PRD §6.9). The rules are already decided:

- the phone's own speech recognition in `en-IN`; audio never leaves the phone; the mic permission is asked on the first tap (PRD §6.9; consents §2);
- the mic shows only where on-device recognition is available, and typed entry works everywhere (conflict-log 96);
- on-device, Android `en-IN` only in V1 (conflict-log 107, C14);
- mic denied: typing still works, with "Turn on the microphone in settings"; recogniser unavailable: the mic is hidden (PRD §6.9 errors).

Today the field is type-only. The app has no speech library.

## What the library must do

1. Tell, before showing the mic, whether **on-device** recognition for `en-IN` is available on this phone. If not, hide the mic.
2. Run recognition **on the device only**, never a network recogniser. If the platform can't promise that, don't show the mic.
3. Give partial and final text into the existing field, so the parser runs on it as on typed text.
4. Ask for the microphone permission only on the first tap; never ask for anything else (product rule 8: no SMS, contacts or photos).

## Options

| Option | For | Against |
|---|---|---|
| A. A maintained Expo speech-recognition module | Less code; config plugin for the permission string | New dependency. **To verify before install:** that it can require on-device recognition on Android and report whether an on-device `en-IN` model is present |
| B. A local Expo module over Android's `SpeechRecognizer` (on-device recogniser where the OS offers it), as `modules/sms-retriever` (ADR 0304) | We call exactly what rules 1–2 need; no third-party code | Kotlin to own and test; Android only, which is V1's scope anyway |

## Decision (proposed)

Choose A only if both checks above pass on Android 13+ phones with Google's on-device model; otherwise B. Android only in V1; iOS keeps typed entry. Either way the mic stays hidden unless rule 1 says on-device `en-IN` is there, so no audio can go to a server.

## Consequences

- A new native permission string (microphone) on Android, asked in context only.
- `store-policies.md` §8 and `consents.md` §2 already describe on-device speech; they don't change.
- iOS users and phones without an on-device model keep typing, which works the same.
