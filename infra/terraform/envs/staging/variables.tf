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
