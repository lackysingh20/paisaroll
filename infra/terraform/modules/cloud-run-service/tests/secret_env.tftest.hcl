# Which Secret Manager version each env var reads. Plan only, with a mock provider: no GCP.
mock_provider "google" {}

variables {
  project_id            = "test"
  region                = "asia-south1"
  name                  = "api"
  service_account_email = "run-api@test.iam.gserviceaccount.com"
  ingress               = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"
  max_instances         = 1
  secret_env = {
    JWT_SIGNING_KEY = "jwt-signing-key"
    PHONE_HMAC_KEY  = "phone-hmac-key"
  }
  secret_versions = { "phone-hmac-key" = "1" }
}

run "no_previous_key_by_default" {
  command = plan

  assert {
    condition = {
      for e in google_cloud_run_v2_service.this.template[0].containers[0].env :
      e.name => "${e.value_source[0].secret_key_ref[0].secret}:${e.value_source[0].secret_key_ref[0].version}"
      } == {
      JWT_SIGNING_KEY = "jwt-signing-key:latest"
      PHONE_HMAC_KEY  = "phone-hmac-key:1"
    }
    error_message = "Without previous_secret_env, only secret_env is mapped, at latest or its pin."
  }
}

run "previous_key_during_a_rotation" {
  command = plan

  variables {
    previous_secret_env = {
      JWT_SIGNING_KEY_PREVIOUS = { secret = "jwt-signing-key", version = "1" }
    }
  }

  assert {
    condition = {
      for e in google_cloud_run_v2_service.this.template[0].containers[0].env :
      e.name => "${e.value_source[0].secret_key_ref[0].secret}:${e.value_source[0].secret_key_ref[0].version}"
      } == {
      JWT_SIGNING_KEY          = "jwt-signing-key:latest"
      JWT_SIGNING_KEY_PREVIOUS = "jwt-signing-key:1"
      PHONE_HMAC_KEY           = "phone-hmac-key:1"
    }
    error_message = "The previous key reads its own version of the same secret; the current key stays on latest."
  }
}

run "previous_key_must_name_a_version" {
  command = plan

  variables {
    previous_secret_env = {
      JWT_SIGNING_KEY_PREVIOUS = { secret = "jwt-signing-key", version = "latest" }
    }
  }

  expect_failures = [var.previous_secret_env]
}
