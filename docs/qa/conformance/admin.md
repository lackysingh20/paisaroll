# Admin console conformance (A-01 to A-11, admin-api)

_Lane W, 2026-12-23. Checked against `docs/product/screens.md` §11, `docs/product/prd-v1.md` §13, `docs/engineering/api.md` (admin-api), `docs/engineering/auth-sessions.md` §8 and `docs/engineering/security.md` §8. Code at `ws10/admin-conformance`, which holds lane W's branches 1–3._

**Result:** every A-screen and every admin route the docs define is built and tested. The owner has since settled its two open questions (W-1, W-2; conflict log 107, H1 and H2). _Lane Q, 2026-12-26:_ a second reading, against the compliance docs too, found parts that are missing. Three were built (§7) and seven are listed there.

## 1. Screens (spec → built → tests)

States are screens.md's: L loading, E empty, Er error. "Tested" means a test asserts that state.

| ID | Spec | SPA | admin-api | States: spec / built / tested | SPA tests | api tests |
|---|---|---|---|---|---|---|
| A-01 User search | screens.md; PRD §13.2 | `screens/UserSearch.tsx` | `admin/users.ts` | E, Er / L, E, Er / E (`users`), Er (`states`) | `users.test.tsx` (A-01), `states` | `admin-find-user`, `admin-users` |
| A-02 User detail and tabs | §13.3 | `screens/UserDetail.tsx` | `admin/users.ts`, `admin/user-tabs.ts` | L, Er / L, E, Er on every tab / all (`states`) | `users`, `user-tabs`, `privacy-actions`, `states` | `admin-users`, `admin-user-tabs`, `admin-user-tracker`, `admin-privacy-actions` |
| A-03 Reveal | §13.3 | `screens/user-dialogs.tsx` | `admin/users.ts` | Er / Er / Er | `users.test.tsx` (A-03, 2 blocks) | `admin-users`, `admin-reveal-field` |
| A-04 Sessions and OTP | §13.4 | `screens/UserDetail.tsx` | `admin/users.ts` | Er / Er / Er (`states`) | `users.test.tsx` (A-04), `states` | `admin-users` |
| A-05 Privacy queue | §13.5; CL 88, 91 | `screens/PrivacyQueue.tsx` | `admin/privacy.ts` | E, L, Er / all / all (`queues`, `states`) | `queues`, `privacy-actions`, `privacy-retry`, `states` | `admin-queues`, `admin-privacy-actions`, `admin-privacy-retry`, `admin-privacy-retry-build`, `admin-export-wiring` |
| A-06 Coin adjustment | §13.6; CL 87 | `screens/user-dialogs.tsx` | `admin/routes.ts` → WS6 `adjustCoins` | Er / Er / Er (`states`) | `users.test.tsx` (A-06), `states` | `admin-coins` |
| A-07 Referral review | §13.7 | `screens/ReferralReview.tsx` | `admin/referrals.ts` | E, L / L, E, Er / all (`states`) | `queues`, `states` | `admin-referrals` |
| A-08 Flags and config | §13.8 | `screens/Config.tsx` | `admin/config.ts` | L, Er / L, Er / L, Er (`states`; a publish conflict in `queues`) | `queues` (A-08), `config-spec`, `states` | `admin-config-content`, `admin-config-spec`, `admin-config-versions`, `unit/admin-config-specs` |
| A-09 Content | §13.9 | `screens/Content.tsx` | `admin/content.ts` | L, Er / L, E, Er / all (`states`) | `queues` (A-09, 2 blocks), `states` | `admin-config-content`, `admin-content-publish` |
| A-10 Audit log | §13.10 | `screens/AuditLog.tsx` | `admin/audit.ts` | E, L / L, E, Er / all (`queues`, `states`) | `queues` (3 blocks), `privacy-retry`, `states` | `admin-audit`, `admin-queues`, `admin-security` |
| A-11 Staff and roles | §13.11 | `screens/Staff.tsx` | `admin/staff.ts` | L, Er / L, E, Er / all (`states`) | `staff`, `states` | `admin-staff`, `admin-authz` |
| Shell and sign-in | auth-sessions §8 | `App.tsx`, `router.tsx`, `auth.tsx` | `admin/iap.ts`, `admin/staff.ts` | — | `App.test.tsx` | `admin-authz`, `admin-entry`, `unit/admin-iap` |

A-08's config "change history" is the per-key history. A list of whole versions isn't drawn anywhere, so the SPA has none, and V1 stays that way (conflict log 107, H1). Its route, `GET /admin/config/versions`, is built.

