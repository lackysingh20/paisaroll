# Conformance: notifications

Lane R, 2026-12-23. Base `ws9/batch-9` at `c8ce47a`. Spec: `docs/product/notifications.md` (G-rules, N-codes, §5), conflict log (CL) 60, 64, 80, 95, 106. Code: `apps/api/src/modules/notifications/` (`catalogue.ts`, `rules.ts`, `dispatcher.ts`, `params.ts`, `producers.ts`).

**Test clock.** Integration tests use `FakeClock` (`apps/api/test/support/config.ts`): `h.clock.set(iso)` / `advance(ms)`, with jobs called directly (`scheduleDailyNudges`, `dispatchDue`). End-to-end runs use `TEST_CLOCK_OFFSET_DAYS` (`core/env.ts`, refused with live providers).

**Run.** Every file named below passed on `c8ce47a`: 18 integration files, 138 tests, against a local Postgres 16. CI uses Postgres 17 in Testcontainers.

Status: **covered** · **added** (lane R) · **gap** (differs from the spec) · **open** (owner question).

## Global rules

| Rule | What | Code | Test | Status |
|---|---|---|---|---|
| G1, G2, CL 80 | No rupee amount in push or SMS text; any digits after ₹ are refused | `rules.ts` `hasRupeeAmount`, checked after placeholders are filled (`dispatcher.ts` `buildPush`) | `test/unit/notification-rules.test.ts`; `bill-reminders.test.ts` (`amount_in_text`); `test/unit/notifications.conformance.test.ts` | **gap fixed**: "₹  5000" (two spaces or no-break spaces) and "INR  5000" were let through; the check now allows any white space |
| §5 #6 | Every push in the catalogue is free of amounts | `catalogue.ts` `PUSH_COPY` | `notifications.conformance.test.ts` reads every variant, title and alternate | added |
| G3 | Quiet hours: pushes are held to 8 am | `rules.ts` `inQuietHours` | `notification-rules.test.ts`; `notifications-dispatch.test.ts` | covered |
| G4, §1.2 | Daily cap and rank; losers drop or defer | `rules.ts` `decide` | `notification-rules.test.ts`; `notifications-dispatch.test.ts` | covered |
| G5 | No nudge once the user has acted | `params.ts` send-time checks | `pushes.test.ts` (N12 after an entry) | covered, except N14: see question 2 |
| G6 | Never the same variant twice in a row | `rules.ts` `variantFor` (rotation by send count); `dispatcher.ts` skips a variant it can't fill | — | **gap**: see bug 1 |
| G9 | In-app first | Only goal deposits (CL 95, 5-minute rule). The server has no foreground signal for other kinds | `background-deposits.test.ts` | open: question 3 |
| G11 (Proposed) | Ignored-reminder backoff | not built | — | open (Proposed, awaits sign-off) |
| CL 60 | Nudges every 15 min, dispatch every 5 min, IST | `infra/terraform/envs/*/main.tf`; `producers.ts` 15-min slots | `notifications-job.test.ts` | covered |
| CL 64 | Nothing promotional is sent | No marketing kind in the catalogue; unknown kinds fail `unknown_kind` | `notifications-dispatch.test.ts` | covered |

## N-codes

