# 0203: PROPOSED: server-side error reporting

- **Status:** Proposed. For the owner to decide. Nothing is built.
- **Date:** 2026-12-25
- **Workstream:** WS2, with WS4

**Context.** The master plan (§6) and [observability.md](../engineering/observability.md) §5 put server errors in Sentry. No server code sends anything to it. api, admin-api, worker and the jobs read `SENTRY_DSN` and drop it. Two things follow:

- **Nobody is told about a new kind of error.** An error is a log line. It is found by searching, or once it is frequent enough to break an availability target or fail a job.
- **Production won't start without a value nothing uses.** `checkProductionSettings` (`apps/api/src/core/env.ts`) refuses to start any service without `SENTRY_DSN`.

What we already have: every error line carries the error's type, its code, its stack frames, the request ID and the internal user ID. It never carries the message, because Postgres and the SMS provider repeat what they were sent in theirs (`errorFields`, `apps/api/src/core/logger.ts`). The logs stay in Mumbai for 400 days.

## Options

| | What leaves our project | New dependency | Cost a month | For | Against |
|---|---|---|---|---|---|
| **A. Google Error Reporting**, reading the logs we already write | Nothing | None | Free; we already pay for the logs | Groups errors and can notify on a new group. The scrubbing is the logger's, already checked on every build | Fewer tools than Sentry: no release view, no assigning. Counts are estimates above 1,000 errors an hour. Our log line needs a small change (below) |
| **B. Sentry, `@sentry/node`** (11.29.0, MIT) | Scrubbed errors, to the EU or the US | One, which brings seven more | Free up to 5,000 errors, else $26 to $29 for 50,000, one bill with the app | The plan's choice. App and server errors in one place, tied to a release | It hooks into HTTP and the database to collect data, so everything it collects must be scrubbed again. More to load on a cold start (not measured) |
| **C. Sentry, `@sentry/core` only**, called from our logger | The same fields as the log line, and nothing else | One, which brings one more | As B | One place for errors, and nothing is collected that we didn't pass | We write and keep a small transport. No automatic context |
| **D. Nothing new** | Nothing | None | Free | No work | New errors stay unseen, as today |

A Sentry organisation's region (EU or US) can't be changed later, and there is none in India.

## Recommendation

**A now. C later, if the team misses having app and server errors side by side.**

- It closes the real gap, being told about a new error, with no new processor, transfer or package.
- It works with our set-up: Google's page says it reads log buckets in a region, if they don't use a customer-managed key. Ours are in `asia-south1` and don't (`infra/terraform/modules/logging`).
- The request ID is on the app's Sentry events (**Proposed** in observability.md §2.2) and in our logs, so one can be looked up from the other.

This changes the plan's "Sentry (app + API)" to "Sentry for the app". That is why it needs the owner's yes.

## Scrubbing, whichever is chosen

1. Send only what `errorFields` returns, plus the service, revision, route template, request ID and internal user ID. **Never** the message, the request's body, query, headers or address, an SQL value or an amount.
2. For B and C: `sendDefaultPii` off, `beforeSend` as an allow-list and not a block-list, breadcrumbs and tracing off, and "don't store IP addresses" on in Sentry.
3. `apps/api/scripts/bundle-logs.mjs` already fails the build when a Sentry client appears. For B and C it must first learn to plant marked values and look for them in what `beforeSend` lets out, as the app's `bundle-scrub.mjs` does.
4. An expected answer (4xx) is not an error and is not sent.

## What A would take

1. Name the stack `stack_trace`, and start it with the error's type, which is the shape Google looks for. The message stays out. Add `serviceContext` with the service and the revision.
2. A test for that shape, and the same check on the built bundles.
3. Turn on the notification for a new error group, in staging first. **To check there:** that errors without a message group sensibly, and that the notification reaches the alert addresses. Read in Google's documents, not tried.
4. Stop requiring `SENTRY_DSN` on the server, and remove it from the services' Terraform.
5. Update observability.md §5, and the Sentry rows in `docs/compliance/dpdp.md` and the export file's list of processors, which say the api sends errors to Sentry.

If the answer is B or C, step 4 becomes "use it", and the scrubbing check in step 3 of the section above comes first.

## Sources

Read on 2026-12-25: [Sentry pricing](https://sentry.io/pricing/), [Sentry data location](https://docs.sentry.io/organization/data-storage-location/), [Error Reporting: regions, keys and sampling](https://docs.cloud.google.com/error-reporting/docs/grouping-errors), [its log format](https://docs.cloud.google.com/error-reporting/docs/formatting-error-messages), [its price](https://cloud.google.com/products/observability/pricing). Package versions and dependencies are from the npm registry on the same day.
