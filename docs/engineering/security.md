# Security

> Status: v1 spec, Phase 0 (2026-12-05). Owner: orchestrator; WS4 (cloud, CI), WS2 and WS6 (API), WS3 and WS8 (app), WS10 (admin), WS9 (MASVS checklist, pen test coordination).
> Sources: plan §6, §7, §8, §11; SH §18.2; research §4–§6; ADR 0400 and 0401 (WS4); WS4 Terraform (`infra/terraform`, branch `ws4/infra`); `docs/compliance/dpdp.md`. These are engineering controls, not legal advice (plan §8). Items marked **Proposed** go beyond those sources and need sign-off.
> Related: [auth-sessions](auth-sessions.md) (OTP, tokens, devices, admin sign-in, auth threat model) · [observability](observability.md) (logging and redaction) · [incident response](runbooks/incident-response.md).

---

## 1. Baseline

From plan §8 and SH §18.2:

| Area | Control |
|---|---|
| Transport | TLS 1.2+ everywhere; certificate pinning in the app to CA keys with backups |
| Edge | HTTPS load balancer with Cloud Armor (OWASP rules, per-IP rate limits) |
| Secrets | Secret Manager; no service-account keys (Workload Identity Federation for CI) |
| Access | Least-privilege IAM, one service account per workload |
| Data | Private-IP database; encryption at rest; application-level encryption plus HMAC lookup for phone numbers; statement PDFs processed in memory only |
| Logs | No PII, OTP or tokens (Pino redaction) |
| Abuse | Rate limits per phone, IP and device; statement upload 5 a day |
| App | Root/jailbreak warning only; screenshots blocked on OTP screens; SQLCipher database |
| Admin | IAP, role checks, audit log |
| Assurance | Authorisation/IDOR tests on every endpoint; OWASP MASVS L1; Semgrep CE, CodeQL, dependency review, gitleaks, Trivy and OSV-Scanner in CI (ADR 0403, amended 2026-12-14: the repo is public, so CodeQL runs); external pen test before public launch |

## 2. Assets and trust boundaries

| Asset | Where | Why it matters |
|---|---|---|
| Phone numbers, names, emails | `users` (Postgres) | Identity; DPDP personal data |
| Financial answers, entries, plans, goals, bills | Postgres; SQLCipher on the phone | Sensitive financial behaviour |
| Statement PDFs and passwords | Memory of `api` and `statement-parser` only, for one request | Full bank history; never stored (SH §18.2; `statement-parser.md`) |
| Tokens and OTPs | Phone secure storage; hashes in Postgres | Account takeover |
| Signing, HMAC and encryption keys | Secret Manager | Forgery, de-anonymisation |
| Staff access | IAP + `staff_users` | Mass data access |
| Terraform state, CI identities | `paisaroll-ops` | Control of the whole platform |

```
 Untrusted                    | Edge (Google)                | Private (VPC, per env project)
 phone app, browsers,  -------+--> HTTPS LB + Cloud Armor ---+--> api, admin-api (LB-only ingress)
 GitHub runners               |    IAP (admin only)          |      |--> worker, statement-parser (internal only)
                              |                              |      |--> Cloud SQL (private IP, TLS)
 Third parties: MSG91, Meta,  |                              |      |--> Secret Manager (India replicas)
 Expo, Google Play, Apple,  <-+-- Cloud NAT (static IP) -----+------'
 Sentry, PostHog              |
```

## 3. Secrets

**Runtime secrets** are in Secret Manager in each environment project, replicated only to `asia-south1` and `asia-south2` (WS4 `secrets` module). Each secret lists the service accounts that may read it; nothing else can.

