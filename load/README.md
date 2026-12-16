# Load tests (k6)

Scenarios for testing.md §2.5. The tool choice is in ADR 0901 (Proposed). k6 is a standalone binary, not an npm dependency.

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

`steady.js` and `spikes.js` read `TOKENS`, a JSON array of access tokens for synthetic users. That file can't be made yet:

- Signing in needs an OTP. The test adapter (`otp-sender.ts`) keeps codes in memory only. There is no fixed code for listed test numbers yet (testing.md §6), so nothing outside the API process can sign in. This has been asked of WS2.
- The seed script that creates the synthetic users and writes the file comes after that.
- `refresh` and `entries.post` in `lib/mix.js` are left out until the seed gives each user a refresh token and an entry body. Their weights stay in the table.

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

These say nothing about staging capacity.
