# Regression corpus

What the parser reads from 3 synthetic statements per bank layout (`tests/support/statements.py`, `build(seed, bank)`), on 2026-12-06. Written by `uv run python -m tests.test_corpus_report`; don't edit it by hand.

**Rows** are read / printed. **Not spend** counts the money moved that is never a spend: savings, card payments, cash and own transfers. **Categories** count spends only.

| Bank | Seed | Months | Rows | Warnings | Salary | Bills | Not spend | food | eating_out | travel | shopping | bills | rent | family | emis | health | fun | other |
| --- | --: | --: | --: | --- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |
| AXIS | 0 | 6 | 151 / 151 | none | day 7 | 1 | 0 | 39 | 12 | 10 | 0 | 6 | 6 | 0 | 6 | 0 | 0 | 61 |
| AXIS | 1 | 3 | 72 / 72 | none | day 30 | 0 | 0 | 13 | 10 | 7 | 0 | 3 | 3 | 0 | 3 | 0 | 0 | 30 |
| AXIS | 2 | 3 | 70 / 70 | none | day 1 | 0 | 0 | 11 | 10 | 4 | 0 | 3 | 3 | 0 | 3 | 0 | 0 | 30 |
| HDFC | 100 | 6 | 133 / 133 | none | day 30 | 1 | 0 | 16 | 13 | 13 | 0 | 6 | 6 | 0 | 6 | 0 | 0 | 63 |
| HDFC | 101 | 4 | 79 / 79 | none | day 28 | 1 | 0 | 12 | 8 | 4 | 0 | 4 | 4 | 0 | 4 | 0 | 0 | 38 |
| HDFC | 102 | 5 | 95 / 95 | none | day 7 | 1 | 0 | 19 | 5 | 4 | 0 | 5 | 5 | 0 | 5 | 0 | 0 | 45 |
| ICICI | 200 | 4 | 85 / 85 | none | day 1 | 1 | 0 | 14 | 7 | 10 | 0 | 4 | 4 | 0 | 4 | 0 | 0 | 37 |
| ICICI | 201 | 5 | 136 / 136 | none | day 28 | 0 | 0 | 24 | 10 | 14 | 0 | 5 | 5 | 0 | 5 | 0 | 0 | 66 |
| ICICI | 202 | 6 | 147 / 147 | none | day 1 | 0 | 0 | 29 | 13 | 10 | 0 | 6 | 5 | 0 | 6 | 0 | 0 | 68 |
| KOTAK | 300 | 5 | 102 / 102 | none | day 30 | 0 | 0 | 25 | 7 | 12 | 0 | 5 | 5 | 0 | 5 | 0 | 0 | 37 |
| KOTAK | 301 | 6 | 164 / 164 | none | day 1 | 0 | 0 | 38 | 14 | 12 | 0 | 6 | 6 | 0 | 6 | 0 | 0 | 74 |
| KOTAK | 302 | 6 | 147 / 147 | none | day 1 | 0 | 0 | 30 | 11 | 8 | 0 | 6 | 6 | 0 | 6 | 0 | 0 | 71 |
| SBI | 400 | 5 | 117 / 117 | none | day 7 | 0 | 0 | 25 | 8 | 6 | 0 | 5 | 5 | 0 | 5 | 0 | 0 | 57 |
| SBI | 401 | 3 | 50 / 50 | none | day 7 | 0 | 0 | 8 | 7 | 2 | 0 | 3 | 3 | 0 | 3 | 0 | 0 | 20 |
| SBI | 402 | 3 | 70 / 70 | none | day 30 | 0 | 0 | 14 | 8 | 5 | 0 | 3 | 3 | 0 | 3 | 0 | 0 | 31 |
| OTHER | 500 | 6 | 134 / 134 | none | day 30 | 1 | 0 | 28 | 12 | 10 | 0 | 6 | 5 | 0 | 6 | 0 | 0 | 57 |
| OTHER | 501 | 5 | 104 / 104 | none | day 28 | 1 | 0 | 22 | 7 | 8 | 0 | 5 | 4 | 0 | 5 | 0 | 0 | 45 |
| OTHER | 502 | 5 | 117 / 117 | none | day 28 | 0 | 0 | 22 | 9 | 8 | 0 | 5 | 5 | 0 | 5 | 0 | 0 | 58 |
| **All** |  |  | 1973 / 1973 |  |  | 7 | 0 | 389 | 171 | 147 | 0 | 86 | 83 | 0 | 86 | 0 | 0 | 888 |
