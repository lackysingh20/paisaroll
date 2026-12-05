# Keeps logs in India for at least a year (DPDP processing logs >= 1 year;
# CERT-In 180 days in India). The project's built-in _Default sink is
# redirected from the global _Default bucket to a bucket in asia-south1.
# The root module must import the existing sink once:
#   import { to = module.logging.google_logging_project_sink.default
#            id = "projects/<project>/sinks/_Default" }
# Admin-activity audit logs stay in the _Required bucket (400 days, managed by
# Google); its location follows the organisation's logging storage setting.
resource "google_logging_project_bucket_config" "india" {
  project        = var.project_id
  location       = var.region
  bucket_id      = var.bucket_id
  retention_days = var.retention_days
  description    = "All non-audit logs, kept in India for ${var.retention_days} days."
}

resource "google_logging_project_sink" "default" {
  project     = var.project_id
  name        = "_Default"
  destination = "logging.googleapis.com/${google_logging_project_bucket_config.india.id}"
  description = "Routes all non-audit logs to ${var.region} instead of the global _Default bucket."
  filter = join(" AND ", [
    for id in [
      "cloudaudit.googleapis.com/activity",
      "externalaudit.googleapis.com/activity",
      "cloudaudit.googleapis.com/system_event",
      "externalaudit.googleapis.com/system_event",
      "cloudaudit.googleapis.com/access_transparency",
      "externalaudit.googleapis.com/access_transparency",
    ] : "NOT LOG_ID(\"${id}\")"
  ])
  unique_writer_identity = true
}
