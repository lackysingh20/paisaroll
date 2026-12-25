output "notification_channel_ids" {
  description = "Notification channel IDs."
  value       = local.channels
}

output "watched_jobs" {
  description = "Jobs with an alert, by kind: a failed run, and no successful run in the window."
  value = {
    failures    = keys(google_monitoring_alert_policy.job_failures)
    missed_runs = keys(google_monitoring_alert_policy.job_missed_runs)
  }
}
