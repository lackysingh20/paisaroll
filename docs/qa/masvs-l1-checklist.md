# OWASP MASVS L1 checklist

> **Status:** draft 2, 2026-12-23 · Owner: WS9 · Evidence read on `ws9/batch-8` at `d94efee` (batch 8, not yet on `main`). Draft 1 was read on `main` at `ad8896c`. Work on other branches is not evidence until it is merged; fixes waiting on a branch are named as such.
> **Scope:** the Android and iOS app, plus the api controls the app relies on. The target is the OWASP MAS **L1** testing profile with the privacy controls added ([security.md](../engineering/security.md) §9). MASVS v2 has no levels of its own; the MASTG assigns profiles per test, and that assignment was not re-checked for this draft (*not verified*). MASVS-RESILIENCE is outside L1 (security.md §9).
> **Rule for "Done":** a control is **Done** only where the code or test that proves it was read for this document. The mobile, `ui` and sweep tests were run on `d94efee` on 2026-12-23 and pass ([lane S](../plans/status/lane-S-2026-12-23.md)); the api tests were read, not re-run. This is not a pen test: the external pen test before public launch is separate (master plan §8).

| Status | Meaning |
|---|---|
| **Done** | Built on `d94efee`, and the evidence column names the code or test that shows it |
| **Partly** | Some of it is built and evidenced; the gap column says what is missing |
| **Not built** | Nothing on `d94efee` shows it |
| **Blocked on the owner** | Can't be finished without a named account, value or decision |
| **N/A** | Doesn't apply to V1, with the reason |

## 1. Summary

24 MASVS v2 controls: **5 Done · 13 Partly · 1 Not built · 5 N/A**.

Since draft 1, the encrypted device database, the privacy screens, the update gate, Sentry's scrubbing and the consent screen rework were built. Certificate pinning is the one control with nothing built. Five small fixes wait on their own branches (§3). The rest needs the owner: DNS, a Sentry project, the legal wording, and accounts for a store build.

## 2. Checklist

### 2.1 Storage

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-STORAGE-1** The app stores sensitive data securely | Partly | Session tokens in expo-secure-store with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (`apps/mobile/src/core/api/token-store.ts`). Entries, plan and goals in SQLite with SQLCipher (`useSQLCipher` in `app.json`; `core/db/index.ts`; ADR 0306). Its key is 32 random bytes in secure storage, this device only (`core/db/key.ts`; `core/db/db.test.ts`). Quiz draft in an AES-256 MMKV store whose key is in secure storage (`features/quiz/model/draft-store.ts`). Install ID in secure storage (`core/api/device.ts`) | The quiz-draft key is 32 hex characters from a v4 UUID, so it carries about 122 random bits, not 256. Not an L1 failure. → WS7 |
| **MASVS-STORAGE-2** The app prevents leakage of sensitive data | Partly | Backups: `allowBackup` is false (`app.json`), and expo-secure-store's backup rules include shared preferences only, so the database (`files/SQLite`) and MMKV (`files/mmkv`) are not copied. Screen capture blocked on P-OTP, P-Consent and the code steps of P-Export, P-Delete and P-PhoneChange (`app/(auth)/otp.tsx`, `consents.tsx`, `features/you/ui/OtpForm.tsx`). Sentry events and breadcrumbs scrubbed (`core/telemetry/scrub.ts`; `scrub.test.ts`). api logs: Pino redaction, and `errorFields()` never logs error messages (`apps/api/src/core/logger.ts`; `test/integration/redaction.test.ts`) | 1. Going back from P-Consent lifted the block on P-OTP while the code was still shown. Fix on `ws3/sec-capture-tags`. 2. No lint rule stops `console.*`. Three `console.warn` calls exist: `core/telemetry/received-links.ts` (local builds only), `core/push/notification-taps.ts:61` and `core/outbox/scheduler.ts:46`; none logs personal data. → WS3. 3. Hiding the code in the iOS app-switcher snapshot isn't built (PQ-16, **Proposed**). → Owner decides |

