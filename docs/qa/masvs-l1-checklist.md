# OWASP MASVS L1 checklist

> **Status:** draft 6, 2026-12-26 · Owner: WS9 · Draft 5's evidence plus lane S's day-five branches ([list](../plans/status/lane-S-2026-12-26.md)), read on `ws9/batch-9` at `45895b63`. This draft is merged after those branches; until then, a row that names one of their files isn't evidence. "Row 107" is the conflict log's record of the owner's decisions of 2026-12-24 ([list](../business/owner-decisions-2026-12-24.md)); its item numbers are used below.
> **Scope:** the Android and iOS app, plus the api controls the app relies on. The target is the OWASP MAS **L1** testing profile with the privacy controls added ([security.md](../engineering/security.md) §9). MASVS v2 has no levels of its own; the MASTG assigns profiles per test, and that assignment was not re-checked for this draft (*not verified*). MASVS-RESILIENCE is outside L1 (security.md §9).
> **Rule for "Done":** a control is **Done** only where the code or test that proves it was read for this document. The mobile, api and sweep tests were run on 2026-12-24, on branches cut from `bb47b12`; the api's integration tests ran on Postgres 17 ([lane S](../plans/status/lane-S-2026-12-24.md), day three, has the results). Nothing was checked on a phone for this draft or draft 4. This is not a pen test: the external pen test before public launch is separate (master plan §8).

| Status | Meaning |
|---|---|
| **Done** | Built, and the evidence column names the code or test that shows it |
| **Partly** | Some of it is built and evidenced; the gap column says what is missing |
| **Not built** | Nothing shows it |
| **Blocked on the owner** | Can't be finished without a named account, value or decision |
| **N/A** | Doesn't apply to V1, with the reason |

## 1. Summary

24 MASVS v2 controls: **11 Done · 8 Partly · 5 N/A**.

Added 2026-12-25: every Done row names its tests and §2.9 names each test's rows, kept in step by a sweep. For the tests added that day, what each one checks was read from its cases, and the test itself ran with its suite. PLATFORM-2 was wrong to say the app has no WebView library: Expo links one that nothing uses. No status changed.

Since draft 5 no control changed status. AUTH-1, AUTH-3 and STORAGE-2 have stronger evidence, gap 13 is closed, and gap 10 has a script that waits for its place in the nightlies.

In draft 5, STORAGE-2 and CRYPTO-1 moved to Done. STORAGE-2: the two leaks of draft 4 (§3, gaps 17 and 18) are merged, and a review of everything the app stores found a third, now fixed (gap 19). CRYPTO-1: a second implementation checks our own token, phone-number and lookup code.

What keeps the other seven from Done is not code that lane S can write: an owner's decision (STORAGE-1, CRYPTO-2, CODE-3), an account (NETWORK-1, PRIVACY-2), a phone (PRIVACY-2), legal text (PRIVACY-3), and a screen or a page (PRIVACY-4). Each row says exactly what. Certificate pinning (NETWORK-2) is built since 2026-12-24 and waits for a phone.

The threat models, each threat with the test that proves its control, are in [security.md](../engineering/security.md) §8.1 and §8.2 and [auth-sessions.md](../engineering/auth-sessions.md) §11.

## 2. Checklist

### 2.1 Storage

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-STORAGE-1** The app stores sensitive data securely | Partly | Session tokens in expo-secure-store with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (`apps/mobile/src/core/api/token-store.ts`; `token-store.test.ts`). Entries, plan and goals in SQLite with SQLCipher (`useSQLCipher` in `app.json`; `core/db/index.ts`; ADR 0306). Its key is 32 random bytes in secure storage, this device only (`core/db/key.ts`; `core/db/db.test.ts`, `core/db/key.test.ts`). Quiz draft in an AES-256 MMKV store whose key is in secure storage (`features/quiz/model/draft-store.ts`). Install ID in secure storage (`core/api/device.ts`; `device.test.ts`). Home's coins and streak for offline are in the user's own encrypted database (`features/home/HomeScreen.tsx`; `pills.test.tsx`). Sign-out, a session's end and account deletion each clear what they should, item by item (`features/storage-clear-matrix.test.tsx`) | **Blocked on the owner (Q1).** The quiz-draft key is 32 hex characters from a v4 UUID, so it carries about 122 random bits, not 256. Not an L1 failure. Making it stronger breaks an existing test that pins the 32 hex characters |
| **MASVS-STORAGE-2** The app prevents leakage of sensitive data | Done | Backups: `allowBackup` is false (`app.json`), and expo-secure-store's backup rules include shared preferences only, so the database (`files/SQLite`) and MMKV (`files/mmkv`) are not copied. Going back from P-Consent keeps the block while the code is shown (`core/auth/capture-blocking.test.tsx`). Screen capture blocked on P-OTP, P-Consent and the code steps of P-Export, P-Delete and P-PhoneChange (`app/(auth)/otp.tsx`, `consents.tsx`, `features/you/ui/OtpForm.tsx`). Sentry events and breadcrumbs scrubbed (`core/telemetry/scrub.ts`; `scrub.test.ts`). The app writes to the phone's log only through `core/log.ts`, which is silent in a release build; lint refuses `console.*` (`log.test.ts`, `eslint.config.js`). Code screens are blurred in the iOS app switcher (`core/auth/hide-code.ts`; `hide-code.test.tsx`; not checked on an iPhone). api logs: Pino redaction, and `errorFields()` never logs error messages (`apps/api/src/core/logger.ts`; `test/integration/redaction.test.ts`). When a session ends, the quiz answers, copies in memory and a statement PDF refused, or picked but not sent, are cleared (`features/forget-user.ts`; `forget-user.test.tsx`, `storage-clear-matrix.test.tsx`, `statements/picked-copies.test.tsx`, `statements/retry-keeps-pdf.test.tsx`), and Home forgets the last visit (`home/sign-out-forgets.test.tsx`). No HTTP cache keeps an answer: every one but `GET /config` says `no-store` (`apps/api/test/unit/no-store.test.ts`). No personal data in any api or job log line, on success or failure (`log-privacy.test.ts`, `log-fields.test.ts`) | Not blocking: check the app-switcher blur and the HTTP cache on an iPhone |

