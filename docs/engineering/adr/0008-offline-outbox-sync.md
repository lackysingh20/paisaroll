# ADR 0008: Custom offline outbox sync

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- Adding an expense must work offline and sync later (SH §18.3).
- One person uses one active device (SH §4.4), so each user's entries have a single writer and conflicts are rare (research §2).
- Coins, streaks and referrals must not be decided by the phone (plan §6).

## Decision

- **expo-sqlite with SQLCipher + Drizzle** on the phone, with a **custom outbox** (plan §6; research §2).
- Client-generated UUIDv7 IDs; one event ID per mutation, used as the idempotency key; append-only events; tombstones for deletes.
- Batch push and cursor pull on `/entries`; server-authoritative coins, streaks and referrals, shown as "pending" until confirmed; days in Asia/Kolkata, storage in UTC (plan §6).
- The full protocol is [offline-sync.md](../offline-sync.md).

## Consequences

- No sync vendor or extra service.
- We own correctness, so the protocol has model-based property tests and fault injection ([offline-sync §16](../offline-sync.md#16-failure-and-fault-injection-test-plan); plan §6 watch-out).
- Database restores need a sync epoch so devices can re-push lost entries ([offline-sync §13](../offline-sync.md#13-sync-epochs-and-server-restores)).
- Late entries after a cycle closes and streak credit for backdated entries need product sign-off ([offline-sync §9](../offline-sync.md#9-time-days-and-clocks)).

## Alternatives considered

| Option | Why not |
|---|---|
| PowerSync (has an India region) | Its Drizzle driver is beta without unique constraints, foreign keys or cascades; another vendor for a simple single-writer case (research §2) |
| WatermelonDB | No recent releases listed; New Architecture support unclear (research §2) |
| CRDT libraries | Built for many writers; more complexity than one writer needs |
| Online only | Breaks SH §18.3 |

## Sources

Master plan §6 (Local data row, Offline sync); SH §4.4, §18.3; research §2.
