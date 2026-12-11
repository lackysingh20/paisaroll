# WS-4 status: Infrastructure and CI/CD

_Branch `ws4/infra` · worktree `../paisaroll-ws4` · updated 2026-12-06_

## Milestone

**M1 Terraform: DONE**, merged into `main` as `39e6639`. Nothing is applied, per D14.
**M2 Containers and local stack: DONE.** `docker compose ps` shows every service healthy (evidence below).
**M3 GitHub Actions: in progress.**
- `ci.yml`, `infra.yml` and `security.yml` are written and lint clean, and every check in them was run locally.
- `ci.yml` won't be green on `main` until the requests below are done.
- `deploy-services.yml` and `mobile.yml` aren't started.
- "CI green on a PR" needs the GitHub repo.

## Done (with evidence)

- **M2 images.**
  - **`apps/api/Dockerfile`:** turbo prune, then pnpm install with a store cache mount, then `pnpm --filter @paisaroll/api build`.
    - Runtime: distroless Node 24 (nonroot) with `dist/` only, ENTRYPOINT node. 58 MB.
    - All five entry files work. `jobs.js` with an unknown job name exits 2. The server drains on SIGTERM.
  - **`apps/admin/Dockerfile`:** static build on nginx-unprivileged mainline `alpine-slim`, with `/health`, SPA fallback and security headers. 13 MB.
  - **Trivy:** api 0 and admin-web 0 HIGH or CRITICAL findings with a fix available. All bases are pinned by digest (ADR 0402).
- **M2 Compose** (`infra/docker/compose.yml`), rebuilt from scratch on 2026-12-06:
  ```
  admin-api          Up (healthy)     127.0.0.1:8081->8080/tcp
  admin-web          Up (healthy)     127.0.0.1:8082->8080/tcp
  api                Up (healthy)     127.0.0.1:8080->8080/tcp
  migrate            Exited (0)
  postgres           Up (healthy)     127.0.0.1:54320->5432/tcp
  statement-parser   Up (healthy)     127.0.0.1:8083->8080/tcp
  14 tables; migrations applied: 1
  ```
  `/health` answers `{"status":"ok"}` on 8080 to 8083.
- **`ci.yml`:**
  - prettier
  - turbo lint, typecheck, test and build (PRs: affected packages only)
  - `pnpm db:generate` must leave git clean
  - `export.py --check`
  - parser `pytest`
  - three image builds with a GitHub-cache layer cache, then Trivy
  - gitleaks over the full history
  - Semgrep CE (PRs: new findings only)
  - Every job has a timeout, and every action is SHA-pinned (ADR 0401, 0403).
- **Each check run locally:**

  | Check | Result |
  |---|---|
  | `db:generate` | "No schema changes" |
  | `export.py --check` | "up to date" |
  | parser `pytest` | 172 passed |
  | gitleaks (56 commits) | no leaks |
  | Semgrep on WS4 paths | clean |
  | OSV | no issues |
  | Trivy, api and admin-web | 0 |
  | `check.sh all` | fmt clean, 17/17 valid, tflint clean, checkov 85/0/9, actionlint clean |

- **The orchestrator's answers, applied:**
  - `osv-scanner.toml` at the repo root accepts minimatch (2 advisories) and esbuild 0.18.20 until 2027-03-06, each with its reason.
  - Secret `otp-hmac-key` → `OTP_HMAC_KEY` for the api: generated, write-only.
  - The `statement-parse` queue is removed; the api calls the parser directly.
  - Semgrep ADR 0403; container ADR 0402.
- **Docker Hub's anonymous pull limit stopped local runs twice on 2026-12-06.**
  - Every WS4 tool image and base image now comes from the vendor's registry, or from Google's mirror `mirror.gcr.io` at the same digest (checked).
  - The `# syntax=` line was dropped, because it fetched the Dockerfile frontend from Docker Hub on every build.
