variable "project_id" {
  description = "Project the bucket lives in."
  type        = string
}

variable "name" {
  description = "Bucket name (global namespace)."
  type        = string
}

variable "location" {
  description = "Bucket location; keep personal data in India (asia-south1)."
  type        = string
}

variable "delete_after_days" {
  description = "Objects are deleted this many days after they're created."
  type        = number

  validation {
    condition     = var.delete_after_days >= 1
    error_message = "delete_after_days must be at least 1."
  }
}

variable "object_creators" {
  description = "Members granted roles/storage.objectCreator (create objects; no read, overwrite or delete)."
  type        = list(string)
  default     = []
}

variable "object_viewers" {
  description = "Members granted roles/storage.objectViewer (read and list objects)."
  type        = list(string)
  default     = []
}

variable "labels" {
  description = "Resource labels."
  type        = map(string)
  default     = {}
}
