# The second key a job reads during a rotation. Plan only, with a mock provider: no GCP.
mock_provider "google" {}

variables {
  project_id            = "test"
  region                = "asia-south1"
  name                  = "coin-expiry"
  service_account_email = "run-jobs@test.iam.gserviceaccount.com"
  secret_env            = { PHONE_ENCRYPTION_KEY = "phone-encryption-key" }
  secret_versions       = { "phone-encryption-key" = "2" }
}

run "no_previous_key_by_default" {
  command = plan

  assert {
    condition     = output.secret_refs == { PHONE_ENCRYPTION_KEY = "phone-encryption-key:2" }
    error_message = "Without previous_secret_env, only secret_env is mapped."
  }
}

run "previous_key_during_a_rotation" {
  command = plan

  variables {
    previous_secret_env = {
      PHONE_ENCRYPTION_KEY_PREVIOUS = { secret = "phone-encryption-key", version = "1" }
    }
  }

  assert {
    condition = output.secret_refs == {
      PHONE_ENCRYPTION_KEY          = "phone-encryption-key:2"
      PHONE_ENCRYPTION_KEY_PREVIOUS = "phone-encryption-key:1"
    }
    error_message = "The previous key reads its own version of the same secret."
  }
}
