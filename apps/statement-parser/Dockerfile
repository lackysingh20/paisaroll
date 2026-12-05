# syntax=docker/dockerfile:1
# Build from the repo root so the shared category dictionary can be copied in:
#   docker build -f apps/statement-parser/Dockerfile -t paisaroll/statement-parser .

FROM python:3.13-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.11.26 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never UV_PROJECT_ENVIRONMENT=/app/.venv
WORKDIR /app
COPY apps/statement-parser/pyproject.toml apps/statement-parser/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY apps/statement-parser/app ./app
RUN python -m compileall -q app

FROM python:3.13-slim
RUN useradd --system --uid 10001 --no-create-home --shell /usr/sbin/nologin parser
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