### 2.2 Cryptography

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-CRYPTO-1** The app uses current strong cryptography correctly | Done | App: no own crypto; platform TLS, platform secure storage, SQLCipher (`core/db/index.ts`) and MMKV's AES-256. api: AES-256-GCM with a random 96-bit nonce and a fixed 16-byte tag, header authenticated as associated data; HKDF-SHA-256 per purpose; HMAC-SHA-256 for phone lookups and OTP hashes; OTPs from `randomInt`; refresh tokens of 32 random bytes stored as SHA-256; constant-time compares (`apps/api/src/core/crypto.ts`; `test/unit/crypto.test.ts`). Access tokens, phone lookups and phone encryption are each checked against Web Crypto, a separate implementation (`test/unit/crypto-interop.test.ts`) | Not blocking: access tokens are signed by the api's own HS256 code on standard HMAC (`core/jwt.ts`; `test/unit/jwt.test.ts` covers tampering, `alg: none`, other keys and expiry). Ask the pen tester to review it |
| **MASVS-CRYPTO-2** The app manages keys according to best practice | Partly | App: the database and quiz-draft keys are made on the phone and kept in Keychain/Keystore, this device only (`core/db/key.ts`, `draft-store.ts`; `core/db/key.test.ts`); no keys in app source. api: keys come from Secret Manager; per-purpose keys derived with HKDF; key IDs stored with ciphertexts; previous keys accepted during a rotation (`core/crypto.ts`, `core/jwt.ts`, `core/env.ts`; `phone-key-rotation.test.ts`); Terraform can map the previous signing key (`ws4/jwt-previous-key`) and the previous phone key (`ws4/phone-key-previous`). Phone-key secret versions pinned (`infra/terraform/envs/prod/env.tf`, `envs/staging/env.tf`). The phone encryption key can be rotated: `rekey-phones` re-encrypts every number, with an audit row (`modules/privacy/rekey.ts`; `test/integration/rekey-phones.test.ts`) | 1. **Blocked on the owner:** the phone HMAC key has no re-key job, because erased accounts' numbers are kept only as that HMAC for the fraud check and can't be recomputed ([lane S](../plans/status/lane-S-2026-12-25.md), question 11). 2. No secrets exist yet: GCP isn't bootstrapped. → Owner (GCP project), then WS4 |

### 2.3 Authentication

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-AUTH-1** Secure authentication and authorisation | Done | OTP: 6 digits, 5 minutes, stored as an HMAC, 3 wrong codes lock the number for 15 minutes, limits per number, device and IP (`apps/api/src/modules/auth/otp-service.ts`, `core/policy.ts`; `test/integration/otp.test.ts`). Access token 30 minutes with issuer, audience and key ID (`core/jwt.ts`). Refresh token rotated on every use; a reused token revokes the whole family, also while another refresh or a sign-out is running (`modules/auth/session-service.ts`; `test/integration/sign-in.test.ts`, `token-attacks.test.ts`). Tokens with no algorithm, another one, a wrong key or a wrong time are refused (`token-attacks.test.ts`). Limits hold for one phone or address cycling through many numbers (`otp-abuse.test.ts`), and wrong codes and sends count together whichever route they came in on (`otp-limits-shared.test.ts`). Every request re-reads its session row, user and install, so a revoked session stops at once (`core/auth.ts`; `session-devices.test.ts`, `apps/api/test/integration/session-end-reason.test.ts`). Every route in the OpenAPI specs is tried with no token, as another member and as staff (`test/integration/authz-matrix.test.ts`, `authz.test.ts`), and every write route's rate limit is checked (`rate-limit-routes.test.ts`). App: single-flight refresh, sign-out when the refresh is refused (`apps/mobile/src/core/api/auth-fetch.ts`; `auth-fetch.test.ts`) | Not blocking: the orchestrator's WS3 follow-ups (request timeouts and `request.signal`, sign-out after a refresh) are listed in STATUS. The values marked PROPOSED in `core/policy.ts` await sign-off (Q18). The web deletion page gives every number the same answer, in the same time (`privacy-deletion.test.ts`, `web-delete-hardening.test.ts`) |
| **MASVS-AUTH-2** Local authentication follows platform practice | N/A | No biometric or PIN app lock in V1; "later" in SH §4.4 (security.md §9) | If one is added, it must use the platform APIs |
| **MASVS-AUTH-3** Sensitive operations need extra authentication | Done | api: OTP purposes `export`, `delete` and `phone_change` need a signed-in user; export and delete codes go only to the account's number, phone-change codes only to a new number (`otp-service.ts` `sendOtp`; `otp.test.ts`). App: P-Export, P-Delete and P-PhoneChange each ask for a fresh code (`features/you/ExportScreen.tsx`, `DeleteScreen.tsx`, `PhoneChangeScreen.tsx`, `ui/OtpForm.tsx`; `you.test.tsx`) | — |

