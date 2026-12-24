# Conformance: every list route pages by cursor

Lane H, 2026-12-27. Base `ws9/batch-9` at `3821d704`. Rule: `docs/engineering/api.md` rule 9 (`?cursor=&limit=`, 1–100, default 50, unless a route says otherwise).

Tests: `apps/api/test/unit/list-routes.test.ts` fails when a new list route neither pages nor gives its reason. `apps/api/test/integration/paging.test.ts` reads every paged list in pages of 2 while rows arrive: the same order each time, no row skipped or repeated.

## Pages by cursor

| Route | Limit | Default |
|---|---|---|
| `GET /entries` | 1–1,000 | 500 (offline-sync §7 sets its own) |
| `GET /cycles/{start}/entries` | 1–100 | 50 |
| `GET /plan/history` | 1–100 | 50 |
| `GET /coins/history` | 1–100 | 50 |
| `GET /admin/users/{id}/coins` | 1–100 | 25 |
| `GET /admin/users/{id}/notifications` | 1–100 | 25 |
| `GET /admin/privacy/requests` | 1–100 | 25 |
| `GET /admin/referrals/review` | 1–100 | 25 |
| `GET /admin/config/versions` | 1–100 | 25 |
| `GET /admin/config/keys/{key}/history` | 1–100 | 25 |
| `GET /admin/content` | 1–100 | 25 |
| `GET /admin/content/{key}/versions` | 1–100 | 25 |
| `GET /admin/audit` | 1–100 | 25 |

The admin contract sets 25 for every admin list. `api.md` doesn't say so.

## Does not page, and has no upper bound

Each fix changes the contract, so each is on a proposal, held until the client follows `nextCursor`. If one merged alone, the client would show only the first 50 rows (25 in the admin console).

| Route | How it grows | Proposal |
|---|---|---|
| `GET /goals/{id}/deposits` | A row per deposit | `proposal/goal-deposits-paging` |
| `GET /goals` | 5 active custom goals at most, but achieved goals stay | `proposal/paging-goals` |
| `GET /bills` | No limit on bills | `proposal/paging-goals` |
| `GET /cycles` | One a month | `proposal/paging-history` |
| `GET /insights/monthly-reads` | One a month | None. `cycle-close.test.ts` asserts the exact answer without a cursor, so it is with the owner: leave it whole (recommended; 50 is four years) or change that test |
| `GET /statements` | A row per upload | `proposal/paging-history` |
| `GET /devices` | A row per install | `proposal/paging-account` |
| `GET /coins/pending` | A row per held referral | None. `pending-coins.test.ts` asserts the exact answer without a cursor, so it is with the owner: leave it whole (recommended; held referrals are decided within days) or change that test |
| `GET /admin/users/{id}/referrals` | A row per referral | `proposal/paging-admin` |
| `GET /admin/privacy/requests/{id}/notes` | A row per note | `proposal/paging-admin` |
| `GET /admin/staff` | A row per staff member | `proposal/paging-admin` |

The four `paging-*` proposals read the whole list and cut the page in the api (`core/paging.ts`), because most of these lists are put together in code (a bill's order depends on what is paid, a cycle isn't a row). The answers are bounded; the database reads are not.

## Lists with a natural end

These hold one item per fixed thing, so rule 9 has nothing to page.

| Route | Bound |
|---|---|
| `GET /assessment` | Reasons, next steps and flags |
| `GET /consents` | Consent types |
| `GET /me/moments` | Moments |
| `GET /categories/map` | Categories |
| `GET /insights/summary` | Buckets; at most 2 tiles |
| `GET /insights/daymap` | Days of one cycle |
| `GET /insights/year` | At most 12 cycles |
| `GET /insights/money-type` | At most 6 months |
| `GET /insights/monthly-read` | At most 5 cards |
| `GET /coins` | At most 4 tasks |
| `GET /badges`, `GET /themes` | Badges, themes |
| `GET /admin/users/search` | The one member with that number |
| `GET /admin/config/schema` | Config keys |
