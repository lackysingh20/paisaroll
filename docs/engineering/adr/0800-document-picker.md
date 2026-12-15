# ADR 0800: Statement upload: expo-document-picker and expo-file-system

- **Status:** Accepted (owner, 2026-12-15)
- **Workstream:** WS8

**Decision:** P-StmtUpload's **Choose PDF** (PRD §6.13) opens the system document picker through Expo's **`expo-document-picker`** (`~58.0.5`), limited to `application/pdf` and copying the file to the app's cache. The upload reads that copy with **`expo-file-system`**'s `File` (`~58.0.16`), which the app's fetch (Expo's WinterCG `fetch`) can send in a multipart form; React Native's `{ uri }` form parts are not supported by it. The cached copy is deleted after the upload ("we read it once, then delete the file"). Versions are the ones in Expo SDK 58's module list. Neither needs a photo-library or storage permission (product rule 8) or a config plugin. Both are native modules, so they need a new development build.
