# Statement parser: service contract and rules

Owner: WS5 · Code: `apps/statement-parser` · Status: **provisional** until the orchestrator freezes it in `packages/contracts`. After that, changes go through `contract-change`.

The service reads a bank-statement PDF **in memory** and returns its transactions, salary, bills and spending pattern. A new user's tracker can then set itself up from one upload (Shugyo BRD §11.5–11.7). It uses **rules only**: no AI provider or third party ever sees a statement (D7). It stores nothing; the `api` service stores the results.

FastAPI's generated OpenAPI (`GET /openapi.json`) is the reference. This page explains the fields and rules behind it.

## Access

- Cloud Run service `statement-parser`: internal ingress, invokable only by the `api` service account (IAM).
- Statement upload is free while Plus is off (master plan §2.3). Ignore the BRD's "Plus only, HTTP 403" rule.
- Rate limits (BRD §18.2: 5 uploads a day) and the consent tick (BRD §11.5) belong to the `api` service.

## Endpoints

### `GET /health`

`200 {"status": "ok"}`

### `POST /v1/parse`

Request: `multipart/form-data`.

| Field | Required | Meaning |
|---|---|---|
| `file` | yes | The statement PDF, at most 10 MB. Checked by its bytes (`%PDF-`), never by its name. |
| `password` | no | The PDF password. Never logged or kept. |
| `today` | no | `YYYY-MM-DD` in Asia/Kolkata. Defaults to today in India. Used only for the closing-balance rule. |

The `X-Request-Id` header is optional (8–64 characters from `A-Za-z0-9._-`). The service echoes it back and logs it; if it's missing, the service generates one.

**Success: `200`.** Money is integer **paise**. Dates are ISO 8601.

