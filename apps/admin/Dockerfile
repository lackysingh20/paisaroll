# admin-web: the admin console's static build, served by unprivileged nginx on 8080.
# Build from the repo root (owner: WS4; conventions in infra/README.md):
#   docker build -f apps/admin/Dockerfile -t paisaroll/admin-web .
# Base images are pinned by digest and pulled through Google's Docker Hub mirror (ADR 0402).

FROM mirror.gcr.io/library/node:24.23.0-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS base
ENV CI=true PNPM_HOME=/pnpm COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PATH=$PNPM_HOME:$PATH
RUN --mount=type=cache,target=/root/.npm \
    corepack enable && corepack prepare pnpm@12.26.0 --activate && npm install -g turbo@2.11.13
WORKDIR /repo

FROM base AS prune
COPY . .
RUN turbo prune @paisaroll/admin --docker --out-dir /pruned

FROM base AS build
COPY --from=prune /pruned/json/ ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store && \
    pnpm install --frozen-lockfile --filter "@paisaroll/admin..."
COPY --from=prune /pruned/full/ ./
COPY tsconfig.base.json ./
RUN pnpm --filter @paisaroll/admin build

# nginx 1.31.7 (mainline: it gets security fixes first; stable 1.30.6 still had six HIGH or
# CRITICAL CVEs on 2026-12-06). The slim variant has no curl or njs. Alpine's security fixes
# are applied at build time because the published base lags them (Trivy gate in ci.yml).
FROM mirror.gcr.io/nginxinc/nginx-unprivileged:mainline-alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7
USER root
# The layer cache would keep this upgrade for good: CI passes the UTC date so it reruns daily.
# Compose builds use the default.
ARG OS_PATCH_DAY=unset
RUN echo "OS patches as of ${OS_PATCH_DAY}" && apk upgrade --no-cache
COPY infra/docker/admin-web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/admin/dist /usr/share/nginx/html
ENV NGINX_ENTRYPOINT_QUIET_LOGS=1
USER 101
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD ["wget", "-qO-", "http://127.0.0.1:8080/health"]
