variable "project_id" {
  description = "Project being monitored."
  type        = string
}

variable "notification_emails" {
  description = "Addresses that receive alerts and budget notices. Set in tfvars, never committed."
  type        = list(string)
}

variable "uptime_checks" {
  description = "HTTPS uptime checks keyed by display name."
  type = map(object({
    host = string
    path = string
  }))
  default = {}
}

variable "slo_services" {
  description = "Cloud Run services with SLOs, keyed by service name."
  type = map(object({
    availability_goal    = number
    latency_threshold_ms = number
    latency_goal         = number
  }))
  default = {}
}

variable "job_failure_alerts" {
  description = "Cloud Run jobs to alert on, keyed by job name: alert at this many failed executions within the window. For an hourly job, 3 in 3 hours means 3 runs in a row."
  type = map(object({
    failures = number
    window   = string
    runbook  = string # a section: docs/….md#anchor (e2e/sweeps/alert-runbooks.mjs)
  }))
  default = {}
}

variable "job_missed_run_alerts" {
  description = "Scheduled Cloud Run jobs to alert on when none succeeded in their window, keyed by job name. schedule is the job's own cron line, in Asia/Kolkata: every n minutes, hourly, daily or weekly."
  type = map(object({
    schedule = string
    runbook  = string # a section: docs/….md#anchor (e2e/sweeps/alert-runbooks.mjs)
  }))
  default = {}

  validation {
    condition     = alltrue([for j in var.job_missed_run_alerts : can(regex("^(\\*/\\d+ \\*|\\d+ \\*|\\d+ \\d+) \\* \\* (\\*|[0-6])$", j.schedule))])
    error_message = "Only schedules like */5 * * * *, 0 * * * *, 10 0 * * * and 0 19 * * 0 can be read."
  }
}

variable "otp_send_failures" {
  description = "Alert when more than this share of one-time-code sends fail over 5 minutes, from the named service's logs; null = none."
  type = object({
    service = string
    ratio   = number
  })
  default = null
}

variable "otp_sends_per_hour" {
  description = "Alert when the service in otp_send_failures sends more one-time codes than this in an hour; null = none."
  type        = number
  default     = null

  validation {
    condition     = var.otp_sends_per_hour == null || var.otp_send_failures != null
    error_message = "The surge alert counts the metric that otp_send_failures creates: set both."
  }
}

variable "cloudsql_instance" {
  description = "Cloud SQL instance name to alert on; null = none."
  type        = string
  default     = null
}

variable "billing_account" {
  description = "Billing account ID the budget is created on."
  type        = string
}

variable "budget" {
  description = "Monthly budget for this project. Currency must match the billing account's currency."
  type = object({
    amount           = number
    currency_code    = string
    alert_thresholds = optional(list(number), [0.5, 0.9, 1.0])
  })
}
