# No-score sweep

> **Status:** run 1, 2026-12-16, on `main` at `2bb52b1` · Owner: WS9 (brief M3 item 12)
> **Rule:** users never see a numeric score, rank, level number or plank count, in any visible text, label, push or share card (plan §3 rule 1; CLAUDE.md §6 rule 1). Push text carries no rupee amount (CLAUDE.md, apps/mobile rules; notifications.md G2).
> **Result: 0 findings** in 5,150 string literals (including JSX text) from 135 files.

## 1. How it runs

```bash
node e2e/sweeps/no-score.mjs                 # exit 1 with file:line for each finding
node --test 'e2e/sweeps/*.test.mjs'          # the sweep's own tests
```

No dependencies. Both run in `ci.yml` on every PR.

## 2. What it reads

| Source | Files | Checks |
|---|---|---|
| App strings | `apps/mobile/src/**/strings/*.ts` | forbidden words |
| Reveal copy helpers | `apps/mobile/src/features/reveal/model/copy.ts` | forbidden words |
| Literal text in screens | every `apps/mobile/src/**/*.tsx` except tests | forbidden words, including JSX text |
| Identity names and taglines | `packages/engine/src/assessment/config.ts` | forbidden words |
| Push copy | `apps/api/src/modules/notifications/catalogue.ts` | forbidden words and rupee amounts |
| OTP SMS | `apps/api/src/modules/auth/otp-sender.ts` | forbidden words and rupee amounts |

**Forbidden:**
- "score";
- "rank", "ranked", "ranking";
- "points";
- "level 3", "Level-3", "lvl3";
- "12 of 20" or "8/20";
- "plank" or "planks".

The shadow token `level1` is not a match.

**Rupee amounts in push and SMS:** "₹" followed by a digit, an `{{amount}}` placeholder, "Rs 500" or "INR 500".

## 3. What it can't see, and what covers it

| Gap | Covered by |
|---|---|
| Text built at run time, e.g. screen-reader labels with amounts in words, the money-rings label (built on `ws9/batch-9`, not on `main`; the bridge label on `main`) | Each screen's own test. WS7's P-Level, P-Plan, P-PlanInputs and P-LevelUp walk every text, label and hint for the same words (`apps/mobile/src/features/bridge/testing/words.ts`) |
| A push filled with what the user typed, e.g. a bill name containing an amount | The dispatcher refuses any filled push that contains a rupee amount (`hasRupeeAmount`, apps/api `notifications/dispatcher.ts`) |
| Share cards | P-Share (money type) is built and its literals are swept (`features/insights/ShareScreen.tsx`); the identity variant isn't built. Re-check the rendered card when image capture lands |
| The admin console | Out of scope: staff only, and it never shows users anything |
| Store listing copy | Checked by hand at M4 (`store-listing/`) |

## 4. Proving it works

- **Self-tests** (`e2e/sweeps/no-score.test.mjs`, 4 tests):
  - every forbidden form is caught;
  - a rupee amount is refused in push but allowed in app text;
  - identity names, "Step 2 of 5", "Find your money level" and `level1` pass;
  - comments are ignored, and JSX text is read.
- **Planted run:**
  - "See level 4 of 5" in `home/strings/en.ts` was caught as `level-number`.
  - "{bill} of ₹500 is due today." in the push catalogue was caught as `push-rupee`.
  - The exit code was 1. Both files were restored.

## 5. Allowlist

Two entries, each with its reason, in `ALLOW` in the script:
- the bridge plank test IDs, which are never shown or read out;
- the dispatcher's `rank` field name, which is never sent.

A new entry needs WS9's review.
