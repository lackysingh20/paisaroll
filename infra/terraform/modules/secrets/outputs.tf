output "ids" {
  description = "Secret resource IDs keyed by secret ID."
  value       = { for k, s in google_secret_manager_secret.this : k => s.id }
}
