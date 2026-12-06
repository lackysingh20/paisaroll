# ADR 0005: GCP Cloud Run, Docker and Terraform

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- The owner decided: GCP Mumbai (`asia-south1`), **Cloud Run now, GKE later**; everything ships as Docker images, every resource is created by Terraform, CI/CD runs on GitHub Actions (C8).
- The research recommended AWS (ECS Express Mode with RDS); C8 overrides it (research §6).
- DPDP and CERT-In push logs and data to stay in India; backups and DR go to Delhi (`asia-south2`) (plan §7, §8).
- No cloud account exists yet (D14), so everything must be written and checked before it can be applied.

## Decision

- **Three GCP projects** (WS4): `paisaroll-ops` (Terraform state, GitHub Workload Identity Federation, CI service accounts, the shared image registry), `paisaroll-staging` and `paisaroll-prod`. Project IDs are **Proposed** until the owner confirms them.
- **Cloud Run services:** `api`, `admin-api`, `worker`, `admin-web`, `statement-parser`; **Cloud Run Jobs:** `migrate` and the scheduled jobs (ADR 0006).
- **Three images** (plan §7): `api` (runs api, admin-api, worker, jobs and migrate by `args`), `admin-web`, `statement-parser`. Multi-stage, non-root, slim or distroless, with healthchecks, tagged by git SHA, scanned, and **promoted from staging to prod by digest without rebuilding**.
- One global HTTPS load balancer for `api.` and `admin.` with Cloud Armor; IAP for admin (ADR 0013).
- **Terraform for everything**, state in a versioned GCS bucket in `paisaroll-ops`; no service-account keys; `apply` only from GitHub Actions, except the one-time bootstrap run by the owner (`infra/CLAUDE.md`; ADR 0400).
- Every HTTP service answers `GET /health`, never `/healthz` (orchestrator ruling, 2026-12-05: Cloud Run reserves some paths ending in "z").

## Consequences

- Little to operate: no clusters, no VMs. Cloud Run limits (no sidecars needed now, request-scoped work) are acceptable at 10k daily users.
- Scaling path if limits bite: bigger SQL tier → read replica → Memorystore → GKE Autopilot (plan §6); images and Terraform carry over.
- Mumbai (`asia-south1`) is in Cloud Run's Tier 1 pricing; Delhi (`asia-south2`) is in the more expensive Tier 2 ([Cloud Run locations](https://cloud.google.com/run/docs/locations), checked 2026-12-06). Cost estimates are in plan §7 and [costs.md](../../infra/costs.md).
- `api` accepts only load-balancer traffic, so CI smoke tests must run from inside the VPC ([infra/cicd §5](../../infra/cicd.md#5-deploy-servicesyml)).
- Details: [infra/terraform](../../infra/terraform.md), [infra/environments](../../infra/environments.md).

## Alternatives considered

| Option | Why not |
|---|---|
| AWS: ECS Express Mode + RDS Multi-AZ (research §6) | Overridden by C8 |
| GKE from day one | More to run before the traffic needs it (C8: "GKE later") |
| Managed backends (Supabase and similar) | Less control over residency, networking and jobs; not containerised the way C8 asks |

## Sources

Master plan C8, §6, §7, §8; research §6; WS4 `infra/README.md`, `infra/CLAUDE.md`, ADR 0400; `docs/plans/STATUS.md` (health-path ruling).
