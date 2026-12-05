variable "project_id" {
  description = "Project for the schedules and jobs."
  type        = string
}

variable "region" {
  description = "Region of the schedules and the Cloud Run jobs."
  type        = string
}

variable "time_zone" {
  description = "Time zone the cron expressions are read in."
  type        = string
  default     = "Asia/Kolkata"
}

variable "jobs" {
  description = "Schedules keyed by scheduler job name."
  type = map(object({
    cloud_run_job = string
    schedule      = string
    description   = optional(string, "")
  }))
}

variable "invoker_service_account_email" {
  description = "Service account Cloud Scheduler authenticates as; needs run.invoker on each job."
  type        = string
}

variable "paused" {
  description = "Pause every schedule (for example in a fresh environment before the first deploy)."
  type        = bool
  default     = false
}
