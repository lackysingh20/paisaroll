# The api's error words

Lane H, 2026-12-25. Base `ws9/batch-9` at `79365746`. Rules: [copy-style.md](../../product/copy-style.md) §4 (words we use), §6 (banned words) and §9.2 (errors: what happened and what to do).

This is a list, not a change: **no words were changed.** The owner chooses them.

- The api sends **72 different messages**. 64 can reach a member, and 13 are sent by console routes (5 are in both).
- **71 of them are not in copy-style.md.** It has five error lines, and only the lockout line is sent as written. For the server error and the wrong code it has other words than the api sends.
- None has a banned word (§6), a joke, an exclamation mark or blame.
- The app shows the api's sentence as it comes for sign-in codes, bills, goals, deposits, statements and everything under You that uses `useWriteError`. It has its own words only when there is no answer (offline, too slow). So these are app copy, though they live in the api.

## How the list was made

Every answer that isn't 2xx was recorded during the whole api integration run (2,292 tests), then compared with every `AppError` in `apps/api/src`, the parser's `ERRORS` in `apps/statement-parser/app/errors.py`, and the codes [api.md](../../engineering/api.md) lists for each route. Every message in the api's source was heard at least once. The parser's lines come from its source, because the api tests use a stand-in parser. Routes come from the run and from api.md together.

`{n}` is a number. The api writes "1 minute" and "1 try" when it is 1.

## Sent to members

