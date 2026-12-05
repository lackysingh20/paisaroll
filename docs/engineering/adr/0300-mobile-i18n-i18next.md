# ADR 0300: Mobile i18n with i18next

- **Status:** Accepted (owner, 2026-12-05)
- **Workstream:** WS3

**Decision:** The app externalises every string with `i18next` 27 and `react-i18next` 18, and reads the phone's language with `expo-localization` (an Expo module). Each feature owns one namespace: it registers its tables with `registerStrings()` from its own `strings/index.ts` and types its keys by augmenting i18next's `ResourceNamespaceMap`, so `t()` keys are checked by `tsc` and no shared registry file is needed. English (with the Hinglish voice) ships in V1; Hindi is added later as `hi` tables typed `Translation<typeof en>` (Plan D10). Alternatives considered: Lingui (adds a Babel macro and an extract step) and a hand-written `t()` (we would own plural and Hindi rules).
