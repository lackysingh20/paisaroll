# ADR 0201: Database TLS verification and pinned phone keys

- **Status:** Proposed (WS2, 2026-12-10; review follow-up on `main`)
- **Workstream:** WS2

**Context.** WS2's M1 connected to Cloud SQL with `DB_SSL=require`. That setting encrypted the connection but accepted any server certificate (`rejectUnauthorized: false`). Semgrep blocks this in CI (`bypass-tls-verification`), and the review follow-ups ask for `verify-full` against the server CA. A default Cloud SQL server certificate doesn't list the instance's private IP, so checking against `DB_HOST` alone fails.

## Decision: `DB_SSL=verify-full`

| Variable | Meaning |
|---|---|
| `DB_SSL` | `verify-full` (default) or `disable`. `require` is refused, so no setting encrypts without verifying |
| `DB_CA_CERT` | The instance's server CA in PEM. Public, not a secret. Required for `verify-full` |
| `DB_SSL_SERVERNAME` | Optional. The name the server certificate must carry when `DB_HOST` is an IP the certificate doesn't list, for example the instance's DNS name |

The api passes `{ ca, rejectUnauthorized: true, servername? }` to `pg`. Node then checks both the chain and the name. `disable` is for local compose only.

Checked on 2026-12-10 against Postgres 17 with TLS, a test CA and a server certificate naming `abc123.asia-south1.sql.goog`, connecting to `127.0.0.1`:
- right CA and right server name: connected;
- no server name: refused (IP not in the certificate);
- wrong server name: refused;
- wrong CA: refused.

**For WS4:**
- Set `DB_SSL=verify-full` and `DB_CA_CERT` from the instance's server CA, in staging and prod.
- Choose the Cloud SQL server CA mode, and set `DB_SSL_SERVERNAME` to a name its server certificate carries. For example, the instance DNS name that CAS-based CA modes put in the certificate's SAN.
- Until then, the api refuses to start with `DB_SSL=require`. Nothing is deployed yet.

**Alternative not taken:** the Cloud SQL Node connector. It's a new dependency and a second connection path.

## Decision: pin the phone key versions

`PHONE_HMAC_KEY` and `PHONE_ENCRYPTION_KEY` must not follow `latest` in Secret Manager. A new version of either would break the stored data:
- a new HMAC key finds no user by phone number;
- a new encryption key writes rows that a restart without the old key can't read.

**For WS4:** pin both secrets to explicit versions in `modules/cloud-run-service` and `modules/cloud-run-job` (today `version = "latest"`) until a re-key job exists. Rotating them is then a planned change: deploy the re-key job, then bump the pinned version (security §3).

**Re-key job (2026-12-24):** `dist/rekey-phones.js` covers the encryption key; the procedure is in `docs/infra/runbooks/secret-rotation.md` §6. Terraform maps the second key only during a rotation (`phone_encryption_previous_version`). The HMAC key still has none: it needs a decision on the fraud markers of erased accounts, which can't be worked out again from a new key.

**Consequences:**
- The env contract changes for WS4 (requests in `docs/plans/status/WS-2.md`).
- `docs/engineering/security.md` §5 and `docs/infra/environments.md` still describe `require`. The orchestrator updates them.
