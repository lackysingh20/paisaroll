output "instance_name" {
  description = "Instance name."
  value       = google_sql_database_instance.this.name
}

output "connection_name" {
  description = "project:region:instance connection name."
  value       = google_sql_database_instance.this.connection_name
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
