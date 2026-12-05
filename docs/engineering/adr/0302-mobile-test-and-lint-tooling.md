# ADR 0302: Mobile and UI test, lint and haptics tooling

- **Status:** Accepted
- **Workstream:** WS3

**Decision:** `apps/mobile` and `packages/ui` test with jest-expo 58, Jest 30 and React Native Testing Library 14 (named in master plan §6), plus `test-renderer` 1.3, which RNTL 14 requires as a peer for React 19.3. They lint with the `eslint-config-expo` flat config on **ESLint 9.39**: `eslint-plugin-react` 7.37 (pulled in by `eslint-config-expo`) crashes on ESLint 10, which the rest of the repo uses. Move to ESLint 10 when `eslint-plugin-react` supports it. Haptics use `expo-haptics` (Plan §5.5 "Expo Haptics"). `@paisaroll/design-tokens` is pure TypeScript and tests with Vitest like the engine.
