"""Edits the text layer of a synthetic statement PDF: each drawn string is a cell with a place on the
page, so a test can drop a row, swap two columns or break a date in the PDF itself."""

from dataclasses import dataclass
from io import BytesIO

import pikepdf
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

from tests.support.pdfgen import NUMERIC
from tests.support.statements import Statement


@dataclass
class Cell:
    x: float  # the left edge
    y: float
    text: str
    size: float

    @property
    def right(self) -> float:
        return self.x + stringWidth(self.text, "Helvetica", self.size)

    def write(self, text: str) -> None:
        """Puts other text in the cell, keeping an amount's right edge where it was."""
        right = self.right
        self.text = text
        if text[-1:].isdigit() or text.endswith((" Cr", " Dr")):
            self.x = right - stringWidth(text, "Helvetica", self.size)


Row = dict[str, Cell]  # a transaction's first line, by column kind


def read(statement: Statement) -> list[list[Cell]]:
    """The cells of every page. reportlab draws a string as: Tf (font), Tm (place), Tj (text)."""
    pages = []
    with pikepdf.open(BytesIO(statement.pdf)) as pdf:
        for page in pdf.pages:
            cells, x, y, size = [], 0.0, 0.0, 0.0
            for operands, operator in pikepdf.parse_content_stream(page):
                match str(operator):
                    case "Tf":
                        size = float(operands[1])
                    case "Tm":
                        x, y = float(operands[4]), float(operands[5])
                    case "Tj":
                        cells.append(Cell(x, y, bytes(operands[0]).decode("latin-1"), size))
            pages.append(cells)
    return pages


def rows(statement: Statement, pages: list[list[Cell]]) -> list[Row]:
    """Every transaction's cells by column, in the order drawn. An empty cell isn't drawn, so it is
    missing from its row."""
    fmt = statement.layout.date_format
    dates = {e.date.strftime(fmt) for e in statement.entries}
    place = {col.kind: col for col in statement.layout.columns}
    found = []
    for cells in pages:
        lines: dict[float, list[Cell]] = {}
        for cell in cells:
            lines.setdefault(cell.y, []).append(cell)
        for line in lines.values():
            row: Row = {}
            for cell in line:
                for kind, col in place.items():
                    edge = cell.right - col.width if kind in NUMERIC else cell.x
                    if abs(edge - col.x) < 0.1:
                        row[kind] = cell
            if "date" in row and row["date"].text in dates:
                found.append(row)
    return found


def write(pages: list[list[Cell]]) -> bytes:
    """A PDF with these cells."""
    out = BytesIO()
    c = canvas.Canvas(out, pagesize=A4)
    for cells in pages:
        for cell in cells:
            c.setFont("Helvetica", cell.size)
            c.drawString(cell.x, cell.y, cell.text)
        c.showPage()
    c.save()
    return out.getvalue()
