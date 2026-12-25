# PaisaRoll environment. This file is identical in envs/staging and envs/prod;
# everything that differs between them is in env.tf.

data "google_project" "this" {
  project_id = var.project_id
}

locals {
  labels = { app = "paisaroll", env = local.env }

  # Deterministic Cloud Run URLs, so services can reference each other
  # without dependency cycles.
  run_url = { for s in ["worker", "statement-parser"] : s => "https://${s}-${data.google_project.this.number}.${local.region}.run.app" }

  deployer = "serviceAccount:deploy-${local.env}@${var.ops_project_id}.iam.gserviceaccount.com"
  smoke    = "serviceAccount:run-smoke@${var.project_id}.iam.gserviceaccount.com"
  sa       = module.iam.members

  # Metric and trace roles come back with the code that writes them (observability.md sections 3 and 4).
  telemetry_roles = ["roles/logging.logWriter"]
}

# ---------------- Foundation ----------------
module "services" {
  source = "../../modules/project-services"

  project_id = var.project_id
  services = [
    "billingbudgets.googleapis.com",
    "cloudscheduler.googleapis.com",
    "cloudtasks.googleapis.com",
    "cloudtrace.googleapis.com",
    "compute.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "iap.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "servicenetworking.googleapis.com",
    "sqladmin.googleapis.com",
    "storage.googleapis.com",
  ]
}

module "network" {
  source = "../../modules/network"

  project_id      = var.project_id
  name            = "paisaroll"
  region          = local.region
  serverless_cidr = "10.10.0.0/22"

  depends_on = [module.services]
}

module "iam" {
  source = "../../modules/iam"

  project_id     = var.project_id
  act_as_members = [local.deployer]

  service_accounts = {
    "run-api" = {
      display_name  = "api service"
      project_roles = local.telemetry_roles
      # Signs V4 URLs for data exports as itself (signBlob; WS2 request W3).
      token_creator_members = ["serviceAccount:run-api@${var.project_id}.iam.gserviceaccount.com"]
    }
    "run-admin-api" = {
      display_name  = "admin-api service"
      project_roles = local.telemetry_roles
    }
    "run-worker" = {
      display_name  = "worker service"
      project_roles = local.telemetry_roles
    }
    "run-admin-web" = {
      display_name = "admin-web service (static files; no roles)"
    }
    "run-statement-parser" = {
      display_name  = "statement-parser service"
      project_roles = local.telemetry_roles
    }
    "run-jobs" = {
      display_name  = "Scheduled jobs and migrations"
      project_roles = local.telemetry_roles
    }
    "run-privacy" = {
      display_name  = "privacy-requests job (its own database user)"
      project_roles = local.telemetry_roles
    }
    "run-smoke" = {
      display_name = "Deploy smoke test (in-VPC /health checks; no roles)"
    }
    "scheduler-invoker" = {
      display_name  = "Cloud Scheduler -> Cloud Run jobs"
      runs_workload = false
    }
    "tasks-invoker" = {
      # Nothing creates tasks yet. The service that does needs act_as_members here (tasks carry
      # this account's OIDC token) and enqueuers on module.tasks.
      display_name  = "Cloud Tasks -> worker (OIDC)"
      runs_workload = false
    }
  }

  depends_on = [module.services]
}

# ---------------- Data ----------------
module "secrets" {
  source = "../../modules/secrets"

  project_id        = var.project_id
  replica_locations = [local.region, local.dr_region]
  labels            = local.labels

