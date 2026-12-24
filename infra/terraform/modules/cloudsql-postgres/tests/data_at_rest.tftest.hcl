# Backups, point-in-time recovery and a private instance (docs/compliance/retention.md section 6,
# security.md section 5). Plan only, with a mock provider: no GCP.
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

run "backups_and_point_in_time_recovery_are_on" {
  command = plan

  assert {
    condition     = output.backup.enabled && output.backup.point_in_time_recovery
    error_message = "Daily backups and point-in-time recovery must both be on."
  }

  # The numbers the privacy notice and the retention schedule promise.
  assert {
    condition     = output.backup.retained_backups == 30 && output.backup.log_days == 7
    error_message = "30 daily backups and 7 days of logs: more keeps erased data longer than promised, fewer breaks the restore plan."
  }

  assert {
    condition     = output.backup.location == "asia-south2"
    error_message = "Backups stay in India, away from the primary region."
  }
}

run "the_instance_is_private_and_protected" {
  command = plan

  assert {
    condition     = !one(one(google_sql_database_instance.this.settings).ip_configuration).ipv4_enabled && one(one(google_sql_database_instance.this.settings).ip_configuration).ssl_mode == "ENCRYPTED_ONLY"
    error_message = "No public address, and TLS only."
  }

  assert {
    condition     = google_sql_database_instance.this.deletion_protection && one(google_sql_database_instance.this.settings).deletion_protection_enabled
    error_message = "Deletion protection is on in Terraform and in Google Cloud."
  }
}
