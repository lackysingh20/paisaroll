# The alert on a scheduled job that keeps failing (retention.md section 7.3). Plan only, with a
# mock provider: no GCP.
mock_provider "google" {}

variables {
  project_id          = "test"
  notification_emails = ["alerts@example.com"]
  billing_account     = "000000-000000-000000"
  budget              = { amount = 1, currency_code = "INR" }
}

run "no_job_alerts_by_default" {
  command = plan

  assert {
    condition     = length(google_monitoring_alert_policy.job_failures) == 0
    error_message = "No job is watched unless it is listed."
  }
}

run "three_failed_erasure_runs_alert" {
  command = plan

  variables {
    job_failure_alerts = {
      "privacy-requests" = { failures = 3, window = "10800s", runbook = "docs/infra/runbooks/rerun-scheduled-job.md" }
    }
  }

  assert {
    condition     = google_monitoring_alert_policy.job_failures["privacy-requests"].conditions[0].condition_threshold[0].filter == "metric.type=\"run.googleapis.com/job/completed_execution_count\" AND resource.type=\"cloud_run_job\" AND resource.label.\"job_name\"=\"privacy-requests\" AND metric.label.\"result\"=\"failed\""
    error_message = "The alert counts failed executions of that job only."
  }

  assert {
    condition = (
      google_monitoring_alert_policy.job_failures["privacy-requests"].conditions[0].condition_threshold[0].comparison == "COMPARISON_GT" &&
      google_monitoring_alert_policy.job_failures["privacy-requests"].conditions[0].condition_threshold[0].threshold_value == 2 &&
      google_monitoring_alert_policy.job_failures["privacy-requests"].conditions[0].condition_threshold[0].duration == "0s"
    )
    error_message = "The third failure alerts, at once; the second does not."
  }

  assert {
    condition = (
      google_monitoring_alert_policy.job_failures["privacy-requests"].conditions[0].condition_threshold[0].aggregations[0].alignment_period == "10800s" &&
      google_monitoring_alert_policy.job_failures["privacy-requests"].conditions[0].condition_threshold[0].aggregations[0].per_series_aligner == "ALIGN_SUM"
    )
    error_message = "Failures are summed over the window."
  }
}
