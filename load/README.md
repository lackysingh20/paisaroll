# Load tests (k6)

Scenarios for testing.md §2.5. The tool choice is in ADR 0901 (accepted). k6 is a standalone binary, not an npm dependency.

| Scenario | What it does | Target | Needs |
|---|---|---|---|
| `scenarios/smoke.js` | 5 users for 30 s on `/health` and `/config` | local or staging | nothing |
| `scenarios/steady.js` | 500 requests a second for 15 min, p95 < 300 ms, < 0.1% failed | staging | `TOKENS` |
| `scenarios/spikes.js` | two spikes to 3× the steady rate | staging | `TOKENS` |
| `scenarios/otp-flood.js` | 120 OTP sends from one IP; the per-IP limit must turn the excess into 429s, with no 5xx | **local only** | nothing |

## Run

```bash
export K6_NO_USAGE_REPORT=true          # otherwise k6 reports usage to Grafana
k6 run -e BASE_URL=http://localhost:8787 load/scenarios/smoke.js
k6 run -e BASE_URL=http://localhost:8787 load/scenarios/otp-flood.js
k6 run -e BASE_URL=https://api.staging.<domain> -e TOKENS=./tokens.json load/scenarios/steady.js
```

`lib/env.js` stops the run (exit 108) when `BASE_URL` is missing, isn't http(s), or names a `paisaroll.com` host other than `api.staging.`. Production is never a target.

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
- `refresh` and `entries.post` in `lib/mix.js` stay left out. When `refresh` is added, `AUTH_LIMITS.refreshPerIp` (600 per 10 minutes) will limit a single load generator: 5% of 500 a second is 15,000 per 10 minutes.

Never commit a tokens file.

## Why the OTP flood is local only

testing.md says to run it on staging with the OTP test adapter. The API refuses test adapters on staging and prod, so every accepted send there would be a real SMS to made-up numbers that might belong to someone. The script aborts on any host other than localhost. Cloud Armor's per-IP rule (30 a minute) is checked separately on staging, without sending OTPs, once WS4 sets that up.

## Staging prerequisites (WS4)

- A temporary resize of Cloud Run and Cloud SQL for the steady and spike runs.
- An allow rule for the load generator's IP, so Cloud Armor doesn't block the run.
- A note to the owner before each run, since staging is shared.

## Results so far

Local, on 2026-12-16, k6 2.4.0, API built from `main` on a local Postgres 16:

- **smoke:** 600 requests, 0% failed; p95 6.32 ms, then 4.88 ms on a re-run.
- **otp-flood:** 60 accepted, 60 limited (429), 0 failed, all thresholds passed. A second run within the hour had all 120 limited, because the first run's sends still count. Start from an empty `rate_limits` table for a clean count. The window is fixed to the clock hour, so a run that crosses the hour can see more than 60 accepted.
- **production guard:** stopped with exit 108, "Refusing a production host", and 0 requests sent.
- **steady, signed in** (50 seeded users): at 50 a second for 30 s, 1,501 requests, 0 failed, p95 10.0 ms; at 500 a second for 20 s, 10,001 requests, 0 failed, p95 22.2 ms. Every route in the mix answered 2xx.

These say nothing about staging capacity.
