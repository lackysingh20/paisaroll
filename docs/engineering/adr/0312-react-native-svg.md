# ADR 0312: Art drawn in code: react-native-svg

- **Status:** Accepted (owner decision, conflict-log 97)
- **Workstream:** WS3

**Decision:** Add **`react-native-svg`** `15.16.0` (MIT, the version in Expo SDK 58's module list, installed with `npx expo install`) to `apps/mobile`, to draw our own art as vector shapes that take their colours from the design tokens and move with Reanimated. It is a native module, so it needs a new development build. Pinning it also gives Storybook and PostHog, which take it as a peer, the same copy. **Not chosen:** Skia (a much larger native library, for charts), and shapes made from `View`s (no paths).