### 2.2 Cryptography

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-CRYPTO-1** The app uses current strong cryptography correctly | Partly | App: no own crypto; platform TLS, platform secure storage, SQLCipher (`core/db/index.ts`) and MMKV's AES-256. api: AES-256-GCM with a random 96-bit nonce and a fixed 16-byte tag, header authenticated as associated data; HKDF-SHA-256 per purpose; HMAC-SHA-256 for phone lookups and OTP hashes; OTPs from `randomInt`; refresh tokens of 32 random bytes stored as SHA-256; constant-time compares (`apps/api/src/core/crypto.ts`; `test/unit/crypto.test.ts`) | Access tokens are signed and verified by the api's own HS256 code on standard HMAC (`core/jwt.ts`); `test/unit/jwt.test.ts` covers tampering, `alg: none`, other keys and expiry. Ask the pen tester to review it. → Owner (pen test) |
| **MASVS-CRYPTO-2** The app manages keys according to best practice | Partly | App: the database and quiz-draft keys are made on the phone and kept in Keychain/Keystore, this device only (`core/db/key.ts`, `draft-store.ts`); no keys in app source. api: keys come from Secret Manager; per-purpose keys derived with HKDF; key IDs stored with ciphertexts; previous keys accepted during a rotation (`core/crypto.ts`, `core/jwt.ts`, `core/env.ts`). Phone-key secret versions pinned (`infra/terraform/envs/prod/env.tf`, `envs/staging/env.tf`) | 1. The re-key job needed before rotating the phone keys (security.md §3 rule 3) was not found in `apps/api`. → WS2. 2. No secrets exist yet: GCP isn't bootstrapped. → Owner (GCP project), then WS4 |

### 2.3 Authentication

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-AUTH-1** Secure authentication and authorisation | Done | OTP: 6 digits, 5 minutes, stored as an HMAC, 3 wrong codes lock the number for 15 minutes, limits per number, device and IP (`apps/api/src/modules/auth/otp-service.ts`, `core/policy.ts`; `test/integration/otp.test.ts`). Access token 30 minutes with issuer, audience and key ID (`core/jwt.ts`). Refresh token rotated on every use; a reused token revokes the whole family (`modules/auth/session-service.ts`; `test/integration/sign-in.test.ts`). Every request re-reads its session row, user and install, so a revoked session stops at once (`core/auth.ts`). IDOR tests (`test/integration/authz.test.ts`). App: single-flight refresh, sign-out when the refresh is refused (`apps/mobile/src/core/api/auth-fetch.ts`; `auth-fetch.test.ts`) | Not blocking: the orchestrator's WS3 follow-ups (request timeouts and `request.signal`, sign-out after a refresh) are listed in STATUS. The values marked PROPOSED in `core/policy.ts` await sign-off (Q18) |
| **MASVS-AUTH-2** Local authentication follows platform practice | N/A | No biometric or PIN app lock in V1; "later" in SH §4.4 (security.md §9) | If one is added, it must use the platform APIs |
| **MASVS-AUTH-3** Sensitive operations need extra authentication | Done | api: OTP purposes `export`, `delete` and `phone_change` need a signed-in user; export and delete codes go only to the account's number, phone-change codes only to a new number (`otp-service.ts` `sendOtp`; `otp.test.ts`). App: P-Export, P-Delete and P-PhoneChange each ask for a fresh code (`features/you/ExportScreen.tsx`, `DeleteScreen.tsx`, `PhoneChangeScreen.tsx`, `ui/OtpForm.tsx`; `you.test.tsx`) | — |

### 2.4 Network

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-NETWORK-1** All traffic is secured | Partly | App: the API base URL defaults to `https://api.paisaroll.com` (`core/api/client.ts`). `e2e/sweeps/android-manifest.mjs` fails a manifest with `usesCleartextTraffic` on; only the end-to-end build may set it (`plugins/with-e2e-cleartext.js`, `--e2e`). `e2e/sweeps/ios-info-plist.mjs` fails on ATS turned off or excepted. Both run in the nightlies. Edge (Terraform): SSL policy `MODERN`, minimum TLS 1.2 (`infra/terraform/modules/lb-armor/main.tf`). Database: private IP only, `ENCRYPTED_ONLY`; the api defaults to `verify-full` (`apps/api/src/core/env.ts`) | 1. The checks have never run on a store build: there is no `eas.json` and no EXPO_TOKEN. → Owner (Expo account), then WS9. 2. Expo's `NSAllowsLocalNetworking` is on for iOS, so plain HTTP to local addresses is allowed. → Owner decides whether store builds drop it. 3. The Terraform isn't applied. → Owner (GCP project), then WS4 |
| **MASVS-NETWORK-2** Identity pinning for our own endpoints | Not built | Nothing in `app.json` or a config plugin pins `api.paisaroll.com` | Pinning is proposed as an ADR on `docs/adr-cert-pinning`. It needs the CAA record, so it is **blocked on the owner**: where paisaroll.com's DNS is hosted (Q7), and approval of the ADR |

