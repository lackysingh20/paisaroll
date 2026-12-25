"""Detection rules from Shugyo BRD §11.6, plus the owner's decisions of 2026-12-05.

All money is integer paise. Averages use exact fractions; nothing is a float.
"""

import calendar
import math
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date, timedelta
from fractions import Fraction
from statistics import median_low

from app.models import Period, Txn

DAYS_PER_MONTH = Fraction(1461, 48)  # 365.25 / 12

SALARY_AMOUNT_TOLERANCE = Fraction(10, 100)
BILL_AMOUNT_TOLERANCE = Fraction(5, 100)
DAY_TOLERANCE = 3  # BRD gives ±3 days for salary; "similar date" for bills uses the same.
MIN_MONTHS = 3
BUDGET_STEP_RUPEES = 500
TOP_CATEGORIES = 4
CLOSING_BALANCE_MAX_AGE_DAYS = 7


def _round_half_up(value: Fraction) -> int:
    return math.floor(value + Fraction(1, 2))


def exact_months(period: Period) -> Fraction:
    return Fraction((period.end - period.start).days + 1) / DAYS_PER_MONTH


def months_covered(period: Period) -> int:
    return _round_half_up(exact_months(period))


def _add_months(d: date, months: int) -> date:
    """Same day `months` later; the last day of a month maps to the last day of the target month."""
    index = d.year * 12 + d.month - 1 + months
    year, month = divmod(index, 12)
    month += 1
    last = calendar.monthrange(year, month)[1]
    is_month_end = d.day == calendar.monthrange(d.year, d.month)[1]
    return date(year, month, last if is_month_end else min(d.day, last))


def _month_offset(d: date, ref: date) -> int:
    """The nearest whole number of months from `ref` to `d`: days ÷ DAYS_PER_MONTH, halves up,
    in whole numbers because long statements ask for it many times."""
    per, days = DAYS_PER_MONTH.numerator, (d - ref).days * DAYS_PER_MONTH.denominator
    return (2 * days + per) // (2 * per)


def trim_to_latest_months(txns: list[Txn], period: Period, months: int) -> tuple[list[Txn], Period, bool]:
    start = _add_months(period.end, -months) + timedelta(days=1)
    if period.start >= start:
        return txns, period, False
    return [t for t in txns if t.date >= start], Period(start, period.end), True


@dataclass
class _Group:
    """Transactions that repeat so far, with what the next one is compared with."""

    txns: list[Txn]
    anchor: date  # the first one's date
    last_amount: int
    low: int = 0  # the least and most days from the anchor's day of the month
    high: int = 0


def _recurring(
    txns: Iterable[Txn], tolerance: Fraction, key: Callable[[Txn], str] = lambda t: ""
) -> list[list[Txn]]:
    """Group transactions that repeat monthly. Amount: within `tolerance` of the previous one in the
    group. Date: every member lies within ±DAY_TOLERANCE of one common day of the month (so the
    spread of offsets is at most 2 × DAY_TOLERANCE). Keep groups seen in 3+ months."""
    groups: list[_Group] = []
    by_key: dict[str, list[_Group]] = defaultdict(list)
    offsets: dict[tuple[date, date], int] = {}  # few distinct dates, many transactions
    most, per = tolerance.numerator, tolerance.denominator
    for t in sorted(txns, key=lambda t: t.date):
        same_key = by_key[key(t)]
        amount, day = t.amount_paise, t.date
        for g in same_key:
            if abs(amount - g.last_amount) * per > most * g.last_amount:
                continue
            offset = offsets.get((day, g.anchor))
            if offset is None:
                offset = offsets[day, g.anchor] = _day_offset(day, g.anchor)
            low, high = min(g.low, offset), max(g.high, offset)
            if high - low <= 2 * DAY_TOLERANCE:
                g.txns.append(t)
                g.last_amount, g.low, g.high = amount, low, high
                break
        else:
            g = _Group([t], day, amount)
            groups.append(g)
            same_key.append(g)
    return [g.txns for g in groups if len({_month_offset(t.date, g.anchor) for t in g.txns}) >= MIN_MONTHS]


def _day_offset(d: date, anchor: date) -> int:
    """Days between `d` and the anchor's day of the month, in d's own month."""
    return (d - _add_months(anchor, _month_offset(d, anchor))).days


def _day_offsets(group: list[Txn]) -> list[int]:
    return [_day_offset(t.date, group[0].date) for t in group]


def _day_of_month(group: list[Txn]) -> int:
    """Typical day: the median offset from each month's expected date, so days that straddle a
    month end (30th, 1st, 2nd) give the 1st, not the 2nd. May be 29–31; callers clamp to the month."""
    return (group[0].date + timedelta(days=median_low(_day_offsets(group)))).day


