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
    tier              = "db-custom-2-8192" # 2 vCPU / 8 GB
    high_availability = true
    disk_size_gb      = 50
  }

  # Connection budget (must stay <= 100):
  #   api 30 x 2 = 60, worker 10 x 1 = 10, admin-api 3 x 2 = 6,
  #   jobs ~4 overlapping x 2 = 8, migrate 2  => 86
  run = {
    api              = { min = 2, max = 30, concurrency = 80, memory = "1Gi", db_pool = 2 }
    admin_api        = { min = 0, max = 3, concurrency = 80, db_pool = 2 }
    worker           = { max = 10, concurrency = 10, db_pool = 1 }
    admin_web        = { max = 3 }
    statement_parser = { max = 5, concurrency = 4 } # PROPOSED; WS5 confirms
  }
  job_db_pool = 2

  waf_preview = false

  # PROPOSED: about US$450 (master plan section 7). Currency must match the
  # billing account's.
  budget = { amount = 40000, currency_code = "INR" }
}
