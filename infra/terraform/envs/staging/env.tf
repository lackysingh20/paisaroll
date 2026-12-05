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
    tier              = "db-custom-1-3840" # 1 vCPU / 3.75 GB
    high_availability = false
    disk_size_gb      = 20
  }

  run = {
    api              = { min = 0, max = 5, concurrency = 80, memory = "1Gi", db_pool = 2 }
    admin_api        = { min = 0, max = 2, concurrency = 80, db_pool = 2 }
    worker           = { max = 3, concurrency = 10, db_pool = 1 }
    admin_web        = { max = 2 }
    statement_parser = { max = 2, concurrency = 4 }
  }
  job_db_pool = 2

  # Tune WAF false positives here first, then enforce in prod.
  waf_preview = true

  # PROPOSED: about US$120.
  budget = { amount = 10000, currency_code = "INR" }
}
