# Everything that differs between staging and prod. Staging is cut down to fit
# about US$80-120 a month (master plan section 7): no HA, no warm instances.
locals {
  env       = "staging"
  region    = "asia-south1"
  dr_region = "asia-south2"

  hosts = {
    api   = "api.staging.paisaroll.com"   # PROPOSED
    admin = "admin.staging.paisaroll.com" # PROPOSED
  }

  sql = {
    instance_name     = "paisaroll-pg"     # change to cut over to a restored clone (database-restore.md section 5)
    tier              = "db-custom-1-3840" # 1 vCPU / 3.75 GB
    high_availability = false
    disk_size_gb      = 20
  }

  # api, on the module's default of 1 CPU: one instance has room for 100 to 150 requests a second,
  # but not with a pool of 2. At 20 requests at once Cloud Run adds an instance (at 12, its 60%)
  # before they queue for long for the pool's 6 connections. The measurements: docs/infra/environments.md.
  # Connection budget (must stay <= 100, with the services counted twice for a deployment):
  #   2 x (api 4 x 6 = 24, admin-api 2 x 2 = 4) + jobs 28 + migrate 2 = 86 (docs/infra/connection-budget.md)
  run = {
    api              = { min = 0, max = 4, concurrency = 20, memory = "1Gi", db_pool = 6 }
    admin_api        = { min = 0, max = 2, concurrency = 80, db_pool = 2 }
    worker           = { max = 3, concurrency = 10 }
    admin_web        = { max = 2 }
    statement_parser = { max = 2, concurrency = 2 }
  }
  job_db_pool = 2
  # These take every member due, as many at once as they have connections. With 2 they would miss
  # their time at 100,000 members (docs/qa/load-and-performance.md).
  job_db_pools = {
    "cycle-close"            = 8
    "coins"                  = 8
    "weekly-checkin"         = 8
    "nudges"                 = 4
    "notifications-dispatch" = 4
  }

  # Secrets pinned to a version instead of latest. A new version of either phone key would make
  # stored phone data unreadable or unfindable; bump these only with a re-key job (ADR 0201).
  secret_versions = {
    "phone-hmac-key"       = "1"
    "phone-encryption-key" = "1"
  }

  # Only while rotating jwt-signing-key: the old version's number, for example "1", so the api
  # still accepts tokens signed with it (secret-rotation.md section 2). null = no previous key.
  jwt_previous_version = null

  # MSG91 DLT ids, not secrets: the OTP template, the N05 deletion-notice template, and the Android
  # SMS Retriever hash of the release signing key. Empty until the owner has them (D14); the api
  # and jobs then start in staging, and refuse to start in prod.
  sms = {
    msg91_template_id  = ""
    msg91_template_n05 = ""
    sms_app_hash       = ""
  }

  # Other provider ids the api reads, not secrets; empty until the owner has them (D14). WhatsApp
  # Cloud API: the sending number's ID and the approved OTP template's name (the WhatsApp OTP
  # channel). Apple: the developer team ID, part of App Attest's app ID (TEAMID.com.paisaroll.app).
  provider_ids = {
    whatsapp_phone_number_id = ""
    whatsapp_template_name   = ""
    apple_team_id            = ""
    # PostHog Cloud EU project ID, for deleting a member's analytics at erasure (CL 107 E38).
    posthog_project_id = ""
  }

  # Tune WAF false positives here first, then enforce in prod.
  waf_preview = true

  # PROPOSED: about US$120.
  budget = { amount = 10000, currency_code = "INR" }
}
