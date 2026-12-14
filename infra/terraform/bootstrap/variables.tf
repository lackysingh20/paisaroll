variable "billing_account" {
  description = "Billing account ID (XXXXXX-XXXXXX-XXXXXX) the three projects are linked to."
  type        = string
}

variable "org_id" {
  description = "Google Cloud organisation ID, if PaisaRoll has one (Workspace or Cloud Identity on paisaroll.com). null = projects without an organisation."
  type        = string
  default     = null
}

variable "region" {
  description = "Primary region."
  type        = string
  default     = "asia-south1"
}

variable "project_ids" {
  description = "PROPOSED project IDs. Project IDs are global: change them if taken."
  type = object({
    ops     = string
    staging = string
    prod    = string
  })
  default = {
    ops     = "paisaroll-ops"
    staging = "paisaroll-staging"
    prod    = "paisaroll-prod"
  }
}

variable "state_bucket" {
  description = "Name of the Terraform state bucket (global namespace)."
  type        = string
  default     = "paisaroll-ops-tfstate"
}

variable "github_repository" {
  description = "owner/name of the only GitHub repository allowed to federate."
  type        = string
  default     = "lackysingh20/paisaroll"
}

variable "github_repository_id" {
  description = "Numeric GitHub repository ID (gh api repos/lackysingh20/paisaroll --jq .id). Pins federation to this exact repository even if the name is reused."
  type        = string
  default     = "1487097244"
}
