# Conformance: streaks and coins

Lane R, 2026-12-23. Base `ws9/batch-9` at `023754a`. Spec: engine-spec §12.2–12.6, §17.12; `prd-v1.md` §9; conflict log (CL) 14, 15, 33, 34, 70, 75, 95; `CLAUDE.md` §6 rule 7. Code: `packages/engine/src/habits/`, `goals.ts`; `apps/api/src/modules/streaks/`, `coins/`, `referrals/`, `entries/sync.ts`, `goals/`.

Status: **covered** · **added** (lane R) · **open** (owner question) · **known** (labelled difference, waiting on sign-off).

## What counts as a day

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| §12.2 r1, CL 33 | A streak day is an IST day with an entry or a "No spend today" tap | api `streaks/service.ts` (phone-made entries: manual, voice, text) | api `streaks.test.ts`; engine S-16 | covered; question 1 |
| §12.2 r2 | Counted on the logged day (clock-corrected; over 10 min of skew or over 48 h late: the received day) | api `entries/store.ts` | api `streaks.test.ts` S-11 (midnight) | covered |
| §12.2 r3 | The last 3 IST days are closed again; a late entry returns a used freeze | api `streaks/service.ts` | api `streaks.test.ts`; engine S-9, S-10 | covered |

## Freezes cost coins only

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| §12.2 r4, D6, CL 14 | 50 coins, at most 2 held, automatic, no repair, never sold for money | engine `habits/streak.ts`; api `streaks/freezes.ts` | engine `golden/streak.golden.test.ts`, S-6–S-8; api `rewards.test.ts` | covered |
| §12.2 r4, CLAUDE.md §6.7 | No route buys a freeze or theme with money; their requests carry no money field | contract | api `test/unit/coins-no-cash.conformance.test.ts` | added |

## No-spend mark

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| §12.3 r1–2, CL 33 | Today only, no expense that day, once a day; pays 5 coins | engine `habits/no-spend.ts`; api `entries/sync.ts` | engine S-12–S-14, S-17; api `streaks.test.ts` | covered |
| §12.3 r4, CL 70 | A later expense clears the mark and reverses unspent coins only; the streak day stays | engine `no-spend.ts`; api `entries/sync.ts` | engine `no-spend.test.ts`; api `streaks.test.ts` | covered |
| §12.3 r3, CL 75 | The 8-a-month cap counts days whose coins stand; a cleared day never counts for No-Spend Hero | engine `habits/coins.ts`; api `entries/sync.ts` | engine `no-spend.test.ts`, C-2; api `rewards.test.ts` | covered |

## Coins, pending and referral coins

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| §12.4 | Earn table, 200-a-day habit cap, oldest spent first, 12-month expiry; reversal of unspent coins only (CL 34) | engine `habits/coins.ts` | engine `coins.test.ts`, C-1–C-8, P-16 | covered |
| §1.1, PRD §9.2 | Server-authoritative; the phone shows "+N pending" until synced | api `coins/service.ts`; app `features/rewards/model/pending.ts` | api `pending-coins.test.ts`; app `pending.test.ts`, `pending-coins.test.tsx` | covered |
| §12.5, CL 15 | Referral: 100 coins, at most 5 a month, new phone and device, attestation, setup finished | engine `habits/referral.ts`; api `referrals/service.ts` | engine RF-1–RF-3; api `referrals.test.ts` | covered; question 2 |

## Milestones and level rises

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| §12.1 | Goal milestones 25/50/75/100 and their coins | engine `goals.ts`; api `goals/service.ts` | engine G-vectors; api `goals.test.ts` | covered |
| CL 95 | A deposit is background when it arrives over 5 min after it was recorded; N20 follows a level rise it caused | api `goals/policy.ts`, `goals/service.ts` | api `background-deposits.test.ts` (exactly 5 min stays in the app) | covered |
| §12.1 G-9, CL 40 | The goal reward check drops `balance_below_goal` | engine `goals.ts` still returns it; the api ignores it | engine `spec-vectors.tracker.test.ts` | known (engine-spec D-23; CL 40 Proposed) |

## No cash value

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| CLAUDE.md §6.7 | Every coin field in both api documents is a whole count, never named for money; no object pairs coins with a money price or value; no coin description names ₹, rupees, worth or redeem; no route sells or redeems coins or links them to a loan | contract | api `coins-no-cash.conformance.test.ts` | added |
| CLAUDE.md §6.7 | Copy says coins have no cash value and can't be bought, sold or swapped | app `features/rewards/strings/en.ts`, `features/you/strings/en.ts` | app `rewards.test.tsx`, `home/pills.test.tsx` | covered |

## Owner questions

1. **Which entries make a streak day.** The api counts only phone-made entries (manual, voice, text). A bill marked paid in the app (a tap that day that creates an expense) and statement imports don't count. §12.2 rule 1 says "an expense, an income". Recommendation: count "mark bill paid" (the user acted that day) and keep statement imports out (one bulk upload is not a daily habit).
2. **Manual referral approval.** §12.5 pays "only when every check passes", but PRD §9.8 / §13.7 add an A-07 admin approval that pays when attestation failed or was missing. The code follows the PRD. Recommendation: keep A-07 (admin only, audited) and add it to §12.5 as the one exception.
3. **Two kinds of "pending".** The app adds the phone's own estimate ("+N pending" while unsynced) to the server's `pendingCoins` (referrals held for review) and shows one number (PROPOSED). Recommendation: show them separately. A held referral can still be refused, while unsynced coins are almost certain.
