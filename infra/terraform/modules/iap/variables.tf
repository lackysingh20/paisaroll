variable "project_id" {
  description = "Project of the protected backends."
  type        = string
}

variable "region" {
  description = "Region of the Cloud Run services."
  type        = string
}

variable "backend_services" {
  description = "IAP-enabled backend service names."
  type        = list(string)
}

variable "cloud_run_services" {
  description = "Cloud Run services behind those backends."
  type        = list(string)
}

variable "allowed_members" {
  description = "Google identities allowed through, for example group:admin-staff@paisaroll.com. Roles inside the admin app are separate (staff_users table)."
  type        = list(string)
}
