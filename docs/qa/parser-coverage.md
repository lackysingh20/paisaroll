# Statement parser: branches with no test

Measured on 2026-12-24 at `ws9/batch-9` b549ff82, over the whole suite (801 tests, the parse process included).

**How it was measured.** `coverage` isn't a dev dependency of the parser, so nothing was added. A throwaway recorder on Python's own `sys.monitoring` logged every branch taken. Compiler-made branches (`with`, `except` matching) are left out of the lists below. The recorder isn't in the repo.

**Result.** All 125 functions run. 514 of 566 branch outcomes are taken (91%).

"Fixed by" names the branch that adds the test. Once those branches are merged, the gaps they name are closed and the rest of this page still stands.

## Banks

Every bank has a synthetic layout, is detected by name and by IFSC, and is parsed end to end. The gaps are in what those layouts never print.

| Bank | Untested |
|---|---|
| HDFC, SBI, ICICI, Axis, Kotak | `0.00` printed in the unused debit or credit column; whole-rupee amounts (`1,00,000`). Fixed by `ws5/narration-edges` |
| HDFC, SBI, ICICI, Axis, Kotak | A cover page before the table. **Probed:** every row is read, but the bank comes back as `OTHER`, because only the page that holds the first table header is searched, and only if it is page 1 (`extract.py` `read_rows`) |
| All, `OTHER` included | Any real statement: the layouts are provisional |

## Layouts (`extract.py`, `dates.py`, `money.py`)

| Untested branch | Where |
|---|---|
| A statement with no balance column, or rows with an empty balance: direction from balance, the running-balance check, the next row's previous balance | `_resolve` |
| An unmarked amount whose direction comes from a **falling** balance (only a rising one is tested) | `_resolve` |
| The table starts after page 1 | `read_rows` |
| A text-only line straight after a repeated header, with no row before it | `read_rows` |
| A text-only line too far below its row to belong to it | `read_rows` |
| A signed, Dr/Cr or suffix amount of zero (fixed by `ws5/narration-edges`) | `_pending_row` |
| A row whose narration is only on its second line | `join_wrapped` |
| An amount that fits two columns, where the nearer one wins | `_column_for` |
| A header with a date and a narration but no amount column | `_header` |
| An amount with one bracket: `(500.00` | `parse_amount` |
| A narration with no payee words, named "Payment" | `Categoriser.classify` |

**Column names no test prints**

| Column | Names |
|---|---|
| Date | `trans date`, `post date`, `posting date`, `txn dt`, `tran dt`; `val dt` for the value date |
| Narration | `details`, `transaction description`, `transaction particulars` |
| Reference | `cheque no`, `reference no`, `chq ref number`, `chq no ref no`, `chq ref`, `chq`, `reference`, `instrument id`, `tran id`, `transaction id`, `sl no`, `sr no`, `branch code` |
| Money | `debit amount`, `dr amount`, `credit amount`, `cr amount`, `transaction amount`, `txn amount` |
| Dr/Cr | `cr dr`, `dr cr indicator`, `type`, `debit credit` |
| Balance | `available balance`, `balance amt`, `balance amount`, `running balance` |

**Date formats no statement prints in the default run** (40 seeds; the 300-seed run also prints `dd-mm-yy` and `yyyy-mm-dd`)**:** `dd-mm-yy`, `dd.mm.yy`, `dd/Mon/yyyy`, `dd Mon yy`, `dd/Mon/yy`, `dd Month yyyy`, `dd-Month-yyyy`, `yyyy-mm-dd`.

## Header period (`pipeline.py` `statement_period`)

| Untested branch |
|---|
| A period whose start or end isn't a date the parser knows |
| A period that ends before it starts |

Both fall back to the first and last rows.

## Error paths

| Code | Tested | Untested branch |
|---|---|---|
| `invalid_request` | JSON body, bad `today` | No boundary; a form with no `file` part; a broken form body; an over-long boundary, **which gave a 500**. Fixed by `ws5/parser-bad-input`, except the form with no `file` part |
| `not_pdf` | Empty, zip | None |
| `unreadable` | Header-only file, lost page, undecodable page, timeout, memory cap | A PDF with no pages. Fixed by `ws5/parser-bad-input` |
| `password_required`, `password_incorrect` | Both | None |
| `too_large` | File over 10 MB, too many pages | A body sent with no length, or one that passes the form limit while streaming |
| `too_short` | Under 3 months | None |
| `no_transactions` | A table with no rows | None |
| `unsupported_layout` | No table, scanned pages, turned pages | None |
| `internal_error` | Forced in a test | None |

Also untested: a page whose content is split into several streams (`_check_pages`), an unnamed form part (`read_form`), and an operating system that can't enforce the memory cap (`_limit_memory`, macOS only).
