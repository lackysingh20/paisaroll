output "instance_name" {
  description = "Instance name."
  value       = google_sql_database_instance.this.name
}

output "connection_name" {
  description = "project:region:instance connection name."
  value       = google_sql_database_instance.this.connection_name
}

output "dns_name" {
  description = "DNS name carried by the server certificate (DB_SSL_SERVERNAME). Not used to connect: services connect to the private IP."
  value       = google_sql_database_instance.this.dns_name
}

output "server_ca_pem" {
  description = "The server CA certificates in PEM (DB_CA_CERT). Public, not secret."
  value       = join("\n", [for c in data.google_sql_ca_certs.this.certs : trimspace(c.cert)])
}

output "private_ip" {
  description = "Private IP the services connect to."
  value       = google_sql_database_instance.this.private_ip_address
}

output "database_name" {
  description = "Application database."
  value       = google_sql_database.this.name
}

output "user_name" {
  description = "Application database user."
  value       = google_sql_user.app.name
}

output "privacy_user_name" {
  description = "Database user of the privacy-requests job."
  value       = google_sql_user.privacy.name
}

output "migrate_user_name" {
  description = "Database user the migrations run as."
  value       = google_sql_user.migrate.name
}

output "backup" {
  description = "Backup settings. Read by the data-at-rest tests."
  value = {
    enabled                = google_sql_database_instance.this.settings[0].backup_configuration[0].enabled
    point_in_time_recovery = google_sql_database_instance.this.settings[0].backup_configuration[0].point_in_time_recovery_enabled
    log_days               = google_sql_database_instance.this.settings[0].backup_configuration[0].transaction_log_retention_days
    location               = google_sql_database_instance.this.settings[0].backup_configuration[0].location
    retained_backups       = google_sql_database_instance.this.settings[0].backup_configuration[0].backup_retention_settings[0].retained_backups
  }
}
