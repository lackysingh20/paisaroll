# Where the engine rounds

Every rounding in `packages/engine/src`, and the line of [`engine-spec.md`](engine-spec.md) that allows it. Everything else is exact integer paise. "Half-up" means an exact half goes up.

## Allowed by a line in the spec

| Where | What is rounded | How | Spec |
|---|---|---|---|
| `money.ts` `percentOf` | A rate × an amount: the plan's 15%, 10%, 5% and 10% lines (`allocation.ts`), and the Roll step's 5% (`assessment/steps.ts`) | Half-up to the paisa | §1.3 "Rate × amount"; §9.2 |
| `money.ts` `toRupeesRounded`, used by `formatInr`, `formatInrCompact` and `amountToWords` | Rupees on screen | Half away from zero to the rupee | §1.3 "Display"; §16.2 rule 1; §16.4 |
| `money.ts` `formatInrCompact` | Lakh and crore in short form | Half-up to one decimal | §16.3 (the number of digits is open: §20 D-2) |
| `emi.ts` `emi` | The EMI. Total and interest follow from the rounded EMI | Half-up to the rupee | §16.1 |
| `emi.ts` `emiShareOfSalaryPercent` | EMI as a share of salary | Half-up to a whole percent | §16.1, the tip |
| `benchmarks.ts` `ageBand` | Age | Down to a whole year | §3.3 |
| `benchmarks.ts` `referenceEssentials` | The reference amount between two anchors | Half-up to the paisa | §3.7 rule 4 |
| `goals.ts` `monthlyTarget` | Save every month | Up to the rupee, so the goal is met | §12.1 |
| `goals.ts` `dailyTarget` | A day | Half-up to the rupee | §12.1 |
| `goals.ts` `monthsLeft` | Months to the goal date | A part month counts as one | §12.1 |
| `assessment/milestone.ts` | Months to a milestone | Up to a whole month | §8.6 rule 3 |
| `tracker.ts` `perDay` | ₹ a day | Down to the paisa, so the days never add up to more than what is left | §11.5 rule 3 |
| `insights.ts` `daysOfWork` | Days of work | Half-up to one decimal | §13.2 |
| `insights.ts` `vsUsual` | Change against the usual | Half-up to a basis point | §13.2 |

## No line in the spec

Each is a small choice the code makes. None is known to be wrong; the spec needs a line for each, or a different rule.

| Where | What is rounded | How | Effect |
|---|---|---|---|
| `money.ts` `rupees` | A typed amount with more than two decimals (`parser.ts` too) | To the nearest paisa | Under a paisa |
| `assessment/steps.ts` | Months of salary the emergency fund covers | Half-up to one decimal | Display: 2.95 months reads 3.0 |
| `analytics/buckets.ts` `dailyPlanOf` | The daily plan behind the day map | Down to the paisa | Under a paisa a day |
| `analytics/goal-tip.ts` | The typical spend (the middle of two), the saving a month, and the days to the goal | Down to the paisa, down to the rupee, up to the day | The tip promises slightly less, never more |
| `analytics/money-type.ts` | The shares and the weekend ratio in the proof line | Half-up to a basis point, or one decimal | Display only: the type is chosen on exact amounts |
| `analytics/money-type.ts`, Comeback Kid | Its 15% test reads `vsUsual`'s **rounded** change | Half-up to a basis point | A drop of 14.996% passes. §1.3 "Comparisons" says never to compare through rounded values |

### Draft lines for the spec (PROPOSED, for the owner)

Text to paste into [`engine-spec.md`](engine-spec.md) once approved. Lines 1 to 5 describe the code as it is today, so nothing changes for users. Line 6 is a choice.

1. **§15.1, after the amount forms.** "An amount typed with more than two decimals is rounded to the nearest paisa: ₹99.999 is ₹100.00."
2. **§9.2, the emergency step.** "Months covered = `roundHalfUp(E × 10 ÷ S)`, shown with one decimal: 2.95 months shows as 3.0. Display only: the caps of §8.2 compare the exact amounts."
3. **§13.4, day map.** "The daily plan = (Daily needs + Lifestyle) ÷ the days in the cycle, rounded down to the paisa."
4. **§13.3, goal tip.** "With an even number of spends, the typical spend is the average of the middle two, rounded down to the paisa. The extra saving a month is rounded down to the rupee, and the days to the goal are rounded up, so the tip never promises more than the user would get."
5. **§13.5, money type.** "The type is chosen on exact amounts. The proof line's shares are rounded half-up to 0.01%, and the weekend ratio half-up to one decimal, for display only."
6. **§13.5, Comeback Kid.** Recommended: "The 15% drop is tested on the exact amounts: `(usual − now) × 100 ≥ 15 × usual`." Today the test reads the rounded change, so a drop of 14.996% passes. The recommended text needs a small code change, and keeps to §1.3 "Comparisons". The other choice is to write down today's rule: "The 15% drop is tested on the change rounded to 0.01%."

## Exact, though they use a rounding function

- `fractionToBps` reads the workbook's 0.15 as 1500; every rate in the data is a whole number of basis points.
- `anchorEssentials` in `benchmarks.ts`: whole rupees × whole percent.
- `daysBetween` in `dates.ts`: both dates are midnight UTC.
- The words and digit grouping in `money.ts` split a whole number.
- On-Track Saver counts full weeks, and `addMonths` and `clampedDate` count whole months.

The internal score isn't rounded at all: it is kept in floating point, in the live site's order (§7.5).

## Where the live site rounds and the engine doesn't

The site compares what a user invests and spends on Lifestyle with a plan already rounded to the rupee. The engine compares with the exact plan (§1.3 "Comparisons"). Within a rupee of the line the bridge can show a different obstacle: at a salary of ₹3,60,975 the Lifestyle line is ₹36,097.50, so ₹36,098 of Lifestyle is over it in the engine and level with it on the site. The random parity test meets such an input now and then. Which side should change is an open owner question.