### 2.4 Network

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-NETWORK-1** All traffic is secured | Partly | App: the API base URL defaults to `https://api.paisaroll.com` (`core/api/client.ts`). `e2e/sweeps/android-manifest.mjs` fails a manifest with `usesCleartextTraffic` on; only the end-to-end build may set it (`plugins/with-e2e-cleartext.js`, `--e2e`). `e2e/sweeps/ios-info-plist.mjs` fails on ATS turned off or excepted. Both run in the nightlies. iOS store builds allow no local HTTP (`plugins/with-store-ats.js`; `with-store-ats.test.mjs`; row 107, M8). Edge (Terraform): SSL policy `MODERN`, minimum TLS 1.2 (`infra/terraform/modules/lb-armor/main.tf`). Database: private IP only, `ENCRYPTED_ONLY`; the api defaults to `verify-full` (`apps/api/src/core/env.ts`) | **Blocked on two accounts.** 1. The checks have never run on a store build: there is no `eas.json` and no EXPO_TOKEN. → Owner (Expo account), then WS9. 2. The Terraform isn't applied. → Owner (GCP project), then WS4 |
| **MASVS-NETWORK-2** Identity pinning for our own endpoints | Partly | Store builds pin the roots of both CAs that can issue the certificate of `api.paisaroll.com`, in native configuration (`apps/mobile/plugins/with-cert-pinning.js`; `with-cert-pinning.test.mjs`, which reads the pins back from [ADR 0314](../engineering/adr/0314-certificate-pinning-native-config.md); row 107, C15 and M1). A real prebuild writes them for prod and not for staging | **Blocked on store builds and phones.** A right and a wrong pin on Android and on an iPhone, before the first store release. → Owner (Expo account), then WS9 |

### 2.5 Platform

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-PLATFORM-1** IPC is used securely | Done | A `paisaroll://` link, a tapped push or an invite link opens only a listed route, with only listed parameters, rebuilt from the parts that were checked (`core/links/incoming.ts`, `app/+native-intent.ts`; `incoming.test.tsx`). The new routes keep to it: a link can open `share/{kind}` but not choose what the card reads, and a past month takes only a date. The https link route, `/r/{code}`, keeps the code only if it matches the 8-character alphabet, and does nothing else (`app/r/[code].tsx`, `core/auth/referral.ts`; `referral.test.ts`). App Links need verification (`autoVerify`, `app.json`). Exported components in the nightly's merged manifest: `MainActivity`, Firebase's receiver (needs `com.google.android.c2dm.permission.SEND`) and the profile installer (needs `android.permission.DUMP`), so only the system can call the last two (run 51361734396). The nightly fails on a new exported component or a missing guard (`e2e/sweeps/android-manifest.mjs`). The SMS Retriever receiver only accepts broadcasts holding `SmsRetriever.SEND_PERMISSION` | Not blocking: the list of routes a link may not open is **Proposed** (owner question). Check the links on both systems |
| **MASVS-PLATFORM-2** WebViews are used securely | Done | The app shows no WebView: none in `apps/mobile/package.json`, in its source, or as an Expo DOM component (`core/no-webview.test.ts`). Terms, Privacy and the legal pages open in the in-app browser, a system component (`openBrowserAsync` in `app/(auth)/consents.tsx`, `features/you/LegalScreen.tsx`; `you.test.tsx`) | Not blocking: Expo links a WebView module of its own, `@expo/dom-webview`, into both native builds (`expo-modules-autolinking search`, 2026-12-25). It turns on file access and a JavaScript bridge, but nothing in our code opens it. Leaving it out of the build is **Proposed** (owner question) |
| **MASVS-PLATFORM-3** The user interface is used securely | Done | Capture blocked on every screen that shows a code (as STORAGE-2). Share cards send text with no amount (`features/reveal/IdentityShareScreen.tsx`, `share-identity.test.tsx`, `features/bridge/level-up-share.test.tsx`, which refuse a ₹ sign or any digit; `features/insights/ShareScreen.tsx`). Push and SMS text with a rupee amount is rejected (`apps/api/test/unit/notification-rules.test.ts`, G1–G2) | Not blocking: check the app-switcher blur on an iPhone |

