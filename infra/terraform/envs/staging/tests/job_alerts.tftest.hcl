# Every scheduled job has both alerts: it failed, and it didn't run in its window (observability.md
# section 3.1). Plan only, with mock providers: no GCP.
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

run "every_scheduled_job_has_both_alerts" {
  command = plan

  assert {
    condition     = length(module.scheduler.names) == 9 && toset(module.monitoring.watched_jobs.failures) == toset(module.scheduler.names)
    error_message = "A scheduled job without a failure alert."
  }

  assert {
    condition     = toset(module.monitoring.watched_jobs.missed_runs) == toset(module.scheduler.names)
    error_message = "A scheduled job without a missed-run alert."
  }
}
