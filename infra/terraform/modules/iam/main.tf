# One service account per workload, each with only the project roles it needs.
# Resource-level grants (secret access, queue enqueue, invoker) live with the
# resource they protect, in the secrets, tasks and cloud-run-* modules.
resource "google_service_account" "this" {
  for_each = var.service_accounts

  project      = var.project_id
  account_id   = each.key
  display_name = each.value.display_name
  description  = each.value.description
}

# Switching the Compute API on creates a default account that Google makes a project editor. No
# service or job runs as it, so it loses the role. The account itself stays (Google expects it).
resource "google_project_default_service_accounts" "this" {
  project = var.project_id
  action  = "DEPRIVILEGE"
}

locals {
  project_grants = merge([
    for sa, cfg in var.service_accounts : {
      for role in cfg.project_roles : "${sa}|${role}" => { sa = sa, role = role }
    }
  ]...)

  token_creator_grants = merge([
    for sa, cfg in var.service_accounts : {
      for member in cfg.token_creator_members : "${sa}|${member}" => { sa = sa, member = member }
    }
  ]...)

  act_as_grants = merge([
    for sa, cfg in var.service_accounts : {
      for member in concat(cfg.runs_workload ? var.act_as_members : [], cfg.act_as_members) : "${sa}|${member}" => { sa = sa, member = member }
    }
  ]...)
}

resource "google_project_iam_member" "this" {
  for_each = local.project_grants

  project = var.project_id
  role    = each.value.role
  member  = google_service_account.this[each.value.sa].member
}

# Lets an account sign as this one (signBlob), for example the api signing V4 URLs as itself.
resource "google_service_account_iam_member" "token_creator" {
  for_each = local.token_creator_grants

  service_account_id = google_service_account.this[each.value.sa].name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = each.value.member
}

# Lets deployers and token-minting services act as these accounts.
resource "google_service_account_iam_member" "act_as" {
  for_each = local.act_as_grants

  service_account_id = google_service_account.this[each.value.sa].name
  role               = "roles/iam.serviceAccountUser"
  member             = each.value.member
}
