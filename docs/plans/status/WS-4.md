# WS-4 status: Infrastructure and CI/CD

_Branch `ws4/infra` · worktree `../paisaroll-ws4` · updated 2026-12-05_

## Milestone

**M1 Terraform: DONE**, merged into `main` as `39e6639`. It's written and statically checked; nothing is applied, per D14.
**M2 Containers and local stack: waiting.** It starts when the orchestrator says the API and admin scaffold is on `main`.
**M3 GitHub Actions: in progress.**
- `infra.yml` and `security.yml` are written and lint clean.
- `ci.yml`, `deploy-services.yml` and `mobile.yml` follow M2.
- CI green on a PR needs the GitHub repo (WS0).

## Done (with evidence)

- **M1.** Terraform: bootstrap, 14 modules, and envs staging and prod. Checks were re-run after this round's changes:
  - fmt clean
  - 17/17 valid
  - tflint clean
  - checkov 85 passed / 0 failed / 9 skipped
- **Ruling applied: `GET /health`, never `/healthz`.** This covers the Cloud Run probe default, the api uptime check, `infra/README.md`, and my requests below. Google's placeholder image answers `/health` with 200 (tested locally), so the first apply's startup probe passes.
- **statement-parser sizing, PROPOSED by WS5.** Concurrency 2 and 2 GiB in both envs.
- **`infra.yml`:**
  - `check.sh all` runs first.
  - On PRs, a read-only plan for staging and prod is posted as one PR comment per env and updated in place.
  - A push to `main` applies to staging.
  - Prod is only reachable through a manual dispatch on `main`, which is the gate on GitHub Free; WIF enforces the same rule.
  - Applies run exactly the saved plan and are never cancelled mid-way.
- **`security.yml`:**
  - Runs weekly, and on PRs that change a lockfile.
  - OSV-Scanner checks `pnpm-lock.yaml` and `uv.lock`.
  - A drift plan runs per env.
- **Shared conventions:**
  - Every job has `timeout-minutes`.
  - Actions are pinned by SHA, and images by digest in `infra/scripts/images.sh`.
  - `permissions: {}` at the top of each workflow, with per-job grants.
  - The GCP jobs are skipped until bootstrap sets `GCP_WIF_PROVIDER`.
- **`infra/scripts/tf.sh`:** runs Terraform in the pinned image and refuses `apply` outside Actions. Tested: the apply guard, the usage check, and `TF_VAR` forwarding (an empty value stays `null`, and a list parses).
- **actionlint has been added to `check.sh`.** A planted bad workflow was caught (shellcheck SC2086 and script injection), so the clean result is real.
- **ADR 0401:** CI conventions, and OSV-Scanner in place of dependency review on Free. ADR 0400 now points at `images.sh`.

## Next

- **M2**, when the scaffold lands:
  - `apps/api/Dockerfile` and `apps/admin/Dockerfile`, built with `turbo prune` and a pnpm store cache mount
  - `infra/docker/compose.yml`, with statement-parser running `read_only: true`
- **M3:**
  - **`ci.yml`:** pnpm lint, typecheck and test through turbo; `format:check`; the parser's `uv run pytest`; WS1's `uv run scripts/xlsx-export/export.py --check`; an OpenAPI diff; Docker builds with a registry layer cache; Trivy; gitleaks.
  - **`deploy-services.yml`:** promotion by digest, a no-traffic revision, a smoke test, then the traffic shift; for prod, a 10% canary first.
  - **`mobile.yml`**
- Reconcile `docs/infra/*` once it reaches `main`.

## Blocked

- M2 and the rest of M3: the scaffold isn't on `main`.
- **CI green on a PR:** there's no GitHub repo yet.
- **The bootstrap apply:** no GCP account or billing yet (D14). It needs the owner's OK.

## Open questions

1. **Q7:** where is paisaroll.com's DNS hosted? DNS stays out of Terraform until it's known; the records are listed in `infra/README.md`.
2. **GitHub plan tier** (orchestrator).
   - Everything is built as if on Free.
   - On Free, CodeQL and dependency review aren't available for a private repo. I'm using OSV-Scanner instead of dependency review (ADR 0401).
   - CodeQL in `ci.yml` needs Team plus Advanced Security, or a public repo.
