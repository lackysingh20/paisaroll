# Conformance: salary cycles

Lane R, 2026-12-23. Base `ws9/batch-9` at `023754a`. Spec: engine-spec §11 (§11.2 cycle, §11.7 late entries), §17.10; conflict log (CL) 63, 73, 83, 106 Q6. Code: `packages/engine/src/tracker.ts`, `dates.ts`; `apps/api/src/modules/cycle-close/`, `entries/sync.ts`, `goals/service.ts`, `statements/service.ts`.

Every api file named below passed on this base, against a local Postgres 16.

Status: **covered** · **added** (lane R) · **open** (owner question).

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| §11.2 r1–3, T-1–T-3 | A salary day of 29–31 falls on the last day of a short month; a cycle runs from salary day to the day before the next one | engine `tracker.ts`, `dates.ts` `clampedDate` | engine `tracker.test.ts` (incl. property P-15); `golden/spec-vectors.tracker.test.ts` | covered |
| §11.2 | Cycle close for salary days 28–31 and the last day of February | api `cycle-close/service.ts` | api `cycle-close.test.ts` | covered |
| Cycle close | 00:10 IST, idempotent; cycle coins decided once | api `jobs/cycle-close.ts`, `cycle-close/service.ts` | api `cycle-close.test.ts` | covered |
| §11.7 r1–2, CL 63 | An entry dated in the cycle just closed is accepted while received on or before salary day + 6 (IST) | engine `entryDateStatus`, `LATE_ENTRY_DAYS`; api `entries/sync.ts` | engine `tracker.test.ts` (P-23); api `sync.test.ts` (23:30 IST on day + 6 accepted, 00:01 on day + 7 refused) | covered |
| §11.7 r3–5, T-16 | A late entry updates plan vs actual and the Roll, moves the next Roll opening, marks the read; money type and grade stay locked | api `cycle-close/late.ts` | api `late-entries.test.ts`, `late-salary.test.ts` | covered |
| CL 106 Q6 | A deposit dated in the cycle just closed gets the same 7-day allowance; withdrawals stay in the current cycle | api `goals/service.ts` | api `goals.test.ts` "taken until salary day + 6" | covered |
| CL 106 Q6 | A late deposit marks the closed cycle's read; it isn't a spend, so the Roll doesn't move | api `goals/service.ts` → `applyLateEntries` | api `late-entries.test.ts` "a late goal deposit marks the closed read" | added |
| CL 83 | Deleting statement data after the window leaves the closed cycle final; inside it, the cycle is worked out again | api `statements/service.ts` | api `statements.test.ts` "statement data dated in the closed cycle (CL 83)" | covered |
| CL 73 | Salary days count from after tracker setup (first grade on the 4th) | engine `analytics/grade.ts` | engine vectors GR-1, GR-1a | covered |

## Owner questions

1. **§11.7 rule 2 still says PROPOSED.** The window (last day = salary day + 6) is decided by CL 63 and CL 83. Recommendation: drop the PROPOSED label in engine-spec §11.7 rule 2 and G26 (a doc change for the orchestrator).
