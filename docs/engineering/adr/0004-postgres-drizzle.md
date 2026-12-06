# ADR 0004: Cloud SQL Postgres 17 with Drizzle

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- Coins, streaks, entries and plans are ledgers: they need transactions and strong consistency (plan §6: "Ledgers need strong consistency").
- Money is integer paise everywhere (product rule 4); amounts must survive JSON as safe integers (research §9).
- The schema is shared by several workstreams and must be migrated safely while the old revision is still serving.

## Decision

- **Cloud SQL for PostgreSQL 17**, Enterprise edition: HA in prod, private IP only, TLS required (the api doesn't verify the server certificate yet; WS2 proposes CA verification, security §5), point-in-time recovery with 7 days of logs, 30 daily backups stored in `asia-south2` (plan §6; WS4 `cloudsql-postgres`).
- **Drizzle 0.45** schema and migrations in `packages/db` (orchestrator-owned); `pnpm db:generate` creates migrations (CLAUDE.md §10).
- Migrations run as the `migrate` Cloud Run job before any traffic moves, with no retries (WS4 `job_migrate`).
- Money columns are `bigint` paise. **Proposed:** Drizzle reads them as JavaScript numbers with a safe-integer check, rejecting anything above `Number.MAX_SAFE_INTEGER`.
- Connection budget: max instances × pool size ≤ 100; prod uses 86 (plan §6; WS4).

## Consequences

- Migrations follow expand-then-contract, because rollback moves traffic and never schema ([deploy-and-rollback §6](../runbooks/deploy-and-rollback.md#6-database-migrations)).
- Pool sizes are set per service by `DB_POOL_MAX` (WS4); raising Cloud Run maximums means revisiting the budget.
- Query Insights is on; statement text and per-query durations are not logged, because they can carry personal data (WS4; ADR 0400).
- Restores create new instances ([database-restore](../runbooks/database-restore.md)).
- Drizzle is also used for the app's SQLite tables, with a separate schema in `apps/mobile` ([offline-sync §3](../offline-sync.md#3-client-storage)).

## Alternatives considered

| Option | Why not |
|---|---|
| Prisma 7 | Good, but Drizzle also runs on the device and keeps SQL visible (plan §6; research §7) |
| Cloud SQL Enterprise Plus | Longer PITR window (up to 35 days) at a higher price; not needed at launch |
| AlloyDB | More capacity than 10k daily users need, at higher cost |
| A document database | Ledgers and reports are relational; transactions across tables matter |

## Sources

Master plan §6 (Database row, data model, capacity), §7; research §7, §9; WS4 `infra/terraform/modules/cloudsql-postgres`, ADR 0400; CLAUDE.md §10.
