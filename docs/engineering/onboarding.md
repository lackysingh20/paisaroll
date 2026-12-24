# From a fresh computer to a green gate

_For a new developer. Follow it top to bottom; every command runs from the repo root unless it says otherwise. At the end, every check CI runs on the code has passed on your computer. Written from a real first set-up on Linux, 2026-12-24, and its install steps run again in an empty Ubuntu 24.04 on 2026-12-26; not yet tried on a Mac or on Windows._

## 1. Install the tools

| Tool | Version | Check | Notes |
|---|---|---|---|
| Git | any recent | `git --version` | |
| Node | 24 | `node --version` | With [nvm](https://github.com/nvm-sh/nvm#installing-and-updating): open a new terminal after installing it, then `nvm install 24`. With fnm: `fnm install 24`. An older Node earlier on your PATH is the usual cause of an "Unsupported engine" message |
| pnpm | 12.26.0 | `pnpm --version`, **inside the repo** (after §2's `cd`) | `corepack enable`, which comes with Node 24. The version comes from `package.json`; outside the repo you see the newest one instead. The first run downloads it, and may ask you first |
| Docker | running | `docker info` | [Docker Desktop](https://docs.docker.com/get-started/get-docker/), or Docker Engine on Linux. The api's tests start a Postgres 17, and the local stack runs in it. An installed Docker that isn't started fails the api's tests |
| uv | any recent | `uv --version` | [Install it](https://docs.astral.sh/uv/getting-started/installation/), then open a new terminal. Runs the statement parser's tests. It fetches Python 3.13 itself if you don't have it |

Allow about 15 GB of disk and 8 GB of memory. The app on an emulator also needs the Android SDK and JDK 17, or Xcode: see [apps/mobile/README.md](../../apps/mobile/README.md). The gate below needs neither.

## 2. Get the code

```bash
git clone https://github.com/lackysingh20/paisaroll.git
```

```bash
cd paisaroll
```

```bash
pnpm install --frozen-lockfile
```

Then read [CLAUDE.md](../../CLAUDE.md) (the working rules) and [the docs index](../README.md) (what to read for each kind of task). No `.env` file or account is needed for anything on this page.

## 3. Run the gate

**Code.** Lint, types, builds and every test in the JavaScript and TypeScript packages, including the api's tests against a real Postgres. It took about 9 minutes on a 4-core computer with 15 GB of memory:

```bash
pnpm turbo run lint typecheck test build
```

**Statement parser:**

```bash
cd apps/statement-parser && uv run pytest -q
```

**Sweeps** (no score shown, banned words, test IDs, accessibility, doc links, environment variables):

```bash
node --test 'e2e/sweeps/*.test.mjs'
```

```bash
for s in no-score copy-words flow-ids flow-order flow-text-selectors a11y doc-links env-docs test-data; do node "e2e/sweeps/$s.mjs" || echo "FAILED: $s"; done
```

**Formatting, and the database schema matching its migrations:**

```bash
pnpm format:check
```

```bash
pnpm db:generate && git status --short
```

The last one should print "No schema changes" and list no files. The rest of CI (image builds, secret and security scans, Terraform checks) runs on your pull request: [testing.md §5](testing.md#5-ci-gates).

## 4. If something fails on the first day

| What you see | Why | What to do |
|---|---|---|
| The api's tests stop with "Could not find a working container runtime strategy" | Docker isn't running | Start it, check with `docker info`, run again |
| One api test file times out: `production-settings.test.ts` or `admin-export-wiring.test.ts` | A busy computer. Both start real processes | Run it again on its own. If it fails twice, it's real |
| `nvm install` says no version was given | It reads `.nvmrc`, which is in the repo | `nvm install 24`, or run it inside the repo |
| Turborepo stops with "Exec format error" | The `pnpm` found first on your PATH is not the one Corepack installs | `which pnpm`: it should sit beside `node`. Remove the other one, or put Node's folder first |
| The tests can't start their clean-up container ("ryuk") | Some locked-down or cloud machines refuse it | Put `TESTCONTAINERS_RYUK_DISABLED=true` before the command, and remove leftover Postgres containers yourself |
| Image builds fail on certificates | A company proxy that re-signs HTTPS | Give Docker your company's certificate. Don't switch certificate checks off |

A failure that isn't here, on an untouched checkout, is worth reporting before you change anything.

## 5. Next

- **See it run:** the [README](../../README.md) starts the local stack and the app, with test phone numbers and their code.
- **One package at a time:** `pnpm --filter @paisaroll/engine test`. Most work needs only the packages you touched, then the whole gate once before you push.
- **Before your first change:** the plan and your brief in [plans](../plans/master-plan.md), branch and commit rules in CLAUDE.md §8 and §9.
