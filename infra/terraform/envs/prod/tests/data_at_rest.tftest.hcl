# What each environment sets for data at rest (security.md section 6): the modules' own tests prove
# the settings, this proves the environment doesn't loosen them. Plan only, with mock providers: no
# GCP. This file is identical in envs/staging and envs/prod.
mock_provider "google" {}
mock_provider "google-beta" {}

# Account names are known only after an apply, and the grants are keyed by them.
override_resource {
  target          = module.iam.google_service_account.this["run-api"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-api@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-api@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-api@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-admin-api"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-admin-api@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-admin-api@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-admin-api@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-worker"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-worker@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-worker@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-worker@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-admin-web"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-admin-web@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-admin-web@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-admin-web@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-statement-parser"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-statement-parser@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-statement-parser@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-statement-parser@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-jobs"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-jobs@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-jobs@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-jobs@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-privacy"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-privacy@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-privacy@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-privacy@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-migrate"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-migrate@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-migrate@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-migrate@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["run-smoke"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/run-smoke@paisaroll-test.iam.gserviceaccount.com"
    email  = "run-smoke@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:run-smoke@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["scheduler-invoker"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/scheduler-invoker@paisaroll-test.iam.gserviceaccount.com"
    email  = "scheduler-invoker@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:scheduler-invoker@paisaroll-test.iam.gserviceaccount.com"
  }
}

override_resource {
  target          = module.iam.google_service_account.this["tasks-invoker"]
  override_during = plan
  values = {
    name   = "projects/paisaroll-test/serviceAccounts/tasks-invoker@paisaroll-test.iam.gserviceaccount.com"
    email  = "tasks-invoker@paisaroll-test.iam.gserviceaccount.com"
    member = "serviceAccount:tasks-invoker@paisaroll-test.iam.gserviceaccount.com"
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

run "database_backups" {
  command = plan

  assert {
    condition     = module.db.backup == { enabled = true, point_in_time_recovery = true, log_days = 7, location = "asia-south2", retained_backups = 30 }
    error_message = "Backups and point-in-time recovery stay on, for the days the retention schedule promises."
  }
}

run "exports_bucket" {
  command = plan

  assert {
    condition     = module.exports_bucket.protection.delete_after_days == 8 && lower(module.exports_bucket.protection.location) == "asia-south1"
    error_message = "Export files stay in India and are deleted after 8 days."
  }

  assert {
    condition     = module.exports_bucket.protection.readers == toset([local.sa["run-api"]])
    error_message = "Only the api reads export files, to sign the download link."
  }
}
