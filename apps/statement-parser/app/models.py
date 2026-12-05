"""In-memory data passed between the parser stages. Nothing here is persisted."""

from dataclasses import dataclass
from datetime import date


@dataclass
class Row:
    """One statement row as read from the PDF. Amounts are absolute paise."""

    date: date
    description: str
    debit: int
    credit: int
    balance: int | None


@dataclass
class Txn:
    date: date
    description: str  # raw; only ever returned masked
    amount_paise: int
    direction: str  # "debit" | "credit"
    balance_paise: int | None
    category: str | None
    kind: str | None  # debits: spend | savings | card_payment | cash | self_transfer; credits: None
    merchant: str
    payee_key: str = ""
    is_salary: bool = False
    bill_key: str | None = None


@dataclass(frozen=True)
class Period:
    start: date
    end: date
