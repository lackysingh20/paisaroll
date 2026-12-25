# Statement uploads at the size limit

Why large statements failed when several members uploaded at once, and what changed. Lane P, 2026-12-25. Everything ran in a cloud container with invented statements; nothing here was seen on Google Cloud.

**In short:**

- **Nearly all the time is the parser's, and waiting for it.** For one upload, everything else (receiving 10 MB, passing it on, storing the pattern) takes under 0.25 s, and applying it about 20 ms.
- **Most uploads failed after 10 seconds, not 30.** When every parser instance is busy, Cloud Run holds a request for about 10 seconds and then refuses it with `429` ([Cloud Run's rules](https://docs.cloud.google.com/run/docs/about-instance-autoscaling)). The api took that for a broken parser and told the member "We can't read statements just now".
- **Now the api asks again after a `429`,** for up to 60 seconds in all instead of 30. Ten 25-page statements at one instance: 10 of 10 are read, from 4.
- **The contract didn't change.** Reading in the background with polling would need a new status and somewhere to keep the PDF meanwhile, and the PDF may never be stored.

## Where one upload's time goes

One upload with nobody else waiting, the parser on one core of its own:

| Statement | Parse | Everything else in the api | Apply |
|---|---|---|---|
| 5 pages, 182 rows | 0.8 s | 0.08 s | 19 ms |
| 25 pages, 912 rows, filled up to 10 MB | 6.7 s | 0.22 s | 16 ms |
| 50 pages, 2,880 rows (the page limit) | 19.7 s, and in other runs stopped at 20 s | 0.12 s | 20 ms |

- **Sending comes on top:** 10 MB takes about 16 seconds at 5 Mbit/s. That is the phone's time, not the api's.
- **Inside the parser** (profiled, so only the shares count): at 25 pages, 68% is reading the rows off the page and 32% finding the bills. At 50 pages, finding the bills is 56%, nearly all of it working out month offsets. The parser is lane F's; nothing in it was changed.

## Many uploads at once

One parser instance on one core, and its share of the members. Production allows 5 instances, so 10 uploads here stand for 50 members at once. "Two at a time" is today's setting. "One at a time" gives each instance half the queue, because it needs twice the instances for the same number of parses at once.

| Statement | Before, two at a time | Now, two at a time | Now, one at a time (**PROPOSED**) |
|---|---|---|---|
| 5 pages | not run again | 10 of 10, the last after 8 s | not run |
| 25 pages | 4 of 10 | **10 of 10,** the last after 46 s | 5 of 5, after 24 s |
| 25 pages, 10 MB | 2 of 10 | **6 of 10,** the rest give up at 60 s | **5 of 5,** after 40 s |
| 50 pages | 0 of 10 | not run | 2 of 5 |

- **Still failing: statements at the page limit.** One takes almost all of the 20 seconds a parse may last. Only a faster parser helps.
- **One at a time is the next step** (question for the owner, with Q10): two parses on one CPU each take twice as long, so large files reach the 20-second stop sooner. It means `concurrency = 1` and double the maximum instances: 4 on staging, 10 in production. Cloud Run charges only while an instance works, so the cost of a parse stays about the same.
- **A refused upload still uses one of the day's 5,** as every parse attempt does (owner, 2026-12-12).

## The waits, longest last

| Who waits | For | Where |
|---|---|---|
| A parse | 20 s | `PARSER_TIMEOUT_SECONDS` (**Proposed**, Q10) |
| The api, for the parser | 60 s (was 30) | `PARSE_TIMEOUT_MS`, `apps/api/src/modules/statements/parser.ts` |
| The app, for the api | 90 s (was 60) | `UPLOAD_TIMEOUT_MS`, `apps/mobile/src/features/statements/data/upload.ts` |
| Cloud Run, for the api | 120 s (was 60) | `request_timeout`, `infra/terraform/envs/*/main.tf`; not applied |

The PRD's target of 30 seconds (§3.4) is unchanged: these waits are for a busy minute.

## How to repeat it

```bash
cd apps/statement-parser && taskset -c 0 uv run uvicorn app.main:app --port 8090 &   # one instance, one core
export PERF_DATABASE_URL=postgres://postgres:perf@127.0.0.1:55432/empty               # an empty local database
cd apps/api && node --import tsx test/perf/uploads.ts statement.pdf 10 2 http://127.0.0.1:8090
```

The statements come from `tests/perf/timing.py`'s `statement()`. The script simulates Cloud Run's queue with a 10-second wait. The real wait is longer if an instance takes over 3 seconds to start, and starting instances wasn't measured. The box was also building a large database, on other cores, during these runs.
