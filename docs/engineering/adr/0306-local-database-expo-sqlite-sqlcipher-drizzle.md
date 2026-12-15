# ADR 0306: Local database: expo-sqlite with SQLCipher, and Drizzle

- **Status:** Accepted
- **Workstream:** WS3

**Decision:** The offline outbox (offline-sync.md §3) keeps each user's entries and queued events in an encrypted SQLite file, using **`expo-sqlite`** (`~58.0.18`, published 2026-11-17, an Expo module installed with `npx expo install`) with its config plugin's `useSQLCipher: true`. The file is `user-<id>.db`, and its 256-bit key is a random value in expo-secure-store (this device only). Queries and the schema use **`drizzle-orm`** (`0.45.4`, published 2026-10-08) through its expo-sqlite driver, and **`drizzle-kit`** (`0.31.11`, published 2026-09-21, dev only) generates the SQL migrations, which `scripts/inline-migrations.mjs` writes into the bundle. The brief (WS-3 M2 step 13) names both. Tests run the same SQL on Node's built-in `node:sqlite` through `apps/mobile/__mocks__/expo-sqlite.ts`, so no extra test dependency is needed.
