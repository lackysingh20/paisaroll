# Load and performance

The WS9 M2 runs of 2026-12-23 (brief items 6–9; [testing.md](../engineering/testing.md) §2.3, §2.5). Budget: p95 under 300 ms, under 0.1% failed.

**In short, on one 4-core box:**

- One api process holds 300 requests a second at p95 73 ms with the fixes, and couldn't hold 250 without them.
- 500 a second was not reached: the box runs out of CPU near 380. The 500 target still needs staging.
- No route is over budget at a rate the box can hold.
- Cycle close for 10,000 users takes 8 minutes; its limit is 30.
- The full entry list draws 428 nodes instead of 5,583.

These figures compare one build with another. They don't predict production.

## Method

| | |
|---|---|
| Box | 4 vCPU (Xeon 2.1 GHz), 16 GB, shared by k6, the api and Postgres |
| Database | Postgres 17 in Docker, 2 CPUs and 6 GB (production is planned at 2 vCPU and 8 GB) |
| Api | the production build on Node 24, test adapters, pool of 10 unless stated (production: 2 an instance) |
| Load | k6 2.4.0, `load/scenarios` ([load/README.md](../../load/README.md)), local only |
| App | jest with the React Compiler on, no device |

**Data:** `load-seed.js history 10000 <seed>`: 10,000 synthetic users over five cycles, 3,285,680 entries, 2.1 GB. Entries a user: median 316, p95 398, most 1,376. A second database puts all 10,000 on one salary day.

**Shorter than the plan:** steady ran 15–60 s instead of 15 minutes, and spikes 40 s each instead of 7 minutes. So slow leaks and table bloat were not looked for.

**Warm-up matters.** In the first seconds after a start, p95 can pass 500 ms at 200 a second, and it varied between runs of the same build. The comparisons below start after 10 s of warm-up and were alternated between builds.

```bash
node apps/api/dist/load-seed.js history 10000 1
node apps/api/dist/load-seed.js 4000 tokens.json
k6 run -e BASE_URL=http://localhost:8787 -e TOKENS=$PWD/tokens.json -e RATE=300 -e DURATION=15s load/scenarios/steady.js
```

## Load results

### The standard scenarios

With the fixes, two api processes. "Dropped" is requests k6 couldn't start on time.

| Scenario | Requests | p50 | p95 | p99 | Failed | Dropped |
|---|---|---|---|---|---|---|
| smoke, 20 a second (before the fixes) | 600 | 1.8 ms | 3.7 ms | 4.4 ms | 0% | 0 |
| steady at 400 a second | 9,919 | 126 ms | **1,128 ms** | 1,976 ms | 0% | 82 |
| steady at 500 a second (382 reached) | 15,981 | 1,421 ms | **8,139 ms** | 8,640 ms | 0% | 4,019 |
| spikes, 100 to 300 a second, twice | 19,992 | 20.8 ms | 115 ms | 214 ms | 0% | 0 |
| otp-flood, 120 sends from one IP | 120 | 6.7 ms | 24.1 ms | – | 0% | 0 |

- **At 400 and over, the box is full** (about 90% busy, with the api processes at 80% of a core each). Requests wait for a database connection, so a route that sends more queries waits more often.
- **otp-flood:** 60 accepted and 60 refused with 429, as documented.

### One process, before and after the query fix

| Rate | Before: p95 | p99 | After: p95 | p99 |
|---|---|---|---|---|
| 150 | 56.7 and 54.1 ms | 91 and 100 ms | 26.5 and 27.6 ms | 36 and 37 ms |
| 200 | 48.1 ms | 69 ms | 22.6 ms | 31 ms |
| 250 | **3,880 ms**, 196 dropped | 5,550 ms | 138 ms | 241 ms |
| 300 | **5,285 ms**, 414 dropped | 7,276 ms | 72.7 ms | 102 ms |
| 100, pool of 2 | 40.7 ms | 82 ms | 25.5 ms | 34 ms |
| 150, pool of 2 | not run | | 90.1 ms (`/insights/today` **325 ms**) | 210 ms |