  # PROPOSED secret set; WS2 confirms names and consumers.
  secrets = {
    "db-password"               = { externally_written = true, accessors = [local.sa["run-api"], local.sa["run-admin-api"], local.sa["run-jobs"]] }
    "db-privacy-password"       = { externally_written = true, accessors = [local.sa["run-privacy"]] }
    "jwt-signing-key"           = { generated = true, accessors = [local.sa["run-api"]] }
    "phone-hmac-key"            = { generated = true, accessors = [local.sa["run-api"], local.sa["run-admin-api"], local.sa["run-jobs"], local.sa["run-privacy"]] }
    "otp-hmac-key"              = { generated = true, accessors = [local.sa["run-api"]] }
    "phone-encryption-key"      = { generated = true, accessors = [local.sa["run-api"], local.sa["run-admin-api"], local.sa["run-jobs"], local.sa["run-privacy"]] }
    "msg91-auth-key"            = { accessors = [local.sa["run-api"], local.sa["run-jobs"], local.sa["run-privacy"]] }
    "whatsapp-token"            = { accessors = [local.sa["run-api"]] }
    "expo-access-token"         = { accessors = [local.sa["run-jobs"]] }
    "sentry-dsn"                = { accessors = [local.sa["run-api"], local.sa["run-admin-api"], local.sa["run-worker"], local.sa["run-jobs"], local.sa["run-privacy"]] }
    "revenuecat-webhook-secret" = { accessors = [local.sa["run-api"]] }
    # PostHog personal API key with person:write: erasure deletes the member's analytics (CL 107 E38).
    "posthog-personal-api-key" = { accessors = [local.sa["run-privacy"]] }
  }

  depends_on = [module.services]
}

module "db" {
  source = "../../modules/cloudsql-postgres"

  project_id         = var.project_id
  name               = local.sql.instance_name # per env, so a restore can cut over to a clone
  region             = local.region
  backup_region      = local.dr_region
  tier               = local.sql.tier
  high_availability  = local.sql.high_availability
  disk_size_gb       = local.sql.disk_size_gb
  network_id         = module.network.network_id
  password_secret_id = module.secrets.ids["db-password"]
  # The privacy-requests job's own user (security.md section 8.1, A6).
  privacy_password_secret_id = module.secrets.ids["db-privacy-password"]
  labels                     = local.labels
  deletion_protection        = true

  depends_on = [module.network]
}

locals {
  # Env-var contract, confirmed by WS2. TLS is verified against the instance's CA and DNS
  # name; services still connect to the private IP (ADR 0201).
  db_env = {
    DB_HOST           = module.db.private_ip
    DB_PORT           = "5432"
    DB_NAME           = module.db.database_name
    DB_USER           = module.db.user_name
    DB_SSL            = "verify-full"
    DB_CA_CERT        = module.db.server_ca_pem
    DB_SSL_SERVERNAME = module.db.dns_name
  }

  # Data exports: written by the privacy-requests job, read and signed by the api (W3).
  exports_env = {
    EXPORTS_BUCKET = module.exports_bucket.name
  }

  # MSG91 DLT ids (env.tf `sms`). Empty until the owner registers the templates; production
  # refuses to start without them (checkProductionSettings in apps/api/src/core/env.ts).
  n05_env = {
    MSG91_TEMPLATE_N05 = local.sms.msg91_template_n05
  }

  # PostHog project for erasure (env.tf `provider_ids`); deletion stays off until it and the key exist.
  posthog_env = {
    POSTHOG_PROJECT_ID = local.provider_ids.posthog_project_id
  }
  otp_sms_env = {
    MSG91_TEMPLATE_ID = local.sms.msg91_template_id
    SMS_APP_HASH      = local.sms.sms_app_hash
  }

  # The api's other provider ids (env.tf `provider_ids`), empty until the owner has them.
  provider_ids_env = {
    WHATSAPP_PHONE_NUMBER_ID = local.provider_ids.whatsapp_phone_number_id
    WHATSAPP_TEMPLATE_NAME   = local.provider_ids.whatsapp_template_name
    APPLE_TEAM_ID            = local.provider_ids.apple_team_id
  }

  # W-5: no GCP_REGION; nothing reads it (Cloud Tasks takes TASKS_LOCATION).
  common_env = {
    APP_ENV        = local.env
    GCP_PROJECT_ID = var.project_id
    LOG_LEVEL      = "info"
  }

  tasks_env = {
    TASKS_LOCATION   = local.region
    TASKS_WORKER_URL = local.run_url["worker"]
    TASKS_INVOKER_SA = module.iam.emails["tasks-invoker"]
  }

  # The one job that may delete consents and audit rows signs in as its own database user.
  privacy_job = "privacy-requests"
  # What every scheduled job reads.
  job_secret_env = {
    PHONE_HMAC_KEY       = "phone-hmac-key"
    PHONE_ENCRYPTION_KEY = "phone-encryption-key"
    MSG91_AUTH_KEY       = "msg91-auth-key"
    SENTRY_DSN           = "sentry-dsn"
  }
  # Only during a rotation of the phone key: the second version that everything reading stored
  # phone numbers can also open them with (variables.tf; secret-rotation.md section 6).
  phone_previous_secret_env = var.phone_encryption_previous_version == null ? {} : {
    PHONE_ENCRYPTION_KEY_PREVIOUS = { secret = "phone-encryption-key", version = var.phone_encryption_previous_version }
  }
  secret_env = {
    api = {
      DB_PASSWORD               = "db-password"
      JWT_SIGNING_KEY           = "jwt-signing-key"
      OTP_HMAC_KEY              = "otp-hmac-key"
      PHONE_HMAC_KEY            = "phone-hmac-key"
      PHONE_ENCRYPTION_KEY      = "phone-encryption-key"
      MSG91_AUTH_KEY            = "msg91-auth-key"
      WHATSAPP_TOKEN            = "whatsapp-token"
      SENTRY_DSN                = "sentry-dsn"
      REVENUECAT_WEBHOOK_SECRET = "revenuecat-webhook-secret"
    }
    admin_api = {
      DB_PASSWORD          = "db-password"
      PHONE_HMAC_KEY       = "phone-hmac-key"
      PHONE_ENCRYPTION_KEY = "phone-encryption-key"
      SENTRY_DSN           = "sentry-dsn"
    }
    # W-6: the worker reads no database settings or keys yet (readWorkerConfig).
    worker = {
      SENTRY_DSN = "sentry-dsn"
    }
    jobs = merge(local.job_secret_env, {
      DB_PASSWORD       = "db-password"
      EXPO_ACCESS_TOKEN = "expo-access-token"
    })
    privacy = merge(local.job_secret_env, {
      DB_PASSWORD              = "db-privacy-password"
      POSTHOG_PERSONAL_API_KEY = "posthog-personal-api-key"
    })
  }
}

