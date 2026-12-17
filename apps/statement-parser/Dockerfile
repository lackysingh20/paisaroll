# syntax=docker/dockerfile:1
# Build from the repo root so the shared category dictionary can be copied in:
#   docker build -f apps/statement-parser/Dockerfile -t paisaroll/statement-parser .
# Base images are pinned by digest and pulled through Google's Docker Hub mirror (ADR 0402).

FROM mirror.gcr.io/library/python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7 AS build
COPY --from=ghcr.io/astral-sh/uv:0.11.26 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_PROJECT_ENVIRONMENT=/app/.venv
WORKDIR /app
COPY apps/statement-parser/pyproject.toml apps/statement-parser/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY apps/statement-parser/app ./app
RUN python -m compileall -q app

# Runtime. Debian security fixes are applied at build time because the published base lags them
# (Trivy gate in ci.yml). pip is removed: the app runs from .venv, and pip's vendored packages
# (pip/_vendor/bom.cdx.json) carry their own CVEs.
FROM mirror.gcr.io/library/python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7
# The layer cache would keep this upgrade for good: CI passes the UTC date so it reruns daily.
# Compose builds use the default.
ARG OS_PATCH_DAY=unset
RUN echo "OS patches as of ${OS_PATCH_DAY}" \
    && apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/* \
    && python -m pip uninstall --yes --root-user-action=ignore pip \
    && useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin parser
WORKDIR /app
COPY --from=build /app/.venv ./.venv
COPY --from=build /app/app ./app
COPY apps/statement-parser/logging.json ./logging.json
COPY data/categories/v1/categories.json ./data/categories/v1/categories.json
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CATEGORIES_PATH=/app/data/categories/v1/categories.json \
    PORT=8080
USER 10001
EXPOSE 8080
# Needs no writable filesystem: run with --read-only.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD ["python", "-c", "import os, urllib.request; urllib.request.urlopen('http://127.0.0.1:' + os.environ.get('PORT', '8080') + '/health', timeout=2)"]
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port \"$PORT\" --no-access-log --log-config logging.json"]
