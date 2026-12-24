# Uptime checks, request-based SLOs with burn-rate alerts, Cloud SQL
# saturation alerts, failing-job alerts and a billing budget, all notifying the same channels.
data "google_project" "this" {
  project_id = var.project_id
}

resource "google_monitoring_notification_channel" "email" {
  for_each = toset(var.notification_emails)

  project      = var.project_id
  display_name = "Email ${each.value}"
  type         = "email"
  labels = {
    email_address = each.value
  }
}

locals {
  channels = [for c in google_monitoring_notification_channel.email : c.id]
}

# ---------- Uptime ----------
resource "google_monitoring_uptime_check_config" "this" {
  for_each = var.uptime_checks

  project      = var.project_id
  display_name = each.key
  timeout      = "10s"
  period       = "60s"

  http_check {
    path         = each.value.path
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project_id
      host       = each.value.host
    }
  }
}

resource "google_monitoring_alert_policy" "uptime" {
  for_each = var.uptime_checks

  project               = var.project_id
  display_name          = "Uptime failing: ${each.key}"
  combiner              = "OR"
  notification_channels = local.channels

  conditions {
    display_name = "Uptime check failed from 2+ locations"
    condition_threshold {
      filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.label.check_id=\"${google_monitoring_uptime_check_config.this[each.key].uptime_check_id}\" AND resource.type=\"uptime_url\""
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "300s"

      aggregations {
        alignment_period     = "1200s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.*"]
      }
    }
  }

  documentation {
    content   = "See docs/engineering/runbooks/ for the outage runbook."
    mime_type = "text/markdown"
  }
}

# ---------- SLOs (Cloud Run request metrics) ----------
resource "google_monitoring_custom_service" "this" {
  for_each = var.slo_services

  project      = var.project_id
  service_id   = "cloud-run-${each.key}"
  display_name = "Cloud Run ${each.key}"
}

locals {
  run_filter = { for k, _ in var.slo_services : k => "resource.type=\"cloud_run_revision\" AND resource.label.\"service_name\"=\"${k}\"" }
}

resource "google_monitoring_slo" "availability" {
  for_each = var.slo_services

  project             = var.project_id
  service             = google_monitoring_custom_service.this[each.key].service_id
  slo_id              = "availability"
  display_name        = "${each.key}: ${each.value.availability_goal * 100}% of requests are not 5xx"
  goal                = each.value.availability_goal
  rolling_period_days = 28

  request_based_sli {
    good_total_ratio {
      total_service_filter = "metric.type=\"run.googleapis.com/request_count\" AND ${local.run_filter[each.key]}"
      bad_service_filter   = "metric.type=\"run.googleapis.com/request_count\" AND ${local.run_filter[each.key]} AND metric.label.\"response_code_class\"=\"5xx\""
    }
  }
}

resource "google_monitoring_slo" "latency" {
  for_each = var.slo_services

  project             = var.project_id
  service             = google_monitoring_custom_service.this[each.key].service_id
  slo_id              = "latency"
  display_name        = "${each.key}: ${each.value.latency_goal * 100}% of requests under ${each.value.latency_threshold_ms} ms"
  goal                = each.value.latency_goal
  rolling_period_days = 28

  request_based_sli {
    distribution_cut {
      distribution_filter = "metric.type=\"run.googleapis.com/request_latencies\" AND ${local.run_filter[each.key]}"
      range {
        max = each.value.latency_threshold_ms
      }
    }
  }
}

locals {
  slos = merge(
    { for k, s in google_monitoring_slo.availability : "${k}-availability" => s.id },
    { for k, s in google_monitoring_slo.latency : "${k}-latency" => s.id },
  )
}

# Multi-window burn-rate alerts (Google SRE workbook): fast burn pages,
# slow burn warns.
resource "google_monitoring_alert_policy" "burn_rate" {
  for_each = local.slos

  project               = var.project_id
  display_name          = "SLO burn: ${each.key}"
  combiner              = "OR"
  notification_channels = local.channels

  conditions {
    display_name = "Fast burn (1h window, 14.4x)"
    condition_threshold {
      filter          = "select_slo_burn_rate(\"${each.value}\", \"3600s\")"
      comparison      = "COMPARISON_GT"
      threshold_value = 14.4
      duration        = "0s"
    }
  }

  conditions {
    display_name = "Slow burn (6h window, 6x)"
    condition_threshold {
      filter          = "select_slo_burn_rate(\"${each.value}\", \"21600s\")"
      comparison      = "COMPARISON_GT"
      threshold_value = 6
      duration        = "0s"
    }
  }

  documentation {
    content   = "Error budget is burning. See docs/engineering/runbooks/."
    mime_type = "text/markdown"
  }
}

# ---------- Cloud SQL saturation ----------
resource "google_monitoring_alert_policy" "cloudsql" {
  for_each = var.cloudsql_instance == null ? {} : {
    cpu  = { metric = "cloudsql.googleapis.com/database/cpu/utilization", threshold = 0.8 }
    disk = { metric = "cloudsql.googleapis.com/database/disk/utilization", threshold = 0.85 }
  }

  project               = var.project_id
  display_name          = "Cloud SQL ${each.key} high"
  combiner              = "OR"
  notification_channels = local.channels

  conditions {
    display_name = "${each.key} above ${each.value.threshold * 100}% for 10 minutes"
    condition_threshold {
      filter          = "metric.type=\"${each.value.metric}\" AND resource.type=\"cloudsql_database\" AND resource.label.\"database_id\"=\"${var.project_id}:${var.cloudsql_instance}\""
      comparison      = "COMPARISON_GT"
      threshold_value = each.value.threshold
      duration        = "600s"

      aggregations {
        alignment_period   = "60s"
        per_series_aligner = "ALIGN_MEAN"
      }
    }
  }
}

# ---------- Scheduled jobs that keep failing ----------
# Counts executions, not task attempts, so a run that succeeds on its own retry is not a failure.
resource "google_monitoring_alert_policy" "job_failures" {
  for_each = var.job_failure_alerts

  project               = var.project_id
  display_name          = "Job failing: ${each.key}"
  combiner              = "OR"
  notification_channels = local.channels

  conditions {
    display_name = "${each.value.failures} failed runs of ${each.key}"
    condition_threshold {
      filter          = "metric.type=\"run.googleapis.com/job/completed_execution_count\" AND resource.type=\"cloud_run_job\" AND resource.label.\"job_name\"=\"${each.key}\" AND metric.label.\"result\"=\"failed\""
      comparison      = "COMPARISON_GT"
      threshold_value = each.value.failures - 1
      duration        = "0s"

      aggregations {
        alignment_period   = each.value.window
        per_series_aligner = "ALIGN_SUM"
      }
    }
  }

  documentation {
    content   = "See ${each.value.runbook}."
    mime_type = "text/markdown"
  }
}

# ---------- Budget ----------
resource "google_billing_budget" "this" {
  billing_account = var.billing_account
  display_name    = "${var.project_id} monthly"

  budget_filter {
    projects = ["projects/${data.google_project.this.number}"]
  }

  amount {
    specified_amount {
      currency_code = var.budget.currency_code
      units         = tostring(var.budget.amount)
    }
  }

  dynamic "threshold_rules" {
    for_each = var.budget.alert_thresholds
    content {
      threshold_percent = threshold_rules.value
    }
  }

  threshold_rules {
    threshold_percent = 1.0
    spend_basis       = "FORECASTED_SPEND"
  }

  all_updates_rule {
    monitoring_notification_channels = local.channels
    disable_default_iam_recipients   = false
  }
}
