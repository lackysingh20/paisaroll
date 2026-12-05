# WS5 status: bank-statement parser

Branch `ws5/statement-parser` · worktree `../paisaroll-ws5`

## Milestone

M1: service skeleton (done, 2026-12-05).

## Done (with evidence)

- **M1**
  - `apps/statement-parser`: FastAPI app with `GET /health` and a `POST /v1/parse` stub that accepts multipart and returns 501. Managed by uv, with `uv.lock`.
  - ADR 0500: `python-multipart`.
  - Evidence: `cd apps/statement-parser && uv run pytest` → `3 passed`.

## Next

- **M2:** generic table parser, categoriser, salary/bills/pattern/balance detection, synthetic PDF fixtures. Needs ADR 0501 (`reportlab`, dev-only).

## Blocked

- Real bank templates need anonymised statements from HDFC, SBI, ICICI, Axis and Kotak (business dependency). Until then, templates are built from synthetic PDFs and marked `provisional`.

## Decisions from the owner (2026-12-05)

1. Non-spend debits (SIP/MF/FD/RD, credit-card bill payments, ATM cash, transfers to own accounts) get `category: null` and a `kind` flag. They are left out of monthly totals, averages, top categories and bills.
2. Statements over 6 months are trimmed to the latest 6, with the warning `trimmed_to_6_months`.
3. Bars use calendar months, with a `partial` flag on the first and last month. Averages are prorated: category total ÷ exact months covered (days / 30.44), then rounded up to ₹500.
4. Counterparty names stay in `description_masked`. Only numbers and UPI handles are masked.

## Open questions

- None yet.

## Requests

- None yet.
