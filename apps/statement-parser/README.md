# Statement parser

An internal service. It reads a bank-statement PDF **in memory** and returns transactions, salary, bills and the spending pattern. It uses rules only: no AI or third-party service ever sees a statement.

- Contract: [docs/engineering/statement-parser.md](../../docs/engineering/statement-parser.md)
- Conventions: [CLAUDE.md](CLAUDE.md)

## Run

```bash
uv sync                                   # install
uv run pytest                             # tests
uv run uvicorn app.main:app --port 8080   # local server; OpenAPI at /docs
```
