variable "project_id" {
  description = "Project whose logs are kept."
  type        = string
}

variable "region" {
  description = "Location of the log bucket. Must be in India."
  type        = string

  validation {
    condition     = startswith(var.region, "asia-south")
    error_message = "Logs must stay in India (asia-south1 or asia-south2)."
  }
}

variable "bucket_id" {
  description = "Log bucket name."
  type        = string
  default     = "paisaroll-logs"
}

variable "retention_days" {
  description = "Log retention. DPDP requires at least one year; 400 days leaves margin for leap years and late incident reports."
  type        = number
  default     = 400

  validation {
    condition     = var.retention_days >= 366
    error_message = "Retention must be more than one year (DPDP)."
  }
}
