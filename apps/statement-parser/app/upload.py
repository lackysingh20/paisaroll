"""Reads the multipart request fully in memory, capped in size.

Starlette's own form parser spools uploads over 1 MB to a temporary file on disk, which the
statement rule forbids, so the body is read here and parsed with python-multipart in memory.
"""

from fastapi import Request
from python_multipart.multipart import MultipartParser, parse_options_header

from app.errors import ParseError

FORM_OVERHEAD_BYTES = 64 * 1024


async def read_form(request: Request, max_file_bytes: int) -> dict[str, bytes]:
    content_type, params = parse_options_header(request.headers.get("content-type", ""))
    boundary = params.get(b"boundary")
    if content_type != b"multipart/form-data" or not boundary:
        raise ParseError("invalid_request")
    limit = max_file_bytes + FORM_OVERHEAD_BYTES
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > limit:
        raise ParseError("too_large")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > limit:
            raise ParseError("too_large")

    fields: dict[str, bytearray] = {}
    state: dict = {"field": b"", "value": b"", "name": None}

    def on_header_field(data: bytes, start: int, end: int) -> None:
        state["field"] += data[start:end]

    def on_header_value(data: bytes, start: int, end: int) -> None:
        state["value"] += data[start:end]

    def on_header_end() -> None:
        if state["field"].lower() == b"content-disposition":
            state["name"] = parse_options_header(state["value"])[1].get(b"name", b"").decode("latin-1")
            if state["name"]:
                fields.setdefault(state["name"], bytearray())  # an empty part still counts as sent
        state["field"] = state["value"] = b""

    def on_part_begin() -> None:
        state["name"] = None

    def on_part_data(data: bytes, start: int, end: int) -> None:
        if state["name"]:
            fields.setdefault(state["name"], bytearray()).extend(data[start:end])

    try:
        parser = MultipartParser(
            boundary,
            {
                "on_part_begin": on_part_begin,
                "on_header_field": on_header_field,
                "on_header_value": on_header_value,
                "on_header_end": on_header_end,
                "on_part_data": on_part_data,
            },
        )
        parser.write(bytes(body))
        parser.finalize()
    except Exception:
        raise ParseError("invalid_request") from None
    return {name: bytes(value) for name, value in fields.items()}
