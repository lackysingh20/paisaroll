"""Response shapes, for FastAPI's generated OpenAPI (the reference contract)."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Category = Literal["food", "eating_out", "travel", "shopping", "bills", "rent", "family", "emis", "health", "fun", "other"]
Kind = Literal["spend", "savings", "card_payment", "cash", "self_transfer"]
ErrorCode = Literal[
    "invalid_request",
    "not_pdf",
    "unreadable",
    "password_required",
    "password_incorrect",
    "too_large",
    "too_short",
    "no_transactions",
    "unsupported_layout",
    "internal_error",
]


class StatementPeriod(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    from_: date = Field(alias="from", description="First day covered (after trimming to 6 months).")
    to: date = Field(description="Last day covered.")


class Transaction(BaseModel):
    date: date
    description_masked: str = Field(description="Narration with account/card/phone numbers and UPI handles cut to their last 4 characters.")
    amount_paise: int = Field(ge=0)
    direction: Literal["debit", "credit"]
    balance_paise: int | None = Field(description="Running balance after this row; negative if overdrawn; null if the row had none.")
    category: Category | None = Field(description="Spend category for spend debits; null for credits and non-spend debits.")
    kind: Kind | None = Field(description="Debits only: spend, or a non-spend kind left out of the pattern. Null for credits.")
    is_salary: bool
    bill_key: str | None = Field(description="The `key` of the bill this payment belongs to.")


class Salary(BaseModel):
    amount_paise: int = Field(description="The latest salary credit.")
    day_of_month: int = Field(ge=1, le=31, description="Typical payday; 29–31 means month end, clamp to the month's length.")


class Bill(BaseModel):
    key: str
    name: str
    amount_paise: int = Field(description="The latest payment.")
    day_of_month: int = Field(ge=1, le=31)
    category: Category


class MonthlyTotal(BaseModel):
    month: str = Field(pattern=r"^\d{4}-\d{2}$")
    debit_paise: int = Field(description="Spend debits in the calendar month.")
    partial: bool = Field(description="The statement covers only part of this month.")


class CategoryAmount(BaseModel):
    category: Category
    amount_paise: int = Field(description="Monthly average, rounded up to ₹500.")


class TopCategory(BaseModel):
    category: Category
    amount_paise: int = Field(description="Monthly average, to the paisa.")
    percent: int = Field(ge=0, le=100, description="Share of all spend, rounded.")


class Pattern(BaseModel):
    average_monthly_debit_paise: int
    monthly_totals: list[MonthlyTotal]
    average_by_category: list[CategoryAmount]
    top_categories: list[TopCategory] = Field(max_length=4)


class ParseResult(BaseModel):
    bank: Literal["HDFC", "SBI", "ICICI", "AXIS", "KOTAK", "OTHER"]
    period: StatementPeriod
    months_covered: int = Field(ge=3, le=6)
    transactions: list[Transaction]
    salary: Salary | None
    bills: list[Bill]
    pattern: Pattern
    closing_balance_paise: int | None = Field(description="Only if the statement ends 0–7 days before `today`.")
    warnings: list[Literal["trimmed_to_6_months", "balance_mismatch", "rows_skipped"]]


class ErrorBody(BaseModel):
    code: ErrorCode = Field(description="One of the codes in app/errors.py.")
    message: str = Field(description="Plain, user-facing text.")
