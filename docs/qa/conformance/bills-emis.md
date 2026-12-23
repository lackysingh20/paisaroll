# Conformance: bills and EMIs

Lane R batch 3, 2026-12-23. Base `ws9/batch-9` at `e384b09b`. Spec: `prd-v1.md` §6.16–6.19 (bills), `categories.md` §8.5 (card bills), `notifications.md` N07/N08, engine-spec §16.1 and §17.15 (EMI); conflict log (CL) 19, 48, 49, 63, 99. Code: `apps/api/src/modules/bills/*`, `notifications/bill-reminders.ts`; `packages/engine/src/emi.ts`; `apps/mobile/src/features/bills`, `features/emi`.

Status: **covered** · **added** (lane R) · **gap** (differs from the spec) · **open** (owner question).

## Bills

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| PRD §6.17 | Name 2–30 characters, amount ₹1–₹10,00,000, due day 1–31; repeat and remind on by default; category Bills by default | contract (`goals.ts` bill schemas) | app `bills.test.tsx`, `bills/model/bills.test.ts`; api `bills.test.ts` | covered |
| PRD §6.17, §6.18 r1 | Due day 31 is the last day of a short month | api `bills/occurrences.ts` (`clampedDate`) | api `test/unit/bill-occurrences.test.ts` | covered for 31; 29/30 also clamped (question 3) |
| PRD §6.16, PQ-29 | Next due date shown; can be paid early; a missed date stays until the next | api `bills/occurrences.ts` | api `bill-occurrences.test.ts`, `bills.test.ts` | covered |
| PRD §6.16 | Unpaid first by due date; "Paid this cycle" group | api `bills/service.ts` | api `bills.test.ts`; app tests | covered |
| PRD §6.16 | Mark paid adds a spend in the bill's category | api `bills/service.ts` | api `bills.test.ts`; app `bills.test.tsx` | covered |
| api.md r8 | Mark-paid idempotency; refused when already settled | api `bills/service.ts` | api `bills.test.ts` | covered |
| CL 63 | A late paid date: this cycle or the 7-day window, never the future | api `bills/service.ts` | api `bills.test.ts`, `late-entries.test.ts` | covered |
| categories §8.5, CL 48, PRD AC10 | A card bill asks "Did you add these card spends one by one?": Yes → record only; No → one spend | The api supports both (`record`); the app always sends `record: 'spend'` and never asks | api `bills.test.ts` | **gap**: question 1 |
| PRD §6.16 | Skip this month | api `bills/service.ts` | api `bills.test.ts`; app `bills.test.tsx` | covered |
| PRD §6.18 r6 | Unpaid bills due before salary come off "left until salary" | api `bills/service.ts` | api `bills.test.ts` | covered |
| SC1 (batch 2) | Does "mark paid" count as a streak day? | It doesn't (phone-made entries only) | — | open (batch 2 question SC1) |

## Reminders

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| N07/N08, PRD AC8 | N07 two days before, N08 on the day, 10:00 IST; unpaid only; per-bill and group switches | api `notifications/bill-reminders.ts`; Terraform scheduler (Asia/Kolkata) | api `bill-reminders.test.ts` | covered |
| CL 99 | N07/N08 open the bills list | catalogue deep link | api `bill-reminders.test.ts` | covered |
| PRD §6.19 | Two bills on one day: one push each | dedupe key per bill and day | api `bill-reminders.test.ts` "two bills due the same day" | added |
| G2, CL 80 | No amount in the bill reminder text, even in a typed bill name | `rules.ts` `hasRupeeAmount` (white-space fix, batch 1) | api `bill-reminders.test.ts`, `notifications.conformance.test.ts` | covered |
| consents §2 vs notifications §1.1 | Do bill reminders stop when `reminders` is withdrawn? | Class T: only the bills switch stops them | — | open (notifications B3-N1) |

## EMI calculator

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| ES §16.1, E-1–E-6 | EMI formula, nearest rupee, total = EMI × n; r = 0 → P ÷ n | engine `emi.ts` | engine E-1–E-6, `emi.test.ts` | covered (`**` vs repeated squaring is engine-spec D-3) |
| ES §16.1 | Home / personal / card presets | engine `emi.ts` | engine `emi.test.ts`; app `emi/model/calculator.test.ts` | covered |
| ES §16.1 | "This EMI is X% of your salary", half up; none without a salary | engine `emi.ts`; app strings | engine `emi.test.ts`; app `emi.test.tsx` | covered |
| CL 49 (P15) | The "lenders prefer under 40%" sentence is dropped | app strings | app `emi.test.tsx` (no "40%") | covered |
| CL 19 | The loan button stays hidden in V1 | app `EmiScreen` | app `emi.test.tsx` | covered |
| CL 49 | "Add as an EMI reminder" pre-fills an EMI bill with the amount | app | app `emi.test.tsx`, `bills.test.tsx` | covered |

## Notes for the owners of the code (not changed here)

- `packages/engine/src/emi.ts` still exports `LENDER_PREFERRED_EMI_SHARE_BPS`, which nothing uses since CL 49 dropped the sentence. Question: remove it?
- `apps/mobile/src/features/bills/BillsScreen.tsx`'s header says the quiz-EMI prompt is "not built", but it is built and tested.

## Owner questions

1. **Card bills (CL 48, Proposed).** The app never asks "Did you add these card spends one by one?", so paying a card bill whose purchases were logged counts them twice (balance, buckets, Roll). Nothing marks a bill as a card bill, either. Recommendation: approve CL 48, add a "Credit card bill" type to bills (a contract change), and have the app ask on mark-paid for that type only.
2. **Mark paid and the streak.** The same as batch 2's SC1. Recommendation: count it.
3. **Due days 29 and 30.** The PRD defines only "31 = last day"; the code moves every due day to the month's last day when the month is shorter. Recommendation: keep that, and say so in §6.17.
