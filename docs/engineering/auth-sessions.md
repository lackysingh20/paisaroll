# Authentication, sessions and devices (v1)

> Status: v1 spec, Phase 0 (2026-12-05). Owner: orchestrator; implemented by WS2 (server), WS3 (app screens and token storage) and WS10 (admin sign-in checks).
> Sources: plan §6 (Auth, Sessions, Device integrity rows; data model; API surface), plan §8, plan §11 (API checks); SH §4.2, §4.4, §14.2, §18.2; research §4; conflict log #15, #26; WS4 `infra/README.md` and `envs/*/main.tf`. Items marked **Proposed** go beyond those sources and need orchestrator sign-off (and product sign-off where noted). Request and response schemas are defined in `packages/contracts` (`routes/auth.ts`, `routes/account.ts`, `routes/privacy.ts`, `admin/routes.ts`) and summarised in `api.md`; where this spec and the contract differ, the contract wins and the difference is listed in §13.

---

## 1. Principles

1. **Phone number plus OTP is the only sign-in** for users in V1 (SH §4.2). There are no passwords. Truecaller one-tap is Phase 2 (plan §10).
2. **We never ask for net-banking passwords, card PINs or UPI PINs**, and the app has no SMS-read permission (product rule 8). OTP autofill uses the Android SMS Retriever API and iOS `oneTimeCode`, neither of which needs a permission (SH §4.2; research §4).
3. **Short access, rotated refresh.** A 30-minute JWT access token and a 30-day opaque refresh token, stored hashed and rotated on every use, with reuse detection (plan §6; SH §4.4; RFC 9700 via research §4; conflict log #26).
4. **One person, one active device.** Signing in on a new phone signs the old one out (SH §4.4).
5. **Fresh OTP for dangerous actions:** phone change, data export and account deletion (plan §6; SH §14.2).
6. **Attestation informs risk; it does not lock people out.** Play Integrity and App Attest are verified on the server (plan §6). Rooted or jailbroken phones get a warning only (SH §18.2). Referral rewards need a passing device (plan §2.3).
7. **Nothing secret in logs.** OTPs, tokens, phone numbers and IAP assertions are never logged (SH §18.2; plan §8; [observability §2](observability.md#2-logging)).

## 2. Phone OTP

### 2.1 Rules

| Rule              | Value                                                                                                                       | Source                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Number            | 10 digits, fixed `+91`, first digit 6–9. Error: "Enter a valid 10-digit mobile number"                                      | SH §4.2                                                |
| Code              | 6 digits, from a cryptographic random source, zero-padded                                                                   | SH §4.2; **Proposed** generator                        |
| Validity          | 5 minutes, single use                                                                                                       | SH §4.2                                                |
| Live codes        | One per number. A new send makes the previous code invalid                                                                  | **Proposed**                                           |
| Sends per number  | At most 3 in 10 minutes and 5 a day                                                                                         | SH §4.2. **Proposed:** "a day" is the IST calendar day |
| Resend            | Link appears after a 30-second countdown                                                                                    | SH §4.2                                                |
| WhatsApp fallback | "Get on WhatsApp" offered after the 2nd resend                                                                              | SH §4.2; counting rule in §2.4                         |
| Wrong codes       | 3 wrong codes lock the number for 15 minutes: "Too many tries. Try again in 15 minutes."                                    | SH §4.2                                                |
| Input             | **One** OTP field (multi-box fields are buggy on iOS 26)                                                                    | plan §6; research §4. Overrides SH §4.2's six boxes    |
| Consents          | Both required ticks saved on success with user ID, consent type, document version, timestamp, device ID, app version and IP | SH §4.2; `docs/compliance/consents.md` §6              |

Codes are stored only as a keyed hash (plan §6: `otp_requests` "hashed, attempts, lockouts"). **Proposed:** `HMAC-SHA-256(otp-hmac-key, request_id ‖ code)`, compared in constant time. A plain hash of a 6-digit code could be reversed by trying all 1,000,000 values, so the key matters. The `otp-hmac-key` secret exists and reaches the api as `OTP_HMAC_KEY` (as on `ws4/infra`; lands on `main` with WS4's PR; [security §3](security.md#3-secrets)).

### 2.2 Send

```
App                         api (/auth/otp/send)                      Postgres            MSG91 / WhatsApp
 |  phone, purpose,           |                                           |                     |
 |  channel, deviceId ------->| validate number (+91, 6-9)                |                     |
 |                            | purpose != login -> needs a signed-in     |                     |
 |                            |   user (401 otherwise)                    |                     |
 |                            | phone_hmac = HMAC(phone-hmac-key, phone)  |                     |
 |                            | number locked?  -> 423                    |                     |
 |                            | check limits: number, device, IP (§2.5) ->| rate_limits         |
 |                            |   over a limit -> 429 + Retry-After       |                     |
 |                            | create otp_requests row (code hash, ----->|                     |
 |                            |   purpose, channel, expiry = now + 5 min) |                     |
 |                            | send code ------------------------------------------------------>| SMS (DLT template)
 |<---- 202 {otpRequestId,    |                                           |                     |  or WhatsApp
 |      channel,              |                                           |                     |
 |      expiresInSeconds: 300,|                                           |                     |
 |      resendAfterSeconds: 30}                                           |                     |
```

The request and response follow `SendOtpRequest` / `SendOtpResponse` in `packages/contracts`. `purpose` is `login`, `export`, `delete` or `phone_change`; anything but `login` needs a signed-in user (contract).

- **No account enumeration.** The response is the same whether or not the number already has an account. Whether the user is new comes back only after a correct code (§2.3) (**Proposed**).
- **Provider timeouts.** The send call has a short timeout (**Proposed:** 5 s). A provider error returns a retryable error (**Proposed** `503 otp_send_failed`; the contract doesn't list `503` yet, §13). A failed send still counts against the number's limit, so retries can't be used to pump SMS (**Proposed**; see the outage exception in [otp-provider-outage §4](runbooks/otp-provider-outage.md#4-act)). The web deletion page (`/web/privacy/delete/otp`) is the exception: it sends only to numbers with an account, so it logs `otp_send_failed` and still answers `202`; a `503` there would say the number has one.
- **Delivery reports** from MSG91 are recorded against the request ID (with no phone number) for the OTP delivery metric ([observability §3](observability.md#3-metrics-and-slos)).

### 2.3 Verify

```
App                         api (/auth/otp/verify)                         Postgres
 |  otpRequestId, phone, code, |                                              |
 |  device (incl. attestation),|                                              |
 |  consents, referralCode --->| load otp_requests row FOR UPDATE ----------->|
 |                             | number locked?        -> 423 otp_locked, retryAfter
 |                             | expired or used?      -> 410 otp_expired
 |                             | HMAC(code) mismatch   -> attempts += 1
 |                             |    3rd wrong attempt  -> lock number 15 min -> 423 otp_locked
 |                             |    otherwise          -> 400 otp_invalid, attemptsLeft
 |                             | match:                                       |
 |                             |   mark code used                             |
 |                             |   find or create user by phone_hmac -------->| users
 |                             |   save consents (new users) ---------------->| consents
 |                             |   verify attestation (§3), if sent           |
 |                             |   upsert device; revoke other sessions (§5)->| devices, sessions
 |                             |   create session + refresh family (§4) ----->| sessions
 |<--- 200 {tokens: {accessToken, accessTokenExpiresInSeconds: 1800,          |
 |          refreshToken, refreshTokenExpiresInSeconds: 2592000},             |
 |          user, isNewUser}                                                  |
```

- New user → profile screen (name, optional email); existing user → Home (SH §4.2).
- Under-18s are blocked at the age question, not here (plan §2.3; `docs/compliance/consents.md` §9).
- The attempt counter and the lock belong to the **number**, not to one request, so asking for a fresh code does not reset them (**Proposed** reading of SH §4.2). `otp_requests.attempts` counts per request, so WS2 counts wrong codes per number elsewhere, for example in `rate_limits` keyed by the phone HMAC.

### 2.4 Resend and the WhatsApp fallback

SH §4.2 allows at most 3 sends in 10 minutes and offers WhatsApp "after 2nd resend". Read literally, the WhatsApp send would be a 4th send inside 10 minutes, which the same section forbids.

**Proposed rule** (product to confirm, see §11 "Open points"): the WhatsApp option appears at the moment of the 2nd resend, so the 3rd send can go by SMS or WhatsApp. Every send counts against the same per-number limits whatever the channel.

| Step       | Sends so far            | User sees                                                                                                                                            |
| ---------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Send code  | 1 (SMS)                 | Code field; "Resend in 30 s"                                                                                                                         |
| 1st resend | 2 (SMS)                 | Code field; "Resend in 30 s"                                                                                                                         |
| 2nd resend | 3 (SMS **or** WhatsApp) | Choice: "Send SMS again" or "Get on WhatsApp"                                                                                                        |
| After that | limit reached           | "You've asked for a few codes already. Try again in N minutes."; at the daily limit, "Try again tomorrow, or contact support." (conflict-log 107 K2) |

WhatsApp uses an authentication template on the WhatsApp Business Platform (plan §6; research §4). If WhatsApp is the only channel that works, operators can make it the first channel ([otp-provider-outage](runbooks/otp-provider-outage.md)).

### 2.5 Rate limits and lockouts

Counters live in Postgres (`rate_limits`), incremented atomically with `INSERT … ON CONFLICT DO UPDATE`. There is no Redis at launch (ADR 0007).

| Scope                                | Limit                                                                                                                             | Enforced by                                                        | Source                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------- |
| Per number: sends                    | 3 / 10 min; 5 / IST day                                                                                                           | api                                                                | SH §4.2                             |
| Per number: wrong codes              | 3 → 15-minute lock                                                                                                                | api                                                                | SH §4.2                             |
| Per IP: OTP paths                    | 30 requests / 60 s, then `429`                                                                                                    | Cloud Armor (`/auth/otp/`, `/v1/auth/otp/`, `/web/privacy/delete`) | WS4 `lb-armor` (**Proposed** value) |
| Per IP: everything                   | 1,200 requests / 60 s, then `429`. Generous because mobile carriers put many users behind one IP (CGNAT)                          | Cloud Armor                                                        | WS4 `lb-armor` (**Proposed** value) |
| Per device: sends                    | 10 / IST day, to any numbers                                                                                                      | api                                                                | Owner, conflict-log 107 M25         |
| Device without a passing attestation | 3 sends / IST day, 1 number. Needs an attestation token on `/auth/otp/send`, which the contract doesn't carry yet (§13)           | api                                                                | **Proposed**                        |
| Whole service                        | Alert when hourly sends exceed 3× the trailing 7-day average for that hour; operators can then require attestation for every send | api metric + alert                                                 | **Proposed**                        |
| Verify per request                   | Counts towards the number's 3 wrong codes                                                                                         | api                                                                | SH §4.2                             |

**Not built: a limit on how many different numbers one device may use.** An earlier version of this table proposed at most 3 a day. The api never enforced it, and the owner chose to keep the code as it is (2026-12-24, conflict-log 107, M25). The limits per number and per IP still apply.

Rate-limited responses carry `Retry-After`. Copy is plain and never blames the user (product rule 5).

### 2.6 The SMS itself

| Requirement      | Detail                                                                                                                                                                                                                                 | Source                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| DLT              | Registered entity, header and template; every variable type-tagged; at least 30% fixed text; unused templates deactivate after 90 days                                                                                                 | plan §8; research §4                                |
| Android autofill | SMS Retriever: the message carries the app's 11-character hash and is at most 140 bytes. The hash is computed off the device from the **Play app-signing certificate**, so internal builds signed with other keys get a different hash | plan §6; research §4                                |
| iOS autofill     | The field uses `textContentType="oneTimeCode"`; the **last line** of the SMS is `@paisaroll.com #123456`, and the app's associated domains include paisaroll.com                                                                       | plan §6; research §4; `docs/infra/website-setup.md` |
| Content          | Code, brand, validity, "don't share it". No links                                                                                                                                                                                      | SH §15; **Proposed**                                |

**Proposed** template (WS2 tests it on real Android and iOS devices before DLT registration, because both autofill formats must fit in one message):

```
{#var#} is your PaisaRoll code. Valid 5 minutes. Never share it. {#var#}

@paisaroll.com #{#var#}
```

The second variable is the Android app hash; the third repeats the code for iOS. If one template can't satisfy both platforms and DLT, register one per platform and pick by the device's platform (**Proposed**).

## 3. Device attestation

Attestation is verified on the server (plan §6) and stored on the `devices` row (plan §6 data model: "`devices` (attestation)").

### 3.1 Android: Play Integrity

| Item            | Detail                                                                                                                                                                                                                                                              | Source                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Request type    | **Proposed:** standard requests (warm up with `prepareIntegrityToken`, then request a token with a `requestHash`), because they are meant for frequent use. `requestHash` = SHA-256 of the action, for example `otp_send ‖ phone_hmac ‖ requestId`                  | [Play Integrity overview](https://developer.android.com/google/play/integrity/overview) |
| Verification    | The api sends the token to Google's `decodeIntegrityToken` endpoint and checks the decoded verdict                                                                                                                                                                  | [Play Integrity setup](https://developer.android.com/google/play/integrity/setup)       |
| Checks          | `requestDetails.requestPackageName` = `com.paisaroll.app`; `requestHash` matches; timestamp within 2 minutes (**Proposed**); `appIntegrity.appRecognitionVerdict` = `PLAY_RECOGNIZED`; `deviceIntegrity.deviceRecognitionVerdict` contains `MEETS_DEVICE_INTEGRITY` | Play Integrity verdicts                                                                 |
| Quota           | 10,000 token requests and 10,000 decryptions a day by default; raising it goes through the Play Console                                                                                                                                                             | [Play Integrity setup](https://developer.android.com/google/play/integrity/setup)       |
| Budget          | **Proposed:** request a token at OTP verify (the contract's `DeviceInfo.attestation`) and at referral claim; never per API call. At 10k daily users that stays well below the default quota                                                                         | plan §6 capacity                                                                        |
| Internal builds | Builds not installed from Play return `UNRECOGNIZED_VERSION`. Staging accepts that verdict; prod does not (**Proposed**)                                                                                                                                            | —                                                                                       |

### 3.2 iOS: App Attest

| Item                | Detail                                                                                                                                                                                                                                                                                                                          | Source                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key                 | On first sign-in the app creates an App Attest key and attests it with a server challenge. The server validates the attestation (certificate chain to Apple's App Attest root, nonce, app ID `TEAMID.com.paisaroll.app`, counter 0) and stores the key ID, public key and counter (`devices` has no columns for these yet: §13) | [Apple: validating apps that connect to your server](https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server) |
| Assertions          | Sensitive actions (OTP verify on a new device, referral claim) send an assertion over a fresh server challenge; the server checks the signature and that the counter increased                                                                                                                                                  | same                                                                                                                                                    |
| Unsupported devices | Some devices and all simulators can't attest. They are treated as "unverified" (§3.3), never blocked from signing in                                                                                                                                                                                                            | **Proposed**                                                                                                                                            |
| Environment         | Development builds use Apple's development App Attest environment, production builds the production one; the server accepts only the environment that matches `APP_ENV` (**Proposed**)                                                                                                                                          | Apple docs                                                                                                                                              |

### 3.3 What the result changes

| Action                                     | Passing device                                                                           | Unverified device (no token, unsupported, failed check)                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| OTP send                                   | Normal limits (§2.5)                                                                     | Tighter limits once the contract carries attestation on send (§2.5, §13; **Proposed**)    |
| Sign-in                                    | Allowed                                                                                  | Allowed; root/jailbreak warning if the verdict shows a compromised device (SH §18.2)      |
| Referral reward                            | Eligible if the other conditions hold (plan §2.3: new phone, new device, setup finished) | Not eligible; referral goes to the admin review queue (plan §6 `/admin/referrals/review`) |
| Statement upload, entries, everything else | Allowed                                                                                  | Allowed                                                                                   |

In `local` and `test`, a test adapter returns a chosen verdict. The api refuses to start with the test adapter when `APP_ENV` is `staging` or `prod` (**Proposed**, same guard as the OTP test adapter, architecture §5).

## 4. Tokens

### 4.1 Access token

| Item          | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Source                    |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Format        | JWT                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | plan §6                   |
| Lifetime      | 30 minutes                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | SH §4.4; conflict log #26 |
| Signing       | **Proposed, WS2 to confirm** (WS2 brief, "Ask, don't guess"): HS256 with the `jwt-signing-key` secret. Only `run-api` can read that secret (WS4 `envs/*/main.tf`), and only the api verifies app tokens, so a shared key is enough. Secrets reach Cloud Run only as env vars (security §3 rule 2), and WS4's `cloud-run-service` module maps `version = "latest"` into one variable, so the service can't read the Secret Manager version number: the `kid` comes from config | WS2, WS4                  |
| Claims        | `iss` (`https://api.paisaroll.com`), `aud` (`paisaroll-app`), `sub` (user UUID), `sid` (the session `family_id`, which stays the same across rotations), `did` (device ID), `iat`, `exp`. No phone number, name or other personal data                                                                                                                                                                                                                                        | **Proposed**              |
| Clock skew    | 60 s leeway on `exp` and `iat`                                                                                                                                                                                                                                                                                                                                                                                                                                                | **Proposed**              |
| Key rotation  | **Proposed, WS2 to confirm:** map two pinned versions as two env vars (current and previous); the api signs with the current key and verifies with both for at least 30 minutes, then the previous one is retired. With a single `latest` variable, instances on different versions during a rollout would reject each other's tokens                                                                                                                                         | WS2, WS4                  |
| On the device | Held in memory only, never written to disk                                                                                                                                                                                                                                                                                                                                                                                                                                    | **Proposed**              |

### 4.2 Refresh token

| Item             | Value                                                                                                                                                  | Source                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Format           | Opaque, 256 random bits, base64url                                                                                                                     | plan §6; research §4                       |
| Storage (server) | SHA-256 of the token. A 256-bit random value can't be guessed, so a key is not needed                                                                  | plan §6 ("stored hashed")                  |
| Storage (device) | expo-secure-store (Keychain / Keystore), accessible only when unlocked and **this device only**, so it never moves to another phone in a backup        | plan §6; **Proposed** accessibility option |
| Lifetime         | 30 days from issue. Each rotation issues a new token with a fresh 30 days, so an active user stays signed in; 30 days of no use means signing in again | SH §4.4; **Proposed** sliding reading      |
| Family           | Every refresh token belongs to the session's family; rotation keeps the family                                                                         | plan §6 ("`sessions` (refresh family)")    |

## 5. Devices and the one active device rule

**Device record** (`devices`): device ID (a UUIDv7 made at install and kept in secure storage), platform, model, OS version, app version, push token, attestation status and App Attest key (no schema columns yet, §13), first and last seen. Device IDs are pseudonymous; they are never shown to other users.

**Signing in on a new phone** (SH §4.4: "logging in on a new device logs out the old one"):

```
New phone                 api                                   Old phone
 | OTP verify ----------->|                                        |
 |                        | create session S2 for the new device   |
 |                        | revoke every other session (S1),       |
 |                        |   reason = signed_in_elsewhere         |
 |                        | move the push token to the new device  |
 |                        | security notice to the old device      |
 |                        |   (push, if its token is still valid) ->| "Your account was opened on another phone"
 |<-- tokens for S2 ------|                                        |
 |                        |<------- any call with S1's tokens -----|
 |                        |-- 401 session_revoked                  |
 |                        |   {reason: signed_in_elsewhere} ------>| "You've signed in on another phone."
 |                        |                                        | Keeps local data encrypted (offline-sync §12)
```

- **How fast revocation bites.** An old access token stays valid for up to 30 minutes unless checked. **Proposed:** the api checks the session's status on every request through an in-process cache of at most 60 seconds, so a revoked session stops working within a minute. Cost: one indexed read per session per minute per instance.
- **Same phone, signing in again** (for example after logout): the existing device row is reused and its old sessions are revoked.
- **Pushes** go only to the active device's token (`docs/product/notifications.md` §4).
- **Unsynced entries** on the old phone stay encrypted there and sync if the same user signs in on it again ([offline-sync §12](offline-sync.md#12-sessions-logout-and-shared-devices)).

## 6. Refresh rotation and reuse detection

```
App                                   api (/auth/refresh)                          Postgres
 | refreshToken R1, deviceId -------->| hash(R1); SELECT … FOR UPDATE ------------->|
 |                                    | not found / expired     -> 401 refresh_invalid
 |                                    | session revoked         -> 401 session_revoked {reason}
 |                                    | R1 active:                                  |
 |                                    |   mark R1 rotated (rotated_at = now)        |
 |                                    |   insert R2 (same family) ----------------->|
 |<-- {accessToken, refreshToken: R2} |                                             |
 |                                    |                                             |
 | (later) R1 presented again ------->| R1 already rotated:                         |
 |                                    |   within 60 s of rotation AND same device:  |
 |                                    |     lost-response retry: revoke R2, issue R3|
 |                                    |   otherwise: REUSE                          |
 |                                    |     revoke the whole family and session --->|
 |                                    |     audit_log + security alert              |
 |<-- 401 refresh_reused              |                                             |
```

- **Row lock.** `SELECT … FOR UPDATE` on the token row serialises two refreshes racing for the same token.
- **Refreshes and revocations take turns.** Each locks the device row first, then the session rows (`lockDevices`). Without that, a refresh already running when the sessions are revoked (reuse, logout, support, a sign-in on another phone) wrote a new session the revocation couldn't see, and it lived on. `session-devices.test.ts` holds a refresh open while each kind of revocation runs.
- **Client single flight.** The app runs at most one refresh at a time; other requests wait for it ([offline-sync §11](offline-sync.md#11-retries-backoff-and-ordering)).
- **Lost responses.** If the network drops the response, the app still holds R1. The 60-second, same-device grace window (**Proposed**) lets that retry succeed without treating it as theft. Plain hashes mean the server can't resend R2, so it revokes R2 and issues R3.
- **Reuse** means someone else may hold a copy. The family is revoked (RFC 9700 via research §4), the user must sign in again with an OTP, and the event raises a security metric ([observability §3](observability.md#3-metrics-and-slos)). Any later call or refresh with a token from that family gets `401 session_revoked` with `reason: refresh_reused`.

## 7. Logout, revocation and fresh-OTP actions

| Action                   | What happens                                                                                                                                                                                                                                                                                                                         | Source                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Logout (`/auth/logout`)  | Revoke the session and its refresh family; clear the push token; the app deletes its tokens. Local data handling is in [offline-sync §12](offline-sync.md#12-sessions-logout-and-shared-devices)                                                                                                                                     | plan §6                                                        |
| Support revokes sessions | `/admin/users/:id/sessions/revoke` revokes every session; reason required; written to `audit_log`                                                                                                                                                                                                                                    | plan §6                                                        |
| Support unlocks OTP      | Clears the 15-minute lock for one number; reason required; audited                                                                                                                                                                                                                                                                   | plan §10 WS10                                                  |
| Phone change             | Needs a fresh OTP sent to the **new** number while signed in; the new number must not belong to another account. All other sessions are revoked                                                                                                                                                                                      | plan §6; **Proposed** flow                                     |
| Data export              | Needs a fresh OTP; export arrives within 72 hours                                                                                                                                                                                                                                                                                    | plan §6; SH §14.2                                              |
| Account deletion         | Confirmed with an OTP (`OtpProof`); the account becomes `deletion_scheduled`; personal data is deleted 30 days after the request, by the hourly `privacy-requests` job, except records the law requires (consent logs, payment records); signing in before then offers "Keep my account" (`/privacy/delete/cancel`; conflict-log 62) | SH §14.2; `data-model.md`; `api.md`; `docs/compliance/dpdp.md` |

**Fresh OTP proof.** Sensitive routes (`POST /me/phone`, `POST /privacy/export`, `POST /privacy/delete`) take an `OtpProof` in the request body: `otpRequestId` plus the 6-digit `code` of an OTP sent with the matching `purpose` (`phone_change`, `export`, `delete`) to the signed-in user's number (for `phone_change`, to the new number) (`packages/contracts`). The api checks it like a sign-in code: same expiry, single use, and wrong codes count towards the number's lock. A stolen access token alone therefore can't change the number, export or delete the account.

## 8. Admin sign-in (IAP)

Admin is behind Identity-Aware Proxy with Google sign-in and an allow-list (plan D18; WS4 `iap` module). Which Google accounts (a Workspace or Cloud Identity organisation on paisaroll.com, or personal Gmail accounts) is still open (Q12); both modes are supported by WS4's Terraform.

```
Staff browser          HTTPS LB (admin.paisaroll.com)       IAP                 admin-web / admin-api
 | GET / ------------->|------------------------------------>| not signed in:     |
 |<----------------------------------------------------------|  Google sign-in    |
 | signs in (Google) ---------------------------------------->| member of          |
 |                     |                                     | admin_allowed_     |
 |                     |                                     | members?  no -> 403|
 |                     |                                     | yes: forward with  |
 |                     |                                     | x-goog-iap-jwt-    |
 |                     |                                     | assertion -------->| admin-api verifies the JWT,
 |                     |                                     |                    | maps sub -> staff_users role,
 |<------------------------------------------------------------------------------ | checks the role, writes audit_log
```

**admin-api verifies every request** (plan §6: "IAP-verified JWT header"; plan §11: admin endpoints reject requests without a valid assertion):

| Check     | Value                                                                                                                                                    | Source                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Header    | `x-goog-iap-jwt-assertion`; missing → `401`                                                                                                              | [IAP signed headers](https://docs.cloud.google.com/iap/docs/signed-headers-howto) |
| Algorithm | ES256                                                                                                                                                    | same                                                                              |
| Keys      | `https://www.gstatic.com/iap/verify/public_key-jwk`, cached and refreshed on an unknown `kid`                                                            | same                                                                              |
| `iss`     | `https://cloud.google.com/iap`                                                                                                                           | same                                                                              |
| `aud`     | The `IAP_AUDIENCE` environment variable WS4 sets on admin-api: `/projects/PROJECT_NUMBER/global/backendServices/SERVICE_ID`                              | same; WS4 `envs/*/main.tf`                                                        |
| Time      | `exp` and `iat` checked with Google's suggested 30 s skew                                                                                                | same                                                                              |
| Identity  | Use `sub` (stable Google account ID). `email` is for display and first-time binding only. Never trust the unsigned `x-goog-authenticated-user-*` headers | same                                                                              |

**Roles** come from `staff_users` (plan §6), looked up by `sub`. The contract defines three: `viewer`, `support` and `admin` (`packages/contracts` `StaffRole`; `api.md`). A new staff row is created by an admin with the person's email (unique regardless of case, `data-model.md`); their `sub` is bound at first sign-in (**Proposed**). **Proposed** split (WS10 owns the final mapping):

| Role      | Can                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `viewer`  | Search users, see masked profiles, read the audit log                                                                            |
| `support` | Viewer, plus: reveal a phone number with a written reason, revoke sessions, unlock OTP, work the privacy queue, decide referrals |
| `admin`   | Support, plus: adjust coins, publish config and content, manage staff                                                            |

**The console's session** is IAP's sign-in cookie, which Google sets and the console never reads. The console holds no token of its own. It sends `X-Requested-With: XMLHttpRequest`, so IAP answers an expired session with `401` instead of a redirect ([IAP sessions](https://docs.cloud.google.com/iap/docs/sessions-howto)), and asks the staff member to reload.

**Defence in depth.**

- admin-web and admin-api accept only load-balancer traffic, and IAP is on both the backend services and the Cloud Run services (WS4 `iap` module), so a request can't skip IAP by calling Cloud Run directly. admin-api still verifies the assertion in case that configuration is ever changed.
- Every write and every reveal writes `audit_log`: who, what, target user ID, reason, request ID, time. The audit log never holds personal data (`data-model.md`; plan §6, §8).
- Revealing a phone number decrypts it with `phone-encryption-key`, which admin-api can read (WS4), and always needs a reason (plan §10 WS10: "masked + reason-logged reveal").
- Removing someone from the allow-list ends their access at the edge; removing their `staff_users` row ends it in admin-api.

## 9. Data this touches

Full columns are in `data-model.md` (migration `0000_platform`). In short:

| Table          | Holds                                                                    | Personal data handling                                                                                        |
| -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `users`        | Phone as HMAC (lookup) and as ciphertext (display), name, optional email | Phone encrypted at application level plus HMAC lookup (plan §8; [security §6](security.md#6-data-protection)) |
| `otp_requests` | Code hash, purpose, channel, attempts, expiry, consumed time             | No plain code, no plain phone. **Proposed** retention: 30 days                                                |
| `otp_lockouts` | Numbers locked for 15 minutes after 3 wrong codes; staff can clear       | Keyed by `phone_hmac`                                                                                         |
| `sessions`     | Session, refresh family, device, status, revoke reason                   | —                                                                                                             |
| `devices`      | Device ID, platform, push token, attestation                             | Push token is personal data; removed on logout and deletion                                                   |
| `rate_limits`  | Counter key (hashed), window, count                                      | Keys use `phone_hmac`, never the phone number                                                                 |
| `consents`     | Ledger rows (SH §4.2 fields)                                             | Kept after deletion where the law requires (SH §14.2)                                                         |
| `audit_log`    | Staff and system actions                                                 | Append-only                                                                                                   |

## 10. Error codes

All errors use the contract's shape `{"error": {"code", "message", "requestId?"}}` (`api.md`). The HTTP statuses below follow the route definitions in `packages/contracts`; the `code` values are **Proposed** until WS2 adds them to the contract.

| HTTP | Code                                        | When                                                                                                                                                                                                                                                      | App shows                                                                                                                               |
| ---- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | `invalid_phone`                             | Not a valid Indian mobile number                                                                                                                                                                                                                          | "Enter a valid 10-digit mobile number" (SH §4.2)                                                                                        |
| 400  | `otp_invalid` (+ `attemptsLeft`)            | Wrong code                                                                                                                                                                                                                                                | "That code didn't match. N tries left."                                                                                                 |
| 410  | `otp_expired`                               | Code older than 5 minutes or already used                                                                                                                                                                                                                 | "That code has expired. Get a new one."                                                                                                 |
| 423  | `otp_locked` (+ `retryAfter`)               | 3 wrong codes                                                                                                                                                                                                                                             | "Too many tries. Try again in 15 minutes." (SH §4.2)                                                                                    |
| 429  | `otp_rate_limited` (+ `retryAfter`)         | Send limits                                                                                                                                                                                                                                               | "You've asked for a few codes already. Try again in N minutes." (10-minute window); "Try again tomorrow, or contact support." (IST day) |
| 503  | `otp_send_failed` (not yet in the contract) | Provider error                                                                                                                                                                                                                                            | "We couldn't send the code. Try again."                                                                                                 |
| 401  | `token_expired`                             | Access token expired                                                                                                                                                                                                                                      | (silent refresh)                                                                                                                        |
| 401  | `session_revoked` (+ `reason`)              | Logged out elsewhere, by support, or by reuse detection. `reason` is sent only as `signed_in_elsewhere` (one active device, §5) or `refresh_reused` (the family reuse detection revoked, §6), on any api call and on refresh; other revocations send none | Reason-specific sign-in prompt ("You've signed in on another phone." for `signed_in_elsewhere`)                                         |
| 401  | `refresh_invalid` / `refresh_reused`        | Unknown or reused refresh token                                                                                                                                                                                                                           | Sign in again                                                                                                                           |
| 400  | `invalid_request`                           | Sensitive action without a valid `OtpProof`                                                                                                                                                                                                               | OTP sheet                                                                                                                               |
| 403  | `device_mismatch`                           | Token used from a different device ID                                                                                                                                                                                                                     | Sign in again                                                                                                                           |

## 11. Threat model

Tests are in `apps/api/test/integration` unless a path is given (`unit/` is `apps/api/test/unit`). "Mitigated, untested" says why no test proves a control.

| #   | Threat                                              | Impact                                 | Controls                                                                                                                             | Verified by                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | SMS pumping (bots trigger OTPs to run up SMS bills) | Money, DLT standing                    | +91 mobile numbers only; per-number, per-device, per-IP and edge limits; attestation; surge alert (§2.5)                             | `otp.test.ts`, `otp-limits-shared.test.ts`, `concurrency.test.ts` (limits hold when requests arrive together); the edge limit's paths in `unit/edge-terraform.test.ts`. **Not built:** the surge alert, and attestation on `/auth/otp/send` (§13)                                        |
| T2  | Guessing a code                                     | Account takeover                       | 6 digits, 5 minutes, 3 tries then 15-minute lock per number (SH §4.2)                                                                | `otp.test.ts`, `otp-limits-shared.test.ts` (one lock for every route), `concurrency.test.ts` (3 guesses, however many arrive at once)                                                                                                                                                    |
| T3  | Phishing: user reads a code to a fraudster          | Account takeover                       | "Never share it" in the SMS; new-device notice to the old phone (§5); fresh OTP for export and delete; no money moves inside the app | Notice to the old phone: `domain/new-phone-push.test.ts`. Fresh code: `otp-limits-shared.test.ts`. **Mitigated, untested:** the "never share it" words are in the DLT template at the provider, not in our code, so they are checked by hand when it is approved                         |
| T4  | SIM swap                                            | Account takeover                       | Same as T3; support can revoke sessions; no balances or payments to steal in V1                                                      | As T3; support signs the user out everywhere in `admin-users.test.ts`                                                                                                                                                                                                                    |
| T5  | Refresh token stolen from a device or backup        | Long-lived access                      | Keychain/Keystore, this-device-only; rotation with reuse detection (§6); one active device                                           | `apps/mobile/src/core/api/token-store.test.ts` (this device only), `e2e/sweeps/android-manifest.test.mjs` (no backup), `sign-in.test.ts` (rotation, reuse, one active device)                                                                                                            |
| T6  | Access token replay                                 | 30 minutes of access                   | Short lifetime; session check within 60 s (§5); TLS with pinning ([security §7](security.md#7-mobile-hardening))                     | `unit/jwt.test.ts` (30 minutes), `sign-in.test.ts` and `authz.test.ts` (a revoked session is refused at once). **Not built:** pinning ([ADR 0314](adr/0314-certificate-pinning-native-config.md))                                                                                        |
| T7  | Learning whether a number has an account            | Privacy                                | Identical send responses (§2.2)                                                                                                      | `otp.test.ts` ("answers the same whether or not the number has an account"), `privacy-deletion.test.ts` (web page)                                                                                                                                                                       |
| T8  | Forged or replayed attestation                      | Referral fraud, weaker limits bypassed | Server-side verification, request hash or challenge, timestamps, App Attest counter (§3)                                             | `unit/app-attest.test.ts`, `unit/providers.test.ts` (Play Integrity: request, app, device, age), `domain/referrals.test.ts` (seen device, erased number, failed or missing attestation)                                                                                                  |
| T9  | IDOR: one user reading another's data               | Data breach                            | User comes only from the token; every query is scoped by user ID                                                                     | `authz-matrix.test.ts` (every route in the OpenAPI spec: no token, another member, staff), `authz.test.ts`                                                                                                                                                                               |
| T10 | Forged IAP header or direct call to admin-api       | Admin takeover                         | LB-only ingress; IAP on backend and Cloud Run; ES256 verification with audience check (§8)                                           | `unit/admin-iap.test.ts`, `admin-authz.test.ts` (every admin route); ingress and IAP in `unit/edge-terraform.test.ts`                                                                                                                                                                    |
| T11 | Staff misuse                                        | Privacy breach                         | Roles, masked data, reason-logged reveal, `audit_log`                                                                                | `admin-authz.test.ts` (roles), `admin-users.test.ts` (masking, audit rows), `admin-reveal-field.test.ts`, `admin-reveal-limit.test.ts`                                                                                                                                                   |
| T12 | Secrets in logs or crash reports                    | Leak                                   | Pino redaction; Sentry scrubbing; no bodies logged                                                                                   | `log-privacy.test.ts`, `unit/log-fields.test.ts`, `redaction.test.ts`; Sentry on the phone in `apps/mobile/src/core/telemetry/scrub.test.ts`                                                                                                                                             |
| T13 | OTP provider down                                   | Nobody can sign in                     | WhatsApp fallback; existing sessions keep working                                                                                    | WhatsApp: `otp.test.ts`, `unit/providers.test.ts`. **Mitigated, untested:** sessions keep working because refresh never calls the provider (`apps/api/src/modules/auth/routes.ts`, read); no test takes the provider down. Drill: [otp-provider-outage](runbooks/otp-provider-outage.md) |
| T14 | Signing key leak                                    | Forged tokens                          | Key readable only by `run-api`; rotation by new secret version; revoke all sessions if leaked                                        | `unit/jwt.test.ts` (another key is refused; the previous key works during a rotation), `unit/edge-terraform.test.ts` (only `run-api` reads it). **Mitigated, untested:** signing everyone out is a runbook step, for a drill                                                             |

## 12. Tests this spec requires

All in the API's Testcontainers suite unless noted ([testing §2.2](testing.md#22-api)):

1. Send limits: 4th send in 10 minutes and 6th in an IST day are refused; IST midnight resets the daily count.
2. 3 wrong codes lock the number for 15 minutes; a fresh code doesn't reset the lock; the lock lifts at 15 minutes.
3. Codes expire at 5 minutes, work once, and an older code stops working after a new send.
4. Send responses are identical for new and existing numbers.
5. Refresh rotation; reuse outside the grace window revokes the family; the lost-response retry inside it works only from the same device.
6. Signing in on a second device revokes the first within 60 seconds.
7. `OtpProof`: single use, 5 minutes, must match the route's purpose and the signed-in user's number; wrong codes count towards the lock.
8. Attestation: failing or missing verdicts tighten limits and block referral rewards; the test adapter cannot start in `staging` or `prod`.
9. admin-api: missing, expired, wrong-audience and wrong-issuer assertions are rejected; roles are enforced per endpoint; every action writes `audit_log`.
10. Logs and Sentry events contain no OTP, token, phone number or IAP assertion.

## 13. Open points

| Point                                                                                                                                                                                              | Owner                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| WhatsApp "after 2nd resend" vs the 3-sends-in-10-minutes limit (§2.4)                                                                                                                              | Product                      |
| One SMS template satisfying SMS Retriever, iOS domain-bound codes and DLT (§2.6)                                                                                                                   | WS2, WS3                     |
| Admin sign-in mode (Q12)                                                                                                                                                                           | Owner                        |
| Sliding vs absolute refresh lifetime (§4.2)                                                                                                                                                        | Product                      |
| Attestation token on `/auth/otp/send` for tighter limits on unattested devices (§2.5, §3.3); today the contract carries attestation only on verify                                                 | Orchestrator (contract), WS2 |
| `503 otp_send_failed` for provider errors is not in the send route's error list (§2.2)                                                                                                             | Orchestrator (contract), WS2 |
| JWT algorithm, key format and rotation (§4): WS2 proposes; WS4 maps the previous version during a rotation ([secret-rotation §2](../infra/runbooks/secret-rotation.md), on `ws4/jwt-previous-key`) | WS2, WS4                     |
| `contract-change` (packages/db): `devices` needs the App Attest key ID, public key and counter (§3)                                                                                                | Orchestrator, WS2            |

## 14. Sources

- Master plan §2.3, §6, §8, §10, §11; SH §4.2, §4.4, §14.2, §15, §18.2; conflict log #15, #26; `docs/compliance/consents.md`; `docs/product/notifications.md`.
- Research §4 (MSG91, WhatsApp, DLT, SMS Retriever, `oneTimeCode`, RFC 9700 session design).
- WS4: `infra/README.md`, `infra/terraform/envs/*/main.tf`, `infra/terraform/modules/lb-armor`.
- Google: [IAP signed headers](https://docs.cloud.google.com/iap/docs/signed-headers-howto); [Play Integrity overview](https://developer.android.com/google/play/integrity/overview) and [setup](https://developer.android.com/google/play/integrity/setup).
- Apple: [Validating apps that connect to your server](https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server).
