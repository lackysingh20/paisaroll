# WS5 status: bank-statement parser

Branch `ws5/statement-parser` · worktree `../paisaroll-ws5`

## Milestone

M3: bank templates, hardening, container, contract doc (done, 2026-12-05). WS5 Wave 1 complete, pending review.

## Done (with evidence)

- **M1**
  - `apps/statement-parser`: FastAPI app with `GET /health` and a `POST /v1/parse` stub that accepts multipart and returns 501. Managed by uv, with `uv.lock`.
  - ADR 0500: `python-multipart`.
  - Evidence: `cd apps/statement-parser && uv run pytest` → `3 passed`.

- **M2**
  - Generic table parser (`app/extract.py`). Finds the header by column names. Places amounts by their right edge and text by its left edge. Handles split debit/credit, signed amounts, a Dr/Cr column and Cr/Dr suffixes, wrapped narrations, multi-page tables with or without repeated headers, and newest-first order. Checks the running balance.
  - Categoriser (`app/categorise.py`). Order: non-spend kinds, statement merchant names, EMI/loan codes, the shared dictionary, then mandate tags. Fallback is `other`.
  - Detection (`app/detect.py`): salary, bills (with the frequency guard), pattern, closing balance, trimming to 6 months, months covered.
  - Masking (`app/mask.py`). A wrapped line is re-joined without a space where a number or handle was split, so masking sees it whole.
  - Synthetic fixtures (`tests/support/`): reportlab PDFs, deterministic money stories. ADR 0501.
  - Evidence: `uv run pytest` → `145 passed`. An extra one-off sweep of 20 stories × 4 amount styles × wraps of 34 and 14 characters gave 160/160 correct rows, salary and bills.

- **M3**
  - Bank templates (`app/banks.py`) for HDFC, SBI, ICICI, Axis and Kotak, all **provisional**. The bank is detected from the preamble only. Synthetic layouts are in `tests/support/banks.py` (two-line headers, `dd Mon yyyy` dates, `(Cr)` balances).
  - Password-protected PDFs via pikepdf, decrypted in memory. `password_required` vs `password_incorrect`.
  - `/v1/parse` is wired. The multipart body is read in memory (Starlette would spool uploads over 1 MB to disk). Every error code is mapped. OpenAPI documents the request body and errors.
  - Hardening: magic-byte check, 10 MB cap before parsing, page limit, and a parse child process (`spawn`) with a hard time limit and a memory cap. JSON logs with request metadata only.
  - `Dockerfile` (+ `Dockerfile.dockerignore`): python 3.13-slim, multi-stage, uid 10001, healthcheck, runs `--read-only`. Image 347 MB.
  - Contract doc: `docs/engineering/statement-parser.md`.
  - Evidence: `uv run pytest` → `172 passed`. Container (`--read-only`): `/health` 200, healthcheck `healthy`, HDFC parse 200 (156 rows, salary, 4 bills), Kotak wrong password 401 / right password 200. A 60 MB memory cap gives `unreadable` while the server stays up.

- **2026-12-12: image CVEs** (done by WS4 for WS5, branch `ws4/image-cves`)
  - CI's Trivy found 14 HIGH findings in the image. All came from the base image; none came from `uv.lock`.
  - The `Dockerfile` now pins both stages to `mirror.gcr.io/library/python:3.13-slim@sha256:168d3a5d…`. The runtime stage runs `apt-get upgrade` (9 Debian findings) and uninstalls pip. The app runs from `.venv`, and pip's bundled SBOM listed the vulnerable msgpack, setuptools and urllib3 (5 findings).
  - Evidence:
    - Trivy: 0 findings, exit 0.
    - `uv run pytest` → `172 passed`.
    - The linux/amd64 container (`--read-only`, uid 10001) turns `healthy`.
    - HDFC parse: 200 (156 rows, salary, 4 bills).
    - Locked SBI: no password 401, wrong password 401, right password 200.