### 2.5 Platform

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-PLATFORM-1** IPC is used securely | Partly | The https link route, `/r/{code}`, keeps the code only if it matches the 8-character alphabet, and does nothing else (`app/r/[code].tsx`, `core/auth/referral.ts`; `referral.test.ts`). App Links need verification (`autoVerify`, `app.json`). Exported components in the nightly's merged manifest: `MainActivity`, Firebase's receiver (needs `com.google.android.c2dm.permission.SEND`) and the profile installer (needs `android.permission.DUMP`), so only the system can call the last two (run 50513489135). The SMS Retriever receiver only accepts broadcasts holding `SmsRetriever.SEND_PERMISSION` | 1. `paisaroll://` links can open any route, and there is no link filter (`+native-intent`). Not every route was checked on a cold open. → WS3. 2. The manifest check listed exported components but didn't fail on a new one. Fix on `ws3/sec-release-checks` |
| **MASVS-PLATFORM-2** WebViews are used securely | Done | No WebView library in `apps/mobile/package.json`; Terms, Privacy and the legal pages open in the in-app browser, a system component (`openBrowserAsync` in `app/(auth)/consents.tsx`, `features/you/LegalScreen.tsx`) | — |
| **MASVS-PLATFORM-3** The user interface is used securely | Partly | Capture blocked on every screen that shows a code (as STORAGE-2). Push and SMS text with a rupee amount is rejected (`apps/api/test/unit/notification-rules.test.ts`, G1–G2) | The P-OTP unblocking bug, fixed on `ws3/sec-capture-tags` (as STORAGE-2 gap 1) |

### 2.6 Code quality

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-CODE-1** The app requires an up-to-date platform | Partly | Target API 36 in the nightly's merged manifest (run 50504261294). iOS minimum set by Expo SDK 58 | The minimum is API 24 (React Native's default); SH §18.3 says Android 8, API 26. Fix, and a check of both levels, on `ws3/sec-release-checks`; it needs no new dependency |
| **MASVS-CODE-2** The app can enforce updates | Done | P-SystemGate blocks an app below `/config`'s `minSupportedAppVersion` and links to the store (`apps/mobile/src/core/shell/SystemGate.tsx`, `system-gate.ts`, and their tests) | — |
| **MASVS-CODE-3** Only components without known vulnerabilities | Partly | OSV-Scanner on every lockfile, weekly and on lockfile PRs (`.github/workflows/security.yml`, `osv-scanner.toml`); Trivy on images, gitleaks, Semgrep, CodeQL and dependency review (`ci.yml`); pnpm supply-chain settings (ADR 0021) | Native Android and iOS libraries resolved at build time (Gradle, CocoaPods) aren't covered by the lockfile scans. → WS4 decides how to scan them |
| **MASVS-CODE-4** Untrusted input is validated | Done | api: zod schemas from `packages/contracts` on every route (security.md §8); statement uploads capped at 10 MB (`modules/statements/routes.ts`, `policy.ts`); invite codes normalised (`core/crypto.ts`). App: invite codes held to the 8-character alphabet (`core/auth/referral.ts`); phone and code input cleaned (`core/auth/phone.ts`); OTP taken only as a standalone run of six digits (`modules/sms-retriever/index.ts`; `index.test.ts`) | — |

### 2.7 Resilience (outside L1)

| Control | Status | Reason |
|---|---|---|
| **MASVS-RESILIENCE-1** Platform integrity | N/A | Outside the L1 profile (security.md §9). Play Integrity and App Attest are used for fraud signals only, never to block sign-in (`test/integration/sign-in.test.ts`, "attestation (never blocks sign-in)"). The root/jailbreak warning (P-RootWarning, plan §8) is a product rule and isn't built → WS3 |
| **MASVS-RESILIENCE-2** Anti-tampering | N/A | Outside L1 |
| **MASVS-RESILIENCE-3** Anti-static analysis | N/A | Outside L1 |
| **MASVS-RESILIENCE-4** Anti-dynamic analysis | N/A | Outside L1 |

