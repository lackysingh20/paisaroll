# ADR 0010: Expo Push Service

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- Reminders, salary-day messages and security notices go to Android and iOS (`docs/product/notifications.md`).
- One API for both platforms and delivery receipts are wanted (plan §6).

## Decision

- **expo-notifications in the app and the Expo Push Service on the server**, with FCM v1 and APNs credentials stored in EAS and **access-token security on** (plan §6).
- The access token is the `expo-access-token` secret, readable only by `run-worker` and `run-jobs` (WS4).
- Sending follows Expo's documented limits ([Expo: sending notifications](https://docs.expo.dev/push-notifications/sending-notifications/)): at most 100 messages per request and 600 notifications/s per project; receipts fetched about 15 minutes later (they are kept for 24 hours), at most 1,000 receipt IDs per request; `DeviceNotRegistered` removes the token.
- Pushes go only to the user's active device and carry IDs and deep links, never amounts (`docs/product/notifications.md` §4, G1–G2).

## Consequences

- One sender for both platforms; receipts give a delivery signal ([observability §3.1](../observability.md#31-service-level-objectives)).
- The `push-fanout` queue rate times messages per task must stay below 600/s (architecture §7).
- Expo is a processor outside India (`docs/compliance/dpdp.md` §7).
- The FCM and APNs credentials are ours, so moving to direct sending later needs no user action.

## Alternatives considered

| Option | Why not |
|---|---|
| Direct FCM HTTP v1 and APNs | Two integrations and two receipt models; possible later (plan §6 alternative) |
| Third-party engagement platforms | Another vendor with more data than needed |

## Sources

Master plan §6 (Push row); research §7; Expo docs; WS4 `envs/*/main.tf`; `docs/product/notifications.md`.