# Data exports hold personal data: India only, private, deleted after 8 days (the 7-day
# download window plus a day of margin; WS2 request W3, Q2 ruling).
module "exports_bucket" {
  source = "../../modules/storage-bucket"

  project_id        = var.project_id
  name              = "${var.project_id}-exports"
  location          = local.region
  delete_after_days = 8
  # The privacy-requests job replaces a file a failed run left behind and deletes files when the
  # download window ends or the account is erased (retention.md §8), so it needs delete as well.
  # admin-api builds an export at once on an A-05 retry (conflict log 91; owner, CL 107 H3).
  object_writers = [local.sa["run-privacy"], local.sa["run-admin-api"]]
  writer_role_id = "exportsObjectWriter"
  object_viewers = [local.sa["run-api"]]
  labels         = local.labels

  depends_on = [module.services]
}

module "tasks" {
  source = "../../modules/tasks"

  project_id = var.project_id
  region     = local.region

  # PROPOSED queues. Statement PDFs never go through Cloud Tasks (1 MiB payload cap, and
  # PDFs are never stored): the api calls statement-parser directly (ruling, 2026-12-06).
  queues = {
    "push-fanout" = { max_dispatches_per_second = 100, max_concurrent_dispatches = 50 }
    "exports"     = { max_dispatches_per_second = 5, max_concurrent_dispatches = 5 }
  }

  depends_on = [module.services]
}

# ---------------- Services ----------------
# The api image runs api, admin-api, worker and every job; ENTRYPOINT is node
# and Terraform only sets args (PROPOSED entry files; WS2 confirms).
module "api" {
  source = "../../modules/cloud-run-service"

