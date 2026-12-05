# ADR 0101: Engine test and lint tooling

- **Status:** Accepted
- **Workstream:** WS1

**Decision:** `@paisaroll/engine` dev dependencies are Vitest 5 with `@vitest/coverage-v8`, fast-check 4 (both named in master plan §6), TypeScript 6.0.3 (the version the workspace already resolves; TS 7 is the native port and typescript-eslint doesn't support it yet), the ESLint packages the root config imports, and `@types/node` 24 for **tests only** (`tsconfig.test.json`). `src/` compiles with no Node or DOM types, so an I/O or Node API in engine code is a type error.
