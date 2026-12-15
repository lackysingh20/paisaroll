# ADR 0307: Connection events: expo-network

- **Status:** Accepted
- **Workstream:** WS3

**Decision:** The sync scheduler runs a sync when the connection comes back (offline-sync.md §11), using **`expo-network`** (`~58.0.6`, published 2026-11-26, an Expo module installed with `npx expo install`) and its `addNetworkStateListener`. It is Expo's own module for this, so it needs no extra native setup, and it reads only whether the phone is connected, not which network.
