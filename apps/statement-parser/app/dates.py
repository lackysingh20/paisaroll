"""Date parsing for the formats Indian bank statements use."""

import re
from datetime import date, datetime

_FORMATS = (
    "%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y", "%d-%m-%y", "%d.%m.%Y", "%d.%m.%y",
    "%d %b %Y", "%d-%b-%Y", "%d/%b/%Y", "%d %b %y", "%d-%b-%y", "%d/%b/%y",
    "%d %B %Y", "%d-%B-%Y", "%Y-%m-%d",
)
_LOOKS_LIKE_DATE = re.compile(r"^\d{1,4}[\s/.-][0-9A-Za-z]{1,9}[\s/.-]\d{2,4}$")


def parse_date(text: str) -> date | None:
    text = " ".join(text.split())
    if not _LOOKS_LIKE_DATE.match(text):
        return None
    for fmt in _FORMATS:
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None
