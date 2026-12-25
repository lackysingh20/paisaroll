"""Generic table parser: turns the words on each PDF page into statement rows.

It does not rely on ruling lines. It finds the header row by its column names, then places each
word under a column: amounts (right-aligned) by their right edge, text by its left edge. A line
whose date cell holds a date starts a new row; a text-only line just below it continues the
description (wrapped narrations). Bank templates (app/banks.py) only identify the bank.
"""

import re
from dataclasses import dataclass, field
from datetime import date

from app.dates import parse_date
from app.errors import ParseError
from app.models import Row
from app.money import parse_amount

NUMERIC = ("debit", "credit", "amount", "balance")

# Normalised header text → column kind. Trailing "inr"/"rs" is stripped before lookup.
BASE_ALIASES: dict[str, tuple[str, ...]] = {
    "value_date": ("value date", "value dt", "val dt", "value"),
    "date": ("date", "txn date", "transaction date", "tran date", "trans date", "post date",
             "posting date", "txn dt", "tran dt"),
    "description": ("narration", "description", "particulars", "transaction details", "details",
                    "remarks", "transaction remarks", "transaction description",
                    "transaction particulars"),
    "ref": ("chq ref no", "chq no", "cheque no", "ref no", "reference no", "chq ref number",
            "ref no cheque no", "cheque number", "chq no ref no", "chq ref", "chq", "ref",
            "reference", "cheque", "instrument id", "tran id", "transaction id", "s no", "sl no",
            "sr no", "init br", "branch code"),
    "debit": ("withdrawal amt", "withdrawal amount", "withdrawals", "withdrawal", "debit",
              "debits", "debit amount", "dr amount", "withdrawal dr"),
    "credit": ("deposit amt", "deposit amount", "deposits", "deposit", "credit", "credits",
               "credit amount", "cr amount", "deposit cr"),
    "amount": ("amount", "transaction amount", "txn amount"),
    "drcr": ("dr cr", "cr dr", "dr cr indicator", "type", "debit credit"),
    "balance": ("balance", "closing balance", "available balance", "balance amt",
                "balance amount", "running balance"),
}

_FOOTER = re.compile(
    r"^(page \d|total|closing bal|opening bal|statement summary|end of statement|\*|generated|"
    r"this is a computer|computer generated|abbreviations)",
    re.IGNORECASE,
)
_EDGE_END = re.compile(r"[A-Za-z0-9._@]*$")
_EDGE_START = re.compile(r"^[A-Za-z0-9._@]*")
_NUMBER_CHARS = set("0123456789Xx*")
_PRINTED_AS_MONEY = re.compile(r"\d\.\d{2}\b|\d,\d{2,3}\b")  # 240.00 or 1,00,000
_END_LABEL = re.compile(r"\b(opening|closing) bal(?:ance)?\b", re.IGNORECASE)
_LABEL_FILLER = re.compile(r"(?:as|on|is|inr|rs|₹|[^\w₹]+)*$", re.IGNORECASE)  # "as on … : Rs."
_DEBIT_MARK = {"DR", "D", "DEBIT", "WITHDRAWAL"}
_CREDIT_MARK = {"CR", "C", "CREDIT", "DEPOSIT"}


@dataclass
class Word:
    text: str
    x0: float
    x1: float
    top: float
    bottom: float


@dataclass
class Column:
    kind: str
    x0: float
    x1: float


@dataclass
class _Pending:
    date: date
    description: str
    amount: int  # 0: no amount that could be read, kept only to check its balance
    sign: int | None  # -1 debit, +1 credit, None unknown
    balance: int | None
    unread: bool = False  # money is printed, but not an amount that can be told


@dataclass
class Extraction:
    rows: list[Row]
    preamble: str  # first-page text above the table: bank name, account details, period
    warnings: list[str] = field(default_factory=list)


def _normalise(text: str) -> str:
    text = re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()
    return re.sub(r"\s+(inr|rs)$", "", text)


def _alias_index() -> dict[str, str]:
    index: dict[str, str] = {}
    for kind, aliases in BASE_ALIASES.items():
        for alias in aliases:
            index.setdefault(alias, kind)
    return index


def _lines(words: list[Word]) -> list[list[Word]]:
    lines: list[list[Word]] = []
    for w in sorted(words, key=lambda w: (round(w.top), w.x0)):
        if lines and abs(lines[-1][0].top - w.top) <= 2.5:
            lines[-1].append(w)
        else:
            lines.append([w])
    for line in lines:
        line.sort(key=lambda w: w.x0)
    return [_merge_drcr_suffix(line) for line in lines]


