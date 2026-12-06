# ADR 0013: Admin console behind IAP

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- V1 includes an internal admin tool (D8): support lookup with masked data, session revoke and OTP unlock, privacy queue, coin adjustments, referral review, config and content editors, audit log (plan §10 WS10).
- Admin sign-in isn't decided; build on Google sign-in with an allow-list through Identity-Aware Proxy, swappable later (D18). Which Google accounts is open (Q12).

## Decision

- **admin-web**: Vite + React + TanStack Router/Query SPA in its own image (plan §6, §7).
- **admin-api**: Hono, the same `api` image with entry file `dist/admin.js` (WS4).
- Both sit behind the shared HTTPS load balancer on `admin.paisaroll.com`, with IAP on both backend services and both Cloud Run services, and load-balancer-only ingress (WS4 `lb-armor`, `iap`). `/admin/*` routes to admin-api (**Proposed**, WS10 confirms).
- admin-api verifies `x-goog-iap-jwt-assertion` on every request (ES256, Google's public keys, issuer `https://cloud.google.com/iap`, audience from `IAP_AUDIENCE`) and uses the `sub` claim ([auth-sessions §8](../auth-sessions.md#8-admin-sign-in-iap)).
- Roles come from `staff_users`; every action writes `audit_log` (plan §6, §8).

## Consequences

- No staff passwords to store; access is removed at the edge by editing the allow-list.
- Two supported sign-in modes (WS4 `infra/README.md`): a Workspace or Cloud Identity organisation on paisaroll.com (no console steps; India log location possible), or personal Gmail accounts (one manual OAuth-client step; admin-activity audit logs stay in Google's global `_Required` bucket).
- Admin is an internal tool, so it doesn't need the mobile app's offline or store constraints.

## Alternatives considered

| Option | Why not |
|---|---|
| Retool | A vendor with access to production data; less control over masking and audit (plan §6 alternative) |
| Admin routes inside the user API with their own login | Mixes staff and user auth; a bug could expose admin routes to the internet |
| Separate identity provider | More to run; D18 chose Google sign-in through IAP |

## Sources

Master plan D8, D18, §6, §7, §8, §10; Q12; WS4 `infra/README.md`, `modules/lb-armor`, `modules/iap`, `envs/*/main.tf`; [IAP signed headers](https://docs.cloud.google.com/iap/docs/signed-headers-howto).