| Status | Code | Words | Routes | In copy-style.md? | Also written in | Note |
|---|---|---|---|---|---|---|
| 400 | `age_confirmation_required` | Please confirm that you're 18 or older to continue. | `POST /auth/otp/verify` | **No** | — | — |
| 400 | `consent_required` | Please tick the box so we can read this statement. | `POST /statements` | **No** | — | — |
| 400 | `consent_version_outdated` | This notice has been updated. Please review the latest version. | `POST /auth/otp/verify`<br>`POST /statements` | **No** | — | — |
| 400 | `consents_required` | Please agree to the Terms and Privacy Policy and to account updates to continue. | `POST /auth/otp/verify` | **No** | — | — |
| 400 | `invalid_request` | Please add the money in your bank today. | `PUT /tracker/profile` | **No** | — | — |
| 400 | `invalid_request` | Please add your monthly salary to set up tracking. | `PUT /tracker/profile` | **No** | — | — |
| 400 | `invalid_request` | Some details are missing or not valid. | Any route that takes a body, a path id or a query | **No** | — | — |
| 400 | `invalid_request` | Some of these items are not from this statement. | `POST /statements/{id}/apply` | **No** | — | — |
| 400 | `invalid_request` | To set up your tracker, keep your salary on and add your balance today. | `POST /statements/{id}/apply` | **No** | — | — |
| 400 | `invalid_request` | Update your balance from the balance screen. | `PUT /tracker/profile` | **No** | — | — |
| 400 | `otp_invalid` | That code didn't match. {n} tries left. | `POST /auth/otp/verify`<br>`POST /me/phone`<br>`POST /privacy/delete`<br>`POST /privacy/export`<br>`POST /web/privacy/delete` | **Different words** | PRD | §2 has "That code didn't match. Check it and try again."; the PRD has these words |
| 400 | `phone_mismatch` | Please use the mobile number on your account. | `POST /auth/otp/send` | **No** | — | — |
| 400 | `same_phone` | This is already the mobile number on your account. | `POST /auth/otp/send`<br>`POST /me/phone` | **No** | — | Not what to do |
| 400 | `whatsapp_not_available` | WhatsApp is offered after the second resend. Please use SMS for now. | `POST /auth/otp/send` | **No** | — | — |
| 401 | `refresh_invalid` | Your session has ended. Please sign in again. | `POST /auth/refresh` | **No** | — | — |
| 401 | `refresh_reused` | For your safety, please sign in again. | `POST /auth/refresh` | **No** | — | — |
| 401 | `session_revoked` | You have been signed out. Please sign in again. | Every route that needs sign-in, and `POST /auth/refresh` | **No** | — | The app has its own words when the reason is another phone |
| 401 | `token_expired` | Your session has timed out. | Every route that needs sign-in | **No** | — | Not what to do. The app renews the session on a 401 first |
| 401 | `unauthorized` | Please sign in to continue. | Every route that needs sign-in, and every console route | **No** | — | — |
| 403 | `consent_required` | Please allow saving corrections first. | `POST /parser/corrections` | **No** | — | — |
| 403 | `deletion_scheduled` | Your account is waiting to be deleted. Keep your account to carry on. | Every member route except the account and privacy ones that stay open while an account waits | **No** | — | — |
| 403 | `device_mismatch` | This phone isn't the one you're signed in on. Please sign in again. | `POST /entries` | **No** | — | — |
| 404 | `not_found` | Not found. | Any route with an id in its path, and any path the api does not have | **No** | — | Says what happened, not what to do (§9.2) |
| 404 | `quiz_not_taken` | Find your money level first to see this. | `GET /assessment`<br>`GET /plan/current`<br>`GET /profile/financial`<br>`POST /goals` | **No** | — | — |
| 404 | `tracker_not_set_up` | Set up your money to start tracking. | `GET /cycles`<br>`GET /cycles/{start}/entries`<br>`GET /insights/daymap`<br>`GET /insights/monthly-read`<br>`GET /insights/report-card`<br>`GET /insights/summary`<br>`GET /insights/year`<br>`GET /plan/current`<br>`GET /tracker/profile`<br>`GET /tracker/summary`<br>`POST /bills/{id}/paid`<br>`PUT /tracker/balance` | **No** | — | — |
| 409 | `bill_already_settled` | This bill is already marked for this month. | `POST /bills/{id}/paid`<br>`POST /bills/{id}/skip` | **No** | — | Not what to do |
| 409 | `checkin_already_completed` | You finished this check-in already. | `POST /checkins/{id}/complete` | **No** | — | Not what to do |
| 409 | `consent_not_changeable` | This is asked each time you upload a statement. | `PUT /consents/{type}` | **No** | — | — |
| 409 | `consent_not_changeable` | This isn't available yet. | `PUT /consents/{type}` | **No** | — | Not what to do |
| 409 | `consent_not_changeable` | To stop using PaisaRoll, you can delete your account from Settings. | `PUT /consents/{type}` | **No** | — | The app has no Settings screen: this is under You |
| 409 | `consent_version_outdated` | This notice has been updated. Please review the latest version. | `PUT /consents/{type}` | **No** | — | — |
| 409 | `cycle_closed` | Pick a date in this cycle. | `POST /bills/{id}/paid`<br>`POST /goals/{id}/deposits` | **No** | — | "Cycle" is not in the glossary (§4) |
| 409 | `emergency_goal_exists` | You already have an emergency fund. | `POST /goals` | **No** | — | Not what to do |
| 409 | `goal_limit_reached` | You can have 5 goals at a time. Finish or delete one to add another. | `POST /goals` | **No** | PRD | — |
| 409 | `goal_not_active` | This goal is finished, so it can't change. | `PATCH /goals/{id}`<br>`POST /goals/{id}/deposits` | **No** | — | Not what to do |
| 409 | `idempotency_key_reused` | This request was already used for something else. Please try again. | `POST /bills/{id}/paid`<br>`POST /goals/{id}/deposits`<br>`POST /streak/freezes`<br>`POST /themes/{theme}/purchase` | **No** | — | "This request" means nothing to a member |
| 409 | `insufficient_coins` | You don't have enough coins for this yet. | `POST /streak/freezes`<br>`POST /themes/{theme}/purchase` | **No** | — | PRD §9.5 rule 7 gives "You need 50 coins. You have 30." The app says it itself before the api is asked |
| 409 | `max_freezes_held` | You already have 2 freezes. | `POST /streak/freezes` | **No** | PRD | — |
| 409 | `phone_in_use` | This mobile number is linked to another account. | `POST /me/phone` | **No** | — | Not what to do |
| 409 | `statement_already_applied` | You have already used this statement. | `POST /statements/{id}/apply` | **No** | — | Not what to do |
| 409 | `theme_not_owned` | Get this theme before you use it. | `PUT /themes/selected` | **No** | — | — |
| 409 | `theme_owned` | You already have this theme. | `POST /themes/{theme}/purchase` | **No** | — | Not what to do |
| 409 | `version_conflict` | Your answers were changed somewhere else. Please check them and save again. | `PUT /profile/financial` | **No** | — | — |
| 410 | `cursor_expired` | Your entries need a full refresh on this phone. | `GET /entries` | **No** | — | — |
| 410 | `otp_expired` | That code has expired. Get a new one. | `POST /auth/otp/verify`<br>`POST /me/phone`<br>`POST /privacy/delete`<br>`POST /privacy/export`<br>`POST /web/privacy/delete` | **No** | auth-sessions, PRD | — |
| 413 | `batch_too_large` | Too many changes in one go. Please send fewer. | `POST /entries` | **No** | — | A member can't choose how many are sent |
| 413 | `statement_too_large` | This file is too big. Upload a PDF under 10 MB. | `POST /statements` | **No** | statement-parser | — |
| 422 | `statement_no_transactions` | We couldn't find any transactions in this statement. | `POST /statements` | **No** | statement-parser | "Transactions": the glossary (§4) says spends. Not what to do |
| 422 | `statement_not_pdf` | Please upload your statement as a PDF. | `POST /statements` | **No** | statement-parser | — |
| 422 | `statement_password_incorrect` | That password didn't work. | `POST /statements` | **No** | statement-parser | — |
| 422 | `statement_password_required` | This PDF has a password. Enter it to continue. | `POST /statements` | **No** | statement-parser | — |
| 422 | `statement_too_short` | Upload at least 3 months. | `POST /statements` | **No** | statement-parser | — |
| 422 | `statement_unreadable` | We couldn't read this PDF. Try downloading it again from your bank. | `POST /statements` | **No** | statement-parser | — |
| 422 | `statement_unsupported_layout` | We can't read this statement's layout yet. You can add your spends by hand. | `POST /statements` | **No** | statement-parser | — |
| 422 | `under_18` | PaisaRoll is for people 18 and over. | `PUT /profile/financial` | **No** | journeys, PRD | — |
| 422 | `withdrawal_exceeds_saved` | You can take out up to what's saved. | `POST /goals/{id}/deposits` | **No** | — | — |
| 423 | `otp_locked` | Too many tries. Try again in {n} minutes. | `POST /auth/otp/send`<br>`POST /auth/otp/verify`<br>`POST /me/phone`<br>`POST /privacy/delete`<br>`POST /privacy/export`<br>`POST /web/privacy/delete`<br>`POST /web/privacy/delete/otp` | Yes | components, auth-sessions, PRD | — |
| 429 | `otp_rate_limited` | Try again tomorrow, or contact support. | `POST /auth/otp/send`<br>`POST /web/privacy/delete/otp` | **No** | auth-sessions, PRD | — |
| 429 | `otp_rate_limited` | You've asked for a few codes already. Try again in {n} minutes. | `POST /auth/otp/send`<br>`POST /web/privacy/delete/otp` | **No** | PRD | — |
| 429 | `otp_resend_too_soon` | Please wait a few seconds before asking for a new code. | `POST /auth/otp/send`<br>`POST /web/privacy/delete/otp` | **No** | — | — |
| 429 | `rate_limited` | Too many requests. Please try again in a little while. | `POST /auth/otp/send`<br>`POST /auth/otp/verify`<br>`POST /auth/refresh`<br>`POST /entries`<br>`POST /metrics/funnel`<br>`POST /statements`<br>`POST /web/privacy/delete`<br>`POST /web/privacy/delete/otp` | **No** | — | — |
| 500 | `internal_error` | Something went wrong on our side. Please try again. | Any route | **Different words** | statement-parser | §9.2 has a line for this: "Something went wrong on our side. Try again in a moment." |
| 503 | `config_unavailable` | Something is being updated. Please try again soon. | `GET /config`<br>`POST /auth/otp/verify`<br>`PUT /consents/{type}` | **No** | — | — |
| 503 | `internal_error` | Something went wrong on our side. Please try again. | Any route, when the database connection is lost | **Different words** | statement-parser | §9.2 has a line for this: "Something went wrong on our side. Try again in a moment." |
| 503 | `otp_send_failed` | We couldn't send the code. Please try again. | `POST /auth/otp/send` | **No** | — | — |
| 503 | `statement_parser_unavailable` | We can't read statements just now. Please try again in a few minutes. | `POST /statements` | **No** | — | Also sent when the parser itself fails or refuses our request |

