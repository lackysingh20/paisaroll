# Runbook: deploy and roll back

> Owner: WS4 (pipelines), orchestrator (release decisions). The pipelines themselves are described in [infra/cicd](../../infra/cicd.md).
> Sources: plan §7 (`deploy-services.yml`, `mobile.yml`), §11 (rollback drill); WS4 `infra/README.md`, ADR 0401, bootstrap (CI accounts); `docs/infra/environments.md`; `.github/workflows/deploy-services.yml` and `mobile.yml` (WS4, 2026-12-14).

---

## 1. What gets deployed

| Thing | Image or artefact | Deployed by |
|---|---|---|
| `api`, `admin-api`, `worker` | `api` image | `deploy-services.yml` |
| Scheduled jobs and `migrate` | `api` image | `deploy-services.yml` (job image update) |
| `admin-web` | `admin-web` image | `deploy-services.yml` |
| `statement-parser` | `statement-parser` image | `deploy-services.yml` |
| Infrastructure | Terraform | `infra.yml` |
| Mobile JavaScript | EAS Update | `mobile.yml` |
| Mobile binaries | EAS Build → Play internal track / TestFlight | `mobile.yml`, then store consoles |

All images live in one registry: `asia-south1-docker.pkg.dev/paisaroll-ops/containers/<image>` (WS4 bootstrap output `registry_url`; project ID **Proposed**). Tags are immutable and the newest 30 versions are always kept, so a rollback always has an image (WS4 `artifact-registry`).

## 2. Normal path

```
merge to main
  └─ deploy-services.yml (automatic)
       build once → push (tag = git SHA) → migrate job (staging) → no-traffic revision
       → smoke test → 100% staging traffic
manual "Run workflow" on main, environment = prod, action = deploy, sha = <staging's SHA>
  └─ the owner approves the run (GitHub environment `production`)
  └─ deploy-services.yml (prod)
       same image digests → migrate job (prod) → no-traffic revisions → smoke test
       → 10% canary → stop
watch for 15 minutes, then run again with action = promote (100%) or rollback
```

Images are never rebuilt for prod (plan §7). The `deploy-prod` account can pull images and deploy Cloud Run in prod. Only `deploy-services.yml`, run manually on `main` in the `production` environment, can use it (Workload Identity Federation; `docs/infra/terraform.md` §4).

## 3. Before a prod deploy

| Check | Why |
|---|---|
| The same commit has run in staging, smoke test green, no new errors in Sentry for at least 1 hour (**Proposed**) | Staging is the rehearsal |
| Migrations in this release are backward compatible (§6) | Rollback moves traffic, not schema |
| No open SEV1 or SEV2 | Don't stack changes on an incident |
| Not between 23:30 and 02:30 IST (**Proposed**) | Salary credit, cycle close, coins and coin expiry run 00:05–02:00 IST (WS4 schedule) |
| Release notes list flags to flip, if any | Flags are the fastest rollback (§5) |

## 4. Promote to prod

