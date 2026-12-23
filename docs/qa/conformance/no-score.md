# Conformance: no score at the api boundary

Lane R, 2026-12-23. Base `ws9/batch-9` at `523ad80`. Rules: `CLAUDE.md` §6 rule 1 ("The API never returns the score"), engine-spec §1.2 rule 5 and §7, `docs/engineering/api.md` rule 2.

Status: **covered** · **added** (lane R) · **open** (owner question).

| Layer | Rule | Test | Status |
|---|---|---|---|
| Engine types | The public result has no score, weight, threshold, points, rank, level or plank count, at any depth | `packages/engine/test/assessment.test.ts` "never leaks the score" (runtime key scan over random inputs) | covered |
| Contract, whole document | No property anywhere is named score, weight, threshold, rank, plank, points, anchors, components or `level` | `packages/contracts/test/openapi.test.ts` | covered |
| Contract, responses | Every operation's response schema in `openapi.json` and `admin-openapi.json`, followed through `$ref`, `allOf`/`anyOf`/`oneOf`, `items` and open maps, has no forbidden property name, no forbidden enum or const value, and no numeric property named like a level, tier, percentile or rating | `apps/api/test/unit/no-score-responses.test.ts` | added |
| Contract, open maps | Each open map (`additionalProperties`) in a response is reviewed: `AppConfig.flags`/`values`, `MoneyTypeCard.proof`, `Insight.values`, admin config. A new one fails until it is reviewed | same file | added |
| Remote config | Admin can publish only `CONFIG_KEY_SPECS` (`checkAgainstSpecs`), and no key names a score, weight, threshold, rank, level, floor, cap, band or points, so `GET /config` can't carry one | same file | added |
| Runtime responses | Every integration response passes through the no-score recorder (forbidden names, `level`) | `apps/api/test/integration/domain/helpers.ts`; bodies parsed strictly by `expectContract` | covered |
| Stored internals | The score is stored in `assessments.internal` for audit and never returned | `apps/api/src/modules/assessment/service.ts` (`bodyOf`); `test/integration/domain/assessment.test.ts` | covered |
| Visible text | No score words in app strings, screens, push or SMS | `e2e/sweeps/no-score.mjs` | covered |

## Checks of the scanner

- It follows `$ref`, and it reaches the real document's nested schemas: a field planted in `Assessment.reasons[]` is reported on `GET /assessment 200`.
- It reports enum values, numeric level names and unreviewed open maps (synthetic schemas).

## Findings

None. On `523ad80` no response schema names or carries a score, weight, threshold, rank or numeric level.

## Owner questions

1. **Cap reasons name the month multiple.** `reasons[].cap` returns `ef1`, `ef3` and `ef6`, and the reveal turns them into "Your emergency fund is below 3 months' salary." (`apps/mobile/src/features/reveal/strings/en.ts`). That is the condition an identity cap uses, so it could be read as a threshold under `CLAUDE.md` §6 rule 1. PR-ID §5's example reason works the same way ("capped by the fund below one month of salary"), and the emergency target (6 months) is already part of the plan. Recommendation: keep it. The rule protects the hidden score and its band floors, not the savings targets the plan already shows. Confirm, or ask for wording without the number.
