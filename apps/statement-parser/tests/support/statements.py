"""Synthetic statement generator: random but reproducible statements in each template's layout.

Everything here is invented. A seed fixes the whole statement (story, layout variant, password), so
a failing case can be replayed with `build(seed)`. It varies what real statements vary:

- page breaks (rows per page, repeated or single headers, a narration split across a page break);
- multi-line narrations (wrap width, long UPI remarks);
- amount columns (split debit/credit, signed, a Dr/Cr column, a Dr/Cr suffix), opening and
  closing balances (an opening-balance row, a summary under the table, overdrawn balances);
- number formats (Indian 1,00,000.00, western 100,000.00, plain 100000.00) and date formats;
- passwords (AES-256, AES-128, RC4-128);
- rotated pages and scanned-looking pages (image only, no text layer).

The parser reads PDFs only (statement-parser.md: the file is checked by its `%PDF-` bytes), so there
is no CSV output here; see the owner question in the lane M status file.
"""

import random
import re
from dataclasses import dataclass, replace
from datetime import date, timedelta
from io import BytesIO

import pikepdf
import pypdfium2
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

from tests.support.banks import LAYOUTS
from tests.support.pdfgen import Entry, Layout, generic_layout, render

BANKS = (*sorted(LAYOUTS), "OTHER")
STYLES = ("split", "signed", "drcr_column", "suffix")  # amount styles of the OTHER layout

# Date formats the parser documents (app/dates.py), each with a period line it can read.
DATE_FORMATS = ("%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y", "%d-%m-%y", "%d.%m.%Y", "%d %b %Y", "%d-%b-%Y",
                "%d-%b-%y", "%d %B %Y", "%Y-%m-%d")
GROUPINGS = ("indian", "western", "plain")

_PAYEES = ("SHARMA STORES", "GUPTA MEDICALS", "NEW LAXMI KIRANA", "CITY AUTO SERVICE", "ANITA DEVI",
           "PATEL TRADERS", "SUNRISE TIFFIN", "GREEN LEAF CAFE", "OM SAI FUELS", "RAJ BOOK DEPOT")
_REMARKS = ("Payment from Phone", "UPI", "monthly", "groceries and household items for the week",
            "sent via app", "")


@dataclass(frozen=True)
class Statement:
    seed: int
    bank: str
    layout: Layout
    entries: list[Entry]
    opening_balance: int
    password: str | None
    encryption_r: int
    pdf: bytes


def story(rng: random.Random, start: date, end: date, opening: int) -> list[Entry]:
    """A salaried user's months: salary, rent, EMI, bills, small UPI spends, the odd refund and
    large transfer (crore-sized amounts test Indian grouping). Balances run from `opening`."""
    events: list[tuple[date, str, int, int]] = []

    def ref(n: int = 12) -> str:
        return str(rng.randrange(10 ** (n - 1), 10**n))

    def add(d: date, desc: str, debit: int = 0, credit: int = 0) -> None:
        if start <= d <= end:
            events.append((d, desc, debit, credit))

    salary = rng.randrange(25_000, 4_00_000) * 100
    payday = rng.choice((1, 1, 28, 30, 7))
    y, m = start.year, start.month
    while (y, m) <= (end.year, end.month):
        last = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)).day
        add(date(y, m, min(payday, last)), f"NEFT CR-SBIN0000001-EXAMPLE EMPLOYER LTD-SALARY-N{ref()}",
            credit=salary + rng.randrange(-50_000, 50_001, 100))
        add(date(y, m, 5), f"UPI/{ref()}/RENT/landlord.{rng.randrange(10, 99)}@okaxis/{rng.choice(_REMARKS)}",
            debit=salary // 4 // 100 * 100)
        add(date(y, m, 8), f"ACH D- EXAMPLE FINANCE LTD-{ref()}", debit=rng.randrange(2_000, 20_000) * 100)
        add(date(y, m, 14), f"BBPS-ELECTRICITY BILL-{ref(10)}", debit=rng.randrange(500, 4_000) * 100)
        for _ in range(rng.randrange(6, 30)):
            d = date(y, m, rng.randrange(1, last + 1))
            payee = rng.choice(_PAYEES)
            desc = rng.choice((
                f"UPI/{ref()}/{payee}/{payee.split()[0].lower()}{rng.randrange(100)}@ybl/{rng.choice(_REMARKS)}",
                f"POS 4111XXXXXXXX{ref(4)} {payee}",
                f"IMPS-{ref()}-{payee}-{rng.choice(_REMARKS)}",
            ))
            add(d, desc, debit=rng.randrange(20, 6_000) * 100 + rng.choice((0, 0, rng.randrange(1, 100))))
        if rng.random() < 0.3:
            add(date(y, m, rng.randrange(1, last + 1)), f"UPI/{ref()}/REFUND/merchant@paytm", credit=rng.randrange(100, 5_000) * 100)
        if rng.random() < 0.15:
            big = rng.randrange(1_00_000, 1_50_00_000) * 100  # up to ₹1.5 crore
            add(date(y, m, rng.randrange(1, last + 1)), f"RTGS CR-UTIB0000001-PROPERTY SALE PROCEEDS-{ref()}", credit=big)
            add(date(y, m, last), f"RTGS DR-HDFC0000001-HOME PURCHASE-{ref()}", debit=big)
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)

    events.sort(key=lambda e: e[0])
    balance, entries = opening, []
    for d, desc, debit, credit in events:
        balance += credit - debit
        entries.append(Entry(d, desc, debit, credit, balance, ref=ref(8)))
    return entries


