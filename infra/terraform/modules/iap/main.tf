# Who may reach the admin console (D18): an allow-list of Google identities
# on each IAP-protected backend, and the IAP service agent allowed to invoke
# the Cloud Run services behind it (so Cloud Run keeps enforcing IAM).
resource "google_project_service_identity" "iap" {
  provider = google-beta

  project = var.project_id
  service = "iap.googleapis.com"
}

resource "google_cloud_run_v2_service_iam_member" "iap_invoker" {
  for_each = toset(var.cloud_run_services)

  project  = var.project_id
  location = var.region
  name     = each.value
  role     = "roles/run.invoker"
  member   = google_project_service_identity.iap.member
}

locals {
  access_grants = merge([
    for bs in var.backend_services : {
      for m in var.allowed_members : "${bs}|${m}" => { backend = bs, member = m }
    }
  ]...)
}

resource "google_iap_web_backend_service_iam_member" "access" {
  for_each = local.access_grants

  project             = var.project_id
  web_backend_service = each.value.backend
  role                = "roles/iap.httpsResourceAccessor"
  member              = each.value.member
}