| Field | Meaning |
|---|---|
| `bank` | `HDFC`, `SBI`, `ICICI`, `AXIS`, `KOTAK` or `OTHER`. Taken from the text above the transaction table, never from narrations. |
| `period.from`, `period.to` | Taken from the statement header if found, otherwise from the first and last transaction, and widened to cover every transaction. After trimming (below), `from` is the start of the latest 6 months. |
| `months_covered` | Days covered ÷ 30.4375, rounded half-up. Always 3–6. |
| `transactions[]` | Every row, in date order (newest-first statements are reversed). |
| `transactions[].description_masked` | The narration with account, card, reference and phone numbers (any run of 9+ digits or `X`) and UPI handles/emails cut to `XXXX` + their last 4 characters. Counterparty names are kept (owner decision). IFSC branch codes are public and stay as they are. |
| `transactions[].amount_paise` | Always ≥ 0. Use `direction` for the sign. |
| `transactions[].direction` | `debit` or `credit`. |
| `transactions[].balance_paise` | The running balance after the row, negative if overdrawn. `null` if the row had none. |
| `transactions[].category` | A D4 category id (`food`, `eating_out`, `travel`, `shopping`, `bills`, `rent`, `family`, `emis`, `health`, `fun`, `other`) for **spend debits**; the list is the dictionary's ids (`data/categories/v1/categories.json`). `eating_out` comes from the dictionary's words (CL 61) and the statement merchant list: Swiggy, Zomato and the restaurant chains, including their operating companies, are `eating_out`; Swiggy Instamart and DMart are `food` (CL 86; categories.md §9.1). LIC Housing Finance is an `emis` home loan, not an insurance `bills` payment. Owner decisions of 2026-12-24 (conflict-log 107, D5): Swiggy's company (Bundl Technologies) is `eating_out`; Zomato and Blinkit's company is `other` unless the brand is named; Amazon Fresh and JioMart are `food`; Reliance Retail is `other`; Ola Electric is `shopping`; Google Play is `fun`; a restaurant, hotel, cafe or dhaba word beats a meal word. D6: the merchant list never adds insurer names, and a payee keeps its own name. Measured on the synthetic corpus in `tests/support/narrations.py`. `null` for credits and non-spend debits. |
| `transactions[].kind` | Debits only: `spend`, or a non-spend kind: `savings` (SIP, MF, RD, FD, PPF, NPS), `card_payment`, `cash` (ATM), `self_transfer` (own accounts, and wallet top-ups: owner, CL 107, D5). `null` for credits. |
| `transactions[].is_salary` | `true` on the credits that make up the detected salary. |
| `transactions[].bill_key` | The `key` of the bill this payment belongs to, else `null`. |
| `salary` | `{amount_paise, day_of_month}` or `null`. The amount is the latest salary credit. |
| `bills[]` | `{key, name, amount_paise, day_of_month, category}`. The amount is the latest payment. Sorted by day. BRD §11.4: "added automatically (user can delete)". |
| `pattern.average_monthly_debit_paise` | Average monthly spend ("Average monthly spend", BRD §11.7). |
| `pattern.monthly_totals[]` | `{month: "YYYY-MM", debit_paise, partial}`, one per calendar month touched. `partial` is `true` when the statement covers only part of that month. The latest 6 are the 6 bars. |
| `pattern.average_by_category[]` | `{category, amount_paise}`: the monthly average per category, **rounded up to ₹500**. This is Shugyo's "suggested budgets". Sorted high to low; categories with no spend are left out. WS6 decides how the app uses it alongside the plan. |
| `pattern.top_categories[]` | Up to 4 `{category, amount_paise, percent}`. The amount is the monthly average to the paisa; `percent` is the share of all spend, rounded (it may not add up to 100). |
| `closing_balance_paise` | The last row's balance, **only if** the statement ends 0–7 days before `today`; else `null` (the app then asks "What's your balance today?"). |
| `warnings[]` | `trimmed_to_6_months`, `balance_mismatch` (rows don't add up to the running balance: check the rows), `rows_skipped` (a row's direction or amount couldn't be worked out, or its date is outside the statement: see Rules). |

**Errors** return `{code, message}`. `message` is plain, user-facing text and can be shown as is.

| Status | `code` | `message` |
|---|---|---|
| 400 | `invalid_request` | Something in the request wasn't right. (Not multipart, no `file`, or a bad `today`.) |
| 400 | `not_pdf` | Please upload your statement as a PDF. |
| 400 | `unreadable` | We couldn't read this PDF. Try downloading it again from your bank. (Also when the parse hits the time or memory limit, and for a PDF with no pages, and for a damaged file that would give only part of the statement: a page lost from the page tree, a page whose content can't be decoded, or a page with no text and no image.) |
| 401 | `password_required` | This PDF has a password. Enter it to continue. |
| 401 | `password_incorrect` | That password didn't work. |
| 413 | `too_large` | This file is too big. Upload a PDF under 10 MB. (Also over the page limit.) |
| 422 | `too_short` | Upload at least 3 months. |
| 422 | `no_transactions` | We couldn't find any transactions in this statement. |
| 422 | `unsupported_layout` | We can't read this statement's layout yet. You can add your spends by hand. (Also scanned image PDFs, which have no text, including a statement with just one scanned page, and any page turned by `/Rotate`. The service never returns part of a statement.) |
| 500 | `internal_error` | Something went wrong on our side. Please try again. |

## Rules

Source: Shugyo BRD §11.6, plus the owner's decisions of 2026-12-05 (marked *owner*).

