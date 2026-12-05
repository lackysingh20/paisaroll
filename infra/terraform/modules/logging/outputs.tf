output "bucket_id" {
  description = "Log bucket resource ID."
  value       = google_logging_project_bucket_config.india.id
}
