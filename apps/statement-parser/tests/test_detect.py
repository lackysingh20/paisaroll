from datetime import date

from app.detect import (
    closing_balance,
    find_bills,
    find_salary,
    months_covered,
    spending_pattern,
    trim_to_latest_months,
)
from app.models import Period, Txn


def txn(d, amount_rupees, direction="debit", category="other", kind="spend", merchant="Shop", balance=None):
    if direction == "credit":
        category, kind = None, None
    return Txn(d, merchant, amount_rupees * 100, direction, balance, category, kind, merchant, merchant.upper())


# ---- months covered and trimming -----------------------------------------------------------

def test_months_covered_rounds_the_span():
    assert months_covered(Period(date(2026, 9, 5), date(2026, 12, 4))) == 3  # 91 days
    assert months_covered(Period(date(2026, 6, 5), date(2026, 12, 4))) == 6
    assert months_covered(Period(date(2026, 10, 5), date(2026, 12, 4))) == 2


def test_trim_keeps_the_latest_six_months():
    txns = [txn(date(2026, 1, 10), 100), txn(date(2026, 6, 4), 100), txn(date(2026, 6, 5), 100), txn(date(2026, 12, 1), 100)]
    kept, period, trimmed = trim_to_latest_months(txns, Period(date(2026, 1, 1), date(2026, 12, 4)), 6)
    assert trimmed is True
    assert period == Period(date(2026, 6, 5), date(2026, 12, 4))
    assert [t.date for t in kept] == [date(2026, 6, 5), date(2026, 12, 1)]


def test_trim_leaves_short_statements_alone():
    txns = [txn(date(2026, 7, 1), 100)]
    kept, period, trimmed = trim_to_latest_months(txns, Period(date(2026, 6, 5), date(2026, 12, 4)), 6)
    assert (kept, period, trimmed) == (txns, Period(date(2026, 6, 5), date(2026, 12, 4)), False)


# ---- salary --------------------------------------------------------------------------------

def test_salary_found_with_date_and_amount_jitter():
    credits = [
        txn(date(2026, 7, 1), 50_000, "credit"),
        txn(date(2026, 7, 30), 51_000, "credit"),  # paid early for August: jitter across month end
        txn(date(2026, 9, 2), 49_000, "credit"),
        txn(date(2026, 10, 1), 52_000, "credit"),
        txn(date(2026, 7, 15), 2_000, "credit"),  # a one-off refund
    ]
    salary = find_salary(credits)
    assert salary == {"amount_paise": 5_200_000, "day_of_month": 1}
    assert [t.is_salary for t in credits] == [True, True, True, True, False]


def test_salary_needs_three_months():
    credits = [txn(date(2026, 7, 1), 50_000, "credit"), txn(date(2026, 8, 1), 50_000, "credit")]
    assert find_salary(credits) is None


def test_salary_rejects_amounts_outside_ten_percent():
    credits = [txn(date(2026, m, 1), a, "credit") for m, a in [(7, 50_000), (8, 56_000), (9, 50_000)]]
    assert find_salary(credits) is None


def test_salary_rejects_dates_more_than_three_days_apart():
    credits = [txn(date(2026, m, d), 50_000, "credit") for m, d in [(7, 1), (8, 6), (9, 11)]]
    assert find_salary(credits) is None


def test_salary_handles_last_day_of_month():
    credits = [txn(date(2026, m, d), 40_000, "credit") for m, d in [(1, 31), (2, 28), (3, 31), (4, 30)]]
    assert find_salary(credits) == {"amount_paise": 4_000_000, "day_of_month": 31}  # month end


def test_salary_day_is_not_skewed_by_month_end_jitter():
    days = [date(2026, 6, 29), date(2026, 8, 2), date(2026, 9, 4), date(2026, 9, 30), date(2026, 11, 3), date(2026, 12, 1)]
    assert find_salary([txn(d, 85_000, "credit") for d in days])["day_of_month"] == 1


def test_salary_picks_the_largest_recurring_credit():
    credits = [txn(date(2026, m, 1), 60_000, "credit") for m in (7, 8, 9)]
    credits += [txn(date(2026, m, 10), 5_000, "credit") for m in (7, 8, 9)]  # recurring rent from a flatmate
    assert find_salary(credits)["amount_paise"] == 6_000_000


# ---- bills ---------------------------------------------------------------------------------

def test_bills_found_for_emis_and_subscriptions():
    debits = [txn(date(2026, m, 5), 12_500, category="emis", merchant="Bajaj Finance Ltd") for m in (7, 8, 9, 10)]
    debits += [txn(date(2026, m, d), 649, category="fun", merchant="Netflix") for m, d in [(7, 20), (8, 21), (9, 19)]]
    debits += [txn(date(2026, m, 12), 300, merchant="Chai Point") for m in (7, 9)]  # only 2 months
    bills = find_bills(debits)
    assert bills == [
        {"key": "bill_1", "name": "Bajaj Finance Ltd", "amount_paise": 1_250_000, "day_of_month": 5, "category": "emis"},
        {"key": "bill_2", "name": "Netflix", "amount_paise": 64_900, "day_of_month": 20, "category": "fun"},
    ]
    assert {t.bill_key for t in debits} == {"bill_1", "bill_2", None}


