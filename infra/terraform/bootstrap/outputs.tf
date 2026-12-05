output "project_ids" {
  description = "Project IDs keyed by ops, staging and prod."
  value       = { for k, p in google_project.this : k => p.project_id }
}

output "state_bucket" {
  description = "Terraform state bucket. Environments use prefixes envs/staging and envs/prod."
  value       = google_storage_bucket.state.name
}

output "workload_identity_provider" {
  description = "Value for google-github-actions/auth `workload_identity_provider` (GitHub variable GCP_WIF_PROVIDER)."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "ci_service_accounts" {
  description = "CI service account emails (GitHub variables GCP_SA_*)."
  value       = { for k, sa in google_service_account.ci : k => sa.email }
}

output "registry_url" {
  description = "Docker registry URL for every image."
  value       = module.registry.repository_url
}
