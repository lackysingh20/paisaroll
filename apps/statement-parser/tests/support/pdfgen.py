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
    grouping: str = "indian"  # indian (1,00,000.00) | western (100,000.00) | plain (100000.00)
    opening_balance: int | None = None  # paise; drawn as an "Opening Balance" row before the first entry
    summary: bool = False  # draw an opening/debits/credits/closing summary under the table
    split_rows: bool = False  # let a wrapped narration continue at the top of the next page
    decimals: bool = True  # False drops ".00" from whole-rupee amounts: 1,00,000
    zero_cells: bool = False  # print 0.00 in the debit or credit column a row doesn't use


def inr(paise: int, grouping: str = "indian") -> str:
    """1,00,000.00 style (Indian grouping); "western" gives 100,000.00 and "plain" 100000.00."""
    rupees, p = divmod(abs(paise), 100)
    digits = str(rupees)
    if grouping == "western":
        digits = f"{rupees:,}"
    elif grouping == "indian" and len(digits) > 3:
        head, tail = digits[:-3], digits[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        digits = ",".join([head, *groups, tail]) if head else ",".join([*groups, tail])
    return f"{'-' if paise < 0 else ''}{digits}.{p:02d}"


def amount_text(layout: Layout, paise: int) -> str:
    text = inr(paise, layout.grouping)
    return text if layout.decimals else text.removesuffix(".00")


def balance_text(layout: Layout, paise: int) -> str:
    """A balance as the layout prints it. With a Cr suffix, an overdrawn balance reads "… Dr"."""
    if layout.balance_suffix and paise < 0:
        return amount_text(layout, -paise) + layout.balance_suffix.replace("Cr", "Dr")
    return amount_text(layout, paise) + layout.balance_suffix


def _cells(layout: Layout, e: Entry) -> dict[str, str]:
    amount = e.debit or e.credit
    cells = {
        "date": e.date.strftime(layout.date_format),
        "value_date": e.date.strftime(layout.date_format),
        "ref": e.ref,
        "balance": balance_text(layout, e.balance),
    }
    if layout.amount_style == "split":
        cells["debit"] = amount_text(layout, e.debit) if e.debit or layout.zero_cells else ""
        cells["credit"] = amount_text(layout, e.credit) if e.credit or layout.zero_cells else ""
    elif layout.amount_style == "signed":
        cells["amount"] = amount_text(layout, -amount if e.debit else amount)
    elif layout.amount_style == "drcr_column":
        cells["amount"] = amount_text(layout, amount)
        cells["drcr"] = "DR" if e.debit else "CR"
    elif layout.amount_style == "suffix":
        cells["amount"] = f"{amount_text(layout, amount)} {'Dr' if e.debit else 'Cr'}"
    return cells


def render(layout: Layout, entries: list[Entry], password: str | None = None, encryption_r: int = 6) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    _, height = A4
    fs = layout.font_size
    line = fs + 2.5
    rows = list(reversed(entries)) if layout.newest_first else entries
    desc_col = next(col for col in layout.columns if col.kind == "description")
    balance_col = next(col for col in layout.columns if col.kind == "balance")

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

    def break_page() -> float:
        nonlocal page, on_page
        c.drawString(36, 30, f"Page {page}")
        c.showPage()
        page, on_page = page + 1, 0
        y = new_page(False)
        c.setFont("Helvetica", fs)
        return y

    def opening_row(y: float) -> float:
        c.drawString(desc_col.x, y, "OPENING BALANCE")
        c.drawRightString(balance_col.x + balance_col.width, y, balance_text(layout, layout.opening_balance))
        return y - line * 1.35

    page, y, on_page = 1, new_page(True), 0
    if layout.opening_balance is not None and not layout.newest_first:
        y = opening_row(y)
    for e in rows:
        parts = textwrap.wrap(e.description, layout.wrap, break_long_words=True, break_on_hyphens=False) or [""]
        needed = 1 if layout.split_rows else len(parts)
        if on_page >= layout.rows_per_page or y - line * needed < 60:
            y = break_page()
        cells = _cells(layout, e)
        for col in layout.columns:
            text = parts[0] if col.kind == "description" else cells.get(col.kind, "")
            if col.kind in NUMERIC:
                c.drawRightString(col.x + col.width, y, text)
            else:
                c.drawString(col.x, y, text)
        for part in parts[1:]:
            y -= line
            if y < 60:  # split_rows: the narration carries on under the next page's header
                y = break_page() + line
            c.drawString(desc_col.x, y, part)
        y -= line * 1.35
        on_page += 1
    if layout.opening_balance is not None and layout.newest_first:
        y = opening_row(y)
    y -= 10
    for text in [*layout.footer_lines, *(_summary(layout, entries) if layout.summary else [])]:
        c.drawString(36, y, text)
        y -= 11
    c.drawString(36, 30, f"Page {page}")
    c.save()
    data = buf.getvalue()
    if password is None:
        return data
    out = BytesIO()
    with pikepdf.open(BytesIO(data)) as pdf:
        encryption = pikepdf.Encryption(
            user=password, owner=password + "-owner", R=encryption_r,
            metadata=encryption_r >= 4, aes=encryption_r >= 4
        )
        pdf.save(out, encryption=encryption)
    return out.getvalue()


def _summary(layout: Layout, entries: list[Entry]) -> list[str]:
    """A statement summary under the table, as many banks print it. It has no date, so it is not a row."""
    opening = entries[0].balance - entries[0].credit + entries[0].debit if entries else layout.opening_balance or 0
    debits = sum(e.debit for e in entries)
    credits = sum(e.credit for e in entries)
    closing = entries[-1].balance if entries else opening
    g = layout.grouping
    return [
        "STATEMENT SUMMARY",
        f"Opening Balance {balance_text(layout, opening)}  Dr Count {sum(1 for e in entries if e.debit)}  "
        f"Cr Count {sum(1 for e in entries if e.credit)}  Debits {inr(debits, g)}  Credits {inr(credits, g)}  "
        f"Closing Bal {balance_text(layout, closing)}",
    ]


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
