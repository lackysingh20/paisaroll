# The privacy-requests job has its own database user (security.md §8.1, A6), with its own password.
mock_provider "google" {}

variables {
  project_id                 = "test"
  name                       = "paisaroll"
  region                     = "asia-south1"
  backup_region              = "asia-south2"
  tier                       = "db-custom-1-3840"
  high_availability          = false
  network_id                 = "projects/test/global/networks/paisaroll"
  password_secret_id         = "projects/test/secrets/db-password"
  privacy_password_secret_id = "projects/test/secrets/db-privacy-password"
  migrate_password_secret_id = "projects/test/secrets/db-migrate-password"
}

run "the_privacy_job_has_its_own_user" {
  command = plan

  assert {
    condition     = google_sql_user.privacy.name == "paisaroll_privacy" && google_sql_user.app.name == "paisaroll_app"
    error_message = "Migration 0009 grants the purge role to paisaroll_privacy by name."
  }

  assert {
    condition     = google_secret_manager_secret_version.privacy_password.secret == var.privacy_password_secret_id
    error_message = "The privacy user's password must go in its own secret, not the app's."
  }

  assert {
    condition     = google_secret_manager_secret_version.app_password.secret == var.password_secret_id
    error_message = "The app user's password must stay in db-password."
  }
}

run "its_password_rotates_on_its_own" {
  command = plan

  variables {
    privacy_password_version = 2
  }

  assert {
    condition     = google_sql_user.privacy.password_wo_version == 2 && google_sql_user.app.password_wo_version == 1
    error_message = "Rotating one password must not rotate the other."
  }
}
