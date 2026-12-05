"""Limits. Values marked PROPOSED are engineering defaults awaiting sign-off; override by env."""

import os


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


MAX_UPLOAD_BYTES = _int("PARSER_MAX_UPLOAD_BYTES", 10 * 1024 * 1024)  # BRD §11.6: 10 MB
MAX_PAGES = _int("PARSER_MAX_PAGES", 50)  # PROPOSED: 6 months is rarely over 30 pages
PARSE_TIMEOUT_SECONDS = _int("PARSER_TIMEOUT_SECONDS", 20)  # PROPOSED: hard kill of the parse process
MAX_MEMORY_BYTES = _int("PARSER_MAX_MEMORY_BYTES", 1024 * 1024 * 1024)  # PROPOSED: parse process cap (Linux)
