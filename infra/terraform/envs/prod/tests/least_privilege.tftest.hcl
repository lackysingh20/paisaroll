# Each service account holds exactly what its code calls (docs/engineering/security.md section 4).
# A new grant fails here until the table in that section says why it's needed. Plan only, with
# mock providers: no GCP. This file is identical in envs/staging and envs/prod.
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

run "project_roles" {
  command = plan

  assert {
    condition = {
      for sa, roles in module.iam.grants.project_roles : sa => join(",", roles) if length(roles) > 0
      } == {
      for sa in ["run-api", "run-admin-api", "run-worker", "run-statement-parser", "run-jobs", "run-migrate", "run-privacy"] : sa => "roles/logging.logWriter"
    }
    error_message = "Services and jobs hold only roles/logging.logWriter on the project; the others hold nothing."
  }
}

run "who_may_use_an_account" {
  command = plan

  assert {
    condition = alltrue([
      for sa, members in module.iam.grants.act_as :
      join(",", members) == (startswith(sa, "run-") ? local.deployer : "")
    ])
    error_message = "Only the deployer acts as the accounts that run services and jobs, and nobody acts as the two invoker accounts."
  }

  assert {
    condition     = { for sa, members in module.iam.grants.token_creators : sa => join(",", members) if length(members) > 0 } == { "run-api" = local.sa["run-api"] }
    error_message = "Only the api signs, and only as itself (export links)."
  }

  assert {
    condition     = length(module.tasks.enqueuers) == 0
    error_message = "No code adds a Cloud Task yet, so nobody may."
  }
}

# A secret an account may read but isn't given is access nobody needs, and the other way round
# the service doesn't start.
run "secret_access_matches_what_is_mapped" {
  command = plan

  assert {
    condition = alltrue([
      for sa, refs in {
        "run-api"              = [module.api.secret_refs]
        "run-admin-api"        = [module.admin_api.secret_refs]
        "run-worker"           = [module.worker.secret_refs]
        "run-admin-web"        = [module.admin_web.secret_refs]
        "run-statement-parser" = [module.statement_parser.secret_refs]
        "run-jobs"             = [for k, j in module.jobs : j.secret_refs if k != local.privacy_job]
        "run-migrate"          = [module.job_migrate.secret_refs]
        "run-privacy"          = [module.jobs[local.privacy_job].secret_refs]
        "run-smoke"            = [module.job_smoke.secret_refs]
        "scheduler-invoker"    = []
        "tasks-invoker"        = []
      } :
      toset([for id, members in module.secrets.accessors : id if contains(members, local.sa[sa])]) ==
      toset(flatten([for r in refs : [for ref in values(r) : split(":", ref)[0]]]))
    ])
    error_message = "An account can read a secret it isn't given, or is given one it can't read."
  }

  assert {
    condition     = length(module.statement_parser.secret_refs) == 0
    error_message = "The statement parser reads strangers' files and no secret."
  }
}