def _merge_drcr_suffix(line: list[Word]) -> list[Word]:
    """Join "12,345.00" + "Cr" into one word so the suffix stays with its amount. The "Dr" of a
    summary's "Dr Count" isn't a suffix."""
    merged: list[Word] = []
    for w, following in zip(line, [*line[1:], None]):
        if (
            merged
            and not (following and following.text.lower() == "count")
            and w.text.upper().strip("().") in ("CR", "DR")
            and parse_amount(merged[-1].text) is not None
            and w.x0 - merged[-1].x1 < 6
        ):
            prev = merged[-1]
            merged[-1] = Word(f"{prev.text} {w.text}", prev.x0, w.x1, prev.top, max(prev.bottom, w.bottom))
        else:
            merged.append(w)
    return merged


def _header(line: list[Word], aliases: dict[str, str]) -> list[Column] | None:
    columns: list[Column] = []
    i = 0
    while i < len(line):
        for span in (4, 3, 2, 1):
            chunk = line[i : i + span]
            if len(chunk) < span:
                continue
            height = max(w.bottom - w.top for w in chunk)
            if any(b.x0 - a.x1 > height for a, b in zip(chunk, chunk[1:])):
                continue  # words too far apart to be one column name
            kind = aliases.get(_normalise(" ".join(w.text for w in chunk)))
            if kind:
                if kind == "date" and any(c.kind == "date" for c in columns):
                    kind = "value_date"
                columns.append(Column(kind, chunk[0].x0, chunk[-1].x1))
                i += span
                break
        else:
            i += 1
    kinds = {c.kind for c in columns}
    has_money = {"debit", "credit"} <= kinds or "amount" in kinds
    if {"date", "description"} <= kinds and has_money:
        return columns
    return None


def _assign(line: list[Word], columns: list[Column]) -> dict[str, str]:
    cells: dict[str, list[str]] = {}
    for w in line:
        cells.setdefault(_column_for(w, columns), []).append(w.text)
    return {kind: " ".join(texts) for kind, texts in cells.items()}


def _column_for(w: Word, columns: list[Column]) -> str:
    if parse_amount(w.text) is not None:
        # A bare whole number (500) may be part of a narration or a reference, so it counts as money
        # only where amounts end: level with a money column's right edge.
        is_money = _PRINTED_AS_MONEY.search(w.text)
        best = None
        for i, c in enumerate(columns):
            if c.kind not in NUMERIC:
                continue
            next_x0 = columns[i + 1].x0 if i + 1 < len(columns) else float("inf")
            right_slack = min(15.0, max(2.0, next_x0 - c.x1 - 2)) if is_money else 2.0
            if (c.x0 if is_money else c.x1) - 2 <= w.x1 <= c.x1 + right_slack:
                distance = abs(w.x1 - c.x1)
                if best is None or distance < best[0]:
                    best = (distance, c.kind)
        if best:
            return best[1]
    chosen = columns[0].kind
    for i, c in enumerate(columns):
        prev_x1 = columns[i - 1].x1 if i else c.x0 - 16
        slack = min(8.0, max(0.0, (c.x0 - prev_x1) / 2))
        if w.x0 >= c.x0 - slack:
            chosen = c.kind
    return chosen


def join_wrapped(head: str, tail: str) -> str:
    """Join a wrapped narration line. A break inside a number or UPI handle is joined without a
    space, so masking still sees the whole number or handle."""
    if not head:
        return tail
    end, start = _EDGE_END.search(head)[0], _EDGE_START.match(tail)[0]
    split_number = (
        end[-1:] in _NUMBER_CHARS and start[:1] in _NUMBER_CHARS and any(ch.isdigit() for ch in end + start)
    )
    split_handle = ("@" in end and start != "") or ("@" in start and end != "")
    return f"{head}{tail}" if split_number or split_handle else f"{head} {tail}"


def _mark(text: str) -> int | None:
    word = re.sub(r"[^A-Z]", "", text.upper())
    if word in _DEBIT_MARK:
        return -1
    if word in _CREDIT_MARK:
        return 1
    return None


def _is_continuation(line: list[Word], cells: dict[str, str]) -> bool:
    """A text-only line of narration (a wrapped part of a row), not a footer."""
    return (
        set(cells) <= {"description", "ref", "value_date"}
        and "description" in cells
        and not _FOOTER.match(" ".join(w.text for w in line))
    )