def test_bills_allow_five_percent_but_not_more():
    ok = [txn(date(2026, m, 5), a, merchant="Airtel", category="bills") for m, a in [(7, 1_000), (8, 1_040), (9, 1_000)]]
    assert len(find_bills(ok)) == 1
    off = [txn(date(2026, m, 5), a, merchant="Airtel", category="bills") for m, a in [(7, 1_000), (8, 1_100), (9, 1_210)]]
    assert find_bills(off) == []


def test_bills_ignore_non_spend_debits():
    sips = [Txn(date(2026, m, 5), "SIP", 500_000, "debit", None, None, "savings", "Sip") for m in (7, 8, 9)]
    assert find_bills(sips) == []


# ---- pattern -------------------------------------------------------------------------------

def test_pattern_averages_round_up_to_500_and_skip_non_spend():
    period = Period(date(2026, 6, 1), date(2026, 8, 31))  # 92 days
    txns = [
        txn(date(2026, 6, 10), 3_000, category="food"),
        txn(date(2026, 7, 10), 3_000, category="food"),
        txn(date(2026, 8, 10), 3_100, category="food"),
        txn(date(2026, 7, 1), 15_000, category="rent"),
        Txn(date(2026, 7, 2), "ATM", 500_000, "debit", None, None, "cash", "Atm"),
        txn(date(2026, 7, 3), 90_000, "credit"),
    ]
    p = spending_pattern(txns, period)
    # 92 days = 3.0226 months. food 9,100 / 3.0226 = 3,010.67 → ₹3,500. rent 15,000 / 3.0226 = 4,962.6 → ₹5,000.
    assert p["average_by_category"] == [
        {"category": "rent", "amount_paise": 500_000},
        {"category": "food", "amount_paise": 350_000},
    ]
    assert p["monthly_totals"] == [
        {"month": "2026-06", "debit_paise": 300_000, "partial": False},
        {"month": "2026-07", "debit_paise": 1_800_000, "partial": False},
        {"month": "2026-08", "debit_paise": 310_000, "partial": False},
    ]
    assert p["average_monthly_debit_paise"] == 797_330  # 24,100 / 3.0226
    assert p["top_categories"] == [
        {"category": "rent", "amount_paise": 496_264, "percent": 62},
        {"category": "food", "amount_paise": 301_067, "percent": 38},
    ]


def test_pattern_flags_partial_edge_months_and_keeps_top_four():
    period = Period(date(2026, 6, 5), date(2026, 12, 4))
    cats = ["food", "travel", "shopping", "bills", "fun"]
    txns = [txn(date(2026, 7, 1), 1_000 * (i + 1), category=c) for i, c in enumerate(cats)]
    p = spending_pattern(txns, period)
    assert [m["month"] for m in p["monthly_totals"]] == ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]
    assert [m["partial"] for m in p["monthly_totals"]] == [True, False, False, False, False, False, True]
    assert [c["category"] for c in p["top_categories"]] == ["fun", "bills", "shopping", "travel"]


def test_pattern_with_no_spend_is_empty_not_an_error():
    p = spending_pattern([], Period(date(2026, 6, 1), date(2026, 8, 31)))
    assert p["average_by_category"] == [] and p["top_categories"] == [] and p["average_monthly_debit_paise"] == 0


# ---- closing balance -----------------------------------------------------------------------

def test_closing_balance_only_when_statement_is_recent():
    txns = [txn(date(2026, 11, 30), 100, balance=1_000_00), txn(date(2026, 12, 1), 100, balance=900_00)]
    end = date(2026, 12, 1)
    assert closing_balance(txns, end, today=date(2026, 12, 8)) == 900_00
    assert closing_balance(txns, end, today=date(2026, 12, 9)) is None
    assert closing_balance(txns, end, today=date(2026, 11, 30)) is None  # statement "ends" in the future


def test_bills_skip_frequent_merchants_whose_matches_are_chance():
    # A chain of similar Swiggy orders on similar dates, among many other Swiggy orders.
    chain = [txn(date(2026, m, 6), 221, category="food", merchant="Swiggy") for m in (7, 8, 9)]
    others = [txn(date(2026, m, d), 150 + d * 20, category="food", merchant="Swiggy") for m in (7, 8, 9) for d in (12, 18, 24, 27)]
    assert find_bills(chain + others) == []


def test_bills_allow_a_payee_with_an_occasional_extra_payment():
    rent = [txn(date(2026, m, 5), 22_000, category="rent", merchant="Ramesh Kumar") for m in (7, 8, 9, 10)]
    extra = [txn(date(2026, 8, 20), 1_500, category="rent", merchant="Ramesh Kumar")]  # maintenance once
    assert [b["name"] for b in find_bills(rent + extra)] == ["Ramesh Kumar"]
