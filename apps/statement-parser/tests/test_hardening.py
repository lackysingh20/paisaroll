"""Robustness and security of POST /v1/parse, through the real sandboxed parse process: size and page
limits, decompression and nesting bombs, timeouts, passwords, temporary files and error bodies.
All statements are synthetic (tests/support/statements.py)."""

import json
import logging
import multiprocessing
import random
import time
import zlib
from io import BytesIO

import pikepdf
import pytest
from fastapi.testclient import TestClient

from app.errors import ERRORS
from app.main import app
from tests.support.statements import build
from tests.test_malformed_inputs import mutate

client = TestClient(app)
STATEMENT = build(1, bank="HDFC", months=6, password=False)
LOCKED = build(5, bank="KOTAK", months=4, password=True)
NARRATION_WORDS = ("EXAMPLE EMPLOYER", "SHARMA STORES", "GUPTA MEDICALS", "PATEL TRADERS", "landlord")


def post(pdf: bytes, **fields):
    files = {"file": ("statement.pdf", pdf, "application/pdf")}
    return client.post("/v1/parse", files=files, data={"today": "2026-12-06", **fields})


def assert_error(response, code: str) -> None:
    status, message = ERRORS[code]
    assert response.status_code == status, response.text
    assert response.json() == {"code": code, "message": message}


def pages(pdf: bytes) -> int:
    with pikepdf.open(BytesIO(pdf)) as doc:
        return len(doc.pages)


def with_content(content: bytes, compress: bool = False) -> bytes:
    """A one-page PDF whose page content stream is `content` (already Flate-compressed if `compress`)."""
    out = BytesIO()
    with pikepdf.new() as doc:
        page = doc.add_blank_page()
        stream = pikepdf.Stream(doc, content)
        if compress:
            stream.write(content, filter=pikepdf.Name.FlateDecode)
        page.obj.Contents = doc.make_indirect(stream)
        doc.save(out)
    return out.getvalue()


# Size and page limits --------------------------------------------------------------------------


def test_a_file_exactly_at_the_size_limit_is_accepted_and_one_byte_more_is_not(monkeypatch):
    padded = STATEMENT.pdf + b"\n%" + b"0" * 1000
    monkeypatch.setattr("app.main.MAX_UPLOAD_BYTES", len(padded))
    assert post(padded).status_code == 200
    assert_error(post(padded + b"0"), "too_large")


def test_a_declared_length_over_the_limit_is_refused_before_reading():
    body = b"x" * 10
    response = client.post(
        "/v1/parse",
        content=body,
        headers={"content-type": "multipart/form-data; boundary=abc", "content-length": str(11 * 1024 * 1024)},
    )
    assert_error(response, "too_large")


def test_page_limit_is_inclusive(monkeypatch):
    count = pages(STATEMENT.pdf)
    monkeypatch.setenv("PARSER_MAX_PAGES", str(count))  # read again by the parse process
    assert post(STATEMENT.pdf).status_code == 200
    monkeypatch.setenv("PARSER_MAX_PAGES", str(count - 1))
    assert_error(post(STATEMENT.pdf), "too_large")


# Bombs and timeouts ----------------------------------------------------------------------------


def _flate_bomb(megabytes: int) -> bytes:
    """A content stream that inflates to `megabytes` MB of spaces but is about a thousandth of that."""
    packer = zlib.compressobj(9)
    chunk = b" " * (1024 * 1024)
    return b"".join(packer.compress(chunk) for _ in range(megabytes)) + packer.flush()


def test_a_decompression_bomb_is_stopped_by_the_memory_cap(monkeypatch):
    monkeypatch.setattr("app.sandbox.MAX_MEMORY_BYTES", 400 * 1024 * 1024)
    bomb = with_content(_flate_bomb(1200), compress=True)
    assert len(bomb) < 2 * 1024 * 1024
    started = time.monotonic()
    assert_error(post(bomb), "unreadable")
    assert time.monotonic() - started < 5  # the memory cap stopped it, not the 20 s time limit
    assert client.get("/health").json() == {"status": "ok"}
    assert not multiprocessing.active_children()


def test_deeply_nested_objects_fail_cleanly():
    nested = b"[" * 200_000 + b"]" * 200_000
    assert_error(post(with_content(b"BT " + nested + b" TJ ET")), "unreadable")


def test_a_slow_parse_is_killed_and_leaves_no_process(monkeypatch):
    monkeypatch.setattr("app.sandbox.PARSE_TIMEOUT_SECONDS", 1)
    text = b"BT /F1 6 Tf " + b"".join(b"1 0 0 1 %d %d Tm (x) Tj " % (i % 500, i % 700) for i in range(400_000)) + b" ET"
    started = time.monotonic()
    assert_error(post(with_content(text, compress=False)), "unreadable")
    assert time.monotonic() - started < 5  # unbounded, this PDF takes about 20 s
    assert not multiprocessing.active_children()


# Passwords, temporary files, error bodies -------------------------------------------------------


def test_the_password_is_never_logged_or_printed(caplog, capfd):
    caplog.set_level(logging.DEBUG)
    secret = LOCKED.password
    responses = [
        post(LOCKED.pdf, password=secret),
        post(LOCKED.pdf, password=secret + "x"),
        post(mutate(LOCKED.pdf, random.Random(1)), password=secret),
        post(b"not a pdf", password=secret),
    ]
    assert responses[0].status_code == 200
    out, err = capfd.readouterr()  # file-descriptor level: includes the parse process's output
    for text in (caplog.text, out, err, *(r.text for r in responses)):
        assert secret not in text


def test_no_temporary_file_is_left_by_any_outcome(tmp_path, monkeypatch):
    monkeypatch.setenv("TMPDIR", str(tmp_path))  # the parse process inherits it
    post(STATEMENT.pdf)
    post(LOCKED.pdf, password=LOCKED.password)
    post(LOCKED.pdf)
    post(mutate(STATEMENT.pdf, random.Random(7)))
    monkeypatch.setattr("app.sandbox.PARSE_TIMEOUT_SECONDS", 0)
    post(STATEMENT.pdf)
    assert list(tmp_path.iterdir()) == []


@pytest.mark.parametrize("case", range(12))
def test_error_bodies_carry_only_the_documented_message(case, caplog, capfd):
    caplog.set_level(logging.DEBUG)
    response = post(mutate(STATEMENT.pdf, random.Random(1000 + case)))
    body = response.json()
    if response.status_code != 200:
        assert body == {"code": body["code"], "message": ERRORS[body["code"]][1]}
    else:
        assert set(body) >= {"transactions"}
    out, err = capfd.readouterr()
    for word in NARRATION_WORDS:
        assert word not in caplog.text and word not in out and word not in err


def test_an_unexpected_error_is_generic_and_logged_by_type_only(monkeypatch, caplog):
    def boom(*args, **kwargs):
        raise ValueError("SHARMA STORES 1,234.00 " + LOCKED.password)

    monkeypatch.setattr("app.main.parse_isolated", boom)
    caplog.set_level(logging.DEBUG, logger="statement_parser")
    from app.logs import JsonFormatter

    response = TestClient(app, raise_server_exceptions=False).post(
        "/v1/parse", files={"file": ("s.pdf", STATEMENT.pdf, "application/pdf")}, data={"password": LOCKED.password}
    )
    assert_error(response, "internal_error")
    lines = [JsonFormatter().format(r) for r in caplog.records if r.name == "statement_parser"]
    assert any(json.loads(line).get("exception_type") == "ValueError" for line in lines)
    for line in lines:
        assert "SHARMA" not in line and LOCKED.password not in line
