variable "project_id" {
  description = "Project for the instance."
  type        = string
}

variable "name" {
  description = "Instance name."
  type        = string
}

variable "region" {
  description = "Primary region."
  type        = string
}

variable "backup_region" {
  description = "Region where backups and PITR logs are stored (disaster recovery)."
  type        = string
}

variable "tier" {
  description = "Machine tier, for example db-custom-2-8192 (2 vCPU, 8 GB)."
  type        = string
}

variable "high_availability" {
  description = "REGIONAL (HA standby in a second zone) when true."
  type        = bool
}

variable "disk_size_gb" {
  description = "Initial SSD size; it auto-grows."
  type        = number
  default     = 20
}

variable "network_id" {
  description = "VPC with private services access; the instance gets a private IP only."
  type        = string
}

variable "retained_backups" {
  description = "Number of daily backups kept."
  type        = number
  default     = 30
}

variable "transaction_log_retention_days" {
  description = "Days of write-ahead log kept for point-in-time recovery (1-7)."
  type        = number
  default     = 7
}

variable "database_name" {
  description = "Application database."
  type        = string
  default     = "paisaroll"
}

variable "user_name" {
  description = "Application database user."
  type        = string
  default     = "paisaroll_app"
}

variable "password_secret_id" {
  description = "Secret Manager secret (ID or full name) that receives the app user's password."
  type        = string
}

variable "password_version" {
  description = "Bump to rotate the app user's password (writes a new password to the user and the secret)."
  type        = number
  default     = 1
}

variable "privacy_user_name" {
  description = "Database user of the privacy-requests job. Migration 0009 grants to this name."
  type        = string
  default     = "paisaroll_privacy"
}

variable "privacy_password_secret_id" {
  description = "Secret Manager secret (ID or full name) that receives the privacy user's password."
  type        = string
}

variable "privacy_password_version" {
  description = "Bump to rotate the privacy user's password (writes a new password to the user and the secret)."
  type        = number
  default     = 1
}

variable "migrate_user_name" {
  description = "Database user the migrations run as; it owns the tables."
  type        = string
  default     = "paisaroll_migrate"
}

variable "migrate_password_secret_id" {
  description = "Secret Manager secret (ID or full name) that receives the migration user's password."
  type        = string
}

variable "migrate_password_version" {
  description = "Bump to rotate the migration user's password (writes a new password to the user and the secret)."
  type        = number
  default     = 1
}

variable "labels" {
  description = "Resource labels."
  type        = map(string)
  default     = {}
}

variable "deletion_protection" {
  description = "Block deletion of the instance."
  type        = bool
  default     = true
}
