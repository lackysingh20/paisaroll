# What each bank's statements come out as

One synthetic statement per bank layout and row (`tests/support/statements.py`), on 2026-12-06. Written by `uv run python -m tests.test_corpus_outcomes`; don't edit it by hand.

- **read**: every rupee is right, with no warning.
- **warned**: read, with these warnings. "Right" means the totals are still right.
- **refused**: nothing is returned but this error code.
- **WRONG**: a wrong total with no warning. There must be none.

## Undamaged

| Statement | AXIS | HDFC | ICICI | KOTAK | SBI | OTHER |
|---|---|---|---|---|---|---|
| 3 months | read | read | read | read | read | read |
| 6 months | read | read | read | read | read | read |
| 2 months | refused `too_short` | refused `too_short` | refused `too_short` | refused `too_short` | refused `too_short` | refused `too_short` |
| 8 months | warned `trimmed_to_6_months`, right | warned `trimmed_to_6_months`, right | warned `trimmed_to_6_months`, right | warned `trimmed_to_6_months`, right | warned `trimmed_to_6_months`, right | warned `trimmed_to_6_months`, right |
| password sent | read | read | read | read | read | read |
| password missing | refused `password_required` | refused `password_required` | refused `password_required` | refused `password_required` | refused `password_required` | refused `password_required` |
| wrong password | refused `password_incorrect` | refused `password_incorrect` | refused `password_incorrect` | refused `password_incorrect` | refused `password_incorrect` | refused `password_incorrect` |
| one page scanned | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` |
| one page turned | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` | refused `unsupported_layout` |

## Damaged text

| Statement | AXIS | HDFC | ICICI | KOTAK | SBI | OTHER |
|---|---|---|---|---|---|---|
| lost rows | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` |
| lost cell | read | read | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | read |
| doubled row | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` |
| swapped columns | refused `no_transactions` | refused `no_transactions` | read | read | warned `balance_mismatch` | warned `balance_mismatch` |
| swapped rows | warned `balance_mismatch`, right | warned `balance_mismatch`, right | warned `balance_mismatch`, right | warned `balance_mismatch`, right | warned `balance_mismatch`, right | warned `balance_mismatch`, right |
| shifted row | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` |
| uneven lines | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` |
| spaces in amounts | warned `balance_mismatch` | read | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch`, `rows_skipped` | read |
| spaces in dates | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` |
| broken dates | warned `balance_mismatch` | read | warned `rows_skipped` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch`, `rows_skipped` |
| broken amounts | warned `balance_mismatch`, right | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch` | warned `balance_mismatch`, `rows_skipped` | warned `balance_mismatch`, right |
| no balances and a broken amount | warned `balance_mismatch`, `rows_skipped` | warned `rows_skipped` | warned `rows_skipped` | warned `rows_skipped` | warned `rows_skipped` | warned `balance_mismatch`, `rows_skipped` |
