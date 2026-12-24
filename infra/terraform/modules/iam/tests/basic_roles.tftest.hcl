# No owner or editor role anywhere in infra/terraform (security.md section 4). Plan only, with a
# mock provider: no GCP.
mock_provider "google" {}

variables {
  project_id       = "paisaroll-test"
  service_accounts = { "run-api" = { display_name = "api service" } }
}

run "no_owner_or_editor_in_any_terraform_file" {
  command = plan

  # The scan must find files, or it proves nothing.
  assert {
    condition     = contains(fileset("${path.module}/../..", "**/*.tf"), "bootstrap/main.tf") && contains(fileset("${path.module}/../..", "**/*.tf"), "envs/prod/main.tf")
    error_message = "The scan doesn't see the bootstrap and environment files."
  }

  assert {
    condition = length([
      for f in fileset("${path.module}/../..", "**/*.tf") : f
      if length(regexall("\"roles/(owner|editor)\"", file("${path.module}/../../${f}"))) > 0
    ]) == 0
    error_message = "roles/owner and roles/editor are never granted: name the narrow role the code needs."
  }
}

run "an_account_cannot_be_given_a_basic_role" {
  command = plan

  variables {
    service_accounts = { "run-api" = { display_name = "api service", project_roles = ["roles/editor"] } }
  }

  expect_failures = [var.service_accounts]
}

run "invoker_accounts_are_not_open_to_the_deployer" {
  command = plan

  variables {
    act_as_members = ["serviceAccount:deploy@example.iam.gserviceaccount.com"]
    service_accounts = {
      "run-api"       = { display_name = "api service" }
      "tasks-invoker" = { display_name = "Cloud Tasks", runs_workload = false }
    }
  }

  assert {
    condition     = output.grants.act_as["run-api"] == tolist(["serviceAccount:deploy@example.iam.gserviceaccount.com"]) && length(output.grants.act_as["tasks-invoker"]) == 0
    error_message = "The deployer acts only as accounts that run a service or a job."
  }
}

# Google gives the project's default Compute Engine account the editor role by itself when the API
# is switched on, so no scan of these files can see it.
run "google_default_accounts_lose_their_editor_role" {
  command = plan

  assert {
    condition     = google_project_default_service_accounts.this.action == "DEPRIVILEGE" && google_project_default_service_accounts.this.project == var.project_id
    error_message = "The default service accounts keep Google's automatic editor role."
  }
}
