# A private bucket for short-lived files (for example data exports, which hold personal data).
# Objects are deleted after delete_after_days, with no versions and no soft delete, so no copy
# outlives the lifecycle rule or an erasure.
resource "google_storage_bucket" "this" {
  #checkov:skip=CKV_GCP_62:Bucket access is recorded by Data Access audit logs; a second access-log bucket adds cost without new information.
  #checkov:skip=CKV_GCP_78:Versioning would keep copies of personal data after the lifecycle rule or an erasure deletes them.
  project                     = var.project_id
  name                        = var.name
  location                    = var.location
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false
  labels                      = var.labels

  versioning {
    enabled = false
  }

  soft_delete_policy {
    retention_duration_seconds = 0
  }

  lifecycle_rule {
    condition {
      age = var.delete_after_days
    }
    action {
      type = "Delete"
    }
  }
}

resource "google_storage_bucket_iam_member" "creators" {
  for_each = toset(var.object_creators)

  bucket = google_storage_bucket.this.name
  role   = "roles/storage.objectCreator"
  member = each.value
}

resource "google_storage_bucket_iam_member" "viewers" {
  for_each = toset(var.object_viewers)

  bucket = google_storage_bucket.this.name
  role   = "roles/storage.objectViewer"
  member = each.value
}
