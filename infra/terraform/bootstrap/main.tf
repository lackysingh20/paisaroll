# One-time foundation: projects, Terraform state, GitHub Workload Identity
# Federation, CI service accounts and the shared image registry.
# Applied once by the owner with their own gcloud login (no keys). Everything
# after this is applied by GitHub Actions through the identities created here.

locals {
  envs     = { staging = var.project_ids.staging, prod = var.project_ids.prod }
  projects = merge({ ops = var.project_ids.ops }, local.envs)

  # Roles the Terraform apply account needs in its environment project.
  apply_roles = [
    "roles/cloudscheduler.admin",
    "roles/cloudsql.admin",
    "roles/cloudtasks.admin",
    "roles/compute.loadBalancerAdmin",
    "roles/compute.networkAdmin",
    "roles/compute.securityAdmin",
    "roles/iam.roleAdmin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.serviceAccountUser",
    "roles/iap.admin",
    "roles/logging.admin",
    "roles/monitoring.admin",
    "roles/resourcemanager.projectIamAdmin",
    "roles/run.admin",
    "roles/secretmanager.admin",
    "roles/servicenetworking.networksAdmin",
    "roles/serviceusage.serviceUsageAdmin",
    "roles/storage.admin",
  ]

  plan_roles = ["roles/viewer", "roles/iam.securityReviewer"]
}

# With an organisation, new projects' _Default and _Required log buckets are
# created in India (CERT-In). Must exist before the projects.
resource "google_logging_organization_settings" "this" {
  count = var.org_id == null ? 0 : 1

  organization     = var.org_id
  storage_location = var.region
}

resource "google_project" "this" {
  for_each = local.projects

  name                = "PaisaRoll ${title(each.key)}"
  project_id          = each.value
  org_id              = var.org_id
  billing_account     = var.billing_account
  auto_create_network = false
  deletion_policy     = "PREVENT"
  labels = {
    app = "paisaroll"
    env = each.key
  }

  depends_on = [google_logging_organization_settings.this]
}

# Admin and data-access audit logs for every service and user, in all three
# projects (who read or changed what). They are routed to the India log bucket.
resource "google_project_iam_audit_config" "all" {
  for_each = local.projects

  project = google_project.this[each.key].project_id
  service = "allServices"

  audit_log_config {
    log_type = "ADMIN_READ"
  }
  audit_log_config {
    log_type = "DATA_READ"
  }
  audit_log_config {
    log_type = "DATA_WRITE"
  }
}

module "ops_services" {
  source = "../modules/project-services"

  project_id = google_project.this["ops"].project_id
  services = [
    "artifactregistry.googleapis.com",
    "billingbudgets.googleapis.com",
    "cloudbilling.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "containeranalysis.googleapis.com",
    "containerscanning.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "serviceusage.googleapis.com",
    "storage.googleapis.com",
    "sts.googleapis.com",
  ]
}

# The minimum each environment needs before CI can take over: the APIs CI uses
# to enable the rest, and Cloud Run (so its service agent exists and can be
# allowed to pull images from the ops registry).
module "env_services" {
  source   = "../modules/project-services"
  for_each = local.envs

  project_id = google_project.this[each.key].project_id
  services = [
    "billingbudgets.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "run.googleapis.com",
    "serviceusage.googleapis.com",
  ]
}

# ---------- Terraform state ----------
resource "google_storage_bucket" "state" {
  #checkov:skip=CKV_GCP_62:Bucket access is recorded by Data Access audit logs; a second access-log bucket adds cost without new information.
  project                     = google_project.this["ops"].project_id
  name                        = var.state_bucket
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      num_newer_versions = 20
      with_state         = "ARCHIVED"
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [module.ops_services]
}

