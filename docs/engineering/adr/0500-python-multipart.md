# 0500: python-multipart for the statement parser

- **Status:** Accepted (WS5)
- **Date:** 2026-12-05

**Decision.** Add `python-multipart` as a runtime dependency of `apps/statement-parser`. FastAPI needs it to read the multipart fields of `POST /v1/parse` (`file`, `password`, `today`). It is FastAPI's documented parser for multipart forms, and the service has no other way to accept a file upload.
