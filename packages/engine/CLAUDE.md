# packages/engine: conventions

Pure financial logic shared by the app (offline) and the API.

- **Owner:** WS1.
- **Spec:** `docs/engineering/engine-spec.md`.
- **Brief:** `docs/plans/workstreams/WS-1.md`.

## Rules

- **Pure and deterministic.** No I/O, network, storage, `Date.now()`, timers or randomness. Callers pass in `today` (an Asia/Kolkata date) and config. The same input always gives the same output.
- **Money is integer paise.** Use the branded `Paise` type and never floats for money. Round only where the BRD says to, using the BRD's rule.
- **Unknown is not zero.** Every input is `known | unknown | not_applicable`. An unknown makes the result provisional.
- **The score stays internal.** Public result types carry identity, plan, bridge state and next steps. They never carry the score, weights, thresholds or a numeric level.
- **Every rule cites its source and has a test.** Put the source in a comment, e.g. `// PR-BRD §04`, `// SH §12.7`, `// D5`. Thresholds the business hasn't confirmed live in config, labelled `PROPOSED`.

## Packaging

- This is a source-only internal package. `exports` points at `src/index.ts`, and Metro, Vite, Vitest and the API bundler compile it.
- Use erasable TypeScript only: no `enum`, `namespace` or parameter properties. `tsconfig.base.json` enforces this with `erasableSyntaxOnly`.

## Tests

- Use Vitest and fast-check.
- Golden fixtures live in `test/golden/`. They come from `data/benchmarks/` and the BRD.
- Never edit a golden value to make a test pass. Ask instead.

## Run

```bash
pnpm turbo run lint typecheck test --filter=@paisaroll/engine
```
