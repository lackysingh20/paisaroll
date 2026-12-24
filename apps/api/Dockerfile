# One image for api, admin-api, worker, migrate and every scheduled job. ENTRYPOINT is node;
# Cloud Run (Terraform) and Compose pick the entry file through args:
#   dist/server.js | dist/admin.js | dist/worker.js | dist/migrate.js | dist/jobs.js <job>
#   | dist/load-seed.js <count> <target> (load tests; never prod)
#   | dist/bootstrap-admin.js (first admin, once per environment; FIRST_ADMIN_EMAIL)
#   | dist/rekey-phones.js (after a phone encryption key change; ADR 0201)
# Build from the repo root (owner: WS4; conventions in infra/README.md):
#   docker build -f apps/api/Dockerfile -t paisaroll/api .
# Base images are pinned by digest and pulled through Google's Docker Hub mirror (ADR 0402).

FROM mirror.gcr.io/library/node:24.23.0-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS base
ENV CI=true PNPM_HOME=/pnpm COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PATH=$PNPM_HOME:$PATH
# pnpm and turbo at the versions the lockfile records; a cached layer, so no fetch per build.
RUN --mount=type=cache,target=/root/.npm \
    corepack enable && corepack prepare pnpm@12.26.0 --activate && npm install -g turbo@2.11.13
WORKDIR /repo

# Cut the workspace down to the api and the packages it uses, so changes elsewhere
# (mobile, admin) don't invalidate the install layer below.
FROM base AS prune
COPY . .
RUN turbo prune @paisaroll/api --docker --out-dir /pruned

FROM base AS build
COPY --from=prune /pruned/json/ ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store && \
    pnpm install --frozen-lockfile --filter "@paisaroll/api..."
COPY --from=prune /pruned/full/ ./
COPY tsconfig.base.json ./
# The engine bundles JSON from the repo-root data/ folder, which turbo prune leaves out.
COPY data ./data
RUN pnpm --filter @paisaroll/api build

# Runtime: Node 24 and dist/ only (bundles + dist/migrations); no shell, no package manager.
FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:5fdb66b60fd1637afb585b529db7d4a3c58df77d6deecae93e6fb918844497fe
WORKDIR /app
COPY --from=build /repo/apps/api/dist ./dist
ENV NODE_ENV=production PORT=8080
USER 65532
EXPOSE 8080
# Cloud Run ignores this (Terraform sets probes on /health); Compose uses it. Jobs disable it.
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["/nodejs/bin/node"]
CMD ["dist/server.js"]
