# ADR 0402: Container images and the local stack

- **Status:** Accepted (WS4), 2026-12-06
- **Owner:** WS4

## Decision

| Image | Build | Runtime base | Why |
|---|---|---|---|
| `api` (`apps/api/Dockerfile`) | `turbo prune @paisaroll/api`, then `pnpm install` with a pnpm-store cache mount, then `pnpm --filter @paisaroll/api build` | `gcr.io/distroless/nodejs24-debian13:nonroot` | The esbuild bundles need only Node and `dist/`. There's no shell or package manager, and it runs as uid 65532. It's 58 MB with 0 HIGH or CRITICAL findings (Trivy, 2026-12-06). |
| `admin-web` (`apps/admin/Dockerfile`) | the same pruned build, then `pnpm --filter @paisaroll/admin build` | `nginxinc/nginx-unprivileged` mainline `alpine-slim` (nginx 1.31.7), with `apk upgrade` at build time | Static files with SPA fallback, security headers and `/health`, as uid 101. Stable 1.30.6 still had 6 HIGH or CRITICAL nginx CVEs; mainline gets fixes first. It's 13 MB. Config: `infra/docker/admin-web/nginx.conf`. |
| `statement-parser` | WS5's Dockerfile, reviewed by WS4 | `python:3.13-slim` | Owned by WS5. |
| Postgres (Compose only) | n/a | `postgres:17.12-alpine` | Matches Cloud SQL's major version. |

- **Pins and registries.**
  - Every base is pinned by tag and multi-arch digest.
  - Docker Hub images are pulled through Google's mirror, `mirror.gcr.io`, which serves the same digests (checked).
  - Docker Hub's anonymous pull limit stalled builds on 2026-12-06, and CI runners pull anonymously.
- **Cache-friendly builds.**
  - `turbo prune --docker` splits the manifests from the sources, so the install layer survives source edits and changes to unrelated packages.
  - The pnpm store is a BuildKit cache mount.
  - pnpm 12.26.0 and turbo 2.11.13 match the lockfile, and are installed in a cached base layer.
- **Health.**
  - Each image's `HEALTHCHECK` hits `/health`. Compose uses it; Cloud Run ignores it and uses Terraform's probes.
  - The api image's check is a Node one-liner, because distroless has no shell.
  - Compose disables it for `migrate`.
- **The local stack** (`infra/docker/compose.yml`):
  - Postgres 17, then `migrate` (must exit 0), then `api` and `admin-api`, plus `admin-web` and `statement-parser`.
  - Ports are bound to 127.0.0.1.
  - App containers run with `read_only: true`.
  - Postgres is on host port 54320, because a local Postgres often holds 5432.

## Consequences

- **The `alpine-slim` mainline tag moves**, so a digest bump picks up a newer nginx mainline. `apk upgrade` makes admin-web builds not bit-for-bit reproducible; that's the price of patched packages, and the Trivy gate catches regressions.
- **A new workspace package reaches the images automatically.** If the api starts depending on it, `turbo prune` includes it. The `.dockerignore` already admits every `packages/*`.
