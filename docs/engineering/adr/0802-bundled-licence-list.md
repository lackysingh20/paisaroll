# ADR 0802: Open-source licences: a list made from the build's source maps

- **Status:** Proposed (2026-12-20; needs sign-off)
- **Workstream:** WS8

**Decision:** The open-source licences on P-Legal (PRD §10.9) come from `apps/mobile/src/features/you/data/licences.json`, bundled with the app and committed. `scripts/licences.mjs` (no dependencies) writes it from an `expo export --source-maps` folder: every package with code in the Android or iOS JS bundle, plus the app's own dependencies (which covers native-only modules), with version, licence and the package's licence file. `licences:generate` exports and writes it; `build` (run by CI) exports with source maps and fails if the file is out of date. **Not chosen:** walking the whole dependency tree (557 packages, mostly build tools such as Metro and Babel, and platform-specific binaries that made the list differ between Linux and macOS); a licence-checker package (a new dependency). **Known gap:** native code that isn't an npm package (Hermes, the iOS and Android SDKs' own libraries) isn't listed, and 9 packages ship no licence file, so only their licence name shows.
