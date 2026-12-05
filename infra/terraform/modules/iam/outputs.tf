output "emails" {
  description = "Service account emails keyed by account ID."
  value       = { for k, sa in google_service_account.this : k => sa.email }
}

output "members" {
  description = "IAM members (serviceAccount:...) keyed by account ID."
  value       = { for k, sa in google_service_account.this : k => sa.member }
}