### 2.6 Code quality

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-CODE-1** The app requires an up-to-date platform | Done | Minimum API 26, Android 8 (`plugins/with-min-sdk.js`; `with-min-sdk.test.mjs`), and target API 36, both read from the nightly's merged manifest (run 51361734396) and enforced there (`e2e/sweeps/android-manifest.mjs`). iOS minimum set by Expo SDK 58 | — |
| **MASVS-CODE-2** The app can enforce updates | Done | P-SystemGate blocks an app below `/config`'s `minSupportedAppVersion` and links to the store (`apps/mobile/src/core/shell/SystemGate.tsx`, `system-gate.ts`; `system-gate.test.tsx`) | — |
| **MASVS-CODE-3** Only components without known vulnerabilities | Partly | OSV-Scanner on every lockfile, weekly and on lockfile PRs (`.github/workflows/security.yml`, `osv-scanner.toml`); Trivy on images, gitleaks, Semgrep, CodeQL and dependency review (`ci.yml`); pnpm supply-chain settings (ADR 0021) | 1. **Blocked on a decision:** native Android and iOS libraries resolved at build time (Gradle, CocoaPods) aren't covered by the lockfile scans. They exist only during a native build, so the scan belongs in the nightlies. The script is written (`e2e/sweeps/native-libs.mjs`) and its two nightly steps wait on `proposal/native-libs-nightly`; it only reports, and has not yet run on a real build ([lane S](../plans/status/lane-S-2026-12-25.md), question 12). 2. **Blocked on the owner (Q7):** the weekly OSV-Scanner run fails on 13 advisories with no safe fix, none in code the app, the api or the parser uses (§3, gap 11) |
| **MASVS-CODE-4** Untrusted input is validated | Done | api: zod schemas from `packages/contracts` on every route (security.md §8); admin bodies are strict at every level (`test/integration/admin-security.test.ts`, `packages/contracts/test/admin-strict.test.ts`); statement uploads capped at 10 MB (`modules/statements/routes.ts`, `policy.ts`), and a hostile PDF or file name does no harm (`statement-upload-abuse.test.ts`); invite codes normalised (`core/crypto.ts`). App: invite codes held to the 8-character alphabet (`core/auth/referral.ts`); phone and code input cleaned (`core/auth/phone.ts`); OTP taken only as a standalone run of six digits (`modules/sms-retriever/index.ts`; `index.test.ts`). A JSON body over 256 KB is refused before it is read (`test/integration/body-limits.test.ts`), and every string, number and array in a request has a maximum (`packages/contracts/test/limits.test.ts`) | Not blocking: unknown keys in most app request bodies are dropped, not refused (§5, M4) |

### 2.7 Resilience (outside L1)

| Control | Status | Reason |
|---|---|---|
| **MASVS-RESILIENCE-1** Platform integrity | N/A | Outside the L1 profile (security.md §9). Play Integrity and App Attest are used for fraud signals only, never to block sign-in (`test/integration/sign-in.test.ts`, "attestation (never blocks sign-in)"). The root/jailbreak warning (P-RootWarning, plan §8) is a product rule and isn't built: the copy exists, the signal doesn't (ADR 0315, Proposed; ADR 0316 for attestation; row 107, C12) → WS3 |
| **MASVS-RESILIENCE-2** Anti-tampering | N/A | Outside L1 |
| **MASVS-RESILIENCE-3** Anti-static analysis | N/A | Outside L1 |
| **MASVS-RESILIENCE-4** Anti-dynamic analysis | N/A | Outside L1 |

### 2.8 Privacy

