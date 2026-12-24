# Terraform

> Status: v1 spec (2026-12-05), describing WS4's Terraform as merged to `main` plus the later changes on `ws4/infra`. Owner: WS4; this doc and `infra/README.md` must agree, and `infra/README.md` wins on detail.
> Sources: plan §7 (Terraform layout, rules), §8; WS4 `infra/README.md`, `infra/CLAUDE.md`, ADR 0400, ADR 0401, `infra/terraform/**`, `infra/scripts/{check,tf,images}.sh`. Items marked **Proposed** are WS4's own proposals awaiting confirmation (Q11) unless stated otherwise.
> Related: [environments](environments.md) · [cicd](cicd.md) · [security §4–§5](../engineering/security.md#4-identity-and-access-iam).

---

## 1. Rules

From `infra/CLAUDE.md` and plan §7:

1. **Everything in Terraform.** No console changes; a scheduled plan catches drift.
2. **Never `terraform apply` locally.** Apply runs from GitHub Actions only; `infra/scripts/tf.sh` refuses `apply` outside Actions. The one-time `bootstrap/` apply is run by the owner with their explicit OK. `plan`, `fmt`, `validate`, tflint and checkov are always fine.
3. **No service-account keys.** GitHub reaches GCP through Workload Identity Federation.
4. **Never commit** state, real `*.tfvars`, keys or `.env*`; commit `*.tfvars.example`.
5. **Small modules** with typed variables, descriptions and outputs.
6. **Logs** in `asia-south1` for at least 365 days (WS4 uses 400), no personal data in logs.
7. **Least privilege:** one service account per service, roles at the narrowest scope.

**State today:** nothing has been applied, because there is no GCP account or billing yet (D14). Everything is written and statically checked (WS4 status: fmt clean, 17/17 valid, tflint clean, checkov 85 passed / 0 failed / 9 skipped).

## 2. Layout

```
infra/
  scripts/images.sh        every pinned tool image (tag + digest), shared with workflows (ADR 0401)
  scripts/check.sh         fmt, validate, test, tflint, checkov, actionlint
  scripts/tf.sh            Terraform for one env in the pinned image; refuses apply outside CI
  terraform/
    .tflint.hcl
    bootstrap/             projects, state bucket, GitHub federation, CI accounts, image registry, audit config
    modules/               one small module per concern (§5)
    envs/staging/          main.tf (identical in both envs) + env.tf (the differences) + imports.tf
    envs/prod/
```

## 3. Projects and state

| Project (**Proposed** IDs) | Holds |
|---|---|
| `paisaroll-ops` | Terraform state bucket, GitHub Workload Identity Federation, CI service accounts, the shared Artifact Registry repository `containers` |
| `paisaroll-staging` | Staging environment |
| `paisaroll-prod` | Prod environment |

**State bucket** `paisaroll-ops-tfstate` (**Proposed** name) in `asia-south1`: versioned (archived versions beyond the newest 20 are deleted), uniform bucket-level access, public access prevention enforced, `force_destroy` off (WS4 bootstrap). Each environment uses its own prefix (`envs/staging`, `envs/prod`); each apply account can write only under its own prefix, through an IAM condition. The bootstrap state starts local and is migrated into the bucket it creates (WS4 `infra/README.md`).

**With an organisation** (`org_id` passed to bootstrap), bootstrap first sets the organisation's default log storage location to `asia-south1`, then creates the projects, so their `_Default` and `_Required` log buckets are created in India. Without one, `_Required` stays global ([observability §2.6](../engineering/observability.md#26-where-logs-live-and-for-how-long)).

**Audit logs:** admin read, data read and data write audit logs are enabled for all services in all three projects (WS4 bootstrap).

## 4. GitHub federation and CI accounts

One Workload Identity pool and an OIDC provider for GitHub Actions in `paisaroll-ops` (WS4 bootstrap):

The provider's condition pins the repository, repository owner and repository ID (`1487097244`) of `lackysingh20/paisaroll`, and allows only the `pull_request`, `push`, `workflow_dispatch` and `schedule` events. `pull_request_target` and `workflow_run`, which run with the base repo's rights on fork input, are refused (ADR 0401, revision of 2026-12-14; CKV_GCP_125).

Each CI account is bound to one boolean attribute, computed from the token's claims (`WF` = `lackysingh20/paisaroll/.github/workflows`):

| CI account | Attribute is `true` when | Roles |
|---|---|---|
| `tf-plan` | `job_workflow_ref` is `WF/infra.yml@…` or `WF/security.yml@…` (any ref, so PR plans and drift checks) | `viewer` and `iam.securityReviewer` on all three projects; read state; billing viewer. Can't take the state lock, so plans run with `-lock=false` (ADR 0401) |
| `tf-apply-staging` | `job_workflow_ref` is `WF/infra.yml@refs/heads/main`, and the event is `push` or `workflow_dispatch` | Admin roles in staging (Cloud Run, Cloud SQL, Scheduler, Tasks, load balancing, network, security, IAM, IAM custom roles, IAP, logging, monitoring, Secret Manager, service networking, service usage, project IAM, Cloud Storage); its state prefix; budgets on the billing account |
| `tf-apply-prod` | Same workflow and ref, the event is `workflow_dispatch`, and `environment` is `production` | Same roles in prod; its state prefix |
| `deploy-staging` | `job_workflow_ref` is `WF/deploy-services.yml@refs/heads/main`, and the event is `push` or `workflow_dispatch` | Push to the registry; `run.developer` in staging; may act as the runtime service accounts |
| `deploy-prod` | Same workflow and ref, the event is `workflow_dispatch`, and `environment` is `production` | Pull from the registry; `run.developer` in prod; may act as the runtime service accounts |

So a prod change needs a manual run of the right workflow on `main` **and** the owner's approval in the protected `production` environment ([cicd §9](cicd.md#9-the-github-plan)). A manual run of any other workflow on `main` can't use the prod accounts.

## 5. Modules

| Module | Purpose | Inputs | Outputs |
|---|---|---|---|
| `project-services` | Enable APIs | `project_id`, `services` | `services` |
| `network` | VPC, Direct VPC egress subnet with Private Google Access, private services access for Cloud SQL, Cloud NAT with static IPs, deny-all ingress | `project_id`, `name`, `region`, `serverless_cidr`, `private_services_prefix_length`, `nat_ip_count` | `network_id`, `serverless_subnet_id`, `private_services_connection`, `nat_ips` |
| `iam` | One service account per workload, project roles, who may act as them, who may sign as them (`token_creator_members`) | `project_id`, `service_accounts`, `act_as_members` (accounts with `runs_workload = false` are skipped) | `emails`, `members`, `grants` |
| `artifact-registry` | Docker repository with immutable tags, vulnerability scanning, cleanup keeping the newest 30 versions | `project_id`, `region`, `repository_id`, `description`, `keep_recent_count`, `readers`, `writers` | `repository_url` |
| `cloud-run-service` | A service: image (ignored after first deploy), `args`, port, health path (`/health` on `ws4/infra`), ingress, invokers, scaling, VPC egress, env and secret env | `project_id`, `region`, `name`, `image`, `args`, `port`, `health_path`, `service_account_email`, `ingress`, `invoker_iam_disabled`, `invoker_members`, `min_instances`, `max_instances`, `concurrency`, `cpu`, `memory`, `request_timeout`, `vpc_subnet_id`, `env`, `secret_env`, `secret_versions` (pins, e.g. the phone keys; others `latest`), `previous_secret_env` (an old version under a second env var, only during a key rotation), `labels`, `deletion_protection` | `name`, `uri`, `secret_refs` (which secret and version each env var reads, for tests) |
| `cloud-run-job` | A job, same pattern | `project_id`, `region`, `name`, `image`, `args`, `service_account_email`, `timeout`, `max_retries`, `cpu`, `memory`, `vpc_subnet_id`, `env`, `secret_env`, `secret_versions`, `previous_secret_env`, `invoker_members`, `labels`, `deletion_protection` | `name`, `id`, `secret_refs` |
| `cloudsql-postgres` | Postgres 17, Enterprise edition, private IP, TLS only with a Google-managed CAS server CA (certificates carry the instance DNS name, for `verify-full`), PITR, backups in the DR region, Query Insights, maintenance window | `project_id`, `name`, `region`, `backup_region`, `tier`, `high_availability`, `disk_size_gb`, `network_id`, `retained_backups` (30), `transaction_log_retention_days` (7), `database_name`, `user_name`, `password_secret_id`, `password_version`, `labels`, `deletion_protection` | `instance_name`, `connection_name`, `dns_name`, `server_ca_pem`, `private_ip`, `database_name`, `user_name`, `backup` |
| `secrets` | Secrets replicated only in India; generated (write-only) or externally written; per-secret accessors. Bumping a generated secret keeps its old version | `project_id`, `secrets`, `replica_locations`, `labels` | `ids`, `accessors` |
| `storage-bucket` | A private bucket for short-lived files: uniform access, public access prevented, no versioning or soft delete, objects deleted after N days; creator, writer (a custom role with `storage.objects.create` and `storage.objects.delete` only) and reader IAM (`object_viewers` replaces Google's default grant to project viewers) | `project_id`, `name`, `location`, `delete_after_days`, `object_creators`, `object_writers`, `writer_role_id`, `object_viewers`, `labels` | `name`, `protection` |
| `scheduler` | Cloud Scheduler jobs that run Cloud Run Jobs in Asia/Kolkata time | `project_id`, `region`, `time_zone`, `jobs`, `invoker_service_account_email`, `paused` | `names` |
| `tasks` | Cloud Tasks queues with rate limits and enqueuer IAM | `project_id`, `region`, `queues`, `enqueuers`, `logging_sampling_ratio` | `queue_ids`, `enqueuers` |
| `lb-armor` | Global HTTPS load balancer, managed certificates, SSL policy (MODERN, TLS 1.2+), host and path routing, Cloud Armor OWASP rules and per-IP limits | `project_id`, `region`, `name`, `backends`, `hosts`, `default_backend`, `iap_oauth2_client_id`, `iap_oauth2_client_secret`, `waf_rules`, `waf_preview`, `general_rate_limit`, `sensitive_path_prefixes`, `sensitive_rate_limit` | `ip_address`, `backend_service_names`, `backend_service_ids`, `security_policy_id` |
| `iap` | IAP on admin backend services and Cloud Run services; allow-list | `project_id`, `region`, `backend_services`, `cloud_run_services`, `allowed_members` | `iap_service_agent` |
| `logging` | India log bucket (400 days) and the `_Default` sink redirected to it | `project_id`, `region`, `bucket_id`, `retention_days` | `bucket_id` |
| `monitoring` | Email channels, uptime checks, request-based SLOs with burn-rate alerts, Cloud SQL CPU and disk alerts, alerts on jobs that keep failing and on one-time codes that fail to send, budget | `project_id`, `notification_emails`, `uptime_checks`, `slo_services`, `cloudsql_instance`, `job_failure_alerts`, `otp_send_failures`, `otp_sends_per_hour`, `billing_account`, `budget` | `notification_channel_ids` |

**Environment root** variables: `project_id`, `ops_project_id`, `billing_account`, `notification_emails`, `admin_allowed_members`, `iap_oauth2_client_id`, `iap_oauth2_client_secret`. Outputs: `load_balancer_ip`, `dns_records`, `nat_egress_ips`, `db_connection_name`, `service_accounts`. **Bootstrap** variables: `billing_account`, `org_id`, `region`, `project_ids`, `state_bucket`, `github_repository`, `github_repository_id`; outputs: `project_ids`, `state_bucket`, `workload_identity_provider`, `ci_service_accounts`, `registry_url`.

## 6. Environments

- `envs/*/main.tf` is **identical** in staging and prod; `env.tf` holds every difference (region, hosts, SQL tier and HA, Cloud Run sizes, WAF preview, budget) ([environments §3](environments.md#3-what-differs-between-staging-and-prod)).
- `imports.tf` adopts the `_Default` log sink that every project already has, so the logging module can redirect it.
- Backend: GCS bucket `paisaroll-ops-tfstate`, prefix `envs/<env>`.
- **Module versions:** environments use local module paths for now. Once the repo is on GitHub, prod moves to `git::…//infra/terraform/modules/<m>?ref=modules-vX.Y.Z` tags so staging can run ahead (WS4 `infra/README.md`). Plan §7 asks for pinned module versions; until the move, prod and staging always use the same module code.

## 7. Naming and labels

| Thing | Pattern | Examples |
|---|---|---|
| Projects | `paisaroll-<ops\|staging\|prod>` (**Proposed**) | `paisaroll-prod` |
| Runtime service accounts | `run-<service>`, plus `run-jobs`, `run-migrate` (the `migrate` job), `run-privacy` (the `privacy-requests` job), `run-smoke` (deploy smoke test), `scheduler-invoker`, `tasks-invoker` | `run-api`, `run-jobs` |
| CI service accounts | `tf-plan`, `tf-apply-<env>`, `deploy-<env>` | `deploy-prod` |
| Cloud Run services and jobs | Lower-case, hyphenated, same in every env | `statement-parser`, `salary-credit` |
| Secrets | Lower-case, hyphenated | `phone-hmac-key` |
| Queues | Lower-case, hyphenated | `push-fanout` |
| Network, database, LB | `paisaroll`, `paisaroll-pg` (the instance name is `sql.instance_name` in `env.tf`, so a restore can cut over to a clone) | — |
| Buckets | `<project>-<purpose>` | `paisaroll-prod-exports` |
| Labels | `app = "paisaroll"`, `env = "<env>"` on every labellable resource | — |

## 8. Plan and apply

All through `infra.yml` ([cicd §4](cicd.md#4-infrayml)):

| When | What runs | Account |
|---|---|---|
| PR touching `infra/**` or workflows | Static checks; plan for staging and prod, posted on the PR | `tf-plan` (`-lock=false`) |
| Merge to `main` | Static checks; plan with lock; apply exactly that plan to staging | `tf-apply-staging` |
| Manual run on `main`, env `prod`, `plan` then `apply` | Plan; then apply exactly the saved plan | `tf-plan` / `tf-apply-prod` |

Terraform ignores each Cloud Run service's `image` and `traffic` after creation, so applies never undo or roll back deploys (WS4).

## 9. Drift detection

`security.yml` runs a read-only plan for staging and prod every Monday at 09:00 IST and on demand. Any difference fails the job: either someone changed GCP outside Terraform, or `main` holds an unapplied change (WS4; ADR 0401). A break-glass change during an incident must be back-ported the same day ([incident-response §6](../engineering/runbooks/incident-response.md#6-containment-playbooks)).

## 10. Checks

```bash
infra/scripts/check.sh            # fmt, validate, test, tflint, checkov, actionlint (Docker required)
infra/scripts/check.sh validate   # or fmt | validate | test | tflint | checkov | actionlint
```

Pins (ADR 0400, 0401): Terraform 1.17.3, TFLint 0.66.0 with the Google ruleset 0.41.0, Checkov 3.4.14, actionlint 1.7.12, OSV-Scanner 2.7.1, all as Docker images pinned by digest; providers `google` and `google-beta` `~> 8.12.0`, `random` `~> 3.9.0`, with lock files for linux and darwin on amd64 and arm64. Every Checkov skip is annotated next to the resource with its reason (ADR 0400 lists them).

## 11. Adding a resource

1. Find the module that owns the concern; add a module only if none fits (one concern per module, typed variables with descriptions, outputs).
2. Add it to `envs/*/main.tf` (identical in both). Put any value that differs by environment in each `env.tf`.
3. Grant IAM at the narrowest scope to the one service account that needs it, and add it to `envs/*/tests/least_privilege.tftest.hcl` and the table in [security §4](../engineering/security.md#4-identity-and-access-iam).
4. Label it (`app`, `env`).
5. Run `infra/scripts/check.sh all`; annotate any unavoidable Checkov skip with a reason.
6. Open a PR; read both plans in the PR comments.
7. After merge, check the staging apply; then run the prod plan and apply by manual dispatch.
8. Update `infra/README.md`, this doc and [environments](environments.md) if the change is visible to other workstreams.

## 12. Before GCP billing exists (D14)

WS4 writes and statically checks everything; nothing is applied (plan §7). The day billing is ready:

1. **Bootstrap** (owner, own `gcloud` login, explicit OK): fill `terraform.tfvars` from the example, `terraform init && terraform plan`, review, `terraform apply`, then migrate the state into the new bucket (WS4 `infra/README.md`).
2. **Set the repository variables** from bootstrap outputs ([cicd §8](cicd.md#8-secrets-and-variables-inventory)). Until `GCP_WIF_PROVIDER` exists, workflows run static checks only.
3. **First environment apply** through `infra.yml` (staging on merge, prod by manual run).
4. **Add third-party secret values** as new versions (they start as `UNSET`).
5. **DNS:** create the A records (and the CAA record if CAA records already exist) by hand, because the DNS host is unknown (Q7). Certificates turn active 15–60 minutes later.
6. **First deploy** replaces Google's placeholder images (`deploy-services.yml`).

## 13. Proposed values awaiting confirmation

From WS4 `infra/README.md` (Q11 unless noted):

| Value | Where |
|---|---|
| Project IDs, state bucket name | `bootstrap/variables.tf` |
| Staging hostnames | `envs/staging/env.tf` |
| Budgets ₹40,000 prod, ₹10,000 staging | `envs/*/env.tf` |
| Weekly check-in Sunday 19:00 (Q3); privacy runs hourly | `envs/*/main.tf` |
| Secret names and env-var contract; entry files `dist/{server,admin,worker,migrate,jobs}.js` | `envs/*/main.tf` (WS2 confirms) |
| Queues `push-fanout`, `exports` (`statement-parse` was dropped in 96c7fc5, as on `ws4/infra`; lands on `main` with WS4's PR) | `envs/*/main.tf` (WS2, WS6) |
| Per-IP limits: 1,200 a minute overall; 30 a minute on `/auth/otp/` | `modules/lb-armor` |
| Admin API path `/admin/*` on `admin.` | `envs/*/main.tf` (WS10) |
| statement-parser concurrency 2, 2 GiB (Q10) | `envs/*/env.tf`, `envs/*/main.tf` (WS5) |

## 14. Where this differs from the plan, or needs work

| Point | Detail | Owner |
|---|---|---|
| Module pinning | Plan §7 says envs pin module versions; today both use local paths until the repo is on GitHub (§6) | WS4 |
| DNS | Plan §7 wants DNS in Terraform where the provider allows; it is manual until Q7 is answered | Owner, WS4 |
| `push-fanout` rate | 100 dispatches/s × messages per task must stay under Expo's 600/s (architecture §7) | WS4, WS6 |
| Restore tooling | A normally idle repair job for reaching restored instances ([database-restore §4](../engineering/runbooks/database-restore.md#4-clone-to-a-point-in-time)) | WS4 |
| Regional DR | Environments are pinned to `asia-south1`; no written procedure to run in `asia-south2` | WS4 |
| Job-success and OTP-delivery alerts | Not yet in `monitoring`, except `privacy-requests` failing 3 runs in a row and codes the provider refuses ([observability §3.1](../engineering/observability.md#31-service-level-objectives)) | WS4 |