def _period_line(start: date, end: date, fmt: str) -> str:
    return f"Statement period: {start.strftime(fmt)} to {end.strftime(fmt)}"


def _fits(layout: Layout) -> int:
    """Characters of a narration line that fit inside its column (real statements wrap in the column)."""
    column = next(col for col in layout.columns if col.kind == "description")
    return int(column.width / (layout.font_size * 0.6))


def _months_back(end: date, months: int) -> date:
    """The first day of a window of `months` calendar months ending on `end`, month-end aware, as
    statement-parser.md's "latest 6 months" rule counts them."""
    index = end.year * 12 + end.month - 1 - months
    year, month = divmod(index, 12)
    month += 1
    last = (date(year + (month == 12), month % 12 + 1, 1) - timedelta(days=1)).day
    month_end = (end + timedelta(days=1)).day == 1
    return date(year, month, last if month_end else min(end.day, last)) + timedelta(days=1)


def variant(rng: random.Random, bank: str, start: date, end: date, opening: int) -> Layout:
    """The bank's layout with random page, wrap, number, date and balance choices."""
    base = generic_layout(rng.choice(STYLES)) if bank == "OTHER" else LAYOUTS[bank]
    date_column = next(col for col in base.columns if col.kind == "date")
    fitting = [f for f in DATE_FORMATS
               if stringWidth(date(2026, 9, 30).strftime(f), "Helvetica", base.font_size) <= date_column.width]
    date_format = rng.choice(fitting) if bank == "OTHER" else base.date_format
    info = [line for line in base.info_lines if not re.search(r"period|from", line, re.I)]
    return replace(
        base,
        info_lines=[*info, _period_line(start, end, date_format)],
        columns=list(base.columns),
        date_format=date_format,
        grouping=rng.choice(GROUPINGS),
        wrap=rng.choice([w for w in (12, 18, 24, 34, 60) if w <= _fits(base)]),
        rows_per_page=rng.choice((8, 15, 25, 38, 60)),
        header_every_page=rng.random() < 0.8,
        newest_first=rng.random() < 0.25,
        opening_balance=opening if rng.random() < 0.6 else None,
        summary=rng.random() < 0.5,
        split_rows=rng.random() < 0.3,
    )


def build(seed: int, bank: str | None = None, months: int | None = None, password: bool | None = None) -> Statement:
    """One reproducible synthetic statement. Arguments fix a choice; the seed makes the rest."""
    rng = random.Random(seed)
    bank = bank or rng.choice(BANKS)
    end = date(2026, 12, 4) - timedelta(days=rng.randrange(0, 40))
    span = months if months is not None else rng.randrange(3, 7)
    start = _months_back(end, span)
    opening = rng.randrange(-20_000, 5_00_000) * 100  # sometimes overdrawn
    entries = story(rng, start, end, opening)
    layout = variant(rng, bank, start, end, opening)
    use_password = rng.random() < 0.2 if password is None else password
    secret = f"PW{rng.randrange(10**6, 10**7)}" if use_password else None
    r = rng.choice((6, 4, 3))
    pdf = render(layout, entries, password=secret, encryption_r=r)
    return Statement(seed, bank, layout, entries, opening, secret, r, pdf)


def rotated(pdf: bytes, angle: int = 90, pages: set[int] | None = None) -> bytes:
    """Sets /Rotate on the given pages (all by default): the text is stored upright but shown turned,
    as when a scanner or a "rotate and save" turns a page."""
    out = BytesIO()
    with pikepdf.open(BytesIO(pdf)) as doc:
        for i, page in enumerate(doc.pages):
            if pages is None or i in pages:
                page.rotate(angle, relative=True)
        doc.save(out)
    return out.getvalue()


def scanned(pdf: bytes, pages: set[int] | None = None, scale: float = 1.5) -> bytes:
    """Rasterises the given pages (all by default) into images with no text layer: a scanned statement.
    Other pages keep their text."""
    source = pypdfium2.PdfDocument(pdf)
    width, height = A4
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    text_pages = pikepdf.open(BytesIO(pdf))
    kept: list[int] = []
    for i in range(len(source)):
        if pages is None or i in pages:
            image = source[i].render(scale=scale, grayscale=True).to_pil()
            c.drawImage(ImageReader(image), 0, 0, width, height)
        else:
            kept.append(i)
        c.showPage()
    c.save()
    source.close()
    if not kept:
        text_pages.close()
        return buf.getvalue()
    out = BytesIO()
    with pikepdf.open(BytesIO(buf.getvalue())) as doc, text_pages:
        for i in kept:  # put the text pages back in their places
            doc.pages[i] = text_pages.pages[i]
        doc.save(out)
    return out.getvalue()
