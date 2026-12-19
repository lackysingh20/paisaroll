# OWASP MASVS L1 checklist

> **Status:** draft 1, 2026-12-15 · Owner: WS9 · Evidence read on `main` at `ad8896c`. Work still on other branches (for example WS3's `ws3/mobile-m2`) is not evidence until it reaches `main`.
> **Scope:** the Android and iOS app, plus the api controls the app relies on. The target is the OWASP MAS **L1** testing profile with the privacy controls added ([security.md](../engineering/security.md) §9). MASVS v2 has no levels of its own; the MASTG assigns profiles per test, and that assignment was not re-checked for this draft (*not verified*). MASVS-RESILIENCE is outside L1 (security.md §9).
> **Rule for "Met":** a control is **Met** only where the code or test that proves it was read for this document. Test files were read, not re-run; the last recorded full run is in [STATUS.md](../plans/STATUS.md) (2026-12-14). This is not a pen test: the external pen test before public launch is separate (master plan §8).

| Status | Meaning |
|---|---|
| **Met** | Built on `main`, and the evidence column names the code or test that shows it |
| **Partly** | Some of it is built and evidenced; the gap column says what is missing |
| **Not yet** | Not built, or nothing on `main` shows it yet |
| **N/A** | Doesn't apply to V1, with the reason |

## 1. Summary

24 MASVS v2 controls: **2 Met · 14 Partly · 3 Not yet · 5 N/A**.

The api side is the strongest part: sign-in, sessions, phone-number encryption, log redaction and the authorisation tests are built and tested. The app on `main` has the sign-in flow, the quiz and the reveal; the encrypted outbox, certificate pinning, Sentry, the privacy screens and the update gate are not on `main` yet. §3 lists what must close before the closed beta (security.md §11 puts this checklist, with evidence, before the closed beta).

## 2. Checklist

### 2.1 Storage

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-STORAGE-1** The app stores sensitive data securely | Partly | Session tokens in expo-secure-store with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (`apps/mobile/src/core/api/token-store.ts`). Quiz draft (age, city, salary, spends) in an MMKV store with `encryptionType: 'AES-256'`; its key is created on the phone and kept in secure storage, and nothing is written if the key can't be read (`apps/mobile/src/features/quiz/model/draft-store.ts`). Plain MMKV holds only the install ID, the "intro seen" flag and a pending invite code (`core/api/device.ts`, `features/intro/model/introSeen.ts`, `core/auth/referral.ts`) | 1. The SQLCipher outbox for entries, plan and goals is not on `main` (WS3 M2 step 13; security.md §7). → WS3. 2. The quiz-draft key is 32 hex characters from a v4 UUID, so it carries about 122 random bits, not 256. Not an L1 failure; flagged for the file's owner. → WS7 |
| **MASVS-STORAGE-2** The app prevents leakage of sensitive data | Partly | No `console.*` calls in app source outside tests (grep, 2026-12-15). Screen capture blocked on the OTP and consent screens with `usePreventScreenCapture` (`app/(auth)/otp.tsx`, `app/(auth)/consents.tsx`); WS3 recorded blank captures on both platforms ([WS-3](../plans/status/WS-3.md) M2 step 12). api logs: Pino redaction of phone, OTP, code, tokens, email, name, IP and the IAP header, and `errorFields()` never logs error messages (`apps/api/src/core/logger.ts`); `test/integration/redaction.test.ts` | 1. `app.json` sets no Android backup rules, so Auto Backup may copy MMKV files; (`allowBackup` is false in `app.json`, and the release manifest check fails if it isn't: run 50504261294); exclusions are **Proposed** in security.md §7, and the orchestrator asked WS3 to move the install ID to secure storage, excluded from backups (STATUS, WS3 follow-ups). → WS3. 2. Sentry isn't in the app yet, so its scrubbing can't be checked (observability §5). → WS3. 3. No lint rule stops `console.*` in the app (`apps/mobile/eslint.config.js` has none). → WS3. 4. Hiding the code in the iOS app-switcher snapshot is **Proposed** and not built (security.md §7). → WS3 |

### 2.2 Cryptography

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-CRYPTO-1** The app uses current strong cryptography correctly | Partly | App: no own crypto; platform TLS, platform secure storage and MMKV's AES-256. api: AES-256-GCM with a random 96-bit nonce and a fixed 16-byte tag, header authenticated as associated data; HKDF-SHA-256 per purpose; HMAC-SHA-256 for phone lookups and OTP hashes; OTPs from `randomInt`; refresh tokens of 32 random bytes stored as SHA-256; constant-time compares (`apps/api/src/core/crypto.ts`; `test/unit/crypto.test.ts`) | 1. The device database encryption (SQLCipher) can't be checked until it's built. → WS3. 2. Access tokens are signed and verified by the api's own HS256 code on standard HMAC (`core/jwt.ts`); `test/unit/jwt.test.ts` covers tampering, `alg: none`, other keys and expiry. Ask the pen tester to review it. → Owner (pen test) |
| **MASVS-CRYPTO-2** The app manages keys according to best practice | Partly | App: the quiz-draft key is made on the phone and kept in Keychain/Keystore, this device only (`draft-store.ts`); no keys in app source. api: keys arrive as environment variables from Secret Manager; per-purpose keys derived with HKDF; key IDs stored with ciphertexts; previous keys accepted for verifying and decrypting during a rotation (`core/crypto.ts`, `core/jwt.ts`, `core/env.ts`). Terraform `secrets` module replicates secrets only to `asia-south1` and `asia-south2` (security.md §3) | 1. SQLCipher key handling not built. → WS3. 2. Pinning the phone-key secret versions in Terraform is still open (STATUS, WS2 row: request W2). → WS4. 3. The re-key job needed before rotating the phone keys is a WS2 item before launch (security.md §3 rule 3). → WS2. 4. No secrets exist yet: GCP isn't bootstrapped. → WS4, Owner |

### 2.3 Authentication

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-AUTH-1** Secure authentication and authorisation | Met | OTP: 6 digits, 5 minutes, stored as an HMAC, 3 wrong codes lock the number for 15 minutes, limits per number, device and IP (`apps/api/src/modules/auth/otp-service.ts`, `core/policy.ts`; `test/integration/otp.test.ts`). Access token 30 minutes with issuer, audience and key ID (`core/jwt.ts`). Refresh token rotated on every use; a reused token revokes the whole family (`modules/auth/session-service.ts`; `test/integration/sign-in.test.ts`). Every request re-reads its session row, user and install, so a revoked session stops at once (`core/auth.ts`). IDOR tests (`test/integration/authz.test.ts`). App: single-flight refresh, sign-out when the refresh is refused (`apps/mobile/src/core/api/auth-fetch.ts`; `auth-fetch.test.ts`) | Not blocking: the orchestrator's WS3 follow-ups (request timeouts and `request.signal`, sign-out after a refresh) are listed in STATUS. The values marked PROPOSED in `core/policy.ts` await sign-off (Q18) |
| **MASVS-AUTH-2** Local authentication follows platform practice | N/A | No biometric or PIN app lock in V1; "later" in SH §4.4 (security.md §9) | If one is added, it must use the platform APIs |
| **MASVS-AUTH-3** Sensitive operations need extra authentication | Partly | api: OTP purposes `export`, `delete` and `phone_change` need a signed-in user; export and delete codes go only to the account's number, phone-change codes only to a new number (`otp-service.ts` `sendOtp`; `otp.test.ts`) | The app screens that use them (P-Export, P-Delete, P-PhoneChange) are not built; the You tab is a placeholder (`app/(tabs)/you.tsx`). → WS8 |

### 2.4 Network

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-NETWORK-1** All traffic is secured | Partly | App: the API base URL defaults to `https://api.paisaroll.com` (`core/api/client.ts`); no `http://` URLs in app source. Edge (Terraform): SSL policy `MODERN`, minimum TLS 1.2 (`infra/terraform/modules/lb-armor/main.tf`). Database: private IP only, `ENCRYPTED_ONLY` (`modules/cloudsql-postgres/main.tf`); the api defaults to `verify-full` with the CA checked (`apps/api/src/core/env.ts`). Release build's merged manifest, checked in the Android nightly by `e2e/sweeps/android-manifest.mjs` (run 50504261294, 2026-12-19): the check fails a manifest with `usesCleartextTraffic` on; only the end-to-end build may set it (`plugins/with-e2e-cleartext.js`, `--e2e`) | 1. The release build's cleartext setting isn't verified: (Android: the check is built; it still has to run on a store build without `--e2e`.) check the merged manifest of a release build (`usesCleartextTraffic` off; minimum is Android 8) and iOS ATS with no exceptions (iOS: the Info.plist check fails on `NSAllowsArbitraryLoads…` or an exception domain; run 50513414882 has neither. Expo's `NSAllowsLocalNetworking` is on, so plain HTTP to local addresses is allowed: decide whether store builds drop it). Debug builds point at `http://` local APIs (`apps/mobile/README.md`). → WS3, then WS9 on the release candidate. 2. The Terraform isn't applied yet. → WS4 |
| **MASVS-NETWORK-2** Identity pinning for our own endpoints | Not yet | Nothing in `app.json` or a config plugin pins `api.paisaroll.com` | CA-key pins with backups and an Android expiry date, plus the CAA record (security.md §7, **Proposed** mechanism). → WS3; DNS host still unknown (Q7) → Owner |

### 2.5 Platform

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-PLATFORM-1** IPC is used securely | Partly | The one link route, `/r/{code}`, checks the code against `^[A-Za-z0-9]{4,16}$` before saving it to pre-fill sign-up, and does nothing else (`app/r/[code].tsx`, `core/auth/referral.ts`; `referral.test.ts`). App Links need verification (`autoVerify` on `https://paisaroll.com/r/`, `app.json`). Release build's merged manifest, checked in the Android nightly by `e2e/sweeps/android-manifest.mjs` (run 50504261294, 2026-12-19): exported components are `MainActivity` and two library receivers, Firebase's instance-ID receiver and androidx's profile installer. The SMS Retriever receiver only accepts broadcasts holding `SmsRetriever.SEND_PERMISSION` (`modules/sms-retriever/.../SmsRetrieverModule.kt`) | 1. Expo Router makes every route reachable through `paisaroll://` links from other apps. Check that each route copes with a cold open (no flow state), and consider filtering incoming links (WS3 to evaluate). → WS3. 2. Review the merged manifest of a release build for exported components added by libraries. Listed (above), with their guards (run 50513489135): Firebase's receiver needs `com.google.android.c2dm.permission.SEND` and the profile installer needs `android.permission.DUMP`, so only the system can call either; `MainActivity` takes the app's links (gap 1). → WS9 on the release candidate |
| **MASVS-PLATFORM-2** WebViews are used securely | Met | No WebView library in `apps/mobile/package.json`; Terms and Privacy open in the system browser (`Linking.openURL` in `app/(auth)/consents.tsx`) | Keep it that way: P-Legal plans an in-app browser (system component, not a WebView) |
| **MASVS-PLATFORM-3** The user interface is used securely | Partly | Capture blocked on the OTP and consent screens (as STORAGE-2) | 1. P-Export, P-Delete and P-PhoneChange OTP steps not built (PRD §3.7). → WS8. 2. Push text never shows amounts (security.md §9; notifications G1–G2): push isn't built in the app yet, so there's nothing to check. → WS6, WS3 |

### 2.6 Code quality

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-CODE-1** The app requires an up-to-date platform | Not yet | Nothing on `main` shows the minimum or target SDK: `app.json` sets neither, and there's no release build yet. Release build's merged manifest, checked in the Android nightly by `e2e/sweeps/android-manifest.mjs` (run 50504261294, 2026-12-19): minimum API 24, target API 36 | Confirm minimum API 26 (SH §18.3): it is 24 today; raising it needs `expo-build-properties` (an ADR) and target API 36 on the first EAS build (store-policies §10). → WS3 |
| **MASVS-CODE-2** The app can enforce updates | Not yet | The `/config` contract has `minSupportedAppVersion` (`packages/contracts/src/routes/platform.ts`); the app doesn't read it, and P-SystemGate isn't built | Build P-SystemGate from `/config` (security.md §7, **Proposed**; PRD §12.9 acceptance). → WS3 |
| **MASVS-CODE-3** Only components without known vulnerabilities | Partly | OSV-Scanner on every lockfile, weekly and on lockfile PRs (`.github/workflows/security.yml`, `osv-scanner.toml`); Trivy on images, gitleaks, Semgrep, CodeQL and dependency review (`ci.yml`); pnpm supply-chain settings (ADR 0021) | Native Android and iOS libraries resolved at build time (Gradle, CocoaPods) aren't covered by the lockfile scans. → WS4 decides how to scan them |
| **MASVS-CODE-4** Untrusted input is validated | Partly | api: zod schemas from `packages/contracts` on every route (security.md §8); statement uploads capped at 10 MB (`modules/statements/routes.ts`, `policy.ts`); invite codes normalised to the server format (`core/crypto.ts`). App: link codes validated (as PLATFORM-1); OTP taken only as a standalone run of six digits from the SMS (`modules/sms-retriever/index.ts`; `index.test.ts`) | 1. The app accepts 4–16 character invite codes; the decided format is 8 characters from a fixed alphabet (conflict log 79). The api ignores unknown codes, so this is consistency, not a hole. → WS3. 2. Clean pasted phone and code input before `maxLength` (STATUS, WS3 follow-ups). → WS3 |

### 2.7 Resilience (outside L1)

| Control | Status | Reason |
|---|---|---|
| **MASVS-RESILIENCE-1** Platform integrity | N/A | Outside the L1 profile (security.md §9). Play Integrity and App Attest are used for fraud signals only, never to block sign-in (`test/integration/sign-in.test.ts`, "attestation (never blocks sign-in)"). The root/jailbreak warning (P-RootWarning, plan §8) is a product rule and isn't built yet → WS3 |
| **MASVS-RESILIENCE-2** Anti-tampering | N/A | Outside L1 |
| **MASVS-RESILIENCE-3** Anti-static analysis | N/A | Outside L1 |
| **MASVS-RESILIENCE-4** Anti-dynamic analysis | N/A | Outside L1 |

### 2.8 Privacy

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-PRIVACY-1** Access to sensitive data and resources is minimised | Partly | `app.json` asks for no runtime permissions. No SMS, contacts, photos, camera or location libraries in `apps/mobile/package.json`. SMS Retriever needs no SMS permission (`SmsRetrieverModule.kt`). Release build's merged manifest, checked in the Android nightly by `e2e/sweeps/android-manifest.mjs` (run 50504261294, 2026-12-19): 10 permissions, all on store-policies §8's allowed list; the check fails on anything else. It found 34 before the fix, `READ_MEDIA_IMAGES` among them (expo-screen-capture), now removed with `android.blockedPermissions`. No `AD_ID` | 1. The CI check of the merged manifest and Info.plist against the allowed list isn't built (store-policies §8; dpdp D5). → WS3. Built for both (WS9): the iOS nightly checks the built app's Info.plist (`e2e/sweeps/ios-info-plist.mjs`; run 50513414882: no usage strings). 2. `AD_ID` isn't removed in `app.json` (store-policies §8). → WS3. 3. Microphone and notifications aren't built yet; when they are, they're asked in context (store-policies §8). → WS8, WS3 |
| **MASVS-PRIVACY-2** The app prevents identifying the user | Partly | Pre-sign-up step counters send only the step name and the IST date, with no ID (`features/quiz/model/funnel.ts`; `funnel.test.ts`); the api keeps the IP only as a hashed rate-limit key (`core/policy.ts` `METRICS_POLICY`). The install ID is app-made, not a hardware ID (`core/api/device.ts`). Phone numbers are encrypted and looked up by HMAC (`core/crypto.ts`; `sign-in.test.ts` "stores the number encrypted and hashed") | PostHog (opt-in, banded) and Sentry (scrubbed) aren't integrated, so neither can be checked (events.md §3; observability §5). → WS3. The install ID in plain MMKV can be restored onto another phone from a backup (as STORAGE-2). → WS3 |
| **MASVS-PRIVACY-3** The app is transparent about data use | Partly | api: every grant is a ledger row with type, version, locale, actor, surface, install ID, app version and IP (`sign-in.test.ts`), and grants against an old version are refused (`modules/consents/consent-service.ts`) | 1. The consent screen on `main` has placeholder copy, no itemised notice (consents.md §4.1) and no "I'm 18 or older" tick (`app/(auth)/consents.tsx`). 2. It sends document version `2026-12-01` (`core/auth/consents.ts`), but the api's live version is `1.0` (`packages/db/migrations/0002_seed_app_config.sql`) and must match exactly, so a new sign-up from a `main` build would be refused. Both are in WS3's "consent screen rework before any release" (STATUS). → WS3. 3. The privacy policy page isn't live (W-03). → Owner |
| **MASVS-PRIVACY-4** The user controls their data | Partly | api: export, deletion with the 30-day wait, erasure and consent withdrawal are built and tested (`test/integration/privacy-export.test.ts`, `privacy-deletion.test.ts`, `privacy-erasure.test.ts`); the web deletion routes exist (`PUBLIC_ROUTES` in `core/api/auth-fetch.ts`) | P-Privacy, P-Export and P-Delete aren't built in the app (WS8). The W-01 web page isn't live (website-setup §5). → WS8; Owner (website) |

## 3. To close before the closed beta

security.md §11 puts this checklist, with evidence, before the closed beta. These are the gaps that block it, in rough order. Each owner already has the item in a doc or STATUS; nothing here is new scope.

| # | Gap | Control | Owner |
|---|---|---|---|
| 1 | Consent screen rework: itemised notice, 18+ tick, version from `/config` | PRIVACY-3 | WS3 |
| 2 | SQLCipher outbox with its key in Keystore/Keychain | STORAGE-1, CRYPTO-1/2 | WS3 |
| 3 | Android backup exclusions; install ID in secure storage | STORAGE-2, PRIVACY-2 | WS3 |
| 4 | Certificate pinning and the CAA record | NETWORK-2 | WS3; Owner (DNS, Q7) |
| 5 | Permission allow-list check in CI; `AD_ID` removed | PRIVACY-1 | WS3 |
| 6 | Sentry with scrubbing, no user ID before sign-in | STORAGE-2, PRIVACY-2 | WS3 |
| 7 | P-SystemGate from `minSupportedAppVersion` | CODE-2 | WS3 |
| 8 | P-Privacy, P-Export, P-Delete with fresh OTP and capture blocking | AUTH-3, PLATFORM-3, PRIVACY-4 | WS8 |
| 9 | Release build checks: cleartext off, SDK levels, exported components | NETWORK-1, CODE-1, PLATFORM-1 | WS3 builds; WS9 checks |
| 10 | A way to scan native dependencies | CODE-3 | WS4 |

WS9 re-runs this checklist on the release-candidate build and updates each row with the build number.

## 4. Backend controls in the pen-test scope

Not MASVS controls, but the app depends on them. All are in code or Terraform on `main`; the Terraform isn't applied until GCP is bootstrapped (STATUS, WS4 row).

| Control | Evidence |
|---|---|
| Edge: Cloud Armor OWASP rules; 1,200 requests a minute per IP, 30 on OTP paths (**Proposed** values, Q11) | `infra/terraform/modules/lb-armor/main.tf`, `variables.tf` |
| Test adapters (OTP, SMS, push) refused when `APP_ENV` is `staging` or `prod` | `apps/api/src/core/env.ts` (`providersFor`), `core/sms.ts` |
| Admin behind IAP with roles and an audit log | `apps/api/src/admin/iap.ts`, `roles.ts`, `audit.ts`; `test/integration/admin-authz.test.ts` |
| Logs kept 400 days in India (at least 366 enforced) | `infra/terraform/modules/logging/variables.tf` |
| Database backups and point-in-time recovery | `infra/terraform/modules/cloudsql-postgres/main.tf` |

## 5. Doc differences found (for the orchestrator)

| # | Doc says | Code on `main` | Note |
|---|---|---|---|
| M1 | security.md §5: the api doesn't verify the database certificate (`rejectUnauthorized: false`) | `DB_SSL` defaults to `verify-full` with `rejectUnauthorized: true` (`apps/api/src/core/env.ts`) | Already in the orchestrator's queue (STATUS: "`verify-full` in security §5") |
| M2 | security.md §1 and §10: GitHub Free has no CodeQL | `ci.yml` has a CodeQL job (the repo is public) | testing.md §5 already notes the change |
| M3 | security.md §7 and PRD §3.7: iOS can't block screenshots; hide the app-switcher snapshot instead | `otp.tsx` comment: "blocks capture on iOS"; WS3 recorded blank iOS captures | Align the doc with what WS3 measured |

## 6. Sources

- [security.md](../engineering/security.md) §1, §3, §5–§11; [auth-sessions.md](../engineering/auth-sessions.md); [observability.md](../engineering/observability.md) §5–§6; [testing.md](../engineering/testing.md) §2.2, §5.
- [store-policies.md](../compliance/store-policies.md) §8, §10; [dpdp.md](../compliance/dpdp.md) D5; [consents.md](../compliance/consents.md) §4.1, §9; [events.md](../product/events.md) §3; [prd-v1.md](../product/prd-v1.md) §3.7, §12.9.
- Code on `main` at `ad8896c`: `apps/mobile` (`app.json`, `package.json`, `src/core`, `src/app/(auth)`, `src/app/r`, `src/features/quiz/model`, `modules/sms-retriever`), `apps/api` (`src/core`, `src/modules/auth`, `src/modules/consents`, `test/`), `infra/terraform/modules`, `.github/workflows`.
- OWASP: [MASVS](https://mas.owasp.org/MASVS/) v2 control list; [MASTG](https://mas.owasp.org/MASTG/) testing profiles (profile per test *not verified* for this draft).