3. **Admin sign-in (Q12):** a Workspace or Cloud Identity org on paisaroll.com, or personal Gmail? Not decided; both modes work.
4. **PROPOSED values** (Q11; full table in `infra/README.md`):
   - project IDs
   - staging hostnames
   - budgets: ₹40,000 prod, ₹10,000 staging
   - weekly check-in: Sunday 19:00
   - privacy runs: hourly
   - per-IP rate limits
   - statement-parser sizing

## Requests

- **Orchestrator / WS3: a vulnerable `minimatch` blocks `security.yml`.**
  - OSV-Scanner reports `minimatch` 10.2.6, which comes in through `@expo/fingerprint@0.22.0` from the mobile template. It has two Medium advisories:
    - [GHSA-g3hv-75wg-m249](https://osv.dev/GHSA-g3hv-75wg-m249) (DoS via globparts amplification), fixed in 11.0.1
    - [GHSA-c859-jr93-m5j4](https://osv.dev/GHSA-c859-jr93-m5j4) (`escape()` mismatch), fixed in 11.0.8
  - It's a build-time tool and isn't shipped in the app, so the real exposure is low. Even so, `security.yml` fails until it's resolved.
  - Options:
    - bump `@expo/fingerprint` if a newer release uses minimatch 11
    - a root `pnpm.overrides` entry (`"@expo/fingerprint>minimatch": "^11.0.8"`), once its compatibility is checked
    - a time-boxed ignore with a reason in `osv-scanner.toml`

    The root `package.json` and lockfile are yours, so I haven't touched them.
- **WS2.** The contract is accepted as your starting point (orchestrator, 2026-12-05):
  - `GET /health` on every service, on `$PORT`
  - entry files `dist/{server,admin,worker,migrate,jobs}.js`, run with `node`
  - env vars `DB_*`, `DB_POOL_MAX`, `TASKS_*`, `STATEMENT_PARSER_URL`, `IAP_AUDIENCE`, and the secret names in `envs/*/main.tf`
  - OTP under `/auth/otp/`
- **WS5: review of `apps/statement-parser/Dockerfile`.** The basics are good:
  - multi-stage, non-root uid 10001
  - `uv sync --locked --no-dev`, bytecode precompiled
  - an allowlist `.dockerignore`
  - `exec` in `sh -c`, so SIGTERM reaches uvicorn
  - `$PORT` honoured, no access log, `/health` healthcheck

  Please change:
  1. **Add a uv cache mount** (orchestrator ruling):
     ```dockerfile
     RUN --mount=type=cache,target=/root/.cache/uv \
         uv sync --locked --no-dev --no-install-project
     ```
     - `UV_LINK_MODE=copy` is already set, which a cache mount needs.
     - Downloaded wheels then survive layer invalidation, so a network stall only hits a cold cache.
     - **Tested** from a copy, without touching your file:
       - cold: "Prepared 26 packages in 25.59s"
       - layer rebuilt with `--network=none`: "Installed 26 packages in 108ms", step done in 1.1 s
       - The image answers `/health` with 200 under `--read-only`.
     - Note that `docker build --no-cache` also discards cache mounts.
     - In CI, a registry layer cache covers cross-run reuse, and every job has a timeout.
  2. **Pin both base images by digest**, for example `python:3.13.x-slim@sha256:…` and `ghcr.io/astral-sh/uv:0.11.26@sha256:…`, as all WS4 images are (ADR 0401). Both stages must use the same Python image: the venv's interpreter symlink points into the build stage's `/usr/local`.
  3. **Memory headroom at concurrency 2.**
     - `PARSER_MAX_MEMORY_BYTES` defaults to 1 GiB per parse child. That's `RLIMIT_AS`, which counts virtual memory, so actual RSS is lower.
     - Two worst-case parses plus the server can still approach the 2 GiB instance limit. An out-of-memory kill drops both in-flight requests.
     - Pick one: about 768 MiB per child, concurrency 1, or 3 GiB per instance. I'll set the env var or size in Terraform once you choose.

  For information only:
  - Cloud Run has no read-only root filesystem; its writable layer is in memory and counts toward the 2 GiB. Your app writes nothing, so this is fine. Compose will run it with `read_only: true`.
  - Cloud Run ignores Docker `HEALTHCHECK`. Terraform sets startup and liveness probes on `/health` instead, and the `HEALTHCHECK` still helps Compose.
- **WS10.** admin-api is served under `/admin/*` on `admin.`. Accepted (orchestrator, 2026-12-05).
