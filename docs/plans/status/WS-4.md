# WS-4 status: Infrastructure and CI/CD

_Branch `ws4/docker-mirror` · updated 2026-12-16_

The old `ws4/infra` branch and `../paisaroll-ws4` worktree hold pre-rewrite history: never merge or push them. Work continues on `ws4/deploy`, cut from `main` at `f622ab5`.

## Docker Hub off the CI path (2026-12-16, done by the orchestrator)

- **What broke:** on 2026-12-16 Docker Hub refused GitHub's runners ("too many failed login attempts", "incorrect username or password"; our workflows never log in). Two pulls still went to Docker Hub: buildx's BuildKit image (all three image jobs failed at `setup-buildx-action`) and the integration tests' `postgres:17-alpine` (Testcontainers). A rerun failed the same way.
- **Change:** `setup-buildx-action` in `ci.yml` and `deploy-services.yml` now takes BuildKit from `mirror.gcr.io/moby/buildkit:buildx-stable-1`, pinned to the digest docker.io serves for that tag (`sha256:806a47f6…`, checked 2026-12-16). The integration tests and `admin-dev.ts` pull `mirror.gcr.io/library/postgres:17-alpine`. Same rule as ADR 0402 for the Dockerfiles.
- Evidence: the mirror answers 200 for both manifests; actionlint 1.7.12 exit 0; YAML parses; prettier clean; api lint and typecheck pass. Not run here: Testcontainers and buildx need a Docker daemon, which this session lacks, so CI on GitHub is the first real run.

## Nightly Maestro workflow (2026-12-17, done by the orchestrator for WS9)

