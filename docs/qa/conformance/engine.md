# Conformance: engine (quiz, identity, provisional, allocation)

Lane R, 2026-12-23. Base `ws9/batch-8` at `cca2968`. Spec: `docs/engineering/engine-spec.md` (§ below), `CLAUDE.md` §6, `docs/business/conflict-log.md` (CL).

Rules labelled PROPOSED (R1–R13, WS1-13 … 41) are tested as built; their values are not changed here.

Status: **covered** = a test proves it · **added** = test added by lane R · **gap** = differs from the spec · **open** = owner question below.

## Score and classification

| Spec | Rule | Test | Status |
|---|---|---|---|
| §7.1–7.2 | Six components, weights 25/20/10/25/15/5, partial credit | `test/assessment.test.ts` "score components"; §17.6 I1–I12 in `test/golden/spec-vectors.assessment.test.ts` | covered |
| §7.2 | Cash-flow bands inclusive at 1.0/1.1/1.25/1.5 × ref, integer compare | `assessment.test.ts`; parity property `test/parity/assessment.parity.test.ts` | covered |
| §7.3 | N/A and unassessable drop their weight; unknown keeps it at 0 points | `assessment.test.ts` "unknown is never zero" | covered |
| §18 P-8 | 0 ≤ score ≤ 100; applicable weight ≥ 10 | `test/conformance/allocation.conformance.test.ts` P-8 | added |
| §7.4, CLAUDE.md §6.3 | Floors 20/40/60/80 are exclusive; classify on the unrounded score | `identity.conformance.test.ts` "floors are exclusive"; real inputs scoring 60.001 (₹96,010 fund) and 80.0001 (₹1,61,740 fund) land in the upper band, where rounding would drop them | added |
| §7.5 | Float arithmetic in the site's order (bit parity) vs exact rationals | parity tests | open: §20 D-4 (already an owner item) |

## Identity caps

| Spec | Rule | Test | Status |
|---|---|---|---|
| §8.2 | Each of the 10 caps fires on its own condition, with its maximum and `confirm` flag | `test/conformance/identity.conformance.test.ts` "each cap on its own" (16 cases from a cap-free High Roller) | added |
| §8.2 | Most restrictive cap wins: identity = min(band, caps) | same file, property over random answers (400 runs); `test/golden/assessment.golden.test.ts` "most restrictive cap wins" | added |
| §8.4 | `reasons` are exactly the caps at the final identity | same property | added |
| §8.2 | Term N/A and family N/A are not caps | identity conformance | added |
| §8.2 | E exactly 1×/3×/6× S clears the cap (strict <) | identity conformance; `assessment.golden.test.ts` | covered |
| §8.2 | An unknown expense fires `overspend` only if known parts already exceed S | identity conformance | added |
| §8.2, CLAUDE.md §6.3 | Income alone never decides: city and age (the salary band) never change the caps | identity conformance property (200 runs); `assessment.golden.test.ts` ₹10 lakh case | added |
| §8.5 | S = ₹0 reports only `no_income` | identity conformance | added |
| §18 P-9 | E < S ⇒ at most The Grinder; any unknown ⇒ not The High Roller | identity property; P-11 property | added |

## Provisional

| Spec | Rule | Test | Status |
|---|---|---|---|
| §8.3 r1 | Each unknown (salary, 5 expenses, premium with cover, 3 covers, fund, investments) makes the result provisional | identity conformance (12 cases) | added |
| §8.3 r2 | Unsupported age or city, or salary ₹0, is provisional (PROPOSED site; §20 D-7) | identity conformance | added, PROPOSED |
| §8.3 | Nothing unknown and supported ⇒ not provisional | identity conformance | added |
| §18 P-11 | Any unknown ⇒ provisional (property) | allocation conformance P-11 | added |
| §1.2 r4 | An unknown never adds or removes money | identity conformance | added |
| §4.1 r2, §8.3 r1 | A premium counts only when some cover is Yes; with no Yes, an unknown premium is not provisional | Engine: counts the premium it is given, like the site's engine (`identity-engine.cjs`); the rule is UI-side (`levelquiz.js` `premiumOf`). Test pins this. The app's `toEngineAnswers` does **not** apply it | **gap** (app), fixed on `ws8/conf-premium` |

## Allocation and rounding

| Spec | Rule | Test | Status |
|---|---|---|---|
| §4.2, §17.1 | Workbook scenarios 1–16 | `test/golden/allocation.golden.test.ts` | covered |
| §1.3, §17.2 | Rounding only on each rate × S, half up; lines sum exactly | `spec-vectors.assessment.test.ts` §17.2; `allocation.test.ts` "sum to salary" (P-1) | covered |
| §1.3 | Every line is an integer number of paise | allocation conformance | added |
| §18 P-2 | Caps 15%/10%/5–10%, EF gap, Roll cap | `allocation.test.ts` | covered |
| §18 P-3 | E ≥ 6S, S > 0 ⇒ EF 0, Roll rate 10% | allocation conformance | added |
| §18 P-4 | Raising M never raises any line | allocation conformance | added |
| §4.2 | Priority: mandatory → EF → lifestyle → Roll → investment; never borrows | allocation conformance "priority" | added |
| §4.3 | Edge cases (S = 0, M > S, near caps, salary falls below R) | `allocation.test.ts` PR-BRD §08 rows | covered |
| §18 P-5, P-6 | Roll never negative; D5 attribution | `allocation.test.ts` closeRoll, D5 | covered |
| §18 P-12 | Deterministic | allocation conformance | added |

## Plan buckets

| Spec | Rule | Test | Status |
|---|---|---|---|
| §6.1–6.2, CL 61 | 11 categories each map to one bucket; roll-up totals | `test/categories.test.ts`, `test/buckets.test.ts` | covered |

## Bugs found

1. **Premium with no cover (app).** `apps/mobile/src/features/quiz/model/answers.ts` `toEngineAnswers` always passes the premium. Spec §4.1 rule 2: "A premium counts only if at least one insurance answer is Yes". Example: own, family and term cover all "No" and premium "Not sure" gives a provisional result with a `premium_unknown` flag. With a typed ₹2,000, Essentials rises by ₹2,000. The site zeroes it (`premiumOf`) and hides the field. The fix is on `ws8/conf-premium`.

## Owner questions

1. **Premium field with no cover.** The site hides the premium field until some cover is Yes; the app always shows it. Recommendation: hide it, as the site does, so a typed premium is never silently ignored. `prd-v1.md` §4.3 doesn't say. This is a UI change, so it isn't made here.
2. **The API and the premium rule.** The API runs `assess` on the answers the client sends (`apps/api/src/modules/assessment/service.ts`). Recommendation: the API should also apply §4.1 rule 2, so that answers saved before the app fix are read correctly on the next recompute. Alternatively, the engine could own the rule, but that breaks bit parity with the site engine and needs an ENGINE_VERSION bump.
