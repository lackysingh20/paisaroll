variable "project_id" {
  description = "Project that owns the VPC."
  type        = string
}

variable "name" {
  description = "Name of the VPC; used as a prefix for its subnet, router and NAT."
  type        = string
}

variable "region" {
  description = "Region for the subnet, router and NAT."
  type        = string
}

variable "serverless_cidr" {
  description = "CIDR for the Direct VPC egress subnet. Size it for at least 4 addresses per maximum Cloud Run instance."
  type        = string
}

variable "private_services_prefix_length" {
  description = "Prefix length of the range reserved for private services access (Cloud SQL)."
  type        = number
  default     = 20
}

variable "nat_ip_count" {
  description = "Number of static external addresses for Cloud NAT."
  type        = number
  default     = 1
}
