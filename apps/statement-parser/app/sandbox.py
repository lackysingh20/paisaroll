"""Runs each parse in a short-lived child process, so a hostile PDF (decompression bomb, pathological
layout) is killed after PARSE_TIMEOUT_SECONDS and capped at MAX_MEMORY_BYTES.

"spawn" needs no writable filesystem (forkserver needs a socket file) and is safe to start from a
threaded server. Data moves over an anonymous pipe; nothing is written to disk.
"""

import logging
import multiprocessing
from datetime import date
from multiprocessing.connection import Connection

from app.config import MAX_MEMORY_BYTES, PARSE_TIMEOUT_SECONDS
from app.errors import ParseError

_context = multiprocessing.get_context("spawn")


def _limit_memory(limit: int) -> None:
    try:
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (limit, limit))
    except (ImportError, ValueError, OSError):
        pass  # not enforceable on this OS (macOS dev); Cloud Run (Linux) enforces it


def _work(conn: Connection, data: bytes, password: str | None, today: str, memory_limit: int) -> None:
    logging.disable(logging.CRITICAL)  # third-party libraries must not log statement content
    try:
        _limit_memory(memory_limit)
        from app.pipeline import parse_document

        conn.send(("ok", parse_document(data, password, date.fromisoformat(today))))
    except ParseError as error:
        conn.send(("error", error.code))
    except BaseException:
        conn.send(("error", "unreadable"))  # never pass on the exception: it could quote content
    finally:
        conn.close()


def parse_isolated(data: bytes, password: str | None, today: date) -> dict:
    receiver, sender = _context.Pipe(duplex=False)
    process = _context.Process(
        target=_work, args=(sender, data, password, today.isoformat(), MAX_MEMORY_BYTES), daemon=True
    )
    process.start()
    sender.close()
    try:
        if not receiver.poll(PARSE_TIMEOUT_SECONDS):
            raise ParseError("unreadable")
        status, payload = receiver.recv()
    except (EOFError, OSError):
        raise ParseError("unreadable") from None  # the child died, e.g. at the memory cap
    finally:
        receiver.close()
        if process.is_alive():
            process.kill()
        process.join(timeout=5)
    if status == "error":
        raise ParseError(payload)
    return payload
