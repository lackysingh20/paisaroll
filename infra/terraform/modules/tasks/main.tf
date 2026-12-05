# Cloud Tasks queues for per-user async work handled by the worker service.
resource "google_cloud_tasks_queue" "this" {
  for_each = var.queues

  project  = var.project_id
  location = var.region
  name     = each.key

  rate_limits {
    max_dispatches_per_second = each.value.max_dispatches_per_second
    max_concurrent_dispatches = each.value.max_concurrent_dispatches
  }

  retry_config {
    max_attempts       = each.value.max_attempts
    min_backoff        = "5s"
    max_backoff        = "600s"
    max_doublings      = 5
    max_retry_duration = each.value.max_retry_duration
  }

  stackdriver_logging_config {
    sampling_ratio = var.logging_sampling_ratio
  }
}

locals {
  enqueuer_grants = merge([
    for q in keys(var.queues) : {
      for m in var.enqueuers : "${q}|${m}" => { queue = q, member = m }
    }
  ]...)
}

resource "google_cloud_tasks_queue_iam_member" "enqueuers" {
  for_each = local.enqueuer_grants

  project  = var.project_id
  location = var.region
  name     = google_cloud_tasks_queue.this[each.value.queue].name
  role     = "roles/cloudtasks.enqueuer"
  member   = each.value.member
}