- **What:** `.github/workflows/e2e-nightly.yml` (ADR 0900). Nightly at 03:10 IST and by hand. One Android job, about 45 minutes: the Compose stack, a release build for x86_64 pointed at the host's api, an API 34 emulator from the runner's SDK (no third-party action), Maestro 2.14.0 (zip SHA-256 pinned: Maestro publishes none), the flows, then the api's and the app's logs. The report, screenshots and emulator log are an artifact for 14 days.
- **Cleartext:** `apps/mobile/plugins/with-e2e-cleartext.js` lets the release build call `http://10.0.2.2:8080`, only when `E2E_CLEARTEXT=1` at prebuild; store builds keep HTTPS only (prebuild checked both ways).
- **Found on the first runs:** `yes | sdkmanager` fails under pipefail; the runner's avdmanager and emulator look for AVDs in different folders. Both fixed.
- **Flow fixes the emulator showed (WS9):** footer buttons and the consent ticks sit below the fold, so flows scroll to them; a link sent while the app is still starting is lost, so flows wait for the first screen; J12 turns airplane mode off in `onFlowComplete`; typing starts with a tap on the field, because `hideKeyboard` presses Back; a clean first launch gets 30 seconds. J7 now rises a level through health cover (the emergency-fund answer can't: once the goal exists the server uses its saved amount, PRD §4.10 rule 9), and J15 changes home bills, which moves the Essentials line. Two buttons had no ID (Update your plan; New goal in the empty Goals list): added test-first.
- **App bug found:** marking a bill paid and adding money to a goal did nothing on a phone. Their idempotency key came from Web Crypto's `crypto.randomUUID`, which Hermes lacks; Jest runs on Node, which has it. Fixed on `ws8/idempotency-key` (expo-crypto).
- **Result, run 50087623932 on eb80754:** 12 of 14 flows pass. Still failing, both app findings rather than flow faults:
  - **J2:** after P-Name a skip-path user lands on Home, not P-Setup (journeys J2 step 3; screens.md P-Name → P-Setup), and P-Setup then goes to Home, not the suggested goal (J2 step 4). The sign-in test expects Home today, so changing it needs the owner's approval.
  - **J12:** the offline spend uploads about 4 seconds after airplane mode goes off (POST /entries 200, then the pull), but its row still says "Waiting to sync" 30 seconds later, in two runs out of two. Needs a look in the outbox (WS8/WS3) with device logs.
- **Job log:** one line per api request (time, method, route, status, outcome code) and, for each failed flow, the ids, text and enabled state on screen at the failing step. Artifacts hold the screenshots.
- **Not yet:** iOS (a macOS runner and a simulator build); the test-clock steps (restart the api with `TEST_CLOCK_OFFSET_DAYS` between two flows); a build cache for the native part (about 14 minutes a run).

## OS patches stuck in the layer cache (2026-12-17, done by the orchestrator)

- **What broke:** main CI on 1c76c82 failed Trivy on `admin-web`: busybox 1.37.0-r32, CVE-2026-38754 (HIGH, fixed in r33). The build log showed `RUN apk upgrade --no-cache` as `CACHED`, so the GitHub Actions layer cache had kept the upgrade from an earlier build and Alpine's fix never landed. `statement-parser`'s `apt-get upgrade` has the same weakness.
- **Fix:** both Dockerfiles declare `ARG OS_PATCH_DAY=unset` before the upgrade, and `ci.yml` and `deploy-services.yml` pass the UTC date. The upgrade layer reruns once a day; the other layers stay cached. Compose builds use the default.
- **Check:** proved only by main CI after the merge (CI doesn't run on branch pushes). actionlint is clean.


**M1 Terraform: DONE** and on `main`. Nothing is applied (D14).
**M2 Containers and local stack: DONE** and on `main`. The Compose stack needs the local keys added in this pass to start again (below).
**M3 GitHub Actions: DONE** and on `main` (merged with `ws4/deploy` at `2dc215c`, in main since `c6f916d`). All five workflows exist: `ci.yml`, `infra.yml`, `security.yml`, `deploy-services.yml`, `mobile.yml`. The deploy and mobile workflows skip until the GCP project and `EXPO_TOKEN` exist (D14).
**M4 Apply and operate: blocked** on the GCP account (D14) and the owner's repo settings (below).

## This pass (2026-12-14), in order

| # | Item | State |
|---|---|---|
| 1 | Public-repo hardening (STATUS.md, review follow-ups, WS4 row) | Done, `a8af64c` |
| 2 | WS2 W1 (DB TLS), W2 (pin phone keys), W3 (exports bucket); WS6 parser URL and `run.invoker`; `notifications-dispatch` and `nudges` schedules; Cloud SQL instance name per environment | Done, `027990f` |
| 3 | `deploy-services.yml` with an in-VPC smoke job; `mobile.yml` | Done, `43ac5d9` |
| 4 | Semgrep recheck: the fake Compose keys matched Semgrep's key patterns, so they were reshaped | Done, `2dc215c` |

**Evidence (orchestrator check, 2026-12-14, on a clean copy of `main` with this branch merged):** `pnpm turbo run lint typecheck test build --force --continue` all tasks passed; `pnpm format:check` clean; Semgrep `p/default` with `--error` on the tracked tree: 0 findings (the only hit was the git-ignored, generated `packages/engine/coverage/prettify.js`, which CI's clean checkout doesn't have). This pass's session stopped at its usage limit before writing this record; the orchestrator wrote it from the commits.

Already on `main` before this pass:
- **gitleaks allowlist** for the `DB_PASSWORD = "db-password"` secret-name mappings (`infra/ci/gitleaks.toml`, narrow: rule, path and exact value).
- **WS6's parser request:** `STATEMENT_PARSER_URL` is the parser's deterministic `https://` Cloud Run URL, and `run-api` holds `roles/run.invoker` on the parser (`invoker_members`).

## Owner decisions (2026-12-14)

- **ADR 0401 revisit:** prod jobs use a protected `production` environment, with the owner as required reviewer (set in repo settings), and prod federation also checks the environment claim. CodeQL and dependency review run on PRs. Semgrep and OSV-Scanner stay.
- **Prod canary:** two dispatches. `deploy` ends at 10% on `api`; `promote` moves it to 100%; `rollback` moves traffic back.
- **`mobile.yml`:** Expo's GitHub action, pinned by SHA. It skips until `EXPO_TOKEN` and `apps/mobile/eas.json` exist. A proposed `eas.json` goes to WS3.
- **Billing account, alert emails, IAP members:** GitHub secrets, not variables, so they're masked in public logs.

## Blocked

- **Bootstrap apply and any repo variable or secret:** no GCP account yet (D14). Both need the owner's OK.
- **The `production` environment:** the owner creates it in repo settings, with the owner as required reviewer.

## Open questions

1. **Q7:** where is paisaroll.com's DNS hosted?
2. **Q12:** admin sign-in: a Workspace org, or Gmail?
3. **Q11:** the PROPOSED values in `infra/README.md`.
4. **Q14:** the Google service-account keys EAS holds for FCM and Play Submit.
5. **OpenAPI breaking-change diff in CI** (handoff: WS4 open question 5).

## Requests

None open from WS4 yet in this pass.
