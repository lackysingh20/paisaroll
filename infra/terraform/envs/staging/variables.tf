variable "project_id" {
  description = "This environment's project ID (bootstrap output project_ids)."
  type        = string
}

variable "ops_project_id" {
  description = "Ops project holding CI service accounts and the image registry."
  type        = string
  default     = "paisaroll-ops"
}

variable "billing_account" {
  description = "Billing account ID, for the budget."
  type        = string
}

variable "notification_emails" {
  description = "Alert and budget recipients."
  type        = list(string)
}

variable "admin_allowed_members" {
  description = "Identities allowed through IAP to the admin console, for example [\"group:admin-staff@paisaroll.com\"]."
  type        = list(string)
}

variable "iap_oauth2_client_id" {
  description = "Only without a Google organisation: custom OAuth client ID for IAP (created once in the console; see infra/README.md). null = Google-managed client."
  type        = string
  default     = null
}

variable "iap_oauth2_client_secret" {
  description = "Secret of that custom OAuth client."
  type        = string
  default     = null
  sensitive   = true
}

# A variable, not a local in env.tf, so tests/phone_key_rotation.tftest.hcl can run a rotation.
variable "phone_encryption_previous_version" {
  description = "Only while rotating phone-encryption-key: the number of the second version to read, for example \"1\" (secret-rotation.md section 6). Set the default here, in a PR. null = no second key."
  type        = string
  default     = null

  validation {
    condition     = var.phone_encryption_previous_version == null || can(regex("^[0-9]+$", var.phone_encryption_previous_version))
    error_message = "Name the second version by its number."
  }

  validation {
    condition     = var.phone_encryption_previous_version == null || var.phone_encryption_previous_version != local.secret_versions["phone-encryption-key"]
    error_message = "The second key must be another version than the one pinned in secret_versions (env.tf)."
  }
}

variable "adopt_default_log_sink" {
  description = "Import the project's own _Default log sink (imports.tf). False only in tests: a mock provider can't import."
  type        = bool
  default     = true
}