| N | Trigger | Code | Test | Status |
|---|---|---|---|---|
| N01/N06 | OTP SMS | `auth/otp-sender.ts` | `otp` tests | covered (template text lives in DLT, not the repo) |
| N02 | OTP fallback after 2 sends | `otp-sender.ts`, `auth/policy.ts` | `otp` tests | covered |
| N03 | New phone signed in | `devices/device-service.ts` | `new-phone-push.test.ts` | covered |
| N04 | Export ready | `privacy/export-ready-notice.ts` | `export-ready-notice.test.ts` | covered |
| N05 | Deletion notice (SMS) | `privacy/deletion-notice.ts` | `deletion-notice*.test.ts` | covered (SMS text in DLT, not in the repo) |
| N07/N08 | Bill due soon / today, 10:00 | `bills/bill-reminders.ts` | `bill-reminders.test.ts` | covered |
| N09/N10 + N11 merge | Salary day, 9 am, one push (§3) | `producers.ts`, `params.ts` | `pushes.test.ts`, `salary-day-push-kind.test.ts` | covered |
| N11 alone | Monthly read without salary day | not built (no rank in §1.2) | — | open (known, `catalogue.ts`) |
| N12 | Daily reminder at the user's slot | `producers.ts` | `pushes.test.ts`, `notification-prefs.test.ts` | covered; G6 bug 1 |
| N13 | Freeze used | `producers.ts` | `pushes.test.ts` | covered |
| N14 | Weekly check-in, Sunday 7 pm | `producers.ts` (skips `first`) | `pushes.test.ts` ("not the first one") | open: question 2 |
| N15 | Goal milestone, background deposits only (CL 95) | `producers.ts`; `goals/service.ts` | `background-pushes.test.ts`, `background-deposits.test.ts` | covered |
| N16 | Money type ready, 7 pm next day | `producers.ts` | `pushes.test.ts` | covered; question 4 |
| N17 | Monthly-read reminder | `producers.ts`, `params.ts` | `pushes.test.ts` | covered |
| N18 | Friend joined | `producers.ts` (run by the dispatcher) | `referral-pushes.test.ts` | covered |
| N19 | Referral coins | `referrals/service.ts` | `referral-pushes.test.ts` | covered |
| N20 | Level rise after a background deposit | `producers.ts` | `background-pushes.test.ts` | covered |

## Bugs

1. **N12 repeats a variant (G6).** `variantFor(sent % 4)` starts at the turn's variant; when it can't be filled (v3 needs a streak of 2 or more), `buildPush` moves on to the next. A user under a 2-day streak with 2 earlier sends gets v4. On the next day `sent` is 3, so v4 is sent again, twice in a row. The send that was actually made isn't stored anywhere (`notifications` has no variant column; it goes only to the log), so a correct "least recently used" choice needs a column in `packages/db`, which the orchestrator owns. **Proposal:** add `notifications.variant text null`, set in `markSent`, and pick the least recently used variant that can be filled. Held for the orchestrator (question 1).
2. **CL 80 white space (fixed on `ws6/conf-notifications`).** See G1/G2 above.

## Owner questions

