"""Masking of account, card and phone numbers and UPI handles in descriptions."""

import re

_KEEP = 4
_PATTERNS = (
    re.compile(r"[A-Za-z0-9._]{2,}@[A-Za-z][A-Za-z0-9.]+"),  # UPI handle or email
    re.compile(r"\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}\b"),  # card number in groups
    re.compile(r"(?=[0-9Xx*]*\d)[0-9Xx*]{9,}"),  # account, card, ref, phone; also when glued to text
)


def _cut(match: re.Match[str]) -> str:
    token = re.sub(r"[ -]", "", match.group(0))
    return "XXXX" + token[-_KEEP:]


def mask_description(text: str) -> str:
    for pattern in _PATTERNS:
        text = pattern.sub(_cut, text)
    return text
