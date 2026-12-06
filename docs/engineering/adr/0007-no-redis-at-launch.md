# ADR 0007: No Redis at launch

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- The API needs rate-limit counters (per phone, IP and device; SH §18.2), OTP lockouts, session-revocation checks and some caching.
- Load at 10k daily users averages about 5 requests/s, with peaks near 50 (plan §6).
- Plan §6: "Cache / rate limits: None at launch: Postgres tables + Cloud Armor. Simplicity first."

## Decision

- **No Memorystore or Redis** at launch.
- Per-IP limits at the edge with Cloud Armor (WS4 `lb-armor`).
- Per-phone, per-device and per-user limits in the Postgres table `rate_limits`, using atomic upserts on fixed windows ([auth-sessions §2.5](../auth-sessions.md#25-rate-limits-and-lockouts)).
- Small in-process caches for values that may be up to 60 seconds stale: session status ([auth-sessions §5](../auth-sessions.md#5-devices-and-the-one-active-device-rule)) and `/config`.

## Consequences

- One fewer service to run, secure and pay for.
- Counter writes add some database load; at launch volumes that is small.
- In-process caches differ between instances for up to 60 seconds; acceptable for these values.
- Trigger to revisit: rate-limit or session lookups become hot, or `rate_limits` contention shows in Query Insights (architecture §9, step 3).

## Alternatives considered

| Option | Why not |
|---|---|
| Memorystore for Valkey from day one | Cost and operations before any measured need (plan §6) |
| Cloud Armor only | Can't count per phone number or per device |

## Sources

Master plan §6 (Cache / rate limits row, scaling path); SH §18.2; architecture §9.