  project_id            = var.project_id
  region                = local.region
  name                  = "api"
  service_account_email = module.iam.emails["run-api"]
  ingress               = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
  invoker_iam_disabled  = true # public API; only reachable through the LB + Cloud Armor
  min_instances         = local.run.api.min
  max_instances         = local.run.api.max
  concurrency           = local.run.api.concurrency
  memory                = local.run.api.memory
  request_timeout       = "120s" # a statement upload: sending 10 MB, then up to 60 s for the parser
  vpc_subnet_id         = module.network.serverless_subnet_id
  env = merge(local.common_env, local.db_env, local.tasks_env, local.exports_env, local.otp_sms_env, local.n05_env, local.provider_ids_env, {
    DB_POOL_MAX          = tostring(local.run.api.db_pool)
    STATEMENT_PARSER_URL = local.run_url["statement-parser"]
  })
  secret_env      = local.secret_env.api
  secret_versions = local.secret_versions
  # Only during a rotation of the signing key (env.tf) or the phone key; absent otherwise.
  previous_secret_env = merge(local.phone_previous_secret_env, local.jwt_previous_version == null ? {} : {
    JWT_SIGNING_KEY_PREVIOUS = { secret = "jwt-signing-key", version = local.jwt_previous_version }
  })
  labels = local.labels

  depends_on = [module.secrets, module.db]
}

module "admin_api" {
  source = "../../modules/cloud-run-service"

  project_id            = var.project_id
  region                = local.region
  name                  = "admin-api"
  args                  = ["dist/admin.js"]
  service_account_email = module.iam.emails["run-admin-api"]
  ingress               = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
  invoker_members       = [local.smoke]
  min_instances         = local.run.admin_api.min
  max_instances         = local.run.admin_api.max
  concurrency           = local.run.admin_api.concurrency
  vpc_subnet_id         = module.network.serverless_subnet_id
  env = merge(local.common_env, local.db_env, local.exports_env, {
    DB_POOL_MAX = tostring(local.run.admin_api.db_pool)
    # admin-api verifies the IAP JWT against this audience.
    IAP_AUDIENCE = "/projects/${data.google_project.this.number}/global/backendServices/${module.lb.backend_service_ids["admin-api"]}"
  })
  secret_env          = local.secret_env.admin_api
  secret_versions     = local.secret_versions
  previous_secret_env = local.phone_previous_secret_env
  labels              = local.labels

  depends_on = [module.secrets, module.db]
}

module "worker" {
  source = "../../modules/cloud-run-service"

  project_id            = var.project_id
  region                = local.region
  name                  = "worker"
  args                  = ["dist/worker.js"]
  service_account_email = module.iam.emails["run-worker"]
  ingress               = "INGRESS_TRAFFIC_INTERNAL_ONLY" # Cloud Tasks only
  invoker_members       = [local.sa["tasks-invoker"], local.smoke]
  min_instances         = 0
  max_instances         = local.run.worker.max
  concurrency           = local.run.worker.concurrency
  request_timeout       = "600s"
  vpc_subnet_id         = module.network.serverless_subnet_id
  env                   = merge(local.common_env, local.tasks_env)
  secret_env            = local.secret_env.worker
  secret_versions       = local.secret_versions
  labels                = local.labels

  depends_on = [module.secrets]
}

module "admin_web" {
  source = "../../modules/cloud-run-service"

  project_id            = var.project_id
  region                = local.region
  name                  = "admin-web"
  service_account_email = module.iam.emails["run-admin-web"]
  ingress               = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
  invoker_members       = [local.smoke]
  min_instances         = 0
  max_instances         = local.run.admin_web.max
  memory                = "256Mi"
  env                   = { APP_ENV = local.env }
  labels                = local.labels

  depends_on = [module.services]
}

# Owned by WS5. Internal only, invokable only by the api service account.
# No VPC egress: it reads uploads in memory and calls nothing.
module "statement_parser" {
  source = "../../modules/cloud-run-service"

  project_id            = var.project_id
  region                = local.region
  name                  = "statement-parser"
  service_account_email = module.iam.emails["run-statement-parser"]
  ingress               = "INGRESS_TRAFFIC_INTERNAL_ONLY"
  invoker_members       = [local.sa["run-api"], local.smoke]
  min_instances         = 0
  max_instances         = local.run.statement_parser.max
  concurrency           = local.run.statement_parser.concurrency
  memory                = "2Gi" # PROPOSED by WS5
  request_timeout       = "120s"
  env                   = { APP_ENV = local.env }
  labels                = local.labels