## 2. Routes (spec → built → role → audit → tests)

Every route below is mounted in `apps/api/src/admin/routes.ts`. Its role is in `MIN_ROLE` (`admin/roles.ts`), and `admin-authz.test.ts` checks every route against every role from its own copy of the spec table: 401 without or with a forged assertion, 403 below the role, and not 401/403 at or above it.

| Method and path | Operation | Lowest role | Audit row (write) | api tests |
|---|---|---|---|---|
| GET /admin/me | adminGetMe | viewer | — | admin-authz |
| GET /admin/users/search (deprecated) | adminSearchUsers | viewer | not audited (open question 5) | admin-users, admin-find-user |
| POST /admin/users/search | adminFindUser | viewer | not audited (open question 5) | admin-find-user |
| GET /admin/users/{id} | adminGetUser | viewer | — | admin-users |
| GET /admin/users/{id}/tracker | adminGetUserTracker | viewer | — | admin-user-tracker |
| GET /admin/users/{id}/coins | adminListUserCoins | viewer | — | admin-user-tabs |
| GET /admin/users/{id}/referrals | adminListUserReferrals | viewer | — | admin-user-tabs |
| GET /admin/users/{id}/notifications | adminListUserNotifications | viewer | — | admin-user-tracker |
| POST /admin/users/{id}/reveal | adminRevealUser | support | `user.reveal` | admin-users, admin-reveal-field |
| POST /admin/users/{id}/sessions/revoke | adminRevokeSessions | support | `user.sessions.revoke` | admin-users |
| POST /admin/users/{id}/otp/unlock | adminUnlockOtp | support | `user.otp.unlock` | admin-users |
| POST /admin/users/{id}/consents/{type}/withdraw | adminWithdrawConsent | support | `consent.withdraw` | admin-privacy-actions |
| GET /admin/privacy/requests | adminListPrivacyRequests | viewer | — | admin-queues |
| POST /admin/privacy/requests/{id}/retry | adminRetryPrivacyRequest | support | `privacy_request.retry` | admin-privacy-retry, admin-privacy-retry-build, admin-export-wiring |
| GET /admin/privacy/requests/{id}/notes | adminListPrivacyNotes | support | — | admin-privacy-actions |
| POST /admin/privacy/requests/{id}/notes | adminAddPrivacyNote | support | `privacy_request.note` | admin-privacy-actions |
| POST /admin/coins/adjust | adminAdjustCoins | admin (CL 87) | `coins.adjust` | admin-coins |
| GET /admin/referrals/review | adminListReferralReviews | viewer | — | admin-referrals |
| POST /admin/referrals/{id}/decision | adminDecideReferral | support | `referral.decide` | admin-referrals |
| GET /admin/config | adminGetConfig | viewer | — | admin-config-content |
| PUT /admin/config | adminPublishConfig | admin | `config.publish`, one `config.key.change` per key | admin-config-content, admin-config-spec |
| GET /admin/config/versions | adminListConfigVersions | viewer | — | admin-config-versions |
| GET /admin/config/schema | adminGetConfigSchema | viewer | — | admin-config-spec |
| GET /admin/config/keys/{key}/history | adminListConfigKeyHistory | viewer | — | admin-config-spec |
| GET /admin/content | adminListContent | viewer | — | admin-queues |
| PUT /admin/content/{key} | adminPutContent | support | `content.save` | admin-config-content, admin-content-publish |
| POST /admin/content/{key}/publish | adminPublishContent | admin | `content.publish` | admin-content-publish |
| POST /admin/content/{key}/rollback | adminRollbackContent | admin | `content.rollback` | admin-content-publish |
| GET /admin/content/{key}/versions | adminListContentVersions | viewer | — | admin-content-publish |
| GET /admin/audit | adminListAudit | viewer | — | admin-audit, admin-queues |
| GET /admin/audit/export | adminExportAudit | admin | `audit.export` | admin-audit, admin-security |
| GET /admin/staff | adminListStaff | admin | — | admin-staff |
| POST /admin/staff | adminCreateStaff | admin | `staff.create` | admin-staff, admin-security |
| PATCH /admin/staff/{id} | adminUpdateStaff | admin | `staff.update` | admin-staff |
| (first sign-in) | — | — | `staff.bind` | admin-authz |

**Every write is audited, with a test.** Each audit action above is asserted by name in the listed test file: one row per write, none on a refusal. `admin-authz` also checks that a refused role writes nothing. Audit rows hold IDs, never personal data (`admin-users`, `admin-audit`).

