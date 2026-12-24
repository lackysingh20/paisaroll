variable "project_id" {
  description = "Project to deploy into."
  type        = string
}

variable "region" {
  description = "Cloud Run region."
  type        = string
}

variable "name" {
  description = "Service name."
  type        = string
}

variable "image" {
  description = "Initial image. Later images are set by the deploy workflow and ignored by Terraform."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "args" {
  description = "Container arguments; null keeps the image's CMD. Terraform never overrides ENTRYPOINT, so first-apply placeholder images still start."
  type        = list(string)
  default     = null
}

variable "port" {
  description = "Port the container listens on."
  type        = number
  default     = 8080
}

variable "health_path" {
  description = "HTTP path for startup and liveness probes."
  type        = string
  default     = "/health"
}

variable "service_account_email" {
  description = "Runtime service account."
  type        = string
}

variable "ingress" {
  description = "INGRESS_TRAFFIC_INTERNAL_ONLY, INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER or INGRESS_TRAFFIC_ALL."
  type        = string

  validation {
    condition     = contains(["INGRESS_TRAFFIC_INTERNAL_ONLY", "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"], var.ingress)
    error_message = "Public run.app ingress is not allowed: use the load balancer or internal-only."
  }
}

variable "invoker_iam_disabled" {
  description = "Skip the IAM invoker check. Only for public APIs whose ingress is limited to the load balancer (Cloud Armor applies there)."
  type        = bool
  default     = false
}

variable "invoker_members" {
  description = "Members granted roles/run.invoker on this service."
  type        = list(string)
  default     = []
}

variable "min_instances" {
  description = "Minimum instances (kept warm)."
  type        = number
  default     = 0
}

variable "max_instances" {
  description = "Maximum instances. Multiply by DB pool size when budgeting database connections."
  type        = number
}

variable "concurrency" {
  description = "Maximum concurrent requests per instance."
  type        = number
  default     = 80
}

variable "cpu" {
  description = "CPU limit, for example \"1\"."
  type        = string
  default     = "1"
}

variable "memory" {
  description = "Memory limit, for example \"512Mi\"."
  type        = string
  default     = "512Mi"
}

variable "request_timeout" {
  description = "Request timeout, for example \"60s\"."
  type        = string
  default     = "60s"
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

variable "labels" {
  description = "Resource labels."
  type        = map(string)
  default     = {}
}

variable "deletion_protection" {
  description = "Block terraform destroy of this service."
  type        = bool
  default     = true
}
