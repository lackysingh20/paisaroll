# The alert on a provider refusing one-time codes (otp-provider-outage.md section 2). Plan only, with a
# mock provider: no GCP.
mock_provider "google" {}

variables {
  project_id          = "test"
  notification_emails = ["alerts@example.com"]
  billing_account     = "000000-000000-000000"
  budget              = { amount = 1, currency_code = "INR" }
}

run "off_by_default" {
  command = plan

  assert {
    condition     = length(google_logging_metric.otp_sends) == 0 && length(google_monitoring_alert_policy.otp_send_failures) == 0
    error_message = "No metric and no alert unless a service is named."
  }
}

run "one_in_five_failing_alerts" {
  command = plan

  variables {
    otp_send_failures = { service = "api", ratio = 0.2 }
  }

  assert {
    condition     = google_logging_metric.otp_sends[0].filter == "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"api\" AND jsonPayload.code=(\"otp_sent\" OR \"otp_send_failed\")"
    error_message = "Only real sends count: a code withheld because the number has no account is neither."
  }

  assert {
    condition     = google_logging_metric.otp_sends[0].label_extractors == tomap({ result = "EXTRACT(jsonPayload.code)" })
    error_message = "The metric keeps the result and nothing else from the log line."
  }

  assert {
    condition = (
      google_monitoring_alert_policy.otp_send_failures[0].conditions[0].condition_threshold[0].threshold_value == 0.2 &&
      google_monitoring_alert_policy.otp_send_failures[0].conditions[0].condition_threshold[0].aggregations[0].alignment_period == "300s" &&
      google_monitoring_alert_policy.otp_send_failures[0].conditions[0].condition_threshold[0].denominator_aggregations[0].alignment_period == "300s"
    )
    error_message = "Failed sends over all sends, both over the same 5 minutes."
  }
}