- **Length.** 3–6 months. Under 3 → `too_short`. Over 6 → only the latest 6 months are kept, for everything, with the warning `trimmed_to_6_months` (*owner*).
- **Misdated rows** (**PROPOSED**). One row with a wrong year would move the 6-month window and lose the rest. So when a statement is longer than its printed period and longer than 6 months, rows dated more than 92 days outside that period (or after `today`, if it prints none) are left out, with `rows_skipped`. Rows nearer to it stay: a period line can be some weeks out of date. If they are half the rows or more, the period is what was misread and every row counts.
- **Rows.** Date, description, debit, credit, balance. Amounts may come as separate debit/credit columns, a signed amount, an amount plus a Dr/Cr column, or a `Dr`/`Cr`/`(Cr)` suffix. Indian grouping (`1,00,000.00`), with or without the decimals, is parsed straight into integer paise, never through floats. A line whose amount is zero, printed as `0.00` or left blank, is not a transaction and is left out without a warning. If a row's direction is unknown, it comes from the change in balance; if there is no earlier balance (the first row) and the statement marks only its debits (a minus, brackets or `Dr`), an unmarked row is a credit.
- **Running balance.** Each printed balance must equal the last printed balance plus or minus every row since, to the paisa. A row that prints no balance is carried to the next one that does. A dated line with a balance but no amount that can be read (an opening balance, a zero-amount line, a damaged amount) isn't a transaction, but its balance is checked too. Any break gives `balance_mismatch`; the rows are still returned.
- **Unreadable amounts.** A dated row with money that can't be read, or with an amount under both debit and credit, is never guessed. The running balance shows the gap; where no balance can (none is printed on the row, or before it), the result carries `rows_skipped`.
- **Category.** Applied in order:
  1. Non-spend kinds (*owner*).
  2. Statement merchant names: UPI merchants, billers, apps.
  3. EMI/loan narration codes.
  4. Keywords from the shared dictionary `data/categories/v1/categories.json` (curated by WS1): each category's `keywords` only. Its `keywords_typed_only` (the family words and "food") are for typed entries, never statements, where they hit names such as "RAMESH BHAI PATEL" (owner, conflict-log 107, J7).
  5. NACH/ACH/ECS mandate tags (treated as `emis`).
  6. `other`.

  In a UPI line, the handle's suffix and the payee's payments bank are dropped first: money sent to `ravi@airtel` isn't a phone bill. A merchant's name is then read in full where the handle runs it together with other words (`swiggystores@icici`) or the bank cuts it short (`BUNDL TECH`). A cut counts only inside a word, with at least half the name left, so `GOOGLE` or `JUBILANT` alone stays `other`. Measured with `uv run python -m tests.test_upi_normalise`:

  | Synthetic lines | Read `other` before | After |
  |---|--:|--:|
  | Corpus debits (176) | 13 | 13, all of them right |
  | Corpus UPI debits (87) | 7 | 7 |
  | `tests/support/upi_lines.py` (33) | 26 | 13, all of them right |
  | The same 33 with the right category | 9 | 33 |

  Keywords match whole words only ("rent" never matches "CURRENT"). "PG" right after a known payment gateway's name (Razorpay, PayU, Cashfree, CCAvenue, BillDesk) is the gateway: it is dropped before keywords, so the rest of the line decides and a gateway line alone reads `other` ("Check category"); plain "<name> PG" stays `rent` (owner, conflict-log 107, J2).
- **Non-spend debits** (savings, card payments, ATM cash, own transfers) have no category. They are left out of `monthly_totals`, the averages, `top_categories` and bills (*owner*).
- **Salary.** Credits within ±10% of the previous one in the group, all within ±3 days of one common day of the month (month-end aware: the 31st, 28 Feb and 30 Apr line up), in 3+ months. If several groups qualify, the largest amount wins. `day_of_month` is the median offset from that common day, so 30th/1st/2nd gives the 1st. It may be 29–31; **clamp it to the month's length**.
- **Bills.** Spend debits **to the same payee** within ±5%, on dates within ±3 days of one common day, in 3+ months. Plus a **frequency guard** (*owner*): a bill's payments must be at least half of that payee's debits in the months it spans. Without it, frequent merchants (food delivery, cabs) match the amount-and-date rule by chance.
- **Pattern.** Calendar months (*owner*). Averages are prorated: the category total ÷ exact months covered (days ÷ 30.4375). Suggested budgets then round up to ₹500.
- **Opening and closing balances.** Where the statement prints them (a row in the table, a summary under it or lines above it, with the amount beside its name or under it), the rows must lead from the opening balance to the closing one, or the result carries `balance_mismatch`. This is what shows a lost first or last row. If a balance is printed more than once, the first opening and the last closing count.
- **Closing balance.** Only if `0 ≤ today − period.to ≤ 7` days.

## Banks

HDFC, SBI, ICICI, Axis and Kotak have templates (`app/banks.py`). All five are **provisional**: they follow publicly known column layouts and are tested only on synthetic statements (`tests/support/banks.py`), because no real anonymised statements are available yet. Every bank, including `OTHER`, is read by the same generic table parser. That parser finds the header row by column names, handles two-line headers, places amounts by their right edge and text by its left edge, and rejoins wrapped narrations, including a narration that carries on at the top of the next page.

### Support matrix

