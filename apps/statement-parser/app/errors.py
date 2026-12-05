"""Error codes of POST /v1/parse. Messages are user-facing: plain and positive (product rule 5)."""

ERRORS: dict[str, tuple[int, str]] = {
    "invalid_request": (400, "Something in the request wasn't right."),
    "not_pdf": (400, "Please upload your statement as a PDF."),
    "unreadable": (400, "We couldn't read this PDF. Try downloading it again from your bank."),
    "password_required": (401, "This PDF has a password. Enter it to continue."),
    "password_incorrect": (401, "That password didn't work."),
    "too_large": (413, "This file is too big. Upload a PDF under 10 MB."),
    "too_short": (422, "Upload at least 3 months."),
    "no_transactions": (422, "We couldn't find any transactions in this statement."),
    "unsupported_layout": (422, "We can't read this statement's layout yet. You can add your spends by hand."),
    "internal_error": (500, "Something went wrong on our side. Please try again."),
}


class ParseError(Exception):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code
        self.status, self.message = ERRORS[code]
