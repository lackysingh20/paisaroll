"""Money parsing. Amounts are integer paise; floats are never used."""

import re

_AMOUNT = re.compile(
    r"""^
    (?P<open>\()?
    (?P<sign>[+-])?\s*
    (?:₹|RS\.?|INR)?\s*
    (?P<rupees>\d{1,3}(?:,\d{2,3})*|\d+)
    (?:\.(?P<paise>\d{1,2}))?
    (?P<close>\))?
    \s*(?:(?P<drcr>CR|DR)\.?|\((?P<drcr_bracketed>CR|DR)\))?
    $""",
    re.IGNORECASE | re.VERBOSE,
)


def parse_amount(text: str) -> tuple[int, int | None] | None:
    """Parse an Indian-format amount into (absolute paise, sign hint).

    The sign hint is -1 for a minus sign, brackets or a "Dr" suffix; +1 for a plus sign or
    "Cr"; None when the text carries no direction. Returns None if the text is not an amount.
    """
    match = _AMOUNT.match(text.strip())
    if match is None or bool(match["open"]) != bool(match["close"]):
        return None
    paise = int(match["rupees"].replace(",", "")) * 100 + int((match["paise"] or "0").ljust(2, "0"))
    sign: int | None = None
    if match["sign"] == "-" or match["open"]:
        sign = -1
    elif match["sign"] == "+":
        sign = 1
    if drcr := match["drcr"] or match["drcr_bracketed"]:
        sign = -1 if drcr.upper() == "DR" else 1
    return paise, sign


def ceil_to_rupees(paise: int, step_rupees: int) -> int:
    """Round paise up to the next multiple of `step_rupees` rupees. Zero stays zero."""
    step = step_rupees * 100
    return -(-paise // step) * step
