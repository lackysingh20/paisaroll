# Enables the Google APIs a project needs. APIs stay enabled on destroy so that
# removing one line here never breaks resources that still depend on the API.
resource "google_project_service" "this" {
  for_each = toset(var.services)

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}
