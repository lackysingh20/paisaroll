# Design note: server events and first-party aggregates

> **Status: Proposed** (conflict-log 107, E27: "scheduled for WS2/WS6, with a design note"). Written by lane D from the drift audit ([analytics.md](../qa/drift/analytics.md) rows 16–18). WS2 and WS6 own the build and turn the chosen option into an ADR in their own range (0200–0299, 0600–0699). Nothing here is decided until then.

## 1. What the docs ask for

- **Server events.** [events.md](../product/events.md) marks 41 events `s` (src: server). Server-authoritative facts are emitted by the server, so they are counted once even with offline clients (§1 rule 4). They go to PostHog only for users who allowed analytics (§3.5), with the same rules as client events: no PII, amounts banded, the user UUID as `distinct_id`.
- **First-party aggregates.** For users without analytics consent, and as the source of truth for business KPIs, WS6 keeps daily aggregate tables in Postgres: sign-ups, setups, active days, entries per IST day, deposits, check-ins, monthly reads opened, level changes and referrals (§6). They hold counts, not people.
- **Deletion.** Withdrawing consent or deleting the account deletes the PostHog person and their events (§3 rules 5 and 7; §7 AC6). Owner decision E38: WS2 builds this before any build turns PostHog on.

## 2. What the code does today (batch 9)

- The api has no analytics emitter. `notification_sent` is only a log line (`apps/api/src/modules/notifications/dispatcher.ts`).
- The only aggregate table is `funnel_counters` (`packages/db/src/schema/engagement.ts`), fed by `POST /metrics/funnel` with anonymous pre-sign-up step counts.
- Nothing deletes PostHog data. The app calls PostHog's `optOut()` when consent is withdrawn (`apps/mobile/src/core/telemetry/analytics.ts`), which stops new events only.

As a result, the KPIs in events.md §5 that rely on server events can't be computed yet.

## 3. Options for sending server events

| | Option | For | Against |
|---|---|---|---|
| A | PostHog's Node SDK | Batching and retries built in | A new dependency (needs an ADR); it keeps a queue in memory that a Cloud Run instance can lose on shutdown |
| B | PostHog's HTTP capture endpoint, called with `fetch` from the jobs | No new dependency; easy to test with the existing adapter pattern (a test adapter that refuses staging and prod, `apps/api/CLAUDE.md`) | Batching and retries are ours to write |
| C | Write events to a Postgres outbox in the same transaction as the fact; a job sends them (with A or B) | Never loses an event and never sends one for a rolled-back change; consent is checked at send time | A new table, so a `packages/db` change through the orchestrator |

**Recommendation (proposed): C with B.** Facts such as coins, streaks and level changes are written in transactions already, so the outbox row commits or rolls back with them. A job registered in `apps/api/src/jobs/registry.ts` sends them in batches over HTTP and drops rows for users without analytics consent. It needs no new dependency, and a send that fails is retried from the table.

## 4. Aggregates

**Recommendation (proposed):** one daily job, after the cycle-close job, computes the previous IST day's counts from the operational tables into a narrow table (`day`, `metric`, `value`), in the shape of `funnel_counters`. The counts are rebuilt from the source, so a rerun is safe. Like any new table, it is a `packages/db` change through the orchestrator, and it needs an entry in the [privacy data map](../qa/privacy-data-map.md) (counts only, no person).

## 5. Deletion (E38)

The deletion job calls PostHog's person-deletion API for the user UUID when an account is deleted or analytics consent is withdrawn. [retention.md](../compliance/retention.md) already notes that the endpoint is not verified. WS2 confirms it before any build sets the PostHog key.

## 6. Open points for WS2 and WS6

1. Which of the 41 `s` events come first. The north-star and retention KPIs in events.md §5 suggest the level, deposit and check-in events.
2. Whether `notification_sent` keeps its extra log fields (`user_id`, `channel`) once it is also an event. The event row in events.md lists neither.
3. The PostHog project and its key are still with the owner (STATUS.md, external dependencies).
