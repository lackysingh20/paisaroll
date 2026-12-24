# Rotating a generated secret must keep the old version: JWT_SIGNING_KEY_PREVIOUS reads it.
mock_provider "google" {}

variables {
  project_id        = "test"
  replica_locations = ["asia-south1", "asia-south2"]
  secrets           = { "jwt-signing-key" = { generated = true, version = 2 } }
}

run "old_versions_are_kept" {
  command = plan

  assert {
    condition     = google_secret_manager_secret_version.generated["jwt-signing-key"].deletion_policy == "ABANDON"
    error_message = "With any other policy, Terraform destroys the old version when `version` is bumped."
  }
}