The api's CPU per request fell by about 17% (5.4 to 4.5 ms at 150 a second).

Per route at 150 a second, first run of each; 0% failed:

| Route | Before p50 / p95 / p99 | After p50 / p95 / p99 |
|---|---|---|
| POST /entries | 41.3 / 82.0 / 126.0 | 21.7 / 33.2 / 42.7 |
| GET /insights/today | 30.6 / 55.5 / 82.7 | 19.4 / 29.3 / 38.0 |
| GET /coins | 19.1 / 42.0 / 56.6 | 13.5 / 19.9 / 22.9 |
| GET /tracker/summary | 14.2 / 28.9 / 39.7 | 11.9 / 18.5 / 24.9 |
| POST /auth/refresh | 9.1 / 22.1 / 27.4 | 7.7 / 11.2 / 16.2 |
| GET /entries | 9.5 / 20.3 / 30.0 | 8.0 / 12.0 / 17.5 |
| GET /goals | 5.0 / 12.9 / 21.8 | 4.3 / 6.9 / 18.1 |
| GET /config | 1.6 / 6.1 / 10.1 | 1.3 / 2.7 / 6.0 |

### Every signed-in read

100 a second in equal shares, 0% failed. Before: one process. After: two, so only the "after" column's sizes matter, not the gap.

| Route | Before p95 | After p50 / p95 / p99 |
|---|---|---|
| /insights/summary | 47.8 | 22.1 / 28.9 / 32.4 |
| /insights/today | 42.6 | 18.8 / 24.6 / 32.2 |
| /insights/monthly-read | 32.0 | 16.5 / 22.6 / 29.0 |
| /insights/daymap | 32.6 | 13.1 / 18.6 / 23.5 |
| /insights/money-type | 25.1 | 11.3 / 17.0 / 21.3 |
| /insights/report-card | 24.4 | 11.7 / 16.9 / 21.2 |
| /tracker/summary | 16.1 | 11.3 / 16.5 / 21.8 |
| /streak | 21.1 | 11.3 / 15.8 / 16.9 |
| /coins | 20.6 | 11.7 / 15.6 / 20.9 |
| /plan/current | 13.1 | 8.5 / 11.7 / 12.6 |
| /insights/year | 22.1 | 9.3 / 11.7 / 24.2 |
| /entries | 11.4 | 7.6 / 10.7 / 13.0 |
| the other 22 | under 9 | p95 3.2 to 8.9 |

## Where the time goes

**Not in the database.** Every query on the user-facing routes uses an index. For the user with the most entries (1,386), the slowest plans took 2 ms (streak activity), 0.8 ms (the entries pull) and 0.3 ms (five months of expenses).

**In the number of queries.** Each costs the api CPU to build, send and read, and one wait for a connection. The fix took saving an entry from 49 queries to 28, `/coins` from 21 to 16, `/insights/summary` from 28 to 25, `/insights/today` from 24 to 21 and `/insights/year` from 9 to 5.

**No index is proposed.** The one candidate was `rate_limits (window_start)` for the hourly purge. With 2 million live rows and 20,000 expired, the purge takes 351 ms without it and 8 ms with it. Saving a third of a second an hour isn't worth another index on a table nearly every write touches.

## Fixes

| Fix | Before | After | Branch |
|---|---|---|---|
| Streaks and coins write only when a day changed; insights and the year view read their cycles in one query; a save closes the streak once | `/coins` rewrote the last 3 streak days on every read; p95 54–57 ms at 150 a second | no writes on a read; p95 27–28 ms | `ws2/perf-queries` |
| The retention purge counts rows instead of loading them | 591 MB peak for 2.6 million rows, over the job's 512 MB | 79 MB | `ws2/perf-queries` |
| One user's failure no longer stops a job for everyone after them | the salary-day jobs never came back for the rest | the others finish; the job logs the failure and exits 1 | `ws2/perf-jobs` |
| The entry list draws only the rows near the screen | 250 rows: 5,583 nodes, 989 ms to open; a save drew 251 rows in 400 ms | 428 nodes, 239 ms; 20 rows in 29 ms | `ws6/perf-entry-list` |

