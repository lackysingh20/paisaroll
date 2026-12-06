# ADR 0011: PostHog analytics, our own flags and config

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- Product decisions need usage data, but without personal data (plan §6; DPDP).
- Flags and remote values (thresholds, copy variants, `plus_enabled`) must be editable by staff, audited, and available offline (plan §6).

## Decision

- **PostHog Cloud (EU)** for product analytics: no personal data, amounts banded, autocapture off, session replay off (plan §6). Analytics runs only with the user's `analytics` consent (`docs/compliance/consents.md`; not in the contract's consent types yet, pending a contract change).
- **Our own `/config` endpoint backed by the `app_config` table** for flags and remote config, edited in the admin console with an audit trail (plan §6). `plus_enabled` is `false` (C5).
- The app caches `/config`, so flags work offline.

## Consequences

- One fewer vendor for flags; flag changes are in our audit log.
- PostHog's free tier covers about 1M events a month (plan §6); data is stored outside India (`docs/compliance/dpdp.md` §8).
- Event names and properties are defined in `docs/product/events.md` (planned) and checked by a test ([observability §6](../observability.md#6-product-analytics-posthog)).
- No percentage rollouts or experiments out of the box; add them to `/config` only when a real need appears.

## Alternatives considered

| Option | Why not |
|---|---|
| PostHog feature flags (research's choice) | Flags would live outside our audit log and need the network (plan §6 alternative) |
| Firebase Remote Config, GrowthBook | Another vendor or service for a small need (research §7) |
| Mixpanel, Amplitude | Comparable; PostHog was chosen for its EU hosting and free tier (plan §6; research §7) |
| Statsig | Vendor risk after its acquisition (research §7) |

## Sources

Master plan C5, §6 (Analytics, Flags / config rows); research §7; `docs/compliance/consents.md`, `docs/compliance/dpdp.md`.
