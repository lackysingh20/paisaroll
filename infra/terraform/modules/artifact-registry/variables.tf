variable "project_id" {
  description = "Project that owns the repository."
  type        = string
}

variable "region" {
  description = "Repository location."
  type        = string
}

variable "repository_id" {
  description = "Repository name."
  type        = string
}

variable "description" {
  description = "Repository description."
  type        = string
  default     = "PaisaRoll container images"
}

variable "keep_recent_count" {
  description = "Number of most recent image versions always kept, so rollbacks have an image to return to."
  type        = number
  default     = 30
}

variable "readers" {
  description = "Members allowed to pull images."
  type        = list(string)
  default     = []
}

variable "writers" {
  description = "Members allowed to push images."
  type        = list(string)
  default     = []
}
