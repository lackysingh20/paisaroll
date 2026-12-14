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
    # Members that may sign blobs and mint tokens as this account.
    token_creator_members = optional(list(string), [])
  }))
}

variable "act_as_members" {
  description = "Members (for example the CI deployer) allowed to act as every account in this module."
  type        = list(string)
  default     = []
}
