# Journeys through the api

Each script drives one journey of [journeys.md](../../docs/product/journeys.md) from end to end over HTTP, on a Compose stack of its own with an empty database, the test numbers and the test clock. Every response is checked against the contract in `packages/contracts` (its status, its shape, and no score in it), and the numbers against the journey.

```bash
docker compose -f infra/docker/compose.yml build   # the images under test
pnpm install                                       # the contract is read from the workspace
node e2e/api-journeys/all.mjs                      # every journey, two at a time
node e2e/api-journeys/all.mjs j07 j16              # some of them
node e2e/api-journeys/j07-salary-day.mjs           # one, step by step
```

They need Docker and Node 24. J10 also needs `uv`, to make its statement PDF.

| Setting | Does |
|---|---|
| `JOURNEYS_AT_ONCE` | How many `all.mjs` runs together (2) |
| `JOURNEY_PORT` | The api's port for one script (18080). `all.mjs` gives each its own, from 18081 |
| `KEEP_STACK=1` | Leaves the stack up afterwards. Remove it with `docker compose -p paisaroll-<script> down -v` |

- **`WRONG`** is a response that breaks the contract or a number that isn't the journey's. The script exits 1.
- **`known`** is a fault that is already reported, with its number. It is printed and doesn't fail the journey. When the api is put right, the journey fails until the `known(…)` line becomes `equal(…)`.

The numbers are the findings in the lane's status file, `docs/plans/status/lane-R-2026-12-28.md`.

| Known | The api today | Failing test |
|---|---|---|
| R1 | A goal deposit doesn't leave the spending balance (PRD §6.18 rule 2) | `ws9/rc-repro-goal-balance` |
| R2 | `me.onboarding` is always false | `ws9/rc-repro-me-onboarding` |
| R3 | The 7th day's 20 coins and badge come after midnight, not with the 7th entry (J5 step 2) | `ws9/rc-repro-seventh-day` |
| R4 | The "never outdated" coins are paid when the balance was outdated and updated the same day (J8 step 5) | `ws9/rc-repro-balance-fresh` |
| R5 | A salary taken from a statement is recorded as `salary_changed`, never `statement_salary_applied` | `ws9/rc-repro-statement-trigger` |

**Not covered, because the api doesn't serve it here:** anything the phone does alone (screens, the outbox, reminders on the phone), pushes reaching a phone, and the export file itself, which needs a storage bucket.
