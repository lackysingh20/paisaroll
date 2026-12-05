"""PaisaRoll statement parser: internal FastAPI service (Cloud Run, internal ingress, IAM auth).

The uploaded PDF is held in memory only and parsed in a short-lived child process. Nothing about
a statement is logged or kept. Rules only: no AI or third party sees it (D7).
"""

import logging
import re
import time
import uuid
from datetime import date, datetime, timedelta, timezone

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse

from app.config import MAX_UPLOAD_BYTES
from app.errors import ParseError
from app.logs import logger
from app.pdfio import check_is_pdf
from app.sandbox import parse_isolated
from app.schemas import ErrorBody, ParseResult
from app.upload import read_form

IST = timezone(timedelta(hours=5, minutes=30))
_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{8,64}$")
_ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

app = FastAPI(
    title="PaisaRoll statement parser",
    version="1.0.0",
    description="Internal only. Reads a bank-statement PDF in memory; stores nothing. Money is integer paise.",
)


@app.middleware("http")
async def request_log(request: Request, call_next):
    supplied = request.headers.get("x-request-id", "")
    request_id = supplied if _REQUEST_ID.match(supplied) else uuid.uuid4().hex
    request.state.error_code = None
    started = time.monotonic()
    response = await call_next(request)
    response.headers["X-Request-Id"] = request_id
    fields = {
        "request_id": request_id,
        "method": request.method,
        "path": request.url.path,
        "status": response.status_code,
        "duration_ms": round((time.monotonic() - started) * 1000),
    }
    if request.state.error_code:
        fields["error_code"] = request.state.error_code
    logger.info("request", extra={"fields": fields})
    return response


@app.exception_handler(ParseError)
async def parse_error(request: Request, error: ParseError) -> JSONResponse:
    request.state.error_code = error.code
    return JSONResponse(status_code=error.status, content={"code": error.code, "message": error.message})


@app.exception_handler(Exception)
async def unexpected_error(request: Request, error: Exception) -> JSONResponse:
    logger.error("unexpected error", exc_info=error)  # type only; see JsonFormatter
    return await parse_error(request, ParseError("internal_error"))


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


_ERRORS = {
    400: "`not_pdf`, `unreadable`, `invalid_request`",
    401: "`password_required`, `password_incorrect`",
    413: "`too_large`",
    422: "`too_short`, `no_transactions`, `unsupported_layout`",
}

_REQUEST_BODY = {
    "required": True,
    "content": {
        "multipart/form-data": {
            "schema": {
                "type": "object",
                "required": ["file"],
                "properties": {
                    "file": {"type": "string", "format": "binary", "description": "The statement PDF, max 10 MB."},
                    "password": {"type": "string", "description": "PDF password, if any. Never logged or kept."},
                    "today": {"type": "string", "format": "date", "description": "YYYY-MM-DD in Asia/Kolkata. Default: today in India."},
                },
            }
        }
    },
}


@app.post(
    "/v1/parse",
    response_model=ParseResult,
    responses={status: {"model": ErrorBody, "description": codes} for status, codes in _ERRORS.items()},
    openapi_extra={"requestBody": _REQUEST_BODY},
)
async def parse(request: Request) -> dict:
    form = await read_form(request, MAX_UPLOAD_BYTES)
    data = form.get("file")
    if data is None:
        raise ParseError("invalid_request")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ParseError("too_large")
    check_is_pdf(data)
    password = form.get("password", b"").decode("utf-8", errors="replace") or None
    today = _today(form.get("today", b"").decode("ascii", errors="replace"))
    return await run_in_threadpool(parse_isolated, data, password, today)


def _today(value: str) -> date:
    if not value:
        return datetime.now(IST).date()
    try:
        if not _ISO_DATE.match(value):
            raise ValueError
        return date.fromisoformat(value)
    except ValueError:
        raise ParseError("invalid_request") from None


logging.getLogger("statement_parser").setLevel(logging.INFO)
