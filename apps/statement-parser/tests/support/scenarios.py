"""Deterministic synthetic money stories for a salaried user. All names and numbers are invented."""

import random
from dataclasses import dataclass
from datetime import date, timedelta

from tests.support.pdfgen import Entry


@dataclass
class Scenario:
    entries: list[Entry]
    salary_amount: int
    salary_day: int
    bill_names: set[str]


def _months(start: date, end: date):
    y, m = start.year, start.month
    while (y, m) <= (end.year, end.month):
        yield y, m
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)


def salaried_user(start: date = date(2026, 6, 5), end: date = date(2026, 12, 4), seed: int = 7,
                  salary_jitter: bool = True) -> Scenario:
    rng = random.Random(seed)
    events: list[tuple[date, str, int, int]] = []  # (date, description, debit, credit)

    def add(d: date, desc: str, debit: int = 0, credit: int = 0) -> None:
        if start <= d <= end:
            events.append((d, desc, debit, credit))

    def ref() -> str:
        return str(rng.randrange(10**11, 10**12))

    salary_amounts = []
    jitters = [0, -2, 1, 3, -1, 2, 0]
    for i, (y, m) in enumerate(_months(start, end)):
        base = date(y, m, 1)
        if salary_jitter:
            day = base + timedelta(days=jitters[i % len(jitters)])
            amount = 8_500_000 + rng.randrange(-200_000, 200_001, 100)  # ±₹2,000 on ₹85,000
        else:
            day, amount = base, 8_500_000
        if start <= day <= end:
            salary_amounts.append(amount)
        add(day, f"NEFT CR-ICIC0000104-ACME TECHNOLOGIES PVT LTD-SALARY {day:%b %Y}-N{ref()}", credit=amount)
        add(date(y, m, 5), f"UPI-RAMESH KUMAR-ramesh.kumar@okhdfc-HDFC0001234-{ref()}-HOUSE RENT", debit=2_200_000)
        add(date(y, m, 7), f"ACH D- BAJAJ FINANCE LTD-{ref()}", debit=1_245_000)
        add(date(y, m, 10), f"ACH D- ICCL MF SIP-{ref()}", debit=500_000)
        add(date(y, m, 12), f"BBPS-AIRTEL POSTPAID-98{rng.randrange(10**7, 10**8)}", debit=99_900)
        add(date(y, m, 18), "POS 4111XXXXXXXX1234 NETFLIX.COM", debit=64_900)
        add(date(y, m, 20), "NWD-4111XXXXXXXX1234-ATM MG ROAD BANGALORE", debit=300_000)
        add(date(y, m, 25), "CC PAYMENT XXXX5678 THANK YOU", debit=800_000)
        if m == 8:
            add(date(y, m, 16), f"UPI-AMAZON REFUND-amazon@apl-{ref()}", credit=129_900)
        for week in range(5):
            for _ in range(4):
                d = date(y, m, 1) + timedelta(days=week * 7 + rng.randrange(7))
                if d.month != m:
                    continue
                kind = rng.choice(["swiggy", "uber", "amazon", "zepto", "chai"])
                desc, low, high = {
                    "swiggy": (f"UPI-SWIGGY-swiggy@ybl-YESB0000001-{ref()}-Order", 180, 750),
                    "uber": (f"UPI-UBER INDIA-uber.rides@axl-{ref()}", 90, 450),
                    "amazon": (f"AMAZON PAY INDIA PVT LTD {ref()}", 300, 3_500),
                    "zepto": (f"UPI-ZEPTO-zeptonow@ybl-{ref()}", 150, 900),
                    "chai": (f"UPI-CHAI CORNER-9{rng.randrange(10**8, 10**9)}@ybl-{ref()}", 20, 120),
                }[kind]
                add(d, desc, debit=rng.randrange(low, high) * 100)

    events.sort(key=lambda e: e[0])
    balance, entries = 15_000_000, []
    for d, desc, debit, credit in events:
        balance += credit - debit
        entries.append(Entry(d, desc, debit, credit, balance, ref=ref()[:8]))
    return Scenario(
        entries=entries,
        salary_amount=salary_amounts[-1],
        salary_day=1,  # nominal payday; jitter is -2..+3 days
        bill_names={"Ramesh Kumar House", "Bajaj Finance Ltd", "Airtel", "Netflix"},
    )
