# Conformance: goals

Lane R batch 3, 2026-12-23. Base `ws9/batch-9` at `e384b09b`. Spec: engine-spec §12.1, §11.3, §17.12; `prd-v1.md` §7 (and §4.10 rule 9); conflict log (CL) 34, 39, 40, 63, 95, 103, 106. Code: `packages/engine/src/goals.ts`; `apps/api/src/modules/goals/*`, `tracker/service.ts`; `apps/mobile/src/features/goals/*`.

Status: **covered** · **gap** (differs from the spec) · **open** (owner question) · **known** (labelled difference).

## Pace and milestones

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| ES §12.1, G-4 | Months left: a part month counts as one, at least 1 | engine `goals.ts` | engine G-4, `goals.test.ts` | covered |
| ES §12.1, G-1–G-3; PRD §7.7 AC1 | Monthly target rounded up; daily = monthly ÷ 30, half up | engine `goals.ts`; api `goals/service.ts` | engine G-1–G-3; api `goals.test.ts`; app `goals/model/goals.test.ts` | covered |
| G-5; PRD §7.6 r4 | Milestones 25/50/75/100, first crossing only | engine `goals.ts`; api `goals/service.ts` | engine G-5; api `goals.test.ts` | covered |
| PRD §7.6 r4, AC3 | Milestone coins 25/50/75 only for targets of ₹2,000 or more | engine `goals.ts`; api `goals/service.ts` | engine `goals.test.ts`; api `goals.test.ts` | covered |
| ES §12.1, G-6–G-8 | Goal reward checks: age ≥ 30 days, target ≥ ₹2,000, 4 deposit days, balance ≤ 7 days old | engine `goals.ts`; api `goals/service.ts` | engine G-6–G-8; api `goals.test.ts` | covered |
| G-9, CL 40 | `balance_below_goal` dropped | engine still returns it; the api ignores it | engine G-9 | known (engine-spec D-23; CL 40 Proposed) |
| G-10, CL 34; PRD r6 | Reversal within 30 days, unspent coins only | engine `goals.ts`; api `goals/service.ts` | engine G-10; api `goals.test.ts` | covered |
| PRD §7.7 AC5 | Lowering the target after the 250-coin reward reverses it | The reward comes only with 100%, which also sets `achieved`, and an achieved goal can't be edited (409 `goal_not_active`) | — | open: question 2 |

## Emergency-fund suggestion, deposits, achieved, take-out, level change

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| PRD §7 r1 | Emergency fund only on acceptance; opening = quiz Step 4 and is not a deposit | api `goals/service.ts` | api `goals.test.ts` | covered |
| PRD §7 r1 (Proposed) | Target steps 1× → 3× → 6× S | api `goals/service.ts`, `goals/policy.ts` | api `goals.test.ts` | covered; question 5 |
| PRD §7.4 | Suggested mode: monthly = the plan's Emergency line, ETA read-only | api `goals/service.ts` | api `goals.test.ts`; app `goals.test.tsx` | covered |
| PRD §4.10 r9 | E = the emergency-fund goal's saved amount | api `assessment/service.ts`, `goals/service.ts` | api `goals.test.ts` | covered |
| PRD r7, AC7 | An emergency-fund deposit re-runs the assessment; a level change opens P-LevelUp | api `goals/service.ts` | api `goals.test.ts` (incl. "taking money out of the emergency fund … can lower the level"); app `goals.test.tsx` | covered |
| PRD r2, AC2 | Emergency fund + 5 custom goals | api `goals/service.ts` | api `goals.test.ts`; app `goals.test.tsx` | covered |
| PRD §7.4 | Target ₹500–₹50,00,000, name 2–30 characters; by when 3/6/12 months, no date picker (CL 106 Q19) | contract; app `GoalEditScreen.tsx` | app `goals.test.tsx` | covered in the app; the api accepts any `targetDate` (question 6) |
| PRD §7.5, CL 63, CL 106 Q6 | Deposit dated in this cycle, or the cycle just closed for 7 days | api `goals/service.ts` | api `goals.test.ts`, `late-entries.test.ts` | covered |
| PRD §7.5, CL 103 | Take-out ≤ saved, online only; deposits queue offline | api `goals/service.ts`; app `DepositScreen.tsx` | api `goals.test.ts`; app `deposit-queue.test.tsx`, `goals.test.tsx` | covered |
| CL 95; PRD r8 | Background (over 5 min late) → N15/N20; otherwise the in-app sheet, no haptic | api `goals/service.ts`, `goals/policy.ts`; app outbox | api `background-deposits.test.ts`; app `deposits.test.ts`, `milestone-host.test.tsx` | covered |
| PRD §7.2–7.3 | Achieved: badge, "You did it", collapsed group | api `goals/service.ts`; app | app `goals.test.tsx` | covered |
| api.md r8 | Deposit idempotency | api `goals/service.ts` | api `goals.test.ts` | covered |
| ES §11.3, PRD r3 AC8, CL 39 | A deposit lowers the spending balance by its amount (withdrawals raise it) | The api's balance counts expenses and income only (`entries/store.ts`; `tracker/service.ts` says so), while the planned set-aside does drop by the deposit | — | **gap**: question 1 |

## Owner questions

1. **Goal deposits and the balance (high).** Engine-spec §11.3 and PRD §7 AC8: "a deposit of ₹2,000 … the spending balance falls by ₹2,000". The server's balance ignores goal deposits ("aren't in it until the engine models them"), but the planned set-aside for the cycle drops by the deposit. So a ₹2,000 deposit **raises** "left until salary" and the ₹ a day by ₹2,000, telling the user they can spend money they just put away. That is wrong under either meaning of balance (CL 39 is still Proposed). Recommendation: approve CL 39 and have WS1 model goal deposits and withdrawals in `currentBalance` (engine, used by the phone and the api alike). Until then, stop subtracting custom-goal deposits from the set-aside, so "left until salary" doesn't grow.
2. **PRD §7.7 AC5 can't happen.** The 250-coin reward needs 100%, which makes the goal achieved, and achieved goals can't be edited. Recommendation: drop AC5 (lowering a target then reverses only milestone coins, which is tested).
3. **What a reversal covers.** The code reverses milestone and goal-achieved coins alike; PRD r6 says "a reward". Recommendation: confirm both.
4. **Achieved goals.** They refuse deposits and take-outs; the only way to get the money back is to delete the goal. Recommendation: allow "Take money out" on an achieved goal.
5. **Emergency-fund steps.** An intermediate step's 100% is never celebrated, milestones don't fire again for later steps, and the steps don't follow a salary change (Proposed policy). Recommendation: celebrate each step's 100% in the app (no coins), and recompute the steps on a salary change.
6. **Custom-goal date.** Only the app enforces 3/6/12 months; the api accepts any date, past ones included. Recommendation: the api refuses a past `targetDate`.
