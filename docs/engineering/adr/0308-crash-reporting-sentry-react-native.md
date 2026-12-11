# ADR 0308: Crash reporting: @sentry/react-native

- **Status:** Accepted
- **Workstream:** WS3

**Decision:** The app reports crashes and errors with **`@sentry/react-native`** (`~8.28.1`, published 2026-11-17, installed with `npx expo install`), the SDK named in observability.md §5 and the brief (WS-3 M2 step 14). It starts at launch when `EXPO_PUBLIC_SENTRY_DSN` is set, and is off otherwise (local builds, tests). It sends errors only: no tracing, profiling, replay, screenshots, view hierarchy or HTTP payloads. `sendDefaultPii` is off, and a `beforeSend` / `beforeBreadcrumb` scrubber (`src/core/telemetry/scrub.ts`) keeps only route templates and the internal user ID after sign-in. It removes names, numbers, amounts and tokens (owner, 2026-12-10). Its `@sentry/cli` dependency fetches nothing at install, because its build script is denied in `pnpm-workspace.yaml`. The binary comes from the `@sentry/cli-<platform>` packages. Source-map upload (the Expo plugin and Metro config) is left to the CI work in infra/cicd.md §6.
