# Cloud SQL for PostgreSQL 17 on a private IP only, with PITR and backups
# stored in the DR region. The app user's password is generated as an
# ephemeral value and written with write-only arguments, so it never lands in
# Terraform state; it is readable only from Secret Manager.
resource "google_sql_database_instance" "this" {
  #checkov:skip=CKV_GCP_6:TLS is mandatory (ENCRYPTED_ONLY) on a private-IP-only instance. Client-certificate mode would require the Cloud SQL connector library in the API (WS2's dependency decision); see ADR 0400.
  #checkov:skip=CKV2_GCP_13:log_duration logs a line for every query (millions a day); Query Insights covers latency without the cost.
  #checkov:skip=CKV_GCP_79:PostgreSQL 17 is the version fixed by the master plan (section 6); upgrades are a planned change, not drift.
  project             = var.project_id
  name                = var.name
  region              = var.region
  database_version    = "POSTGRES_17"
  deletion_protection = var.deletion_protection

  settings {
    edition                     = "ENTERPRISE"
    tier                        = var.tier
    availability_type           = var.high_availability ? "REGIONAL" : "ZONAL"
    disk_type                   = "PD_SSD"
    disk_size                   = var.disk_size_gb
    disk_autoresize             = true
    deletion_protection_enabled = var.deletion_protection
    user_labels                 = var.labels

    ip_configuration {
      ipv4_enabled                                  = false
      private_network                               = var.network_id
      enable_private_path_for_google_cloud_services = true
      # TLS is required; client certificates are not (accepted exception: ADR 0400, CKV_GCP_6).
      # nosemgrep: terraform.gcp.security.gcp-sql-database-ssl-insecure-value-postgres-mysql.gcp-sql-database-ssl-insecure-value-postgres-mysql
      ssl_mode = "ENCRYPTED_ONLY"
      # Server certificates from a Google-managed CAS CA carry the instance's DNS name, which
      # the api verifies (DB_SSL=verify-full with DB_SSL_SERVERNAME; ADR 0201). The default
      # per-instance CA's certificates don't name anything the api could check.
      server_ca_mode = "GOOGLE_MANAGED_CAS_CA"
    }

    backup_configuration {
      enabled                        = true
      start_time                     = "20:30" # UTC = 02:00 IST
      location                       = var.backup_region
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = var.transaction_log_retention_days

      backup_retention_settings {
        retained_backups = var.retained_backups
        retention_unit   = "COUNT"
      }
    }

    maintenance_window {
      day          = 7  # Sunday
      hour         = 21 # UTC = 02:30 IST Monday
      update_track = "stable"
    }

    insights_config {
      query_insights_enabled  = true
      record_application_tags = true
      record_client_address   = false
      query_string_length     = 1024
    }

    # Connection, lock and DDL logging for incident response (CERT-In).
    # Statement text and per-query durations are not logged: they can carry
    # personal data and would add millions of log lines a day.
    database_flags {
      name  = "log_checkpoints"
      value = "on"
    }

    database_flags {
      name  = "log_connections"
      value = "on"
    }

    database_flags {
      name  = "log_disconnections"
      value = "on"
    }

    database_flags {
      name  = "log_hostname"
      value = "on"
    }

    database_flags {
      name  = "log_lock_waits"
      value = "on"
    }

    database_flags {
      name  = "log_error_verbosity"
      value = "default"
    }

    database_flags {
      name  = "log_min_messages"
      value = "error"
    }

    database_flags {
      name  = "log_min_error_statement"
      value = "error"
    }

    database_flags {
      name  = "log_min_duration_statement"
      value = "-1"
    }

    database_flags {
      name  = "log_temp_files"
      value = "0"
    }

    database_flags {
      name  = "log_statement"
      value = "ddl"
    }

    database_flags {
      name  = "cloudsql.enable_pgaudit"
      value = "on"
    }

    database_flags {
      name  = "pgaudit.log"
      value = "ddl,role"
    }
  }
}

# Every CA the instance trusts (the current one and, during a rotation, the next), so a CA
# rotation never breaks verify-full: apply after Google adds the new CA, before it switches.
data "google_sql_ca_certs" "this" {
  project  = var.project_id
  instance = google_sql_database_instance.this.name
}

resource "google_sql_database" "this" {
  project  = var.project_id
  instance = google_sql_database_instance.this.name
  name     = var.database_name
}

ephemeral "random_password" "app" {
  length  = 40
  special = false
}

resource "google_sql_user" "app" {
  project             = var.project_id
  instance            = google_sql_database_instance.this.name
  name                = var.user_name
  password_wo         = ephemeral.random_password.app.result
  password_wo_version = var.password_version
}

resource "google_secret_manager_secret_version" "app_password" {
  secret                 = var.password_secret_id
  secret_data_wo         = ephemeral.random_password.app.result
  secret_data_wo_version = var.password_version
}

# The privacy-requests job signs in as this user, the only one that may switch to the purge role
# and delete consents or audit rows (packages/db, migration 0009; security.md section 8.1, A6).
ephemeral "random_password" "privacy" {
  length  = 40
  special = false
}

resource "google_sql_user" "privacy" {
  project             = var.project_id
  instance            = google_sql_database_instance.this.name
  name                = var.privacy_user_name
  password_wo         = ephemeral.random_password.privacy.result
  password_wo_version = var.privacy_password_version
}

resource "google_secret_manager_secret_version" "privacy_password" {
  secret                 = var.privacy_password_secret_id
  secret_data_wo         = ephemeral.random_password.privacy.result
  secret_data_wo_version = var.privacy_password_version
}

# PROPOSED (N126; security.md section 8.1): migrations sign in as this user, which then owns the
# tables, so the app's user can't change the structure (packages/db, migration 0011). Cloud SQL gives
# every user made here cloudsqlsuperuser; it must be taken from the app's and the privacy job's by
# hand, once (docs/infra/runbooks/first-staging-deploy.md section 3), and the migration checks it.
ephemeral "random_password" "migrate" {
  length  = 40
  special = false
}

resource "google_sql_user" "migrate" {
  project             = var.project_id
  instance            = google_sql_database_instance.this.name
  name                = var.migrate_user_name
  password_wo         = ephemeral.random_password.migrate.result
  password_wo_version = var.migrate_password_version
}

resource "google_secret_manager_secret_version" "migrate_password" {
  secret                 = var.migrate_password_secret_id
  secret_data_wo         = ephemeral.random_password.migrate.result
  secret_data_wo_version = var.migrate_password_version
}