| Secret | Written by | Read by | Notes |
|---|---|---|---|
| `db-password` | Terraform, write-only (never in state) | `run-api`, `run-admin-api`, `run-jobs` (not the worker, W-6) | Rotate by bumping `password_version` |
| `db-privacy-password` | Terraform, write-only | `run-privacy` | The `privacy-requests` job's own database login (§8.1, A6). Rotate by bumping `privacy_password_version` |
| `jwt-signing-key` | Terraform, generated | `run-api` | Access-token signing ([auth-sessions §4.1](auth-sessions.md#41-access-token)) |
| `phone-hmac-key` | Terraform, generated | api, admin-api, jobs, `run-privacy` | Phone lookup HMAC (§6) |
| `phone-encryption-key` | Terraform, generated | api, admin-api, jobs, `run-privacy` | Phone encryption (§6) |
| `msg91-auth-key` | Owner, by hand (`UNSET` until then) | `run-api`, `run-jobs`, `run-privacy` | SMS OTP (api); N05, the deletion notice, sent later by the jobs |
| `whatsapp-token` | Owner, by hand | `run-api` | WhatsApp OTP fallback |
| `expo-access-token` | Owner, by hand | `run-jobs` | Expo push with access-token security on (plan §6) |
| `sentry-dsn` | Owner, by hand | api, admin-api, worker, jobs, `run-privacy` | Not the statement parser: it has no Sentry code, and adopting Sentry there is WS5's call, with an ADR |
| `revenuecat-webhook-secret` | Owner, by hand | `run-api` | Inert webhook (plan C5) |
| `otp-hmac-key` | Generated | `run-api` | OTP code hashing ([auth-sessions §2.1](auth-sessions.md#21-rules)); reaches the api as `OTP_HMAC_KEY` (as on `ws4/infra`; lands on `main` with WS4's PR) |

Rules:

1. Generated secrets use Terraform's ephemeral, write-only values, so they never enter Terraform state and the read-only plan account needs no secret access (ADR 0400).
2. Services receive secrets as environment variables mapped from Secret Manager by Cloud Run (WS4 `secret_env`); code never fetches secrets by name at runtime (**Proposed**, keeps IAM the single gate).
3. **Rotation (Proposed):** third-party keys yearly and on any suspicion; `jwt-signing-key` yearly with a dual-key window (two pinned versions as two env vars, since rule 2 rules out runtime fetches; WS2 proposes, [auth-sessions §4](auth-sessions.md#4-tokens)); `db-password` yearly. The phone encryption key has its re-key job (`rekey-phones`, [secret-rotation §6](../infra/runbooks/secret-rotation.md)). The phone HMAC key has none yet: numbers of erased accounts are kept only as that HMAC, for the fraud check, so they can't be recomputed (owner question). Both rotate only after a suspected compromise.
4. **Never in git:** `.env*`, `*.tfvars` with real values, state and keys are gitignored and denied in `.claude/settings.json` (plan §9; `infra/CLAUDE.md`). gitleaks runs in `ci.yml` (plan §7).
5. **GitHub holds identifiers, not keys** ([infra/cicd §8](../infra/cicd.md#8-secrets-and-variables-inventory)). The only GCP-related GitHub secret is `IAP_OAUTH2_CLIENT_SECRET`, needed only in the Gmail admin mode (WS4).
6. **Mobile build credentials** (Android upload key, Apple certificates, FCM and APNs credentials) live in EAS, not in the repo (plan §6). Two of these are Google service-account keys: the FCM v1 credential for push and the Play publishing credential that EAS Submit uses. Both are exceptions to "no service-account keys" that the owner must accept, each scoped to its one permission (open question Q14; [infra/cicd §6](../infra/cicd.md#6-mobileyml)).

## 4. Identity and access (IAM)

**Runtime service accounts** (WS4 `iam` module): one per workload, with only `logging.logWriter` at project level. Everything else is granted on the specific resource.

| Account | Runs | Extra grants |
|---|---|---|
| `run-api` | api | Its secrets; invoke `statement-parser`; read the exports bucket and sign as itself (download links) |
| `run-admin-api` | admin-api | Its secrets; write to the exports bucket (an A-05 export retry) |
| `run-worker` | worker | `sentry-dsn` only |
| `run-admin-web` | admin-web | None (static files) |
| `run-statement-parser` | statement-parser | None |
| `run-jobs` | scheduled jobs and `migrate` | Its secrets |
| `run-privacy` | the `privacy-requests` job | Its secrets; write to the exports bucket. Its database login is the only one that may purge `consents` and `audit_log` |
| `run-smoke` | the deploy smoke test | Invoke the services' `/health`; no project role |
| `scheduler-invoker` | Cloud Scheduler | Run the scheduled jobs |
| `tasks-invoker` | Cloud Tasks OIDC identity | Invoke `worker` |

**Checked against the code (2026-12-24).** These grants had no caller and are gone. Each comes back in the change that adds the code:

| Removed | From | Needed again when |
|---|---|---|
| `monitoring.metricWriter`, `cloudtrace.agent` | Every service and job | The OpenTelemetry exporters land ([observability §3 and §4](observability.md)) |
| `cloudtasks.enqueuer`, and acting as `tasks-invoker` | `run-api`, `run-worker` | A service creates its first Cloud Task; only that service gets them |
| Reading `sentry-dsn` | `run-statement-parser` | WS5 adopts Sentry |
| Acting as `scheduler-invoker` and `tasks-invoker` | `deploy-<env>` | Never: nothing is deployed to run as them |
| `roles/editor`, which Google grants by itself | The default Compute Engine account of each environment project | Never: nothing runs as it (`google_project_default_service_accounts` in the `iam` module) |

`envs/*/tests/least_privilege.tftest.hcl` holds this table as a test, for both environments: project roles, who may act or sign as each account, and that each account can read exactly the secrets its services are given. `modules/iam/tests/basic_roles.tftest.hcl` fails on an owner or editor role in any Terraform file, the bootstrap included.

**CI accounts** live in `paisaroll-ops` and are reached only through GitHub OIDC with Workload Identity Federation; there are no keys (WS4 bootstrap; ADR 0401):

| Account | Who can use it (WIF attribute) | Can do |
|---|---|---|
| `tf-plan` | Any workflow in `lackysingh20/paisaroll`, PRs included | Viewer + security reviewer on all three projects; read state |
| `tf-apply-staging` | Workflows on `main` (`attribute.main`) | Admin roles in staging; its own state prefix |
| `tf-apply-prod` | Manual `workflow_dispatch` on `main` (`attribute.main_dispatch`) | Admin roles in prod; its own state prefix |
| `deploy-staging` | Workflows on `main` | Push images; `run.developer` in staging |
| `deploy-prod` | Manual `workflow_dispatch` on `main` | Pull images; `run.developer` in prod |

**People.** The owner holds organisation or project ownership for break-glass use only; day-to-day changes go through Terraform and CI (`infra/CLAUDE.md`: "no console changes"). **Proposed:** owner access uses a hardware security key, and any break-glass console change is written up in the incident log and back-ported to Terraform the same day (the weekly drift plan will flag it otherwise).

**Audit.** Admin-activity and data-access audit logs are on for every service in all three projects (WS4 bootstrap) ([observability §2.6](observability.md#26-where-logs-live-and-for-how-long)).

## 5. Network and edge

| Control | Setting | Source |
|---|---|---|
| Database | Cloud SQL Postgres 17, private IP only (`ipv4_enabled = false`), `ENCRYPTED_ONLY` TLS. The api verifies the server certificate: `DB_SSL=verify-full` (the default; `require` is refused) with `DB_CA_CERT`, the instance's server CA in PEM, and `DB_SSL_SERVERNAME`, the name the server certificate carries when `DB_HOST` is an IP it doesn't list. `disable` is for local Compose only (`apps/api/src/core/env.ts`) | WS4 `cloudsql-postgres`; ADR 0201 |
| Ingress | `api`, `admin-api`, `admin-web`: load balancer only. `worker`, `statement-parser`: internal only, invoker IAM required | WS4 `envs/*/main.tf` |
| Egress | Direct VPC egress, all traffic through the VPC, Private Google Access, Cloud NAT with a static IP | WS4 `network` |
| Firewall | Deny-all ingress on the VPC | WS4 `network` |
| TLS at the edge | SSL policy `MODERN`, minimum TLS 1.2; Google-managed certificates | WS4 `lb-armor`; SH §18.2 |
| WAF | Cloud Armor preconfigured OWASP rules at sensitivity 1: `sqli`, `xss`, `lfi`, `rfi`, `rce`, `methodenforcement`, `scannerdetection`, `protocolattack`, `sessionfixation` (v33 stable), plus `cve-canary` | WS4 `lb-armor` |
| WAF rollout | Preview (log only) in staging, enforced in prod. False positives are tuned in staging first | WS4 `env.tf` |
| Rate limits | 1,200 requests/60 s per IP overall; 30/60 s per IP on OTP paths; both `deny(429)` (**Proposed** values) | WS4 `lb-armor` |
| Admin | IAP in front of admin-web and admin-api | WS4 `iap`; [auth-sessions §8](auth-sessions.md#8-admin-sign-in-iap) |

**Statement uploads and the WAF.** A PDF body can trigger WAF rules written for text. Statement uploads stay in staging's preview mode long enough to see real false positives before prod enforcement covers them (architecture §4.3).

**Static egress IP (Proposed).** Where a provider supports IP allow-listing for its API keys (for example MSG91), restrict the key to the Cloud NAT address.

## 6. Data protection

**At rest.** Cloud SQL, backups, Secret Manager and logs use Google's default encryption at rest (plan §8). Artifact Registry uses Google-managed keys because images hold no user data (ADR 0400, CKV_GCP_84).

| What | Setting | Held by |
|---|---|---|
| Cloud SQL | Daily backups (30 kept, `asia-south2`), 7 days of point-in-time recovery, no public address, TLS only, deletion protection | `modules/cloudsql-postgres/tests/data_at_rest.tftest.hcl` |
| Data export bucket | Private, uniform access, deleted after 8 days, no versions or soft-deleted copies. Google lets every project viewer read a new bucket's files, which would include the `tf-plan` account; Terraform replaces that grant, so only `run-api` can read | `modules/storage-bucket/tests/private.tftest.hcl` |
| Terraform state bucket | Private, uniform access, versioned | the same file |
| Statement PDFs | No storage: never written to a disk or a bucket ([retention §5](../compliance/retention.md)) | the parser's own tests |

`envs/*/tests/data_at_rest.tftest.hcl` checks that neither environment loosens these.

**Application-level protection for phone numbers** (plan §8; `data-model.md`: `phone_enc` is AES-GCM ciphertext, `phone_hmac` is HMAC-SHA256 under a separate key; a test enforces that phones, OTP codes and refresh tokens are never stored in plain text):

| Purpose | Method (input format, key size and nonce handling **Proposed**) |
|---|---|
| Lookup and uniqueness | `phone_hmac = HMAC-SHA-256(phone-hmac-key, "+91" + 10 digits)`, unique index |
| Display (masked) and SMS sending | `phone_enc = AES-256-GCM(phone-encryption-key, phone)` with a random 96-bit nonce per value; key ID stored with the ciphertext |
| Rate-limit and log keys | `phone_hmac` only |

**Data minimisation.** No PAN, bank statement or credit report at onboarding (SH §4.3); no SMS, contacts or photo-library access (product rule 8); statements never stored, only an audit row (SH §18.2; `statement-parser.md`).

**Voice entries (flag for WS8).** D7 says no AI provider sees voice or text entries. A platform speech recogniser may send audio to the platform vendor's servers unless on-device recognition is requested. **Proposed:** WS8 requests on-device recognition where the platform offers it, documents the behaviour per platform, and the privacy notice says what happens.

**Residency.** Infrastructure, backups, secrets and log buckets are in India (`asia-south1`, `asia-south2`). Processors outside India (Sentry, PostHog EU, Expo, Meta) and the transfer position are covered in `docs/compliance/dpdp.md` §7–8.

**Retention and deletion.** Account deletion runs 30 days after the request and can be cancelled until then (conflict-log 62); export within 72 hours (SH §14.2). The schedule is in `docs/compliance/retention.md` (orchestrator). Backups age out on their own schedule (30 daily backups, 7 days of PITR logs; WS4); a restore must re-apply deletions made after the restore point ([database-restore §6](runbooks/database-restore.md#6-after-any-restore)).

## 7. Mobile hardening

| Control | Android | iOS | Source |
|---|---|---|---|
| TLS pinning | Network security config `<pin-set>` for `api.paisaroll.com` with CA public-key pins and an `expiration` date as a safety valve | `NSPinnedDomains` in `Info.plist` with `NSPinnedCAIdentities` | plan §6, §8; [ADR 0314](adr/0314-certificate-pinning-native-config.md): `apps/mobile/plugins/with-cert-pinning.js`, store builds only. Not yet tried on a phone |
| What is pinned | The SPKI of the CA keys that can issue our certificates, plus backups. Never the leaf: Google-managed certificates rotate | same | plan §8 |
| Local database | expo-sqlite with SQLCipher; key in Keystore | expo-sqlite with SQLCipher; key in Keychain | plan §6; [offline-sync §3](offline-sync.md#3-client-storage) |
| Tokens | expo-secure-store, unlocked-only, this-device-only | same | [auth-sessions §4.2](auth-sessions.md#42-refresh-token) |
| Preferences | MMKV for non-sensitive preferences only; no personal or financial data | same | plan §6; **Proposed** rule |
| Screenshots on OTP screen | `FLAG_SECURE` while the OTP screen is shown | Blocked too: `expo-screen-capture` draws the screen inside a secure text field's layer, which iOS leaves blank in screenshots and recordings (`useHideCode` in `apps/mobile/src/core/auth/hide-code.ts`; WS3 recorded blank captures). It relies on how iOS treats secure fields, not on a public API, so recheck it on each iOS release. The app-switcher snapshot is separate: `core/auth/hide-code.ts` blurs it fully while a code screen is open (conflict-log 107, M9) | plan §8; SH §18.2 |
| Root / jailbreak | Warning only. Signal: Play Integrity device verdict | Warning only. Signal: App Attest failure | SH §18.2; [auth-sessions §3](auth-sessions.md#3-device-attestation) |
| Backups | **Proposed:** exclude the database and secure storage from Android Auto Backup | Keychain items are this-device-only | — |
| Permissions | No SMS, contacts or photo library; documents through the system picker; microphone only for voice entry, asked in context | same | product rule 8 |
| Deep links | Verified App Links (`assetlinks.json`). A `paisaroll://` link, a notification's link or an invite link opens only a route on the list in `apps/mobile/src/core/links/incoming.ts`, with only the parameters listed there, each checked. Any other link is dropped: an open app stays where it is, and a launch opens Home. Not on the list (**Proposed**): sign-in steps, P-Intro, P-Welcome, P-Reveal, P-StmtPattern, P-StmtReview, Storybook | Universal links (`apple-app-site-association`); same list | `infra/README.md`; `docs/infra/website-setup.md` |
| WebViews | None. Legal pages open in the system browser (**Proposed**) | same | — |
| Release builds | Not debuggable; no dev menu; no console logging: the app writes to the phone's log only through `apps/mobile/src/core/log.ts`, which is silent in a release build (a lint rule stops `console.*`) | same | **Proposed** |
| Forced update | `/config` carries a minimum supported version; older builds show an update screen (**Proposed**) | same | MASVS-CODE-2 |

**Pinning risk.** Google-managed certificates can be issued by Google Trust Services (`pki.goog`) or Let's Encrypt (`letsencrypt.org`), and Google may switch between them ([Google-managed certificates](https://docs.cloud.google.com/load-balancing/docs/ssl-certificates/google-managed-certs)). So the app pins the roots of **both** (ADR 0314), which holds with or without a CAA record. A CAA record on `api.` and `admin.` is still worth adding; it must list both CAs. A wrong pin set cuts every installed app off from the api, the update screen included, so check both CAs' root lists twice a year and before each store release. Android's pins stop a year after the build; iPhones have no such end.

## 8. API and admin security

| Control | Rule | Source |
|---|---|---|
| Authentication | Every user endpoint needs a valid access token; the user ID comes only from the token | [auth-sessions](auth-sessions.md) |
| Authorisation | Every query is scoped by the token's user ID; resource IDs in paths are always checked against the owner | plan §8 |
| Input | zod schemas from `packages/contracts`, strict objects (unknown keys rejected). A JSON body over 256 KB is refused before it is read (`400`; `POST /entries` answers `413 batch_too_large`), and a statement upload over 10 MB gets `413` (`body-limits.test.ts`) | plan §6 |
| Output | Responses validated against the OpenAPI schema in tests; the score never leaves the engine (product rule 1) | plan §11 |
| Money | Integer paise, safe-integer checks (research §9) | product rule 4 |
| Rate limits | OTP (auth-sessions §2.5); statement upload 5 a day (SH §18.2), one at a time per member (**Proposed**; `statement-upload-abuse.test.ts`); sync batches ([offline-sync §6](offline-sync.md#6-push-post-entries)); Cloud Armor per IP | SH §18.2; WS4 |
| Idempotency | Sync events and coin-moving calls are idempotent | [offline-sync §4](offline-sync.md#4-identifiers-and-idempotency) |
| Errors | Generic messages with a code; no stack traces or SQL in responses | **Proposed** |
| CORS | `api` serves no browser clients, so no CORS headers, except on the web deletion routes (next row); admin-web calls admin-api on the same origin | **Proposed** |
| Web deletion routes (`/web/*`) | CORS only for `https://paisaroll.com`, and a request with any other `Origin` is refused (`400`) before it counts, saves or sends anything. Bodies must be labelled JSON. No cookies. No answer says whether a number has an account: the code request answers after a fixed second (`WEB_CODE_POLICY`), however long the SMS takes. The headers are admin-api's, below (`web-delete-hardening.test.ts`) | website-setup.md §5; the fixed time is **Proposed** |
| Caching | Every answer from api, admin-api and worker says `Cache-Control: no-store`, so no phone or browser keeps an unencrypted copy of personal data. A route may set its own; only the public `GET /config` does (`apps/api/src/core/http.ts`) | **Proposed** |
| Admin cross-site writes | admin-api answers `403 forbidden` to a `POST`, `PUT` or `PATCH` whose `Sec-Fetch-Site` isn't `same-origin`, or, without it, whose `Origin` names another host; requests with neither header are left to IAP (`apps/api/src/admin/guards.ts`) | **Proposed**; api.md admin request checks |
| Admin web headers | Strict Content Security Policy, `frame-ancestors 'none'`, HSTS, `Referrer-Policy: no-referrer` (`infra/docker/admin-web/nginx.conf`; checked by `apps/admin/test/session-security.test.tsx`, and as nginx serves it, errors included, by `admin-csp.test.ts`). The console as built names no outside address it could load (`apps/admin/test/built-page.test.ts`), and plain HTTP is only redirected to HTTPS (`edge-terraform.test.ts`), so there is no mixed content. admin-api's answers and those of `/web/*` are data, so their policy is `default-src 'none'; frame-ancestors 'none'`, with the same HSTS and referrer rules | **Proposed** |
| Webhooks | RevenueCat webhook checks its authorisation header against `revenuecat-webhook-secret`, is idempotent, and re-fetches the subscriber after each event (plan §6) | plan §6 |
| Statement parsing | Parser is internal, invokable only by `run-api`, isolated in a child process with time and memory limits, no network calls, no files | `statement-parser.md`; WS4 |
| Server-authoritative values | Coins, streaks, referrals never accepted from the client | plan §6 |

### 8.1 Threat model: admin and retention

Read on `ws9/batch-9` at `8cbda8d`; A11 and A12 updated at `bb47b12`, A13 to A15 added at `6201b6f`; A5 and A12 updated, and A16 and A17 added, at `45895b63` with lane S's day-five branches ([list](../plans/status/lane-S-2026-12-26.md)); A18 to A21 added at `3821d704` with its day-six branches. Days 4 to 6 added no route, in either OpenAPI document; the new jobs are A13, A14 and A18. Sign-in threats, a forged IAP header included, are in [auth-sessions §11](auth-sessions.md#11-threat-model). Tests are in `apps/api/test/integration` unless a path is given (`unit/` is `apps/api/test/unit`). "Mitigated, untested" says why no test proves a control.

| # | Threat | Controls | Verified by | Left over |
|---|---|---|---|---|
| A1 | Someone who left keeps using the console | Every request re-reads the `staff_users` row, so switching someone off (A-11) refuses their next request, whatever assertion they hold | `admin-access-end.test.ts`, on every admin route | Their Google account stays on the IAP allow-list until Terraform changes. Do both |
| A2 | A staff member does more than their role allows | Each operation has a lowest role; `minRoleFor` stops the service starting if one has none | `admin-authz.test.ts`, every role on every route; `authz-matrix.test.ts`: a member's token on every admin route | — |
| A3 | A user's app token, an expired assertion or none is used on an admin route | Only IAP's signed header is read, on every `/admin` route. The app's api doesn't serve admin routes at all | `admin-authz.test.ts`, `admin-access-end.test.ts` | — |
| A4 | Another website makes a signed-in staff browser send a write (CSRF) | A write needs `Sec-Fetch-Site: same-origin`, or a matching `Origin` from older browsers; bodies must be JSON | `admin-security.test.ts`; `admin-csp.test.ts`: no answer can be framed | — |
| A5 | An admin locks the others out, or hides who was switched off | Nobody can change their own row; the last active admin can't be removed; the change and its audit row commit together, with who, whom, the old and new state and the reason | `admin-staff.test.ts`, `admin-access-end.test.ts`; `admin-privileges.test.ts`: also with their own ID typed another way, which used to get past both checks | Two admins acting together. The audit log is what shows it |
| A6 | Someone changes or deletes audit rows | No route writes to the audit log directly or deletes from it; only the hourly purge deletes, after 3 years. Only the purge job's own database login can change or delete rows (`ws4/purge-login` and `proposal/purge-login`) | `admin-access-end.test.ts`; `purge-login.test.ts`: the services' login is refused an update and a delete; `unit/privacy-job-terraform.test.ts` | The services' login still owns the tables and may create roles, because migrations run with it, so someone holding its password could give the right back. **Proposed:** a separate login for migrations. The database's own audit (`pgaudit`) records schema and role changes, so that step would show |
| A7 | A user or staff member triggers a purge, or deletes records early | The purges run only in the `privacy-requests` job. No api, admin-api or worker route calls them, and only `scheduler-invoker` and the deploy accounts may run the job (§4) | `admin-access-end.test.ts`: no call by a user or by staff deletes a row that is due. `unit/edge-terraform.test.ts`: only the scheduler may run the job | — |
| A8 | A purge deletes too much, for example a live device or an active member's consents | Each purge checks the state as well as the age: switched off, deleted, or the request's kind | `retention-records.test.ts`, `retention-purge.test.ts`, `staff-deactivated-at.test.ts` | The periods are **Proposed** until counsel signs them off. A deleted row comes back only from a backup (30 days) |
| A9 | Someone waits for a purge so that a phone looks new | Referral rewards check that the phone has had no other account | None: a run on 2026-12-24 showed the gap | **Gap.** 91 days after sign-out the device row is gone, and the same phone, with a passing attestation, earned its inviter a reward ([retention.md](../compliance/retention.md) §13, C8). Until attestation is built, every referral is held for review, which limits it |
| A10 | Support uses a retry to get a user's export | A retry only rebuilds the file for the user. Admin responses carry no object name or link; the link is signed only for the user who asked | `admin-export-wiring.test.ts`, `privacy-export.test.ts` | — |
| A11 | A support account is used to collect phone numbers | Each reveal needs a reason and writes an audit row. At most 30 an hour per staff member, counted before the reveal (conflict-log 107, H2) | `admin-users.test.ts`, `admin-reveal-field.test.ts`, `admin-reveal-limit.test.ts` | 30 an hour is still up to 720 a day. The audit log is what shows a slow collector |
| A12 | A stranger finds out whether a number has an account, through the public web deletion page | The same answer and limits for every number, and a fixed time to answer a code request (**Proposed** length). Requests from any other website are refused | `privacy-deletion.test.ts`, `web-delete-hardening.test.ts` | Someone who holds the phone learns it from the message itself |
| A13 | Someone uses the first-admin job to make themselves an admin | It refuses once an active admin exists, and the last active admin can't be removed (A5), so it works once per environment. It isn't a route. It needs a run of the `migrate` job with other settings, which only the deploy account's role allows (§4). It writes an audit row | `admin-bootstrap.test.ts` | Until the first run, whoever can deploy can choose the admin. The email is typed into the run's settings, so Google Cloud keeps it in the run's record. **Mitigated, untested:** who may run the `migrate` job is Google Cloud's role setting, read in Terraform |
| A14 | Analytics stay at PostHog after an account is deleted or the consent withdrawn | Erasure asks PostHog to delete the person, events and recordings first. If that fails, nothing is erased and the next hourly run tries again. The same job handles withdrawals, once each, and retries failures | `privacy-erasure-analytics.test.ts`, `privacy-analytics-withdrawal.test.ts` | Someone who withdraws and agrees again before the next hourly run keeps their earlier data there. Not tried on a real PostHog project |
| A15 | Consent history is changed or deleted, so consent can't be proved | A database trigger refuses updates always, and deletes except by the purge role (migration `0007`), and only the purge job's login may switch to that role (`proposal/purge-login`) | `consents-append-only.test.ts`, `purge-login.test.ts` | As A6: the services' login owns the table, so someone holding its password could drop the trigger |
| A16 | A database restore brings back what was erased, a consent that was withdrawn, or a session that was signed out | Accounts still waiting to be erased are erased again by the hourly job. The api's log names accounts whose deletion was asked for after the restore point ([database-restore §6](runbooks/database-restore.md#6-after-any-restore)) | `infra/scripts/restore-drill.mjs`, run by hand on one machine: erased again, and the lost request found in the log | **Gap.** Consents withdrawn and sessions ended after the restore point are lost, and the consent log entry doesn't say whose. No script makes a lost deletion request again. The staging drill hasn't been run |
| A17 | An attack or outage goes unseen, or nobody knows what to do about the alert | Every alert links to the runbook section that names it | `e2e/sweeps/alert-runbooks.test.mjs` | Alerts go to email only, and nobody is named on call ([observability §7](observability.md#7-alerts-and-routing)) |
| A18 | The phone re-key job (`rekey-phones`) loses numbers, prints them, or leaves some readable with a leaked key | It writes only what it could read, leaves the rest as it was, counts them and exits 1. It logs and audits counts, never a number. It is safe to run again. It isn't a route | `rekey-phones.test.ts`; every step in order in `apps/api/scripts/secret-rotation-drill.mjs` | Backups taken before the run still hold numbers under the old key, for 30 days. **Mitigated, untested:** who may run a job is Google Cloud's role setting |
| A19 | A harmful PDF, or many at once, is uploaded to take the service down or run something | 10 MB and 5 a day per member, one at a time (**Proposed**). Fakes, bombs and huge page counts are refused with the documented error. The parser runs each file in a child process with time and memory limits, never runs a script or opens an attachment, and keeps nothing. The file's name is never used as a path | `statement-upload-abuse.test.ts`, `body-limits.test.ts`; `statement-parser.md` for the parser's own | One at a time is counted per api instance, so two instances could each take one |
| A20 | A Google account or service account can do more than its work needs | Each account has only the roles its code calls. No basic role (owner, editor), and the project's default Compute account loses Editor. Only run-api can read data exports, so the account that plans pull requests can't | `modules/iam/tests/basic_roles.tftest.hcl`, `envs/*/tests/least_privilege.tftest.hcl`, `envs/*/tests/data_at_rest.tftest.hcl` | Nothing is applied yet: these read the plan, not Google Cloud. The planning account still has `roles/viewer`, which plans need |
| A21 | A secret leaks | What each one allows, how to rotate it and how to tell it worked: `docs/infra/runbooks/secret-leak.md` | `apps/api/scripts/secret-rotation-drill.mjs`: the JWT keys, the code key, the phone key and the database password, with dry runs for MSG91's key and the RevenueCat secret, on one machine | **Gap.** The phone lookup key can't be rotated (ADR 0201), and there is no way to end everyone's sessions at once. MSG91's key was drilled against a stand-in only, and Google Cloud's own steps haven't been run |
| A22 | A member is paid for inviting themselves, or for more than 5 friends a month | The friend's number and phone must both be new; every payment takes the inviter's lock, so the 5 hold however many friends or staff approvals arrive at once | `domain/referrals.test.ts`, `domain/referral-rules.test.ts`, `domain/referral-fraud.test.ts` | **Gap.** A number the inviter gave up by changing number counts as new ([retention.md](../compliance/retention.md) §13, C11). It needs a second phone that passes attestation, and pays 100 coins, at most 5 times a month |

### 8.2 Threat model: batch 9's new screens

Read on `ws9/batch-9` at `bb47b12`, S4 again at `f02ed9c`; S9 and S10 added at `45895b63` with lane S's day-five branches. Tests are in `apps/mobile/src` unless a path is given.

| # | Threat | Controls | Verified by | Left over |
|---|---|---|---|---|
| S1 | A shared card or its text gives away money or a score (Share on P-Reveal, P-LevelUp and P-MonthlyRead) | The card has the identity, its tagline, the next level's name and the disclaimer, and nothing else. It goes out as text, so there is no image file or photo access | `features/reveal/share-identity.test.tsx`, `features/bridge/level-up-share.test.tsx`: no ₹ and no digit | — |
| S2 | A link makes the app share something, or picks what the card reads | A link can open the card, but `from` isn't on the list, so it is dropped. Nothing is sent until the user taps Share and picks where | `core/links/incoming.test.tsx`: unlisted parameters are left behind | — |
| S3 | The quiz pre-fill shows one member's answers to another person | Answers are fetched only when signed in, for the token's own user. Signed out, nothing is fetched. Sign-out and a session's end clear the quiz draft | `features/quiz/prefill.test.tsx`, `features/forget-user.test.tsx` | — |
| S4 | A past month shows another member's figures | Every read is scoped by the token's user. The month's own category map, sent with its entries, is read the same way. A month before tracking started is `404`, a bad date `400` | `apps/api/test/integration/domain/insights.test.ts`, `insights-summary.test.ts`; `authz-matrix.test.ts`: another member's token gets none of their figures on any route | — |
| S5 | A past month, Insights or P-You shows the last user's figures to the next one on the same phone | The local database is one encrypted file per user. Copies in memory are cleared at sign-out and when a session ends | `core/db/db.test.ts`, `features/forget-user.test.tsx` | — |
| S6 | "Read-only" on a past month is only the screen, and a changed app edits a closed month | The api refuses a change to a cycle closed more than 7 days ago (`cycle_closed`), and an entry date in the future | `apps/api/test/integration/domain/sync.test.ts` ("takes the cycle that just closed for 7 days after its close, and nothing older"); bills and deposits in `domain/bills.test.ts`, `domain/goals.test.ts` | Within 7 days it is allowed on purpose, for phones that were offline |
| S7 | Someone who opens the phone reads the coins and streak kept for offline | They are in the user's encrypted database, and go with it at sign-out | `features/home/pills.test.tsx`; `core/outbox/OutboxProvider.test.tsx` | — |
| S8 | A phone's or browser's HTTP cache keeps a copy of an answer, such as a month's income | Every answer but `GET /config` says `Cache-Control: no-store` | `apps/api/test/unit/no-store.test.ts` | — |
| S9 | A bank statement stays on the phone, unencrypted, after it was refused | It is kept only while its screen is open, so a mistyped password can be put right (owner, question 18). It goes once it is read, when the screen closes, when a session ends and at the next launch | `features/statements/retry-keeps-pdf.test.tsx`, `features/statements/picked-copies.test.tsx`, `features/storage-clear-matrix.test.tsx` | An app killed with the screen open keeps the copy until it next starts. It is in the app's own cache, which other apps can't read |
| S10 | The next person on the phone sees the last member's coins and streak in Home's "since yesterday" line | The last visit is forgotten whenever a session ends (owner, question 17) | `features/home/sign-out-forgets.test.tsx` | — |

### 8.3 Rate limits by write route

`rate-limit-routes.test.ts` holds the whole table: a new write route in either OpenAPI spec fails it until someone gives it a limit or says it has none. For each counted route it checks that the last allowed request passes and the next gets `429 rate_limited` with `Retry-After`. The per-number OTP rules are in `otp.test.ts` and `otp-limits-shared.test.ts`.

| Route | Limit | Status |
|---|---|---|
| `POST /auth/otp/send` | 10 an IST day per device; 60 an hour per IP; and 3 per 10 minutes and 5 a day per number | Number: SH-BRD §4.2. Others **Proposed** |
| `POST /web/privacy/delete/otp` | The same per-number and per-IP limits, shared with sign-in | As above |
| `POST /auth/otp/verify` | 10 per 10 minutes per device; 100 per 10 minutes per IP; 3 wrong codes lock the number | Lock: SH-BRD §4.2. Others **Proposed** |
| `POST /web/privacy/delete` | 100 per 10 minutes per IP, shared with verify; the same lock | As above |
| `POST /me/phone`, `POST /privacy/export`, `POST /privacy/delete` | A one-time code each time, under the same lock and send limits | SH-BRD §4.2 |
| `POST /auth/refresh` | 20 per 10 minutes per device; 600 per 10 minutes per IP | **Proposed** |
| `POST /metrics/funnel` | 300 per 10 minutes per IP | **Proposed** |
| `POST /entries` | 60 a minute per member | **Proposed** |
| `POST /statements` | 5 an IST day per member, and one at a time (**Proposed**, per instance) | SH §18.2 |
| `POST /admin/users/{id}/reveal` | 30 an hour per staff member | Owner, conflict log 107 H2 |
| Every other write route | None of its own; Cloud Armor's 1,200 a minute per IP | Member routes: owner question. Admin routes: owner, conflict log 107 H2 |

## 9. OWASP MASVS mapping

Plan §8 sets "OWASP MASVS L1". MASVS v2 no longer contains levels; the OWASP MAS project now expresses L1, L2 and R as testing profiles in the MASTG. We target the **L1 profile** and add the privacy controls. WS9 keeps the evidence checklist in `docs/qa/`.

| MASVS v2 control | How PaisaRoll meets it |
|---|---|
| MASVS-STORAGE-1 (stores sensitive data securely) | SQLCipher database; tokens in Keychain/Keystore; nothing sensitive in MMKV (§7) |
| MASVS-STORAGE-2 (prevents leakage) | No console logs in release; Sentry scrubbing; `FLAG_SECURE` on OTP; backup exclusions (§7; observability §5) |
| MASVS-CRYPTO-1 (strong, current crypto) | Platform TLS; SQLCipher; AES-256-GCM and HMAC-SHA-256 on the server; no home-made crypto |
| MASVS-CRYPTO-2 (key management) | Keys in Keystore/Keychain and Secret Manager; never in code |
| MASVS-AUTH-1 (secure auth protocols) | OTP, 30-minute JWT, rotated refresh with reuse detection ([auth-sessions](auth-sessions.md)) |
| MASVS-AUTH-2 (local auth) | Optional biometric app lock is "later" (SH §4.4); if built, it uses platform APIs |
| MASVS-AUTH-3 (extra auth for sensitive operations) | Fresh OTP for phone change, export, delete ([auth-sessions §7](auth-sessions.md#7-logout-revocation-and-fresh-otp-actions)) |
| MASVS-NETWORK-1 (secure traffic) | TLS 1.2+; no cleartext (platform defaults kept on) |
| MASVS-NETWORK-2 (identity pinning) | CA key pinning with backups (§7) |
| MASVS-PLATFORM-1 (IPC) | Only verified deep links; parameters validated |
| MASVS-PLATFORM-2 (WebViews) | No WebViews |
| MASVS-PLATFORM-3 (secure UI) | OTP screen protection; amounts never in push text (`docs/product/notifications.md` G1–G2) |
| MASVS-CODE-1 (current platform) | Android 8+ (API 26+) (SH §18.3), set by `apps/mobile/plugins/with-min-sdk.js`; iOS minimum set by Expo SDK 58. `e2e/sweeps/android-manifest.mjs` checks the built Android app: minimum and target SDK, cleartext, exported components and backup rules |
| MASVS-CODE-2 (update enforcement) | Minimum-version check from `/config` (§7, **Proposed**) |
| MASVS-CODE-3 (no vulnerable components) | OSV-Scanner on lockfiles; Trivy on images (§10) |
| MASVS-CODE-4 (validates input) | zod on every API input; deep-link validation; the text parser is pure and fuzzed with fast-check |
| MASVS-RESILIENCE-1..4 | Outside the L1 profile. Attestation (§7) is used for fraud, not as anti-tamper |
| MASVS-PRIVACY-1 (minimises access) | No SMS, contacts or photos; microphone in context only |
| MASVS-PRIVACY-2 (prevents identification) | PostHog without PII, amounts banded, replay off (plan §6) |
| MASVS-PRIVACY-3 (transparency) | Standalone notice and consent ledger (`docs/compliance/consents.md`) |
| MASVS-PRIVACY-4 (user control) | Consent withdrawal, export, deletion in the app (SH §14.2) |

## 10. Supply chain and scanning

| Check | Where | Status |
|---|---|---|
| Lockfiles committed; frozen installs in CI | `pnpm-lock.yaml`, `uv.lock` | In place |
| New dependency needs a one-line ADR | CLAUDE.md §7 | In place |
| Known vulnerabilities in lockfiles | OSV-Scanner v2.7.1, weekly and on PRs that change a lockfile; fails on any finding; accepted findings listed with a reason in `osv-scanner.toml` | `security.yml` (ADR 0401) |
| Secrets in commits | gitleaks | `ci.yml` (ADR 0403) |
| Container images | Trivy in `ci.yml` (an accepted finding goes in the image's `.trivyignore.yaml` with an expiry date and the owner's approval); Artifact Registry vulnerability scanning on push | `ci.yml` (ADR 0403); WS4 `artifact-registry` |
| Terraform misconfiguration | Checkov and TFLint | `infra.yml` (ADR 0400) |
| Workflow lint | actionlint with shellcheck | `check.sh actionlint` (ADR 0401) |
| Pinning | Actions by commit SHA; tool images by digest; base images pinned | ADR 0401 |
| Static code analysis | Semgrep CE (registry rules `p/default`) and CodeQL (TypeScript/JavaScript, Python and the workflows) on every PR and push to `main`. CodeQL runs because the repo is public, which closes the cross-file dataflow gap of the owner's 2026-12-06 ruling (ADR 0403, amended 2026-12-14; ADR 0401 revision) | `ci.yml` |
| Dependency updates | Plan §7 lists Renovate; ADR 0401 makes pin bumps manual. **Open point** for the orchestrator | — |

## 11. Reviews, pen test and drills

| Activity | When | Owner |
|---|---|---|
| Security review of PRs that touch auth, crypto, IAM, network or admin | Every such PR | Orchestrator |
| Dark-patterns checklist | Every UI PR (plan §8) | PR author |
| MASVS L1 checklist with evidence | Before closed beta | WS9 |
| External pen test (API, admin, Android and iOS apps, cloud configuration) and retest of findings | Before public launch (plan §8, §11) | Owner (vendor), WS9 |
| Incident tabletop drill | Before beta (`docs/compliance/dpdp.md` §10) | Incident lead |
| Database restore drill | Before beta, then quarterly (**Proposed**) ([database-restore](runbooks/database-restore.md)) | WS4 |
| Rollback drill | Before beta (plan §11) ([deploy-and-rollback](runbooks/deploy-and-rollback.md)) | WS4 |

## 12. Incidents

Security incidents follow [incident-response](runbooks/incident-response.md): CERT-In report within 6 hours; DPDP notice to affected users without delay and a detailed report to the Board within 72 hours (plan §8; `docs/compliance/dpdp.md` §10).

## 13. Open points

| Point | Owner |
|---|---|
| Renovate (plan §7) vs manual pin bumps (ADR 0401) | Orchestrator, WS4 |
| The two EAS-held service-account keys (§3 rule 6; Q14) | Owner |
| EAS Submit's Play service-account key vs "no service-account keys" (§3) | Owner |
| CAA record and pin set (§7) | Owner (DNS, Q7), WS3 |
| A separate database login for migrations, so the services' login doesn't own the tables (§8.1, A6 and A15) | Owner, WS4 |
| On-device speech recognition (§6) | WS8 |
| Admin-activity audit logs stay in the global `_Required` bucket unless an organisation sets India as the default storage location ([observability §2.6](observability.md#26-where-logs-live-and-for-how-long)) | Owner (Q12) |

## 14. Sources

- Master plan §2.3, §6, §7, §8, §9, §11; SH §4.3, §4.4, §14.2, §18.2, §18.3; `docs/compliance/dpdp.md`, `docs/compliance/consents.md`, `docs/product/notifications.md`; `docs/engineering/statement-parser.md`.
- WS4: `infra/README.md`, `infra/CLAUDE.md`, ADR 0400, ADR 0401, `infra/terraform/**` (branch `ws4/infra`).
- Google Cloud: [Google-managed SSL certificates](https://docs.cloud.google.com/load-balancing/docs/ssl-certificates/google-managed-certs); [Cloud Run private networking](https://docs.cloud.google.com/run/docs/securing/private-networking).
- GitHub: [About GitHub Advanced Security](https://docs.github.com/en/get-started/learning-about-github/about-github-advanced-security).
- OWASP: [MASVS](https://mas.owasp.org/MASVS/) and [MASTG](https://mas.owasp.org/MASTG/).