1. GitHub → Actions → `deploy-services` → **Run workflow** on `main`: environment `prod`, action `deploy`, and the full git SHA that staging is running (the staging run's summary shows it).
2. Approve the run when GitHub asks (environment `production`).
3. The workflow resolves each image's digest from the immutable SHA tag and deploys by digest. A SHA with no images stops here: deploy it to staging first.
4. It runs the `migrate` job in prod and stops if it fails (§6).
5. It deploys no-traffic revisions tagged `sha-<12 chars>` and runs the in-VPC `smoke` job against them (`api` accepts only load-balancer traffic; [infra/cicd §5](../../infra/cicd.md#5-deploy-servicesyml)). Then it sends 10% of `api` traffic to the new revision. `worker`, `admin-api`, `admin-web` and `statement-parser` go straight to 100%: their traffic is low or internal. Jobs keep the old image for now.
6. **Watch for 15 minutes (Proposed)**: 5xx rate, p95 latency, SLO burn ([observability §3](../observability.md#3-metrics-and-slos)), Sentry new issues, sync reject codes, OTP verify results.
7. Healthy → run the workflow again with action `promote` and the same SHA: `api` goes to 100% and every job gets the new image. Unhealthy → §5.

## 5. Roll back

Use the least invasive lever that stops the harm.

| Order | Lever | How | Time |
|---|---|---|---|
| 1 | **Feature flag** | Turn the feature off in admin (`app_config`, plan §6). Audited | Seconds |
| 2 | **Traffic back** | Send 100% of traffic to the previous revision (plan §7: "Rollback = traffic back to the previous revision") | About a minute |
| 3 | **Job image back** | Point affected jobs at the previous image digest | Minutes |
| 4 | **Fix forward** | New commit through the normal path | Hours |

**Traffic back, through CI:** run `deploy-services` on `main` with the environment, action `rollback` and the **previous release's full SHA** (from the earlier run's summary or the revision tags). Every service's traffic goes to the revision tagged `sha-<12 chars>` of that SHA, and every job goes back to its `api` image. The SHA must have been deployed in that environment; a prod rollback needs the owner's approval like any prod run.

**Traffic back, break-glass** (owner credentials; record it in the incident log):

```bash
P=paisaroll-prod R=asia-south1
gcloud run revisions list --service=api --region=$R --project=$P --limit=5
gcloud run services update-traffic api --to-revisions=<previous-revision>=100 --region=$R --project=$P
gcloud run services describe api --region=$R --project=$P --format='value(status.traffic)'
```

**Jobs:**

```bash
gcloud run jobs update <job> --region=$R --project=$P \
  --image=asia-south1-docker.pkg.dev/paisaroll-ops/containers/api@sha256:<previous-digest>
```

Terraform ignores `image` and `traffic` after the first deploy, so a later `terraform apply` never undoes a rollback (WS4 `infra/README.md`). Afterwards: confirm metrics recover, open an issue for the cause, and run [incident-response](incident-response.md) if users or data were affected.

## 6. Database migrations

Rollback moves traffic; it does **not** undo schema changes. So every migration must work with both the new and the previous revision (expand, then contract):

| Release | Allowed |
|---|---|
| N (expand) | Add nullable columns, new tables, new indexes (`CREATE INDEX CONCURRENTLY` runs outside a transaction); backfill in batches |
| N+1 | Code starts using the new shape |
| N+2 (contract) | Drop old columns or tables once no supported revision uses them |

- `migrate` runs with no retries (WS4 `job_migrate`). If it fails, the deploy stops before any traffic moves; fix forward.
- Down-migrations are never run in prod. Data damage from a migration is handled by [database-restore](database-restore.md).
- **Mobile compatibility (Proposed):** the API stays compatible with every app build released in the last 90 days, and `/config` carries a minimum supported version for the rest ([security §7](../security.md#7-mobile-hardening)).

## 7. Mobile releases and rollback

| Situation | Action |
|---|---|
| Bad JavaScript update on a channel | Republish the previous update group (`eas update:republish --group <id>`), or run `eas update:rollback` to roll the channel's branch back to an earlier update or to the update embedded in the build ([EAS Update rollbacks](https://docs.expo.dev/eas-update/rollbacks/)) |
| Bad Android binary in staged rollout | Halt the rollout in the Play Console; ship a fixed build |
| Bad iOS binary in phased release | Pause the phased release in App Store Connect; ship a fixed build |
| Binary already on most phones | Server-side flag off; EAS Update fix if the runtime matches; raise the minimum version in `/config` as a last resort |

With fingerprint runtime versions (plan §6), an EAS Update reaches only builds whose native fingerprint matches, so a JavaScript fix can't land on an incompatible binary.

## 8. Infrastructure changes

Revert the Terraform PR → merge → `infra.yml` applies to staging → manual dispatch on `main` with environment `prod`, `plan` first, then `apply` (WS4 `infra/README.md`). Never apply locally (`infra/CLAUDE.md`).

## 9. Rollback drill

Before closed beta (plan §11), in staging:

1. Deploy a harmless change (for example a version string in `/health`).
2. Roll it back with the CI path, then with the break-glass commands.
3. Roll a job image back.
4. Record the times and any surprises in `docs/plans/status/WS-4.md` and update this runbook.