## 3. Personal data in lists (PRD §13.1: masked by default)

Checked against each list response schema in the contract (`packages/contracts/src/admin/routes.ts`), which `expectContract` enforces in every api test (extra fields fail):

| Response | Member data it carries |
|---|---|
| User search, user detail | `phoneMasked` ("+91 ••••• ••210"), `nameInitials`, `emailMasked`; a deleted account shows no digits. The plain values only come from the audited reveal |
| Tracker, coins, referrals, notifications tabs | IDs, statuses, counts, dates, coin numbers. No amounts, entry notes, message text or score |
| Privacy queue, referral review | Member IDs only |
| Audit list and CSV | Staff and member IDs, action names and the staff member's written reason |
| Staff, config history, content | Staff emails (staff data, shown to staff by design) |

No list carries a phone number, name or email of a member. The SPA keeps a searched number out of the address bar (`users.test.tsx`).

## 4. Security (security.md §8)

| Control | Where | Tests |
|---|---|---|
| IAP assertion: missing, forged, wrong audience, expired; unsigned `x-goog-authenticated-user-*` ignored | `admin/iap.ts`, `admin/staff.ts` | `admin-authz`, `unit/admin-iap` |
| CSRF: cross-site or same-site writes, or a foreign `Origin`, are 403; form and plain-text bodies are 400 | `admin/guards.ts` | `admin-security` |
| Input: every handler uses the contract schema; every admin request body is a strict object, nested ones included, so an unknown key is 400 | `packages/contracts/src/admin/routes.ts` | `contracts/test/admin-strict.test.ts`, `admin-security`, each route's tests |
| CSV formula escaping (`=`, `+`, `-`, `@`, tab, CR) | `admin/audit.ts` | `admin-audit`, `admin-security` |
| Page size 1–100 on all 12 lists; CSV export at most 10,000 rows | contract `Paging`; `AUDIT_EXPORT_MAX_ROWS` | `admin-security`, `admin-audit` |
| Rate limits: reveals, 30 an hour per staff member (CL 107 H2); nothing else | `admin/routes.ts`, `core/policy.ts` `ADMIN_LIMITS` | `admin-reveal-limit` |

## 5. SPA quality

- **When something breaks** (lane Q, 2026-12-26; `robustness.test.tsx`, 22 tests, 19 failed before the fixes):
  - Every page has an error boundary: an answer it can't draw shows the error with "Try again", and the navigation and other pages keep working. "Try again" now drops the answer that broke the page and asks again; before, it showed the same error for good.
  - Every list shows rows past its first page. Content's version history stopped at 25; it now has "Load more". When the next page fails, the rows shown stay and only that page is asked for again; before, the whole list was replaced by the error.
  - An expired sign-in (401) says so, on the CSV export too. On a page, "Try again" reloads, which leads to Google sign-in. In a form, what was typed stays: signing in in another tab and sending again works, but a reload loses it. The docs promise nothing about a half-filled form.
- **Staff, notes and a member's referrals** (lane Q, 2026-12-28; `lists-staff-notes-referrals.test.tsx`, 9 tests, 6 failed before the change) follow the api's cursor too, so every list the api pages has "Load more", and it keeps the keyboard's place. A new note goes last, so the notes ask for 100 at a time: staff see the note they just added.
- **Lists** (lane Q, 2026-12-27; `lists.test.tsx`, 42 tests). The docs give two orders in words: audit log newest first and privacy requests oldest due first. The console shows every list in the order the api sends it, and offers no other sort. The filters are the ones PRD §13 names: audit by staff member, user, action and day; privacy requests by kind and status; content by kind.
  - Each list is tested on its first page, its last page, with nothing found, with a filter kept from page to page, and when the api refuses the place it had reached.
  - Two faults fixed. "Load more" dropped the keyboard to the top of the page on every press; focus now stays there, and at the end of the list after the last page. And when the api kept refusing a page, "Try again" repeated it for good; the second time, it now starts the list over.
  - **10,000 rows.** Seeded in Postgres, all six long lists were read to the end through admin-api: every row came once and no page took longer than 0.25 s. In Chromium, "Load more" still answered in about 0.5 s with 3,000 rows on screen. The staff list, a member's referrals and the notes on a request have no pages by design.
  - Reaching the last of 10,000 audit rows takes 200 presses. The filters and the CSV (10,000 rows at most) are the way to old rows.
