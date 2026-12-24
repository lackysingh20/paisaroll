output "name" {
  description = "Job name."
  value       = google_cloud_run_v2_job.this.name
}

output "id" {
  description = "Job resource ID."
  value       = google_cloud_run_v2_job.this.id
}

output "secret_refs" {
  description = "What each secret env var reads, as \"secret:version\". Names only; for tests of the wiring."
  value = {
    for e in google_cloud_run_v2_job.this.template[0].template[0].containers[0].env : e.name => "${e.value_source[0].secret_key_ref[0].secret}:${e.value_source[0].secret_key_ref[0].version}"
    if length(e.value_source) > 0
  }
}
