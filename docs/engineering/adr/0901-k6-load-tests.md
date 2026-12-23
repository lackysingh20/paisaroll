# 0901: k6 for load tests, run as a standalone tool

- **Status:** Accepted by the owner, 2026-12-16. The AGPL point below still goes to counsel with Q5.
- **Date:** 2026-12-16

**Context.** WS9 brief M2 and testing.md §2.5 call for 500 requests a second for 15 minutes with p95 under 300 ms and under 0.1% failures, the salary-day and 21:00 spikes, and an OTP-flood scenario. Master plan §6 names k6. testing.md §7 asks for an ADR before it's added.

**Decision.**
- **k6 2.4.0** (the latest tag on 2026-12-16), installed as a binary on the machine that generates load. It is not a dependency of any workspace package.
- **Scripts** are JavaScript in `load/`:
  - `load/scenarios/` for steady, spike and abuse;
  - `load/lib/` for auth and the request mix;
  - the synthetic-user seed is the api's `load-seed` entry (`apps/api/src/entrypoints/load-seed.ts`; run as in [load/README.md](../../../load/README.md); testing.md §6: no real data).
- **Every scenario takes `BASE_URL`.** It refuses production hosts, so a load test can never hit prod by mistake.
- **A small `smoke` scenario** (a few users, under a minute) runs against the local API to prove the scripts before any full run.

**Licence.** k6 is AGPL-3.0. We run the unmodified binary as a tool. We don't link it into, ship it with, or offer it as part of PaisaRoll, so we have nothing to publish. The scripts in `load/` are our own code. This is a reading, not legal advice; it goes to counsel with Q5.

**Consequences.**
- No Node or npm packages are added: k6 scripts use k6's built-in modules only.
- The full 500 rps run needs WS4's temporary staging resize and an allow rule for the generator's IP (testing.md §2.5). That's a separate PR, reverted afterwards.

**Rejected.**
- **Artillery:** a Node dependency in the repo, and its JS engine is slower per virtual user.
- **Locust:** Python; adds a second language to the load tooling.
- **Grafana Cloud k6:** paid, and sends traffic from outside our control. Not needed for one pre-launch run.
