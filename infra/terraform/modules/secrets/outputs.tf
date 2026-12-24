output "ids" {
  description = "Secret resource IDs keyed by secret ID."
  value       = { for k, s in google_secret_manager_secret.this : k => s.id }
}

output "accessors" {
  description = "Members that may read each secret, keyed by secret ID. Read by the least-privilege test."
  value       = { for id, s in var.secrets : id => sort(s.accessors) }
}