  depends_on = [module.secrets]
}

# ---------------- Jobs ----------------
locals {
  # Times are Asia/Kolkata. PROPOSED values are open questions.
  scheduled_jobs = {
    "salary-credit"          = { schedule = "5 0 * * *", description = "Salary credit, 00:05 daily" }
    "cycle-close"            = { schedule = "10 0 * * *", description = "Monthly Roll cycle close, 00:10 daily" }
    "coins"                  = { schedule = "0 1 * * *", description = "Coin awards, 01:00 daily" }
    "coin-expiry"            = { schedule = "0 2 * * *", description = "Coin FIFO expiry, 02:00 daily" }
    "bill-reminders"         = { schedule = "0 10 * * *", description = "Bill and EMI reminders, 10:00 daily" }
    "nudges"                 = { schedule = "*/15 * * * *", description = "Nudges for the users' reminder slots, every 15 minutes" }
    "notifications-dispatch" = { schedule = "*/5 * * * *", description = "Push dispatcher, every 5 minutes (notifications.md section 4)" }
    "weekly-checkin"         = { schedule = "0 19 * * 0", description = "PROPOSED Sunday 19:00 (open question 3)" }
    "privacy-requests"       = { schedule = "0 * * * *", description = "PROPOSED hourly data export and deletion runs" }
  }
}

module "job_migrate" {
  source = "../../modules/cloud-run-job"

  project_id            = var.project_id
  region                = local.region
  name                  = "migrate"
  args                  = ["dist/migrate.js"]
  service_account_email = module.iam.emails["run-jobs"]
  max_retries           = 0
  vpc_subnet_id         = module.network.serverless_subnet_id
  env                   = merge(local.common_env, local.db_env, { DB_POOL_MAX = "2" })
  secret_env            = { DB_PASSWORD = "db-password" }
  labels                = local.labels

  depends_on = [module.secrets, module.db]
}

