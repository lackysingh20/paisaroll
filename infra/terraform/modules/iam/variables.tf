variable "project_id" {
  description = "Project the service accounts live in."
  type        = string
}

variable "service_accounts" {
  description = "Service accounts keyed by account ID (6-30 chars)."
  type = map(object({
    display_name   = string
    description    = optional(string, "")
    project_roles  = optional(list(string), [])
    act_as_members = optional(list(string), [])
    # false for an account no service or job runs as (a caller identity): act_as_members below skips it.
    runs_workload = optional(bool, true)
    # Members that may sign blobs and mint tokens as this account.
    token_creator_members = optional(list(string), [])
  }))

  validation {
    condition     = length(setintersection([for r in ["owner", "editor", "viewer"] : "roles/${r}"], flatten([for sa in var.service_accounts : sa.project_roles]))) == 0
    error_message = "Basic roles (owner, editor, viewer) are too wide for a service: name the role its code needs."
  }
}

variable "act_as_members" {
  description = "Members (for example the CI deployer) allowed to act as every account a service or job runs as."
  type        = list(string)
  default     = []
}
