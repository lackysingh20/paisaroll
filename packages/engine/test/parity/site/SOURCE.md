# Vendored from paisaroll.com (test-only)

Byte-identical copies of the live site's scripts, used as the parity reference for `@paisaroll/engine` (WS-1 brief; owner approval 2026-12-05). Never imported by `src/`.

| File | Source | sha256 |
|---|---|---|
| `identity-engine.cjs` | https://paisaroll.com/assets/js/identity-engine.js?v=20261204a (renamed `.cjs` so Node loads it as CommonJS) | `65f29c589c3b4e354dd4dc9aa046897d730808c34b8f05ecc26c616bc8ca4537` |
| `levelquiz.js` | https://paisaroll.com/assets/js/levelquiz.js?v=20261205a (run in a `vm` sandbox; it exposes `PRLevelQuiz` and stops before the DOM) | `591d57cac3b170f9e4fdc089e1bf11c0a11e8d65dca1502a4316a4637e45850b` |
| `quiz-results.json` | Recorded from the two files above by `node test/parity/record-fixtures.mjs` | — (generated) |

Fetched 2026-12-05. Do not edit these files. When the live site changes, re-fetch them, update this table, re-record the fixtures and rerun the parity tests. Any difference is reported and discussed, never silently absorbed.