# ---------- GitHub OIDC -> Workload Identity Federation ----------
resource "google_iam_workload_identity_pool" "github" {
  project                   = google_project.this["ops"].project_id
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"
  description               = "OIDC tokens from GitHub Actions in ${var.github_repository}"

  depends_on = [module.ops_services]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  #checkov:skip=CKV_GCP_125:The condition pins repository, repository_owner, repository_id and the allowed events, the claims Google recommends; each CI account is further bound to one workflow file, ref, event and (prod) environment. Checkov only recognises literal sub-claim equality.
  project                            = google_project.this["ops"].project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-actions"
  display_name                       = "GitHub Actions OIDC"

  # One boolean attribute per CI account (see ci_accounts below). A token that
  # carries no `environment` claim simply doesn't match the prod accounts.
  attribute_mapping = {
    "google.subject"             = "assertion.sub"
    "attribute.repository"       = "assertion.repository"
    "attribute.event_name"       = "assertion.event_name"
    "attribute.job_workflow_ref" = "assertion.job_workflow_ref"
    "attribute.tf_plan"          = "(assertion.job_workflow_ref.startsWith('${local.wf}/infra.yml@') || assertion.job_workflow_ref.startsWith('${local.wf}/security.yml@')) ? 'true' : 'false'"
    "attribute.tf_apply_staging" = "(assertion.job_workflow_ref == '${local.wf}/infra.yml@refs/heads/main' && assertion.ref == 'refs/heads/main' && assertion.event_name in ['push', 'workflow_dispatch']) ? 'true' : 'false'"
    "attribute.tf_apply_prod"    = "(assertion.job_workflow_ref == '${local.wf}/infra.yml@refs/heads/main' && assertion.ref == 'refs/heads/main' && assertion.event_name == 'workflow_dispatch' && has(assertion.environment) && assertion.environment == 'production') ? 'true' : 'false'"
    "attribute.deploy_staging"   = "(assertion.job_workflow_ref == '${local.wf}/deploy-services.yml@refs/heads/main' && assertion.ref == 'refs/heads/main' && assertion.event_name in ['push', 'workflow_dispatch']) ? 'true' : 'false'"
    "attribute.deploy_prod"      = "(assertion.job_workflow_ref == '${local.wf}/deploy-services.yml@refs/heads/main' && assertion.ref == 'refs/heads/main' && assertion.event_name == 'workflow_dispatch' && has(assertion.environment) && assertion.environment == 'production') ? 'true' : 'false'"
  }

  # Only this repository (by name, owner and numeric ID, so a re-created repo
  # with the same name can't federate) and only these events. pull_request_target
  # and workflow_run, which run with base-repo rights on fork input, are refused.
  attribute_condition = join(" && ", [
    "assertion.repository == '${var.github_repository}'",
    "assertion.repository_owner == '${split("/", var.github_repository)[0]}'",
    "assertion.repository_id == '${var.github_repository_id}'",
    "assertion.event_name in ['pull_request', 'push', 'workflow_dispatch', 'schedule']",
  ])

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

locals {
  wf   = "${var.github_repository}/.github/workflows"
  pool = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}"

  # Who may impersonate each CI account (attributes above).
  #   tf-plan           infra.yml or security.yml, any ref (PR plans, drift). Read-only.
  #   tf-apply-staging  infra.yml on main, push or manual run
  #   tf-apply-prod     infra.yml on main, manual run, in the protected `production` environment
  #   deploy-staging    deploy-services.yml on main, push or manual run
  #   deploy-prod       deploy-services.yml on main, manual run, in the `production` environment
  ci_accounts = {
    "tf-plan"          = { who = "${local.pool}/attribute.tf_plan/true", desc = "Terraform plan (read-only) for PRs and drift checks" }
    "tf-apply-staging" = { who = "${local.pool}/attribute.tf_apply_staging/true", desc = "Terraform apply to staging from main" }
    "tf-apply-prod"    = { who = "${local.pool}/attribute.tf_apply_prod/true", desc = "Terraform apply to prod by approved manual run on main" }
    "deploy-staging"   = { who = "${local.pool}/attribute.deploy_staging/true", desc = "Build, push and deploy services to staging from main" }
    "deploy-prod"      = { who = "${local.pool}/attribute.deploy_prod/true", desc = "Promote images to prod by approved manual run on main" }
  }
}

