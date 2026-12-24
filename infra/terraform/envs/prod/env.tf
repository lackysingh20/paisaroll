# Everything that differs between staging and prod. Sizing from master plan
# section 6 (10k daily users, 10x headroom).
locals {
  env       = "prod"
  region    = "asia-south1"
  dr_region = "asia-south2"

  hosts = {
    api   = "api.paisaroll.com"
    admin = "admin.paisaroll.com"
  }

  sql = {
    instance_name     = "paisaroll-pg"     # change to cut over to a restored clone (database-restore.md section 5)
    tier              = "db-custom-2-8192" # 2 vCPU / 8 GB
    high_availability = true
    disk_size_gb      = 50
  }

  # Connection budget (must stay <= 100):
  #   api 30 x 2 = 60, admin-api 3 x 2 = 6,
  #   at 01:00 cycle-close 8 + coins 8 + nudges 4 + notifications-dispatch 4 + privacy-requests 2
  #   = 26, migrate 2
  #   => 94 (the worker has no database yet, W-6)
  run = {
    api              = { min = 2, max = 30, concurrency = 80, memory = "1Gi", db_pool = 2 }
    admin_api        = { min = 0, max = 3, concurrency = 80, db_pool = 2 }
    worker           = { max = 10, concurrency = 10 }
    admin_web        = { max = 3 }
    statement_parser = { max = 5, concurrency = 2 } # PROPOSED by WS5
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

  waf_preview = false

  # MSG91 DLT ids, not secrets: the OTP template, the N05 deletion-notice template, and the Android
  # SMS Retriever hash of the release signing key. Empty until the owner has them (D14); prod
  # refuses to start the api and jobs without them (checkProductionSettings).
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

  # PROPOSED: about US$450 (master plan section 7). Currency must match the
  # billing account's.
  budget = { amount = 40000, currency_code = "INR" }
}
