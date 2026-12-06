# ADR 0009: Rules-only parsing

- **Status:** Accepted — 2026-12-05
- **Date:** 2026-12-05
- **Owner:** Orchestrator

## Context

- D7: parsing is **rules only**; no AI provider sees voice or text entries or statements.
- Statement PDFs are processed in memory and never stored (SH §18.2).
- Voice and text add in Hinglish and English are V1 features (C3, D10).

## Decision

- **Text entries** ("Aaj 240 ka lunch", "Lunch 250, auto 80", "kal 500 petrol") are parsed by a deterministic Hinglish/English parser in `@paisaroll/engine`, on the phone and on the server (plan §6).
- **Voice entries** become text through the phone's speech recogniser, then go through the same parser. **Proposed:** request on-device recognition where the platform offers it, so audio doesn't leave the phone ([security §6](../security.md#6-data-protection)).
- **Statements** are parsed by the Python service (`statement-parser`): bank templates plus a generic fallback, pdfplumber and pikepdf, in memory, in an isolated child process with time and memory limits ([statement-parser.md](../statement-parser.md), WS5).
- Every parse result is shown for editing before it is saved (plan §8 risks: "edit-before-save").
- The dictionary grows from corrections only with the `parser_improvement` consent (not in the contract's consent types yet; pending a contract change), anonymised (plan §8; `docs/compliance/consents.md` §4.4).

## Consequences

- No personal financial text goes to an AI vendor; nothing to disclose or contract for there.
- Accuracy is lower than a model's; the edit step and the correction screen carry that.
- Bank templates stay provisional until anonymised statements from five banks arrive (plan §10; WS5).
- AI-assisted parsing is Phase 2, only with consent and a DPDP review (plan §10).

## Alternatives considered

| Option | Why not |
|---|---|
| LLM parsing | Ruled out by D7 |
| Reading SMS for automatic tracking | Forbidden by product rule 8; Android-only (research, "Facts that change business decisions" 6) |
| Account Aggregator | Phase 2 (plan §10) |

## Sources

Master plan D7, C3, D10, §6, §8, §10; SH §18.2; `docs/engineering/statement-parser.md`; `docs/compliance/consents.md`.