| Control | Status | Evidence read | Gap → owner |
|---|---|---|---|
| **MASVS-PRIVACY-1** Access to sensitive data and resources is minimised | Done | No contacts, photos, camera or location libraries in `apps/mobile/package.json`. The merged release manifest and the iOS Info.plist are checked against store-policies §8's list in the nightlies (`e2e/sweeps/android-manifest.mjs`, `ios-info-plist.mjs`); libraries' extras, `AD_ID` included, are removed with `android.blockedPermissions`, which also blocks the SMS and contacts permissions, and `uses-permission-sdk-23` is read too. The connection check reads only whether there is a connection (`core/network/useOnline.ts`) and needs only `ACCESS_NETWORK_STATE`; `ACCESS_WIFI_STATE` is blocked. Voice entry takes typed text only (`features/voice/VoiceTextScreen.tsx`), so the app doesn't ask for the microphone | Not blocking: when the mic is built, it is asked for at the first tap (store-policies §8). → WS8 |
| **MASVS-PRIVACY-2** The app prevents identifying the user | Partly | Pre-sign-up step counters send only the step name and the IST date (`features/quiz/model/funnel.ts`; `funnel.test.ts`). The install ID is app-made and in secure storage (`core/api/device.ts`; `device.test.ts`). PostHog is opt-in, keyed by the user UUID, with banded values (`core/telemetry/analytics.ts`). Sentry drops everything about the user but the UUID (`core/telemetry/scrub.ts`), and no error carries an ID before sign-in: JavaScript errors by the scrubber, native crash reports by an empty user (`core/telemetry/sentry.ts`; `sentry.test.ts`). Phone numbers are encrypted and looked up by HMAC (`core/crypto.ts`; `sign-in.test.ts`) | **Blocked on accounts and a phone.** 1. Confirm the empty user with a real native crash on a phone. → WS9. 2. No Sentry project or DSN. → Owner (row 107, M3). 3. Deleting an account, or withdrawing analytics consent, asks PostHog to delete the member's data (E38: `privacy-erasure-analytics.test.ts`, `privacy-analytics-withdrawal.test.ts`), but there is no PostHog project to try it on. → Owner |
| **MASVS-PRIVACY-3** The app is transparent about data use | Partly | P-Consent shows the itemised notice of consents.md §4.1, the three required ticks (18+ included) and the optional marketing tick, and says who the app is for when 18+ is unticked (`app/(auth)/consents.tsx`, `core/auth/strings/en.ts`). It sends the versions published in `/config`, refreshed on Continue (`core/auth/consents.ts`; `sign-in.test.tsx`). api: every grant is a ledger row, and grants against an old MAJOR version are refused (`modules/consents/consent-service.ts`; `consent-versions.test.ts`), and a row can't be changed later (`consents-append-only.test.ts`) | 1. **Blocked on the owner:** the company name and Grievance Officer are placeholders, and the wording awaits legal review (row 107, M5); the privacy policy page isn't live (W-03). 2. The screen that asks again after a MAJOR notice change (consents.md §5, §8) needs the "What's changed" list in the contract first. → Orchestrator, then WS3. Not needed until the first MAJOR change |
| **MASVS-PRIVACY-4** The user controls their data | Partly | api: export, deletion with the 30-day wait, erasure and consent withdrawal (`test/integration/privacy-export.test.ts`, `privacy-deletion.test.ts`, `privacy-erasure.test.ts`); every table and column is exported and erased, or has a reason (`export-complete.test.ts`, `erasure-complete.test.ts`); withdrawing a consent stops what it covers and nothing else (`domain/consent-matrix.test.ts`). App: P-Privacy lists each consent and withdraws the optional ones; P-Export and P-Delete (`features/you/PrivacyScreen.tsx`, `ExportScreen.tsx`, `DeleteScreen.tsx`; `you.test.tsx`) | 1. **Blocked on the owner (N17):** someone who signs back in during the 30-day wait gets errors, because the "Keep my account" screen isn't built, though the api route is (row 107, M21). Its words and route are proposed. 2. **Blocked on the owner:** the web deletion page (W-01) isn't live (website-setup §5). 3. "What's changed" between notice versions has no contract data. → Orchestrator |

### 2.9 Which control each test proves

Every test a row above names, and the controls it is evidence for. `e2e/sweeps/masvs-tests.mjs` runs in CI with the other sweeps' tests. It fails when a Done row names no test, when a named test isn't one real file, or when this table and the rows disagree. It can't tell whether a test proves what its row says; that is read by a person.

