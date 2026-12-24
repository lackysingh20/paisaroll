# Onboarding, followed word for word

_Lane R, 25 December 2026 (IST). [onboarding.md](../engineering/onboarding.md) and the README's local stack, followed on a fresh clone of `ws9/batch-9` at `2bd02cf8`, on a 4-core Linux cloud computer with 15 GB of memory. Findings only: nothing was changed. The faults in the product itself are in the lane's status file._

**Result: a new developer doesn't reach a green gate.** Every other step on the page works as written.

## What failed

| # | Step | What happens | Suggested change |
|---|---|---|---|
| 1 | §3 `pnpm turbo run lint typecheck test build` | **Failed three times out of three** on an untouched checkout, on one engine test's 5-second limit (output below). The same file alone takes 2.1 s and passes. The computer is busy because Turborepo runs every package at once | A longer limit for that test, as for the other slow ones. Until then, a row in §4. The page's "about 9 minutes" was 12 min 40 s here |
| 2 | The same command, on `ws9/batch-9` since `ws2/upload-abuse` and `ws2/idempotent-writes` were merged | `repeat-writes.test.ts`, "POST /statements: 4 at the same moment do what one does", **fails every time**, alone too. It isn't the reader's computer: the two branches disagree | `proposal/statement-upload-overlap` (finding R6 in the lane's status file) |
| 2b | The same command, since `ws2/db-idle-error` and `ws2/error-conformance` were merged | `db-connection-lost.test.ts`, "gets a 503 the phone retries, and the retry is applied once", **fails every time**. The error watch doesn't know the 503 that `api.md` gives every route | `proposal/declared-503` (finding R7) |
| 3 | README, `docker compose … up -d --build --wait` | The images don't build behind a proxy that re-signs HTTPS: `apk upgrade` stops with "TLS: server certificate not trusted". §4 of the page has this row, and its advice is right, but the Dockerfiles give no way to pass a certificate in | Say how. What worked here: base images with the certificate added, passed as `additional_contexts` in a Compose override |
| 4 | The same command | Twice, Postgres couldn't start: `failed to bind host port 127.0.0.1:54320/tcp: address already in use`. Minutes later it started three times out of three. 54320 is inside the range Linux takes outgoing ports from (32768 to 60999), so a passing connection can hold it. That is the likely cause; it wasn't caught in the act | A row in §4: run it again, or set `PG_PORT` below 32768 |

**The output of finding 1** (runs 1 and 2 stopped after 1 min 21 s and 1 min 2 s; run 3, with `--continue`, passed 26 of 27 tasks):

```
FAIL  test/invariants.test.ts > … the same answers always give the same result, and are never changed
Error: Test timed out in 5000ms.
 ❯ test/invariants.test.ts:149
```

On later merges of batch-9 the same gate got past the engine when its tests ran first and Turborepo was held to two tasks at once (`--concurrency=2`).

## What is unclear

| # | Where | What a reader meets | Suggested change |
|---|---|---|---|
| 5 | §3, first command | When one task fails, Turborepo stops the others. The last lines on screen are then a mobile build error (`ENOENT … dist/metadata.json`) that has nothing to do with the cause | A line: look for the first `FAIL`, or run it again with `--continue` |
| 6 | README, Prerequisites, against onboarding §1 | README: `npm install -g pnpm@12`. Onboarding: `corepack enable`. Both work, and onboarding §4 describes the trouble that having both causes | One way, in both |
| 7 | README, "To sign in to the app" | Lists three test numbers. `infra/docker/compose.yml` accepts four | Add the fourth |

## What worked

| Step | Result |
|---|---|
| `nvm install 24`, `corepack enable`, `pnpm --version` in the repo | 24.24.0 and 12.26.0 |
| `pnpm install --frozen-lockfile` | 8 s |
| Everything else in the gate, with `--continue` | api 202 files and 2,871 tests, admin 241, contracts 62, design tokens 107, db 9; mobile and UI too |
| `uv run pytest -q` | Passed, 2 min 10 s, on a computer with no Python set up for it |
| `node --test 'e2e/sweeps/*.test.mjs'`, then the sweeps | 192 passed; 0 findings |
| `pnpm format:check` | Clean |
| `pnpm db:generate && git status --short` | No schema changes, no files |
| The stack, once up | api, admin-api and parser answer `/health` with 200; admin-web 200; `/admin/*` 401, as the README says |
| All nine jobs, once each | Exit 0. An unknown name exits 2 and lists the nine |

The page's sweep list left out two that CI runs; it was corrected on `ws9/batch-9` the same night, before this was written.
