variable "project_id" {
  description = "Project for the queues."
  type        = string
}

variable "region" {
  description = "Queue location."
  type        = string
}

variable "queues" {
  description = "Queues keyed by name."
  type = map(object({
    max_dispatches_per_second = optional(number, 50)
    max_concurrent_dispatches = optional(number, 20)
    max_attempts              = optional(number, 10)
    max_retry_duration        = optional(string, "86400s")
  }))
}

variable "enqueuers" {
  description = "Members allowed to add tasks to every queue."
  type        = list(string)
  default     = []
}

variable "logging_sampling_ratio" {
  description = "Fraction of task operations logged (0-1). Task payloads are never logged."
  type        = number
  default     = 0.1
}
