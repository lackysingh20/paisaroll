# WS5: Bank-statement parser

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 1 | `ws5/statement-parser` | `docs/plans/status/WS-5.md` | 0500–0599 |

## Goal

Build an internal Python service that reads a bank-statement PDF **in memory**. It extracts every transaction, categorises it, and detects salary, bills and the monthly spending pattern. That lets a new user's tracker set itself up from one upload.

Rules only: no AI provider ever sees a statement (D7).

## Read first

1. `CLAUDE.md`, `apps/statement-parser/CLAUDE.md`, `docs/plans/workstreams/README.md`.
2. `docs/business/source/Shugyo-BRD.pdf`:
   - §11.3: text categories
   - §11.4: bills
   - §11.5–11.7: upload screen, parsing logic, pattern screen
   - §18: security
   - §19: events (`statement_uploaded`)
3. Master plan:
   - §2.2: D4 categories, D7 rules only
   - §2.3: Plus features are free while Plus is off, so statement upload is free. Ignore Shugyo's "Plus only, HTTP 403" rule.
   - §6: the "Statement parser" stack row
   - §8: security
4. `data/categories/v1/categories.json`: the shared category dictionary. WS1 curates it; you read it. Statement-specific patterns stay in your own code: bank narration codes, UPI handles, NEFT/IMPS/ACH tags, merchant names. Send dictionary additions to WS1 through the "Requests" section of your status file.

## You own (exclusive)

- `apps/statement-parser/**`: code, tests, fixtures, `pyproject.toml`, `uv.lock`, `Dockerfile`, README.
- `docs/engineering/statement-parser.md` (new): the service contract and rules.
- `docs/engineering/adr/0500-…` to `0599-…`.

## Rules from the sources

These come from Shugyo §11.6 unless noted.

- **File limits:** PDF only, max 10 MB, 3–6 months of data. Under 3 months → `too_short` ("Upload at least 3 months").
- **Passwords:** the password is optional. A wrong password → `password_incorrect` ("That password didn't work."). Never log or keep the password.
- **Rows:** extract date, description, debit, credit and balance from each row.
- **Banks:** templates for HDFC, SBI, ICICI, Axis and Kotak first. Every other bank goes through a generic table parser.
- **Category:** from description keywords (the dictionary above) plus UPI merchant names. The fallback is `other`.
- **Salary:** a credit within ±10% of the same amount, on a similar date (±3 days), in 3+ months. It gives the salary amount and the salary day.
- **Bills:** debits of the same amount (±5%) on a similar date in 3+ months. Each becomes a bill candidate: name, amount, day and category.
- **Pattern:**
  - 6-month average per category, rounded **up** to ₹500.
  - Monthly totals for the 6 bars.
  - Top 4 categories with ₹ and %.

  Shugyo calls the average "suggested budgets". How the app uses it alongside the PaisaRoll plan is WS6's decision, so just return the numbers.
- **Closing balance:** returned only if the statement ends within 7 days of `today` (passed in by the caller). Otherwise `null`.
- **No storage:** the file is read once in memory and never written to disk, logged or kept. No statement data goes to any third party.

## Interface (provisional)

The orchestrator will mirror this in `packages/contracts`.

**Access.** Internal only: Cloud Run internal ingress, called by the `api` service with IAM auth. The API stores the results; this service stores nothing.

**Endpoints.**
- `GET /health` → 200.
- `POST /v1/parse` (multipart) with these fields:
  - `file`: the PDF
  - `password`: optional
  - `today`: `YYYY-MM-DD`, Asia/Kolkata

**Success (200):**

```json
{
  "bank": "HDFC | SBI | ICICI | AXIS | KOTAK | OTHER",
  "period": { "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" },
  "months_covered": 6,
  "transactions": [
    { "date": "YYYY-MM-DD", "description_masked": "…", "amount_paise": 24000,
      "direction": "debit | credit", "balance_paise": 1234500, "category": "food",
      "is_salary": false, "bill_key": null }
  ],
  "salary": { "amount_paise": 5000000, "day_of_month": 1 },
  "bills": [ { "name": "…", "amount_paise": 99900, "day_of_month": 5, "category": "bills" } ],
  "pattern": {
    "monthly_totals": [ { "month": "YYYY-MM", "debit_paise": 0 } ],
    "average_by_category": [ { "category": "food", "amount_paise": 0 } ],
    "top_categories": [ { "category": "food", "amount_paise": 0, "percent": 0 } ]
  },
  "closing_balance_paise": null,
  "warnings": []
}
```

**Errors** return JSON `{ "code", "message" }`:

| Status | Codes |
|---|---|
| 400 | `not_pdf`, `unreadable` |
| 401 | `password_required`, `password_incorrect` |
| 413 | `too_large` |
| 422 | `too_short`, `no_transactions`, `unsupported_layout` |

**Data rules.**
- Money is integer paise (product rule 4). Dates are ISO 8601.
- In `description_masked`, account numbers, card numbers, phone numbers and UPI handles are cut to their last 4 characters.
- FastAPI's generated OpenAPI is the reference. Document every field in `docs/engineering/statement-parser.md`.
- You may change the shape freely until the orchestrator freezes it. After that, changes go through `contract-change`.

## Hardening

- Check the size before parsing. Enforce page and time limits to defend against PDF bombs. Reject non-PDFs by magic bytes, not by extension.
- Never log request bodies, descriptions or passwords. Logs are structured JSON with a request id only.
- **Container:**
  - Python 3.13 slim, multi-stage, non-root, with a healthcheck.
  - No writable filesystem needed.
  - WS4 reviews it against their conventions.

## Fixtures

We don't have real anonymised statements from the 5 banks yet; that's a business dependency. Until we do:

- Generate synthetic PDFs per template in test code. The generator library needs an ADR. Cover:
  - a clean 6 months
  - 2 months (too short)
  - password-protected, and a wrong password
  - salary with date jitter
  - EMIs and subscriptions
  - multi-page tables and wrapped descriptions
  - Dr/Cr columns versus signed amounts
  - Indian number formats (1,00,000.00)
- Mark bank templates `provisional` until they've been checked against real statements. Log that under Blocked in your status file.
- Never commit a real statement or real personal data.

## Deliverables

| Milestone | Contents |
|---|---|
| **M1** | Service skeleton (`/health`, `/v1/parse` stub). `pyproject.toml` with fastapi, uvicorn, pdfplumber and pikepdf, plus dev deps pytest and httpx (all pre-approved). `uv` environment. `cd apps/statement-parser && uv run pytest` green. |
| **M2** | Generic table parser, the detection rules (salary, bills, pattern, balance) and the categoriser, all fixture-tested. |
| **M3** | 5 bank templates (provisional), password-protected PDFs, error mapping, hardening, `Dockerfile`, `docs/engineering/statement-parser.md`. |

## Done when

- `uv run pytest` is green; paste the output.
- The Docker image builds and `/health` answers inside the container; paste the output.
- Your status file is current, and you've reported `STATUS: DONE`.