### 2.8 Privacy

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-PRIVACY-1** Access to sensitive data and resources is minimised | Partly | No contacts, photos, camera or location libraries in `apps/mobile/package.json`. The merged release manifest and the iOS Info.plist are checked against store-policies §8's list in the nightlies (`e2e/sweeps/android-manifest.mjs`, `ios-info-plist.mjs`); libraries' extras are removed with `android.blockedPermissions`. Voice entry takes typed text only (`features/voice/VoiceTextScreen.tsx`), so the app doesn't ask for the microphone | 1. `AD_ID` is caught by the check but not removed in `app.json`. 2. The check ignored `<uses-permission-sdk-23>`, so a library could add a permission that way unseen. Both fixed on `ws3/sec-permissions`. 3. When the mic is built, it is asked for at the first tap (store-policies §8). → WS8 |
| **MASVS-PRIVACY-2** The app prevents identifying the user | Partly | Pre-sign-up step counters send only the step name and the IST date (`features/quiz/model/funnel.ts`; `funnel.test.ts`). The install ID is app-made and in secure storage (`core/api/device.ts`). PostHog is opt-in, keyed by the user UUID, with banded values (`core/telemetry/analytics.ts`). Sentry drops everything about the user but the UUID (`core/telemetry/scrub.ts`). Phone numbers are encrypted and looked up by HMAC (`core/crypto.ts`; `sign-in.test.ts`) | 1. Before sign-in the Sentry SDK filled `user.id` with its own per-install ID, against conflict-log 77. Fixed for errors caught in JavaScript on `ws3/sec-sentry-user`. 2. Native crash reports don't pass through that code and still carry the ID. → Owner decides (WS-3 question 13). 3. No Sentry project or DSN. → Owner |
| **MASVS-PRIVACY-3** The app is transparent about data use | Partly | P-Consent shows the itemised notice of consents.md §4.1, the three required ticks (18+ included) and the optional marketing tick (`app/(auth)/consents.tsx`, `core/auth/strings/en.ts`). It sends the versions published in `/config`, refreshed on Continue (`core/auth/consents.ts`; `sign-in.test.tsx`). api: every grant is a ledger row, and grants against an old version are refused (`modules/consents/consent-service.ts`) | 1. Unticking 18+ didn't show the sentence consents.md §9 asks for. Fix on `ws3/sec-consent-age`. 2. The screen that asks again after a MAJOR notice change (consents.md §5, §8) isn't built, and no doc gives its layout. → Owner. 3. The company name and Grievance Officer are placeholders, and the wording awaits legal review. → Owner. 4. The privacy policy page isn't live (W-03). → Owner |
| **MASVS-PRIVACY-4** The user controls their data | Partly | api: export, deletion with the 30-day wait, erasure and consent withdrawal (`test/integration/privacy-export.test.ts`, `privacy-deletion.test.ts`, `privacy-erasure.test.ts`). App: P-Privacy lists each consent and withdraws the optional ones; P-Export and P-Delete (`features/you/PrivacyScreen.tsx`, `ExportScreen.tsx`, `DeleteScreen.tsx`; `you.test.tsx`) | 1. The web deletion page (W-01) isn't live (website-setup §5). → Owner (website). 2. "What's changed" between notice versions has no contract data. → Orchestrator |

## 3. To close before the closed beta

security.md §11 puts this checklist, with evidence, before the closed beta. State of each gap on `d94efee`:

