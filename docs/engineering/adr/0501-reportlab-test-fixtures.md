# 0501: reportlab for synthetic statement fixtures (dev only)

- **Status:** Accepted (WS5)
- **Date:** 2026-12-05

**Decision.** Add `reportlab` (BSD) as a **dev-only** dependency of `apps/statement-parser`. Test code uses it to draw synthetic bank-statement PDFs in memory: each bank layout, multi-page tables, wrapped descriptions, Indian number formats. We have no real anonymised statements yet, and a real statement must never be committed. Password-protected fixtures are made with `pikepdf`, which is already approved. `reportlab` is not in the runtime image.
