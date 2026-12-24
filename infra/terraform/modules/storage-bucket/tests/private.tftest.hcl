# Data exports hold personal data: the bucket is private, and nothing outlives its lifecycle rule
# (docs/compliance/retention.md section 8). Plan only, with a mock provider: no GCP.
mock_provider "google" {}

variables {
  project_id        = "paisaroll-test"
  name              = "paisaroll-test-exports"
  location          = "asia-south1"
  delete_after_days = 8
  object_writers    = ["serviceAccount:run-privacy@paisaroll-test.iam.gserviceaccount.com"]
  writer_role_id    = "exportsObjectWriter"
  object_viewers    = ["serviceAccount:run-api@paisaroll-test.iam.gserviceaccount.com"]
}

run "private_with_uniform_access" {
  command = plan

  assert {
    condition     = google_storage_bucket.this.uniform_bucket_level_access && google_storage_bucket.this.public_access_prevention == "enforced"
    error_message = "No object has its own access list, and none can be made public."
  }
}

run "files_are_deleted_and_leave_no_copy" {
  command = plan

  assert {
    condition = (
      length(google_storage_bucket.this.lifecycle_rule) == 1 &&
      one(one(google_storage_bucket.this.lifecycle_rule).action).type == "Delete" &&
      one(one(google_storage_bucket.this.lifecycle_rule).condition).age == 8
    )
    error_message = "Files are deleted delete_after_days after they're created."
  }

  assert {
    condition     = !one(google_storage_bucket.this.versioning).enabled && one(google_storage_bucket.this.soft_delete_policy).retention_duration_seconds == 0
    error_message = "A version or a soft-deleted copy would outlive the lifecycle rule and an erasure."
  }
}

# A new bucket lets everyone with the project's viewer role read its objects, which includes the
# Terraform plan account that pull requests use. The binding replaces that default.
run "only_the_listed_readers_can_read" {
  command = plan

  assert {
    condition     = google_storage_bucket_iam_binding.readers.role == "roles/storage.legacyObjectReader" && google_storage_bucket_iam_binding.readers.members == toset(var.object_viewers)
    error_message = "Project viewers can still read the files."
  }
}

run "writers_cannot_read" {
  command = plan

  assert {
    condition     = google_project_iam_custom_role.writer[0].permissions == toset(["storage.objects.create", "storage.objects.delete"])
    error_message = "A writer creates and deletes files, nothing else."
  }
}

# A bucket made anywhere else would escape the checks above.
run "no_other_bucket_escapes_these_rules" {
  command = plan

  assert {
    condition = toset([
      for f in fileset("${path.module}/../..", "**/*.tf") : f
      if length(regexall("resource \"google_storage_bucket\" ", file("${path.module}/../../${f}"))) > 0
    ]) == toset(["bootstrap/main.tf", "modules/storage-bucket/main.tf"])
    error_message = "Use modules/storage-bucket for a new bucket. Only the Terraform state bucket is declared on its own."
  }

  assert {
    condition = (
      length(regexall("uniform_bucket_level_access += true", file("${path.module}/../../bootstrap/main.tf"))) == 1 &&
      length(regexall("public_access_prevention +=[^\n]*\"enforced\"", file("${path.module}/../../bootstrap/main.tf"))) == 1
    )
    error_message = "The state bucket is private with uniform access too."
  }
}
