# ADR 0003: Hono with zod-openapi contracts

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- Mobile, backend and admin sessions work in parallel, so the API must be defined before it is built, in a form every side can read (plan §6: "contract-first and vendor-neutral, for parallel teams").
- The mobile app needs a typed client; tests need to validate responses against the contract (plan §11).
- ts-rest's repository was archived on 26 Oct 2026 (plan §6; research §7).

## Decision

- **Node 24 LTS + Hono 4 + `@hono/zod-openapi` (zod 4)**, producing **OpenAPI 3.1** (plan §6).
- Schemas live in `packages/contracts` (orchestrator-owned). `pnpm openapi` writes `packages/contracts/openapi/openapi.json` (CLAUDE.md §10).
- The mobile client is generated with openapi-typescript and called through openapi-fetch (plan §6).
- Object schemas are strict: unknown request fields are rejected, and response validation in tests fails on extra fields, which is how a leaked `score` is caught ([testing §2.2](../testing.md#22-api)).
- admin-api uses the same stack and the same `api` image with a different entry file (plan §7; WS4).
- `ci.yml` runs an OpenAPI breaking-change diff against `main` (plan §7).

## Consequences

- Contract changes go through a `contract-change` issue and an orchestrator PR; workers rebase (plan §10).
- The OpenAPI document is the one source for `api.md`, the mobile client and test validation.
- Money fields are integers (paise) in the schema; no floats on the wire.
- The statement parser keeps its own OpenAPI from FastAPI (WS5), called only by the api.

## Alternatives considered

| Option | Why not |
|---|---|
| oRPC (research's first choice) | Contract-first and generates OpenAPI, but a smaller project; plain zod schemas with Hono keep us closer to a standard (plan §6; research §7) |
| Fastify 5 | Fine framework; Hono plus zod-openapi gives the contract-first flow with less glue (plan §6) |
| tRPC | Not contract-first; no OpenAPI for other consumers (research §7) |
| ts-rest | Archived October 2026 |
| NestJS | Strong module boundaries, more ceremony than needed (research §7) |

## Sources

Master plan §6 (API row, API surface), §7, §10, §11; research §7; CLAUDE.md §10.
