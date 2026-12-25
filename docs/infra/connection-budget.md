# Database connection budget

How many Postgres connections each service can open, and what Cloud SQL allows. Written on 2026-12-24 (lane P) from `infra/terraform/envs/*/env.tf`, with `ws6/jobs-at-scale` (more connections for three more jobs) included. Change this page in the same pull request as a pool, a maximum or a database tier.

**In short:**

| | Most in use | During a deployment | The database allows |
|---|---|---|---|
| staging | 59 | 88 | 100 |
| prod today | 96 | 162 | 400 |
| prod **PROPOSED** | 96 | 162 | 400 |

- **Staging stays inside its limit even if a deployment overlaps a full load test at 01:00.** Until 2026-12-25 it could reach 118. Its api is now at most 5 instances with a pool of 5, instead of 4 with 10. On the load-test box that still holds 500 requests a second ([environments.md](environments.md#staging-api-sizing)).
- **Prod's limit is 400, not 100.** The "max instances × pool ≤ 100" in the master plan (§6) is our own rule. Cloud SQL's limit follows the memory, and prod has 8 GB.
- **The proposed prod sizing uses the same 60 api connections** as today. What changes is how they are shared out: 6 instances of 10 instead of 30 of 2.

## What the database allows

Terraform sets no `max_connections`, so each instance has Cloud SQL's default for its memory ([Cloud SQL flags](https://docs.cloud.google.com/sql/docs/postgres/flags)):

| | Tier | Memory | Default `max_connections` |
|---|---|---|---|
| staging | `db-custom-1-3840` | 3.75 GB | 100 |
| prod | `db-custom-2-8192` | 8 GB | 400 |

Leave some free. Postgres keeps 3 for superusers by default, Cloud SQL's own agents use a few, and a person with Cloud SQL Studio open uses one or more. Read the real figures after the first deploy with `show max_connections` and `select count(*) from pg_stat_activity`: nothing here has been checked on Google Cloud.

## Services

A pool is per instance (`DB_POOL_MAX`), and opens connections only when requests need them.

| Service | staging: instances × pool | prod today | prod **PROPOSED** |
|---|---|---|---|
| `api` | 5 × 5 = **25** | 30 × 2 = **60** | 6 × 10 = **60** |
| `admin-api` | 2 × 2 = **4** | 3 × 2 = **6** | 3 × 2 = **6** |
| `worker` | 0 | 0 | 0 |
| `admin-web`, `statement-parser` | 0 | 0 | 0 |
| **Services** | **29** | **66** | **66** |

- **Prod's api sizing waits for the owner:** at most 6 instances, 20 requests at once and a pool of 10. The measurements are in [environments.md](environments.md), "Staging api sizing".
- **`worker`** has no database settings yet. At its maximum of 10 instances in prod, each connection in its pool will add 10. Count it here before giving it one.

## Jobs

The same in both environments. A job runs as one task with one pool.

| Job | When (IST) | Pool |
|---|---|---|
| `salary-credit` | 00:05 | 2 |
| `cycle-close` | 00:10 | 8 |
| `coins` | 01:00 | 8 |
| `coin-expiry` | 02:00 | 2 |
| `bill-reminders` | 10:00 | 2 |
| `weekly-checkin` | Sunday 19:00 | 8 |
| `privacy-requests` | hourly | 2 |
| `nudges` | every 15 minutes | 4 |
| `notifications-dispatch` | every 5 minutes | 4 |
| `migrate` | in a deployment | 2 |

**The most at once is 28, at 01:00:** `coins` (8), `nudges` and `notifications-dispatch` (4 each), `privacy-requests` (2), and `cycle-close` (8) and `salary-credit` (2) if both are in their second try. A task may run 30 minutes and is tried twice, so each can last an hour. Terraform's own note counts 26, because it leaves out that second try of `salary-credit`. On a normal night `cycle-close` is long finished, and the most is 18.

**In the evening it is 26 at most:** at 100,000 members the reminders for 21:00 keep `notifications-dispatch` busy for about 14 minutes, so three of its runs overlap (12), beside `nudges` (4) and `privacy-requests` (2). On a Sunday `weekly-checkin` (8) starts at 19:00.

**If a frequent job hangs,** the next one starts beside it. In an hour `notifications-dispatch` could add up to 44 more and `nudges` 12. Prod's database has room for that. Staging's has room for 38 more in a full load test, so not for a whole hour of that.

## Totals

| | staging | prod today | prod **PROPOSED** |
|---|---|---|---|
| Services | 29 | 66 | 66 |
| Jobs at their busiest | 28 | 28 | 28 |
| `migrate` | 2 | 2 | 2 |
| **Most in use** | **59** | **96** | **96** |
| The old revisions' services as well | 29 | 66 | 66 |
| **During a deployment** | **88** | **162** | **162** |

**Why a deployment counts the services twice:** the maximum is set on each Cloud Run revision, and both serve while traffic moves. In prod that isn't a moment: the new api revision gets 10% of the traffic and is watched before it gets the rest ([cicd.md](cicd.md)). Both revisions reach their maximum only if the traffic would fill twice the instances, so this is a ceiling, not an expectation.

## When it runs out

- **In the pool:** a request waits for a connection, for as long as it takes. The api shows this as slow answers with the CPU idle. Raise the pool, if this budget has room.
- **In the database:** Postgres refuses the connection (SQLSTATE `53300`), and the request fails. Raise the tier: a new `max_connections` needs a restart too, and each connection takes memory.

## Adding something

1. Work out instances × pool, at the maximum.
2. Add it to the tables above and to the totals.
3. Staging's total during a deployment must stay under 90. Prod's must stay under 100 by the master plan's rule (§6); changing that rule is the owner's decision.
