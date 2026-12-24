# Every documented command, run

_Lane R, 25 December 2026 (IST), on `ws9/batch-9`: most at `7e273867`, the first set-up at `2bd02cf8`. Each command in a README or in `docs/engineering`, run as written on a 4-core Linux cloud computer. Findings only: no other page was changed. The first set-up and the gate are in `onboarding-findings.md` (branch `docs/onboarding-findings`)._

## Fail, or don't do what the page says

| # | Command | Where | What happens | What works |
|---|---|---|---|---|
| 1 | `pnpm --filter @paisaroll/engine test -- allocation` "one package, one pattern" | CLAUDE.md §10, testing.md §7 | **The pattern is ignored.** pnpm passes the `--` on, and vitest then takes no pattern: all 35 files run. Without the `--` the 3 right files run, but the command still fails, because the engine's coverage limits need every file | `pnpm --filter @paisaroll/engine exec vitest run allocation` |
| 2 | `pnpm --filter @paisaroll/api test -- authz-matrix admin-authz admin-privileges`, `… -- rate-limit-routes`, `… -- production-settings` | security-launch-checklist.md §1, §4 | The same: each one runs the whole api suite, many minutes instead of seconds. A tick still means the named tests passed | The same line without the `--` |
| 3 | `PARSER_PROPERTY_SEEDS=300 PARSER_FUZZ_CASES=600 uv run pytest …` | statement-parser.md, Testing | Fails on damaged-file cases 153 and 530, every time, on main too. A known limit (owner question M-Q2), explained higher on the page and in the test's header, but not beside the command | Say beside it: two failures expected |
| 4 | `pnpm dev:api` with no settings "stops at once" | README, The api with live reload | It names what is missing, as the page says, then keeps waiting for a file to change | "names what is missing; stop it with Ctrl+C" |
| 5 | `node apps/api/dist/load-seed.js history …` | load/README.md, A database with history | Refused with only "load seed failed" unless the database is empty. The page doesn't say so, and the reason isn't in the log line | Say it needs an empty database |
| 6 | `node e2e/sweeps/run-time.mjs` | e2e/flows/README.md | Exits 1: 6 flows could pass the time left. It is report-only and not in CI, as the page says | Nothing to fix here: it is lane E's budget |
| 7 | `cd apps/statement-parser && uv run pytest` "about a minute" | statement-parser.md, Testing | Passes, in 2 min 10 s | The time |

## Couldn't be run here

| Command | Why |
|---|---|
| Every `gcloud`, `terraform init`, `plan` and `apply` line (infra/README.md, the runbooks), and `psql "$DATABASE_URL"` | No Google Cloud project, and an apply is the owner's |
| `curl` against `api.paisaroll.com`, k6 against staging | Not deployed yet |
| `npx expo run:android`, `run:ios`, `expo prebuild`, `xcodebuild`, `simctl` | No Android SDK or Mac here |
| `maestro test`, `maestro check-syntax` | Maestro isn't installed here. The nightlies run them |
| `infra/scripts/check.sh tflint`, so `check.sh` and `check.sh all` as one run | tflint fetches its plugin from GitHub, which refused this shared address (rate limit). The other five checks pass one by one |
| `android-manifest.mjs`, `ios-info-plist.mjs` on a real file | They need a store build |
| `uv run scripts/xlsx-export/export.py` | Needs the private workbook, as its README says. `--check` prints "skipped" and exits 0, also as it says |
| `k6 … steady.js` and `reads.js` with tokens; `load/probe.mjs` | Not run: load on a shared computer proves nothing |
| `git clone`, `git worktree add` and the other everyday Git lines | Used all night, not listed one by one |

## Work as written

| Area | Commands |
|---|---|
| Set-up | `pnpm install`, with and without `--frozen-lockfile`; `npm install -g pnpm@12` (gives 12.26.0); `pnpm permissions` |
| Generators, each leaving Git clean | `pnpm openapi`; `pnpm db:generate`; `pnpm --filter @paisaroll/admin api:generate`; `pnpm --filter @paisaroll/mobile events:generate` and `db:generate`; `uv run python -m tests.test_category_snapshot` |
| Checks | `pnpm format:check`; `pnpm --filter @paisaroll/contracts test`; `licences.mjs`; the nine CI sweeps and their own tests; `check.sh fmt`, `validate`, `test`, `checkov` and `actionlint` |
| Local stack | `docker compose … up -d --build --wait`, `ps`, `stop api`, `down`; the README's long `pnpm dev:api` line, with live reload; `pnpm dev:admin`; `pnpm dev:mobile` (Metro moves off 8081, as the README says) |
| Parser | `uv sync`; `uvicorn app.main:app --port 8080`, with `/docs`; the image with `--read-only`; `tests.test_upi_normalise`; `tests.perf.timing`, stopped after 90 s with four of its sizes read |
| api | `pnpm --filter @paisaroll/api build` ("no hidden field is written", four times); `secret-rotation-drill.mjs` ("Every check passed"); `load-seed.js 5 <file>`; `node dist/jobs.js <name>`, all nine |
| Restore | `node infra/scripts/restore-drill.mjs --no-build`: "every check passed", 57 s |
| Load, against the local stack | `smoke.js` (592 checks right) and `otp-flood.js` (60 sent, the rest 429, no 5xx), with k6 2.4.0's own image |

The Terraform checks and the image builds needed this computer's proxy certificate added first. That is the computer, not the commands.
