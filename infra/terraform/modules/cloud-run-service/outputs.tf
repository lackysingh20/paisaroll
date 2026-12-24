output "name" {
  description = "Service name."
  value       = google_cloud_run_v2_service.this.name
}

output "uri" {
  description = "Service URL (run.app)."
  value       = google_cloud_run_v2_service.this.uri
}

output "secret_refs" {
  description = "What each secret env var reads, as \"secret:version\". Names only; for tests of the wiring."
  value = {
    for e in google_cloud_run_v2_service.this.template[0].containers[0].env : e.name => "${e.value_source[0].secret_key_ref[0].secret}:${e.value_source[0].secret_key_ref[0].version}"
    if length(e.value_source) > 0
  }
}