def _garbled_money(line: list[Word], columns: list[Column]) -> bool:
    """A word with digits that isn't an amount but ends where a column's amounts end ("2,763#00"). Not
    being an amount, it was placed by its left edge, often in the column before."""
    ends = [c.x1 for c in columns if c.kind in ("debit", "credit", "amount")]
    return any(
        any(abs(w.x1 - end) <= 2.0 for end in ends)
        and any(ch.isdigit() for ch in w.text)
        and parse_amount(w.text) is None
        for w in line
    )


def _pending_row(day: date, cells: dict[str, str], garbled: bool = False) -> _Pending | None:
    balance = None
    if parsed := parse_amount(cells.get("balance", "")):
        balance = parsed[0] * (parsed[1] or 1)
    description = cells.get("description", "")
    debit = parse_amount(cells.get("debit", ""))
    credit = parse_amount(cells.get("credit", ""))
    if debit and debit[0] and credit and credit[0]:
        return _Pending(day, description, 0, None, balance, unread=True)  # one row can't be both
    if debit and debit[0]:
        return _Pending(day, description, debit[0], -1, balance)
    if credit and credit[0]:
        return _Pending(day, description, credit[0], 1, balance)
    amount = parse_amount(cells.get("amount", ""))
    if amount and amount[0]:
        sign = _mark(cells.get("drcr", "")) or amount[1]
        return _Pending(day, description, amount[0], sign, balance)
    # An opening-balance or zero-amount row, or an amount that can't be read
    money = (cells.get(kind, "") for kind in ("debit", "credit", "amount"))
    unread = garbled or any(parse_amount(text) is None and any(ch.isdigit() for ch in text) for text in money)
    return _Pending(day, description, 0, None, balance, unread) if unread or balance is not None else None


def _stacked(top: list[Word], bottom: list[Word]) -> list[Word]:
    """Merge a two-line header ("Withdrawal" over "Amount (INR)") into one line of column names."""
    used: set[int] = set()
    merged = []
    for w in top:
        below = [i for i, b in enumerate(bottom) if i not in used and b.x0 < w.x1 and b.x1 > w.x0]
        used.update(below)
        parts = [w, *(bottom[i] for i in below)]
        merged.append(Word(" ".join(x.text for x in parts), min(x.x0 for x in parts), max(x.x1 for x in parts), w.top, max(x.bottom for x in parts)))
    merged += [b for i, b in enumerate(bottom) if i not in used]
    return sorted(merged, key=lambda w: w.x0)


def _signed_amount(word: Word) -> int | None:
    if _PRINTED_AS_MONEY.search(word.text) and (parsed := parse_amount(word.text)):
        return parsed[0] * (parsed[1] or 1)
    return None


def _end_balances(line: list[Word], below: list[Word]) -> dict[str, int]:
    """The opening and closing balances a line outside the table prints, each just after its name
    ("Closing Balance as on 04/12/2026 : Rs. 1,234.00") or under it, where a line of names has a
    line of amounts below."""
    found: dict[str, int] = {}
    for i, (first, second) in enumerate(zip(line, line[1:])):
        label = _END_LABEL.match(f"{first.text} {second.text}")
        if label is None:
            continue
        rest = line[i + 2 :]
        while rest and (_LABEL_FILLER.match(rest[0].text) or parse_date(rest[0].text)):
            rest = rest[1:]
        balance = _signed_amount(rest[0]) if rest else None
        if balance is None and all(parse_amount(w.text) for w in below):
            under = (_signed_amount(w) for w in below if w.x0 < second.x1 and w.x1 > first.x0)
            balance = next((b for b in under if b is not None), None)
        if balance is not None:
            found[label[1].lower()] = balance
    return found


def _ends_meet(rows: list[Row], ends: dict[str, int]) -> bool:
    """Whether the rows lead from the printed opening balance to the first row's balance, and from the
    last row's to the printed closing balance. With no balance on any row, from one end to the other."""
    opening, closing = ends.get("opening"), ends.get("closing")
    running = opening
    printed = [i for i, r in enumerate(rows) if r.balance is not None]
    if printed:
        first, last = printed[0], printed[-1]
        if opening is not None and opening + _net(rows[: first + 1]) != rows[first].balance:
            return False
        running, rows = rows[last].balance, rows[last + 1 :]
    return running is None or closing is None or running + _net(rows) == closing


def _net(rows: list[Row]) -> int:
    return sum(r.credit - r.debit for r in rows)