- **States:** every view and tab has loading, empty (where it lists) and error with "Try again". `apps/admin/test/states.test.tsx` covers 11 views and tabs, plus the errors inside A-01's search, A-04's and A-06's dialogs: 33 tests. A mutation removing "Try again" and the empty text turned 19 of them red; the rest test loading and in-dialog errors.
  - `page-states.test.tsx` (lane Q, 2026-12-28; 10 tests) adds what that left out: the first load, a page that doesn't exist, and loading in the lists inside a page (A-01's search, A-05's notes, A-08's key history, A-09's versions).
  - Fixed: while the console checked who was signing in, the page stayed empty. It now says "Loading…" if that takes more than a second.
  - Fixed: "Try again" dropped the keyboard to the top of the page. Focus now goes to the page's content, to the line that opened a key's history, or to the dialog's title.
- **Keyboard only** (lane Q, 2026-12-27; `keyboard.test.tsx`, 20 tests, and the same tasks in Chromium). Every staff task can be done without a mouse: search, tabs, reveal and hide, sign out everywhere, unlock OTP, record a withdrawal, adjust coins, privacy notes and retry, referral decisions, config, content (save, publish, roll back), audit filter and CSV, and staff roles. Nothing traps the keyboard.
  - Fixed: after a refused form or a failed CSV export, the button had lost the focus, so the next key started from the top of the page. It now keeps it.
  - Fixed: after adding a note or a staff member, focus goes to the form's first field, ready for the next one.
  - Fixed: when a decision, a retry or a withdrawal takes its row or button away, focus goes to the "done" line above the list, or to the member's tab.
  - Still open: a revealed value that is masked again after 5 minutes while "Hide now" has the focus sends focus to the top of the page.
- **Accessibility, in Chromium (WCAG 2.2 AA subset):** 15 views (A-01, A-02 and its 8 tabs, A-05, A-07, A-08, A-09, A-10, A-11), each in light and dark, against the local admin-api. Checked: every control has an accessible name, text contrast is at least 4.5:1 (3:1 for large text), focus is visible on every Tab stop, every focusable element is reachable by Tab, `lang` is set, and there is one `h1`. Result: **0 findings**. On A-02, the inactive tabs are reached with the arrow keys (roving tabindex, WAI-ARIA tabs), as `users.test.tsx` tests. A same-origin write from the console page was accepted (201), so the CSRF check doesn't block the console. The script isn't committed: it is not an approved tool, and its checks partly overlap axe-core, which isn't a dependency.
- **Keyboard and screen readers (lane Q, 2026-12-24):** `a11y.test.tsx` checks every page, tab and dialog by role: each control has a name and can be reached, each field has a label, each table has a caption and column headers, an error is tied to its field, and focus isn't lost when a view changes. Checked by hand in Chromium, light and dark: Tab reaches every control on all 15 views, each with the 3px focus ring; the skip link, Escape and focus return work. Not checked: a real screen reader. Fixed with it:
  - A-08: Edit, Review, Back to editing and Cancel dropped focus to the top of the page; it now goes to the view that appears. A locked key's label pointed at plain text, and a bad value wasn't tied to its message.
  - A-09: opening the roll-back form left focus on the button above it, and Cancel lost it.
  - A-03: a revealed value replaces its Reveal button, which lost focus; it now goes to the tab's panel.
  - A-01, A-10: a refused search or filter now moves focus to the field in error (accessibility.md §3.4).
  - A-02 (2026-12-27): opening a member dropped focus to the top of the page; it now goes to the member's heading, unless the reader has already moved on. Opening the page directly still leaves Tab at the skip link. Tests: `a11y-focus.test.tsx`.
  - A-07 (2026-12-27): "Review" is now described by its row's referrer and friend, so a screen reader says which referral. No visible text changed.
- **Admin schema check:** `node apps/admin/scripts/check-api-schema.mjs` → "Admin API types match admin-openapi.json".

## 6. Actions and the tests that cover them

_Lane Q, 2026-12-24._ Every action PRD §13 gives staff. "Roles" is the test that each role is offered the action only when §13.1 allows it; all but the last three rows are in `role-checks.test.tsx`. "Refused" is the test that a refusal shows admin-api's words and announces no success. Sign-in, session expiry and security headers are lane S's.