def find_salary(txns: list[Txn]) -> dict | None:
    """Salary = a credit within ±10% of the same amount, ±3 days, in 3+ months. Marks is_salary."""
    credits = [t for t in txns if t.direction == "credit"]
    groups = _recurring(credits, SALARY_AMOUNT_TOLERANCE)
    if not groups:
        return None
    salary = max(groups, key=lambda g: g[-1].amount_paise)
    for t in salary:
        t.is_salary = True
    return {"amount_paise": salary[-1].amount_paise, "day_of_month": _day_of_month(salary)}


def _display_name(group: list[Txn]) -> str:
    """The name seen most often in the group (wrapping can split a name differently each month)."""
    return Counter(t.merchant for t in group).most_common(1)[0][0]


def _chance_match(group: list[Txn], debits: dict[str, Counter[tuple[int, int]]]) -> bool:
    """Frequency guard (owner decision 2026-12-05): a bill's payments must be at least half of that
    payee's debits in the months the bill spans. Frequent merchants (food delivery, cabs) match the
    amount-and-date rule by chance; a real bill is paid about once a month.
    `debits` counts each payee's debits by month."""
    first = (group[0].date.year, group[0].date.month)
    last = (group[-1].date.year, group[-1].date.month)
    same_payee = sum(n for month, n in debits[group[0].payee_key].items() if first <= month <= last)
    return len(group) * 2 < same_payee


def find_bills(txns: list[Txn]) -> list[dict]:
    """Bills = spend debits to the same payee within ±5% of the same amount, ±3 days, in 3+ months.
    Marks bill_key on every transaction that belongs to a bill."""
    spend = [t for t in txns if t.direction == "debit" and t.kind == "spend"]
    debits: dict[str, Counter[tuple[int, int]]] = defaultdict(Counter)
    for t in spend:
        debits[t.payee_key][t.date.year, t.date.month] += 1
    groups = [
        g
        for g in _recurring(spend, BILL_AMOUNT_TOLERANCE, key=lambda t: t.payee_key)
        if not _chance_match(g, debits)
    ]
    groups.sort(key=lambda g: (_day_of_month(g), _display_name(g)))
    bills = []
    for i, group in enumerate(groups, start=1):
        key = f"bill_{i}"
        for t in group:
            t.bill_key = key
        latest = group[-1]
        bills.append(
            {
                "key": key,
                "name": _display_name(group),
                "amount_paise": latest.amount_paise,
                "day_of_month": _day_of_month(group),
                "category": latest.category,
            }
        )
    return bills


def _months_in(period: Period) -> list[tuple[int, int]]:
    months, (y, m) = [], (period.start.year, period.start.month)
    while (y, m) <= (period.end.year, period.end.month):
        months.append((y, m))
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return months


def spending_pattern(txns: list[Txn], period: Period) -> dict:
    """Monthly bars, per-category monthly averages (rounded up to ₹500) and the top 4 categories.
    Only spend debits count (owner decision: savings, card payments, cash and own transfers don't)."""
    spend = [t for t in txns if t.direction == "debit" and t.kind == "spend"]
    months = exact_months(period)
    total = sum(t.amount_paise for t in spend)

    by_month: dict[tuple[int, int], int] = defaultdict(int)
    by_category: dict[str, int] = defaultdict(int)
    for t in spend:
        by_month[(t.date.year, t.date.month)] += t.amount_paise
        by_category[t.category] += t.amount_paise

    monthly_totals = []
    for y, m in _months_in(period):
        first, last = date(y, m, 1), date(y, m, calendar.monthrange(y, m)[1])
        partial = period.start > first or period.end < last
        monthly_totals.append({"month": f"{y:04d}-{m:02d}", "debit_paise": by_month[(y, m)], "partial": partial})

    ranked = sorted(by_category.items(), key=lambda kv: (-kv[1], kv[0]))
    step = BUDGET_STEP_RUPEES * 100
    return {
        "average_monthly_debit_paise": _round_half_up(total / months),
        "monthly_totals": monthly_totals,
        "average_by_category": [
            {"category": c, "amount_paise": math.ceil(amount / months / step) * step} for c, amount in ranked
        ],
        "top_categories": [
            {
                "category": c,
                "amount_paise": _round_half_up(amount / months),
                "percent": _round_half_up(Fraction(amount * 100, total)),
            }
            for c, amount in ranked[:TOP_CATEGORIES]
        ],
    }


def closing_balance(txns: list[Txn], end: date, today: date) -> int | None:
    """The last balance, only if the statement ends within 7 days before `today`."""
    if not 0 <= (today - end).days <= CLOSING_BALANCE_MAX_AGE_DAYS:
        return None
    with_balance = [t for t in txns if t.balance_paise is not None]
    return with_balance[-1].balance_paise if with_balance else None
