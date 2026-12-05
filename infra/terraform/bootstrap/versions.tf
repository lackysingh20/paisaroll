terraform {
  required_version = ">= 1.17.0, < 2.0.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12.0"
    }
  }

  # First apply runs with local state (owner's machine, one time, owner's OK).
  # Then uncomment, run `terraform init -migrate-state`, and delete the local
  # state file. See infra/README.md "Bootstrap".
  # backend "gcs" {
  #   bucket = "<state_bucket output>"
  #   prefix = "bootstrap"
  # }
}

provider "google" {
  region = var.region
}
