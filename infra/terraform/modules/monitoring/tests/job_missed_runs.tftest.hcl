# The alert on a scheduled job that did not succeed in its window (observability.md section 3.1).
# Plan only, with a mock provider: no GCP.
mock_provider "google" {}

variables {
  project_id          = "test"
  notification_emails = ["alerts@example.com"]
  billing_account     = "000000-000000-000000"
  budget              = { amount = 1, currency_code = "INR" }
}

run "no_missed_run_alerts_by_default" {
  command = plan

  assert {
    condition     = length(google_monitoring_alert_policy.job_missed_runs) == 0
    error_message = "No job is watched unless it is listed."
  }
}

run "each_kind_of_schedule" {
  command = plan

  variables {
    job_missed_run_alerts = {
      "cycle-close"            = { schedule = "10 0 * * *", runbook = "docs/x.md#a" }
      "bill-reminders"         = { schedule = "0 10 * * *", runbook = "docs/x.md#a" }
      "weekly-checkin"         = { schedule = "0 19 * * 0", runbook = "docs/x.md#a" }
      "privacy-requests"       = { schedule = "0 * * * *", runbook = "docs/x.md#a" }
      "notifications-dispatch" = { schedule = "*/5 * * * *", runbook = "docs/x.md#a" }
    }
  }

  # 00:10 IST is 18:40 UTC, 67200 seconds into the UTC day.
  assert {
    condition     = google_monitoring_alert_policy.job_missed_runs["cycle-close"].conditions[0].condition_prometheus_query_language[0].query == "(sum(increase(run_googleapis_com:job_completed_execution_count{monitored_resource=\"cloud_run_job\",job_name=\"cycle-close\",result=\"succeeded\"}[48600s])) or vector(0)) == 0 and on() ((vector(time()) - 67200) % 86400 >= 5400) and on() ((vector(time()) - 67200) % 86400 < 48600)"
    error_message = "A daily job alerts from 90 minutes after its slot, for 12 hours, until it succeeds."
  }

  # 10:00 IST is 04:30 UTC.
  assert {
    condition     = strcontains(google_monitoring_alert_policy.job_missed_runs["bill-reminders"].conditions[0].condition_prometheus_query_language[0].query, "(vector(time()) - 16200) % 86400 >= 5400")
    error_message = "A daytime job is read in IST too."
  }

  # Sunday 19:00 IST is Sunday 13:30 UTC. Unix time starts on a Thursday, so Sunday is day 3.
  assert {
    condition     = strcontains(google_monitoring_alert_policy.job_missed_runs["weekly-checkin"].conditions[0].condition_prometheus_query_language[0].query, "(vector(time()) - 307800) % 604800 >= 5400")
    error_message = "A weekly job is only expected on its day."
  }

  assert {
    condition     = endswith(google_monitoring_alert_policy.job_missed_runs["privacy-requests"].conditions[0].condition_prometheus_query_language[0].query, "[10800s])) or vector(0)) == 0")
    error_message = "An hourly job alerts after 3 hours without a success, at any time."
  }

  assert {
    condition     = endswith(google_monitoring_alert_policy.job_missed_runs["notifications-dispatch"].conditions[0].condition_prometheus_query_language[0].query, "[900s])) or vector(0)) == 0")
    error_message = "A job every 5 minutes alerts after 15 minutes without a success."
  }

  assert {
    condition     = google_monitoring_alert_policy.job_missed_runs["cycle-close"].documentation[0].content == "See docs/x.md#a."
    error_message = "The email links to the runbook."
  }
}

run "refuses_a_schedule_it_cannot_read" {
  command = plan

  variables {
    job_missed_run_alerts = {
      "twice-a-day" = { schedule = "0 1,13 * * *", runbook = "docs/x.md#a" }
    }
  }

  expect_failures = [var.job_missed_run_alerts]
}
