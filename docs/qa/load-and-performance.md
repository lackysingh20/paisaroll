# Load and performance

The WS9 M2 runs of 2026-12-23 and 2026-12-24 (brief items 6–9; [testing.md](../engineering/testing.md) §2.3, §2.5). Budget: p95 under 300 ms, under 0.1% failed.

**In short, on one 4-core box:**

- In 15-second runs one api process holds 300 requests a second at p95 73 ms with the fixes, and couldn't hold 250 without them. For hours, plan on about 150.
- 500 a second was not reached: the box runs out of CPU near 380. The 500 target still needs staging.
- No route is over budget at a rate the box can hold.
- Cycle close for 10,000 users takes 7 minutes; its limit is 30.
- **No leak found:** in an hour at 200 a second (714,000 requests, none failed) the api's live memory stayed at 21 to 22 MB. But at that rate one process is about 90% busy, and short stalls grew into queues: p95 broke 300 ms in 4 of the 12 five-minute windows. At 150 a second it didn't in any.
- **At about 70% of a core an hour runs clean** (day four): 810,000 requests at 225 a second, none failed, p95 14 ms. Process memory still crept up 17 MB, which needs a longer look on staging ([below](#one-hour-at-about-70-of-a-core-day-four)).
- **What the slow spells are:** queues that form when one process uses more than about 85 to 90% of its core. No slow route, blocked event loop or garbage collection causes them ([below](#what-causes-the-slow-spells-day-three)).
- `ws9/batch-9` is as fast as day one's build.
- **Two indexes for the purges** are in migration `0008`: without them, deleting a device or an old consent reads a whole table each time ([below](#the-purges)).
- The full entry list draws 431 nodes instead of 5,586.
- **The merged branches held for an hour** (2026-12-25): 629,318 requests, none failed, level memory, and entries sent twice at once saved once ([below](#one-hour-on-the-merged-branches-2026-12-25)).
- **The memory that kept rising is not a leak** (day five): two hours with heap snapshots, level live memory, and the process gave the rest back once the load ended ([below](#two-hours-with-heap-snapshots-day-five)).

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

**Shorter than the plan:** the standard scenarios ran 15–60 s, and spikes 40 s each instead of 7 minutes, unless a table says otherwise. The soaks below look for slow growth.

**Day two** ran on another box of the same size, so its figures compare with each other, not with day one's tables. Its api connected to Postgres directly: Docker's port proxy took a third of a core, and through it one process couldn't hold 250 a second.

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

### Day two: batch-9 against day one

The build of `ws2/perf-queries` (day one's best) and `ws9/batch-9` (0cb5d0b), alternated on one box and one database. 0% failed in every run but the full-length spikes, explained below. Two figures are two runs.

| Run | Day one's build: p95 | batch-9: p95 | batch-9: p99 |
|---|---|---|---|
| one process, 150 a second | 28.5 and 22.9 ms | 31.2 and 26.4 ms | 47 and 52 ms |
| one process, 200 | 28.2 and 32.9 ms | 21.9 and 29.0 ms | 27 and 38 ms |
| one process, 250 | 43.3 and 172.7 ms | 37.8 and 45.5 ms | 53 and 88 ms |
| one process, 100, pool of 2 | 25.9 ms | 28.2 ms | 39 ms |
| every signed-in read, 100 | 18.4 and 19.7 ms | 17.9 and 20.4 ms | 23 and 26 ms |
| two processes, spikes 100 to 300, twice | 90.6 ms | 52.1 ms | 333 ms |
| two processes, spikes at full length (batch-9 and the day-two fixes) | not run | **591 ms** | 1,737 ms |
| two processes, 400 | **4,431 ms**, 742 dropped | **2,518 ms**, 399 dropped | 3,826 ms |
| two processes, 500 (about 360 reached) | **8,938 ms**, 5,232 dropped | **9,118 ms**, 5,485 dropped | 10,728 ms |
| smoke | not run | 7.9 ms | – |
| otp-flood | not run | 60 accepted, 60 refused | – |

- **No difference** beyond the spread between two runs of one build. At 400 and over the box is full, as on day one.
- **Full-length spikes** (15 minutes, twice 5 minutes at 300 a second) put 227,929 requests through and broke the budget: like the soak at 200, two processes, k6 and Postgres on 4 cores queue when the peak lasts. A 20-second peak hides that.
- **1,234 of those requests (0.54%) failed because of the test, not the api.** The warm-up had already used 51 of the 5,000 refresh tokens. The run reached them again, and the api treated them as stolen and ended those people's sessions, as it should. The api logged exactly 51 `refresh_reused`. The other 1,183 fit the calls those people would have made afterwards; their status codes weren't recorded.
- **The new work adds no paths to the api; it changes existing ones.** `GET /tracker/profile` now also reads the salary: p95 4.1 and 4.5 ms, from 3.2 and 3.4 ms.
- **Admin,** one request at a time on the 10,000-user database: switching staff off or on takes p95 6.2 ms (7 queries), and a body with an unknown field is refused in 1.5 ms. The slowest admin read measured is a user's tracker, p95 33 ms.

### Soaks

One process with a pool of 10, warmed up first, `scenarios/soak.js`. The api was measured from inside: its memory after a forced clean-up every 5 minutes ("live"), and how long each query waited for a connection.

| | 150 a second, 45 min (batch-9) | 200 a second, 60 min (batch-9 and the day-two fixes) |
|---|---|---|
| Requests, failed, dropped | 405,000, 0, 0 | 714,242, 0, 5,759 |
| p95, all | 45.5 ms | **688 ms** |
| p95 by 5 minutes | 112 ms, then 34 to 46 ms | 37 to 187 ms in 8 windows; 883 to 3,210 ms in 4 |
| Live memory, first to last | 21.4 to 21.7 MB | 21.8 to 21.7 MB |
| Process memory (RSS) | 242 to 251 MB | 244 to 269 MB, then level |
| CPU, one core | about 80% | about 90%; over 100% in a queue |
| Wait for a connection, p95 | 0.2 ms | about 0.1 ms when calm, up to 261 ms in a queue |

- **Nothing grew with time.** Memory, waits and p95 were as good in the last window as in the first calm one.
- **The slow windows are queues, not growth.** Ten times in the hour the queue passed 60 requests, for 10 seconds to 4 minutes. While it lasts each query costs about 20% more CPU, so at 90% busy it drains slowly. The routes with the most queries suffer most: `/insights/today` reached p95 3.4 s.
- **What starts a queue wasn't found that day**; [day three](#what-causes-the-slow-spells-day-three) looked again. The times don't match Postgres' checkpoints. The box is shared, and other machines took about 2% of its CPU time.
- **At 250 a second** a process held 15-second runs, but in a longer one it was 100% busy and queued within minutes, with a few small commands running beside it, so no soak was run at that rate.
- **So plan for about 150 a second for each core here,** not the most a short run reaches. architecture.md's planning figure is 100 to 250 for each instance.
- **Postgres kept up:** `entries` and `streak_days` had almost no dead rows, and autovacuum cleaned the busy tables (`sessions` 4% dead at the end, `devices` 17%). In the hour `rate_limits` grew to 183,000 rows; the hourly purge clears them after a day.

### One hour on the merged branches (2026-12-25)

One api process from `ws9/batch-9` at `e57d164f`, with everything merged up to that night, a pool of 10, Postgres 17 in Docker and 10,000 users with history. `scenarios/soak.js` ran for 60 minutes, and `scenarios/repeats.js` beside it for the first 25: 5 times a second, a new entry or a deposit sent **twice at the same moment**, because that night's batch had the work on repeated writes.

**This box is slower than day four's.** At 225 requests a second its api core was full, so this hour ran at 175, which uses about the same share of a core. The times therefore can't be set beside day four's 14.3 ms. To compare the code, day four's build ran on this box too: [below](#the-same-box-three-builds).

- **629,318 requests, none failed.** 683 (0.1%) couldn't be started on time.
- **Repeated writes: 7,501 pairs, all right.** Both halves were answered, and both named the same row. The second entry says `duplicate`, the second deposit repeats the first's answer.
- **No leak.** Live memory was between 22.5 and 29.3 MB from the first minutes to the last. The higher readings come and go every few minutes; the lower ones stayed at 23.
- **Process memory levelled out,** at 328 to 339 MB from minute 15. Day four's hour rose from 255 to 272 MB; the [two-hour run](#two-hours-with-heap-snapshots-day-five) on day five levelled out as well.
- **CPU:** 77 to 86% of a core while the repeated writes ran, 75 to 84% after. That is above the 70% this page advises, and it shows: in one five-minute window p95 reached 664 ms, against 43 to 161 in the others.

| Minute | Live memory, MB | Process memory (RSS), MB | CPU, % of a core | Event-loop delay p99, ms | Longest, ms |
|---|---|---|---|---|---|
| 1 | 22.7 | 286 | 77 | 15.4 | 36.9 |
| 5 | 22.5 | 295 | 83 | 16.5 | 56 |
| 10 | 28.1 | 300 | 83 | 16.1 | 53.9 |
| 15 | 28.9 | 330 | 78 | 14.1 | 48.3 |
| 20 | 23.0 | 332 | 79 | 14.3 | 39.2 |
| 25 | 23.1 | 333 | 80 | 14.7 | 47.2 |
| 30 | 28.3 | 334 | 75 | 13.1 | 28.3 |
| 35 | 23.0 | 331 | 78 | 16.3 | 51.1 |
| 40 | 28.4 | 335 | 78 | 14.2 | 36.2 |
| 45 | 22.8 | 338 | 81 | 16.6 | 41.6 |
| 50 | 28.4 | 338 | 77 | 14.6 | 34 |
| 55 | 23.1 | 334 | 81 | 16.4 | 40.5 |
| 60 | 23.3 | 335 | 83 | 17.4 | 41.5 |

### The same box, three builds

Ten minutes each at 175 a second, one after the other, on the same database. p95 for each route, in ms:

| Route | Day four (`654896cf`) | This batch-9 | With `ws6/checkin-faster` |
|---|--:|--:|--:|
| **All** | **139** | **97** | **60** |
| `POST /entries` | 169 | 140 | 97 |
| `GET /entries` | 75 | 59 | 46 |
| `GET /tracker/summary` | 191 | 136 | 79 |
| `GET /insights/today` | 327 | 212 | 118 |
| `GET /goals` | 65 | 47 | 32 |
| `GET /coins` | 113 | 90 | 65 |
| `GET /config` | 30 | 21 | 15 |
| refresh | 84 | 70 | 49 |
| Median, all | 20.2 | 16.3 | 13.0 |
| CPU, api and Postgres, % of a core | 83 and 83 | 80 and 79 | 74 and 70 |
| Memory at the end, live and process | 22 and 302 MB | 22 and 290 MB | 22 and 296 MB |

- **Nothing merged since day four made the api slower.** None of the three runs failed a request.
- **The check-in branch helps every route,** also those it doesn't touch: the streak and the balance no longer read a member's whole history, which leaves more of the core and of Postgres for the rest.
- **These are single runs on a shared box.** Read the order, not the digits.

### One hour at about 70% of a core (day four)

2026-12-24: one api container from the production build with a pool of 10, against Postgres 17 in the local Compose stack; 10,000 users with history; `scenarios/soak.js` at 225 a second for 60 minutes after a two-minute warm-up. 225 was chosen because it used 62% of a core in a one-minute try; the hour averaged 66%. [`load/probe.mjs`](../../load/probe.mjs) read the api from inside each minute.

- **810,001 requests, none failed, none dropped.** p95 14.3 ms overall, and 12.0 to 18.5 ms in each five-minute window. No slow spells, which fits the advice to stay near 70%.
- **No leak in our code:** memory after a clean-up was 20.4 MB in the first minute and 21.4 MB in the last, and level from minute 15.
- **To watch: process memory rose slowly and steadily,** from 255 MB in minute 2 to 272 MB in minute 60, about 17 MB an hour, and it hadn't stopped. Live memory didn't grow with it, so it's memory outside our objects, such as what the allocator keeps. At that rate an instance would need almost two days without a restart to reach its 1 GiB. Look at it again on staging over a day.
- **To watch: CPU went from about 63% in the first quarter-hour to 70% in the last,** at the same request rate. The hour added 202,000 entries and 175,000 `rate_limits` rows; the box is shared too, and which of these it was wasn't checked.
- **Connections:** never more than the pool's 10, and between 6 and 10 at each reading.
- **Event loop:** the longest delay in any minute was 27 ms. The meter samples every 10 ms, so a p99 of 11 means about 1 ms late.
- Postgres used about 60% of a core throughout. Dead rows stayed under 6% of every table.

| Minute | Live memory, MB | Process memory (RSS), MB | Database connections | CPU, % of a core | Event-loop delay p99, ms | Longest, ms |
|---|---|---|---|---|---|---|
| 1 | 20.4 | 247 | 10 | 53 | 12.2 | 23.2 |
| 2 | 20.5 | 255 | 10 | 64 | 11.2 | 16.7 |
| 3 | 20.8 | 255 | 9 | 62 | 11.9 | 16.6 |
| 4 | 20.9 | 255 | 10 | 62 | 11.2 | 16.6 |
| 5 | 20.9 | 256 | 10 | 63 | 11.2 | 17.2 |
| 6 | 20.9 | 256 | 10 | 64 | 11.3 | 17.1 |
| 7 | 21.0 | 256 | 9 | 64 | 11.5 | 20.5 |
| 8 | 21.0 | 258 | 10 | 66 | 11.3 | 16.7 |
| 9 | 21.1 | 258 | 10 | 66 | 11.4 | 17.5 |
| 10 | 21.1 | 259 | 10 | 63 | 11.6 | 15.6 |
| 11 | 21.1 | 259 | 9 | 65 | 11.2 | 14.6 |
| 12 | 21.2 | 260 | 10 | 63 | 11.0 | 15.1 |
| 13 | 21.1 | 261 | 9 | 63 | 10.9 | 14.1 |
| 14 | 21.1 | 262 | 8 | 63 | 11.0 | 14.2 |
| 15 | 21.3 | 262 | 9 | 68 | 11.0 | 14.9 |
| 16 | 21.2 | 262 | 7 | 62 | 10.9 | 14.4 |
| 17 | 21.3 | 262 | 7 | 70 | 11.0 | 18.6 |
| 18 | 21.1 | 262 | 9 | 65 | 11.0 | 14.2 |
| 19 | 21.2 | 262 | 10 | 62 | 11.0 | 14.0 |
| 20 | 21.2 | 263 | 6 | 62 | 10.9 | 14.3 |
| 21 | 21.1 | 262 | 9 | 62 | 11.0 | 14.9 |
| 22 | 21.3 | 264 | 7 | 65 | 11.0 | 18.6 |
| 23 | 21.4 | 264 | 9 | 62 | 10.9 | 19.8 |
| 24 | 21.1 | 264 | 7 | 66 | 10.9 | 13.6 |
| 25 | 21.3 | 263 | 6 | 64 | 11.0 | 13.6 |
| 26 | 21.3 | 263 | 9 | 67 | 11.0 | 15.5 |
| 27 | 21.2 | 264 | 7 | 64 | 11.0 | 18.4 |
| 28 | 21.2 | 263 | 10 | 65 | 11.0 | 15.0 |
| 29 | 21.4 | 263 | 7 | 63 | 10.9 | 14.5 |
| 30 | 21.4 | 264 | 8 | 63 | 10.9 | 13.6 |
| 31 | 21.4 | 263 | 6 | 63 | 11.0 | 14.6 |
| 32 | 21.4 | 264 | 10 | 62 | 10.9 | 14.0 |
| 33 | 21.4 | 263 | 7 | 64 | 11.0 | 14.2 |
| 34 | 21.4 | 266 | 7 | 66 | 11.0 | 18.1 |
| 35 | 21.4 | 265 | 8 | 68 | 11.0 | 15.4 |
| 36 | 21.5 | 266 | 7 | 72 | 11.1 | 16.4 |
| 37 | 21.3 | 265 | 8 | 67 | 11.0 | 15.3 |
| 38 | 21.4 | 265 | 6 | 72 | 11.1 | 16.0 |
| 39 | 21.6 | 266 | 9 | 68 | 11.0 | 16.4 |
| 40 | 21.4 | 267 | 8 | 68 | 11.0 | 15.7 |
| 41 | 21.4 | 267 | 7 | 65 | 11.1 | 27.2 |
| 42 | 21.4 | 267 | 7 | 64 | 11.0 | 16.4 |
| 43 | 21.4 | 267 | 9 | 63 | 11.0 | 15.1 |
| 44 | 21.4 | 268 | 7 | 70 | 11.0 | 15.9 |
| 45 | 21.2 | 269 | 8 | 72 | 11.1 | 17.3 |
| 46 | 21.3 | 268 | 10 | 71 | 11.0 | 15.1 |
| 47 | 21.4 | 271 | 7 | 70 | 11.1 | 15.2 |
| 48 | 21.3 | 271 | 10 | 67 | 11.0 | 16.9 |
| 49 | 21.4 | 271 | 7 | 68 | 11.0 | 15.6 |
| 50 | 21.4 | 272 | 10 | 72 | 11.1 | 15.4 |
| 51 | 21.4 | 271 | 8 | 68 | 10.9 | 14.3 |
| 52 | 21.4 | 272 | 7 | 68 | 11.0 | 13.4 |
| 53 | 21.4 | 271 | 10 | 71 | 11.0 | 18.2 |
| 54 | 21.4 | 272 | 9 | 73 | 11.1 | 17.7 |
| 55 | 21.1 | 272 | 10 | 74 | 11.1 | 14.5 |
| 56 | 21.2 | 271 | 10 | 72 | 11.1 | 15.9 |
| 57 | 21.4 | 271 | 8 | 69 | 11.0 | 16.3 |
| 58 | 21.3 | 272 | 10 | 68 | 11.0 | 14.8 |
| 59 | 21.4 | 272 | 7 | 67 | 11.0 | 13.7 |
| 60 | 21.4 | 272 | 10 | 67 | 11.0 | 13.9 |

### Two hours, with heap snapshots (day five)

**Not a leak.** Day four's soak saw process memory rise 17 MB in an hour and not stop. Over two hours live memory stayed level, process memory stopped rising after about half an hour, and it went back when the load ended. No code was changed for it.

2026-12-24: two api processes side by side from the same build (batch-9 with day four's branches), each with a pool of 10 and about 90 requests a second for 122 minutes. One had a clean-up forced every minute and heap snapshots taken at minutes 1, 60 and 120. The other was left alone, as in production. 1.29 million requests, none failed.

| Minute | Live memory, MB (forced clean-up) | Process memory, MB (left alone) | Outside JavaScript's heap, MB (left alone) |
|---|---|---|---|
| 1 | 21.8 | 284 | 19 |
| 5 | 20.4 | 321 | 91 |
| 30 | 24.2 | 344 | 58 |
| 60 | 21.8 | 343 | 104 |
| 70 | 20.9 | 334 | 49 |
| 90 | 21.7 | 319 | 70 |
| 120 | 24.4 | 327 | 81 |
| 124, no load | **18.4** | **91** | 41 |

- **What the snapshots hold:** 29.0 MB, 28.9 MB and 32.1 MB. Between minutes 1 and 60 the only growth was 0.6 MB of compiled code and V8's own lists. The 3 MB more at minute 120 is 94 requests that were being answered at that moment (1 at minute 60), with their promises and strings. With no load, live memory fell to 18.4 MB in both processes.
- **Nothing is added for each request:** listeners on the process, open sockets and timers were level at minutes 1, 60 and 120. The api keeps no cache that grows; the only ones hold one token each.
- **What the rise is:** V8 keeps space for new objects (about 110 MB here) and frees old ones only when it needs to. The process keeps what it once used, until it's idle.
- **For sizing:** at most 345 MB left alone, and 431 MB in the process that was measured. The api has 1 GB.
- **Don't read the times from this run.** Other work was running on the box, so 170,000 requests couldn't be started and p95 was 2.6 to 3.0 s. That makes the memory result stricter, because more requests were open at once, but it says nothing about speed. Day four's soak has the times.
- **Not checked:** more than two hours, and Google Cloud. Watch an instance's memory for a day on staging.

### What causes the slow spells (day three)

One process with a pool of 10, measured every second from inside: event-loop lag, time spent waiting for a CPU, garbage collection, the pool's queue, and the time of each route. This box is faster than day two's: 200 a second takes 69% of a core here and took about 90% there. So the rate was raised to reach the same load.

| Rate | Main thread busy | Length | Slow seconds (40 or more requests in flight) | p95 |
|---|---|---|---|---|
| 200 a second | 66% | 10 min | none | 18.9 ms |
| 260 | 85% | 6 min | only the first 5, at the jump from warm-up | 20 to 60 ms in most seconds |
| 285 | 93 to 95% | 6 min | 48, in 6 spells | 330 ms |

**Cause: no spare capacity.** Node runs our code on one core. Near its limit, a few more or dearer requests than usual arrive in one second, and the rest wait. The main thread was 99% busy in the slow seconds.

**A short stall becomes a long queue.** Freezing the api on purpose at 260 a second:

| Freeze | Queue after it | Worst p95 in a second |
|---|---|---|
| 0.25 s | about 2 s | 379 ms |
| 1 s | about 4 s | 1,954 ms |

The backlog drains only with the capacity left over, and a request costs up to 20% more CPU while there is a queue. At 90% and over that leaves almost nothing, which fits day two's spells of up to 4 minutes.

**Ruled out on this box:**

- **A blocked event loop:** at most 19 ms at 285 a second, and 35 ms in any run.
- **One slow route or a heavy account:** in a spell every route slows together, the ones with many queries most.
- **Garbage collection:** the longest pause was 21 ms. It took about 1% of the time when calm, and 2% in a spell.
- **Waiting for a CPU, or for the pool:** the process waited for a CPU 2% of the time or less in nearly every second. The pool's queue was empty when calm and filled only once the thread was busy, so a larger pool wouldn't help.
- **Postgres:** no query was seen running for over 0.2 s at 260 a second. One of the six spells did begin with a slow disk write (5% of the box's time in I/O wait, against 0.5%).

**Not proven:** what started each stall on day two's box, which is gone. The host taking CPU time away is one candidate: in two of the three runs, seconds with a hiccup had 1.8% of it against 1.2%; in the third there was no difference.

**Nothing was changed in the api.** The way to avoid the spells is room to spare: at about 70% of a core there were none in 10 minutes. Staging should set the instance limits so that a normal peak stays there. The largest single cost in our process is Drizzle building queries, so fewer queries a request is still what makes it cheaper.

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

### The admin console

Day five: `scenarios/admin.js` ([load/README.md](../../load/README.md#admin-console)) for a minute, with 50 staff opening screens and 10 audit exports a minute, against one process with production's pool of 2, 500 members and 500,000 audit rows. **PROPOSED:** 5 staff expected, so 50 is ten times that. Nothing failed and every limit passed.

| Request | p95 before the fix | p95 now | Limit |
|---|---|---|---|
| Audit log, newest first | **189 ms** | 12 ms | 300 ms |
| Audit export, 10,000 rows | 240 ms | 131 ms | 3 s |
| Audit log, one rare action | 82 ms | 56 ms | 300 ms |
| Referrals to review | 64 ms | 57 ms | 300 ms |
| A member's five panels, the slowest | 65 ms | 56 ms | 300 ms |
| Everything else (8 requests) | at most 20 ms | at most 15 ms | 300 ms |

- **Fixed: the audit list and export sorted the whole log for each page.** `audit_log_at_idx` puts nulls last, and the query asked for nulls first, so Postgres couldn't use the index's order. The query now asks for what the index has. `at` is never null, so the rows and their order are the same. The cost grew with the log, which nobody deletes from for years.
- **Six more indexes have the same mismatch, not changed:** `audit_log_target_at_idx`, `consents_user_type_created_idx`, `otp_requests_phone_created_idx`, `assessments_user_created_idx`, `balance_updates_user_at_idx` and `coin_ledger_user_created_idx`. Drizzle writes `desc nulls last` in an index and plain `desc` in a query. Each of these is narrowed to one member or phone first, so only a few rows are sorted. **PROPOSED for the orchestrator:** correct the definitions in the next migration.
- **A filter on a rare action reads the whole log** (about 40 ms for 500,000 rows). It has no index and doesn't need one yet.
- **Not covered:** changes by staff, sign-in through Google's IAP, and the admin web app itself.

## Where the time goes

**Not in the database.** Every query on the user-facing routes uses an index. For the user with the most entries (1,386), the slowest plans took 2 ms (streak activity), 0.8 ms (the entries pull) and 0.3 ms (five months of expenses).

**In the number of queries.** Each costs the api CPU to build, send and read, and one wait for a connection. The fix took saving an entry from 49 queries to 28, `/coins` from 21 to 16, `/insights/summary` from 28 to 25, `/insights/today` from 24 to 21 and `/insights/year` from 9 to 5.

**No index is proposed for the user-facing routes.** Day two found one for the [purges](#the-purges). On day one the only candidate was `rate_limits (window_start)` for the hourly purge. With 2 million live rows and 20,000 expired, the purge takes 351 ms without it and 8 ms with it. Saving a third of a second an hour isn't worth another index on a table nearly every write touches.

## Api start

Day five, from starting `node dist/server.js` to its first answer, on this box with nothing else running; the median of 20 starts of each, taken in turn:

| | First `/health` answer | First answer that reads the database | CPU used | Memory | `server.js` |
|---|---|---|---|---|---|
| Before | 288 ms | 323 ms | 310 ms | 92 MB | 2.13 MB |
| **Now: Zod's messages in English only** | **263 ms** | **294 ms** | 300 ms | 88 MB | 1.76 MB |
| Now, with Node's compile cache (not turned on) | 234 ms | 266 ms | 270 ms | 81 MB | 1.76 MB |
| A bare Node server | 78 ms | – | 60 ms | 57 MB | – |

- **Cut:** Zod ships its error messages in 63 languages, and a bundler can't drop them, so every start compiled 341 KB that is never used. `scripts/build.mjs` keeps English, the only one the api sets. All eight bundles are smaller by the same amount, so the jobs start faster too. If a Zod update moves the file, the build stops and says so.
- **What it loads before it listens, KB:** Zod 381, our own code 279, Drizzle 209, the benchmark data 104, contracts 102, `pg` 91, the OpenAPI helper 69, Hono 66, Pino 54. The routes need nearly all of it for their first request, and it opens no connection and reads no secret from the network while it starts.
- **Minifying gains nothing:** 252 ms with and without it, in the same run.
- **PROPOSED, not done: the compile cache.** It would save about 29 ms more. It has to be filled inside the image build by the same Node that runs it, which can only be proved in a deployed image.
- **On Cloud Run** the container's own start comes on top, and wasn't measured. The start gets extra CPU there (`startup_cpu_boost`). Production keeps 2 instances warm, so its users meet a cold start only when it scales up; staging keeps none.

### The jobs' start

2026-12-25. `node dist/jobs.js` with a name it doesn't know takes 134 ms from start to finish, the median of 15 runs, and Node with nothing to run takes 33. So loading everything costs about 100 ms, before each job, and the most frequent one runs every 5 minutes.

- **What it loads, KB, of 1,443:** Zod 381 (after the [cut](#api-start) that every bundle got on day five), Drizzle 209, the benchmark data 104, `pg` 91, the OpenAPI helper 69, Pino 54, contracts 53, notifications 42, the engine 42. No Hono.
- **Nothing more is worth cutting.** Every job needs Zod for its settings, and Drizzle and `pg` for its work. Loading only the chosen job's code would save a few tens of KB, a few milliseconds of a run that takes seconds, and would split the one file into several.

### The admin's audit export

Measured in the same place, on 100,000 members and 440,000 audit rows: **0.13 s, 1.2 MB of CSV and 2 MB more memory** with no filter, which gives the 10,000 newest rows, its cap. For one member 18 ms; by a rare action, which has no index, 45 ms. The cap is what keeps it small, so it stays this size as the log grows. An export of more than 10,000 rows is cut short, and the log says so.

## Fixes

| Fix | Before | After | Branch |
|---|---|---|---|
| Streaks and coins write only when a day changed; insights and the year view read their cycles in one query; a save closes the streak once | `/coins` rewrote the last 3 streak days on every read; p95 54–57 ms at 150 a second | no writes on a read; p95 27–28 ms | `ws2/perf-queries` |
| The retention purge counts rows instead of loading them | 591 MB peak for 2.6 million rows, over the job's 512 MB | 79 MB | `ws2/perf-queries` |
| One user's failure no longer stops a job for everyone after them | the salary-day jobs never came back for the rest | the others finish; the job logs the failure and exits 1 | `ws2/perf-jobs` |
| The entry list draws only the rows near the screen | 250 rows: 5,586 nodes; a save drew 251 rows | 431 nodes; a save draws 20 | `ws6/perf-entry-list-2`, on lane A's accessibility work |
| One user's failure no longer stops the pushes for everyone after them | one row that couldn't be written stopped every push after it, in all 7 jobs that plan or send them | the others go; the job logs the failure and exits 1 | `ws6/perf-push-senders` |
| Building an export holds no connection while the file uploads | one of admin-api's 2 connections, for up to 30 s | none; tested with a pool of 1 | `ws2/perf-export-connection` |
| A push goes out at most once: the row is saved as sent before the push service is called, and marked failed if the service refuses it | when the save failed after the send, the push went out again on every run | once; if the job dies between the two, that push is lost, not repeated | `ws6/push-once` |

Each has a test that failed first. `query-counts.test.ts` pins the query counts.

## A query for each item

Day five read the code for queries inside a loop, then counted every query each request sent through the whole api integration suite (1,771 tests). Four places ran one query for each item, and each now runs one for all of them. `queries-per-item.test.ts` counts them with a few items and with many.

| Request | Queries before, with one item and with several | Now |
|---|---|---|
| Applying a statement, by days whose "No spend today" mark it clears | 14 with 1, 38 with 5 | the same for any number |
| Applying a statement, by days it adds to a cycle just closed | 26 with 1, 32 with 4 | the same |
| Deleting a goal, by coins to take back | 10 with 1, 16 with 3 | the same |
| Admin's referral review, by referrer | 3 with 1, 6 with 4 | the same |

Left as they are:

- **`POST /entries`** takes its events one at a time, each in its own transaction, so one bad event can't undo the others (offline-sync §6). A batch is at most 100 events.
- **Fixed, small numbers:** the 4 goal milestones, the 2 editable config keys, a new account's 1 or 2 phones, and the streak's reads, which are for each year, not each day.
- **The same read more than once in a request.** A goal change reads the latest assessment up to 6 times and a check-in reads the month's plan 3 times. That doesn't grow with the data and each read is under a millisecond.

## Correct under load

| Check | Result |
|---|---|
| The same outbox batch sent at the same time; overlapping batches | each entry applied once |
| Deposits and withdrawals racing, with one key or several | one deposit a key; never below zero |
| OTP per number, device and IP; three wrong codes; refresh, sync and funnel limits | as documented; the one gap is settled below |
| `salary-credit`, 10,000 users | 75 s, 213 MB |
| `cycle-close`, 10,000 users on one salary day | 489 s, 224 MB, all 10,000 closed; the timeout is 1,800 s and the coins job starts 50 minutes later. Day two, alone on the box: [below](#jobs-day-two) |
| Retention purge, 2.6 million expired rows | 2.0 s, 79 MB, with the fix (3.8 s and 591 MB without) |
| The api integration suite with one database connection | 952 of 955 pass: no request needs a second connection while it holds one, so a pool of 2 can't deadlock that way |

The day-one cycle-close time is an upper bound: tests ran beside it.

Of the 3 that fail with one connection, 2 are tests that hold a connection themselves. The third found the admin's "retry export" keeping a connection while its file uploads, fixed on day two.

**The gap, settled:** auth-sessions.md §2.5 proposed at most 3 different numbers a device a day, which the api never enforced. The owner kept the code as it is (conflict-log 107, M25), and the doc now says 10 sends a day to any numbers.

## Jobs, day two

10,000 users on one salary day, nothing else running, a pool of 2 and a 400 MB heap. "With the fix" is batch-9 plus the four day-two branches.

| Job | batch-9 | With the fix |
|---|---|---|
| `salary-credit` | 73 s, 216 MB | 71 s, 214 MB |
| `cycle-close`, all closed and 10,000 pushes planned | 415 s, 229 MB | 397 s, 229 MB |
| `cycle-close` again, nothing to do | not run | 125 s, 218 MB |
| `coins`, with 10,000 money-type pushes | not run | 183 s, 217 MB |

- **One transaction a user for the pushes costs nothing measurable.**
- `cycle-close` takes about 40 ms a user, so about 43,000 users on one salary day would fill its 30 minutes on this box. The salary days people really have spread that load.
- The purges don't run in `cycle-close`. They run in the hourly `privacy-requests` job, measured next.

### Night jobs at 100,000 members

Day four, on the seed of 100,000 members with 12 closed cycles each (`apps/api/test/perf`), for the night of 1 January. 32,251 of them are paid on the 1st, a third of everybody. Each job has 30 minutes.

**One member at a time was too slow, so `cycle-close` and `coins` now take 8 at once** (`DB_POOL_MAX` for these two jobs). Time a member, 1,000 members a run:

| At once | `cycle-close` | `coins` | `cycle-close`, network 1 ms | `coins`, network 1 ms |
|---|---|---|---|---|
| 1 (before) | 25.8 ms | 16.3 ms | **81.2 ms** | **23.8 ms** |
| 2 | 16.0 ms | 7.2 ms | 49.2 ms | 12.3 ms |
| 4 | 11.7 ms | 3.4 ms | 26.1 ms | 6.5 ms |
| 8 | 14.8 ms | 2.5 ms | 16.2 ms | 4.2 ms |

- **The network decides it.** Each member takes dozens of queries, and each waits for the network. "1 ms" adds a millisecond to every answer, about what Cloud SQL costs from Cloud Run (an assumption until staging is measured).
- **Before, with that millisecond:** closing the 1st's members would take about 44 minutes, and `coins`, which takes every member every night, about 40. Both would be killed at 30.
- **Now, the whole night's run with that millisecond:**

| Step, 8 at once | Members | Time | CPU, one core | Memory |
|---|---|---|---|---|
| `cycle-close` | 32,251, of them 18,751 still open | 344 s | 91% | 281 MB |
| its salary-day pushes | 32,251 | 121 s | 88% | 279 MB |
| `coins`, closing the streaks | 99,999 | 402 s | 51% | 269 MB |

- 13,500 members had been closed in the runs above. At 16 ms each, all 32,251 take about 9 minutes, 11 with the pushes. If all 100,000 were paid on one day it would be about 33 minutes with the pushes: just over the limit, and the job's retry would finish it.
- **`salary-credit`** took one at a time that day: 573 s for the same members and network. It takes 2 now ([below](#the-other-jobs-at-100000-members)).
- **8 is the point where one core is full.** More at once would only add connections. The two jobs start 50 minutes apart; both counted in full, production used 90 of its 100 connections that day (94 now).
- **The result is the same as one at a time:** `cycle-close-batch.test.ts` compares every row.

### The other jobs at 100,000 members

Day five, the same kind of database with 4 closed cycles for each member, nothing else running, and about 1.3 ms added to every answer. The push service and PostHog are stand-ins that take 150 ms. "Before" is one member at a time, worked out from a 25-second sample (for `coin-expiry`, from the time of its parts).

| Job | Its time | Before | Now | Connections | Memory |
|---|---|---|---|---|---|
| `notifications-dispatch`, everybody's 21:00 reminder | by 22:00, when quiet hours start | **5.2 hours** | about 14 min | 4, with 50 members under way | 271 MB |
| `weekly-checkin`, with its pushes | 30 min, Sunday 19:00 | **2.4 hours** | **24.6 min** | 8 | 417 MB |
| `coin-expiry`, with its pushes | 30 min, 02:00 | **about 30 min** | about 15 min | 2 | 507 MB |
| `nudges`, everybody at 21:00 | 15 min, its next run | **23 min** | about 6 min | 4 | 276 MB |
| `bill-reminders`, 69,150 members with bills | 30 min, 10:00 | about 16 min | 7.9 min | 2 | 326 MB |
| `salary-credit`, 32,250 paid on the 1st | 30 min, 00:05 | about 11 min | about 6 min | 2 | 327 MB |
| `privacy-requests`: 100 erasures, 100 exports, 200 analytics withdrawals and the purges | 1 hour | 80 s | not changed | 1 of its 2 | 264 MB |

`weekly-checkin`, `bill-reminders` and `privacy-requests` ran in full. `coin-expiry` ran in full for 39,000 of a Monday's 67,000 members, and the rest is added at its sampled rate. The others are 25-second samples of the full database. All of them have since [run in full](#every-job-run-to-the-end).

- **The reminder was the worst.** The dispatcher waited for the push service's answer for one member before it took the next, so by 22:00 about 19,000 of 100,000 would have had their reminder. It now has 50 under way (**PROPOSED**; Expo allows 600 a second for a project). It holds no database connection while it waits.
- **A run no longer sends after 22:00.** It checked the time once, at its start, so a run that began at 21:55 could go on sending into quiet hours. It now checks for each member.
- **Two queries read too much, fixed without an index:**
  - Finding a member's due messages read everybody's, because Postgres' row counts are out of date just after the nudges are planned.
  - `coin-expiry` took everybody who had ever had coins pass their date. After a year that is every member, every night. It now takes only those with something left to expire: 39,000 instead of 100,000 in the full run.
- **`weekly-checkin` was the tightest.** It now takes half the time ([below](#weekly-check-in-in-half-the-time)).
- **Memory:** each job has 512 MB. `coin-expiry` took 507 MB on this box, which has more to give. With the smaller heap that Node sets itself in a 512 MB container, 40 seconds into the run it was at 271 MB.
- **A reminder time of 21:45**, the latest a member can choose, leaves 15 minutes before quiet hours: not quite enough if all 100,000 chose it. Any left over wait for 8 am, when the dispatcher checks them again.
- **The results are the same as one at a time:** `jobs-at-once.test.ts` compares every row.
- **Not checked:** Cloud SQL's real network time and disk, and Expo's own answer time.

### Weekly check-in in half the time

2026-12-25, on a heavier database than day five's: 100,000 members with **12** closed cycles, not 4, their rows spread over the disk as real ones would be, and about 2 ms added to every answer, not 1.3. The database's memory held a quarter of the data. 8 at once, on 8 connections.

| | Before | Now |
|---|---|---|
| All 100,000 members, with their pushes | about 48 min, from two samples of 2,000 | **19.7 min**, a full run |
| Queries for each check-in | 41 to 43 | 26 to 28 |
| 2,000 members not read before | 57 and 59 s | 29 and 30 s |
| Memory | 339 MB (2,000 members) | 483 MB (all) |

The job has 30 minutes. On this database the old code would have been killed before it finished.

- **One query took 40% of the time.** "What did the member log in the last days?" read every entry the member ever made, because `received_at` has no index: 86 ms each when it wasn't in memory. It now starts from the member's last change before that day, which an existing index finds, and takes 4.6 ms (`receivedSince` in `entries/store.ts`). No migration.
- **The phone gains too.** Every read of the streak or the coins asks the same, and `GET /tracker/summary` asked it in another form: 312 pages now instead of 3,410 for the heaviest member ([query-plans.md](query-plans.md#to-watch)). It no longer grows with each year of history. So do the nudges and the reminders.
- **The rest is fewer questions:** the bills, the month's plan and the latest assessment are read once for each check-in, and the pushes of 1,000 members are written together. If a group of 1,000 fails, its members are planned one at a time, so one can't stop the others.
- **The cards are the same.** For 4,000 members, old and new code wrote identical cards and pushes.
- **What is left:** a year of streak days is read again for each member (12 ms), and each check-in still waits for about 28 answers.
- **Guards:** `checkin-queries.test.ts` allows 28 queries, and `recent-entries.test.ts` fails if either read goes through the whole history again.

### Every job, run to the end

2026-12-25, to replace the estimates above: every job from start to finish on the heavier database of the [check-in runs](#weekly-check-in-in-half-the-time) (12 closed cycles, about 2 ms added to every answer), with that work's faster queries, one job at a time and nothing else running.

| Job | Its time | Day five | Full run | Did | Connections | Memory |
|---|---|---|---|---|---|---|
| `weekly-checkin`, with its pushes | 30 min | 24.6 min, in full | **19.7 min** | 100,000 check-ins and pushes | 8 | 483 MB |
| `coin-expiry`, with its pushes, a Monday | 30 min | about 15 min | **17.2 min** | 63,000 members' coins expired, 151,000 notices planned | 2 | 497 MB |
| `notifications-dispatch`, everybody's 21:00 reminder | by 22:00 | about 14 min | **17.0 min** | 116,400 pushes: the reminders and that day's 16,400 bill pushes | 4, with 50 members under way | 331 MB |
| `bill-reminders` | 30 min | 7.9 min, in full | **9.1 min** | 16,400 pushes | 2 | 342 MB |
| `salary-credit`, paid on the 1st | 30 min | about 6 min | **6.5 min** | 32,250 members | 2 | 337 MB |
| `nudges`, everybody at 21:00 | 15 min | about 6 min | **5.9 min** | 100,000 planned | 4 | 293 MB |
| `privacy-requests` | 1 hour | 80 s, in full | **108 s** | 100 erasures, 100 exports, 200 analytics withdrawals and the purges | 1 of its 2 | 368 MB |

- **Every job fits its time.** The estimates were right to within a few minutes, and the two databases differ, so the columns don't compare exactly.
- **`coin-expiry` is a little worse here than on a real Monday:** no night before it had planned the 30-day notices, so it planned six days of them.
- **The reminder reaches the last member at 21:17** when everybody keeps the default time. From 21:45, the latest a member can choose, it would run past quiet hours, as before.
- **A long gap in `coin-expiry` takes hours to clear.** It writes one row for each group of coins that ran out, one at a time: 11,300 members with nine months of them, 75 each, took 19 minutes. A missed night or week is nothing (five weeks, 596,000 rows, took 3 minutes with 8 connections and no added delay). If it ever stops for months, run it with more connections or expect several nights.
- **Not measured, as before:** Cloud SQL's real network time and disk, and Expo's own answer time.

### The purges

A million live sessions, and a backlog in every table the new purges clean: 1,000 devices, 200,000 webhook events, 500,000 audit rows, 10,000 export requests and 200 staff.

| | Without the index | With it |
|---|---|---|
| `privacy-requests`, the whole run | **70.8 s**, 87 MB | 0.8 s, 87 MB |
| of it: 1,000 devices | **68.0 s** | 0.02 s |
| one account's devices, at erasure | 96 ms | 2 ms |

- **The other purges are fast:** 500,000 audit rows 0.17 s, 200,000 webhook events 0.08 s, export requests, consents and staff under 5 ms. The staff purge needs nothing.
- **Why devices are slow:** deleting a device deletes its sessions, and `sessions.device_id` has no index, so Postgres reads all sessions for each device. The time is devices × sessions, and both grow. Every refresh adds a session row that stays about 60 days.
- **The fix** is `sessions_device_idx`, 7 MB for a million sessions. The table had 4 indexes, and a refresh writes one row to it, so the cost of a fifth is small.

**Day three** measured it again on another box, with the consents this time: a million live sessions, 1,000 devices switched off, 200,000 statements, and 3,000 consents of accounts deleted 4 years ago. Migration `0008` (measured as `0007`, before the consents migration took that number) adds the sessions index and `statements_consent_idx`, because Postgres checks each deleted consent against `statements`.

| | Without the indexes | With them |
|---|---|---|
| `privacy-requests`, the whole run | **77.5 s** | 0.35 s |
| of it: 1,000 devices | **54.0 s** | 0.016 s |
| of it: 3,000 consents | **23.2 s** | 0.039 s |

## Fifty statements at once

Day five, a measurement only (the parser is lane F's). Production runs up to 5 parser instances, each with 1 CPU and 2 parses at a time, so 50 members uploading together make a queue of 10 for each. One instance was given its 10: the real parser on one core, two requests at a time and the rest waiting, as on Cloud Run. Invented statements, on a busy box.

| Each statement | One parse, two side by side | Done, median | Last one done | Inside the api's 30 s | Memory at most, both parses |
|---|---|---|---|---|---|
| 5 pages, 182 transactions | 1.9 s | 5.7 s | 9.7 s | 10 of 10 | not measured |
| 25 pages, 912 transactions | 10.3 s | 30.0 s | 51.2 s | **5 of 10** | 494 MB |
| 25 pages, filled up to the 10 MB limit | 18.5 s | 58.1 s | 95.1 s | **2 of 10** | 594 MB |
| 50 pages, 2,880 transactions (the page limit) | stopped at 20 s | – | 101.9 s | **0 of 10**, all "unreadable" | 1,053 MB |

- **Ordinary statements are fine.** A six-month statement of 5 pages is done within 10 seconds even at the back of the queue.
- **At the limits most uploads fail.** The api gives up after 30 seconds (`PARSE_TIMEOUT_MS`), and that includes the wait. The member is then asked to try again in a few minutes. When a parse is stopped at 20 seconds, the member is told that the file can't be read, which isn't true.
- **Memory fits:** at most 1,053 MB of the instance's 2 GB.
- **File size costs time by itself:** the same 25 pages took 1.8 times as long with 10 MB of padding.
- **What would help (PROPOSED):** the faster bill detection (day four's question 3) first. Then one parse at a time for each instance with more instances, which costs nothing while nobody uploads: two on one CPU only make each other late. Staging has 2 instances, so its queue would be 25.
- **Simulated:** Cloud Run's own queue and its time to start instances weren't measured, and come on top.

## The app

Measured in jest for a user with 1,000 entries over 6 months, 250 in the open cycle. Node counts carry over to a phone; milliseconds don't.

| Screen | To open | After one save |
|---|---|---|
| Home | 10 commits, 191 nodes | 2 commits; the rings aren't drawn again |
| Spends | 298 nodes | 5 rows |
| Insights | 6 commits, 255 nodes | nothing |
| Goals | 160 nodes | 1 commit |
| All entries, this cycle | 5,586 nodes, now 431 | 251 rows, now 20 |
| All entries, a past cycle | 3,337 nodes, now 342 | can't be changed |

- **Coin history** isn't virtualized and doesn't need to be: it loads 50 rows at a time, "Show more" draws only the new 50, and a typical seeded ledger has 38 to 63 rows.
- **MoneyRings and BarChart** aren't drawn again by a save; the React Compiler memoises them. `render-counts.test.tsx` guards this, and fails for the rings and coin history with the compiler off.

### Long lists

Measured in jest on day five, on a busy box. The longest commit stands in for dropped frames: jest draws none, and its milliseconds aren't a phone's, so compare rows with each other.

| List | Nodes | Longest commit | Memory added |
|---|---|---|---|
| All entries: 1,000 in the cycle | 452 | 72 ms | 13 MB |
| All entries: 3,000 in the cycle | 452 | 71 ms | 12 MB |
| Goals: opening 50 achieved goals | 1,132, now 537 | 356 ms, now 171 ms | 13 MB, now 5 MB |
| Coin history: 50 rows | 827 | 134 ms | 18 MB |
| Coin history: 750 rows, a very active year | 9,927 | 2,331 ms | 185 MB |
| A goal with 50 deposits | 465 | 67 ms | 9 MB |
| A goal with 500 deposits | 2,715 | 438 ms | 35 MB |
| 24 past cycles | 243 | 28 ms | 6 MB |

- **Goals** now mounts only the achieved goals near the screen. `long-lists.test.tsx` guards it.
- **Coin history** reaches 750 rows only after 14 taps on "Show more". The fix is on `proposal/coin-history-list`, because it changes what a test in `render-counts.test.tsx` pins.
- **A goal's deposits** are lane A's: `proposal/goal-deposits-paging-mobile` pages them.

### One keystroke, one sync

Counted in jest on day five, with an outbox that hands the screens new copies of every entry on each change, as the phone's database does. `keystroke-renders.test.tsx` guards these.

| | Draws again |
|---|---|
| Home: a key in the add bar | the bar only |
| Home: a sync | the money card; not the rings |
| A new spend: a key in the amount | the screen, the amount, the note field, Save; not the category chips |
| A new spend: a key in the note | the screen, the note field, Save |
| All entries: a sync | every row on the screen (11), now the row that changed |
| All entries: a sync that brought nothing | every row on the screen (11), now none |

- **Why it matters for All entries:** each pull tells the screens about a change even when it brought none (`core/outbox/sync.ts`), so one saved spend drew the rows three times: the save, the push and the pull. The rows now compare their values. The sync itself is unchanged: it's lane G's.
- "Add" on Home opens a sheet with nothing to type in, so the new-spend screen stands for it here.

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

Two things looked at:

- **Sentry's web replay and feedback code.** Left out on day three (conflict-log 107, M26; `ws6/sentry-bundle`): Android's bytecode went from 7,600,204 to 7,332,404 bytes and iOS's from 7,485,040 to 7,229,052, about 260 KB each. The 150 KB estimated before counted only what the source map attributes to modules. Five modules went and nothing else. `bundle-modules.mjs` fails the app's build if they come back.
- **The Material Symbols font**, not removed because the bundle is within budget: 976 KB, two thirds of the assets. It comes with `expo-symbols`, which draws the four icons of the Android tab bar ([ADR 0317](../engineering/adr/0317-tab-icons-without-expo-symbols.md)).

### What each route adds

Day five. One Android bundle holds every route, so a route costs what it adds to the 5,038 KB that the app needs before any route: React Native, the root layout and what they load. Minified JavaScript before Hermes, from Metro's own dependency table; the whole bundle is 6,100 KB in 3,240 modules.

| Route | Adds | Of that, used by no other route |
|---|---|---|
| Spends tab | 333 KB | 12 KB |
| All entries | 298 KB | 10 KB |
| You › Licences | 178 KB | **155 KB** |
| Home tab | 109 KB | 40 KB |
| Monthly read | 80 KB | 11 KB |
| Weekly check-in | 73 KB | 12 KB |
| Reveal | 68 KB | 10 KB |
| Rewards | 57 KB | 16 KB |
| Level | 53 KB | 8 KB |
| Plan | 51 KB | 11 KB |
| Goals tab | 47 KB | 7 KB |
| The other 52 screens | 3 to 44 KB each | 0 to 17 KB each |

Our screens aren't where the size is: 5,038 KB of 6,100 is there before the first one. Spends and All entries lead only because of `react-native-gesture-handler` (210 KB), which swiping a row needs.

**The three biggest cuts, PROPOSED** (what became of them: [bundle-cuts.md](bundle-cuts.md)):

1. **`@sentry/conventions`, 341 KB,** the largest single file in the app. Nearly all of it is descriptions of Sentry's attributes ("The type of the exception…"), which the app loads at every start. Sentry's code should need only the short names, so a Metro stand-in with just the names would do, as `metro.config.js` does for web replay. Check first that nothing reads the descriptions.
2. **The licence texts, 141 KB** (`licences.json`). One screen reads them. Shipped as a file that the screen opens, they'd leave the JavaScript.
3. **`expo-symbols`, 80 KB,** mostly a table of Android icon names. Only expo-router's native tabs use it, for the four Android icons that `app/(tabs)/_layout.tsx` names. Replacing those would also take the 976 KB Material Symbols font with it, the larger gain, and has the same care to take as above.

Cold start and APK size from the Android nightly are in [device-matrix.md](device-matrix.md).

## Day four: where the rest is

2026-12-24, lane P. Each result is beside the thing it measures:

| What | Result | Where |
|---|---|---|
| Database queries at 100,000 members | Every screen's query uses an index; erasing one account took over 3 minutes and takes 0.16 s with 13 new indexes | `docs/qa/query-plans.md` |
| App start | 2,671 modules before the first screen, from 2,864 | `docs/qa/start-time.md` |
| Api size on staging | Pool of 10, 20 requests at once, at most 4 instances | [environments.md](../infra/environments.md) §3 |
| Statement parser | 0.5 s for 5 pages, 11.8 s at the 50-page limit | [statement-parser.md](../engineering/statement-parser.md) |
| Limits that fail a k6 run | A p95 for each route | [load/README.md](../../load/README.md) |

### A phone back online with 500 entries

- **On the phone's side:** 0.74 s in Node, with the test server answering at once. Five requests of 100, in order, each entry once (`reconnect-scheduler.test.ts`).
- **On the server's side:** 0.9 to 1.2 s for ten members, one after the other, against the local Compose api: about 0.2 s for each request of 100, then the pull. All 5,000 were applied, in order.
- So about two seconds, plus the network. A real phone is slower than Node and hasn't been measured.

## Not measured yet

- **Real phones:** cold start, scrolling and screen times. No device or emulator was available here, so the entry list's new scrolling hasn't been seen on one.
- **500 a second** and production sizing: needs staging, which needs WS4 and GCP (owner).
- **Cloud Armor's per-IP limits**, which exist only on staging and production.
