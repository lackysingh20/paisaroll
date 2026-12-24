output "emails" {
  description = "Service account emails keyed by account ID."
  value       = { for k, sa in google_service_account.this : k => sa.email }
}

output "members" {
  description = "IAM members (serviceAccount:...) keyed by account ID."
  value       = { for k, sa in google_service_account.this : k => sa.member }
}

output "grants" {
  description = "What each account holds and who may use it: project roles, who may act as it, who may sign as it. Read by the least-privilege test."
  value = {
    project_roles  = { for sa, cfg in var.service_accounts : sa => sort(cfg.project_roles) }
    act_as         = { for sa in keys(var.service_accounts) : sa => sort([for g in local.act_as_grants : g.member if g.sa == sa]) }
    token_creators = { for sa, cfg in var.service_accounts : sa => sort(cfg.token_creator_members) }
  }
}
