"""Bank templates: which bank issued a statement.

All five are PROVISIONAL. They follow publicly known column layouts and are tested only on
synthetic PDFs (tests/support/banks.py), because no real anonymised statements are available yet.
Every bank's rows are read by the generic parser (app/extract.py); its column aliases already
cover these banks' header names. When real statements arrive, bank-specific quirks go here.
"""

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class BankTemplate:
    code: str
    names: re.Pattern[str]
    ifsc_prefix: str
    status: str = "provisional"


TEMPLATES = (
    BankTemplate("HDFC", re.compile(r"\bHDFC BANK\b", re.I), "HDFC0"),
    BankTemplate("SBI", re.compile(r"\bSTATE BANK OF INDIA\b", re.I), "SBIN0"),
    BankTemplate("ICICI", re.compile(r"\bICICI BANK\b", re.I), "ICIC0"),
    BankTemplate("AXIS", re.compile(r"\bAXIS BANK\b", re.I), "UTIB0"),
    BankTemplate("KOTAK", re.compile(r"\bKOTAK MAHINDRA BANK\b", re.I), "KKBK0"),
)


def detect_bank(preamble: str) -> str:
    """Bank code from the text above the transaction table (never from narrations, which name
    other banks' IFSCs). The bank's name wins; its IFSC prefix is the fallback."""
    for template in TEMPLATES:
        if template.names.search(preamble):
            return template.code
    for template in TEMPLATES:
        if re.search(rf"\b{template.ifsc_prefix}[A-Z0-9]{{6}}\b", preamble):
            return template.code
    return "OTHER"
