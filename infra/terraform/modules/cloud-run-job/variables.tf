variable "project_id" {
  description = "Project to deploy into."
  type        = string
}

variable "region" {
  description = "Cloud Run region."
  type        = string
}

variable "name" {
  description = "Job name."
  type        = string
}

variable "image" {
  description = "Initial image. Later images are set by the deploy workflow and ignored by Terraform."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/job"
}

variable "args" {
  description = "Container arguments; null keeps the image's CMD. Terraform never overrides ENTRYPOINT, so first-apply placeholder images still start."
  type        = list(string)
  default     = null
}

variable "service_account_email" {
  description = "Runtime service account."
  type        = string
}

variable "timeout" {
  description = "Maximum run time of one task, for example \"1800s\"."
  type        = string
  default     = "1800s"
}

variable "max_retries" {
  description = "Retries per failed task. Job handlers must be idempotent."
  type        = number
  default     = 1
}

variable "cpu" {
  description = "CPU limit."
  type        = string
  default     = "1"
}

variable "memory" {
  description = "Memory limit."
  type        = string
  default     = "512Mi"
}

variable "vpc_subnet_id" {
  description = "Subnet for Direct VPC egress (all traffic). null = no VPC access."
  type        = string
  default     = null
}

variable "env" {
  description = "Plain environment variables. Never put secrets or personal data here."
  type        = map(string)
  default     = {}
}

variable "secret_env" {
  description = "Environment variables read from Secret Manager: env var name => secret ID (latest version, unless pinned in secret_versions)."
  type        = map(string)
  default     = {}
}

variable "secret_versions" {
  description = "Secret ID => pinned Secret Manager version, for secrets that must not follow latest (the phone keys, ADR 0201). Others use latest."
  type        = map(string)
  default     = {}
}

variable "previous_secret_env" {
  description = "Only during a key rotation: env var name => the secret and the old version it reads (docs/infra/runbooks/secret-rotation.md)."
  type = map(object({
    secret  = string
    version = string
  }))
  default = {}

  validation {
    condition     = alltrue([for v in values(var.previous_secret_env) : can(regex("^[0-9]+$", v.version))])
    error_message = "Name the old version by its number. \"latest\" is the new key."
  }
}

variable "invoker_members" {
  description = "Members granted roles/run.invoker (for example the Cloud Scheduler account)."
  type        = list(string)
  default     = []
}

variable "labels" {
  description = "Resource labels."
  type        = map(string)
  default     = {}
}

variable "deletion_protection" {
  description = "Block terraform destroy of this job."
  type        = bool
  default     = true
}
