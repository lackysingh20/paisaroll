# ADR 0014: Runtime versions: Node 24 LTS, Python 3.13

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- CI, containers and laptops must agree on runtime versions, or builds pass locally and fail in CI.
- The [Node.js release table](https://nodejs.org/en/about/previous-releases) (checked 2026-12-05) lists both **v26 "Lithium"** and **v24 "Krypton"** as LTS lines. From Node 27, Node moves to one major release a year, each with 30 months of LTS. Node 24 has been in Maintenance LTS since 2026-10-20 (end of life 2028-04-30); Node 26 has been in Active LTS since 2026-10-28 (end of life 2029-04-30) ([Node.js release schedule](https://github.com/nodejs/Release), checked 2026-12-06).
- The [Python version table](https://devguide.python.org/versions/) shows **3.13** in security-fixes-only support, with end of life in October 2029.
- Plan §6 fixes Node 24 LTS for the API; the statement parser is Python 3.13 (plan §6; WS5).

## Decision

| Runtime | Where | Version |
|---|---|---|
| Node.js | CI and all Node containers | **24 LTS** (`.nvmrc` = `24`; root `engines.node` = `>=24`) |
| Node.js | Laptops | 24, or 26 LTS (CLAUDE.md §10: "Node 26 fine locally") |
| pnpm | Everywhere | 12.26 through `packageManager` |
| Python | statement-parser image and CI | **3.13** (`python:3.13-slim`), environments managed by uv (WS5) |
| Terraform and infra tools | Docker images pinned by digest | ADR 0400, ADR 0401 |

## Consequences

- Code must run on Node 24; a feature only in Node 26 is not usable until CI and containers move.
- Node 26 is also LTS, so moving CI and containers to it is a small, planned change: **Proposed** review in the first half of 2027, after checking Expo tooling and every dependency on 26.
- Python 3.13 receives security fixes only. Bugs in the interpreter will not be fixed there; **Proposed** review of Python 3.14 when the parser's dependencies (pdfplumber, pikepdf, FastAPI) support it and the image is rebuilt anyway.

## Alternatives considered

| Option | Why not |
|---|---|
| Node 26 everywhere now | Newer and also LTS, but the plan and the scaffold target 24; moving every toolchain at once during Phase 0 adds risk for little gain |
| Bun or Deno | Not in the plan; Expo and the chosen libraries target Node |
| Python 3.14 now | WS5 built and tested on 3.13 |

## Sources

Master plan §6, §9 (README prerequisites); CLAUDE.md §10; `.nvmrc`; root `package.json`; WS5 `apps/statement-parser/Dockerfile`; nodejs.org release table; Python devguide version table.
