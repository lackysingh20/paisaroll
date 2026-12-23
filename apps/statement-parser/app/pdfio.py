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
    """The PDF bytes pdfplumber can read: decrypted in memory if it had a password.

    A file that would give only part of a statement fails instead: a lost page or a page whose
    content can't be decoded is `unreadable`; a turned page is an `unsupported_layout`."""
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
        _check_pages(pdf)
        if not pdf.is_encrypted:
            return data
        clear = BytesIO()
        pdf.save(clear)  # saved without encryption, in memory
        return clear.getvalue()


def _check_pages(pdf: pikepdf.Pdf) -> None:
    in_tree = {page.obj.objgen for page in pdf.pages}
    for obj in pdf.objects:
        if isinstance(obj, pikepdf.Dictionary) and obj.get("/Type") == "/Page" and obj.objgen not in in_tree:
            raise ParseError("unreadable")  # a page the damaged page tree no longer reaches
    for page in pdf.pages:
        if int(page.obj.get("/Rotate", 0)) % 360:
            raise ParseError("unsupported_layout")
        contents = page.obj.get("/Contents")
        streams = contents if isinstance(contents, pikepdf.Array) else [contents]
        try:
            for stream in streams:
                if stream is not None:
                    stream.read_bytes()
        except Exception:
            raise ParseError("unreadable") from None