"Tested" means tested on synthetic statements from `tests/support/statements.py`, which builds each bank's layout with random variants from a seed (below). Nothing here has been checked against a real statement yet.

| Bank | Detected by | Synthetic layout (provisional) | Dates |
|---|---|---|---|
| HDFC | "HDFC BANK", else IFSC `HDFC0` | Date, Narration, Chq./Ref.No., Value Dt, Withdrawal Amt., Deposit Amt., Closing Balance | `dd/mm/yy` |
| SBI | "STATE BANK OF INDIA", else `SBIN0` | Txn Date, Value Date, Description, Ref No./Cheque No., Debit, Credit, Balance | `d Mon yyyy` |
| ICICI | "ICICI BANK", else `ICIC0` | Two-line header: S No., Value Date, Transaction Date, Cheque Number, Transaction Remarks, Withdrawal Amount (INR), Deposit Amount (INR), Balance (INR) | `dd/mm/yyyy` |
| Axis | "AXIS BANK", else `UTIB0` | Tran Date, Chq No, Particulars, Debit, Credit, Balance, Init. Br. | `dd-mm-yyyy` |
| Kotak | "KOTAK MAHINDRA BANK", else `KKBK0` | Date, Narration, Chq/Ref No, Withdrawal (Dr), Deposit (Cr), Balance with a `(Cr)` suffix | `dd-Mon-yyyy` |
| `OTHER` | anything else | Any header the column aliases in `app/extract.py` know | any format below |

| Feature | Status | Outcome if not supported |
|---|---|---|
| Split debit/credit columns, a signed amount, an amount plus a Dr/Cr column, a Dr/Cr suffix | Tested | — |
| An unsigned first row in a layout that marks only debits | Tested: a credit | — |
| Indian (`1,00,000.00`), western (`100,000.00`) and plain (`100000.00`) numbers, up to crores | Tested | — |
| Dates: `dd/mm/yyyy`, `dd/mm/yy`, `dd-mm-yyyy`, `dd.mm.yyyy`, `dd Mon yyyy`, `dd-Mon-yyyy`, `dd-Mon-yy` | Tested end to end (the default 40 seeds) | Rows with other date formats aren't read |
| Dates: `dd-mm-yy`, `yyyy-mm-dd` | Tested end to end in the 300-seed run; parsing unit-tested (`tests/test_dates.py`) | — |
| Dates: `dd Month yyyy`, `dd-Month-yyyy`, `dd/Mon/yyyy`, `dd Mon yy`, `dd/Mon/yy`, `dd.mm.yy` | Tested end to end, from one year into the next (`tests/test_date_formats.py`) | — |
| A day name before or after the date (`Fri, 05 Jun 2026`, `05-Jun-2026 (Fri)`), in the rows and the period line | Tested in every bank's layout. The day name is dropped, not checked | — |
| Many pages; a header on every page or only the first; oldest- or newest-first | Tested | — |
| Narrations wrapped over several lines, and a narration split across a page break | Tested | — |
| An opening-balance row, and a summary under the table | Tested: neither is read as a row | — |
| Overdrawn balances (`-` or `Dr`) | Tested | — |
| Passwords: AES-256, AES-128, RC4-128 | Tested | `password_required` / `password_incorrect` |
| Scanned statements, or any one scanned page | Not supported | `unsupported_layout` |
| Pages turned with `/Rotate` | Not supported | `unsupported_layout` |
| Damaged files (lost pages, undecodable page content, a page with no text) | Not supported | `unreadable` |
| CSV or XLS downloads | Not supported: PDF only | `not_pdf` |

### Still provisional until real statements arrive

- The five layouts: column names, date formats and suffixes. When real statements arrive, quirks go in `app/banks.py` and a case goes in `tests/support/banks.py`.
- Bank detection from the preamble.
- The narration formats in the categorisation corpus (`tests/support/narrations.py`), and the merchant list in `app/categorise.py`.
- What real files look like when damaged: whether any bank's PDFs need rebuilding, and whether any bank adds blank pages. A blank page fails today (lane M owner questions M-Q2 and M-Q3).

### Known limits

