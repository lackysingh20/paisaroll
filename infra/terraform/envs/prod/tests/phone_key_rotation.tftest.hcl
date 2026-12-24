# PHONE_ENCRYPTION_KEY_PREVIOUS on everything that reads stored phone numbers (ADR 0201,
# docs/infra/runbooks/secret-rotation.md section 6). Plan only, with mock providers: no GCP.
# This file is identical in envs/staging and envs/prod.
mock_provider "google" {}
mock_provider "google-beta" {}

# The account names are known only after an apply, and the grants are keyed by them.
override_module {
  target          = module.iam
  override_during = plan
  outputs = {
    members = {
      "run-api"              = "serviceAccount:run-api@paisaroll-test.iam.gserviceaccount.com"
      "run-admin-api"        = "serviceAccount:run-admin-api@paisaroll-test.iam.gserviceaccount.com"
      "run-worker"           = "serviceAccount:run-worker@paisaroll-test.iam.gserviceaccount.com"
      "run-admin-web"        = "serviceAccount:run-admin-web@paisaroll-test.iam.gserviceaccount.com"
      "run-statement-parser" = "serviceAccount:run-statement-parser@paisaroll-test.iam.gserviceaccount.com"
      "run-jobs"             = "serviceAccount:run-jobs@paisaroll-test.iam.gserviceaccount.com"
      "run-privacy"          = "serviceAccount:run-privacy@paisaroll-test.iam.gserviceaccount.com"
      "run-migrate"          = "serviceAccount:run-migrate@paisaroll-test.iam.gserviceaccount.com"
      "run-smoke"            = "serviceAccount:run-smoke@paisaroll-test.iam.gserviceaccount.com"
      "scheduler-invoker"    = "serviceAccount:scheduler-invoker@paisaroll-test.iam.gserviceaccount.com"
      "tasks-invoker"        = "serviceAccount:tasks-invoker@paisaroll-test.iam.gserviceaccount.com"
    }
    emails = {
      "run-api"              = "run-api@paisaroll-test.iam.gserviceaccount.com"
      "run-admin-api"        = "run-admin-api@paisaroll-test.iam.gserviceaccount.com"
      "run-worker"           = "run-worker@paisaroll-test.iam.gserviceaccount.com"
      "run-admin-web"        = "run-admin-web@paisaroll-test.iam.gserviceaccount.com"
      "run-statement-parser" = "run-statement-parser@paisaroll-test.iam.gserviceaccount.com"
      "run-jobs"             = "run-jobs@paisaroll-test.iam.gserviceaccount.com"
      "run-privacy"          = "run-privacy@paisaroll-test.iam.gserviceaccount.com"
      "run-migrate"          = "run-migrate@paisaroll-test.iam.gserviceaccount.com"
      "run-smoke"            = "run-smoke@paisaroll-test.iam.gserviceaccount.com"
      "scheduler-invoker"    = "scheduler-invoker@paisaroll-test.iam.gserviceaccount.com"
      "tasks-invoker"        = "tasks-invoker@paisaroll-test.iam.gserviceaccount.com"
    }
  }
}

variables {
  project_id               = "paisaroll-test"
  ops_project_id           = "paisaroll-ops-test"
  billing_account          = "000000-000000-000000"
  notification_emails      = ["alerts@example.com"]
  admin_allowed_members    = ["group:admins@example.com"]
  iap_oauth2_client_id     = "client"
  iap_oauth2_client_secret = "not-a-secret"
  adopt_default_log_sink   = false # mock providers can't import
}

run "no_previous_key_outside_a_rotation" {
  command = plan

  assert {
    condition = alltrue([
      for refs in concat([module.api.secret_refs, module.admin_api.secret_refs], [for j in module.jobs : j.secret_refs]) :
      refs["PHONE_ENCRYPTION_KEY"] == "phone-encryption-key:1" && !contains(keys(refs), "PHONE_ENCRYPTION_KEY_PREVIOUS")
    ])
    error_message = "Outside a rotation only the pinned phone key is mapped: an empty previous key would stop the api from starting."
  }
}

run "previous_key_during_a_rotation" {
  command = plan

  variables {
    phone_encryption_previous_version = "2"
  }

  assert {
    condition = alltrue([
      for refs in concat([module.api.secret_refs, module.admin_api.secret_refs], [for j in module.jobs : j.secret_refs]) :
      refs["PHONE_ENCRYPTION_KEY"] == "phone-encryption-key:1" && lookup(refs, "PHONE_ENCRYPTION_KEY_PREVIOUS", "") == "phone-encryption-key:2"
    ])
    error_message = "The api, admin-api and every scheduled job read the second key while a rotation runs."
  }

  assert {
    condition = alltrue([
      for refs in [module.worker.secret_refs, module.statement_parser.secret_refs, module.admin_web.secret_refs, module.job_migrate.secret_refs] :
      !contains(keys(refs), "PHONE_ENCRYPTION_KEY_PREVIOUS")
    ])
    error_message = "Services that read no phone numbers get no phone key."
  }
}

run "the_two_keys_must_differ" {
  command = plan

  variables {
    phone_encryption_previous_version = "1"
  }

  expect_failures = [var.phone_encryption_previous_version]
}

run "the_previous_key_is_a_version_number" {
  command = plan

  variables {
    phone_encryption_previous_version = "latest"
  }

  expect_failures = [var.phone_encryption_previous_version]
}
