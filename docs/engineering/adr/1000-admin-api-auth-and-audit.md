# ADR 1000: admin-api sign-in, roles and audit

- **Status:** Proposed (WS10 decisions awaiting orchestrator review; the owner decides the open questions in `docs/plans/status/WS-10.md`)
- **Workstream:** WS10

**Context.** admin-api sits behind Identity-Aware Proxy (D18, ADR 0013), but it still verifies every request itself (auth-sessions §8, plan §11). The brief leaves WS10 to settle how the signed header is verified, how a Google account maps to a staff row, the final role mapping, and what an audit row holds.

## Decisions

- **IAP verification without a new dependency.** `x-goog-iap-jwt-assertion` is checked with `node:crypto`:
  - ES256 only, so any other `alg`, including `none`, is refused.
  - Signatures are raw `r‖s`, 64 bytes (`dsaEncoding: 'ieee-p1363'`).
  - The key is Google's JWK for the header's `kid`.
  - Then `iss = https://cloud.google.com/iap`, `aud = IAP_AUDIENCE`, and `exp` and `iat` with 30 s skew.

  Keys are cached in memory. An unknown `kid` refetches the set, at most once a minute (**PROPOSED**), so a flood of made-up `kid`s can't hammer Google. A failed fetch fails closed with 401. The unsigned `x-goog-authenticated-user-*` headers are never read. A JOSE library would add a dependency for about 60 lines of standard code.
- **One authentication point.** A middleware on `/admin/*` verifies the assertion and resolves the staff member once per request. Then each contract operation's role guard runs, before request validation. Every admin path therefore answers 401 without an assertion, including paths with no handler yet. With an assertion but too low a role, it answers 403.
- **Staff by `sub`.** The staff row is found by IAP's `sub`. If no row has it, an active row with the same email (case ignored) and no `sub` is bound to it. This is the first sign-in (**PROPOSED**, auth-sessions §8), and the binding writes a `staff.bind` audit row. After binding, the email is display only, so a renamed Google account keeps access. These get 403:
  - unknown accounts
  - inactive rows
  - a second Google account presenting an email that is already bound
- **Roles are cumulative:** viewer ⊂ support ⊂ admin. The lowest role per operation is in `src/admin/roles.ts` (`MIN_ROLE`). A secured contract route missing from it stops admin-api at start-up. The authz test checks `MIN_ROLE` against its own copy of the spec. Coin adjustment, config publish and content save are admin-only until the owner decides (WS-10 open question 1; CC-1 D).
- **Audit rows.** Each write and reveal writes exactly one `audit_log` row in the same transaction as the change. The row holds:
  - `actor_type = staff`, and `actor` = `staff_users.id`. That matches the `staff:<id>` convention in `coin_ledger` and `consents`, and survives an email change.
  - `action`, a dotted name such as `user.reveal`.
  - `target_user_id` and the staff member's `reason`.
  - `details`: `requestId` plus non-personal facts only (e.g. `fields: "phone,email,name"`, `wasLocked`).

  Reads (search, detail) aren't audited, because their responses are masked.
- **Masking.** The phone shows only its last three digits ("+91 ••••• ••210"). A deleted account's pseudonym is never decrypted or shown. Names become at most two initials. Email shows the first letter of the local part and of the domain, plus the TLD (**PROPOSED** format).
- **OTP unlock clears the wrong-code count as well as the lock.** Otherwise the next wrong code would lock the number again, because the count is a 15-minute sliding window over `otp_requests.attempts` (ADR 0200). A-04 calls WS2's `clearOtpLockout` (`modules/auth/otp-service.ts`), which does both under the number's lock (WS-10 request R-2).
- **A-02's coin balance is the one the member sees:** WS6's `coinBalanceBody` over the ledger, so expired lots don't count (engine-spec §12.4). The OTP lock read is WS2's `otpLockedUntil` (`modules/auth/otp-service.ts`, lane W 2026-12-23); the INTERIM adapter `src/admin/ports.ts` is gone.

## Consequences

- admin-api needs its own config reader and deps: no JWT or OTP keys, plus `IAP_AUDIENCE` (WS-10 request R-2).
- Local development without IAP needs a signed test assertion. M2 will decide how; it won't be an unsigned bypass.

## Rejected

- **A JOSE library** (`jose`): a new dependency for one algorithm.
- **Trusting `x-goog-authenticated-user-email`**: unsigned, and Google says not to.
- **The staff email as audit `actor`**: it changes when the account is renamed. It is also more personal data in a log kept for 3 years.