- A damaged file that loses its **last** pages, with the page tree rebuilt consistently, gives a short result with no warning, unless the statement prints its closing balance above the table. No later row shows the gap. This happens in about 2 of 600 fuzzed files (`tests/test_malformed_inputs.py`; owner question M-Q2).
- A word split by wrapping is rejoined with a space (`Paym ent`), except inside numbers and UPI handles, where masking needs the whole token.

- A lost row shows only against something printed. If the last rows are lost and no closing balance is printed, or the first and no opening balance, the result is short with no warning.
- A row in the wrong month but inside the statement's period keeps that date. Totals are right; the month's spend isn't.
- With no period printed, a row dated years too early still stretches the statement: that row is left out with only `trimmed_to_6_months`.

### Testing

```bash
cd apps/statement-parser && uv run pytest        # everything, about a minute
PARSER_PROPERTY_SEEDS=300 PARSER_FUZZ_CASES=600 uv run pytest tests/test_synthetic_statements.py tests/test_malformed_inputs.py
PARSER_TEXT_FUZZ_CASES=80 uv run pytest tests/test_text_layer_fuzz.py
```

- `tests/support/statements.py` `build(seed)` makes one reproducible statement. A failing seed is replayed with `build(seed)`.
- `tests/test_synthetic_statements.py`: across pages, every row is read once and every narration survives; balances reconcile; all money is integer paise; passwords; rotated and scanned pages.
- `tests/test_malformed_inputs.py`: damaged files fail with a documented code, give every row, or carry a warning.
- `tests/test_text_layer_fuzz.py`: rows lost, columns swapped, odd spacing, broken dates and amounts, made in the PDF's own text. The parser refuses, or its totals are right, or it carries a warning.
- `tests/test_corpus_outcomes.py`: the committed table of what each bank's undamaged and damaged statements come out as: read, warned or refused (`tests/fixtures/corpus-outcomes.md`).
- `tests/test_duplicate_statements.py`: the same statement twice gives the same answer, and a row in two overlapping statements comes out the same in both. The parser never drops a row as a duplicate; the api marks likely ones (`apps/api/test/integration/domain/statements.test.ts`).
- `tests/test_bad_inputs.py`: each kind of bad file, wrong password and malformed request gives its documented code through the endpoint, never a 500.
- `tests/test_date_formats.py`: every date format, with and without day names, on statements that run from December into January.
- `tests/test_hardening.py`: limits, bombs, timeouts, passwords, temporary files and error bodies.
- `tests/test_categorisation_corpus.py`: the categoriser against categories.md. Dictionary gaps are pinned for WS1.
- `tests/test_category_snapshot.py`: today's category for every corpus line, frozen in `tests/fixtures/category-snapshot.json`. A change fails with the lines that moved; after checking them, regenerate it with `uv run python -m tests.test_category_snapshot`.
- `tests/test_upi_normalise.py`: merchants hidden in UPI handles, cut names and payment-app suffixes (`tests/support/upi_lines.py`).
- `tests/test_paise_totals.py`: every money field is an integer in paise, and the rows add up to the statement's own totals.
- `tests/test_balance_reconcile.py`: in every layout, a dropped row, a swapped debit and credit, or an amount one paisa out gives `balance_mismatch`; a balance printed once a day doesn't.
- `tests/test_bank_narrations.py`: 67 synthetic lines in the five banks' UPI, IMPS, NEFT, card and ATM shapes, with today's answers pinned; each miss is listed with who it waits on.
- `tests/test_opening_closing.py`: in every layout, a dropped, swapped or misread first row, or a dropped last row, gives `balance_mismatch` when the statement prints its opening and closing balances.
- `tests/test_contract_outputs.py`: real outputs against the published schemas. It also keeps the fixtures that `apps/api/test/unit/statement-parser-contract.test.ts` reads.
- `tests/test_contract_request.py`: the path, form fields, header and size limits of a request, kept in `tests/fixtures/parse-request.json`. The api's contract test checks the request it really sends against the same file, and that it refuses any money field that isn't an integer.
- `tests/test_narration_edges.py`: in every bank's layout, a narration over two lines, a reversal or refund, a zero-amount line, whole-rupee amounts, month boundaries and the same line twice.
- `tests/test_corpus_report.py`: `tests/fixtures/corpus-report.md`, a committed table of the rows, warnings, bills and categories read from three synthetic statements per bank. A parser change shows as a diff of it.

