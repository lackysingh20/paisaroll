# ADR 0001: Monorepo with pnpm and Turborepo

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- One calculation engine must run unchanged in the app (offline) and in the API (plan §6). The API contract, the database schema and the design tokens are shared too.
- Up to five sessions work in parallel, each owning exclusive paths (plan §10). One repository keeps a contract change, the server change and the app change in one reviewable PR.
- CI should test only what changed (plan §6: "cached affected-only CI").
- The repository is private: `github.com/lackysingh20/paisaroll` (C9).

## Decision

- One repository with **pnpm 12** workspaces (`packageManager: pnpm@12.26.0`) and **Turborepo 2.11** running `build`, `lint`, `typecheck` and `test` (root `package.json`, `turbo.json`).
- Layout from plan §9: `apps/{mobile,api,admin,statement-parser}`, `packages/{engine,contracts,db,design-tokens,ui,config}`, `infra/`, `e2e/`, `load/`, `docs/`.
- TypeScript strict through `tsconfig.base.json`; ESLint boundary rules between packages (plan §6).
- One React and one React Native version across the workspace, forced with pnpm overrides, because Expo doesn't support duplicates (plan §6; research §8).
- The Python statement parser lives in `apps/statement-parser` as its own uv project (WS5), outside the pnpm graph.
- Shared packages (`contracts`, `db`, `design-tokens`), root configs and `CLAUDE.md` belong to the orchestrator; others request changes with a `contract-change` issue (CLAUDE.md §8).

## Consequences

- One install and one CI pipeline; affected-only runs keep PRs fast.
- Lockfile conflicts are routine with parallel sessions: take `main`'s lockfile, run `pnpm install`, commit the result (CLAUDE.md §8).
- Turborepo's own `boundaries` feature is still experimental (research §8), so boundaries are enforced by ESLint rules and code review.
- Expo's monorepo guidance applies: Metro is configured automatically, and if a native library breaks under pnpm's isolated installs, fall back to `nodeLinker: hoisted` (research §8).

## Alternatives considered

| Option | Why not |
|---|---|
| Nx 24 | Mature module-boundary rules, but heavier and more configuration than this repo needs (plan §6; research §8) |
| Separate repositories | The engine and the contract would be copied or published, and drift between app and API becomes likely |
| npm or Yarn workspaces | No advantage over pnpm here; pnpm's strict installs catch undeclared dependencies |

## Sources

Master plan §6 (Monorepo row), §9, §10; research §8; CLAUDE.md §8; root `package.json` and `turbo.json`.
