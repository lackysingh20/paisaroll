output "services" {
  description = "Enabled API service names. Depend on this output to order resources after API enablement."
  value       = [for s in google_project_service.this : s.service]
}
