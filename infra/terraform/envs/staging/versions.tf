terraform {
  required_version = ">= 1.17.0, < 2.0.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 8.12.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9.0"
    }
  }

  backend "gcs" {
    bucket = "paisaroll-ops-tfstate" # bootstrap output state_bucket
    prefix = "envs/staging"
  }
}

provider "google" {
  project               = var.project_id
  region                = local.region
  billing_project       = var.project_id
  user_project_override = true
}

provider "google-beta" {
  project               = var.project_id
  region                = local.region
  billing_project       = var.project_id
  user_project_override = true
}