## Privacy and hardening

- **Memory only.** The request body is read in memory (capped at 10 MB + 64 KB) and parsed with python-multipart. Starlette's own form parser isn't used, because it spools uploads over 1 MB to a temporary file. A test fails if any temporary file is created.
- **Isolated parse.** Each parse runs in a short-lived child process (`spawn`, anonymous pipe, no files). It has a hard kill after the time limit and a memory cap (`RLIMIT_AS`, enforced on Linux). The child silences all library logging and never passes an exception message back.
- **Logs.** JSON lines with `request_id`, `method`, `path`, `status`, `duration_ms` and `error_code`. Never bodies, file names, descriptions, amounts or passwords. Unexpected exceptions are logged by type only. Uvicorn's access log is off.
- **Container.** `python:3.13-slim`, multi-stage, non-root (uid 10001), healthcheck, runs with `--read-only`. Built from the repo root:

  ```bash
  docker build -f apps/statement-parser/Dockerfile -t paisaroll/statement-parser .
  docker run --read-only -p 8080:8080 paisaroll/statement-parser
  ```

| Limit | Env var | Default | Source |
|---|---|---|---|
| Upload size | `PARSER_MAX_UPLOAD_BYTES` | 10 MiB | BRD §11.6 |
| Pages | `PARSER_MAX_PAGES` | 50 | PROPOSED |
| Parse time | `PARSER_TIMEOUT_SECONDS` | 20 | PROPOSED |
| Parse memory | `PARSER_MAX_MEMORY_BYTES` | 1 GiB | PROPOSED |
| Dictionary path | `CATEGORIES_PATH` | repo file; set in the image | — |

The three PROPOSED limits wait on the owner (open questions Q10). Each limit has a test in `tests/test_hardening.py`. The upload and page limits are inclusive. A Flate bomb that would inflate past the memory cap stops in under 5 s. A parse over the time limit is killed and leaves no process. Each is read once at start-up; `tests/test_config.py` checks the defaults and every override. The api waits up to 60 s (`PARSE_TIMEOUT_MS` in `apps/api/src/modules/statements/parser.ts`), most of it for its turn behind other uploads: when every parser instance is busy, Cloud Run refuses the request with `429` after about 10 s and the api asks again. The app waits 90 s. The measurements are in [uploads.md](../qa/uploads.md).

**One page in memory at a time (2026-12-25).** Each page is released once its words are read, so memory no longer grows with the pages: the largest statement in the table below peaks at 66 MB, where that table says 541 MB, with the same output. `tests/test_memory.py` holds it.

**Sizing suggestion for WS4 (PROPOSED).** Each in-flight parse is one extra process of up to `PARSER_MAX_MEMORY_BYTES`. Set Cloud Run concurrency to 2 with 2 GiB memory, or lower the cap. A 6-month statement takes about 0.6 s, including process start-up.

**Measured at the page limit (2026-12-25).** Synthetic six-month statements through the real parse process, one run a size on a cloud machine (`uv run python -m tests.perf.timing`):

| Pages | Transactions | Alone | Two at once on one CPU | Peak memory, one parse |
|---|---|---|---|---|
| 5 | 182 | 0.6 s | | 83 MB |
| 10 | 364 | 1.0 s | | 114 MB |
| 24 | 912 | 2.3 s | 4.7 s each | 208 MB |
| 49 | 1,824 | 4.5 s | 9.5 s each | 365 MB |
| 50 | 2,880 | 7.0 s | 14.7 s each | 541 MB |

- **Memory fits:** two of the largest need about 1.1 GB of the instance's 2 GB, and each is about half of its own 1 GiB cap.
- **Time fits, two at a time:** the service has one CPU and takes two parses at once, so two of the largest statements together take about 15 s of the 20 s limit. Before 2026-12-25 one took 15.7 s alone on the same machine and two together were killed (`unreadable`).
- **Where the time goes:** nearly all of it is reading the words off the pages, so time grows in line with the rows. Finding bills and salary (`detect.py`) compares each payment with its own payee's groups only and works out each pair of dates once; `tests/test_detect_speed.py` checks it against the plain reading of the rule, and that 3,000 payments take under 2 s of CPU.
