output "ip_address" {
  description = "Global IPv4 address. Point every hostname's A record here."
  value       = google_compute_global_address.this.address
}

output "backend_service_names" {
  description = "Backend service names keyed by backend short name."
  value       = { for k, b in google_compute_backend_service.this : k => b.name }
}

output "security_policy_id" {
  description = "Cloud Armor policy ID."
  value       = google_compute_security_policy.this.id
}

output "backend_service_ids" {
  description = "Numeric backend service IDs keyed by backend short name (IAP JWT audience)."
  value       = { for k, b in google_compute_backend_service.this : k => b.generated_id }
}