| Screen | Action | Works | Roles | Refused |
|---|---|---|---|---|
| A-01 | Search by number, user ID or invite code | `users` | Everyone | `states` |
| A-02 | Read each tab; load more | `users`, `user-tabs`, `privacy-actions`, `empty-and-errors` (privacy tab) | Everyone | `states`; empty tabs in `states` and `empty-and-errors` |
| A-02 | Record a consent withdrawal | `privacy-actions` | Support, admin | `empty-and-errors` |
| A-03 | Reveal one field for 5 minutes | `users` | Support, admin | `users`; the hourly limit in `empty-and-errors` |
| A-04 | Sign out everywhere | `users` | Support, admin | `states` |
| A-04 | Unlock OTP | `users` | Support, admin | `empty-and-errors` |
| A-05 | Filter by kind and status; load more | `queues` | Everyone | `states`; load more in `empty-and-errors` |
| A-05 | Read and add notes | `privacy-actions` | Support, admin | `empty-and-errors` |
| A-05 | Retry an overdue export | `privacy-retry`; when it isn't offered in `role-checks` | Support, admin | `privacy-retry` |
| A-06 | Adjust coins | `users` | Admin (CL 87) | `states` |
| A-07 | Approve | `role-checks` | Admin (CL 107 J5; `referral-approve`) | `queues` |
| A-07 | Reject | `queues`, `referral-approve` | Support, admin | `queues` |
| A-08 | Edit, review and publish config | `queues`, `config-spec` | Admin | `queues` |
| A-08 | Read a key's range, default and change history | `config-spec`, `doc-gaps` (default) | Everyone | `empty-and-errors` |
| A-10 | Filter the log, by any action the api writes | `queues`, `doc-gaps` | Everyone | `states`, `queues` |
| A-10 | Export CSV | `queues`, `audit-export` (file, name, filters, one at a time) | Admin | `queues`; no connection in `audit-export` |
| A-09 | Save a draft | `queues` | Support, admin (`queues`) | `empty-and-errors` |
| A-09 | Publish; roll back | `queues` | Admin (`queues`) | `empty-and-errors` |
| A-11 | List, add and change staff | `staff` | Admin (`staff`, `role-checks`) | `staff`, `empty-and-errors` |

Two faults were found and fixed while writing these: a CSV export with no connection stayed on "Exporting…" for good, and `/staff` opened by address offered a viewer or support member the form to add staff (admin-api refused it).

## 7. Missing parts

_Lane Q, 2026-12-26._ Read again: PRD §13, screens.md §11 (states, entry points and exits), and every duty the compliance docs give the console. W-1 (a list of whole config versions) and W-2 (admin rate limits) are closed by conflict log 107, H1 and H2.

**Built, because the docs give the place and the words** (tests in `doc-gaps.test.tsx`, each seen failing first):

| Screen | Was missing | Now |
|---|---|---|
| A-10 | The Action filter left out 13 of the 26 actions the api and its jobs write, such as `coins.adjust` and `config.publish` | All are offered. Those without agreed words show the stored code, as the log itself does. A test fails when the api writes an action the filter doesn't know |
| A-08 | "Defaults" (PRD §13.8): the api sends each key's default, the page didn't show it | "Default: …" under each key, when reading and when editing |
| A-02 | Its way to A-07 (screens.md §11) | A referral waiting for review links to "Referral review" |

**Listed, not built:**

| # | Asked for by | What is missing | Needs |
|---|---|---|---|
| G-1 | PRD §13.2: search by "support ID" | The app shows members a support ID of 8 characters, the end of their user ID (`YouScreen.tsx`, `HelpScreen.tsx`), and WhatsApp sends only that. Search takes a full number, a full user ID or an invite code, so staff can't find a member by the ID they quote. Typed in, it's refused, or read as an invite code that no one has | A `supportId` search in the contract and api, then the search box |
| G-2 | retention.md §7.1: "Support opens the request in the admin privacy queue" | Staff can't open an export or deletion request for a member who asks by phone or WhatsApp | A route, a design, and a decision on how the caller is verified |
| G-3 | dpdp.md D16: a grievance queue with timers | The queue holds export and deletion requests only | A decision (proposed limits there: 48 hours, 30 days), then a design |
| G-4 | dpdp.md D19 (Proposed): staff record a nominee | Nothing records one | A decision |
| G-5 | screens.md §11: A-05 leads to "Request detail" | No such page is drawn. The row's Notes dialog and the member's Privacy requests tab cover it | A design, or drop the exit |
| G-6 | PRD §13.9: content is edited here | Only items that already exist can be edited; there is no way to add one | A design |
| G-7 | PRD §13.3: "Sessions & devices" | The api counts each device's live sessions; the tab shows only whether the device is signed in | A column name |

Two wording questions from 2026-12-24 are still with the owner: words for the audit actions shown as codes, and the A-05 retry dialog's text.