- **Semgrep's finding in my Terraform** (Cloud SQL client certificates) is annotated inline as the accepted ADR 0400 exception, CKV_GCP_6.
- **gitleaks false positives:** `DB_PASSWORD = "db-password"` maps an env var to a secret ID. It's allowlisted narrowly, by rule, path and exact value, in `infra/ci/gitleaks.toml`. A planted live-looking key is still caught.
- **2026-12-12: base-image CVEs that failed CI's `image api` and `image statement-parser` jobs** (branch `ws4/image-cves`; the parser part done for WS5).
  - **api:** the runtime `gcr.io/distroless/nodejs24-debian13:nonroot` digest goes from `205ca5a5…` to the tag's current index digest `5fdb66b6…`, which fixes `libc6` CVE-2026-136270. Node in the runtime is now v24.24.0, while the build stage stays on `node:24.23.0-slim`. Bumping the build pin to 24.24.0 would match the runtime; it's the same major, so the bundles run either way.
  - **statement-parser:** both stages are pinned to `mirror.gcr.io/library/python:3.13-slim@sha256:168d3a5d…` (ADR 0402), which settles open question 4. That digest still ships the 9 vulnerable Debian packages, so the runtime stage runs `apt-get upgrade`, as admin-web does with `apk upgrade`. It also uninstalls pip: the 5 Python findings (msgpack, setuptools, urllib3) came from pip's vendored-package SBOM, `pip/_vendor/bom.cdx.json`, not from `uv.lock`.
  - **Evidence** (linux/amd64, CI's Trivy 0.77.0 and flags on the image tarball): api 0, statement-parser 0, both exit 0. Both containers run `--read-only` and turn `healthy`, with `/health` 200, the api as uid 65532 and the parser as uid 10001.

## Next

- `deploy-services.yml`:
  - build once and push by digest to Artifact Registry, with a registry layer cache
  - `migrate` job
  - a no-traffic revision, a smoke test, then the traffic shift
  - for prod, a manual dispatch, 10% canary, then 100%, with rollback to the previous revision
- `mobile.yml`: EAS Build, Submit and Update.
- Reconcile `docs/infra/*` once it reaches `main`.

## Blocked

- **`ci.yml` green on `main`:** needs the requests to the orchestrator, WS2, WS3 and WS5 below.
- **CI green on a PR:** there's no GitHub repo yet.
- **The bootstrap apply:** no GCP account yet (D14). It needs the owner's OK.

## Open questions

1. **Q7:** where is paisaroll.com's DNS hosted?
2. **Admin sign-in (Q12):** a Workspace org, or Gmail?
3. **PROPOSED values (Q11):** listed in `infra/README.md`.
4. **Docker Hub's anonymous limit in CI.** Only WS5's `python` base is still pulled from Docker Hub. If CI ever hits the limit, move it to the mirror (requested below), or add a read-only Docker Hub token as a secret.
5. **OpenAPI breaking-change diff.** It's in the brief's `ci.yml` list but not in the orchestrator's 2026-12-06 list, so I left it out. Do you want it?

## Requests

- **Orchestrator: `pnpm format:check` fails on `main`.** It fails on 9 files:
  - `apps/mobile/assets/expo.icon/icon.json`
  - `apps/mobile/scripts/reset-project.js`
  - `apps/mobile/src/app/explore.tsx`
  - `apps/mobile/src/components/animated-icon.tsx`
  - `apps/mobile/src/components/app-tabs.tsx`
  - `apps/mobile/src/components/app-tabs.web.tsx`
  - `apps/mobile/src/components/ui/collapsible.tsx`
  - `apps/mobile/tsconfig.json`
  - `data/categories/v1/categories.json`

  Run `pnpm format`, or add them to `.prettierignore` if they must stay byte-identical. I haven't touched them.
- **Orchestrator / WS3: `@paisaroll/mobile#lint` fails.** `expo lint` reports that every file is ignored: the ESLint config matches no files.
- **Orchestrator: Semgrep flags `pnpm-workspace.yaml`.** It's missing three pnpm supply-chain settings, each worth adopting:
  - `minimumReleaseAge` (for example 10080, one week)
  - `trustPolicy: no-downgrade`
  - `blockExoticSubdeps: true`

  Each is a root-config decision. Adopt them, or suppress with a reason.
- **WS2: Semgrep flags TLS verification in `apps/api/src/core/env.ts:33`.** It disables server-certificate checks (`rejectUnauthorized: false`). Pick one:
  - Verify against the Cloud SQL server CA. Terraform can pass it as an env var, for example `DB_CA_CERT`, from the instance's `server_ca_cert`; tell me and I'll add it. Keep `checkServerIdentity` off, because the host is a private IP.
  - Keep it, with `// nosemgrep: <rule> — <reason>`.
- **WS5:** the Dockerfile review of 2026-12-05 still stands (cache mount, digest pins, memory headroom). New since then:
  - **Trivy finds 12 HIGH vulnerabilities with fixes available**, all from the base image: Debian `openssl`/`libssl3t64` 3.5.9, `libzstd1`, and the `urllib3` 2.7.0, `msgpack` 1.1.2 and `setuptools` 70.3.0 bundled with the base image's pip. Fix with a fresh pinned `python:3.13-slim` digest plus `apt-get upgrade`, and remove pip and setuptools from the runtime stage, which runs from `.venv`.
  - **Pull the base through `mirror.gcr.io/library/python`** (same digest). Docker Hub's limit failed this image's build here.
  - **Semgrep suggests a uv dependency cooldown** in `pyproject.toml` (`exclude-newer`, or uv's cooldown setting).
- **WS2 (done):** `OTP_HMAC_KEY` (secret `otp-hmac-key`) is wired to the api service in both envs.
- **WS10.** admin-api is under `/admin/*` on `admin.`. admin-web sends `Content-Security-Policy: default-src 'self'` (plus `img-src data:`, `frame-ancestors 'none'`). Tell me if the console needs other origins.
