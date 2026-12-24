# Secret Manager secrets, replicated only inside India.
#   generated = true  -> Terraform writes a random value (ephemeral, write-only:
#                        never stored in state). Bump `version` to rotate.
#   generated = false -> the value comes from a third party; Terraform writes a
#                        placeholder once so services can start, and the owner
#                        adds the real value as a new version out of band.
resource "google_secret_manager_secret" "this" {
  for_each = var.secrets

  project   = var.project_id
  secret_id = each.key
  labels    = var.labels

  replication {
    user_managed {
      dynamic "replicas" {
        for_each = var.replica_locations
        content {
          location = replicas.value
        }
      }
    }
  }
}

ephemeral "random_password" "generated" {
  for_each = { for k, v in var.secrets : k => v if v.generated }

  length  = 64
  special = false
}

resource "google_secret_manager_secret_version" "generated" {
  for_each = { for k, v in var.secrets : k => v if v.generated }

  secret                 = google_secret_manager_secret.this[each.key].id
  secret_data_wo         = ephemeral.random_password.generated[each.key].result
  secret_data_wo_version = each.value.version

  # Bumping `version` replaces this resource. Keep the old version in Secret Manager, so running
  # services can still read it and JWT_SIGNING_KEY_PREVIOUS can point at it; the rotation runbook
  # disables it by hand (docs/infra/runbooks/secret-rotation.md).
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
  }
}

resource "google_secret_manager_secret_version" "placeholder" {
  for_each = { for k, v in var.secrets : k => v if !v.generated && !v.externally_written }

  secret                 = google_secret_manager_secret.this[each.key].id
  secret_data_wo         = "UNSET"
  secret_data_wo_version = 1
}

locals {
  accessor_grants = merge([
    for secret, cfg in var.secrets : {
      for member in cfg.accessors : "${secret}|${member}" => { secret = secret, member = member }
    }
  ]...)
}

resource "google_secret_manager_secret_iam_member" "accessors" {
  for_each = local.accessor_grants

  project   = var.project_id
  secret_id = google_secret_manager_secret.this[each.value.secret].secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = each.value.member
}
