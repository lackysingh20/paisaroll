"""Draws synthetic bank-statement PDFs in memory for tests. No real statement or person is used."""

import textwrap
from dataclasses import dataclass, field
from datetime import date
from io import BytesIO

import pikepdf
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

NUMERIC = ("debit", "credit", "amount", "balance")


@dataclass
class Entry:
    date: date
    description: str
    debit: int  # paise
    credit: int  # paise
    balance: int  # paise
    ref: str = ""


@dataclass
class Col:
    kind: str  # date | value_date | description | ref | debit | credit | amount | drcr | balance
    title: str
    x: float
    width: float


@dataclass
class Layout:
    title: str
    info_lines: list[str]
    columns: list[Col]
    date_format: str = "%d/%m/%Y"
    amount_style: str = "split"  # split | signed | drcr_column | suffix
    balance_suffix: str = ""  # " Cr" or "(Cr)"
    wrap: int = 34
    rows_per_page: int = 38
    newest_first: bool = False
    header_every_page: bool = True
    font_size: float = 7.5
    footer_lines: list[str] = field(default_factory=lambda: ["*** End of statement ***"])


def inr(paise: int) -> str:
    """1,00,000.00 style (Indian grouping)."""
    rupees, p = divmod(abs(paise), 100)
    digits = str(rupees)
    if len(digits) > 3:
        head, tail = digits[:-3], digits[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        digits = ",".join([head, *groups, tail]) if head else ",".join([*groups, tail])
    return f"{'-' if paise < 0 else ''}{digits}.{p:02d}"


def _cells(layout: Layout, e: Entry) -> dict[str, str]:
    amount = e.debit or e.credit
    cells = {
        "date": e.date.strftime(layout.date_format),
        "value_date": e.date.strftime(layout.date_format),
        "ref": e.ref,
        "balance": inr(e.balance) + layout.balance_suffix,
    }
    if layout.amount_style == "split":
        cells["debit"] = inr(e.debit) if e.debit else ""
        cells["credit"] = inr(e.credit) if e.credit else ""
    elif layout.amount_style == "signed":
        cells["amount"] = inr(-amount if e.debit else amount)
    elif layout.amount_style == "drcr_column":
        cells["amount"] = inr(amount)
        cells["drcr"] = "DR" if e.debit else "CR"
    elif layout.amount_style == "suffix":
        cells["amount"] = f"{inr(amount)} {'Dr' if e.debit else 'Cr'}"
    return cells


def render(layout: Layout, entries: list[Entry], password: str | None = None) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    _, height = A4
    fs = layout.font_size
    line = fs + 2.5
    rows = list(reversed(entries)) if layout.newest_first else entries

    def header(y: float) -> float:
        c.setFont("Helvetica-Bold", fs)
        rows = max(col.title.count("\n") + 1 for col in layout.columns)
        for col in layout.columns:
            for k, title in enumerate(col.title.split("\n")):  # "\n" = a two-line column name
                if col.kind in NUMERIC:
                    c.drawRightString(col.x + col.width, y - k * line, title)
                else:
                    c.drawString(col.x, y - k * line, title)
        c.setFont("Helvetica", fs)
        return y - line * (rows + 0.6)

    def new_page(first: bool) -> float:
        y = height - 40
        if first:
            c.setFont("Helvetica-Bold", 13)
            c.drawString(36, y, layout.title)
            y -= 20
            c.setFont("Helvetica", 8)
            for text in layout.info_lines:
                c.drawString(36, y, text)
                y -= 11
            y -= 10
        return header(y) if (first or layout.header_every_page) else y

    page, y, on_page = 1, new_page(True), 0
    for e in rows:
        desc_col = next(col for col in layout.columns if col.kind == "description")
        parts = textwrap.wrap(e.description, layout.wrap, break_long_words=True, break_on_hyphens=False) or [""]
        if on_page >= layout.rows_per_page or y - line * len(parts) < 60:
            c.drawString(36, 30, f"Page {page}")
            c.showPage()
            page, y, on_page = page + 1, new_page(False), 0
            c.setFont("Helvetica", fs)
        cells = _cells(layout, e)
        for col in layout.columns:
            text = parts[0] if col.kind == "description" else cells.get(col.kind, "")
            if col.kind in NUMERIC:
                c.drawRightString(col.x + col.width, y, text)
            else:
                c.drawString(col.x, y, text)
        for part in parts[1:]:
            y -= line
            c.drawString(desc_col.x, y, part)
        y -= line * 1.35
        on_page += 1
    y -= 10
    for text in layout.footer_lines:
        c.drawString(36, y, text)
        y -= 11
    c.drawString(36, 30, f"Page {page}")
    c.save()
    data = buf.getvalue()
    if password is None:
        return data
    out = BytesIO()
    with pikepdf.open(BytesIO(data)) as pdf:
        pdf.save(out, encryption=pikepdf.Encryption(user=password, owner=password + "-owner", R=6))
    return out.getvalue()


def generic_layout(style: str = "split", **overrides) -> Layout:
    """A plain layout for an unknown bank (goes through the generic parser)."""
    columns = {
        "split": [Col("date", "Date", 36, 50), Col("description", "Description", 92, 170),
                  Col("ref", "Ref No", 268, 70), Col("debit", "Debit", 340, 62),
                  Col("credit", "Credit", 406, 62), Col("balance", "Balance", 474, 80)],
        "signed": [Col("date", "Date", 36, 50), Col("description", "Particulars", 92, 230),
                   Col("amount", "Amount", 330, 80), Col("balance", "Balance", 440, 90)],
        "drcr_column": [Col("date", "Date", 36, 50), Col("description", "Narration", 92, 220),
                        Col("amount", "Amount", 318, 80), Col("drcr", "Dr/Cr", 408, 30),
                        Col("balance", "Balance", 450, 90)],
        "suffix": [Col("date", "Date", 36, 50), Col("description", "Transaction Details", 92, 220),
                   Col("amount", "Amount (INR)", 318, 92), Col("balance", "Balance (INR)", 440, 100)],
    }[style]
    layout = Layout(
        title="Sample Co-operative Bank",
        info_lines=["Account holder: TEST USER", "Account no: 000012345678",
                    "Statement period: 05/06/2026 to 04/12/2026"],
        columns=columns,
        amount_style=style,
        balance_suffix=" Cr" if style == "suffix" else "",
    )
    for key, value in overrides.items():
        setattr(layout, key, value)
    return layout
