# Statement parser

An internal service. It reads a bank-statement PDF **in memory** and returns transactions, salary, bills and the spending pattern. It uses rules only: no AI or third-party service ever sees a statement.

- Contract and rules: [docs/engineering/statement-parser.md](../../docs/engineering/statement-parser.md)
- Conventions: [CLAUDE.md](CLAUDE.md)

## Run

```bash
uv sync                                   # install
uv run pytest                             # tests (synthetic PDFs are generated in memory)
uv run uvicorn app.main:app --port 8080   # local server; OpenAPI at /docs
```

## Container

```bash
# from the repo root
docker build -f apps/statement-parser/Dockerfile -t paisaroll/statement-parser .
docker run --read-only -p 8080:8080 paisaroll/statement-parser
```

## Layout

| Path | What |
|---|---|
| `app/main.py` | HTTP layer: request log, error mapping, `/health`, `/v1/parse` |
| `app/upload.py` | In-memory multipart reader |
| `app/sandbox.py` | Child process per parse (time and memory limits) |
| `app/pdfio.py` | Magic-byte check, password, page limit |
| `app/extract.py` | Generic table parser |
| `app/banks.py` | Bank templates (provisional) |
| `app/categorise.py` | Rules-only categoriser |
| `app/detect.py` | Salary, bills, pattern, balance |
| `app/mask.py` | Masking of numbers and UPI handles |
| `tests/support/` | Synthetic statement generator and bank layouts |
