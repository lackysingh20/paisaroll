# ADR 0012: RevenueCat on store billing, flag off

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- PaisaRoll is free at launch. Plus (₹99/month, ₹599/year) is built but hidden behind a remote flag that is off (C5).
- Digital subscriptions must use App Store and Play billing (Apple 3.1.1; Play Billing Library 8), which replaces the BRD's Razorpay (plan §2.3; conflict log #7).
- Plus auto-renews through the stores (plan §2.3; conflict log #8).

## Decision

- **RevenueCat** (`react-native-purchases` 12) on StoreKit 2 and Play Billing 8 (plan §6).
- Remote flag `plus_enabled = false` in `app_config` (ADR 0011).
- `/webhooks/revenuecat` is built but inert: it checks the authorisation header against `revenuecat-webhook-secret`, handles each event idempotently, and re-fetches the subscriber after every event (plan §6; research §3; WS4 secret).
- Entitlements are stored in `entitlements` (plan §6 data model).
- Coins can never be bought with money (product rule 7); RevenueCat sells only Plus.

## Consequences

- Turning Plus on later is a flag plus a paywall, not a payments project (plan §10 Phase 2).
- RevenueCat is free below $2.5k monthly tracked revenue, then 1% (research §3). Store fees are about 15% on subscriptions (research, "Facts that change business decisions" 1).
- While Plus is off, features the BRD gated behind Plus are free (conflict log #10).

## Alternatives considered

| Option | Why not |
|---|---|
| Our own StoreKit 2 and Play Billing code | More code and server notifications to maintain for a feature that is off (plan §6 alternative) |
| Razorpay | Not allowed for in-app digital subscriptions (plan §2.3) |

## Sources

Master plan C5, §2.3, §6 (Payments row), §10; research §3; conflict log #7, #8, #10; WS4 `envs/*/main.tf`.
