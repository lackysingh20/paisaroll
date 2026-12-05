output "names" {
  description = "Scheduler job names."
  value       = [for j in google_cloud_scheduler_job.this : j.name]
}
