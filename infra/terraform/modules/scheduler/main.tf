# Cloud Scheduler entries that start Cloud Run jobs through the Cloud Run
# Admin API, authenticated as a dedicated invoker service account.
resource "google_cloud_scheduler_job" "this" {
  for_each = var.jobs

  project     = var.project_id
  region      = var.region
  name        = each.key
  description = each.value.description
  schedule    = each.value.schedule
  time_zone   = var.time_zone
  paused      = var.paused

  attempt_deadline = "320s"

  retry_config {
    retry_count          = 3
    min_backoff_duration = "30s"
    max_backoff_duration = "600s"
  }

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.region}/jobs/${each.value.cloud_run_job}:run"

    oauth_token {
      service_account_email = var.invoker_service_account_email
      scope                 = "https://www.googleapis.com/auth/cloud-platform"
    }
  }
}
