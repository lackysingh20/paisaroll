variable "project_id" {
  description = "Project for the secrets."
  type        = string
}

variable "secrets" {
  description = "Secrets keyed by secret ID. externally_written = another module writes the value (for example the DB password)."
  type = map(object({
    generated          = optional(bool, false)
    externally_written = optional(bool, false)
    version            = optional(number, 1)
    accessors          = optional(list(string), [])
  }))
}

variable "replica_locations" {
  description = "Regions secrets are replicated to. Keep them in India."
  type        = list(string)
}

variable "labels" {
  description = "Resource labels."
  type        = map(string)
  default     = {}
}