Each has a test that failed first. `query-counts.test.ts` pins the query counts.

## Correct under load

| Check | Result |
|---|---|
| The same outbox batch sent at the same time; overlapping batches | each entry applied once |
| Deposits and withdrawals racing, with one key or several | one deposit a key; never below zero |
| OTP per number, device and IP; three wrong codes; refresh, sync and funnel limits | as documented, with one gap below |
| `salary-credit`, 10,000 users | 75 s, 213 MB |
| `cycle-close`, 10,000 users on one salary day | 489 s, 224 MB, all 10,000 closed; the timeout is 1,800 s and the coins job starts 50 minutes later |
| Retention purge, 2.6 million expired rows | 2.0 s, 79 MB, with the fix (3.8 s and 591 MB without) |
| The api integration suite with one database connection | 952 of 955 pass: no request needs a second connection while it holds one, so a pool of 2 can't deadlock that way |

The cycle-close time is an upper bound: tests ran beside it. It grows with the number of users on one salary day, so on this box about 36,000 would fill the 30 minutes.

Of the 3 that fail with one connection, 2 are tests that hold a connection themselves. The third is a finding: the admin's "retry export" keeps its transaction, and so one of the pool's connections, open while the export file uploads. Not changed.

**Gap:** [auth-sessions.md](../engineering/auth-sessions.md) §2.5 proposes at most 3 different numbers a device a day. The api enforces only the 10 sends a day, and an existing test sends to 10 numbers from one device.

## The app

Measured in jest for a user with 1,000 entries over 6 months, 250 in the open cycle. Node counts carry over to a phone; milliseconds don't.

| Screen | To open | After one save |
|---|---|---|
| Home | 10 commits, 191 nodes | 2 commits; the rings aren't drawn again |
| Spends | 298 nodes | 5 rows |
| Insights | 6 commits, 255 nodes | nothing |
| Goals | 160 nodes | 1 commit |
| All entries | 5,583 nodes, now 428 | 251 rows, now 20 |

- **Coin history** isn't virtualized and doesn't need to be: it loads 50 rows at a time, "Show more" draws only the new 50, and a typical seeded ledger has 38 to 63 rows.
- **MoneyRings and BarChart** aren't drawn again by a save; the React Compiler memoises them. `render-counts.test.tsx` guards this, and fails for the rings and coin history with the compiler off.

### What's in the bundle

Android, Hermes bytecode: 7.5 MB (7,538,984 bytes) with 1.5 MB of assets; iOS 7.4 MB. The budget is 10 MB. The source map attributes 4.3 MB of it to modules, which is what the table counts.

| Package | Code |
|---|---|
| @sentry (core, react-native, replay, conventions, browser) | 850 KB |
| react-native | 493 KB |
| expo-router | 394 KB |
| @posthog/core and posthog-react-native | 366 KB |
| react-native-reanimated | 345 KB |
| drizzle-orm | 145 KB |
| react-native-gesture-handler | 130 KB |
| our largest: packages/ui; core; insights | 75; 70; 65 KB |

Two things to look at, not removed because the bundle is within budget:

- **Sentry's web replay and feedback code**, 150 KB. They are browser features, and our set-up turns replay off. Sentry's Metro options can leave them out.
- **The Material Symbols font**, 976 KB, two thirds of the assets. It comes with `expo-symbols`; our own source doesn't import it, but expo-router depends on it, so removing it needs care.

Cold start and APK size from the Android nightly are in [device-matrix.md](device-matrix.md).

## Not measured yet

- **Real phones:** cold start, scrolling and screen times. No device or emulator was available here, so the entry list's new scrolling hasn't been seen on one.
- **500 a second** and production sizing: needs staging, which needs WS4 and GCP (owner).
- **15-minute steady and full-length spikes**, for leaks and bloat.
- **Cloud Armor's per-IP limits**, which exist only on staging and production.