- **2026-12-13: uv dependency cooldown** (Semgrep `uv-missing-dependency-cooldown`, blocking in CI)
  - `[tool.uv]` now has `exclude-newer = "7 days"`, matching pnpm's 7-day `minimumReleaseAge`. No package is exempt.
  - It was held until 2026-12-12 12:53Z. Before then, fastapi 0.165.2 and pikepdf 10.18.4, both declared minimums, were under 7 days old, and the project couldn't resolve.
  - The re-lock adds only `[options]` with `exclude-newer-span = "P7D"` to `uv.lock`. No version changed. uv stores the span rather than a date, so the lock doesn't go stale.
  - Evidence:
    - `uv lock --check`: exit 0.
    - `uv run --locked pytest` → `172 passed`.
    - Semgrep (CI's image and flags, 2026-12-14): `main`'s `pyproject.toml` gives 1 blocking finding; this one gives 0.
    - Image rebuilt with the new lock (`uv sync --locked`): Trivy 0, exit 0. The container (`--read-only`) turns `healthy`. HDFC parse 200 (156 rows, salary, 4 bills); locked SBI 401/401/200.

- **2026-12-16: accepted image finding, expires 2027-01-15** (done by the orchestrator; owner approved 2026-12-16)
  - CI's Trivy found CVE-2026-150246 (HIGH, shadow-utils local privilege escalation) in `login.defs` and `passwd` from the base image. The fix, 1:4.17.5-0+deb13u1, is a Debian point-release upload that the security repo doesn't carry yet, so the Dockerfile's `apt-get upgrade` can't apply it, and Docker Hub's `python:3.13-slim` digest hasn't changed.
  - `apps/statement-parser/.trivyignore.yaml` accepts that one CVE for those two packages until 2027-01-15. `ci.yml` mounts an image's `.trivyignore.yaml` (next to its Dockerfile) when there is one; no other image has one.
  - **To do by 2027-01-15:** rebuild once Debian 13.9 ships, delete the entry when Trivy no longer reports it, or ask the owner again.
  - Evidence (Trivy 0.77.0, CI's flags, a rootfs with the two packages at 1:4.17.4-2+deb13u1): no ignore file → exit 1, 2 HIGH; with the file → exit 0; the file with a past `expired_at` → exit 1; a different CVE id → exit 1; `passwd` left out of `purls` → exit 1, 1 HIGH. CI step dry-run with a stub `docker`: the file is mounted for statement-parser only. `actionlint` 1.7.12: exit 0.

## Next

- Review by the orchestrator; WS4 reviews the Dockerfile.
- When real anonymised statements arrive: check each template and drop `provisional`.

## Blocked

- Real bank templates need anonymised statements from HDFC, SBI, ICICI, Axis and Kotak (business dependency). Until then, templates are built from synthetic PDFs and marked `provisional`.

## Decisions from the owner (2026-12-05)

1. Non-spend debits (SIP/MF/FD/RD, credit-card bill payments, ATM cash, transfers to own accounts) get `category: null` and a `kind` flag. They are left out of monthly totals, averages, top categories and bills.
2. Statements over 6 months are trimmed to the latest 6, with the warning `trimmed_to_6_months`.
3. Bars use calendar months, with a `partial` flag on the first and last month. Averages are prorated: category total ÷ exact months covered (days / 30.44), then rounded up to ₹500.
4. Counterparty names stay in `description_masked`. Only numbers and UPI handles are masked.
5. Bills: the BRD rule plus a frequency guard. A bill's payments must be at least half of that payee's debits in the months it spans, so frequent merchants (food delivery, cabs) are not reported as bills.

## Open questions

- PROPOSED limits, awaiting sign-off: 50 pages, 20 s parse time, 1 GiB parse memory. Env-configurable.

## Requests

- **To WS4.** Review `apps/statement-parser/Dockerfile`. It builds from the **repo root** (it needs `data/categories/v1/categories.json`) using a per-Dockerfile ignore file. Suggested Cloud Run settings: concurrency 2, memory 2 GiB, read-only is fine. The base images are tag-pinned; pin digests if that's your convention. The first local build stalled for about 95 minutes at `uv sync` (a network fetch) and then failed; the rebuild took about 50 s.
- **To the orchestrator.** Mirror the `/v1/parse` response into `packages/contracts` (schema in `app/schemas.py` and the OpenAPI). It adds to the brief: `transactions[].kind`, `bills[].key`, `monthly_totals[].partial`, `pattern.average_monthly_debit_paise`, and the error codes `invalid_request` (400) and `internal_error` (500).

- **To WS1 (dictionary additions, `data/categories/v1/categories.json`).** These are generic words, not statement codes, so they belong in the shared dictionary. Proposed:
  - health: hospital, clinic, pharmacy, medical, doctor, diagnostic
  - bills: broadband, wifi, water, gas, insurance, dth
  - emis: emi, loan. The parser already treats these as narration codes; adding them helps text entry too.
  - fun: movie, cinema
  - food: grocery, groceries, kirana, vegetables
  - family: (none yet; transfers to relatives can't be told apart by keyword)

## Batch 3, lane E (2026-12-20, branch `ws5/parser-contract-and-dictionary`)

Pushed, waiting for the orchestrator's merge. The parser and orchestrator requests above are closed as follows.

- **Bug fix: `eating_out` from the dictionary** (`1a3b645`). After CL 61 the shared dictionary has `eating_out` (swiggy, zomato, restaurant). A narration that reached it through a dictionary word (e.g. "SAGAR RESTAURANT") was refused by the response model, so `/v1/parse` failed. `Category` now lists `eating_out`, and a test keeps it equal to the dictionary's ids. The api's own copy of the schema also lacked `eating_out` and would have answered 503; it now uses the shared contract (below).
- **Mirror in `packages/contracts`** (request to the orchestrator; `a90e892`). The mirror (`src/internal/parser.ts`) was already there. Added:
  - `packages/contracts/openapi/statement-parser.json`: FastAPI's published response schemas.
  - `tests/test_contract.py`: fails when the parser's schemas drift from that file. Regenerate with `uv run python -m tests.test_contract`.
  - `packages/contracts/test/parser-snapshot.test.ts`: fails when the zod mirror and the file disagree on any field, enum, bound or null, `kind`, `bills[].key`, `partial` and `average_monthly_debit_paise` included.
  - `ErrorBody.code` is now the closed list of codes, `invalid_request` and `internal_error` included.
  - The api's statements module validates with the contract's `ParseResult` and `ParserErrorBody`. `invalid_request` and `internal_error` still answer 503.
  - Contract change: additive only (one new file and one test); no zod schema changed.
- **Dictionary words** (request to WS1). They were already in `categories.json` (`2ce0cdb`). `tests/test_dictionary_words.py` (statement debits) and engine `test/parser.test.ts` (typed entry) prove each one is picked up; removing a word fails both.
- **Limits** (`4a1a3ae`): 50 pages, 20 s and 1 GiB were already env-configurable (`PARSER_MAX_PAGES`, `PARSER_TIMEOUT_SECONDS`, `PARSER_MAX_MEMORY_BYTES`) and stay **PROPOSED** (Q10). `tests/test_config.py` checks the defaults and every override. The doc notes that the api waits 30 s, so the parse time can't go above about 25 s without raising the api's timeout too.

### Open (needs a decision, not built)

- **Swiggy and Zomato in the statement merchant list are still `food`.** CL 61 moves them to Eating out, and typed entry already does that. The existing parser test `test_spend_debits_get_a_d4_category` asserts `food`, and I didn't change it. Changing it needs the orchestrator's go, plus a choice for Instamart (grocery), which shares the Swiggy rule, and for Domino's, McDonald's, KFC and Starbucks.

## Lane `ws6/server-followups` (2026-12-20)

- **Statement merchant words (CL 61): skipped, still open.** No owner decision was recorded when the lane ran, so Swiggy and Zomato stay `food` and `test_spend_debits_get_a_d4_category` is unchanged. `uv run pytest`: 198 passed.