1. **G6 storage.** Recommendation: approve a nullable `variant` column on `notifications` (orchestrator change to `packages/db`). Then WS6 picks the least recently used variant that can be filled, and a test covers 5 days of N12.
2. **N14 first check-in.** The spec row says the first check-in gets a push ("first one: next allowed slot after the streak is reached"). The api makes the first check-in when the app calls `GET /checkins/current`, so the user is already in the app, and the push is skipped (pinned by `pushes.test.ts`). Recommendation: keep the code (G9 in-app first) and change the N14 row to "first one: in the app only".
3. **G9 for other kinds.** The server can't tell whether the app is open, so N13, N16, N18 and N19 can arrive while the user is in the app. Recommendation: accept this for V1 and note it in G9.
4. **N16 deferral slot.** When N16 loses on the cap it defers to 8 am, not back to 7 pm. Recommendation: defer to the next 7 pm, as written.
5. **"Bike 80000".** G2 says "no rupee amounts at all". A goal or bill name with digits but no ₹/Rs/INR passes the check. Recommendation: keep it as is (the check can't tell amounts from other numbers) and say so in G2.

## Batch 3 (2026-12-23 evening): timing, quiet hours, caps, opt-outs, push vs in-app

Base `ws9/batch-9` at `c3476b0`. Extra sources: `prd-v1.md` §10.4 (P-Reminders), §12 (push), §14 rule 4 (in-app first); `docs/compliance/consents.md` §2 (`reminders`).

| Spec | Rule | Code | Test | Status |
|---|---|---|---|---|
| PRD §10.4 | The master switch is the `reminders` consent; withdrawing it stops class N at once | `rules.ts` `decide` (`no_consent`); `store.ts` reads the latest consent per type (`currentConsents`) | `notifications-dispatch.test.ts` "a withdrawn reminders consent stops class N" (grant, then withdraw) | added |
| PRD §10.4, notifications §1.1 | Class T (login, security, privacy) is never a preference and needs no consent | `catalogue.ts` (`switch: null`), `rules.ts` | same test: N04 still goes out with every switch off and the consent withdrawn | added |
| PRD §10.4 | Group switches (daily, salary day, check-in, goals and levels, coins and invites, bills) | `rules.ts` (`switched_off`) | `notifications-dispatch.test.ts` "skips class N without the reminders consent, and switched-off kinds" | covered |
| PRD §10.4, AC 6 | Daily reminder 08:00–21:45 IST in 15-minute steps; 22:00–07:59 can't be chosen | contract `NotificationPrefs.dailyTime` | `notification-prefs.test.ts` "refuses a time outside 08:00–21:45" | covered |
| CL 60 | The nudge runs every 15 minutes for the users whose time is in that slot | `producers.ts` | `pushes.test.ts`, `notifications-job.test.ts` | covered |
| G3, §1.1 | Quiet hours hold every push to 8 am, OTP aside | `rules.ts` `inQuietHours` | `notifications-dispatch.test.ts` "holds a push due at 23:59 … sends it once at 8 am" | covered; N03 exemption is Proposed and not built |
| G4 | At most 2 class N a day; class T doesn't count; counted per IST day | `rules.ts` `decide` | `notifications-dispatch.test.ts` cap tests | covered |
| retention.md §7.2 | While deletion waits, nothing but N05 is sent | `rules.ts` | `notifications-dispatch.test.ts` "skips everything but N05 while the deletion waits" | covered |
| PRD §14 r4, G9 | In-app first | Goal deposits only (CL 95) | — | open (batch 1 question N3) |
| consents.md §2 vs notifications §1.1, G13 | Do bill reminders (N07/N08) stop when `reminders` is withdrawn? | N07/N08 are class T: only the `bills` switch stops them | — | **open: conflict** (question B3-N1) |

### Owner questions (batch 3)

B3-N1. **Bill reminders and the `reminders` consent.** `consents.md` §2 lists "bill reminders" among the pushes the `reminders` consent covers ("Reminder pushes stop at once"). `notifications.md` makes N07/N08 class T and G13 says class T doesn't need the consent, and the code follows that. So a user who withdraws reminders still gets bill reminders until they also turn off "Bill reminders". Recommendation: follow `consents.md`, the notice the user agreed to, and stop N07/N08 on withdrawal; keep them class T for quiet hours and the cap.

## Lane H, day six (2026-12-27): every decision and every word

Base `ws9/batch-9` at `46ba7a96`. For every kind the dispatcher knows:

| What | Checked against | Test |
|---|---|---|
| Class, rank, what a losing message does, its switch | notifications §1.1–§1.3, read from the document | `apps/api/test/unit/notification-table.test.ts` |
| Quiet hours, consent, the 2-a-day cap | G3, G13, G4 | the same file, for each kind |
| Trigger and time | §2, §3 | `pushes.test.ts`, `bill-reminders.test.ts`, `background-pushes.test.ts`, `referral-pushes.test.ts`, `new-phone-push.test.ts` |
| Words and deep links | §2, §3, read from the document | `apps/api/test/unit/notification-words.test.ts` (added) |
| No shame, false urgency or comparisons | copy-style §6 | `e2e/sweeps/copy-words.mjs`, which reads `catalogue.ts` |

Nothing differs that isn't already with the owner. One gap: **N14 is dropped once the check-in is finished, not once it is opened** (G5). The api doesn't store that a check-in was opened, so this needs a column. It matters only for an N14 the cap moved to the next day. Recommendation: leave it.