def read_rows(pages) -> Extraction:
    """`pages` is a sequence of pdfplumber pages."""
    aliases = _alias_index()
    pending: list[_Pending] = []
    columns: list[Column] | None = None
    preamble = ""
    ends: dict[str, int] = {}  # the opening (first printed) and closing (last printed) balances

    current: _Pending | None = None
    open_row: _Pending | None = None  # the row still open at the last non-footer line
    for page_number, page in enumerate(pages):
        raw = page.extract_words(x_tolerance=1.5, y_tolerance=2, keep_blank_chars=False)
        if not raw:
            # A page with no text would leave a gap in the statement: scanned (an image) or damaged.
            raise ParseError("unsupported_layout" if page.images else "unreadable")
        lines = _lines([Word(w["text"], w["x0"], w["x1"], w["top"], w["bottom"]) for w in raw])
        page.close()  # the words are read: drop pdfplumber's objects, or every page's stay in memory

        # The last row of the previous page may carry on at the top of this one: in the first line
        # after this page's header, or in its first line if the page repeats no header. Lines above
        # a repeated header (a page banner) never continue it.
        carried, current, open_row = open_row, None, None
        may_continue = carried is not None and not any(_header(ln, aliases) for ln in lines)
        previous_bottom: float | None = None
        i = 0
        while i < len(lines):
            line, line_index = lines[i], i
            i += 1
            header = _header(line, aliases)
            if header is None and i < len(lines):
                header = _header(_stacked(line, lines[i]), aliases)
                i += header is not None
            if header is not None:
                if columns is None and page_number == 0:
                    preamble = "\n".join(" ".join(w.text for w in ln) for ln in lines[:line_index])
                columns, current = header, None
                may_continue = carried is not None
                continue
            cells = _assign(line, columns) if columns else {}
            day = parse_date(cells.get("date", ""))
            if day is None:
                printed = _end_balances(line, lines[i] if i < len(lines) else [])
                ends = {**ends, **printed, **({"opening": ends["opening"]} if "opening" in ends else {})}
            if columns is None:
                continue
            line_height = max(w.bottom - w.top for w in line)
            if day is not None:
                current = _pending_row(day, cells, _garbled_money(line, columns))
                if current:
                    pending.append(current)
            elif may_continue and _is_continuation(line, cells):
                carried.description = join_wrapped(carried.description, cells["description"])
                current = carried
            elif (
                current is not None
                and _is_continuation(line, cells)
                and previous_bottom is not None
                and line[0].top - previous_bottom <= 0.8 * line_height
            ):
                current.description = join_wrapped(current.description, cells["description"])
            else:
                current = None
            may_continue = False
            previous_bottom = max(w.bottom for w in line)
            if not _FOOTER.match(" ".join(w.text for w in line)):
                open_row = current

    if columns is None:
        raise ParseError("unsupported_layout")
    rows, warnings = _resolve(pending)
    if not _ends_meet(rows, ends) and "balance_mismatch" not in warnings:
        warnings.append("balance_mismatch")
    return Extraction(rows, preamble, warnings)


def _resolve(pending: list[_Pending]) -> tuple[list[Row], list[str]]:
    """Put rows in date order, fill unknown directions from the balance, check the running balance."""
    warnings: list[str] = []
    # Most steps go back in time on a newest-first statement. One wrong date never turns the list round.
    steps = [(a.date > b.date) - (a.date < b.date) for a, b in zip(pending, pending[1:])]
    if sum(steps) > 0:
        pending.reverse()

    # Layouts that mark only debits (a minus, brackets or "Dr") leave credits unmarked.
    unmarked_are_credits = any(p.sign == -1 for p in pending) and not any(p.sign == 1 for p in pending)
    rows: list[Row] = []
    running: int | None = None  # the last printed balance, plus or minus the rows since
    dropped = mismatched = 0
    for p in pending:
        if not p.amount:
            if p.unread and (running is None or p.balance is None):
                dropped += 1  # no balance to show the gap
            if p.balance is not None:
                if running is not None and running != p.balance:
                    mismatched += 1
                running = p.balance
            continue
        sign = p.sign
        if sign is None and running is not None and p.balance is not None:
            sign = 1 if p.balance > running else -1
        if sign is None and unmarked_are_credits:
            sign = 1
        if sign is None:
            dropped += 1
            continue
        debit, credit = (p.amount, 0) if sign < 0 else (0, p.amount)
        if running is not None:
            running += credit - debit
        if p.balance is not None:
            if running is not None and running != p.balance:
                mismatched += 1
            running = p.balance
        rows.append(Row(p.date, p.description, debit, credit, p.balance))
    if dropped:
        warnings.append("rows_skipped")
    if mismatched:
        warnings.append("balance_mismatch")
    return rows, warnings
