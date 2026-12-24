# The PROPOSED alert on a surge of one-time codes (otp-provider-outage.md section 5). Plan only, with
# a mock provider: no GCP. The 500 is this test's own number, not a proposal.
mock_provider "google" {}

variables {
  project_id          = "test"
  notification_emails = ["alerts@example.com"]
  billing_account     = "000000-000000-000000"
  budget              = { amount = 1, currency_code = "INR" }
  otp_send_failures   = { service = "api", ratio = 0.2 }
}

run "off_until_there_is_a_number" {
  command = plan

  assert {
    condition     = length(google_monitoring_alert_policy.otp_send_surge) == 0
    error_message = "No number, no alert."
  }
}

run "counts_every_send_in_the_hour" {
  command = plan

  variables {
    otp_sends_per_hour = 500
  }

  assert {
    condition = (
      google_monitoring_alert_policy.otp_send_surge[0].conditions[0].condition_threshold[0].threshold_value == 500 &&
      google_monitoring_alert_policy.otp_send_surge[0].conditions[0].condition_threshold[0].aggregations[0].alignment_period == "3600s"
    )
    error_message = "The set number, over an hour."
  }

  assert {
    condition     = !strcontains(google_monitoring_alert_policy.otp_send_surge[0].conditions[0].condition_threshold[0].filter, "result")
    error_message = "Refused sends count too: an attack that empties the balance must still show."
  }
}

run "needs_the_metric" {
  command = plan

  variables {
    otp_send_failures  = null
    otp_sends_per_hour = 500
  }

  expect_failures = [var.otp_sends_per_hour]
}
