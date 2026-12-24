# Query plans at 100,000 members

Every query behind Home, the entry list, insights, cycle close, the purges and the export, run on a full-size database on 2026-12-24 (lane P, day four).

**In short:**

- **Every query on the phone's screens uses an index.** The slowest single one takes 58 ms for the heaviest member with nothing in memory, and about 2 ms once it is.
- **Erasing one account took more than 3 minutes** of database time, because 13 foreign keys had no index and each delete read whole tables. With the indexes it takes 0.16 s. They are on `proposal/perf-indexes` as migration `0010`, for the orchestrator to clear.
- **Without them the hourly erasure job falls behind** at this size: its limit is 30 minutes, so it could erase fewer than 10 accounts a run.
- Nothing else needs an index now. Two things to watch are [below](#to-watch).

## How it was measured

| | |
|---|---|
| Members | 100,000, each with 12 closed cycles and a current one |
| Rows | entries 85.7 million (24 GB), streak days 38.3 million, sync events 18.2 million, coin ledger 9.6 million, sessions 6 million, weekly check-ins 5.4 million, goal deposits 4 million, notifications 3 million |
| Entry rate | about 71 a member a month, bills and deposits included. The PRD gives no daily rate, so this follows [architecture.md](../engineering/architecture.md) §7's proposed 50 to 150 |
| Database | Postgres 17 in Docker on a 4-core, 16 GB box, 2 GB of shared buffers, restarted before each run so it starts empty |
| Members measured | a regular one (about 60 spends a month) and the heaviest kind (250), both copies, whose rows are spread over the table as real ones would be |

The first 2,000 members come from the load test's generator. The rest are copies of them with new ids, written month by month in arrival order. Each query's plan is taken with `EXPLAIN (ANALYZE, BUFFERS)` inside the real request or job, with the same values, and rolled back before the query runs for real. Anything over 60 seconds is stopped and counts as 60.

```bash
export PERF_DATABASE_URL=postgres://postgres:perf@127.0.0.1:55432/perf   # local only: the scripts refuse another host
cd apps/api
node --import tsx test/perf/seed.ts 100000 2000 12        # 25 minutes, needs about 50 GB
node --import tsx test/perf/plans.ts 2000 > plans.json    # the first member to use: a new one each run
node --import tsx test/perf/report.ts plans.json          # the "Every plan" part of this page
```

## Before and after the indexes

Database time for a whole request or job step, all its queries added up, in ms:

| Flow | Member | Before | After |
|---|---|---|---|
| Erase one account | heavy | over 180,873 | 162 |
| `GET /coins` | heavy | 36 | 20 |
| `GET /streak` | heavy | 7.6 | 3.1 |
| `POST /entries`, one spend | heavy | 8.7 | 4.7 |
| `GET /tracker/summary` | heavy | 93 | 61 |
| Export | heavy | 14 | 9 |
| Cycle close, one member | heavy | 95 | 77 |
| Cycle close, one member | regular | 29 | 22 |

Only the erasure and the reads of `streak_freezes` (about 4 ms each, now under 0.1 ms) changed because of the indexes. The other differences are how much each run had to read from disk.

The erasure's slow deletes:

| Delete from | Before, ms | After, ms | It was looking for its rows in |
|---|---|---|---|
| `goal_deposits` | over 60,000 | 2 | `entries.goal_deposit_id` |
| `goals` | over 60,000 | 1 | `entries.goal_id` |
| `coin_ledger` | 51,267 | 19 | `coin_ledger.reverses_id`, `streak_freezes`, `referrals` and `user_themes` `.coin_entry_id` |
| `statements` | 4,662 | 0.3 | `entries.statement_id`, `bills.statement_id` |
| `financial_profiles` | 1,898 | 0.3 | `assessments.profile_id` |
| `sync_events` | 1,654 | 7 | its own `user_id` |
| `assessments` | 1,252 | 4 | `monthly_plans.assessment_id` |

`entries.bill_id` had the same gap, but the member measured had no bills. The 13 indexes take 0.4 GB at this size, against 24 GB of entries, and built in 40 seconds. Most are partial (`where … is not null`), because most entries belong to no goal, bill or statement.

## Five indexes in their queries' order

Measured on 2026-12-25 on the same kind of database, for migration `0011` on `proposal/index-order`. Five indexes end in "newest first" with empty dates **last**; the queries ask for "newest first" with empty dates **first** (Postgres's default). The dates are never empty, but Postgres doesn't use that, so it read all of the member's rows and sorted them.

**The gain today is small:** under 0.2 ms a query, because no member has many of these rows yet. What changes is the growth: a page of coins now reads 52 rows however long the history is.

| Query (warm) | Rows read before | After | Time before, ms | After |
|---|--:|--:|--:|--:|
| Coins, first page of 50 | 128, all | 52 | 0.09 | 0.07 |
| Coins, a later page | 77 | 52 | 0.24 | 0.14 |
| Latest assessment (Home, plan) | 13, all | 2 | 0.05 | 0.10 |
| The assessment behind a monthly read | 12 | 2 | 0.05 | 0.05 |
| The last sign-in code of a number | 3, all | 1 | 0.08 | 0.06 |
| Today's sign-in codes of a number | 3 | 3, the same plan | 0.08 | 0.08 |
| A member's consents | 2 | 2, no sort | 0.08 | 0.06 |
| Balance updates, for the export | 13 | 13, the same plan | 0.10 | 0.06 |

- **Times this short vary by about 0.05 ms from run to run,** so read the rows, not the milliseconds.
- **`balance_updates_user_at_idx` gains nothing.** Balance updates are only ever read oldest first; that index is changed so that all of them follow one rule.
- **The two audit indexes stay as they are.** The audit log asks for their order itself (`NEWEST_FIRST` in `admin/audit.ts`), so changing them would undo what `ws9/k6-admin` fixed. `audit_log_target_at_idx` was the sixth on day five's list, from before that merge.
- **Building them takes 11 seconds at this size** (coin ledger 7.8 s), and writes to a table wait while its index builds. Before launch that is nothing.

The coin list's first page, before:

```text
Limit (actual rows=51 loops=1)
  Buffers: shared hit=7
  ->  Sort (actual rows=51 loops=1)
        Sort Key: created_at DESC, id DESC
        Sort Method: top-N heapsort  Memory: 39kB
        Buffers: shared hit=7
        ->  Bitmap Heap Scan on coin_ledger (actual rows=128 loops=1)
              Recheck Cond: (user_id = '019ad7f5-c6c0-7b4b-870d-00067d000001'::uuid)
              Heap Blocks: exact=3
              Buffers: shared hit=7
              ->  Bitmap Index Scan on coin_ledger_user_created_idx (actual rows=128 loops=1)
                    Index Cond: (user_id = '019ad7f5-c6c0-7b4b-870d-00067d000001'::uuid)
                    Buffers: shared hit=4
Execution Time: 0.092 ms
```

After:

```text
Limit (actual rows=51 loops=1)
  Buffers: shared hit=6
  ->  Incremental Sort (actual rows=51 loops=1)
        Sort Key: created_at DESC, id DESC
        Presorted Key: created_at
        Full-sort Groups: 2  Sort Method: quicksort  Average Memory: 29kB  Peak Memory: 29kB
        Buffers: shared hit=6
        ->  Index Scan using coin_ledger_user_created_idx on coin_ledger (actual rows=52 loops=1)
              Index Cond: (user_id = '019ad7f5-c6c0-7b4b-870d-00067d000001'::uuid)
              Buffers: shared hit=6
Execution Time: 0.071 ms
```

## To watch

- **Q9, `GET /tracker/summary`, reads all of a member's entries and keeps the current cycle's.** For the heaviest member that is 3,400 pages after a year: 58 ms cold, about 2 ms warm. It grows with every year of history. No index fixes it as written, because it asks for "dated in this cycle, or received since". Look again when members have two years of history.
- **Q112, the sign-in purge, reads all 6 million sessions every hour** in 0.9 s. That is fine for a background job, and an index would slow every sign-in instead.

Small tables such as `app_config`, `category_remaps` and `user_themes` show as `Seq Scan` below because they are nearly empty in the seed. Each has an index on the member for when it fills up, except `app_config`, which holds a few rows.

## Every plan

Each query's slowest plan with the indexes in place, numbered once. Column lists are cut to `…`.

### Home: GET /config


**Q1**, 0.04 ms (regular):

```text
select … from "app_config" order by "app_config"."version" desc limit $1

Limit  (cost=1.02..1.02 rows=1 width=474) (actual time=0.021..0.021 rows=1 loops=1)
  Buffers: shared hit=1
  ->  Sort  (cost=1.02..1.02 rows=1 width=474) (actual time=0.020..0.020 rows=1 loops=1)
        Sort Key: version DESC
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=1
        ->  Seq Scan on app_config  (cost=0.00..1.01 rows=1 width=474) (actual time=0.006..0.007 rows=1 loops=1)
              Buffers: shared hit=1
Planning Time: 0.037 ms
Execution Time: 0.041 ms
```


### Home: GET /me


**Q2**, 0.10 ms (heavy):

```text
select … from "sessions" inner join "devices" on "devices"."id" = "sessions"."device_id" inner join "users" on "users"."id" = "sessions"."user_id" where "sessions"."id" = $1 limit $2

Limit  (cost=1.27..7.92 rows=1 width=108) (actual time=0.063..0.064 rows=1 loops=1)
  Buffers: shared hit=12
  ->  Nested Loop  (cost=1.27..7.92 rows=1 width=108) (actual time=0.062..0.063 rows=1 loops=1)
        Buffers: shared hit=12
        ->  Nested Loop  (cost=0.85..5.29 rows=1 width=104) (actual time=0.045..0.045 rows=1 loops=1)
              Buffers: shared hit=8
              ->  Index Scan using sessions_pkey on sessions  (cost=0.43..2.65 rows=1 width=88) (actual time=0.019..0.019 rows=1 loops=1)
                    Index Cond: (id = '809eaed8-e1b5-40a7-b053-f6b12fb7d7d5'::uuid)
                    Buffers: shared hit=4
              ->  Index Scan using devices_pkey on devices  (cost=0.42..2.64 rows=1 width=32) (actual time=0.023..0.023 rows=1 loops=1)
                    Index Cond: (id = sessions.device_id)
                    Buffers: shared hit=4
        ->  Index Scan using users_pkey on users  (cost=0.42..2.64 rows=1 width=20) (actual time=0.016..0.017 rows=1 loops=1)
              Index Cond: (id = sessions.user_id)
              Buffers: shared hit=4
Planning:
  Buffers: shared hit=36
Planning Time: 0.338 ms
Execution Time: 0.095 ms
```


**Q3**, 0.04 ms (regular):

```text
select … from "users" where "users"."id" = $1 limit $2

Limit  (cost=0.42..2.64 rows=1 width=213) (actual time=0.021..0.022 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Index Scan using users_pkey on users  (cost=0.42..2.64 rows=1 width=213) (actual time=0.021..0.021 rows=1 loops=1)
        Index Cond: (id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared hit=4
Planning Time: 0.030 ms
Execution Time: 0.037 ms
```


### Home: GET /me/moments

- Q2 again: 0.05 ms (regular).

**Q4**, 0.04 ms (regular):

```text
select … from "user_moments" where "user_moments"."user_id" = $1 order by "user_moments"."seen_at" asc, "user_moments"."moment" asc

Sort  (cost=0.01..0.02 rows=1 width=12) (actual time=0.028..0.028 rows=0 loops=1)
  Sort Key: seen_at, moment
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=5
  ->  Seq Scan on user_moments  (cost=0.00..0.00 rows=1 width=12) (actual time=0.003..0.003 rows=0 loops=1)
        Filter: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
Planning:
  Buffers: shared hit=30 read=1
Planning Time: 0.256 ms
Execution Time: 0.042 ms
```


### Home: GET /profile/financial

- Q2 again: 0.06 ms (heavy).

**Q5**, 0.91 ms (regular):

```text
select … from "assessments" where "assessments"."user_id" = $1 order by "assessments"."created_at" desc, "assessments"."id" desc limit $2

Limit  (cost=17.21..17.22 rows=1 width=1791) (actual time=0.891..0.892 rows=1 loops=1)
  Buffers: shared hit=1 read=15
  ->  Sort  (cost=17.21..17.25 rows=14 width=1791) (actual time=0.891..0.891 rows=1 loops=1)
        Sort Key: created_at DESC, id DESC
        Sort Method: top-N heapsort  Memory: 27kB
        Buffers: shared hit=1 read=15
        ->  Index Scan using assessments_user_created_idx on assessments  (cost=0.43..17.14 rows=14 width=1791) (actual time=0.265..0.874 rows=13 loops=1)
              Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
              Buffers: shared hit=1 read=15
Planning Time: 0.041 ms
Execution Time: 0.909 ms
```


**Q6**, 0.22 ms (regular):

```text
select … from "financial_profiles" where "financial_profiles"."user_id" = $1 order by "financial_profiles"."version" desc limit $2

Limit  (cost=0.42..2.64 rows=1 width=1007) (actual time=0.208..0.209 rows=1 loops=1)
  Buffers: shared hit=1 read=3
  ->  Index Scan Backward using financial_profiles_user_version_key on financial_profiles  (cost=0.42..2.64 rows=1 width=1007) (actual time=0.208..0.208 rows=1 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared hit=1 read=3
Planning Time: 0.036 ms
Execution Time: 0.220 ms
```


### Home: GET /tracker/profile

- Q2 again: 0.06 ms (heavy).

**Q7**, 0.04 ms (heavy):

```text
select … from "tracker_profiles" where "tracker_profiles"."user_id" = $1 limit $2

Limit  (cost=0.42..2.64 rows=1 width=60) (actual time=0.025..0.025 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Index Scan using tracker_profiles_pkey on tracker_profiles  (cost=0.42..2.64 rows=1 width=60) (actual time=0.024..0.025 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=4
Planning Time: 0.058 ms
Execution Time: 0.040 ms
```

- Q6 again: 0.03 ms (heavy).

### Home: GET /tracker/summary

- Q2 again: 0.05 ms (heavy).
- Q7 again: 0.03 ms (heavy).

**Q8**, 0.03 ms (heavy):

```text
select … from "financial_profiles" where "financial_profiles"."user_id" = $1 order by "financial_profiles"."version" asc

Index Scan using financial_profiles_user_version_key on financial_profiles  (cost=0.42..2.64 rows=1 width=1007) (actual time=0.015..0.016 rows=1 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=4
Planning Time: 0.032 ms
Execution Time: 0.028 ms
```


**Q9**, 57.56 ms (heavy):

```text
select … from "entries" where ("entries"."user_id" = $1 and "entries"."deleted" = $2 and ("entries"."type" = $3 or "entries"."type" = $4) and ("entries"."entry_date" >= $5 or "entries"."received_at" >= $6))

Index Scan using entries_user_entry_date_idx on entries  (cost=0.57..1328.57 rows=176 width=184) (actual time=55.012..57.514 rows=302 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Filter: ((NOT deleted) AND ((type = 'expense'::entry_type) OR (type = 'income'::entry_type)) AND ((entry_date >= '2026-12-01'::date) OR (received_at >= '2026-11-25 18:30:00+00'::timestamp with time zone)))
  Rows Removed by Filter: 3109
  Buffers: shared hit=3 read=3416 dirtied=3
Planning:
  Buffers: shared hit=1
Planning Time: 0.079 ms
Execution Time: 57.564 ms
```


**Q10**, 0.22 ms (regular):

```text
select … from "no_spend_days" where ("no_spend_days"."user_id" = $1 and "no_spend_days"."day" >= $2)

Index Only Scan using no_spend_days_user_day_key on no_spend_days  (cost=0.42..1.57 rows=2 width=4) (actual time=0.209..0.210 rows=0 loops=1)
  Index Cond: ((user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid) AND (day >= '2026-12-05'::date))
  Heap Fetches: 0
  Buffers: shared read=3
Planning:
  Buffers: shared hit=34 read=4
Planning Time: 0.618 ms
Execution Time: 0.222 ms
```


**Q11**, 0.01 ms (heavy):

```text
select … from "category_remaps" where "category_remaps"."user_id" = $1

Seq Scan on category_remaps  (cost=0.00..0.00 rows=1 width=8) (actual time=0.003..0.003 rows=0 loops=1)
  Filter: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
Planning:
  Buffers: shared hit=1
Planning Time: 0.027 ms
Execution Time: 0.009 ms
```


**Q12**, 0.28 ms (heavy):

```text
select … from "entries" left join "goals" on "goals"."id" = "entries"."goal_id" where ("entries"."user_id" = $1 and "entries"."deleted" = $2 and "entries"."entry_date" between $3 and $4)

Nested Loop Left Join  (cost=0.99..340.46 rows=91 width=28) (actual time=0.064..0.249 rows=257 loops=1)
  Buffers: shared hit=263
  ->  Index Scan using entries_user_entry_date_idx on entries  (cost=0.57..104.84 rows=91 width=40) (actual time=0.057..0.192 rows=257 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (entry_date >= '2026-12-01'::date) AND (entry_date <= '2026-12-31'::date))
        Filter: (NOT deleted)
        Rows Removed by Filter: 1
        Buffers: shared hit=263
  ->  Index Scan using goals_pkey on goals  (cost=0.42..2.59 rows=1 width=20) (actual time=0.000..0.000 rows=0 loops=257)
        Index Cond: (id = entries.goal_id)
Planning:
  Buffers: shared hit=9
Planning Time: 0.187 ms
Execution Time: 0.281 ms
```


**Q13**, 0.27 ms (heavy):

```text
select … from "monthly_plans" where ("monthly_plans"."user_id" = $1 and "monthly_plans"."cycle_start" = $2) limit $3

Limit  (cost=0.43..2.65 rows=1 width=206) (actual time=0.245..0.245 rows=1 loops=1)
  Buffers: shared hit=1 read=3
  ->  Index Scan using monthly_plans_user_cycle_key on monthly_plans  (cost=0.43..2.65 rows=1 width=206) (actual time=0.244..0.244 rows=1 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (cycle_start = '2026-12-01'::date))
        Buffers: shared hit=1 read=3
Planning Time: 0.053 ms
Execution Time: 0.265 ms
```

- Q1 again: 0.04 ms (regular).

**Q14**, 0.44 ms (heavy):

```text
select … from "bills" where ("bills"."user_id" = $1 and "bills"."deleted_at" is null)

Index Scan using bills_user_idx on bills  (cost=0.42..3.00 rows=3 width=100) (actual time=0.284..0.422 rows=3 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Filter: (deleted_at IS NULL)
  Buffers: shared hit=1 read=5
Planning:
  Buffers: shared hit=1
Planning Time: 0.041 ms
Execution Time: 0.438 ms
```


**Q15**, 2.42 ms (heavy):

```text
select … from "bill_occurrences" where ("bill_occurrences"."bill_id" in ($1, $2, $3) and "bill_occurrences"."status" <> $4)

Index Scan using bill_occurrences_bill_id_due_date_pk on bill_occurrences  (cost=0.43..48.22 rows=39 width=48) (actual time=0.262..2.408 rows=39 loops=1)
  Index Cond: (bill_id = ANY ('{019ad7f5-c6c0-771e-b3f2-0008ac000d1a,019ad7f5-c6c0-77ad-a4c8-0008ac000d28,019ad7f5-c6c0-7061-ac9c-0008ac000d36}'::uuid[]))
  Filter: (status <> 'unpaid'::bill_occurrence_status)
  Buffers: shared hit=2 read=46
Planning:
  Buffers: shared hit=50 read=2
Planning Time: 0.440 ms
Execution Time: 2.422 ms
```


### Home: GET /plan/current

- Q2 again: 0.06 ms (regular).
- Q5 again: 0.07 ms (regular).
- Q7 again: 0.04 ms (regular).
- Q13 again: 0.04 ms (regular).
- Q11 again: 0.01 ms (regular).
- Q12 again: 0.23 ms (heavy).

### Home: GET /goals

- Q2 again: 0.07 ms (heavy).

**Q16**, 0.38 ms (regular):

```text
select … from "goals" where ("goals"."user_id" = $1 and "goals"."status" <> $2) order by "goals"."kind" = 'emergency' desc, "goals"."created_at" asc, "goals"."id" asc

Sort  (cost=3.03..3.04 rows=3 width=107) (actual time=0.361..0.362 rows=2 loops=1)
  Sort Key: ((kind = 'emergency'::goal_kind)) DESC, created_at, id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=5 read=5
  ->  Index Scan using goals_user_idx on goals  (cost=0.42..3.01 rows=3 width=107) (actual time=0.280..0.336 rows=2 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Filter: (status <> 'deleted'::goal_status)
        Buffers: shared read=5
Planning:
  Buffers: shared hit=39 read=1
Planning Time: 0.153 ms
Execution Time: 0.380 ms
```


**Q17**, 2.94 ms (regular):

```text
select … from "goal_deposits" where "goal_deposits"."goal_id" in ($1, $2) group by "goal_deposits"."goal_id"

GroupAggregate  (cost=0.43..50.56 rows=43 width=48) (actual time=0.923..2.923 rows=2 loops=1)
  Group Key: goal_id
  Buffers: shared hit=2 read=36
  ->  Index Scan using goal_deposits_goal_idx on goal_deposits  (cost=0.43..49.80 rows=43 width=24) (actual time=0.233..2.834 rows=32 loops=1)
        Index Cond: (goal_id = ANY ('{019b064f-ed20-71cb-9bf4-00089a000338,019b0650-d780-77cf-b1b2-00089a000339}'::uuid[]))
        Buffers: shared hit=2 read=36
Planning:
  Buffers: shared hit=62 read=6
Planning Time: 0.770 ms
Execution Time: 2.944 ms
```

- Q5 again: 0.14 ms (regular).

**Q18**, 0.61 ms (heavy):

```text
select … from "goal_milestones" where "goal_milestones"."goal_id" in ($1, $2) order by "goal_milestones"."percent" asc

Sort  (cost=9.68..9.69 rows=6 width=26) (actual time=0.590..0.591 rows=4 loops=1)
  Sort Key: percent
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=2 read=8
  ->  Index Scan using goal_milestones_goal_id_percent_pk on goal_milestones  (cost=0.42..9.60 rows=6 width=26) (actual time=0.255..0.580 rows=4 loops=1)
        Index Cond: (goal_id = ANY ('{019ad7f6-b120-7d47-85d3-0008ac000d44,019ad7f7-9b80-7abf-86b8-0008ac000d45}'::uuid[]))
        Buffers: shared hit=2 read=8
Planning Time: 0.047 ms
Execution Time: 0.611 ms
```


### Home: GET /bills

- Q2 again: 0.14 ms (regular).
- Q14 again: 0.03 ms (regular).
- Q15 again: 0.07 ms (heavy).

### Home: GET /coins

- Q2 again: 0.05 ms (heavy).

**Q19**, 0.01 ms (regular):

```text
select pg_advisory_xact_lock(hashtextextended($1, 6))

Result  (cost=0.00..0.01 rows=1 width=4) (actual time=0.005..0.005 rows=1 loops=1)
Planning Time: 0.014 ms
Execution Time: 0.008 ms
```


**Q20**, 0.22 ms (regular):

```text
select … from "streaks" where "streaks"."user_id" = $1 limit $2

Limit  (cost=0.42..2.64 rows=1 width=36) (actual time=0.199..0.199 rows=1 loops=1)
  Buffers: shared read=4
  ->  Index Scan using streaks_pkey on streaks  (cost=0.42..2.64 rows=1 width=36) (actual time=0.198..0.198 rows=1 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared read=4
Planning:
  Buffers: shared hit=29 read=2
Planning Time: 0.301 ms
Execution Time: 0.218 ms
```


**Q21**, 19.93 ms (regular):

```text
select … from "streak_days" where ("streak_days"."user_id" = $1 and "streak_days"."day" between $2 and $3) order by "streak_days"."day" desc

Index Scan Backward using streak_days_user_id_day_pk on streak_days  (cost=0.56..442.25 rows=390 width=8) (actual time=0.337..19.871 rows=366 loops=1)
  Index Cond: ((user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid) AND (day >= '2025-12-27'::date) AND (day <= '2026-12-27'::date))
  Buffers: shared hit=4 read=373
Planning:
  Buffers: shared hit=53 read=2
Planning Time: 0.369 ms
Execution Time: 19.932 ms
```


**Q22**, 2.38 ms (heavy):

```text
select … from "entries" where ("entries"."user_id" = $1 and "entries"."source" in ($2, $3, $4, $5) and "entries"."type" in ($6, $7) and ("entries"."occurred_at_corrected" >= $8 or "entries"."received_at" >= $9))

Index Scan using entries_user_entry_date_idx on entries  (cost=0.57..1331.51 rows=22 width=24) (actual time=2.345..2.365 rows=34 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Filter: ((type = ANY ('{expense,income}'::entry_type[])) AND (source = ANY ('{manual,voice,text,bill}'::entry_source[])) AND ((occurred_at_corrected >= '2026-12-27 18:30:00+00'::timestamp with time zone) OR (received_at >= '2026-12-27 18:30:00+00'::timestamp with time zone)))
  Rows Removed by Filter: 3377
  Buffers: shared hit=3419
Planning:
  Buffers: shared hit=1
Planning Time: 0.062 ms
Execution Time: 2.381 ms
```


**Q23**, 0.04 ms (heavy):

```text
select … from "no_spend_days" where ("no_spend_days"."user_id" = $1 and "no_spend_days"."day" between $2 and $3)

Index Only Scan using no_spend_days_user_day_key on no_spend_days  (cost=0.42..1.55 rows=1 width=4) (actual time=0.021..0.021 rows=0 loops=1)
  Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (day >= '2026-12-28'::date) AND (day <= '2026-12-30'::date))
  Heap Fetches: 0
  Buffers: shared hit=3
Planning Time: 0.038 ms
Execution Time: 0.036 ms
```


**Q24**, 0.07 ms (heavy):

```text
select … from "streak_freezes" where "streak_freezes"."user_id" = $1 order by "streak_freezes"."purchased_at" asc, "streak_freezes"."id" asc

Sort  (cost=3.53..3.53 rows=2 width=68) (actual time=0.056..0.057 rows=2 loops=1)
  Sort Key: purchased_at, id
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=2 read=3
  ->  Index Scan using streak_freezes_user_idx on streak_freezes  (cost=0.42..3.52 rows=2 width=68) (actual time=0.038..0.044 rows=2 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=2 read=3
Planning Time: 0.046 ms
Execution Time: 0.073 ms
```


**Q25**, 0.88 ms (regular):

```text
select … from "coin_ledger" where "coin_ledger"."user_id" = $1 order by "coin_ledger"."created_at" asc, "coin_ledger"."id" asc

Sort  (cost=114.24..114.48 rows=98 width=173) (actual time=0.843..0.847 rows=98 loops=1)
  Sort Key: created_at, id
  Sort Method: quicksort  Memory: 37kB
  Buffers: shared hit=2 read=101
  ->  Index Scan using coin_ledger_user_created_idx on coin_ledger  (cost=0.56..110.99 rows=98 width=173) (actual time=0.166..0.801 rows=98 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared hit=2 read=101
Planning:
  Buffers: shared hit=161
Planning Time: 0.592 ms
Execution Time: 0.884 ms
```


**Q26**, 0.35 ms (regular):

```text
insert into "coin_ledger" ("id", "user_id", "type", "reason", "coins", "on", "expires_on", "ref", "award_key", "reverses_id", "detail", "actor", "idempotency_key", "created_at") values ($1, $2, $3, $4, $5, $6, $7, $8, $9, default, default, default, default, $10) on conflict do nothing returning "id"

Insert on coin_ledger  (cost=0.00..0.01 rows=1 width=220) (actual time=0.335..0.335 rows=0 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 0
  Conflicting Tuples: 1
  Buffers: shared hit=8 read=3
  ->  Result  (cost=0.00..0.01 rows=1 width=220) (actual time=0.002..0.002 rows=1 loops=1)
Planning Time: 0.014 ms
Execution Time: 0.352 ms
```


**Q27**, 0.53 ms (regular):

```text
insert into "user_badges" ("user_id", "badge", "ref", "earned_at") values ($1, $2, $3, $4) on conflict do nothing

Insert on user_badges  (cost=0.00..0.01 rows=0 width=0) (actual time=0.522..0.523 rows=0 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 0
  Conflicting Tuples: 1
  Buffers: shared hit=21 read=5
  ->  Result  (cost=0.00..0.01 rows=1 width=60) (actual time=0.001..0.001 rows=1 loops=1)
Planning Time: 0.010 ms
Execution Time: 0.530 ms
```


**Q28**, 0.26 ms (regular):

```text
select … from "streak_days" where ("streak_days"."user_id" = $1 and "streak_days"."day" between $2 and $3)

Index Scan using streak_days_user_id_day_pk on streak_days  (cost=0.56..6.15 rows=4 width=8) (actual time=0.098..0.244 rows=3 loops=1)
  Index Cond: ((user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid) AND (day >= '2026-12-28'::date) AND (day <= '2026-12-30'::date))
  Buffers: shared hit=4 read=3
Planning Time: 0.037 ms
Execution Time: 0.257 ms
```


**Q29**, 0.21 ms (regular):

```text
select … from "streak_freezes" where ("streak_freezes"."user_id" = $1 and "streak_freezes"."used_for_day" is null)

Index Scan using streak_freezes_held_idx on streak_freezes  (cost=0.29..2.51 rows=1 width=16) (actual time=0.203..0.203 rows=0 loops=1)
  Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
  Buffers: shared read=2
Planning Time: 0.033 ms
Execution Time: 0.211 ms
```


**Q30**, 0.03 ms (heavy):

```text
select … from "streak_days" where ("streak_days"."user_id" = $1 and "streak_days"."outcome" in ($2, $3)) order by "streak_days"."day" desc limit $4

Limit  (cost=0.56..1.73 rows=1 width=4) (actual time=0.019..0.020 rows=1 loops=1)
  Buffers: shared hit=5
  ->  Index Scan Backward using streak_days_user_id_day_pk on streak_days  (cost=0.56..462.54 rows=395 width=4) (actual time=0.019..0.019 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Filter: (outcome = ANY ('{logged,no_spend}'::streak_day_outcome[]))
        Buffers: shared hit=5
Planning Time: 0.038 ms
Execution Time: 0.032 ms
```


**Q31**, 0.04 ms (regular):

```text
select … from "referrals" where ("referrals"."referrer_id" = $1 and "referrals"."status" = $2)

Aggregate  (cost=0.00..0.01 rows=1 width=8) (actual time=0.007..0.007 rows=1 loops=1)
  ->  Seq Scan on referrals  (cost=0.00..0.00 rows=1 width=0) (actual time=0.004..0.004 rows=0 loops=1)
        Filter: ((referrer_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid) AND (status = 'pending_review'::referral_status))
Planning:
  Buffers: shared hit=57 read=5 dirtied=2
Planning Time: 0.484 ms
Execution Time: 0.038 ms
```


### Home: GET /streak

- Q2 again: 0.10 ms (regular).
- Q19 again: 0.01 ms (regular).
- Q20 again: 0.04 ms (regular).
- Q21 again: 0.32 ms (heavy).
- Q22 again: 1.42 ms (heavy).
- Q23 again: 0.04 ms (heavy).
- Q24 again: 0.04 ms (regular).
- Q25 again: 0.13 ms (regular).
- Q26 again: 0.06 ms (regular).
- Q27 again: 0.02 ms (regular).
- Q28 again: 0.04 ms (heavy).
- Q29 again: 0.03 ms (regular).
- Q30 again: 0.04 ms (regular).

### Home: GET /insights/today

- Q2 again: 0.09 ms (regular).
- Q7 again: 0.04 ms (regular).

**Q32**, 0.87 ms (regular):

```text
select … from "monthly_summaries" where "monthly_summaries"."user_id" = $1 order by "monthly_summaries"."cycle_start" desc

Index Scan Backward using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..14.91 rows=12 width=8) (actual time=0.259..0.862 rows=12 loops=1)
  Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
  Buffers: shared hit=1 read=15
Planning:
  Buffers: shared hit=38 read=3
Planning Time: 0.505 ms
Execution Time: 0.871 ms
```

- Q11 again: 0.01 ms (regular).
- Q12 again: 0.21 ms (heavy).

**Q33**, 0.45 ms (heavy):

```text
select … from "entries" where ("entries"."user_id" = $1 and "entries"."deleted" = $2 and "entries"."type" = $3 and "entries"."entry_date" between $4 and $5)

Index Scan using entries_user_entry_date_idx on entries  (cost=0.57..406.27 rows=330 width=28) (actual time=0.022..0.400 rows=985 loops=1)
  Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (entry_date >= '2026-09-01'::date) AND (entry_date <= '2026-12-31'::date))
  Filter: ((NOT deleted) AND (type = 'expense'::entry_type))
  Rows Removed by Filter: 26
  Buffers: shared hit=1017
Planning:
  Buffers: shared hit=1
Planning Time: 0.053 ms
Execution Time: 0.447 ms
```

- Q13 again: 0.03 ms (heavy).

**Q34**, 0.33 ms (regular):

```text
select … from "assessments" inner join "financial_profiles" on "financial_profiles"."id" = "assessments"."profile_id" where "assessments"."id" = $1 limit $2

Limit  (cost=0.84..5.28 rows=1 width=1702) (actual time=0.271..0.271 rows=1 loops=1)
  Buffers: shared hit=3 read=5
  ->  Nested Loop  (cost=0.84..5.28 rows=1 width=1702) (actual time=0.270..0.271 rows=1 loops=1)
        Buffers: shared hit=3 read=5
        ->  Index Scan using assessments_pkey on assessments  (cost=0.43..2.65 rows=1 width=759) (actual time=0.178..0.178 rows=1 loops=1)
              Index Cond: (id = '01a25c1a-f400-7b38-a9b9-00089a000011'::uuid)
              Buffers: shared hit=1 read=3
        ->  Index Scan using financial_profiles_pkey on financial_profiles  (cost=0.42..2.64 rows=1 width=975) (actual time=0.090..0.090 rows=1 loops=1)
              Index Cond: (id = assessments.profile_id)
              Buffers: shared hit=2 read=2
Planning:
  Buffers: shared hit=109 read=8
Planning Time: 0.846 ms
Execution Time: 0.328 ms
```


**Q35**, 0.28 ms (regular):

```text
select … from "goal_deposits" where ("goal_deposits"."user_id" = $1 and "goal_deposits"."deposit_date" between $2 and $3)

Index Scan using goal_deposits_user_idempotency_key on goal_deposits  (cost=0.56..63.74 rows=1 width=12) (actual time=0.272..0.272 rows=0 loops=1)
  Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
  Filter: ((deposit_date >= '2026-12-10'::date) AND (deposit_date <= '2027-01-09'::date))
  Rows Removed by Filter: 32
  Buffers: shared hit=32 read=4
Planning:
  Buffers: shared hit=53
Planning Time: 0.201 ms
Execution Time: 0.282 ms
```


**Q36**, 0.04 ms (heavy):

```text
select … from "monthly_summaries" where ("monthly_summaries"."user_id" = $1 and "monthly_summaries"."cycle_start" < $2) order by "monthly_summaries"."cycle_start" desc limit $3

Limit  (cost=0.43..2.85 rows=2 width=8) (actual time=0.024..0.025 rows=2 loops=1)
  Buffers: shared hit=5
  ->  Index Scan Backward using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..14.94 rows=12 width=8) (actual time=0.024..0.025 rows=2 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (cycle_start < '2026-12-01'::date))
        Buffers: shared hit=5
Planning Time: 0.038 ms
Execution Time: 0.040 ms
```


**Q37**, 0.03 ms (heavy):

```text
select … from "no_spend_days" where ("no_spend_days"."user_id" = $1 and "no_spend_days"."day" between $2 and $3 and "no_spend_days"."cancelled_at" is null)

Index Scan using no_spend_days_user_day_key on no_spend_days  (cost=0.42..4.89 rows=3 width=4) (actual time=0.020..0.020 rows=0 loops=1)
  Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (day >= '2026-11-01'::date) AND (day <= '2026-11-30'::date))
  Filter: (cancelled_at IS NULL)
  Buffers: shared hit=3
Planning Time: 0.072 ms
Execution Time: 0.033 ms
```

- Q16 again: 0.06 ms (heavy).
- Q17 again: 0.07 ms (heavy).
- Q18 again: 0.06 ms (regular).
- Q5 again: 0.07 ms (heavy).
- Q6 again: 0.04 ms (heavy).

**Q38**, 0.19 ms (regular):

```text
select … from "insight_impressions" where ("insight_impressions"."user_id" = $1 and "insight_impressions"."surface" = $2 and "insight_impressions"."shown_on" between $3 and $4)

Index Only Scan using insight_impressions_user_id_surface_shown_on_insight_pk on insight_impressions  (cost=0.43..1.70 rows=7 width=16) (actual time=0.178..0.179 rows=7 loops=1)
  Index Cond: ((user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid) AND (surface = 'home'::insight_surface) AND (shown_on >= '2026-12-24'::date) AND (shown_on <= '2026-12-31'::date))
  Heap Fetches: 0
  Buffers: shared read=4
Planning:
  Buffers: shared hit=36 read=1
Planning Time: 0.350 ms
Execution Time: 0.189 ms
```


**Q39**, 0.46 ms (regular):

```text
insert into "insight_impressions" ("user_id", "surface", "shown_on", "insight") values ($1, $2, $3, $4) on conflict do nothing

Insert on insight_impressions  (cost=0.00..0.01 rows=0 width=0) (actual time=0.280..0.281 rows=0 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 1
  Conflicting Tuples: 0
  Buffers: shared hit=7 read=4 dirtied=2
  ->  Result  (cost=0.00..0.01 rows=1 width=56) (actual time=0.001..0.001 rows=1 loops=1)
Planning Time: 0.008 ms
Trigger for constraint insight_impressions_user_id_users_id_fk: time=0.170 calls=1
Execution Time: 0.458 ms
```


### Home: GET /insights/monthly-reads

- Q2 again: 0.08 ms (heavy).

**Q40**, 0.04 ms (heavy):

```text
select … from "monthly_summaries" where "monthly_summaries"."user_id" = $1 order by "monthly_summaries"."cycle_start" desc

Index Scan Backward using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..14.91 rows=12 width=657) (actual time=0.015..0.027 rows=12 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=16
Planning Time: 0.041 ms
Execution Time: 0.041 ms
```


### Home: GET /checkins/current

- Q2 again: 0.05 ms (regular).
- Q19 again: 0.01 ms (regular).
- Q7 again: 0.04 ms (heavy).

**Q41**, 0.30 ms (regular):

```text
select … from "weekly_checkins" where "weekly_checkins"."user_id" = $1 limit $2

Limit  (cost=0.56..1.69 rows=1 width=16) (actual time=0.295..0.296 rows=1 loops=1)
  Buffers: shared read=5
  ->  Index Scan using weekly_checkins_user_week_key on weekly_checkins  (cost=0.56..64.11 rows=56 width=16) (actual time=0.295..0.295 rows=1 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared read=5
Planning:
  Buffers: shared hit=35 read=3
Planning Time: 0.453 ms
Execution Time: 0.305 ms
```


**Q42**, 3.12 ms (heavy):

```text
select … from "weekly_checkins" where ("weekly_checkins"."user_id" = $1 and "weekly_checkins"."available_at" <= $2 and "weekly_checkins"."available_until" > $3) order by "weekly_checkins"."available_at" desc limit $4

Limit  (cost=64.40..64.40 rows=1 width=653) (actual time=3.095..3.095 rows=1 loops=1)
  Buffers: shared hit=5 read=56
  ->  Sort  (cost=64.40..64.40 rows=1 width=653) (actual time=3.094..3.095 rows=1 loops=1)
        Sort Key: available_at DESC
        Sort Method: quicksort  Memory: 26kB
        Buffers: shared hit=5 read=56
        ->  Index Scan using weekly_checkins_user_week_key on weekly_checkins  (cost=0.56..64.39 rows=1 width=653) (actual time=3.086..3.087 rows=1 loops=1)
              Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
              Filter: ((available_at <= '2026-12-31 16:30:00+00'::timestamp with time zone) AND (available_until > '2026-12-31 16:30:00+00'::timestamp with time zone))
              Rows Removed by Filter: 55
              Buffers: shared hit=5 read=56
Planning Time: 0.041 ms
Execution Time: 3.116 ms
```


### Insights: GET /insights/summary

- Q2 again: 0.06 ms (heavy).
- Q7 again: 0.03 ms (regular).
- Q32 again: 0.03 ms (heavy).
- Q11 again: 0.01 ms (heavy).
- Q12 again: 0.37 ms (heavy).
- Q33 again: 0.79 ms (heavy).
- Q13 again: 0.03 ms (heavy).
- Q34 again: 0.05 ms (regular).
- Q35 again: 0.10 ms (heavy).
- Q36 again: 0.07 ms (regular).
- Q37 again: 0.03 ms (regular).
- Q38 again: 0.03 ms (heavy).
- Q16 again: 0.06 ms (heavy).
- Q17 again: 0.08 ms (heavy).
- Q5 again: 0.07 ms (regular).
- Q18 again: 0.06 ms (regular).
- Q6 again: 0.04 ms (regular).

**Q43**, 0.51 ms (heavy):

```text
insert into "insight_impressions" ("user_id", "surface", "shown_on", "insight") values ($1, $2, $3, $4), ($5, $6, $7, $8) on conflict do nothing

Insert on insight_impressions  (cost=0.00..0.03 rows=0 width=0) (actual time=0.346..0.346 rows=0 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 2
  Conflicting Tuples: 0
  Buffers: shared hit=21 read=1 dirtied=3 written=1
  ->  Values Scan on "*VALUES*"  (cost=0.00..0.03 rows=2 width=56) (actual time=0.001..0.002 rows=2 loops=1)
Planning Time: 0.010 ms
Trigger for constraint insight_impressions_user_id_users_id_fk: time=0.148 calls=2
Execution Time: 0.506 ms
```


### Insights: GET /insights/daymap

- Q2 again: 0.19 ms (regular).
- Q7 again: 0.09 ms (regular).
- Q32 again: 0.04 ms (heavy).
- Q11 again: 0.01 ms (regular).
- Q12 again: 0.31 ms (heavy).
- Q33 again: 0.59 ms (heavy).
- Q13 again: 0.04 ms (heavy).
- Q34 again: 0.05 ms (regular).
- Q35 again: 0.05 ms (heavy).
- Q36 again: 0.03 ms (heavy).
- Q37 again: 0.04 ms (heavy).

### Insights: GET /insights/money-type

- Q2 again: 0.06 ms (regular).
- Q40 again: 0.04 ms (heavy).
- Q7 again: 0.03 ms (regular).
- Q11 again: 0.01 ms (regular).
- Q12 again: 0.23 ms (heavy).
- Q33 again: 0.53 ms (heavy).
- Q13 again: 0.04 ms (regular).
- Q34 again: 0.04 ms (heavy).
- Q35 again: 0.08 ms (regular).
- Q36 again: 0.06 ms (heavy).
- Q37 again: 0.03 ms (heavy).

### Insights: GET /insights/report-card

- Q2 again: 0.09 ms (heavy).
- Q7 again: 0.03 ms (heavy).
- Q32 again: 0.04 ms (heavy).
- Q11 again: 0.01 ms (heavy).
- Q12 again: 0.25 ms (heavy).
- Q33 again: 0.56 ms (heavy).
- Q13 again: 0.03 ms (heavy).
- Q34 again: 0.05 ms (heavy).
- Q35 again: 0.08 ms (regular).
- Q36 again: 0.07 ms (regular).
- Q37 again: 0.03 ms (heavy).

### Insights: GET /insights/monthly-read

- Q2 again: 0.06 ms (regular).
- Q7 again: 0.03 ms (regular).
- Q32 again: 0.07 ms (regular).
- Q11 again: 0.01 ms (regular).
- Q12 again: 0.19 ms (heavy).
- Q33 again: 0.45 ms (heavy).
- Q13 again: 0.03 ms (heavy).
- Q34 again: 0.04 ms (heavy).
- Q35 again: 0.04 ms (heavy).
- Q36 again: 0.04 ms (regular).
- Q37 again: 0.03 ms (heavy).

**Q44**, 0.03 ms (heavy):

```text
select … from "monthly_summaries" where ("monthly_summaries"."user_id" = $1 and "monthly_summaries"."cycle_start" = $2) limit $3

Limit  (cost=0.43..2.65 rows=1 width=657) (actual time=0.011..0.011 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Index Scan using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..2.65 rows=1 width=657) (actual time=0.011..0.011 rows=1 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (cycle_start = '2026-11-01'::date))
        Buffers: shared hit=4
Planning Time: 0.039 ms
Execution Time: 0.032 ms
```

- Q5 again: 0.07 ms (regular).

**Q45**, 0.04 ms (regular):

```text
select … from "user_themes" where ("user_themes"."user_id" = $1 and "user_themes"."selected" = $2) limit $3

Limit  (cost=0.00..0.00 rows=1 width=4) (actual time=0.031..0.031 rows=0 loops=1)
  ->  Seq Scan on user_themes  (cost=0.00..0.00 rows=1 width=4) (actual time=0.030..0.030 rows=0 loops=1)
        Filter: (selected AND (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid))
Planning:
  Buffers: shared hit=51 read=3 dirtied=1
Planning Time: 0.483 ms
Execution Time: 0.038 ms
```


### Insights: GET /insights/year

- Q2 again: 0.10 ms (regular).
- Q7 again: 0.03 ms (heavy).
- Q32 again: 0.04 ms (heavy).

**Q46**, 0.04 ms (heavy):

```text
select … from "monthly_summaries" where ("monthly_summaries"."user_id" = $1 and "monthly_summaries"."cycle_start" in ($2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12))

Index Scan using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..21.34 rows=4 width=9) (actual time=0.019..0.026 rows=11 loops=1)
  Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (cycle_start = ANY ('{2026-01-01,2026-02-01,2026-03-01,2026-04-01,2026-05-01,2026-06-01,2026-07-01,2026-08-01,2026-09-01,2026-10-01,2026-11-01}'::date[])))
  Buffers: shared hit=14
Planning Time: 0.040 ms
Execution Time: 0.039 ms
```

- Q11 again: 0.01 ms (heavy).
- Q12 again: 2.92 ms (heavy).

### Entry list: GET /entries, first sync

- Q2 again: 0.08 ms (heavy).

**Q47**, 0.01 ms (regular):

```text
select pg_advisory_xact_lock_shared(hashtextextended($1, 6))

Result  (cost=0.00..0.01 rows=1 width=4) (actual time=0.006..0.006 rows=1 loops=1)
Planning Time: 0.012 ms
Execution Time: 0.009 ms
```

- Q1 again: 0.03 ms (regular).
- Q7 again: 0.06 ms (heavy).

**Q48**, 0.40 ms (heavy):

```text
select … from "entries" where ("entries"."user_id" = $1 and "entries"."change_seq" > $2 and "entries"."entry_date" >= $3) order by "entries"."change_seq" asc limit $4

Limit  (cost=212.61..213.06 rows=182 width=184) (actual time=0.302..0.348 rows=501 loops=1)
  Buffers: shared hit=514
  ->  Sort  (cost=212.61..213.06 rows=182 width=184) (actual time=0.301..0.318 rows=501 loops=1)
        Sort Key: change_seq
        Sort Method: quicksort  Memory: 156kB
        Buffers: shared hit=514
        ->  Index Scan using entries_user_entry_date_idx on entries  (cost=0.57..205.78 rows=182 width=184) (actual time=0.014..0.213 rows=509 loops=1)
              Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (entry_date >= '2026-11-01'::date))
              Filter: (change_seq > '0'::bigint)
              Buffers: shared hit=514
Planning:
  Buffers: shared hit=6
Planning Time: 0.102 ms
Execution Time: 0.396 ms
```


**Q49**, 0.31 ms (regular):

```text
select … from "entries" where "entries"."user_id" = $1

Result  (cost=0.59..0.60 rows=1 width=8) (actual time=0.298..0.299 rows=1 loops=1)
  Buffers: shared read=5
  InitPlan 1
    ->  Limit  (cost=0.57..0.59 rows=1 width=8) (actual time=0.296..0.296 rows=1 loops=1)
          Buffers: shared read=5
          ->  Index Only Scan Backward using entries_user_change_seq_idx on entries  (cost=0.57..31.03 rows=1175 width=8) (actual time=0.295..0.295 rows=1 loops=1)
                Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
                Heap Fetches: 0
                Buffers: shared read=5
Planning:
  Buffers: shared hit=8 read=1
Planning Time: 0.128 ms
Execution Time: 0.309 ms
```


### Entry list: GET /entries, next page

- Q2 again: 0.06 ms (regular).
- Q47 again: 0.01 ms (heavy).
- Q1 again: 0.03 ms (heavy).

**Q50**, 0.03 ms (regular):

```text
select … from "entries" where ("entries"."user_id" = $1 and "entries"."change_seq" > $2) order by "entries"."change_seq" asc limit $3

Limit  (cost=0.57..564.05 rows=501 width=184) (actual time=0.013..0.013 rows=0 loops=1)
  Buffers: shared hit=4
  ->  Index Scan using entries_user_change_seq_idx on entries  (cost=0.57..1292.86 rows=1149 width=184) (actual time=0.013..0.013 rows=0 loops=1)
        Index Cond: ((user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid) AND (change_seq > '1885013'::bigint))
        Buffers: shared hit=4
Planning:
  Buffers: shared hit=1
Planning Time: 0.069 ms
Execution Time: 0.031 ms
```

- Q48 again: 0.18 ms (heavy).
- Q49 again: 0.30 ms (heavy).

### Entry list: GET /cycles/{start}/entries

- Q2 again: 0.05 ms (heavy).
- Q7 again: 0.03 ms (heavy).
- Q32 again: 0.04 ms (heavy).

**Q51**, 0.16 ms (heavy):

```text
select … from "entries" where ("entries"."user_id" = $1 and "entries"."deleted" = $2 and "entries"."entry_date" between $3 and $4) order by "entries"."entry_date" desc, "entries"."change_seq" desc limit $5

Limit  (cost=1.82..61.04 rows=51 width=184) (actual time=0.106..0.133 rows=51 loops=1)
  Buffers: shared hit=57
  ->  Incremental Sort  (cost=1.82..73.81 rows=62 width=184) (actual time=0.106..0.129 rows=51 loops=1)
        Sort Key: entry_date DESC, change_seq DESC
        Presorted Key: entry_date
        Full-sort Groups: 2  Sort Method: quicksort  Average Memory: 33kB  Peak Memory: 33kB
        Buffers: shared hit=57
        ->  Index Scan Backward using entries_user_entry_date_idx on entries  (cost=0.57..71.20 rows=62 width=184) (actual time=0.048..0.096 rows=53 loops=1)
              Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (entry_date >= '2025-12-01'::date) AND (entry_date <= '2025-12-31'::date))
              Filter: (NOT deleted)
              Buffers: shared hit=57
Planning:
  Buffers: shared hit=1
Planning Time: 0.076 ms
Execution Time: 0.161 ms
```


**Q52**, 0.02 ms (heavy):

```text
select … from "monthly_summaries" where ("monthly_summaries"."user_id" = $1 and "monthly_summaries"."cycle_start" = $2) limit $3

Limit  (cost=0.43..2.65 rows=1 width=5) (actual time=0.013..0.013 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Index Scan using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..2.65 rows=1 width=5) (actual time=0.012..0.012 rows=1 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (cycle_start = '2025-12-01'::date))
        Buffers: shared hit=4
Planning Time: 0.027 ms
Execution Time: 0.023 ms
```


### Entry list: POST /entries, one spend

- Q2 again: 0.08 ms (heavy).

**Q53**, 0.58 ms (regular):

```text
insert into "rate_limits" ("key", "window_start", "count") values ($1, $2, $3) on conflict ("key","window_start") do update set "count" = "rate_limits"."count" + 1 returning "count"

Insert on rate_limits  (cost=0.00..0.01 rows=1 width=44) (actual time=0.542..0.543 rows=1 loops=1)
  Conflict Resolution: UPDATE
  Conflict Arbiter Indexes: rate_limits_key_window_start_pk
  Tuples Inserted: 1
  Conflicting Tuples: 0
  Buffers: shared hit=10 read=8 dirtied=2
  ->  Result  (cost=0.00..0.01 rows=1 width=44) (actual time=0.001..0.001 rows=1 loops=1)
Planning:
  Buffers: shared hit=16
Planning Time: 0.097 ms
Execution Time: 0.585 ms
```

- Q19 again: 0.01 ms (regular).
- Q7 again: 0.03 ms (heavy).

**Q54**, 0.18 ms (regular):

```text
select … from "sync_events" where "sync_events"."event_id" = $1 limit $2

Limit  (cost=0.56..2.78 rows=1 width=108) (actual time=0.117..0.117 rows=0 loops=1)
  Buffers: shared read=4
  ->  Index Scan using sync_events_pkey on sync_events  (cost=0.56..2.78 rows=1 width=108) (actual time=0.116..0.116 rows=0 loops=1)
        Index Cond: (event_id = '76506683-623c-416e-9edf-97b275e6d253'::uuid)
        Buffers: shared read=4
Planning:
  Buffers: shared hit=65 read=3 dirtied=2
Planning Time: 0.521 ms
Execution Time: 0.176 ms
```


**Q55**, 0.17 ms (regular):

```text
select … from "entries" where "entries"."id" = $1 limit $2

Limit  (cost=0.57..2.79 rows=1 width=16) (actual time=0.161..0.161 rows=0 loops=1)
  Buffers: shared read=4
  ->  Index Only Scan using entries_pkey on entries  (cost=0.57..2.79 rows=1 width=16) (actual time=0.161..0.161 rows=0 loops=1)
        Index Cond: (id = '4d3a1ce4-bb9e-47a2-bc88-abb32446fee2'::uuid)
        Heap Fetches: 0
        Buffers: shared read=4
Planning:
  Buffers: shared hit=1
Planning Time: 0.026 ms
Execution Time: 0.169 ms
```


**Q56**, 0.93 ms (regular):

```text
insert into "entries" ("id", "user_id", "type", "amount_paise", "category", "income_kind", "note", "entry_date", "source", "occurred_at", "occurred_at_corrected", "received_at", "version", "change_seq", "deleted", "deleted_at", "goal_id", "goal_deposit_id", "bill_id", "statement_id", "updated_at") values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, default, default, default, default, default, default, default, default, $13) returning "id", "version", "change_seq"

Insert on entries  (cost=0.00..0.01 rows=1 width=209) (actual time=0.584..0.585 rows=1 loops=1)
  Buffers: shared hit=22 read=11 dirtied=6
  ->  Result  (cost=0.00..0.01 rows=1 width=209) (actual time=0.260..0.260 rows=1 loops=1)
        Buffers: shared hit=9 read=4 dirtied=1
Planning:
  Buffers: shared hit=1 read=2
Planning Time: 0.050 ms
Trigger for constraint entries_user_id_users_id_fk: time=0.178 calls=1
Trigger for constraint entries_goal_id_goals_id_fk: time=0.013 calls=1
Trigger for constraint entries_goal_deposit_id_goal_deposits_id_fk: time=0.011 calls=1
Trigger for constraint entries_bill_id_bills_id_fk: time=0.064 calls=1
Trigger for constraint entries_statement_id_statements_id_fk: time=0.059 calls=1
Execution Time: 0.928 ms
```


**Q57**, 0.03 ms (heavy):

```text
select … from "no_spend_days" where ("no_spend_days"."user_id" = $1 and "no_spend_days"."day" = $2 and "no_spend_days"."cancelled_at" is null) limit $3

Limit  (cost=0.42..2.64 rows=1 width=16) (actual time=0.018..0.018 rows=0 loops=1)
  Buffers: shared hit=3
  ->  Index Scan using no_spend_days_user_day_key on no_spend_days  (cost=0.42..2.64 rows=1 width=16) (actual time=0.017..0.017 rows=0 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid) AND (day = '2026-12-31'::date))
        Filter: (cancelled_at IS NULL)
        Buffers: shared hit=3
Planning Time: 0.036 ms
Execution Time: 0.031 ms
```


**Q58**, 0.53 ms (regular):

```text
insert into "sync_events" ("event_id", "user_id", "op", "entity_id", "status", "reject_code", "entity_version", "change_seq", "received_at") values ($1, $2, $3, $4, $5, $6, $7, $8, $9)

Insert on sync_events  (cost=0.00..0.01 rows=0 width=0) (actual time=0.414..0.414 rows=0 loops=1)
  Buffers: shared hit=4 read=10 dirtied=4
  ->  Result  (cost=0.00..0.01 rows=1 width=108) (actual time=0.001..0.001 rows=1 loops=1)
Planning Time: 0.007 ms
Trigger for constraint sync_events_user_id_users_id_fk: time=0.108 calls=1
Execution Time: 0.529 ms
```

- Q20 again: 0.04 ms (heavy).
- Q21 again: 0.41 ms (regular).
- Q22 again: 2.04 ms (heavy).
- Q23 again: 0.04 ms (heavy).
- Q24 again: 0.06 ms (heavy).
- Q25 again: 0.15 ms (regular).
- Q26 again: 0.07 ms (regular).
- Q27 again: 0.07 ms (regular).
- Q28 again: 0.04 ms (heavy).
- Q29 again: 0.03 ms (regular).
- Q30 again: 0.03 ms (heavy).
- Q31 again: 0.04 ms (regular).

### Export: ask and build


**Q59**, 0.03 ms (heavy):

```text
select … from "users" where "users"."id" = $1 limit $2 for update

Limit  (cost=0.42..2.65 rows=1 width=22) (actual time=0.021..0.021 rows=1 loops=1)
  Buffers: shared hit=6
  ->  LockRows  (cost=0.42..2.65 rows=1 width=22) (actual time=0.020..0.021 rows=1 loops=1)
        Buffers: shared hit=6
        ->  Index Scan using users_pkey on users  (cost=0.42..2.64 rows=1 width=22) (actual time=0.014..0.014 rows=1 loops=1)
              Index Cond: (id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
              Buffers: shared hit=4
Planning Time: 0.020 ms
Execution Time: 0.034 ms
```


**Q60**, 0.19 ms (heavy):

```text
select … from "privacy_requests" where ("privacy_requests"."user_id" = $1 and "privacy_requests"."kind" = $2 and ("privacy_requests"."status" in ($3, $4) or ("privacy_requests"."status" = $5 and "privacy_requests"."download_expires_at" > $6))) order by "privacy_requests"."requested_at" desc limit $7

Limit  (cost=2.52..2.53 rows=1 width=104) (actual time=0.161..0.161 rows=0 loops=1)
  Buffers: shared hit=1 read=1
  ->  Sort  (cost=2.52..2.53 rows=1 width=104) (actual time=0.160..0.160 rows=0 loops=1)
        Sort Key: requested_at DESC
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=1 read=1
        ->  Index Scan using privacy_requests_user_idx on privacy_requests  (cost=0.29..2.51 rows=1 width=104) (actual time=0.152..0.152 rows=0 loops=1)
              Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
              Filter: ((kind = 'export'::privacy_request_kind) AND ((status = ANY ('{queued,processing}'::privacy_request_status[])) OR ((status = 'ready'::privacy_request_status) AND (download_expires_at > '2026-12-31 16:30:00+00'::timestamp with time zone))))
              Buffers: shared hit=1 read=1
Planning Time: 0.047 ms
Execution Time: 0.186 ms
```

- Q1 again: 0.02 ms (regular).

**Q61**, 0.43 ms (regular):

```text
insert into "privacy_requests" ("id", "user_id", "kind", "status", "requested_at", "due_at", "completed_at", "download_object", "download_expires_at") values (default, $1, $2, $3, $4, $5, default, default, default) returning "id", "user_id", "kind", "status", "requested_at", "due_at", "completed_at", "download_object", "download_expires_at"

Insert on privacy_requests  (cost=0.00..0.01 rows=1 width=104) (actual time=0.417..0.418 rows=1 loops=1)
  Buffers: shared hit=2 read=8 dirtied=4
  ->  Result  (cost=0.00..0.01 rows=1 width=104) (actual time=0.021..0.021 rows=1 loops=1)
Planning:
  Buffers: shared hit=3
Planning Time: 0.029 ms
Execution Time: 0.426 ms
```


**Q62**, 0.75 ms (regular):

```text
insert into "audit_log" ("id", "at", "actor_type", "actor", "action", "target_user_id", "reason", "details") values (default, $1, $2, $3, $4, $5, default, $6)

Insert on audit_log  (cost=0.00..0.01 rows=0 width=0) (actual time=0.746..0.746 rows=0 loops=1)
  Buffers: shared hit=39 read=14 dirtied=4
  ->  Result  (cost=0.00..0.01 rows=1 width=172) (actual time=0.007..0.008 rows=1 loops=1)
Planning Time: 0.010 ms
Execution Time: 0.753 ms
```


**Q63**, 0.07 ms (regular):

```text
select … from "privacy_requests" inner join "users" on "users"."id" = "privacy_requests"."user_id" where ("privacy_requests"."kind" = $1 and "privacy_requests"."status" = $2 and ("privacy_requests"."download_expires_at" <= $3 or "users"."status" = $4)) limit $5

Limit  (cost=0.70..4.54 rows=1 width=48) (actual time=0.044..0.045 rows=0 loops=1)
  Buffers: shared hit=20
  ->  Nested Loop  (cost=0.70..4.54 rows=1 width=48) (actual time=0.044..0.044 rows=0 loops=1)
        Buffers: shared hit=20
        ->  Index Scan using privacy_requests_due_idx on privacy_requests  (cost=0.29..1.89 rows=1 width=72) (actual time=0.008..0.011 rows=4 loops=1)
              Index Cond: (status = 'ready'::privacy_request_status)
              Filter: (kind = 'export'::privacy_request_kind)
              Buffers: shared hit=4
        ->  Index Scan using users_pkey on users  (cost=0.42..2.64 rows=1 width=20) (actual time=0.008..0.008 rows=0 loops=4)
              Index Cond: (id = privacy_requests.user_id)
              Filter: ((privacy_requests.download_expires_at <= '2026-12-31 16:30:00+00'::timestamp with time zone) OR (status = 'deleted'::user_status))
              Rows Removed by Filter: 1
              Buffers: shared hit=16
Planning:
  Buffers: shared hit=12 read=5 dirtied=2
Planning Time: 0.379 ms
Execution Time: 0.069 ms
```


**Q64**, 0.03 ms (heavy):

```text
select … from "privacy_requests" where ("privacy_requests"."kind" = $1 and "privacy_requests"."status" = $2) order by "privacy_requests"."requested_at" asc limit $3

Limit  (cost=1.90..1.90 rows=1 width=24) (actual time=0.019..0.019 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Sort  (cost=1.90..1.90 rows=1 width=24) (actual time=0.018..0.018 rows=1 loops=1)
        Sort Key: requested_at
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=4
        ->  Index Scan using privacy_requests_due_idx on privacy_requests  (cost=0.29..1.89 rows=1 width=24) (actual time=0.012..0.013 rows=1 loops=1)
              Index Cond: (status = 'queued'::privacy_request_status)
              Filter: (kind = 'export'::privacy_request_kind)
              Buffers: shared hit=4
Planning Time: 0.025 ms
Execution Time: 0.034 ms
```


**Q65**, 0.02 ms (regular):

```text
select … from "privacy_requests" where ("privacy_requests"."id" = $1 and "privacy_requests"."status" = $2) limit $3

Limit  (cost=0.29..1.89 rows=1 width=104) (actual time=0.009..0.009 rows=1 loops=1)
  Buffers: shared hit=3
  ->  Index Scan using privacy_requests_due_idx on privacy_requests  (cost=0.29..1.89 rows=1 width=104) (actual time=0.008..0.009 rows=1 loops=1)
        Index Cond: (status = 'queued'::privacy_request_status)
        Filter: (id = 'cf51b09c-6f52-4583-abd5-4cca513d8e9d'::uuid)
        Buffers: shared hit=3
Planning Time: 0.024 ms
Execution Time: 0.018 ms
```


**Q66**, 0.02 ms (regular):

```text
select … from "users" where "users"."id" = $1 limit $2

Limit  (cost=0.42..2.64 rows=1 width=4) (actual time=0.011..0.011 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Index Scan using users_pkey on users  (cost=0.42..2.64 rows=1 width=4) (actual time=0.011..0.011 rows=1 loops=1)
        Index Cond: (id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared hit=4
Planning Time: 0.035 ms
Execution Time: 0.019 ms
```

- Q3 again: 0.02 ms (heavy).
- Q8 again: 0.03 ms (heavy).

**Q67**, 0.06 ms (heavy):

```text
select … from "assessments" where "assessments"."user_id" = $1 order by "assessments"."created_at" asc

Sort  (cost=17.41..17.44 rows=14 width=1791) (actual time=0.038..0.039 rows=13 loops=1)
  Sort Key: created_at
  Sort Method: quicksort  Memory: 47kB
  Buffers: shared hit=16
  ->  Index Scan using assessments_user_created_idx on assessments  (cost=0.43..17.14 rows=14 width=1791) (actual time=0.013..0.021 rows=13 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=16
Planning Time: 0.030 ms
Execution Time: 0.055 ms
```


**Q68**, 0.68 ms (heavy):

```text
select … from "monthly_plans" where "monthly_plans"."user_id" = $1 order by "monthly_plans"."cycle_start" asc

Index Scan using monthly_plans_user_cycle_key on monthly_plans  (cost=0.43..16.02 rows=13 width=206) (actual time=0.103..0.660 rows=13 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=4 read=12
Planning Time: 0.038 ms
Execution Time: 0.676 ms
```


**Q69**, 0.03 ms (heavy):

```text
select … from "tracker_profiles" where "tracker_profiles"."user_id" = $1

Index Scan using tracker_profiles_pkey on tracker_profiles  (cost=0.42..2.64 rows=1 width=60) (actual time=0.017..0.018 rows=1 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=4
Planning Time: 0.028 ms
Execution Time: 0.031 ms
```


**Q70**, 1.01 ms (heavy):

```text
select … from "balance_updates" where "balance_updates"."user_id" = $1 order by "balance_updates"."at" asc

Sort  (cost=16.26..16.29 rows=13 width=52) (actual time=0.989..0.989 rows=13 loops=1)
  Sort Key: at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=1 read=15
  ->  Index Scan using balance_updates_user_at_idx on balance_updates  (cost=0.42..16.01 rows=13 width=52) (actual time=0.191..0.979 rows=13 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=1 read=15
Planning Time: 0.026 ms
Execution Time: 1.007 ms
```


**Q71**, 2.32 ms (heavy):

```text
select … from "entries" where "entries"."user_id" = $1 order by "entries"."entry_date" asc, "entries"."occurred_at" asc

Incremental Sort  (cost=4.09..1348.68 rows=1175 width=184) (actual time=0.056..2.184 rows=3412 loops=1)
  Sort Key: entry_date, occurred_at
  Presorted Key: entry_date
  Full-sort Groups: 95  Sort Method: quicksort  Average Memory: 30kB  Peak Memory: 30kB
  Buffers: shared hit=3420
  ->  Index Scan using entries_user_entry_date_idx on entries  (cost=0.57..1316.82 rows=1175 width=184) (actual time=0.012..1.408 rows=3412 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=3420
Planning:
  Buffers: shared hit=1
Planning Time: 0.055 ms
Execution Time: 2.317 ms
```


**Q72**, 0.04 ms (heavy):

```text
select … from "no_spend_days" where "no_spend_days"."user_id" = $1 order by "no_spend_days"."day" asc

Index Scan using no_spend_days_user_day_key on no_spend_days  (cost=0.42..37.26 rows=32 width=60) (actual time=0.024..0.024 rows=0 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=3
Planning Time: 0.044 ms
Execution Time: 0.041 ms
```


**Q73**, 0.01 ms (regular):

```text
select … from "category_remaps" where "category_remaps"."user_id" = $1

Seq Scan on category_remaps  (cost=0.00..0.00 rows=1 width=32) (actual time=0.002..0.003 rows=0 loops=1)
  Filter: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
Planning:
  Buffers: shared hit=3
Planning Time: 0.054 ms
Execution Time: 0.008 ms
```


**Q74**, 0.05 ms (heavy):

```text
select … from "goals" where "goals"."user_id" = $1 order by "goals"."created_at" asc

Sort  (cost=3.02..3.02 rows=3 width=106) (actual time=0.030..0.031 rows=2 loops=1)
  Sort Key: created_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=5
  ->  Index Scan using goals_user_idx on goals  (cost=0.42..2.99 rows=3 width=106) (actual time=0.015..0.017 rows=2 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=5
Planning Time: 0.037 ms
Execution Time: 0.049 ms
```


**Q75**, 0.07 ms (heavy):

```text
select … from "goal_deposits" where "goal_deposits"."user_id" = $1 order by "goal_deposits"."deposit_date" asc

Sort  (cost=65.09..65.23 rows=56 width=116) (actual time=0.056..0.058 rows=36 loops=1)
  Sort Key: deposit_date
  Sort Method: quicksort  Memory: 28kB
  Buffers: shared hit=40
  ->  Index Scan using goal_deposits_user_idempotency_key on goal_deposits  (cost=0.56..63.46 rows=56 width=116) (actual time=0.016..0.045 rows=36 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=40
Planning Time: 0.030 ms
Execution Time: 0.071 ms
```


**Q76**, 0.03 ms (regular):

```text
select … from "bills" where "bills"."user_id" = $1 order by "bills"."created_at" asc

Sort  (cost=3.03..3.03 rows=3 width=100) (actual time=0.012..0.012 rows=0 loops=1)
  Sort Key: created_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=3
  ->  Index Scan using bills_user_idx on bills  (cost=0.42..3.00 rows=3 width=100) (actual time=0.008..0.008 rows=0 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared hit=3
Planning:
  Buffers: shared hit=83
Planning Time: 0.311 ms
Execution Time: 0.034 ms
```


**Q77**, 0.26 ms (heavy):

```text
select … from "statements" where "statements"."user_id" = $1 order by "statements"."uploaded_at" asc

Sort  (cost=2.65..2.65 rows=1 width=194) (actual time=0.244..0.244 rows=1 loops=1)
  Sort Key: uploaded_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=1 read=3
  ->  Index Scan using statements_user_idx on statements  (cost=0.42..2.64 rows=1 width=194) (actual time=0.239..0.239 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=1 read=3
Planning Time: 0.026 ms
Execution Time: 0.259 ms
```


**Q78**, 0.12 ms (heavy):

```text
select … from "coin_ledger" where "coin_ledger"."user_id" = $1 order by "coin_ledger"."created_at" asc

Sort  (cost=114.24..114.48 rows=98 width=173) (actual time=0.102..0.105 rows=93 loops=1)
  Sort Key: created_at
  Sort Method: quicksort  Memory: 36kB
  Buffers: shared hit=97
  ->  Index Scan using coin_ledger_user_created_idx on coin_ledger  (cost=0.56..110.99 rows=98 width=173) (actual time=0.013..0.080 rows=93 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=97
Planning:
  Buffers: shared hit=2
Planning Time: 0.037 ms
Execution Time: 0.120 ms
```


**Q79**, 0.04 ms (regular):

```text
select … from "streak_freezes" where "streak_freezes"."user_id" = $1 order by "streak_freezes"."purchased_at" asc

Sort  (cost=3.53..3.53 rows=2 width=68) (actual time=0.027..0.027 rows=0 loops=1)
  Sort Key: purchased_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=3
  ->  Index Scan using streak_freezes_user_idx on streak_freezes  (cost=0.42..3.52 rows=2 width=68) (actual time=0.014..0.014 rows=0 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared hit=3
Planning Time: 0.045 ms
Execution Time: 0.045 ms
```


**Q80**, 0.01 ms (regular):

```text
select … from "user_themes" where "user_themes"."user_id" = $1

Seq Scan on user_themes  (cost=0.00..0.00 rows=1 width=45) (actual time=0.002..0.002 rows=0 loops=1)
  Filter: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
Planning:
  Buffers: shared hit=7
Planning Time: 0.072 ms
Execution Time: 0.007 ms
```


**Q81**, 0.06 ms (heavy):

```text
select … from "streaks" where "streaks"."user_id" = $1

Index Scan using streaks_pkey on streaks  (cost=0.42..2.64 rows=1 width=36) (actual time=0.024..0.024 rows=1 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=4
Planning Time: 0.032 ms
Execution Time: 0.064 ms
```


**Q82**, 0.34 ms (heavy):

```text
select … from "streak_days" where "streak_days"."user_id" = $1 order by "streak_days"."day" asc

Index Scan using streak_days_user_id_day_pk on streak_days  (cost=0.56..461.51 rows=409 width=32) (actual time=0.022..0.315 rows=395 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=401
Planning Time: 0.033 ms
Execution Time: 0.341 ms
```


**Q83**, 0.25 ms (heavy):

```text
select … from "user_badges" where "user_badges"."user_id" = $1 order by "user_badges"."earned_at" asc

Sort  (cost=2.65..2.65 rows=1 width=60) (actual time=0.233..0.233 rows=1 loops=1)
  Sort Key: earned_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=1 read=3
  ->  Index Scan using user_badges_user_id_badge_pk on user_badges  (cost=0.42..2.64 rows=1 width=60) (actual time=0.223..0.224 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=1 read=3
Planning Time: 0.029 ms
Execution Time: 0.249 ms
```


**Q84**, 0.08 ms (heavy):

```text
select … from "weekly_checkins" where "weekly_checkins"."user_id" = $1 order by "weekly_checkins"."week_ending" asc

Index Scan using weekly_checkins_user_week_key on weekly_checkins  (cost=0.56..64.11 rows=56 width=653) (actual time=0.017..0.070 rows=56 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=61
Planning Time: 0.026 ms
Execution Time: 0.080 ms
```


**Q85**, 0.03 ms (heavy):

```text
select … from "monthly_summaries" where "monthly_summaries"."user_id" = $1 order by "monthly_summaries"."cycle_start" asc

Index Scan using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..14.91 rows=12 width=657) (actual time=0.015..0.023 rows=12 loops=1)
  Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
  Buffers: shared hit=15
Planning Time: 0.032 ms
Execution Time: 0.034 ms
```


**Q86**, 0.01 ms (regular):

```text
select … from "notification_prefs" where "notification_prefs"."user_id" = $1

Seq Scan on notification_prefs  (cost=0.00..0.00 rows=1 width=38) (actual time=0.002..0.003 rows=0 loops=1)
  Filter: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
Planning:
  Buffers: shared hit=33 read=1
Planning Time: 0.270 ms
Execution Time: 0.008 ms
```


**Q87**, 1.79 ms (heavy):

```text
select … from "notifications" where "notifications"."user_id" = $1 order by "notifications"."scheduled_for" asc

Sort  (cost=35.77..35.84 rows=30 width=109) (actual time=1.765..1.767 rows=31 loops=1)
  Sort Key: scheduled_for
  Sort Method: quicksort  Memory: 28kB
  Buffers: shared hit=4 read=30
  ->  Index Scan using notifications_user_dedupe_key on notifications  (cost=0.43..35.03 rows=30 width=109) (actual time=0.022..1.745 rows=31 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=4 read=30
Planning Time: 0.027 ms
Execution Time: 1.786 ms
```


**Q88**, 0.06 ms (regular):

```text
select … from "insight_impressions" where "insight_impressions"."user_id" = $1 order by "insight_impressions"."shown_on" asc

Sort  (cost=2.04..2.07 rows=14 width=36) (actual time=0.027..0.028 rows=17 loops=1)
  Sort Key: shown_on
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=5
  ->  Index Only Scan using insight_impressions_user_id_surface_shown_on_insight_pk on insight_impressions  (cost=0.43..1.77 rows=14 width=36) (actual time=0.016..0.021 rows=17 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Heap Fetches: 3
        Buffers: shared hit=5
Planning:
  Buffers: shared hit=37
Planning Time: 0.158 ms
Execution Time: 0.062 ms
```


**Q89**, 0.02 ms (heavy):

```text
select … from "user_moments" where "user_moments"."user_id" = $1 order by "user_moments"."seen_at" asc

Sort  (cost=0.01..0.02 rows=1 width=28) (actual time=0.011..0.011 rows=0 loops=1)
  Sort Key: seen_at
  Sort Method: quicksort  Memory: 25kB
  ->  Seq Scan on user_moments  (cost=0.00..0.00 rows=1 width=28) (actual time=0.001..0.001 rows=0 loops=1)
        Filter: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
Planning:
  Buffers: shared hit=1
Planning Time: 0.020 ms
Execution Time: 0.019 ms
```


**Q90**, 0.26 ms (heavy):

```text
select … from "consents" where "consents"."user_id" = $1 order by "consents"."created_at" asc

Sort  (cost=3.24..3.24 rows=2 width=211) (actual time=0.239..0.239 rows=2 loops=1)
  Sort Key: created_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=1 read=4
  ->  Index Scan using consents_user_type_created_idx on consents  (cost=0.42..3.23 rows=2 width=211) (actual time=0.189..0.233 rows=2 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=1 read=4
Planning Time: 0.025 ms
Execution Time: 0.255 ms
```


**Q91**, 0.08 ms (heavy):

```text
select … from "devices" where "devices"."user_id" = $1 order by "devices"."first_seen_at" asc

Sort  (cost=2.65..2.65 rows=1 width=255) (actual time=0.066..0.067 rows=2 loops=1)
  Sort Key: first_seen_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=6
  ->  Index Scan using devices_user_install_key on devices  (cost=0.42..2.64 rows=1 width=255) (actual time=0.055..0.058 rows=2 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7b81-8a4c-0008ac000001'::uuid)
        Buffers: shared hit=6
Planning Time: 0.035 ms
Execution Time: 0.081 ms
```


**Q92**, 0.01 ms (regular):

```text
select … from "entitlements" where "entitlements"."user_id" = $1

Seq Scan on entitlements  (cost=0.00..0.00 rows=1 width=37) (actual time=0.002..0.003 rows=0 loops=1)
  Filter: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
Planning:
  Buffers: shared hit=28 read=1
Planning Time: 0.194 ms
Execution Time: 0.007 ms
```


**Q93**, 0.04 ms (regular):

```text
select … from "privacy_requests" where "privacy_requests"."user_id" = $1 order by "privacy_requests"."requested_at" asc

Sort  (cost=2.51..2.52 rows=1 width=104) (actual time=0.021..0.021 rows=1 loops=1)
  Sort Key: requested_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=4
  ->  Index Scan using privacy_requests_user_idx on privacy_requests  (cost=0.29..2.50 rows=1 width=104) (actual time=0.013..0.013 rows=1 loops=1)
        Index Cond: (user_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid)
        Buffers: shared hit=4
Planning Time: 0.022 ms
Execution Time: 0.036 ms
```


**Q94**, 0.04 ms (heavy):

```text
select … from "goal_milestones" where "goal_milestones"."goal_id" in ($1, $2)

Index Scan using goal_milestones_goal_id_percent_pk on goal_milestones  (cost=0.42..9.60 rows=6 width=26) (actual time=0.020..0.029 rows=4 loops=1)
  Index Cond: (goal_id = ANY ('{019ad7f6-b120-7d47-85d3-0008ac000d44,019ad7f7-9b80-7abf-86b8-0008ac000d45}'::uuid[]))
  Buffers: shared hit=10
Planning Time: 0.021 ms
Execution Time: 0.037 ms
```


**Q95**, 0.01 ms (regular):

```text
select … from "referrals" where ("referrals"."referrer_id" = $1 or "referrals"."friend_id" = $2) order by "referrals"."created_at" asc

Sort  (cost=0.01..0.02 rows=1 width=184) (actual time=0.004..0.005 rows=0 loops=1)
  Sort Key: created_at
  Sort Method: quicksort  Memory: 25kB
  ->  Seq Scan on referrals  (cost=0.00..0.00 rows=1 width=184) (actual time=0.001..0.001 rows=0 loops=1)
        Filter: ((referrer_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid) OR (friend_id = '019b064f-02c0-7443-9b6b-00089a000001'::uuid))
Planning:
  Buffers: shared hit=22
Planning Time: 0.105 ms
Execution Time: 0.013 ms
```


**Q96**, 0.08 ms (regular):

```text
update "privacy_requests" set "status" = $1, "completed_at" = $2, "download_object" = $3, "download_expires_at" = $4 where ("privacy_requests"."id" = $5 and "privacy_requests"."status" = $6) returning "id", "user_id", "kind", "status", "requested_at", "due_at", "completed_at", "download_object", "download_expires_at"

Update on privacy_requests  (cost=0.29..1.89 rows=1 width=58) (actual time=0.045..0.046 rows=1 loops=1)
  Buffers: shared hit=12
  ->  Index Scan using privacy_requests_due_idx on privacy_requests  (cost=0.29..1.89 rows=1 width=58) (actual time=0.012..0.013 rows=1 loops=1)
        Index Cond: (status = 'queued'::privacy_request_status)
        Filter: (id = 'cf51b09c-6f52-4583-abd5-4cca513d8e9d'::uuid)
        Buffers: shared hit=3
Planning Time: 0.031 ms
Execution Time: 0.084 ms
```


**Q97**, 0.24 ms (heavy):

```text
insert into "notifications" ("id", "user_id", "kind", "channel", "dedupe_key", "status", "scheduled_for", "sent_at", "skip_reason", "variant", "created_at") values (default, $1, $2, $3, $4, default, $5, default, default, default, $6) on conflict ("user_id","dedupe_key") do nothing returning "id", "user_id", "kind", "channel", "dedupe_key", "status", "scheduled_for", "sent_at", "skip_reason", "variant", "created_at"

Insert on notifications  (cost=0.00..0.01 rows=1 width=192) (actual time=0.158..0.158 rows=1 loops=1)
  Conflict Resolution: NOTHING
  Conflict Arbiter Indexes: notifications_user_dedupe_key
  Tuples Inserted: 1
  Conflicting Tuples: 0
  Buffers: shared hit=13 read=1 dirtied=1
  ->  Result  (cost=0.00..0.01 rows=1 width=192) (actual time=0.005..0.005 rows=1 loops=1)
Planning Time: 0.012 ms
Trigger for constraint notifications_user_id_users_id_fk: time=0.072 calls=1
Execution Time: 0.242 ms
```


**Q98**, 0.06 ms (heavy):

```text
select … from "bill_occurrences" where "bill_occurrences"."bill_id" in ($1, $2, $3)

Index Scan using bill_occurrences_bill_id_due_date_pk on bill_occurrences  (cost=0.43..48.12 rows=39 width=48) (actual time=0.017..0.052 rows=39 loops=1)
  Index Cond: (bill_id = ANY ('{019ad7f5-c6c0-771e-b3f2-0008ac000d1a,019ad7f5-c6c0-77ad-a4c8-0008ac000d28,019ad7f5-c6c0-7061-ac9c-0008ac000d36}'::uuid[]))
  Buffers: shared hit=48
Planning Time: 0.021 ms
Execution Time: 0.061 ms
```


### Cycle close: who is due


**Q99**, 163.68 ms (all):

```text
select … from "tracker_profiles" inner join "users" on "users"."id" = "tracker_profiles"."user_id" where ("tracker_profiles"."salary_day" in ($1) and "users"."status" = $2) order by "tracker_profiles"."user_id"

Merge Join  (cost=0.83..8548.22 rows=32110 width=18) (actual time=0.025..162.450 rows=32252 loops=1)
  Merge Cond: (tracker_profiles.user_id = users.id)
  Buffers: shared hit=197739 read=2870 dirtied=2
  ->  Index Scan using tracker_profiles_pkey on tracker_profiles  (cost=0.42..3539.06 rows=32110 width=18) (actual time=0.014..59.678 rows=32252 loops=1)
        Filter: (salary_day = '1'::smallint)
        Rows Removed by Filter: 67748
        Buffers: shared hit=99217 read=1045 dirtied=1
  ->  Index Scan using users_pkey on users  (cost=0.42..4357.78 rows=100000 width=16) (actual time=0.008..93.564 rows=100000 loops=1)
        Filter: (status = 'active'::user_status)
        Rows Removed by Filter: 2
        Buffers: shared hit=98522 read=1825 dirtied=1
Planning:
  Buffers: shared hit=20 read=2
Planning Time: 0.281 ms
Execution Time: 163.684 ms
```


### Cycle close: one member

- Q19 again: 0.01 ms (regular).
- Q7 again: 0.05 ms (heavy).
- Q8 again: 0.26 ms (heavy).
- Q9 again: 67.17 ms (heavy).
- Q10 again: 0.20 ms (heavy).

**Q100**, 0.50 ms (regular):

```text
insert into "entries" ("id", "user_id", "type", "amount_paise", "category", "income_kind", "note", "entry_date", "source", "occurred_at", "occurred_at_corrected", "received_at", "version", "change_seq", "deleted", "deleted_at", "goal_id", "goal_deposit_id", "bill_id", "statement_id", "updated_at") values ($1, $2, $3, $4, $5, default, default, $6, $7, $8, $9, $10, default, default, default, default, default, default, default, default, $11) on conflict do nothing

Insert on entries  (cost=0.00..0.01 rows=0 width=0) (actual time=0.362..0.362 rows=0 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 1
  Conflicting Tuples: 0
  Buffers: shared hit=21 read=3 dirtied=2
  ->  Result  (cost=0.00..0.01 rows=1 width=209) (actual time=0.007..0.007 rows=1 loops=1)
        Buffers: shared hit=1
Planning Time: 0.012 ms
Trigger for constraint entries_user_id_users_id_fk: time=0.102 calls=1
Trigger for constraint entries_goal_id_goals_id_fk: time=0.002 calls=1
Trigger for constraint entries_goal_deposit_id_goal_deposits_id_fk: time=0.002 calls=1
Trigger for constraint entries_bill_id_bills_id_fk: time=0.002 calls=1
Trigger for constraint entries_statement_id_statements_id_fk: time=0.001 calls=1
Execution Time: 0.498 ms
```


**Q101**, 0.11 ms (regular):

```text
select … from "monthly_summaries" where ("monthly_summaries"."user_id" = $1 and "monthly_summaries"."cycle_start" = $2) limit $3

Limit  (cost=0.43..2.65 rows=1 width=16) (actual time=0.103..0.103 rows=0 loops=1)
  Buffers: shared hit=1 read=2
  ->  Index Scan using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..2.65 rows=1 width=16) (actual time=0.102..0.102 rows=0 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7ff1-9a9d-001836000001'::uuid) AND (cycle_start = '2026-12-01'::date))
        Buffers: shared hit=1 read=2
Planning Time: 0.028 ms
Execution Time: 0.113 ms
```

- Q52 again: 0.02 ms (heavy).
- Q11 again: 0.01 ms (regular).
- Q12 again: 0.29 ms (heavy).
- Q33 again: 0.71 ms (heavy).
- Q13 again: 0.23 ms (regular).
- Q34 again: 0.26 ms (regular).
- Q35 again: 1.72 ms (heavy).
- Q36 again: 0.17 ms (regular).
- Q37 again: 0.03 ms (regular).

**Q102**, 1.15 ms (regular):

```text
update "monthly_plans" set "status" = $1, "roll_spent_paise" = $2, "roll_closing_paise" = $3, "roll_excess_paise" = $4, "closed_at" = $5 where "monthly_plans"."id" = $6

Update on monthly_plans  (cost=0.43..2.65 rows=0 width=0) (actual time=1.041..1.041 rows=0 loops=1)
  Buffers: shared hit=16 read=9 dirtied=6
  ->  Index Scan using monthly_plans_pkey on monthly_plans  (cost=0.43..2.65 rows=1 width=42) (actual time=0.236..0.237 rows=1 loops=1)
        Index Cond: (id = '01a22dc1-b800-7703-9df3-001836000373'::uuid)
        Buffers: shared hit=1 read=3
Planning Time: 0.033 ms
Execution Time: 1.148 ms
```

- Q5 again: 0.98 ms (regular).
- Q25 again: 0.97 ms (heavy).
- Q26 again: 0.44 ms (heavy).

**Q103**, 0.20 ms (regular):

```text
select … from "balance_updates" where "balance_updates"."user_id" = $1 order by "balance_updates"."at" asc

Sort  (cost=16.26..16.29 rows=13 width=16) (actual time=0.192..0.192 rows=1 loops=1)
  Sort Key: at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=1 read=3
  ->  Index Scan using balance_updates_user_at_idx on balance_updates  (cost=0.42..16.01 rows=13 width=16) (actual time=0.188..0.189 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7ff1-9a9d-001836000001'::uuid)
        Buffers: shared hit=1 read=3
Planning Time: 0.027 ms
Execution Time: 0.204 ms
```

- Q6 again: 0.03 ms (heavy).

**Q104**, 0.21 ms (regular):

```text
select … from "goals" where ("goals"."user_id" = $1 and "goals"."kind" = $2 and "goals"."status" <> $3) limit $4

Limit  (cost=0.41..2.63 rows=1 width=106) (actual time=0.198..0.198 rows=0 loops=1)
  Buffers: shared read=3
  ->  Index Scan using goals_one_emergency_per_user_key on goals  (cost=0.41..2.63 rows=1 width=106) (actual time=0.198..0.198 rows=0 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-7ff1-9a9d-001836000001'::uuid)
        Buffers: shared read=3
Planning Time: 0.038 ms
Execution Time: 0.207 ms
```


**Q105**, 0.21 ms (regular):

```text
insert into "benchmark_versions" ("version", "source_sha256", "imported_at") values ($1, $2, default) on conflict do nothing

Insert on benchmark_versions  (cost=0.00..0.01 rows=0 width=0) (actual time=0.205..0.205 rows=0 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 0
  Conflicting Tuples: 1
  Buffers: shared hit=13 read=3 dirtied=1
  ->  Result  (cost=0.00..0.01 rows=1 width=72) (actual time=0.001..0.001 rows=1 loops=1)
Planning:
  Buffers: shared hit=2 read=1
Planning Time: 0.033 ms
Execution Time: 0.211 ms
```


**Q106**, 0.82 ms (regular):

```text
insert into "assessments" ("id", "user_id", "profile_id", "trigger", "identity", "provisional", "engine_version", "benchmark_version", "result", "internal", "created_at") values (default, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning "id", "user_id", "profile_id", "trigger", "identity", "provisional", "engine_version", "benchmark_version", "result", "internal", "created_at"

Insert on assessments  (cost=0.00..0.01 rows=1 width=193) (actual time=0.363..0.363 rows=1 loops=1)
  Buffers: shared hit=6 read=7 dirtied=5 written=1
  ->  Result  (cost=0.00..0.01 rows=1 width=193) (actual time=0.024..0.024 rows=1 loops=1)
Planning Time: 0.011 ms
Trigger for constraint assessments_user_id_users_id_fk: time=0.150 calls=1
Trigger for constraint assessments_profile_id_financial_profiles_id_fk: time=0.073 calls=1
Trigger for constraint assessments_benchmark_version_benchmark_versions_version_fk: time=0.209 calls=1
Execution Time: 0.817 ms
```


**Q107**, 0.03 ms (heavy):

```text
select … from "monthly_plans" where ("monthly_plans"."user_id" = $1 and "monthly_plans"."cycle_start" < $2) order by "monthly_plans"."cycle_start" desc limit $3

Limit  (cost=0.43..1.63 rows=1 width=206) (actual time=0.012..0.012 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Index Scan Backward using monthly_plans_user_cycle_key on monthly_plans  (cost=0.43..16.06 rows=13 width=206) (actual time=0.011..0.011 rows=1 loops=1)
        Index Cond: ((user_id = '019ad7f5-c6c0-7fe8-8b81-001ef0000001'::uuid) AND (cycle_start < '2027-01-01'::date))
        Buffers: shared hit=4
Planning Time: 0.040 ms
Execution Time: 0.028 ms
```


**Q108**, 0.53 ms (regular):

```text
insert into "monthly_plans" ("id", "user_id", "cycle_start", "cycle_end", "status", "assessment_id", "provisional", "essentials_paise", "emergency_paise", "lifestyle_paise", "roll_paise", "investment_paise", "deficit_paise", "emergency_target_paise", "roll_cap_paise", "emergency_complete", "extra_income_paise", "roll_opening_paise", "roll_contribution_paise", "roll_spent_paise", "roll_closing_paise", "roll_excess_paise", "emergency_opening_paise", "emergency_contribution_paise", "created_at", "closed_at") values (default, $1, $2, $3, default, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, default, default, default, $18, $19, $20, default) on conflict do nothing returning "id", "user_id", "cycle_start", "cycle_end", "status", "assessment_id", "provisional", "essentials_paise", "emergency_paise", "lifestyle_paise", "roll_paise", "investment_paise", "deficit_paise", "emergency_target_paise", "roll_cap_paise", "emergency_complete", "extra_income_paise", "roll_opening_paise", "roll_contribution_paise", "roll_spent_paise", "roll_closing_paise", "roll_excess_paise", "emergency_opening_paise", "emergency_contribution_paise", "created_at", "closed_at"

Insert on monthly_plans  (cost=0.00..0.01 rows=1 width=206) (actual time=0.351..0.352 rows=1 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 1
  Conflicting Tuples: 0
  Buffers: shared hit=13 read=6 dirtied=3
  ->  Result  (cost=0.00..0.01 rows=1 width=206) (actual time=0.009..0.009 rows=1 loops=1)
Planning Time: 0.017 ms
Trigger for constraint monthly_plans_user_id_users_id_fk: time=0.100 calls=1
Trigger for constraint monthly_plans_assessment_id_assessments_id_fk: time=0.063 calls=1
Execution Time: 0.529 ms
```

- Q45 again: 0.01 ms (regular).

**Q109**, 0.51 ms (regular):

```text
insert into "monthly_summaries" ("id", "user_id", "cycle_start", "cycle_end", "spent_paise", "income_paise", "saved_paise", "roll_carried_paise", "actuals", "category_map", "money_type", "money_type_also", "money_type_proof", "report_card", "days_logged", "no_spend_days", "identity_before", "identity_after", "theme", "late_entries_until", "updated_with_late_entries", "created_at", "updated_at") values (default, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, default, $20, $21) on conflict do nothing

Insert on monthly_summaries  (cost=0.00..0.01 rows=0 width=0) (actual time=0.363..0.363 rows=0 loops=1)
  Conflict Resolution: NOTHING
  Tuples Inserted: 1
  Conflicting Tuples: 0
  Buffers: shared hit=11 read=6 dirtied=3 written=1
  ->  Result  (cost=0.00..0.01 rows=1 width=245) (actual time=0.009..0.009 rows=1 loops=1)
Planning Time: 0.010 ms
Trigger for constraint monthly_summaries_user_id_users_id_fk: time=0.138 calls=1
Execution Time: 0.513 ms
```


**Q110**, 0.16 ms (heavy):

```text
select … from "goal_deposits" where "goal_deposits"."goal_id" in ($1) group by "goal_deposits"."goal_id"

GroupAggregate  (cost=0.43..24.44 rows=1 width=48) (actual time=0.145..0.146 rows=1 loops=1)
  Buffers: shared hit=13 read=1
  ->  Index Scan using goal_deposits_goal_idx on goal_deposits  (cost=0.43..24.38 rows=21 width=24) (actual time=0.129..0.139 rows=11 loops=1)
        Index Cond: (goal_id = '019ad7f6-b120-775f-8716-001ef0000cb6'::uuid)
        Buffers: shared hit=13 read=1
Planning Time: 0.034 ms
Execution Time: 0.161 ms
```


### Purge: expired sign-in rows


**Q111**, 34.52 ms (all):

```text
delete from "otp_requests" where "otp_requests"."created_at" < $1

Delete on otp_requests  (cost=0.00..2761.85 rows=0 width=0) (actual time=34.489..34.490 rows=0 loops=1)
  Buffers: shared hit=60004 read=1637 dirtied=1091
  ->  Seq Scan on otp_requests  (cost=0.00..2761.85 rows=59719 width=6) (actual time=0.066..17.090 rows=60004 loops=1)
        Filter: (created_at < '2026-12-01 18:40:00+00'::timestamp with time zone)
        Rows Removed by Filter: 29984
        Buffers: shared read=1637 dirtied=1091
Planning:
  Buffers: shared hit=35 read=4
Planning Time: 0.555 ms
Execution Time: 34.521 ms
```


**Q112**, 918.17 ms (all):

```text
delete from "sessions" where ("sessions"."expires_at" < $1 or ("sessions"."revoked_at" is not null and "sessions"."revoked_at" < $2))

Delete on sessions  (cost=0.00..213743.61 rows=0 width=0) (actual time=866.193..866.194 rows=0 loops=1)
  Buffers: shared hit=114142 read=108999 dirtied=1672
  ->  Seq Scan on sessions  (cost=0.00..213743.61 rows=97647 width=6) (actual time=25.202..835.270 rows=99998 loops=1)
        Filter: ((expires_at < '2026-12-01 18:40:00+00'::timestamp with time zone) OR ((revoked_at IS NOT NULL) AND (revoked_at < '2026-12-01 18:40:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 5904162
        Buffers: shared hit=14144 read=108999 dirtied=1672
Planning:
  Buffers: shared hit=3
Planning Time: 0.121 ms
JIT:
  Functions: 3
  Options: Inlining false, Optimization false, Expressions true, Deforming true
  Timing: Generation 0.510 ms (Deform 0.269 ms), Inlining 0.000 ms, Optimization 3.797 ms, Emission 21.362 ms, Total 25.669 ms
Execution Time: 918.172 ms
```


**Q113**, 0.04 ms (all):

```text
delete from "otp_lockouts" where "otp_lockouts"."locked_until" < $1

Delete on otp_lockouts  (cost=0.00..0.00 rows=0 width=0) (actual time=0.003..0.004 rows=0 loops=1)
  ->  Seq Scan on otp_lockouts  (cost=0.00..0.00 rows=1 width=6) (actual time=0.003..0.003 rows=0 loops=1)
        Filter: (locked_until < '2026-12-30 18:40:00+00'::timestamp with time zone)
Planning:
  Buffers: shared hit=17 read=1
Planning Time: 0.285 ms
Execution Time: 0.037 ms
```


**Q114**, 69.67 ms (all):

```text
delete from "rate_limits" where "rate_limits"."window_start" < $1

Delete on rate_limits  (cost=0.00..18870.00 rows=0 width=0) (actual time=69.659..69.660 rows=0 loops=1)
  Buffers: shared hit=51257 read=6369 dirtied=669
  ->  Seq Scan on rate_limits  (cost=0.00..18870.00 rows=48425 width=6) (actual time=0.435..57.239 rows=51256 loops=1)
        Filter: (window_start < '2026-12-29 18:40:00+00'::timestamp with time zone)
        Rows Removed by Filter: 948750
        Buffers: shared hit=1 read=6369 dirtied=669
Planning:
  Buffers: shared hit=8
Planning Time: 0.064 ms
Execution Time: 69.672 ms
```


### Purge: kept records


**Q115**, 45.97 ms (all):

```text
delete from "devices" where ("devices"."active" = $1 and "devices"."last_seen_at" < $2)

Delete on devices  (cost=0.00..3196.66 rows=0 width=0) (actual time=16.994..16.995 rows=0 loops=1)
  Buffers: shared hit=2292 read=1462 dirtied=154
  ->  Seq Scan on devices  (cost=0.00..3196.66 rows=97 width=6) (actual time=14.169..16.152 rows=994 loops=1)
        Filter: ((NOT active) AND (last_seen_at < '2026-10-02 18:40:00+00'::timestamp with time zone))
        Rows Removed by Filter: 113284
        Buffers: shared hit=302 read=1462 dirtied=154
Planning Time: 0.080 ms
Trigger for constraint sessions_device_id_devices_id_fk: time=28.807 calls=994
Execution Time: 45.967 ms
```


**Q116**, 17.64 ms (all):

```text
delete from "webhook_events" where "webhook_events"."received_at" < $1

Delete on webhook_events  (cost=0.00..3774.00 rows=0 width=0) (actual time=17.610..17.611 rows=0 loops=1)
  Buffers: shared hit=4346 read=1274 dirtied=1274
  ->  Seq Scan on webhook_events  (cost=0.00..3774.00 rows=4027 width=6) (actual time=0.024..13.811 rows=4346 loops=1)
        Filter: (received_at < '2026-10-02 18:40:00+00'::timestamp with time zone)
        Rows Removed by Filter: 195654
        Buffers: shared read=1274 dirtied=1274
Planning:
  Buffers: shared hit=21 read=1
Planning Time: 0.246 ms
Execution Time: 17.641 ms
```


**Q117**, 3.85 ms (all):

```text
delete from "privacy_requests" where (("privacy_requests"."kind" = $1 and "privacy_requests"."requested_at" < $2) or ("privacy_requests"."kind" = $3 and "privacy_requests"."requested_at" < $4))

Delete on privacy_requests  (cost=0.00..323.44 rows=0 width=0) (actual time=3.839..3.840 rows=0 loops=1)
  Buffers: shared hit=151 read=121 dirtied=82
  ->  Seq Scan on privacy_requests  (cost=0.00..323.44 rows=105 width=6) (actual time=0.102..3.604 rows=148 loops=1)
        Filter: (((kind = 'export'::privacy_request_kind) AND (requested_at < '2025-12-31 18:40:00+00'::timestamp with time zone)) OR ((kind = 'delete'::privacy_request_kind) AND (requested_at < '2024-01-01 18:40:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 9833
        Buffers: shared hit=3 read=121 dirtied=82
Planning Time: 0.068 ms
Execution Time: 3.853 ms
```


**Q118**, 17.87 ms (all):

```text
delete from "audit_log" where "audit_log"."at" < $1

Delete on audit_log  (cost=0.42..1181.24 rows=0 width=0) (actual time=17.838..17.839 rows=0 loops=1)
  Buffers: shared hit=39794 read=487 dirtied=453
  ->  Index Scan using audit_log_at_idx on audit_log  (cost=0.42..1181.24 rows=39624 width=6) (actual time=0.225..8.208 rows=39793 loops=1)
        Index Cond: (at < '2024-01-01 18:40:00+00'::timestamp with time zone)
        Buffers: shared hit=1 read=487 dirtied=453
Planning:
  Buffers: shared hit=8
Planning Time: 0.108 ms
Execution Time: 17.874 ms
```


**Q119**, 5.65 ms (all):

```text
delete from "consents" where "consents"."user_id" in (select "id" from "users" where ("users"."status" = $1 and "users"."deleted_at" < $2))

Delete on consents  (cost=0.42..3544.25 rows=0 width=0) (actual time=5.599..5.600 rows=0 loops=1)
  Buffers: shared hit=2041
  ->  Nested Loop  (cost=0.42..3544.25 rows=2 width=12) (actual time=5.598..5.599 rows=0 loops=1)
        Buffers: shared hit=2041
        ->  Seq Scan on users  (cost=0.00..3541.00 rows=1 width=22) (actual time=5.597..5.598 rows=0 loops=1)
              Filter: ((deleted_at < '2024-01-01 18:40:00+00'::timestamp with time zone) AND (status = 'deleted'::user_status))
              Rows Removed by Filter: 100002
              Buffers: shared hit=2041
        ->  Index Scan using consents_user_type_created_idx on consents  (cost=0.42..3.23 rows=2 width=22) (never executed)
              Index Cond: (user_id = users.id)
Planning:
  Buffers: shared hit=19 read=3
Planning Time: 0.597 ms
Execution Time: 5.651 ms
```


### Purge: staff who left


**Q120**, 0.03 ms (all):

```text
delete from "staff_users" where ("staff_users"."active" = $1 and "staff_users"."deactivated_at" < $2)

Delete on staff_users  (cost=0.00..0.00 rows=0 width=0) (actual time=0.003..0.003 rows=0 loops=1)
  ->  Seq Scan on staff_users  (cost=0.00..0.00 rows=1 width=6) (actual time=0.002..0.002 rows=0 loops=1)
        Filter: ((NOT active) AND (deactivated_at < '2024-01-01 18:40:00+00'::timestamp with time zone))
Planning:
  Buffers: shared hit=44 read=4
Planning Time: 0.438 ms
Execution Time: 0.025 ms
```


### Purge: erase one account


**Q121**, 0.03 ms (heavy):

```text
select … from "privacy_requests" where ("privacy_requests"."kind" = $1 and "privacy_requests"."status" = $2 and "privacy_requests"."due_at" <= $3) order by "privacy_requests"."due_at" asc limit $4

Limit  (cost=0.29..1.89 rows=1 width=40) (actual time=0.014..0.015 rows=1 loops=1)
  Buffers: shared hit=3
  ->  Index Scan using privacy_requests_due_idx on privacy_requests  (cost=0.29..1.89 rows=1 width=40) (actual time=0.013..0.014 rows=1 loops=1)
        Index Cond: ((status = 'scheduled'::privacy_request_status) AND (due_at <= '2026-12-31 18:40:00+00'::timestamp with time zone))
        Filter: (kind = 'delete'::privacy_request_kind)
        Buffers: shared hit=3
Planning:
  Buffers: shared hit=3
Planning Time: 0.079 ms
Execution Time: 0.027 ms
```


**Q122**, 0.06 ms (heavy):

```text
select … from "users" where "users"."id" = $1 limit $2 for update skip locked

Limit  (cost=0.42..2.65 rows=1 width=219) (actual time=0.027..0.028 rows=1 loops=1)
  Buffers: shared hit=6 dirtied=1
  ->  LockRows  (cost=0.42..2.65 rows=1 width=219) (actual time=0.027..0.027 rows=1 loops=1)
        Buffers: shared hit=6 dirtied=1
        ->  Index Scan using users_pkey on users  (cost=0.42..2.64 rows=1 width=219) (actual time=0.018..0.018 rows=1 loops=1)
              Index Cond: (id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
              Buffers: shared hit=4
Planning Time: 0.034 ms
Execution Time: 0.062 ms
```


**Q123**, 0.04 ms (heavy):

```text
select … from "privacy_requests" where "privacy_requests"."id" = $1 limit $2 for update

Limit  (cost=0.29..2.51 rows=1 width=18) (actual time=0.026..0.026 rows=1 loops=1)
  Buffers: shared hit=4
  ->  LockRows  (cost=0.29..2.51 rows=1 width=18) (actual time=0.025..0.026 rows=1 loops=1)
        Buffers: shared hit=4
        ->  Index Scan using privacy_requests_pkey on privacy_requests  (cost=0.29..2.50 rows=1 width=18) (actual time=0.021..0.021 rows=1 loops=1)
              Index Cond: (id = '62e981a2-3b91-4d99-b636-3a1ad0f960e4'::uuid)
              Buffers: shared hit=3
Planning Time: 0.034 ms
Execution Time: 0.040 ms
```


**Q124**, 0.05 ms (heavy):

```text
select … from "devices" where "devices"."user_id" = $1

Unique  (cost=0.42..2.64 rows=1 width=16) (actual time=0.027..0.028 rows=1 loops=1)
  Buffers: shared hit=4
  ->  Index Only Scan using devices_user_install_key on devices  (cost=0.42..2.64 rows=1 width=16) (actual time=0.026..0.027 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Heap Fetches: 0
        Buffers: shared hit=4
Planning Time: 0.052 ms
Execution Time: 0.047 ms
```


**Q125**, 0.43 ms (heavy):

```text
insert into "fraud_markers" ("id", "kind", "marker_hmac", "created_at", "expires_at") values (default, $1, $2, $3, $4), (default, $5, $6, $7, $8)

Insert on fraud_markers  (cost=0.00..0.03 rows=0 width=0) (actual time=0.419..0.419 rows=0 loops=1)
  Buffers: shared hit=43 read=7 dirtied=4
  ->  Values Scan on "*VALUES*"  (cost=0.00..0.03 rows=2 width=68) (actual time=0.016..0.023 rows=2 loops=1)
Planning Time: 0.015 ms
Execution Time: 0.426 ms
```


**Q126**, 0.04 ms (heavy):

```text
update "referrals" set "coin_entry_id" = $1 where "referrals"."coin_entry_id" in (select "id" from "coin_ledger" where "coin_ledger"."user_id" = $2)

Update on referrals  (cost=0.43..2.70 rows=0 width=0) (actual time=0.003..0.003 rows=0 loops=1)
  ->  Nested Loop  (cost=0.43..2.70 rows=1 width=28) (actual time=0.002..0.002 rows=0 loops=1)
        ->  Seq Scan on referrals  (cost=0.00..0.00 rows=1 width=22) (actual time=0.002..0.002 rows=0 loops=1)
        ->  Index Scan using coin_ledger_pkey on coin_ledger  (cost=0.43..2.66 rows=1 width=22) (never executed)
              Index Cond: (id = referrals.coin_entry_id)
              Filter: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
Planning:
  Buffers: shared hit=21
Planning Time: 0.153 ms
Execution Time: 0.037 ms
```


**Q127**, 0.92 ms (heavy):

```text
delete from "monthly_plans" where "monthly_plans"."user_id" = $1

Delete on monthly_plans  (cost=0.43..16.02 rows=0 width=0) (actual time=0.902..0.902 rows=0 loops=1)
  Buffers: shared hit=26 read=16 dirtied=14
  ->  Index Scan using monthly_plans_user_cycle_key on monthly_plans  (cost=0.43..16.02 rows=13 width=6) (actual time=0.198..0.831 rows=13 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=1 read=15
Planning Time: 0.023 ms
Execution Time: 0.917 ms
```


**Q128**, 4.28 ms (heavy):

```text
delete from "assessments" where "assessments"."user_id" = $1

Delete on assessments  (cost=0.43..17.14 rows=0 width=0) (actual time=0.910..0.910 rows=0 loops=1)
  Buffers: shared hit=31 read=24 dirtied=23
  ->  Index Scan using assessments_user_created_idx on assessments  (cost=0.43..17.14 rows=14 width=6) (actual time=0.174..0.805 rows=13 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=1 read=15
Planning Time: 0.021 ms
Trigger for constraint monthly_plans_assessment_id_assessments_id_fk: time=3.333 calls=13
Execution Time: 4.279 ms
```


**Q129**, 0.31 ms (heavy):

```text
delete from "financial_profiles" where "financial_profiles"."user_id" = $1

Delete on financial_profiles  (cost=0.42..2.64 rows=0 width=0) (actual time=0.150..0.150 rows=0 loops=1)
  Buffers: shared hit=5 read=2 dirtied=1
  ->  Index Scan using financial_profiles_user_version_key on financial_profiles  (cost=0.42..2.64 rows=1 width=6) (actual time=0.140..0.141 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=2 read=2
Planning Time: 0.023 ms
Trigger for constraint assessments_profile_id_financial_profiles_id_fk: time=0.130 calls=1
Execution Time: 0.309 ms
```


**Q130**, 83.33 ms (heavy):

```text
delete from "entries" where "entries"."user_id" = $1

Delete on entries  (cost=0.57..1316.82 rows=0 width=0) (actual time=83.254..83.255 rows=0 loops=1)
  Buffers: shared hit=6775 read=3443 dirtied=3455
  ->  Index Scan using entries_user_entry_date_idx on entries  (cost=0.57..1316.82 rows=1175 width=6) (actual time=0.185..67.980 rows=3405 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=16 read=3396 dirtied=2
Planning:
  Buffers: shared hit=1
Planning Time: 0.032 ms
Execution Time: 83.331 ms
```


**Q131**, 2.07 ms (heavy):

```text
delete from "goal_deposits" where "goal_deposits"."user_id" = $1

Delete on goal_deposits  (cost=0.56..63.46 rows=0 width=0) (actual time=1.033..1.034 rows=0 loops=1)
  Buffers: shared hit=16 read=8 dirtied=6
  ->  Index Scan using goal_deposits_user_idempotency_key on goal_deposits  (cost=0.56..63.46 rows=56 width=6) (actual time=0.702..0.963 rows=5 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=2 read=7
Planning Time: 0.037 ms
Trigger for constraint entries_goal_deposit_id_goal_deposits_id_fk: time=0.986 calls=5
Execution Time: 2.069 ms
```


**Q132**, 1.02 ms (heavy):

```text
delete from "goals" where "goals"."user_id" = $1

Delete on goals  (cost=0.42..2.99 rows=0 width=0) (actual time=0.310..0.310 rows=0 loops=1)
  Buffers: shared hit=9 read=2 dirtied=2
  ->  Index Scan using goals_user_idx on goals  (cost=0.42..2.99 rows=3 width=6) (actual time=0.258..0.258 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=2 read=2
Planning Time: 0.022 ms
Trigger for constraint entries_goal_id_goals_id_fk: time=0.277 calls=1
Trigger for constraint goal_deposits_goal_id_goals_id_fk: time=0.125 calls=1
Trigger for constraint goal_milestones_goal_id_goals_id_fk: time=0.276 calls=1
Execution Time: 1.017 ms
```


**Q133**, 0.37 ms (heavy):

```text
delete from "bills" where "bills"."user_id" = $1

Delete on bills  (cost=0.42..3.00 rows=0 width=0) (actual time=0.338..0.338 rows=0 loops=1)
  Buffers: shared hit=2 read=1
  ->  Index Scan using bills_user_idx on bills  (cost=0.42..3.00 rows=3 width=6) (actual time=0.338..0.338 rows=0 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=2 read=1
Planning:
  Buffers: shared hit=1
Planning Time: 0.024 ms
Execution Time: 0.367 ms
```


**Q134**, 0.33 ms (heavy):

```text
delete from "statements" where "statements"."user_id" = $1

Delete on statements  (cost=0.42..2.64 rows=0 width=0) (actual time=0.191..0.191 rows=0 loops=1)
  Buffers: shared hit=6 read=3 dirtied=2
  ->  Index Scan using statements_user_idx on statements  (cost=0.42..2.64 rows=1 width=6) (actual time=0.133..0.134 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=2 read=2
Planning Time: 0.018 ms
Trigger for constraint bills_statement_id_statements_id_fk: time=0.065 calls=1
Trigger for constraint entries_statement_id_statements_id_fk: time=0.053 calls=1
Execution Time: 0.332 ms
```


**Q135**, 0.05 ms (heavy):

```text
delete from "tracker_profiles" where "tracker_profiles"."user_id" = $1

Delete on tracker_profiles  (cost=0.42..2.64 rows=0 width=0) (actual time=0.028..0.028 rows=0 loops=1)
  Buffers: shared hit=6 dirtied=2
  ->  Index Scan using tracker_profiles_pkey on tracker_profiles  (cost=0.42..2.64 rows=1 width=6) (actual time=0.011..0.012 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=4
Planning Time: 0.012 ms
Execution Time: 0.052 ms
```


**Q136**, 0.23 ms (heavy):

```text
delete from "balance_updates" where "balance_updates"."user_id" = $1

Delete on balance_updates  (cost=0.42..16.01 rows=0 width=0) (actual time=0.207..0.208 rows=0 loops=1)
  Buffers: shared hit=2 read=4 dirtied=2
  ->  Index Scan using balance_updates_user_at_idx on balance_updates  (cost=0.42..16.01 rows=13 width=6) (actual time=0.179..0.179 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=1 read=3
Planning Time: 0.017 ms
Execution Time: 0.230 ms
```


**Q137**, 7.24 ms (heavy):

```text
delete from "sync_events" where "sync_events"."user_id" = $1

Delete on sync_events  (cost=0.44..285.38 rows=0 width=0) (actual time=7.206..7.207 rows=0 loops=1)
  Buffers: shared hit=1519 read=775 dirtied=772
  ->  Index Scan using sync_events_user_idx on sync_events  (cost=0.44..285.38 rows=254 width=6) (actual time=0.131..3.932 rows=764 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=1 read=767 dirtied=2
Planning Time: 0.021 ms
Execution Time: 7.236 ms
```


**Q138**, 0.16 ms (heavy):

```text
delete from "no_spend_days" where "no_spend_days"."user_id" = $1

Delete on no_spend_days  (cost=0.42..37.26 rows=0 width=0) (actual time=0.132..0.132 rows=0 loops=1)
  Buffers: shared hit=1 read=2
  ->  Index Scan using no_spend_days_user_day_key on no_spend_days  (cost=0.42..37.26 rows=32 width=6) (actual time=0.131..0.131 rows=0 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=1 read=2
Planning Time: 0.044 ms
Execution Time: 0.162 ms
```


**Q139**, 0.02 ms (heavy):

```text
delete from "category_remaps" where "category_remaps"."user_id" = $1

Delete on category_remaps  (cost=0.00..0.00 rows=0 width=0) (actual time=0.002..0.002 rows=0 loops=1)
  ->  Seq Scan on category_remaps  (cost=0.00..0.00 rows=1 width=6) (actual time=0.001..0.001 rows=0 loops=1)
        Filter: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
Planning:
  Buffers: shared hit=1
Planning Time: 0.016 ms
Execution Time: 0.020 ms
```


**Q140**, 0.04 ms (heavy):

```text
delete from "streak_freezes" where "streak_freezes"."user_id" = $1

Delete on streak_freezes  (cost=0.42..3.52 rows=0 width=0) (actual time=0.016..0.016 rows=0 loops=1)
  Buffers: shared hit=2 read=1
  ->  Index Scan using streak_freezes_user_idx on streak_freezes  (cost=0.42..3.52 rows=2 width=6) (actual time=0.016..0.016 rows=0 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=2 read=1
Planning Time: 0.017 ms
Execution Time: 0.038 ms
```


**Q141**, 0.02 ms (heavy):

```text
delete from "user_themes" where "user_themes"."user_id" = $1

Delete on user_themes  (cost=0.00..0.00 rows=0 width=0) (actual time=0.001..0.001 rows=0 loops=1)
  ->  Seq Scan on user_themes  (cost=0.00..0.00 rows=1 width=6) (actual time=0.001..0.001 rows=0 loops=1)
        Filter: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
Planning:
  Buffers: shared hit=3
Planning Time: 0.020 ms
Execution Time: 0.017 ms
```


**Q142**, 18.66 ms (heavy):

```text
delete from "coin_ledger" where "coin_ledger"."user_id" = $1

Delete on coin_ledger  (cost=0.56..110.99 rows=0 width=0) (actual time=1.207..1.208 rows=0 loops=1)
  Buffers: shared hit=294 read=100 dirtied=102
  ->  Index Scan using coin_ledger_user_created_idx on coin_ledger  (cost=0.56..110.99 rows=98 width=6) (actual time=0.136..0.659 rows=96 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=6 read=94
Planning:
  Buffers: shared hit=2
Planning Time: 0.023 ms
Trigger for constraint coin_ledger_reverses_id_coin_ledger_id_fk: time=12.370 calls=96
Trigger for constraint referrals_coin_entry_id_coin_ledger_id_fk: time=1.671 calls=96
Trigger for constraint streak_freezes_coin_entry_id_coin_ledger_id_fk: time=1.965 calls=96
Trigger for constraint user_themes_coin_entry_id_coin_ledger_id_fk: time=1.381 calls=96
Execution Time: 18.663 ms
```


**Q143**, 0.18 ms (heavy):

```text
delete from "streaks" where "streaks"."user_id" = $1

Delete on streaks  (cost=0.42..2.64 rows=0 width=0) (actual time=0.138..0.138 rows=0 loops=1)
  Buffers: shared hit=4 read=2 dirtied=2
  ->  Index Scan using streaks_pkey on streaks  (cost=0.42..2.64 rows=1 width=6) (actual time=0.104..0.104 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=3 read=1
Planning Time: 0.026 ms
Execution Time: 0.178 ms
```


**Q144**, 16.86 ms (heavy):

```text
delete from "streak_days" where "streak_days"."user_id" = $1

Delete on streak_days  (cost=0.56..461.51 rows=0 width=0) (actual time=16.795..16.796 rows=0 loops=1)
  Buffers: shared hit=822 read=369 dirtied=404
  ->  Index Scan using streak_days_user_id_day_pk on streak_days  (cost=0.56..461.51 rows=409 width=6) (actual time=0.222..14.639 rows=395 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=41 read=360
Planning Time: 0.040 ms
Execution Time: 16.861 ms
```


**Q145**, 0.16 ms (heavy):

```text
delete from "user_badges" where "user_badges"."user_id" = $1

Delete on user_badges  (cost=0.42..2.64 rows=0 width=0) (actual time=0.114..0.114 rows=0 loops=1)
  Buffers: shared hit=4 read=2 dirtied=2
  ->  Index Scan using user_badges_user_id_badge_pk on user_badges  (cost=0.42..2.64 rows=1 width=6) (actual time=0.077..0.077 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=3 read=1
Planning Time: 0.026 ms
Execution Time: 0.161 ms
```


**Q146**, 2.96 ms (heavy):

```text
delete from "weekly_checkins" where "weekly_checkins"."user_id" = $1

Delete on weekly_checkins  (cost=0.56..64.11 rows=0 width=0) (actual time=2.916..2.917 rows=0 loops=1)
  Buffers: shared hit=99 read=74 dirtied=71
  ->  Index Scan using weekly_checkins_user_week_key on weekly_checkins  (cost=0.56..64.11 rows=56 width=6) (actual time=0.215..2.523 rows=56 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=2 read=59
Planning Time: 0.026 ms
Execution Time: 2.963 ms
```


**Q147**, 0.75 ms (heavy):

```text
delete from "monthly_summaries" where "monthly_summaries"."user_id" = $1

Delete on monthly_summaries  (cost=0.43..14.91 rows=0 width=0) (actual time=0.700..0.700 rows=0 loops=1)
  Buffers: shared hit=21 read=18 dirtied=16
  ->  Index Scan using monthly_summaries_user_cycle_key on monthly_summaries  (cost=0.43..14.91 rows=12 width=6) (actual time=0.152..0.595 rows=12 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=1 read=14
Planning Time: 0.028 ms
Execution Time: 0.746 ms
```


**Q148**, 0.04 ms (heavy):

```text
delete from "notification_prefs" where "notification_prefs"."user_id" = $1

Delete on notification_prefs  (cost=0.00..0.00 rows=0 width=0) (actual time=0.002..0.002 rows=0 loops=1)
  ->  Seq Scan on notification_prefs  (cost=0.00..0.00 rows=1 width=6) (actual time=0.001..0.001 rows=0 loops=1)
        Filter: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
Planning:
  Buffers: shared hit=1
Planning Time: 0.024 ms
Execution Time: 0.039 ms
```


**Q149**, 9.50 ms (heavy):

```text
delete from "notifications" where "notifications"."user_id" = $1

Delete on notifications  (cost=0.43..35.03 rows=0 width=0) (actual time=9.454..9.454 rows=0 loops=1)
  Buffers: shared hit=61 read=32 dirtied=32
  ->  Index Scan using notifications_user_dedupe_key on notifications  (cost=0.43..35.03 rows=30 width=6) (actual time=0.083..1.746 rows=30 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=3 read=30
Planning Time: 0.026 ms
Execution Time: 9.503 ms
```


**Q150**, 0.87 ms (heavy):

```text
delete from "insight_impressions" where "insight_impressions"."user_id" = $1

Delete on insight_impressions  (cost=0.43..17.17 rows=0 width=0) (actual time=0.795..0.796 rows=0 loops=1)
  Buffers: shared hit=29 read=16 dirtied=15
  ->  Index Scan using insight_impressions_user_id_surface_shown_on_insight_pk on insight_impressions  (cost=0.43..17.17 rows=14 width=6) (actual time=0.178..0.713 rows=14 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=1 read=16
Planning Time: 0.024 ms
Execution Time: 0.867 ms
```


**Q151**, 0.03 ms (heavy):

```text
delete from "user_moments" where "user_moments"."user_id" = $1

Delete on user_moments  (cost=0.00..0.00 rows=0 width=0) (actual time=0.001..0.002 rows=0 loops=1)
  ->  Seq Scan on user_moments  (cost=0.00..0.00 rows=1 width=6) (actual time=0.001..0.001 rows=0 loops=1)
        Filter: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
Planning:
  Buffers: shared hit=1
Planning Time: 0.051 ms
Execution Time: 0.034 ms
```


**Q152**, 10.61 ms (heavy):

```text
delete from "sessions" where "sessions"."user_id" = $1

Delete on sessions  (cost=0.43..67.41 rows=0 width=0) (actual time=10.593..10.593 rows=0 loops=1)
  Buffers: shared hit=123 read=59 dirtied=59
  ->  Index Scan using sessions_user_idx on sessions  (cost=0.43..67.41 rows=59 width=6) (actual time=0.023..0.368 rows=60 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=4 read=59
Planning Time: 0.030 ms
Execution Time: 10.608 ms
```


**Q153**, 0.09 ms (heavy):

```text
delete from "devices" where "devices"."user_id" = $1

Delete on devices  (cost=0.42..2.64 rows=0 width=0) (actual time=0.028..0.028 rows=0 loops=1)
  Buffers: shared hit=7 dirtied=1
  ->  Index Scan using devices_user_install_key on devices  (cost=0.42..2.64 rows=1 width=6) (actual time=0.016..0.016 rows=1 loops=1)
        Index Cond: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=4
Planning Time: 0.030 ms
Trigger for constraint sessions_device_id_devices_id_fk: time=0.055 calls=1
Execution Time: 0.094 ms
```


**Q154**, 0.02 ms (heavy):

```text
delete from "entitlements" where "entitlements"."user_id" = $1

Delete on entitlements  (cost=0.00..0.00 rows=0 width=0) (actual time=0.001..0.002 rows=0 loops=1)
  ->  Seq Scan on entitlements  (cost=0.00..0.00 rows=1 width=6) (actual time=0.001..0.001 rows=0 loops=1)
        Filter: (user_id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
Planning:
  Buffers: shared hit=1
Planning Time: 0.018 ms
Execution Time: 0.024 ms
```


**Q155**, 0.02 ms (heavy):

```text
select … from "users" where "users"."referral_code" = $1 limit $2

Limit  (cost=0.42..2.64 rows=1 width=16) (actual time=0.013..0.013 rows=0 loops=1)
  Buffers: shared hit=3
  ->  Index Scan using users_referral_code_key on users  (cost=0.42..2.64 rows=1 width=16) (actual time=0.012..0.012 rows=0 loops=1)
        Index Cond: (referral_code = '52XCRKMY'::text)
        Buffers: shared hit=3
Planning Time: 0.026 ms
Execution Time: 0.021 ms
```


**Q156**, 0.33 ms (heavy):

```text
update "users" set "phone_enc" = $1, "phone_hmac" = $2, "name" = $3, "email" = $4, "referral_code" = $5, "referred_by" = $6, "status" = $7, "updated_at" = $8, "deleted_at" = $9 where "users"."id" = $10

Update on users  (cost=0.42..2.64 rows=0 width=0) (actual time=0.285..0.285 rows=0 loops=1)
  Buffers: shared hit=70 dirtied=3
  ->  Index Scan using users_pkey on users  (cost=0.42..2.64 rows=1 width=202) (actual time=0.015..0.016 rows=1 loops=1)
        Index Cond: (id = '019ad7f5-c6c0-72bc-8df1-0008c0000001'::uuid)
        Buffers: shared hit=4
Planning Time: 0.019 ms
Execution Time: 0.331 ms
```


**Q157**, 0.04 ms (heavy):

```text
update "privacy_requests" set "status" = $1, "completed_at" = $2 where "privacy_requests"."id" = $3

Update on privacy_requests  (cost=0.29..2.50 rows=0 width=0) (actual time=0.031..0.031 rows=0 loops=1)
  Buffers: shared hit=12
  ->  Index Scan using privacy_requests_pkey on privacy_requests  (cost=0.29..2.50 rows=1 width=18) (actual time=0.010..0.011 rows=1 loops=1)
        Index Cond: (id = '62e981a2-3b91-4d99-b636-3a1ad0f960e4'::uuid)
        Buffers: shared hit=3
Planning Time: 0.025 ms
Execution Time: 0.041 ms
```

- Q62 again: 0.21 ms (heavy).
