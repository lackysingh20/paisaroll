variable "project_id" {
  description = "Project to enable the APIs in."
  type        = string
}

variable "services" {
  description = "API service names, for example run.googleapis.com."
  type        = list(string)
}
