# Load tests (k6)

Scenarios for testing.md §2.5. The tool choice is in ADR 0901 (accepted). k6 is a standalone binary, not an npm dependency.

| Scenario | What it does | Target | Needs |
|---|---|---|---|
| `scenarios/smoke.js` | 5 users for 30 s on `/health` and `/config` | local or staging | nothing |
| `scenarios/steady.js` | 500 requests a second for 15 min, p95 < 300 ms and each route within its own p95, < 0.1% failed | staging | `TOKENS` |
| `scenarios/soak.js` | the steady mix at 200 a second for 45 min, with p95 and failures for each 5 minutes, to find slow growth | local or staging | `TOKENS` |
| `scenarios/repeats.js` | beside the soak: 5 times a second, an entry or a goal deposit sent twice at the same moment, for 25 min | local or staging | `TOKENS` of its own people |
| `scenarios/spikes.js` | two spikes to 3× the steady rate | staging | `TOKENS` |
| `scenarios/reads.js` | every signed-in read in equal shares, 100 a second for 1 min, so a slow route the mix leaves out still shows | local or staging | `TOKENS` |
| `scenarios/admin.js` | the admin console with 50 staff opening screens, and 10 audit exports a minute, for 1 min | **local only** | `admin-load.ts` ([below](#admin-console)) |
| `scenarios/otp-flood.js` | 120 OTP sends from one IP; the per-IP limit must turn the excess into 429s, with no 5xx | **local only** | nothing |

## Run

```bash
export K6_NO_USAGE_REPORT=true          # otherwise k6 reports usage to Grafana
k6 run -e BASE_URL=http://localhost:8787 load/scenarios/smoke.js
k6 run -e BASE_URL=http://localhost:8787 load/scenarios/otp-flood.js
k6 run -e BASE_URL=https://api.staging.<domain> -e TOKENS=./tokens.json load/scenarios/steady.js
```

Each signed-in scenario prints p50, p95, p99 and the failure rate per route, with a p95 and a failure threshold on each. k6 exits 99 when a threshold fails. Settings, all optional:

| Scenario | Settings |
|---|---|
| steady, reads | `RATE` (a second), `DURATION`, `NETWORK_MS`, `P95_FACTOR` ([below](#each-routes-own-limit)) |
| soak | `RATE`, `DURATION` (whole minutes), `WINDOW` (minutes) |
| admin | `STAFF`, `EXPORTS` (a minute), `DURATION` |
| spikes | `RATE`, `PEAK`, `RAMP`, `HOLD`, `SECOND` (when the second spike starts) |

`lib/env.js` stops the run (exit 108) when `BASE_URL` is missing, isn't http(s), or names a `paisaroll.com` host other than `api.staging.`. Production is never a target.

## Each route's own limit

`steady.js` and `reads.js` fail when one route's p95 passes its line in `ROUTE_P95` (`lib/mix.js`), even if the whole run is under 300 ms. Each line is twice what [load-and-performance.md](../docs/qa/load-and-performance.md) measured, at least 30 ms; every route may fail at most 0.1% of its requests. `spikes.js` and `soak.js` keep 300 ms for each route, because queues are part of what they test.

- **The lines hold up to 150 requests a second for each api process**, once it is warm: run 10 seconds first and throw them away. Above that, requests queue and every route fails together.
- **Another machine needs `P95_FACTOR`.** The lines come from the box in the report. On 2026-12-24 another one answered three times as fast, so there `P95_FACTOR=0.35` keeps a slowdown visible: with it, one route made 12 ms slower failed the run, and without it that passed. Run `steady.js` once on a build you trust, divide its p95 for `entries.post` by 33 ms, and keep that factor for that machine.
- **One route over its line:** that route got slower. **All of them:** the server is full or the network is slow.
- **To raise a line on purpose,** measure the route again, change its number and give the reason in the pull request.

### Against staging

Staging adds the network between k6 and the api to every request. Measure it first, and pass it in:

```bash
export K6_NO_USAGE_REPORT=true
B=https://api.staging.<domain>
k6 run -e BASE_URL=$B load/scenarios/smoke.js                   # note http_req_duration's med: that is NETWORK_MS
k6 run -e BASE_URL=$B -e TOKENS=./tokens.json -e RATE=50 -e DURATION=30s load/scenarios/steady.js   # warm-up, ignore the result
k6 run -e BASE_URL=$B -e TOKENS=./tokens.json -e RATE=100 -e DURATION=2m -e NETWORK_MS=20 load/scenarios/reads.js
k6 run -e BASE_URL=$B -e TOKENS=./tokens.json -e RATE=150 -e DURATION=5m -e NETWORK_MS=20 load/scenarios/steady.js
```

Seed the tokens for each `steady.js` run (`RATE` × seconds × 0.05 users, below), the warm-up included: a refresh token works once. The [prerequisites](#staging-prerequisites-ws4) apply, above all the allow rule: without it Cloud Armor refuses more than 1,200 requests a minute from one address, and the run fails on errors. The first staging run also says whether staging's processor keeps these lines; work out its `P95_FACTOR` from that run, then use the same one every time.

## Tokens for the signed-in mix

`steady.js` and `spikes.js` read `TOKENS`: the JSON file the api's seed writes, `[{ accessToken, refreshToken, installId }]`.

```bash
node apps/api/dist/load-seed.js <count> <file | gs://bucket/name>   # with the api's env
```

- **What it does:** creates or reuses `<count>` synthetic users with a set-up tracker (₹50,000 salary), the two sign-up consents recorded as granted by `system`, and one new session each.
- **Numbers:** they start `+915`. Indian mobiles start 6–9, so no person has them and the API won't accept them for sign-in.
- **No route is added.** It runs with the api's own config. It is refused when `APP_ENV` is `prod`. Tokens go to the file (mode 600) or the bucket object, never to a log.
- **Timing:** access tokens last 30 minutes, so seed just before a run. The steady run is 15 minutes and the spike run about 15 minutes.
- **On staging** it runs as a one-off Cloud Run job with the api's secrets, writing to a private bucket (WS4 request). Delete the object after the run.
- **Soak:** it renews each person's session before the access token runs out and keeps the new tokens, so it can run for hours on one tokens file. A tokens file works for one run only, and seeding again signs the same people out of the last one.
- **How many:** a refresh token works once, and 5% of the calls are refreshes, so seed `RATE` × seconds × 0.05 users: 1,500 for 500 a second for a minute, 22,500 for the full steady run. Past the last token the call becomes another one from the mix.
- **Refresh limit:** `AUTH_LIMITS.refreshPerIp` is 600 per 10 minutes. Locally each user sends its own `X-Forwarded-For`; on staging one load generator goes past the limit, so expect 429s there or use several generators.
- `entries.post` writes a real expense of ₹10–₹500 for the user, so run against a throwaway database.

Never commit a tokens file.

## Soak: choose the rate first

Run `steady.js` at the rate for 30 seconds before a soak. If p95 climbs or requests are dropped, the server is over its limit and the soak measures only a queue. Start gently: from a cold start at 90% of one core, the queue of the first seconds never drained (2026-12-24).

k6 sees only answers. Start the api with `node --expose-gc --import ./load/probe.mjs apps/api/dist/server.js` to print its memory, CPU and event-loop delay each minute, and record its pool (`waitingCount`) and Postgres' `pg_stat_user_tables` beside it.

## A database with history

An empty account makes every query look fast. The same script fills a database with users who have been using the app for months:

```bash
node apps/api/dist/load-seed.js history <users> <seed> [salary day]
```

- **What it makes:** each user has a plan, a tracker, goals with deposits, bills, entries, check-ins, streak days, coins and four closed cycles before the open one; 1 in 20 has about 1,000 entries. All of it is synthetic (testing.md §6), with `+915` numbers.
- **Repeatable:** the same seed value and clock give the same rows. Users are numbered from 0, so the token step above signs in the same people.
- **Salary day:** give one to put everybody on it, for timing `salary-credit` and `cycle-close`.
- **Time:** 10,000 users (about 3.3 million entries, 2 GB) took 8 minutes on a local Postgres 17.

## Admin console

```bash
pnpm --filter @paisaroll/api exec tsx test/support/admin-load.ts          # needs Docker; about 30 s to fill
k6 run -e BASE_URL=http://127.0.0.1:8081 load/scenarios/admin.js
```

- **How many staff:** PROPOSED. No document says how many staff there will be, so the scenario takes 5, and 10 times that is 50. Each opens a screen every 3 to 8 seconds, with the calls the console makes for it.
- **What it runs against:** the real admin routes in one process with production's 2 connections, 500 members and 500,000 audit rows, about a year of 50 staff.
- **Limits:** p95 under 300 ms for each read while the exports run, under 3 s for an export of 10,000 rows, and under 0.1% failed.
- **Why local only:** on staging Google's IAP signs in each person with their own account. `admin-load.ts` signs requests with a test key instead, as `admin-dev.ts` does.

## Why the OTP flood is local only

testing.md says to run it on staging with the OTP test adapter. The API refuses test adapters on staging and prod, so every accepted send there would be a real SMS to made-up numbers that might belong to someone. The script aborts on any host other than localhost. Cloud Armor's per-IP rule (30 a minute) is checked separately on staging, without sending OTPs, once WS4 sets that up.

## Staging prerequisites (WS4)

- A temporary resize of Cloud Run and Cloud SQL for the steady and spike runs.
- An allow rule for the load generator's IP, so Cloud Armor doesn't block the run.
- A note to the owner before each run, since staging is shared.

## Results so far

The runs of 2026-12-23 on 10,000 users with history are in [load-and-performance.md](../docs/qa/load-and-performance.md).

Local, on 2026-12-16, k6 2.4.0, API built from `main` on a local Postgres 16:

- **smoke:** 600 requests, 0% failed; p95 6.32 ms, then 4.88 ms on a re-run.
- **otp-flood:** 60 accepted, 60 limited (429), 0 failed, all thresholds passed. A second run within the hour had all 120 limited, because the first run's sends still count. Start from an empty `rate_limits` table for a clean count. The window is fixed to the clock hour, so a run that crosses the hour can see more than 60 accepted.
- **production guard:** stopped with exit 108, "Refusing a production host", and 0 requests sent.
- **steady, signed in** (50 seeded users): at 50 a second for 30 s, 1,501 requests, 0 failed, p95 10.0 ms; at 500 a second for 20 s, 10,001 requests, 0 failed, p95 22.2 ms. Every route in the mix answered 2xx.

These say nothing about staging capacity.
