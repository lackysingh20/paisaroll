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

variable "object_writers" {
  description = "Members granted a custom role on this bucket with storage.objects.create and storage.objects.delete only (replace and delete objects; no read or list)."
  type        = list(string)
  default     = []
}

variable "writer_role_id" {
  description = "ID of the project custom role object_writers get, unique in the project (letters, digits, underscores and dots, 3 to 64)."
  type        = string
  default     = null

  validation {
    condition     = var.writer_role_id == null || can(regex("^[a-zA-Z0-9_.]{3,64}$", var.writer_role_id))
    error_message = "writer_role_id must be 3 to 64 letters, digits, underscores or dots."
  }
}

variable "object_viewers" {
  description = "The only members that can read objects, by name (roles/storage.legacyObjectReader; no list)."
  type        = list(string)
  default     = []
}

variable "labels" {
  description = "Resource labels."
  type        = map(string)
  default     = {}
}