| Test | Controls |
|---|---|
| `apps/api/test/integration/admin-security.test.ts` | CODE-4 |
| `apps/api/test/integration/authz-matrix.test.ts` | AUTH-1 |
| `apps/api/test/integration/authz.test.ts` | AUTH-1 |
| `apps/api/test/integration/body-limits.test.ts` | CODE-4 |
| `apps/api/test/integration/consents-append-only.test.ts` | PRIVACY-3 |
| `apps/api/test/integration/domain/consent-matrix.test.ts` | PRIVACY-4 |
| `apps/api/test/integration/erasure-complete.test.ts` | PRIVACY-4 |
| `apps/api/test/integration/log-privacy.test.ts` | STORAGE-2 |
| `apps/api/test/integration/otp-abuse.test.ts` | AUTH-1 |
| `apps/api/test/integration/otp-limits-shared.test.ts` | AUTH-1 |
| `apps/api/test/integration/otp.test.ts` | AUTH-1, AUTH-3 |
| `apps/api/test/integration/privacy-analytics-withdrawal.test.ts` | PRIVACY-2 |
| `apps/api/test/integration/privacy-deletion.test.ts` | AUTH-1, PRIVACY-4 |
| `apps/api/test/integration/privacy-erasure-analytics.test.ts` | PRIVACY-2 |
| `apps/api/test/integration/privacy-erasure.test.ts` | PRIVACY-4 |
| `apps/api/test/integration/privacy-export.test.ts` | PRIVACY-4 |
| `apps/api/test/integration/rate-limit-routes.test.ts` | AUTH-1 |
| `apps/api/test/integration/redaction.test.ts` | STORAGE-2 |
| `apps/api/test/integration/rekey-phones.test.ts` | CRYPTO-2 |
| `apps/api/test/integration/session-devices.test.ts` | AUTH-1 |
| `apps/api/test/integration/session-end-reason.test.ts` | AUTH-1 |
| `apps/api/test/integration/sign-in.test.ts` | AUTH-1, PRIVACY-2, RESILIENCE-1 |
| `apps/api/test/integration/statement-upload-abuse.test.ts` | CODE-4 |
| `apps/api/test/integration/token-attacks.test.ts` | AUTH-1 |
| `apps/api/test/integration/web-delete-hardening.test.ts` | AUTH-1 |
| `apps/api/test/unit/consent-versions.test.ts` | PRIVACY-3 |
| `apps/api/test/unit/crypto-interop.test.ts` | CRYPTO-1 |
| `apps/api/test/unit/crypto.test.ts` | CRYPTO-1 |
| `apps/api/test/unit/export-complete.test.ts` | PRIVACY-4 |
| `apps/api/test/unit/jwt.test.ts` | CRYPTO-1 |
| `apps/api/test/unit/log-fields.test.ts` | STORAGE-2 |
| `apps/api/test/unit/no-store.test.ts` | STORAGE-2 |
| `apps/api/test/unit/notification-rules.test.ts` | PLATFORM-3 |
| `apps/api/test/unit/phone-key-rotation.test.ts` | CRYPTO-2 |
| `apps/mobile/modules/sms-retriever/index.test.ts` | CODE-4 |
| `apps/mobile/plugins/with-cert-pinning.test.mjs` | NETWORK-2 |
| `apps/mobile/plugins/with-min-sdk.test.mjs` | CODE-1 |
| `apps/mobile/plugins/with-store-ats.test.mjs` | NETWORK-1 |
| `apps/mobile/src/core/api/auth-fetch.test.ts` | AUTH-1 |
| `apps/mobile/src/core/api/device.test.ts` | PRIVACY-2, STORAGE-1 |
| `apps/mobile/src/core/api/token-store.test.ts` | STORAGE-1 |
| `apps/mobile/src/core/auth/capture-blocking.test.tsx` | STORAGE-2 |
| `apps/mobile/src/core/auth/hide-code.test.tsx` | STORAGE-2 |
| `apps/mobile/src/core/auth/referral.test.ts` | PLATFORM-1 |
| `apps/mobile/src/core/auth/sign-in.test.tsx` | PRIVACY-3 |
| `apps/mobile/src/core/db/db.test.ts` | STORAGE-1 |
| `apps/mobile/src/core/db/key.test.ts` | CRYPTO-2, STORAGE-1 |
| `apps/mobile/src/core/links/incoming.test.tsx` | PLATFORM-1 |
| `apps/mobile/src/core/log.test.ts` | STORAGE-2 |
| `apps/mobile/src/core/no-webview.test.ts` | PLATFORM-2 |
| `apps/mobile/src/core/shell/system-gate.test.tsx` | CODE-2 |
| `apps/mobile/src/core/telemetry/scrub.test.ts` | STORAGE-2 |
| `apps/mobile/src/core/telemetry/sentry.test.ts` | PRIVACY-2 |
| `apps/mobile/src/features/bridge/level-up-share.test.tsx` | PLATFORM-3 |
| `apps/mobile/src/features/forget-user.test.tsx` | STORAGE-2 |
| `apps/mobile/src/features/home/pills.test.tsx` | STORAGE-1 |
| `apps/mobile/src/features/home/sign-out-forgets.test.tsx` | STORAGE-2 |
| `apps/mobile/src/features/quiz/model/funnel.test.ts` | PRIVACY-2 |
| `apps/mobile/src/features/reveal/share-identity.test.tsx` | PLATFORM-3 |
| `apps/mobile/src/features/statements/picked-copies.test.tsx` | STORAGE-2 |
| `apps/mobile/src/features/statements/retry-keeps-pdf.test.tsx` | STORAGE-2 |
| `apps/mobile/src/features/storage-clear-matrix.test.tsx` | STORAGE-1, STORAGE-2 |
| `apps/mobile/src/features/you/you.test.tsx` | AUTH-3, PLATFORM-2, PRIVACY-4 |
| `e2e/sweeps/android-manifest.mjs` | CODE-1, NETWORK-1, PLATFORM-1, PRIVACY-1 |
| `e2e/sweeps/ios-info-plist.mjs` | NETWORK-1 |
| `e2e/sweeps/native-libs.mjs` | CODE-3 |
| `packages/contracts/test/admin-strict.test.ts` | CODE-4 |
| `packages/contracts/test/limits.test.ts` | CODE-4 |

## 3. To close before the closed beta

security.md §11 puts this checklist, with evidence, before the closed beta. 17 to 19 were found and closed since draft 3.

