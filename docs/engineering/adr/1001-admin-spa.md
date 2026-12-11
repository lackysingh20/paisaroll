# ADR 1001: admin console SPA

- **Status:** Proposed (WS10 decisions awaiting orchestrator review; **PROPOSED** values wait for the owner, `docs/plans/status/WS-10.md`)
- **Workstream:** WS10

**Context.** Master plan §6 fixes the stack: Vite, React, TanStack Router and Query, and a client generated from the OpenAPI document with openapi-typescript and openapi-fetch. admin-web is served by nginx with `Content-Security-Policy: default-src 'self'` (`infra/docker/admin-web/nginx.conf`). The brief leaves WS10 to settle theming under that policy, how personal data is kept out of the browser's memory and history, and how the console is run locally without IAP.

## Decisions

- **Typed client from the admin contract.** `src/api/schema.d.ts` is generated from `packages/contracts/openapi/admin-openapi.json` (`pnpm --filter @paisaroll/admin api:generate`). `pnpm test` fails when it is stale, as mobile's does. Every call goes through `unwrap()`, which turns an error body into `ApiError { status, code, requestId }`. Screens show the request ID as "Reference" so staff can quote it.
- **Code-based routes.** No route generator or plugin. The root route loads `GET /admin/me` before any screen renders: 401 shows "sign-in has expired", 403 shows "isn't set up for the admin console", and neither shows navigation.
- **Design tokens through the CSSOM.** `theme.ts` sets each `@paisaroll/design-tokens` colour and radius as a CSS variable on `<html>` with `style.setProperty`, which the CSP allows (an inline `<style>` would not be). It follows the system's light or dark setting (D8). `styles.css` uses only those variables. No new build step or token file.
- **System UI font (PROPOSED).** An internal tool doesn't need the brand font, and a web font would be one more request for the CSP to allow.
- **Personal data stays out of URLs, history and caches.**
  - The searched phone number lives in the search screen's state only, never in the address bar, history or a link. (The contract's `GET /admin/users/search?phone=` still puts it in the request URL; CC-1 F asks for a fix.)
  - Revealed contact details live in the user screen's state only. The reveal mutation keeps nothing in the query cache (`gcTime: 0`), and nothing is written to storage.
  - They are hidden again after 5 minutes (**PROPOSED**, open question 3) or at once with "Hide now".
- **Reasons as a kind plus a note.** Each audited action asks for a reason kind (for example "Support request" or "Fraud review") and a note of at least 5 characters. They are sent as `"<kind>: <note>"`, which meets the contract's 10–500 characters. A structured `reasonCode` waits for CC-1 F. The note field warns staff not to type personal data.
- **Role-aware screens.** Buttons a role can't use are not shown (viewer: no reveal, revoke, unlock or decisions; support: no coin adjustment, config publish or content save). This is for clarity only: admin-api enforces every role (ADR 1000).
- **Only routes the contract has.** Screens are built on today's admin routes. Missing pieces (A-11 staff, A-02 tracker, coins, referrals and notifications tabs, A-05 retry and notes, A-09 draft and publish, A-10 action and date filters, CSV) are listed in CC-1 and added when it lands.
- **Accessible by default (WCAG 2.2 AA).** A skip link; visible focus; native `<dialog>` for modals (focus is trapped, Escape closes, focus returns); WAI-ARIA tabs with arrow, Home and End keys; labels on every field; `aria-live` notices; tables with captions and column headers.
- **Local development stays signed.** `apps/api/test/support/admin-dev.ts` runs the real admin routes over a throwaway Postgres container. Each request is signed by a test key the verifier is given, so the IAP check still runs. It lives under `test/`, so it is never bundled into the image (the build takes `src/entrypoints/*` only). Vite proxies `/admin` to it.
- **Tests run the real router.** Vitest with Testing Library and jsdom renders the whole app over a memory history, with `fetch` stubbed by a small fake admin-api. jsdom has no `showModal`, so the test setup adds one.

## Consequences

- No new dependency outside master plan §6.
- When the contract changes, regenerating `schema.d.ts` makes TypeScript point at every screen that has to follow.
- The 5-minute reveal and the system font are easy to change if the owner decides otherwise.