resource "google_service_account" "ci" {
  for_each = local.ci_accounts

  project      = google_project.this["ops"].project_id
  account_id   = each.key
  display_name = each.key
  description  = each.value.desc
}

resource "google_service_account_iam_member" "wif" {
  for_each = local.ci_accounts

  service_account_id = google_service_account.ci[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member             = each.value.who
}

# ---------- Plan account: read-only everywhere ----------
resource "google_project_iam_member" "plan" {
  for_each = { for pair in setproduct(keys(local.projects), local.plan_roles) : "${pair[0]}|${pair[1]}" => { project = pair[0], role = pair[1] } }

  project = google_project.this[each.value.project].project_id
  role    = each.value.role
  member  = google_service_account.ci["tf-plan"].member
}

resource "google_storage_bucket_iam_member" "plan_state" {
  bucket = google_storage_bucket.state.name
  role   = "roles/storage.objectViewer"
  member = google_service_account.ci["tf-plan"].member
}

resource "google_billing_account_iam_member" "plan_billing" {
  billing_account_id = var.billing_account
  role               = "roles/billing.viewer"
  member             = google_service_account.ci["tf-plan"].member
}

# ---------- Apply accounts: admin of their own environment only ----------
resource "google_project_iam_member" "apply" {
  for_each = { for pair in setproduct(keys(local.envs), local.apply_roles) : "${pair[0]}|${pair[1]}" => { env = pair[0], role = pair[1] } }

  project = google_project.this[each.value.env].project_id
  role    = each.value.role
  member  = google_service_account.ci["tf-apply-${each.value.env}"].member
}

# Each apply account can read and write only its own environment's state.
resource "google_storage_bucket_iam_member" "apply_state" {
  for_each = local.envs

  bucket = google_storage_bucket.state.name
  role   = "roles/storage.objectAdmin"
  member = google_service_account.ci["tf-apply-${each.key}"].member

  condition {
    title       = "only-${each.key}-state"
    description = "Objects under envs/${each.key}/ plus bucket-level listing."
    expression  = "resource.type == 'storage.googleapis.com/Bucket' || resource.name.startsWith('projects/_/buckets/${var.state_bucket}/objects/envs/${each.key}/')"
  }
}

# Budgets live on the billing account.
resource "google_billing_account_iam_member" "apply_budgets" {
  for_each = local.envs

  billing_account_id = var.billing_account
  role               = "roles/billing.costsManager"
  member             = google_service_account.ci["tf-apply-${each.key}"].member
}

# ---------- Deploy accounts ----------
resource "google_project_iam_member" "deploy" {
  for_each = local.envs

  project = google_project.this[each.key].project_id
  role    = "roles/run.developer"
  member  = google_service_account.ci["deploy-${each.key}"].member
}

# ---------- Shared image registry ----------
locals {
  run_service_agents = {
    for env, _ in local.envs : env => "serviceAccount:service-${google_project.this[env].number}@serverless-robot-prod.iam.gserviceaccount.com"
  }
}

module "registry" {
  source = "../modules/artifact-registry"

  project_id    = google_project.this["ops"].project_id
  region        = var.region
  repository_id = "containers"
  writers       = [google_service_account.ci["deploy-staging"].member]
  readers = concat(
    values(local.run_service_agents),
    [google_service_account.ci["deploy-prod"].member],
  )

  depends_on = [module.ops_services, module.env_services]
}

# Ops-project logs (federation, state access) also stay in India.
module "ops_logging" {
  source = "../modules/logging"

  project_id = google_project.this["ops"].project_id
  region     = var.region

  depends_on = [module.ops_services]
}

import {
  to = module.ops_logging.google_logging_project_sink.default
  id = "projects/${var.project_ids.ops}/sinks/_Default"
}
