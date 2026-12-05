# infra: conventions

Terraform for GCP and the local Docker Compose stack.

- **Owner:** WS4.
- **Docs:** `docs/infra/`.
- **Brief:** `docs/plans/workstreams/WS-4.md`.

## Regions and projects

- Region is `asia-south1` (Mumbai). Backups and DR go to `asia-south2` (Delhi).
- Staging and prod are separate GCP projects.

## Rules

- **Everything in Terraform.** Every cloud resource is Terraform; no console changes. A scheduled `plan` catches drift.
- **Never run `terraform apply` locally.**
  - Apply runs from GitHub Actions.
  - The one-time `bootstrap/` apply needs the owner's explicit OK.
  - `plan`, `fmt`, `validate`, tflint and checkov are always fine to run.
- **No service-account keys anywhere.** GitHub reaches GCP through Workload Identity Federation.
- **Never commit** state, real `*.tfvars` files, keys or `.env*` files. Commit `*.tfvars.example` instead.
- **Modules are small and single-purpose,** with typed variables, descriptions and outputs. Envs pin module versions.
- **Logs** go to asia-south1 buckets with retention of at least 365 days. DPDP requires at least 1 year; CERT-In requires 180 days kept in India. No PII in logs.
- **Least privilege.** One service account per service. Grant roles at the narrowest scope that works.

## Checks before you report done

```bash
terraform fmt -check -recursive
terraform init -backend=false && terraform validate   # in each root module
tflint --recursive
checkov -d infra/terraform
```