| # | Gap | Control | State | What's missing, and who has it |
|---|---|---|---|---|
| 1 | Consent screen rework: itemised notice, 18+ tick and its sentence, version from `/config` | PRIVACY-3 | Partly | Built. Company name, Grievance Officer and legal sign-off: owner |
| 2 | SQLCipher database with its key in Keystore/Keychain | STORAGE-1, CRYPTO-1/2 | Done | `core/db/index.ts`, `core/db/key.ts`, ADR 0306 |
| 3 | Android backup exclusions; install ID in secure storage | STORAGE-2, PRIVACY-2 | Done | `app.json`, `core/api/device.ts`; the nightly fails without the backup rules |
| 4 | Certificate pinning | NETWORK-2 | Partly | Built (ADR 0314). A right and a wrong pin on both platforms, on a store build: WS9. CAA records on `api.` and `admin.`: owner (DNS host, row 107 M2) |
| 5 | Permission allow-list check in CI; `AD_ID` removed | PRIVACY-1 | Done | `app.json`; `e2e/sweeps/android-manifest.mjs`; run 51361734396 lists 10 permissions, all allowed |
| 6 | Sentry with scrubbing, no user ID before sign-in | STORAGE-2, PRIVACY-2 | Partly | Built, native crash reports included. A real crash on a phone: WS9. The DSN: owner |
| 7 | P-SystemGate from `minSupportedAppVersion` | CODE-2 | Done | `core/shell/SystemGate.tsx`, `system-gate.ts` |
| 8 | P-Privacy, P-Export, P-Delete with fresh OTP and capture blocking | AUTH-3, PLATFORM-3, PRIVACY-4 | Done | `features/you`, `core/auth/hide-code.ts`. The app-switcher blur still needs a look on an iPhone |
| 9 | Release build checks: cleartext off, SDK levels, exported components | NETWORK-1, CODE-1, PLATFORM-1 | Partly | Built, and passing on the nightly; iOS store builds drop local HTTP. A run on a store build: owner (Expo account) |
| 10 | A way to scan native dependencies | CODE-3 | Partly | `e2e/sweeps/native-libs.mjs`, reporting only. Left: merge `proposal/native-libs-nightly`, read the first reports, then decide whether a finding fails the build. C and C++ code inside a library isn't seen → Orchestrator, owner |
| 11 | OSV-Scanner fails: weekly on `main` (runs 49377387096 and 50785545796), and on any PR that changes a lockfile | CODE-3 | Open | `hono` 4.13.27 is merged. The other 13 have no safe fix yet and need dated entries in `osv-scanner.toml` (`proposal/dependency-audit`): owner (Q7) |
| 12 | Release builds write to the device log; links open any route | STORAGE-2, PLATFORM-1 | Done | `core/log.ts`, `core/links/incoming.ts` |
| 13 | The web deletion page can show who has an account | AUTH-1 | Done | The `503` was fixed on day four. A code request now takes the same time for every number (`web-delete-hardening.test.ts`); its length is **Proposed** |
| 14 | No request size limit of our own except on statement uploads, though security.md §8 says one per route | CODE-4 | Done | 256 KB for a JSON body, the size offline-sync.md §6 proposes for the largest (`body-limits.test.ts`); field maximums on `proposal/contract-limits` |
| 15 | After a switched-off device is purged at 90 days, its phone counts as new again for referral rewards | Fraud control, not MASVS | Open | A retention decision ([retention.md](../compliance/retention.md) §13, C8): owner |
| 16 | The audit log can be changed by any service that holds the database password | §4 | Partly | Only the purge job's own login can change or delete rows (`ws4/purge-login`, `proposal/purge-login`). The services' login still owns the tables until migrations have their own: [security.md](../engineering/security.md) §8.1, A6. → Owner, WS4 |
| 17 | After sign-out, the next person on the phone could see the last member's data: their quiz answers (salary, rent, age), because a retake puts the saved ones in the draft and P-Quiz opens without signing in; and the name, insights and past months kept in memory, until the server answered | STORAGE-1, STORAGE-2 | Done | `features/forget-user.ts`; `forget-user.test.tsx` |
| 18 | Answers with personal data carry no `Cache-Control`. A browser, or iOS's HTTP cache, may keep them. Read, not checked on an iPhone | STORAGE-2 | Done | `apps/api/src/core/http.ts`; `no-store.test.ts` |
| 19 | A bank statement picked but not sent, or refused, stayed in the app's cache, not encrypted: only an upload deleted its copy | STORAGE-2 | Done | Deleted when the screen closes, when a session ends and at the next launch (`statements/data/picked-copies.ts`; `picked-copies.test.tsx`) |

WS9 re-runs this checklist on the release-candidate build and updates each row with the build number.

## 4. Backend controls in the pen-test scope

Not MASVS controls, but the app depends on them. All are in code or Terraform; the Terraform isn't applied until GCP is bootstrapped (STATUS, WS4 row).

