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

# Google gives a new uniform-access bucket a default grant of this role to everyone with the
# project's viewer role, which includes the Terraform plan account pull requests use. The binding
# is authoritative: only object_viewers keep it. Read by name; no list.
resource "google_storage_bucket_iam_binding" "readers" {
  bucket  = google_storage_bucket.this.name
  role    = "roles/storage.legacyObjectReader"
  members = var.object_viewers
}

# Create and delete, no read or list: what a writer needs to replace an object (an overwrite
# deletes the old one) and to delete files when they expire or the account is erased.
# roles/storage.objectCreator has no delete; roles/storage.objectUser adds read and list.
resource "google_project_iam_custom_role" "writer" {
  count = length(var.object_writers) > 0 ? 1 : 0

  project     = var.project_id
  role_id     = var.writer_role_id
  title       = "Object writer for ${var.name}"
  description = "Create and delete objects; no read or list."
  permissions = ["storage.objects.create", "storage.objects.delete"]
}

resource "google_storage_bucket_iam_member" "writers" {
  for_each = toset(var.object_writers)

  bucket = google_storage_bucket.this.name
  role   = google_project_iam_custom_role.writer[0].id
  member = each.value
}
