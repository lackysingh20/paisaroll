# ADR 0313: Short vector animations: lottie-react-native

- **Status:** Accepted (owner decision, conflict-log 97)
- **Workstream:** WS3

**Decision:** Add **`lottie-react-native`** `~7.5.2` (Apache-2.0, in Expo SDK 58's module list, installed with `npx expo install`) to `apps/mobile`, and as a peer of `packages/ui`, to play short Lottie JSON files. Screens use it only through `<Lottie>` in `@paisaroll/ui`, which holds the rules of motion-haptics.md §10. It is a native module, so it needs a new development build. The optional web and Windows peers are not installed. **Not chosen:** Rive (master plan §5.8), which stays the choice for the commissioned art but has no such free library, and animated GIF or WebP (larger, and no still frame on demand).