| Control | Evidence |
|---|---|
| Edge: Cloud Armor OWASP rules; 1,200 requests a minute per IP, 30 on the paths that send or check a code (**Proposed** values, Q11) | `infra/terraform/modules/lb-armor/main.tf`, `variables.tf` |
| Test adapters (OTP, SMS, push) refused when `APP_ENV` is `staging` or `prod` | `apps/api/src/core/env.ts` (`providersFor`), `core/sms.ts` |
| Admin behind IAP with roles and an audit log. Every operation needs a role, or the service won't start | `apps/api/src/admin/iap.ts`, `roles.ts`, `audit.ts`; `test/integration/admin-authz.test.ts`. Switched-off staff, expired assertions and members' tokens on every route: `admin-access-end.test.ts` |
| Revealing a member's contact details: 30 an hour per staff member, then `429` | `apps/api/src/core/policy.ts`, `admin/routes.ts`; `test/integration/admin-reveal-limit.test.ts` |
| Console headers (CSP, HSTS, no framing, no referrer); an expired IAP session asks for a reload | `infra/docker/admin-web/nginx.conf`; `apps/admin/test/session-security.test.tsx`; every answer, errors included: `apps/api/test/integration/admin-csp.test.ts` |
| Admin writes: cross-site requests refused; unknown keys refused at every level | `apps/api/src/admin/guards.ts`; `test/integration/admin-security.test.ts` |
| Staff switched off lose access on the next request, and are deleted 3 years later | `apps/api/src/admin/staff.ts`; `modules/privacy/purge.ts`; `test/integration/staff-deactivated-at.test.ts` |
| Retention purges run only in the hourly job. No route reaches them | `apps/api/src/jobs/privacy-requests.ts`; `test/integration/retention-purge.test.ts`, `retention-records.test.ts` |
| A failed export can be retried by support; staff never get the file or its link | `apps/api/src/admin/privacy.ts`; `test/integration/admin-export-wiring.test.ts`. `admin-api` now has the bucket setting and may write to it (row 107, H3; `infra/terraform/envs/*/main.tf`) |
| Logs kept 400 days in India (at least 366 enforced) | `infra/terraform/modules/logging/variables.tf` |
| Database backups and point-in-time recovery | `infra/terraform/modules/cloudsql-postgres/main.tf`; restored on one machine, with phones resyncing, by `infra/scripts/restore-drill.mjs`. The staging drill hasn't been run |
| Every admin write leaves an audit row with no phone number, email or name | `test/integration/admin-privileges.test.ts`, for every write in the admin OpenAPI document |
| Alerts, each with its runbook section | `infra/terraform/modules/monitoring/main.tf`; `e2e/sweeps/alert-runbooks.mjs` |
| Licences of production dependencies | `e2e/sweeps/licences.mjs`; the allowed list is **Proposed** |

## 5. Doc differences found (for the orchestrator)

M1–M3 were fixed in draft 3, M5 and M8 in draft 4, M6 with this one.

| # | Doc says | Code | State |
|---|---|---|---|
| M4 | security.md §8: "strict objects (unknown keys rejected)" on the API | Every admin body is strict. Of the 29 JSON bodies in the app's contract, 3 are strict; the others drop unknown keys, which never reach a handler | Open: make them strict, or say so in the doc. Strict bodies would also refuse a newer app that sends a field an older api doesn't know |
| M5 | auth-sessions §2.5: "at most 3 different numbers" per device | 10 sends a day from one device, to any numbers | Fixed: the code stands (row 107, M25) |
| M6 | auth-sessions §2.5 doesn't list the api's own limits per IP, on code checks and on refresh | `AUTH_LIMITS` in `apps/api/src/core/policy.ts`, marked PROPOSED | Fixed: security.md §8.3 lists every write route's limits |
| M7 | auth-sessions §5 and T6: a revoked session stops "within 60 seconds" | The api reads the session on every request, so it stops at once | Harmless; the doc is looser |
| M8 | auth-sessions §8 and §13: "`staff_users` has no `sub` column yet" | It has one (`packages/db/src/schema/platform.ts`) | Fixed |

## 6. Sources

- [security.md](../engineering/security.md) §1, §3, §5–§11; [auth-sessions.md](../engineering/auth-sessions.md); [observability.md](../engineering/observability.md) §5–§6; [testing.md](../engineering/testing.md) §2.2, §5.
- [store-policies.md](../compliance/store-policies.md) §8, §10; [dpdp.md](../compliance/dpdp.md) D5; [consents.md](../compliance/consents.md) §4.1, §9; [events.md](../product/events.md) §3; [prd-v1.md](../product/prd-v1.md) §3.7, §12.9.
- Code on `ws9/batch-9` at `bb47b12`, and at `8cbda8d` where unchanged since: `apps/mobile` (`app.json`, `package.json`, `plugins`, `src/core`, `src/app`, `src/features/you`, `src/features/quiz/model`, `modules/sms-retriever`), `apps/api` (`src/core`, `src/modules/auth`, `src/modules/consents`, `test/`), `infra/terraform/modules`, `.github/workflows`.
- OWASP: [MASVS](https://mas.owasp.org/MASVS/) v2 control list; [MASTG](https://mas.owasp.org/MASTG/) testing profiles (profile per test *not verified* for this draft).
