# ADR 0200: Sign-in, sessions and key handling in the api

- **Status:** Accepted (owner decisions 1–4 on 2026-12-06; the rest are WS2 decisions awaiting orchestrator review)
- **Workstream:** WS2

**Context.** The WS2 brief lists five things not to guess. The owner answered four on 2026-12-06. The fifth, Cloud SQL server CA verification, is proposed in `docs/plans/status/WS-2.md`. This ADR also records how the api turns WS4's secrets into keys, since stored data depends on it.

## Owner decisions (2026-12-06)

| # | Question | Decision |
|---|---|---|
| 1 | Access-token signing | **HS256** with `JWT_SIGNING_KEY`. Only the api mints and verifies app tokens. `kid` is a fingerprint of the key. To rotate, WS4 maps the old secret version to `JWT_SIGNING_KEY_PREVIOUS`, and the api verifies with both keys for at least 30 minutes. Claims: `iss`, `aud`, `sub` (user), `sid` (session row), `did` (install id), `iat`, `exp`. They carry no personal data. 60 s leeway. |
| 2 | Consent document versions | From the live `app_config` row: `values["consent.<type>.version"]`. A grant must name the live version. A withdrawal may name any version. |
| 3 | Referral code format | 8 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no 0/O/1/I). Entered case-insensitively. An unknown code is ignored, never an error. |
| 4 | WhatsApp vs the 3-send limit | WhatsApp is offered from the 3rd send in the 10-minute window. Every send counts against the same per-number limits, whatever the channel. |

## WS2 decisions

- **Key derivation.** WS4 generates each secret as 64 random alphanumerics. HKDF-SHA256 derives a 32-byte key per purpose with the label `paisaroll/<purpose>/v1`. The purposes are `phone-enc`, `phone-hmac`, `otp`, `jwt` and `rate-limit`. The rate-limit key comes from `PHONE_HMAC_KEY`. Changing a label means re-keying the stored rows.
- **`phone_enc`.** The layout is version byte `0x01`, 4-byte key id, 12-byte random nonce, AES-256-GCM ciphertext and 16-byte tag. The header is authenticated. The key id is a fingerprint, because Cloud Run gives the api the secret's value, not its version. The cipher takes previous keys for decrypting only. The re-key job comes before any rotation (security §3).
- **OTP and refresh tokens.**
  - OTP hash: `HMAC(otp key, otpRequestId ":" code)`, compared in constant time.
  - Refresh tokens: 32 random bytes in base64url, stored as SHA-256.
  - Refresh lifetime slides: each rotation gets 30 days.
  - Reuse: a rotated token revokes the family and writes `audit_log`.
  - Lost-response retry (auth-sessions §6, **PROPOSED** 60 s; added 2026-12-10): a rotated token presented again isn't reuse when all of these hold:
    - it comes from the same install, on its active device;
    - it arrives within 60 s of its rotation;
    - no token issued after it has been used. A successor used in the same millisecond counts as used.

    The unused successor is revoked (`refresh_retry`) and a new token is issued in the same family.
- **Wrong codes** count per number. A wrong code counts if it was made in the last 15 minutes and after the number's last correct code, so a fresh code doesn't reset the count. The 3rd one locks the number for 15 minutes. **PROPOSED** reading of SH-BRD §4.2.
- **Per-number limits** count `otp_requests` rows: 3 in a sliding 10 minutes, 5 per IST day, 30 s between sends. Per-device and per-IP limits use fixed windows in `rate_limits`, keyed by a keyed hash, never the raw value. Their values are **PROPOSED** in `apps/api/src/core/policy.ts`.
- **Sessions are checked on every request** with one indexed read, so revocation is immediate. The auth-sessions draft proposes a 60 s cache; not needed at launch load.
- **Client IP** is the second-to-last `X-Forwarded-For` hop, the one Google's load balancer appends. To be confirmed on staging.
- **Adapters** are chosen by `EXTERNAL_PROVIDERS=test|live`. The default is `test` in local/test and `live` in staging/prod. `test` makes the process refuse to start in staging/prod. Each test adapter's constructor refuses the same.
- **Attestation challenge** is the `otpRequestId` the server issued at send time:
  - Play Integrity: the app passes it as `requestHash`.
  - App Attest: the app attests its key with clientDataHash = SHA-256(otpRequestId).
  - Play Integrity is decoded through Google's REST API with the Cloud Run metadata token, so no SDK is needed.
  - App Attest is validated in-house against Apple's pinned root.
  - Results go on `devices.attestation` and never block sign-in.

## Dependencies

| Package | Where | Why |
|---|---|---|
| `pino` 10.4.0 | api | Structured logs with redaction (master plan §8 names Pino). |
| `testcontainers` 12.2.2, `@testcontainers/postgresql` 12.2.2 (dev) | api | Integration tests on real Postgres 17 (master plan §6). |
| `pg` 8.23.1, `@types/pg` 8.23.1 (dev) | api | Already the db package's driver. Listed so the test harness can query directly. |

**Install scripts:** `cpu-features`, `protobufjs` and `ssh2` (optional native builds under Testcontainers' dockerode) are denied in `pnpm-workspace.yaml`, as `esbuild` is. Testcontainers runs without them. That root-config line awaits orchestrator review.
