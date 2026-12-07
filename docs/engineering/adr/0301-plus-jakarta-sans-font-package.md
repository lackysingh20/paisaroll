# ADR 0301: Plus Jakarta Sans from @expo-google-fonts, embedded at build time

- **Status:** Accepted (owner, 2026-12-05)
- **Workstream:** WS3

**Decision:** The app takes the static Plus Jakarta Sans files (OFL, v2.071) for weights 400, 500, 600, 700 and 800 from `@expo-google-fonts/plus-jakarta-sans`, and embeds them with the `expo-font` config plugin, so they're there at launch with no async load. iOS addresses each weight by PostScript name (`PlusJakartaSans-Bold`); Android declares one `PlusJakartaSans` family with a face per weight (`fontDefinitions`); `fontFor()` in `@paisaroll/ui` hides the difference. No Light or Thin files are embedded. **₹ check (Plan §5.4):** U+20B9 is present with a real outline in every embedded weight, and the font has a `tnum` feature, so amounts use Plus Jakarta Sans and Inter isn't needed (checked with fontTools, 2026-12-05; see `docs/plans/status/WS-3.md`).