## Sent to the console

Staff read these, not members. `invalid_request`, `unauthorized`, `not_found` and the two `internal_error` lines above are sent here too, and so is `forbidden`.

| Status | Code | Words | Routes | In copy-style.md? | Also written in | Note |
|---|---|---|---|---|---|---|
| 403 | `forbidden` | You don't have access to this. | Every console route | **No** | — | — |
| 409 | `consent_not_changeable` | These end only when the account is deleted. | `POST /admin/users/{id}/consents/{type}/withdraw` | **No** | — | — |
| 409 | `consent_not_changeable` | This is asked each time the user uploads a statement. | `POST /admin/users/{id}/consents/{type}/withdraw` | **No** | — | — |
| 409 | `consent_not_changeable` | This isn't available yet. | `POST /admin/users/{id}/consents/{type}/withdraw` | **No** | — | Not what to do |
| 409 | `idempotency_key_reused` | This request was already used for something else. Please try again. | `POST /admin/coins/adjust` | **No** | — | "This request" means nothing to a member |
| 409 | `insufficient_coins` | You don't have enough coins for this yet. | `POST /admin/coins/adjust` | **No** | — | PRD §9.5 rule 7 gives "You need 50 coins. You have 30." The app says it itself before the api is asked |
| 409 | `last_admin` | This would leave no active admin. Add another admin first. | `PATCH /admin/staff/{id}` | **No** | — | — |
| 409 | `privacy_request_not_retryable` | Only an export that is past its due time and not ready yet can be retried. | `POST /admin/privacy/requests/{id}/retry` | **No** | — | — |
| 409 | `referral_not_pending` | This referral was already decided. Reload to see it. | `POST /admin/referrals/{id}/decision` | **No** | — | — |
| 409 | `staff_exists` | Someone with this email is already on the staff list. | `POST /admin/staff` | **No** | — | — |
| 409 | `version_conflict` | Someone changed this first. Reload to see the latest. | `POST /admin/content/{key}/publish`<br>`POST /admin/content/{key}/rollback`<br>`PUT /admin/config`<br>`PUT /admin/content/{key}` | **No** | — | — |
| 429 | `rate_limited` | Too many requests. Please try again in a little while. | `POST /admin/users/{id}/reveal` | **No** | — | — |
| 503 | `config_unavailable` | Something is being updated. Please try again soon. | `GET /admin/config`<br>`POST /admin/users/{id}/consents/{type}/withdraw`<br>`PUT /admin/config` | **No** | — | — |

## Owner questions

1. **Which words are right for a server error?** Recommendation: copy-style.md's "Something went wrong on our side. Try again in a moment." in both places, since it was approved first.
2. **And for a wrong code?** Recommendation: keep the api's and the PRD's "That code didn't match. {n} tries left." It tells the member how many are left. Change the example in copy-style.md §2.
3. **Ten or so messages say what happened but not what to do** (see Note). Recommendation: add a next step only where there is one, for example "This mobile number is linked to another account. Use another number." The rest are true dead ends and can stay.
4. **"Transactions" in the parser's line.** Recommendation: "We couldn't find any spends in this statement. Try another month's PDF."
5. **"Cycle" in "Pick a date in this cycle."** Recommendation: "Pick a date since your last salary day."
6. **Should copy-style.md hold the whole list?** Recommendation: link to this page from §9.2 once the words are chosen, so there is one list.
