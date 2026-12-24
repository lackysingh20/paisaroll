# Security launch checklist

> **Status:** draft 1, 2026-12-24 · Owner: lane S for the text, the "Who" column for each item. Technical items only: contracts, legal text and store forms are in the [release checklist](../qa/release-checklist.md). Nothing here has been done on Google Cloud, a store build or a phone yet, so every box is open.

Tick an item only with its evidence: the command's output or the run's link, taken on the release commit. "Clean" means exit code 0.

## 1. Code, on the release commit

| ✓ | Item | How to verify |
|---|---|---|
| ☐ | Every CI job is green, on the exact commit that ships | The `ci` run: node, python, images, secrets, semgrep, codeql, dependency-review |
| ☐ | No known vulnerability without a decision | The latest `security` run's `dependencies` job. Each advisory it lists has a reasoned entry in `osv-scanner.toml` |
| ☐ | Every route refuses the wrong caller | `pnpm --filter @paisaroll/api test -- authz-matrix admin-authz admin-privileges` |
| ☐ | Every write route has a limit, or a stated reason for none | `pnpm --filter @paisaroll/api test -- rate-limit-routes` |
| ☐ | The built services log no hidden field | `pnpm --filter @paisaroll/api build` prints "no hidden field is written" for server, admin, worker and jobs |
| ☐ | The built app sends Sentry no hidden field | `pnpm --filter @paisaroll/mobile build` prints "none in what is sent" |
| ☐ | Secrets can be rotated | `pnpm --filter @paisaroll/api build`, then `node apps/api/scripts/secret-rotation-drill.mjs` ends with "Every check passed" (Docker must be running) |

## 2. Google Cloud, after the first apply

| ✓ | Item | How to verify | Who |
|---|---|---|---|
| ☐ | The Terraform checks pass | `infra/scripts/check.sh` is clean | WS4 |
| ☐ | What runs is what is written | The `security` run's `drift` job reports no change, for staging and prod | WS4 |
| ☐ | No basic roles | In each project's IAM page, nobody has Editor, and only the project owner's own account has Owner, and the default Compute account has neither. Terraform can't see grants made by hand | Owner, WS4 |
| ☐ | Backups and point-in-time recovery work | The restore drill in [database-restore](runbooks/database-restore.md) §7, on staging, with its time written down | WS4 |
| ☐ | The exports bucket is private | Opening an object's plain URL answers 403. A signed link works, and stops after its time | WS4 |
| ☐ | Exports are deleted on time | The bucket's lifecycle page shows the delete rule, and a test export is gone after it | WS4 |
| ☐ | The database has no public address | The Cloud SQL instance page shows a private IP only | WS4 |
| ☐ | The admin console needs IAP, by every way in | Signed out, `https://admin.paisaroll.com` asks for a Google sign-in. The Cloud Run URLs of admin-web and admin-api answer 403 or 404 | WS4 |
| ☐ | The first admin is the right person | The `bootstrap-admin` run logs "first admin added"; a second run logs "first admin not added". The console's staff page lists exactly who it should | Owner |
| ☐ | Edge limits work | On staging, more code requests a minute from one address than the edge rule allows get 429 | WS4 |
| ☐ | TLS is right | An outside TLS test of `api.` and `admin.` shows 1.2 and 1.3 only, and a certificate from Google Trust Services or Let's Encrypt | WS4 |
| ☐ | Alerts reach a person | Force one job failure on staging. The email arrives, and its link opens the right runbook section | WS4 |
| ☐ | Logs hold no personal data | After a full journey on staging, search the logs for the test number's 10 digits, the member's name and the code: no result | WS4, WS9 |

## 3. The app, on store builds and phones

| ✓ | Item | How to verify | Who |
|---|---|---|---|
| ☐ | Android's build settings are right | `node e2e/sweeps/android-manifest.mjs <merged AndroidManifest.xml>`, without `--e2e`, is clean | WS9 |
| ☐ | The iPhone build's settings are right | `node e2e/sweeps/ios-info-plist.mjs <Info.plist as XML> --store` is clean | WS9 |
| ☐ | Certificate pinning works, and doesn't lock people out | On both platforms: with the right pins the app signs in; in a build with every pin changed, each call fails and the app shows its normal "can't connect" state ([ADR 0314](adr/0314-certificate-pinning-native-config.md)) | WS3, WS9 |
| ☐ | The pins are current | Each root on pki.goog and letsencrypt.org gives the pin in `apps/mobile/plugins/with-cert-pinning.js`, and neither CA has announced a root that isn't there. Before **every** store release | WS3 |
| ☐ | A native crash carries no personal data | Crash a test build before and after sign-in, then read both in Sentry: no user before, only the internal ID after | WS9 |
| ☐ | Codes don't show in screenshots or the app switcher | Try both on P-OTP, on an Android phone and an iPhone | WS9 |
| ☐ | Nothing readable is left on the phone | After sign-out on a rooted test phone, the app's folder has no name, number or amount in plain text | WS9 |

## 4. Providers and the website

| ✓ | Item | How to verify | Who |
|---|---|---|---|
| ☐ | No test adapter runs in production | `pnpm --filter @paisaroll/api test -- production-settings`, and the api starts in prod with the real settings | WS2, WS4 |
| ☐ | A forged subscription event is refused | A `POST` to the RevenueCat webhook without the secret gets 401; RevenueCat's own test event is accepted | WS2 |
| ☐ | Sentry's own settings are on | In the project: server-side scrubbing on, IP addresses not stored | Owner |
| ☐ | The web deletion page sends its headers | `curl -sI https://paisaroll.com/delete-account` shows the headers in [website-setup](../infra/website-setup.md) §8 | Website owner |
| ☐ | The web deletion page gives nobody away | A number with an account and one without give the same words, in the same time | WS9 |
| ☐ | CAA records allow only the two CAs we pin | `dig CAA api.paisaroll.com` and `dig CAA admin.paisaroll.com` list `pki.goog` and `letsencrypt.org`, nothing else | Owner (DNS) |

## 5. Known gaps to accept or close

Each needs an owner's decision before launch, because no check above closes it.

| Gap | Where |
|---|---|
| Phone attestation isn't built, so every referral is held for review | [security §8.1](security.md#81-threat-model-admin-and-retention), A9 |
| The services' database login owns the tables, so it could undo the audit log's protection | [security §13](security.md#13-open-points) |
| The phone lookup key can't be rotated | ADR 0201 |
| Everyone's sessions can't be ended at once, only one member's | [security §8.1](security.md#81-threat-model-admin-and-retention), A21 |
| The code-surge alert is built and switched off until it has a number | [auth-sessions §11](auth-sessions.md#11-threat-model), T1 |
| Nobody is named on call, and alerts go to email only | [observability §7](observability.md#7-alerts-and-routing) |
| The outside penetration test hasn't been done | [security §11](security.md#11-reviews-pen-test-and-drills) |
