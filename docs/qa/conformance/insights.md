# Conformance: insights

Lane R batch 3, 2026-12-23. Base `ws9/batch-9` at `74dbdfb`. Spec: `prd-v1.md` §8 (summary, day map, money type, report card, tiles, cooldowns §8.11, monthly read), §9.6 (check-in); engine-spec §13 and §17.13; conflict log (CL) 32, 33, 63, 73, 74, 106 item 4. Code: `packages/engine/src/insights.ts`, `src/analytics/*`; `apps/api/src/modules/insights/*`, `checkins/*`; `apps/mobile/src/features/insights`, monthly read, check-in.

Status: **covered** · **added** (lane R) · **gap fixed** · **open** (owner question) · **known** (labelled difference).

## What is shown when

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| ES §13.1, PRD §8.2 | Tiles need 10 or more expenses in the cycle | api `insights/summary.ts` | api `insights-summary.test.ts` | covered |
| PRD §8.2 | "Add a few more spends" shows only with fewer than 10 spends | app `insights/InsightsView.tsx` shows it whenever `tiles` is empty | app `insights.test.tsx` | open: question 1 |
| PRD §8.11.2 | Early pool before 10 spends | api `insights/today.ts` | api `insights-summary.test.ts` | covered |
| ES §13.3.1, PRD §8.11.3 | Top 2 tiles; never the same tile two cycles running | api `insights/pool.ts` | api `insights-summary.test.ts` | covered |
| PRD §8.11.3 | Home: one a day, never yesterday's, 7-day cooldown (Proposed) | api `insights/pool.ts` (when every insight is resting, the first is shown again) | api `insights-summary.test.ts` | open: question 2 |
| ES §13.3.3 | Goal tip only if the goal comes 2 or more weeks sooner | engine `analytics/goal-tip.ts` | engine `goal-tip.test.ts` | covered |
| ES §13.5 step 1 | Money type unlocks at 10 expenses and 15 days | engine `analytics/money-type.ts` | engine `money-type.test.ts`, MT-4; api `insights.test.ts` | covered; question 3 on what the 15 days count from |
| ES §13.5 steps 3–7 | 90% and 80% rules, ties, Balanced, "also" | engine `analytics/money-type.ts` | engine MT-1–MT-3, `money-type.test.ts` | covered |
| PRD §8.6 | Last 6 months of types | api `insights/service.ts` | api `insights.test.ts` | covered |
| CL 32, CL 73, GR-1 | First grade on the 4th salary day; the setup day isn't salary day 1 | api `insights/facts.ts`; engine `analytics/grade.ts` | api `insights.test.ts` GR-1 | covered |
| CL 73 | From the setup cycle, "N more salary days" counts all 4 | api `insights/facts.ts` sent 3 (the engine counts cycles still to close; the setup cycle never counts) | api `insights.test.ts` "CL 73: in the setup cycle, 4 more salary days" (setup on a salary day, and mid-cycle) | **gap fixed** |
| GR-1a | Joined mid-cycle: first grade on the 5th salary day | The closed read follows GR-1a; the live grade for the open cycle shows on the 4th | api `insights.test.ts` GR-1a | open: question 4 |
| ES §13.6.1, GR-2, GR-3 | Grade bands; categories with no usual spend aren't graded; spend-weighted overall; fix one thing | engine `analytics/grade.ts` | engine GR-2, GR-3, `grade.test.ts` | covered |
| ES §13.8, PRD §9.6 | Check-in: first at a 7-day streak, then Sundays 7 pm; 10 coins once | api `checkins/service.ts` | api `checkins.test.ts`; app `checkin.test.tsx` | covered |

## Cycles and late entries

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| ES §13.6.6, CL 63 | A closed cycle's grade is locked | api `insights/service.ts` `lockedReportCard` | api `insights.test.ts`, `late-entries.test.ts` | covered |
| ES §13.5, CL 63, PRD §8.12 AC 3 | A closed cycle's money type is locked, in every read | Monthly read and `/insights/money-type` history used the stored type; `/insights/summary?cycle=<closed>` recomputed it live | api `insights.test.ts` "a closed cycle keeps the money type it locked with" | **gap fixed** |
| ES §13.7.5, CL 63 | The read is marked "Updated with late entries" and its numbers recomputed | api `cycle-close/late.ts`, `insights/monthly-read.ts` | api `cycle-close.test.ts`, `late-entries.test.ts`; app `monthly-read.test.tsx` | covered |
| PRD §8.2 | Change vs last month only from the 2nd cycle | api `insights/summary.ts` | api `insights-summary.test.ts` | covered |
| ES §13.2 | "vs usual" needs 3 full cycles | api gates the pool, P-Bucket and the grade at 3; engine `vsUsual` and Comeback Kid average what exists | engine IN-3, IN-4 | known (engine-spec D-14) |

## Provisional, unknown and empty

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| ES §13.4, CL 74, DM-1 | No plan: fixed ₹300 / ₹800 bands; the map is never blank | engine `analytics/buckets.ts`; api `insights/service.ts` | engine `buckets.test.ts`; api `insights.test.ts` | covered |
| ES §13.4, CL 33 | `no_spend` only with a standing mark, otherwise `nothing_logged`; a day with nothing logged is unknown, not ₹0 | engine `analytics/buckets.ts`; api `insights/service.ts` | engine `buckets.test.ts` | covered |
| PRD §8.2 | No plan: actuals only, "Find your money level", no Roll card | api `insights/summary.ts`; app `InsightsView.tsx` | api `insights-summary.test.ts`; app `insights.test.tsx` | covered |
| ES §13.2 | Days of work: null without a salary | engine `insights.ts`; api `insights/pool.ts` | engine IN-1, IN-2 | covered |
| CL 106 item 4 | A short first month: "this read covers {n} days" | api `insights/monthly-read.ts`; app strings | api `monthly-read-covered-days.test.ts`; app `monthly-read.test.tsx` | covered; question 5 |
| CLAUDE.md §6.1 | No score or strength in insight bodies | api `insights/pool.ts` `body` drops strength | engine `money-type.test.ts`; api `no-score-responses.test.ts` (schemas) | covered |
| CLAUDE.md §6.4 | Money in integer paise | every `*Paise` field | contract tests | covered |

## Owner questions

1. **"Too little data" vs no tiles.** With 10 or more spends the pool can still be empty (no salary, one spend day, no usual yet), and the app then says "Add a few more spends", which isn't true. Recommendation: the api says why there are no tiles (for example `tilesLocked: true` only under 10 spends), and the app shows the line only then. This is a contract change.
2. **Home cooldown when everything is resting.** When every insight is inside its 7-day cooldown, the code shows the first one again (PROPOSED fallback, pinned by a test). Recommendation: show none that day, so the 7 days hold.
3. **"15 days of data".** The code counts from tracking start; PRD §8.6.1 proposes counting from the first spend. Recommendation: from tracking start, as built. It is simpler, and a user who tracks but rarely spends still gets a type.
4. **GR-1a and the live grade.** For a user who joined mid-cycle, the 4th salary day's read says "building your baseline" while the live Insights grade for the open cycle is already shown. Recommendation: hold the live grade until the first closed grade exists, so both say the same thing.
5. **Short first month, still open.** `coveredDays` is also sent while the short first month is still open, so the past-tense line sits next to "So far this month". Recommendation: send it only once the cycle has closed.