| # | Gap | Control | State | What's missing, and who has it |
|---|---|---|---|---|
| 1 | Consent screen rework: itemised notice, 18+ tick, version from `/config` | PRIVACY-3 | Partly | The §9 sentence when 18+ is unticked: `ws3/sec-consent-age`. Company name, Grievance Officer and legal sign-off: owner |
| 2 | SQLCipher database with its key in Keystore/Keychain | STORAGE-1, CRYPTO-1/2 | Done | `core/db/index.ts`, `core/db/key.ts`, ADR 0306 |
| 3 | Android backup exclusions; install ID in secure storage | STORAGE-2, PRIVACY-2 | Done | `app.json`, `core/api/device.ts`. A check that keeps the backup rules in place: `ws3/sec-release-checks` |
| 4 | Certificate pinning and the CAA record | NETWORK-2 | Blocked on the owner | Not built. DNS host (Q7) and the ADR on `docs/adr-cert-pinning` |
| 5 | Permission allow-list check in CI; `AD_ID` removed | PRIVACY-1 | Partly | The check runs. `AD_ID` and the `uses-permission-sdk-23` hole: `ws3/sec-permissions` |
| 6 | Sentry with scrubbing, no user ID before sign-in | STORAGE-2, PRIVACY-2 | Partly | JavaScript errors: `ws3/sec-sentry-user`. Native crash reports and the DSN: owner |
| 7 | P-SystemGate from `minSupportedAppVersion` | CODE-2 | Done | `core/shell/SystemGate.tsx`, `system-gate.ts` |
| 8 | P-Privacy, P-Export, P-Delete with fresh OTP and capture blocking | AUTH-3, PLATFORM-3, PRIVACY-4 | Partly | The screens are built. The capture bug on P-OTP: `ws3/sec-capture-tags` |
| 9 | Release build checks: cleartext off, SDK levels, exported components | NETWORK-1, CODE-1, PLATFORM-1 | Partly | Cleartext is checked. SDK levels and exported components: `ws3/sec-release-checks`. A run on a store build: owner (Expo account) |
| 10 | A way to scan native dependencies | CODE-3 | Not built | WS4 decides how |

WS9 re-runs this checklist on the release-candidate build and updates each row with the build number.

## 4. Backend controls in the pen-test scope

Not MASVS controls, but the app depends on them. All are in code or Terraform; the Terraform isn't applied until GCP is bootstrapped (STATUS, WS4 row).

| Control | Evidence |
|---|---|
| Edge: Cloud Armor OWASP rules; 1,200 requests a minute per IP, 30 on OTP paths (**Proposed** values, Q11) | `infra/terraform/modules/lb-armor/main.tf`, `variables.tf` |
| Test adapters (OTP, SMS, push) refused when `APP_ENV` is `staging` or `prod` | `apps/api/src/core/env.ts` (`providersFor`), `core/sms.ts` |
| Admin behind IAP with roles and an audit log | `apps/api/src/admin/iap.ts`, `roles.ts`, `audit.ts`; `test/integration/admin-authz.test.ts` |
| Logs kept 400 days in India (at least 366 enforced) | `infra/terraform/modules/logging/variables.tf` |
| Database backups and point-in-time recovery | `infra/terraform/modules/cloudsql-postgres/main.tf` |

## 5. Doc differences found (for the orchestrator)

Draft 1's three, re-read on `d94efee`. What is left is fixed on `docs/masvs-doc-differences`.

| # | Doc says | Code | State |
|---|---|---|---|
| M1 | security.md §5 already says `verify-full`; §13 still lists the certificate check as open | `DB_SSL` defaults to `verify-full` (`apps/api/src/core/env.ts`) | §13 left |
| M2 | security.md §1 and §10 already say CodeQL runs; testing.md §5 still says to revisit it | `ci.yml` job `codeql` | testing.md left |
| M3 | security.md §7 and PRD §3.7: iOS can't block screenshots | `expo-screen-capture` blocks them on iOS too; WS3 recorded blank iOS captures | Both left |

## 6. Sources

- [security.md](../engineering/security.md) §1, §3, §5–§11; [auth-sessions.md](../engineering/auth-sessions.md); [observability.md](../engineering/observability.md) §5–§6; [testing.md](../engineering/testing.md) §2.2, §5.
- [store-policies.md](../compliance/store-policies.md) §8, §10; [dpdp.md](../compliance/dpdp.md) D5; [consents.md](../compliance/consents.md) §4.1, §9; [events.md](../product/events.md) §3; [prd-v1.md](../product/prd-v1.md) §3.7, §12.9.
- Code on `ws9/batch-8` at `d94efee`: `apps/mobile` (`app.json`, `package.json`, `plugins`, `src/core`, `src/app`, `src/features/you`, `src/features/quiz/model`, `modules/sms-retriever`), `apps/api` (`src/core`, `src/modules/auth`, `src/modules/consents`, `test/`), `infra/terraform/modules`, `.github/workflows`.
- OWASP: [MASVS](https://mas.owasp.org/MASVS/) v2 control list; [MASTG](https://mas.owasp.org/MASTG/) testing profiles (profile per test *not verified* for this draft).
