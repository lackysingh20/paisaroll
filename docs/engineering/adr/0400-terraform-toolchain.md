# ADR 0400: Terraform toolchain, pins and accepted check exceptions

- **Status:** Accepted (WS4), 2026-12-05
- **Owner:** WS4

## Decision

- **Tool versions.** These are pinned and run from Docker images, so the owner's Mac and CI use identical versions and nothing is installed on the host (owner's choice, 2026-12-05):

  | Tool | Pin |
  |---|---|
  | Terraform | `hashicorp/terraform:1.17.3` (pulled from `public.ecr.aws`) |
  | TFLint | `ghcr.io/terraform-linters/tflint:v0.66.0`, with `tflint-ruleset-google` 0.41.0 |
  | Checkov | `bridgecrew/checkov:3.4.14` (pulled from `ghcr.io/bridgecrewio`) |

  Each image is pinned by tag and multi-arch digest in `infra/scripts/images.sh` (ADR 0401). All checks run through `infra/scripts/check.sh`.
- **Providers:**
  - `hashicorp/google` and `google-beta` `~> 8.12.0`, and `hashicorp/random` `~> 3.9.0`.
  - Lock files are committed for root modules with linux/darwin × amd64/arm64 hashes.
  - Only the IAP service-identity resource uses `google-beta`.
- **Secrets never enter Terraform state.** Generated values (DB password, signing and HMAC keys) use `ephemeral "random_password"` with write-only `*_wo` arguments. The read-only plan account therefore needs no secret access.
- **Accepted Checkov exceptions.** Each is annotated in code:

  | Check | Why it's skipped |
  |---|---|
  | CKV_GCP_6 (Cloud SQL client certificates) | TLS is enforced (`ENCRYPTED_ONLY`) on a private-IP-only instance. Client-certificate mode would force the Cloud SQL connector library on the API. Revisit with WS2 if they adopt the connector, which would also allow IAM database auth with no password. |
  | CKV2_GCP_13 (`log_duration`) | Logs every query, millions of lines a day. Query Insights covers latency. |
  | CKV_GCP_79 (latest Postgres) | Postgres 17 is fixed by the master plan. |
  | CKV_GCP_84 (CMEK on Artifact Registry) | Images hold no user data. Google-managed keys are enough. |
  | CKV_GCP_125 (GitHub OIDC trust) | The condition pins `repository`, `repository_owner` and `repository_id`, and each account's binding restricts ref and event. Checkov only recognises literal `sub` equality. |
  | CKV_GCP_62 (state-bucket access logs) | Data Access audit logs already record access. |

## Consequences

- **Upgrades.** A tool upgrade is a one-line change in `infra/scripts/images.sh`. Provider upgrades need `terraform providers lock` for all four platforms.
- **Docker required.** Local checks need Docker Desktop running.
