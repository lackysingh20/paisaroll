# ADR 0801: Copy code: expo-clipboard

- **Status:** Proposed (owner approved building it, 2026-12-20; needs sign-off)
- **Workstream:** WS8

**Decision:** P-Referral's **Copy** (PRD §9.8; screens.md "copy code") writes the invite code with **`expo-clipboard`**'s `setStringAsync` (`~58.0.4`, the version in Expo SDK 58's module list). It only writes, never reads, so no paste prompt shows on iOS and no permission is needed (product rule 8). It is a native module, so it needs a new development build. **Not chosen:** React Native's removed `Clipboard` API, and `@react-native-clipboard/clipboard` (not an Expo module, so not in the SDK's version list).
