"""Opening the uploaded PDF in memory: type check, password, page limit. Nothing touches disk."""

from io import BytesIO

import pikepdf

from app.config import MAX_PAGES
from app.errors import ParseError

PDF_MAGIC = b"%PDF-"


def check_is_pdf(data: bytes) -> None:
    """By magic bytes, never by file name or declared type. The PDF spec allows the header
    anywhere in the first 1024 bytes."""
    if PDF_MAGIC not in data[:1024]:
        raise ParseError("not_pdf")


def readable_pdf(data: bytes, password: str | None) -> bytes:
    """The PDF bytes pdfplumber can read: decrypted in memory if it had a password."""
    check_is_pdf(data)
    try:
        pdf = pikepdf.open(BytesIO(data), password=password or "")
    except pikepdf.PasswordError:
        raise ParseError("password_incorrect" if password else "password_required") from None
    except Exception:
        raise ParseError("unreadable") from None
    with pdf:
        if len(pdf.pages) > MAX_PAGES:
            raise ParseError("too_large")
        if len(pdf.pages) == 0:
            raise ParseError("unreadable")
        if not pdf.is_encrypted:
            return data
        clear = BytesIO()
        pdf.save(clear)  # saved without encryption, in memory
        return clear.getvalue()
