import pytest

from app.money import parse_amount, ceil_to_rupees


@pytest.mark.parametrize(
    "text, expected",
    [
        ("1,00,000.00", (10_000_000, None)),
        ("100000", (10_000_000, None)),
        ("12,34,567.89", (123_456_789, None)),
        ("1,234.5", (123_450, None)),
        ("0.05", (5, None)),
        ("-500.00", (50_000, -1)),
        ("+500.00", (50_000, 1)),
        ("(500.00)", (50_000, -1)),
        ("1,234.50 Dr", (123_450, -1)),
        ("1,234.50Cr", (123_450, 1)),
        ("12,345.00 CR", (1_234_500, 1)),
        ("₹2,500.00", (250_000, None)),
        ("Rs. 2,500", (250_000, None)),
        ("INR 2,500.00", (250_000, None)),
        ("12,345.67(Cr)", (1_234_567, 1)),
        ("12,345.67 (Dr)", (1_234_567, -1)),
    ],
)
def test_parse_amount_reads_indian_formats_into_paise(text, expected):
    assert parse_amount(text) == expected


@pytest.mark.parametrize("text", ["", " ", "-", "--", "abc", "12/01/2026", "1.2.3", "UPI"])
def test_parse_amount_rejects_non_amounts(text):
    assert parse_amount(text) is None


def test_parse_amount_never_uses_floats():
    # 0.1 + 0.2 style drift must not happen: 1,00,00,000.07 stays exact.
    assert parse_amount("1,00,00,000.07") == (1_000_000_007, None)


@pytest.mark.parametrize(
    "paise, step_rupees, expected",
    [(0, 500, 0), (1, 500, 50_000), (50_000, 500, 50_000), (50_001, 500, 100_000), (1_234_567, 500, 1_250_000)],
)
def test_ceil_to_rupees_rounds_up(paise, step_rupees, expected):
    assert ceil_to_rupees(paise, step_rupees) == expected
