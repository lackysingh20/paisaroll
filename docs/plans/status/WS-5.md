# WS5 status: bank-statement parser

Branch `ws5/statement-parser` · worktree `../paisaroll-ws5`

## Milestone

M2: parser, categoriser and detection rules (done, 2026-12-05). Next: M3.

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

## Next

- **M3:** 5 bank templates (provisional), password-protected PDFs, wiring `/v1/parse` with error mapping, hardening (size/page/time/memory limits in a child process, JSON logs), Dockerfile, `docs/engineering/statement-parser.md`.

## Blocked

- Real bank templates need anonymised statements from HDFC, SBI, ICICI, Axis and Kotak (business dependency). Until then, templates are built from synthetic PDFs and marked `provisional`.

## Decisions from the owner (2026-12-05)

1. Non-spend debits (SIP/MF/FD/RD, credit-card bill payments, ATM cash, transfers to own accounts) get `category: null` and a `kind` flag. They are left out of monthly totals, averages, top categories and bills.
2. Statements over 6 months are trimmed to the latest 6, with the warning `trimmed_to_6_months`.
3. Bars use calendar months, with a `partial` flag on the first and last month. Averages are prorated: category total ÷ exact months covered (days / 30.44), then rounded up to ₹500.
4. Counterparty names stay in `description_masked`. Only numbers and UPI handles are masked.
5. Bills: the BRD rule plus a frequency guard. A bill's payments must be at least half of that payee's debits in the months it spans, so frequent merchants (food delivery, cabs) are not reported as bills.

## Open questions

- None yet.

## Requests

- **To WS1 (dictionary additions, `data/categories/v1/categories.json`).** These are generic words, not statement codes, so they belong in the shared dictionary. Proposed:
  - health: hospital, clinic, pharmacy, medical, doctor, diagnostic
  - bills: broadband, wifi, water, gas, insurance, dth
  - emis: emi, loan. The parser already treats these as narration codes; adding them helps text entry too.
  - fun: movie, cinema
  - food: grocery, groceries, kirana, vegetables
  - family: (none yet; transfers to relatives can't be told apart by keyword)
