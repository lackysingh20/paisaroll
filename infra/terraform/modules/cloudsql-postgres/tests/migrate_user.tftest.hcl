# PROPOSED (N126; security.md section 8.1): migrations sign in as their own database user, so the
# users the services sign in as don't own the tables.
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

run "migrations_have_their_own_user" {
  command = plan

  assert {
    condition     = google_sql_user.migrate.name == "paisaroll_migrate" && google_sql_user.app.name == "paisaroll_app"
    error_message = "Migration 0011 grants to paisaroll_app by name, and the owner must be someone else."
  }

  assert {
    condition     = google_secret_manager_secret_version.migrate_password.secret == var.migrate_password_secret_id
    error_message = "The migration user's password must go in its own secret, not the app's."
  }
}

run "its_password_rotates_on_its_own" {
  command = plan

  variables {
    migrate_password_version = 2
  }

  assert {
    condition     = google_sql_user.migrate.password_wo_version == 2 && google_sql_user.app.password_wo_version == 1 && google_sql_user.privacy.password_wo_version == 1
    error_message = "Rotating one password must not rotate the others."
  }
}
