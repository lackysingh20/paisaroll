# apps/api: conventions

One image, eight entry files: `server` (api), `admin` (admin-api), `worker`, `migrate`, `jobs`, `load-seed` (load tests only, refused in prod), `bootstrap-admin` (the first admin, once per environment), and `rekey-phones` (after a change of the phone encryption key).

- **Owner:** WS2 (platform). WS6 adds domain modules, WS10 admin-api.
- **Brief:** `docs/plans/workstreams/WS-2.md`. **Decisions:** ADR 0200.

## Layout

- `src/core/`: config, logging, errors, crypto, JWT, auth middleware, rate limits, policy.
- `src/modules/<name>/`: one folder per area. Services hold the logic, `routes.ts` mounts contract routes.
- `src/app.ts` builds each app from `AppDeps` (`core/deps.ts`). Never read `process.env` outside `core/env.ts`.

## Rules

- **Routes come from `@paisaroll/contracts`.** Mount them with `app.openapi(route, handler)`. Never hand-write a path or a response shape. A route the contract marks `security` gets the auth guard automatically (`guardSecuredRoutes`).
- **The caller is `authOf(c)`.** Scope every query by its `userId`. Never take a user id from the request.
- **Errors:** throw `errors.*()` from `core/errors.ts`. Each has a stable `code` and a plain, kind message (product rule 5). A new code needs a line in the contract's error list.
- **Time** comes from `deps.clock`, never `new Date()`. Calendar days are IST (`istDayStart`).
- **Money** is integer paise (product rule 4). **Never return the score** (product rule 1).
- **Personal data:**
  - Phone numbers are stored only as `phone_enc` and `phone_hmac` (`core/crypto.ts`).
  - Rate-limit keys go through `deps.keyHash`.
  - Never log a body, phone number, code, token, name, email or IP. Log outcome `code`s.
- **A failure that must persist state** (e.g. a wrong OTP attempt) is returned as an `Outcome`. The transaction commits, then the caller throws.
- **Adapters for outside services** have a test adapter that refuses `APP_ENV` staging/prod. They are chosen by `EXTERNAL_PROVIDERS`.
- **Limits and thresholds** not in a business document live in `core/policy.ts`, labelled `PROPOSED`.
- Erasable TypeScript only: no `enum`, `namespace` or parameter properties.

## Tests

- `test/unit/`: no database.
- `test/integration/`: one Postgres 17 container (Testcontainers) with the real migrations. Tables are emptied before each test. Needs Docker running.
- Use `useHarness()` and `expectContract(res, route, status)`. The latter parses the body with the contract schema and fails on extra fields.
- Every new route needs:
  - an entry in the authz test
  - a contract check
  - an IDOR case if it touches user data

## Run

```bash
pnpm --filter @paisaroll/api test                       # unit + integration
pnpm --filter @paisaroll/api exec vitest run --project unit
pnpm turbo run lint typecheck test build --filter=@paisaroll/api
```
