# ADR 0020: Scaffold dependencies for contracts, database, API and admin

- **Status:** Accepted
- **Workstream:** Orchestrator

**Decision:** The v0 scaffold adds these dependencies, one line each. The stack choices behind them (Hono with zod-openapi, Postgres with Drizzle, Cloud Run, the Vite admin SPA) are master plan §6. Versions are pinned exactly, like the engine.

| Package | Where | Why |
|---|---|---|
| `@hono/zod-openapi` 1.6.4, `zod` 4.6.7, `hono` 4.13.23 | contracts, api | Contract-first routes that validate requests and generate OpenAPI 3.1 (plan §6). |
| `tsx` 4.23.15 | contracts, api (dev) | Runs TypeScript scripts and `pnpm dev:api` without a build step. |
| `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11 (dev) | db, api | Schema in TypeScript and SQL migrations generated without a database connection (plan §6). |
| `pg` 8.23.1, `@types/pg` (dev) | db | node-postgres, the driver Drizzle's `node-postgres` adapter uses; mature and pool-based. |
| `@hono/node-server` 2.1.11 | api | Runs Hono on Node 24 in Cloud Run. |
| `esbuild` 0.28.2 (dev) | api | Bundles each entry file with all its dependencies into `dist/<name>.js`, so the image needs no `node_modules` (WS4's entry-file contract). |
| `vite` 8.4.1, `@vitejs/plugin-react` 6.3.1 (dev) | admin | Builds the static admin SPA. |
| `react`, `react-dom` 19.3.0 | admin | The same React version as the mobile app, so the workspace resolves one React. |
| `@testing-library/react` 16.3.3, `@testing-library/dom` 10.4.2, `jsdom` 31.0.1 (dev) | admin | Component tests in Vitest. |

**Install scripts:** pnpm 12 blocks dependency install scripts unless they are allowed. `pnpm-workspace.yaml` lists `esbuild: false`: esbuild's postinstall only checks its platform binary, which pnpm already installs as an optional dependency, so it is denied rather than allowed. Any future allow needs a line here.

**Known:** `drizzle-kit` 0.31 pulls the deprecated `@esbuild-kit/*` loaders and, through them, esbuild 0.18.20, which has a moderate advisory for esbuild's development server (GHSA-67mh-4wv8-2f99). Both are development-only and never reach an image, and drizzle-kit never starts that server. WS4's OSV-Scanner will report it; it is handled with the same decision as the `minimatch` finding. Revisit when drizzle-kit 1.0 is stable.