# Deploy smoke test (deploy-services.yml). GitHub's runners can't reach the services: their
# ingress is load-balancer or internal only. This job runs inside the VPC, calls /health on
# each URL in SMOKE_TARGETS (set per execution by the workflow: the new revisions' tagged
# URLs) with an ID token for its audience, and fails if any answer isn't 2xx. Node from the
# api image; no extra image or dependency. run-smoke holds only run.invoker on the services.
locals {
  smoke_js = <<-EOT
    const targets = JSON.parse(process.env.SMOKE_TARGETS || '[]');
    if (targets.length === 0) { console.error('SMOKE_TARGETS is empty'); process.exit(2); }
    const md = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=';
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let failed = 0;
    for (const t of targets) {
      let last = '';
      for (let i = 0; i < 3; i++) {
        try {
          const tok = await (await fetch(md + encodeURIComponent(t.audience), { headers: { 'Metadata-Flavor': 'Google' } })).text();
          const r = await fetch(new URL('/health', t.url), { headers: { authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(10000) });
          last = String(r.status);
          if (r.ok) break;
        } catch (e) { last = e.name; }
        await sleep(5000);
      }
      const ok = last === '200';
      if (!ok) failed++;
      console.log(JSON.stringify({ severity: ok ? 'INFO' : 'ERROR', message: 'smoke', service: t.service, status: last }));
    }
    process.exit(failed ? 1 : 0);
  EOT
}

module "job_smoke" {
  source = "../../modules/cloud-run-job"

  project_id            = var.project_id
  region                = local.region
  name                  = "smoke"
  args                  = ["--input-type=module", "-e", local.smoke_js]
  service_account_email = module.iam.emails["run-smoke"]
  max_retries           = 0
  timeout               = "300s"
  vpc_subnet_id         = module.network.serverless_subnet_id
  labels                = local.labels

  depends_on = [module.services]
}

module "jobs" {
  source   = "../../modules/cloud-run-job"
  for_each = local.scheduled_jobs

  project_id            = var.project_id
  region                = local.region
  name                  = each.key
  args                  = ["dist/jobs.js", each.key]
  service_account_email = each.key == local.privacy_job ? module.iam.emails["run-privacy"] : module.iam.emails["run-jobs"]
  invoker_members       = [local.sa["scheduler-invoker"]]
  vpc_subnet_id         = module.network.serverless_subnet_id
  env                   = merge(local.common_env, local.db_env, local.exports_env, local.n05_env, local.posthog_env, each.key == local.privacy_job ? { DB_USER = module.db.privacy_user_name } : {}, { DB_POOL_MAX = tostring(lookup(local.job_db_pools, each.key, local.job_db_pool)) })
  secret_env            = each.key == local.privacy_job ? local.secret_env.privacy : local.secret_env.jobs
  secret_versions       = local.secret_versions
  previous_secret_env   = local.phone_previous_secret_env
  labels                = local.labels

  depends_on = [module.secrets, module.db]
}

module "scheduler" {
  source = "../../modules/scheduler"

  project_id                    = var.project_id
  region                        = local.region
  invoker_service_account_email = module.iam.emails["scheduler-invoker"]
  jobs = {
    for k, v in local.scheduled_jobs : k => {
      cloud_run_job = module.jobs[k].name
      schedule      = v.schedule
      description   = v.description
    }
  }
}

# ---------------- Edge ----------------
module "lb" {
  source = "../../modules/lb-armor"

  project_id               = var.project_id
  region                   = local.region
  name                     = "paisaroll"
  waf_preview              = local.waf_preview
  iap_oauth2_client_id     = var.iap_oauth2_client_id
  iap_oauth2_client_secret = var.iap_oauth2_client_secret

  backends = {
    "api"       = { cloud_run_service = "api" }
    "admin-web" = { cloud_run_service = "admin-web", iap = true }
    "admin-api" = { cloud_run_service = "admin-api", iap = true }
  }

  default_backend = "api"
  hosts = {
    (local.hosts.api)   = { default_backend = "api" }
    (local.hosts.admin) = { default_backend = "admin-web", path_rules = { "/admin/*" = "admin-api" } } # PROPOSED path; WS10 confirms
  }

  depends_on = [module.services]
}

module "iap" {
  source = "../../modules/iap"

  project_id         = var.project_id
  region             = local.region
  backend_services   = [module.lb.backend_service_names["admin-web"], module.lb.backend_service_names["admin-api"]]
  cloud_run_services = [module.admin_web.name, module.admin_api.name]
  allowed_members    = var.admin_allowed_members
}

# ---------------- Operations ----------------
module "logging" {
  source = "../../modules/logging"

  project_id = var.project_id
  region     = local.region

  depends_on = [module.services]
}

module "monitoring" {
  source = "../../modules/monitoring"

  project_id          = var.project_id
  notification_emails = var.notification_emails
  billing_account     = var.billing_account
  budget              = local.budget
  cloudsql_instance   = module.db.instance_name

  uptime_checks = {
    "api health" = { host = local.hosts.api, path = "/health" }
  }

  slo_services = {
    "api" = { availability_goal = 0.995, latency_threshold_ms = 300, latency_goal = 0.95 }
  }

  # One failed execution alerts: it has already failed twice, the run and its retry. Erasure is due
  # by day 30, so privacy-requests alerts after three hourly runs in a row (retention.md section 7.3).
  job_failure_alerts = {
    for k, j in module.jobs : j.name => {
      failures = k == local.privacy_job ? 3 : 1
      window   = k == local.privacy_job ? "10800s" : "3600s"
      runbook  = "docs/infra/runbooks/rerun-scheduled-job.md#4-if-it-fails-again"
    }
  }

  job_missed_run_alerts = {
    for k, j in module.jobs : j.name => {
      schedule = local.scheduled_jobs[k].schedule
      runbook  = "docs/infra/runbooks/rerun-scheduled-job.md#5-if-it-didnt-run"
    }
  }

  # PROPOSED threshold (otp-provider-outage.md section 2).
  otp_send_failures = { service = "api", ratio = 0.2 }
  # PROPOSED surge alert: off until the owner picks a number, after two weeks of beta traffic.
  otp_sends_per_hour = null

  depends_on = [module.services]
}
