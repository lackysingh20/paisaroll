# Owner decisions, 2026-12-24

Approved in full by the owner on 2026-12-24 ("approve all"), conflict-log row 107. Each item states the approved decision.

Notes:
- A0 is done: ws9/batch-8 was pushed to main at 0d497b6.
- L6 refers to item F2 of lane B's PRD-gap list (badges on share cards), not to F2 (B17) in section F here, which is also approved.
- I1 is not a legal sign-off. Counsel still confirms the retention periods before launch.
- Items that need the owner to supply something (H "Accounts", M2, M3, M5, M7) are approved as recommended and wait for those inputs.

## A. Push to main
- **A0.** Push ws9/batch-8 (0d497b6) to main?
  - Android 77/77, and every iPhone journey passed (the 9 failures were screenshots, from one test-script fault).
  - All checks are green.

## B. Earlier items
- **B1.** Q5 deposit milestone: show it in the app only if the deposit synced within 5 minutes of being recorded. Later ones are announced by push.
- **B2.** Accept the test updates for Q4 (first-month wording) and Q18 (bucket in the See entries link).
- **B3.** Past months in See entries: fix the mismatch with a small API addition, so the server says which categories were in each bucket that month.

## C. Builder: product gaps (PRD v1)
1. **Offline banner:** one line at the top of the four tabs, "You're offline. Showing what was saved."
2. **Provisional chip with several unknowns:** it opens the first unknown in quiz order.
3. **Invite code field:** stays on the consent screen. Fix the PRD line.
4. **Money-type reveal:** shown the first time Insights opens after it unlocks.
5. **Past reads:** a "Past months" row opens the month picker.
6. **A Grade badge:** awarded only at month close.
7. **Badges on You:** not in V1 (YO2 wasn't approved).
8. **Coin history "Pending":** held referrals only.
9. **Entry list:** no category or bucket picker in V1. Add an Investment chip.
10. **"Subscriptions" in statements:** dropped for V1. They're offered as bills.
11. **Card-bill question:** asked only when the bill's name has "card" or "credit".
12. **Rooted-phone warning:** Android only, from Play Integrity (needs C13).
13. **Device attestation (Play Integrity / App Attest):** approve a design note now. Referrals stay held for manual review until it's built and your Google and Apple accounts exist.
14. **Voice mic:** design note for the speech library first, then on-device Android en-IN only.
15. **Certificate pinning:** approve lane S's design note (docs/adr-cert-pinning), release builds only, with a backup pin.

## D. Lane M: statement parser
1. PDF only for V1, no CSV.
2. Files with damaged last pages: decide once real statements arrive.
3. Blank pages stay "unreadable" for now.
4. Rotated pages stay "unsupported layout" for V1.
5. Hard-to-categorise merchants:
   - Swiggy's company → Eating out;
   - Zomato and Blinkit's company → Check category, unless the brand is named;
   - Amazon Fresh and JioMart → Food;
   - Reliance Retail → Check category;
   - Ola Electric → Shopping;
   - Google Play → Fun;
   - wallet top-ups don't count as spends;
   - restaurant or hotel words beat meal words.
6. **Insurer names (product rule 6):** a user's own payee, such as "LIC", stays as named. We never add insurer names to our lists.

## E. Lane D: docs vs code
### Wording
1. **OTP button:** keep "Send code".
2. **Send limit:** use the PRD's "You've asked for a few codes already. Try again in {n} minutes." and "Try again tomorrow."
3. **Help hours:** "9 am – 9 pm" everywhere. Two tests change with it.
4. **Reminder times in the consent text:** change only at legal review.
5. **"budget" in the reveal:** becomes "plan".
6. **"Wrap themes":** becomes "Themes for your month".
7. **Sentence case:** "Home & bills".
8. **Three share-card lines that praise spending** (e.g. "Salary day is treat day."): replace with neutral facts.
9. **"2 of 5" ban:** limit it to progress toward a level. "Step 2 of 5" is fine.
10. Drop the unused "Monthly Roll (surprise buffer)" rule.
11. Update four PRD quotes to the code's wording; the meaning is the same.
12. One name-error text, once CL 69 is confirmed.
13. Use "Get the code on WhatsApp".
14. **P-HowCalc and P-Plan entry points:** fix the docs to match the code. Add a "Your plan" row on You: **no** for V1 (recommended).
15. **P-Plus and P-PlusActive:** documented as "not built in the app".
16. **Rooted-phone warning:** same as C12.

### Design docs (direction-ac.md)
17. **`overline` token:** the doc says caption in upper case. No new token.
18. **Streak strip:** circles, as built. The doc's "square" is corrected.
19. **Home heading:** "You are {identity}", as built.
20. **Keypad amount size:** `amountL`, as built.
21. **ConfirmSheet:** document as built, and list its unbuilt states.
22. **CoinPill offline and loading states, and the Disclaimer link:** check them, then mark any missing as not built.

### Analytics
23–26. Make events.md match the code:
   - entry is null on the first screen;
   - text_parsed fires once per visit;
   - add the band values the code already uses;
   - was_offline_hours bands: lt_1, 1_5, 6_23, 24_plus.

27. **Server events and the aggregate tables:** scheduled for WS2/WS6, with a design note.
28. The events generator emits exact value types.

### QA and legal (report only)
29. Keep the "built on batch-9, not on main" notes until the merge.
30. MASVS ratings: WS9 decides.
31. Show the best streak (a WS8 fix).

32–37. Data-map and store-form differences, for your legal review:
   - PostHog receives more properties than listed;
   - PostHog's queue is stored unencrypted;
   - Sentry sends no performance data;
   - Sentry starts before sign-in;
   - no push token is collected yet;
   - four tables are missing from the data map.

   Recommendation: fix the docs to match the facts. Change no legal position without counsel.

38. **Account deletion doesn't delete PostHog data:** WS2 builds this before any build turns PostHog on.

## F. Builder, new questions
- **F1 (B16).** Open P-Plan from Insights, You and Home's "See plan", as screens.md lists, with the exit to P-Bucket.
- **F2 (B17).** Mark a pre-filled quiz field with a small grey caption under it, removed once the user edits that field.
- **F3 (B18).** Show the next milestone on the share card as the next level's name, e.g. "Next: The Strategist". This is built and marked PROPOSED.
- **F4 (B19).** Add Share buttons on the monthly read and level-up screens, as screens.md lists.

## G. Lane R: rules conformance (batch 1)

### Engine
- **G1.** Hide the "premium" field until some insurance cover is Yes, as paisaroll.com does. Today a premium typed there is silently ignored.
- **G2.** The api applies the same premium rule when it recomputes old saved answers. The engine stays bit-for-bit identical to the site's engine.

### No-score rule
- **G3.** Keep reveal reasons such as "Your emergency fund is below 3 months' salary." These are plan targets, not the hidden score.

### Notifications
- **G4.** Approve a nullable `notifications.variant` column (a database change). It lets N12 never repeat the same message variant twice in a row.
- **G5.** N14, the first check-in, appears in the app only, with no push.
- **G6.** Accept that "in-app first" can't hold for N13, N16, N18 and N19 in V1, because the server can't see whether the app is open.
- **G7.** A deferred N16 is sent at the next 7 pm.
- **G8.** Allow numbers without ₹ in bill or goal names in push (e.g. "Bike 80000").

### Offline sync
- **G9.** The api rejects only the one bad event in a batch, not the whole batch. One existing api test's expectation changes with it.
- **G10.** Re-pushed lost entries keep their entry id but get a new event id. Fix the doc.
- **G11.** Q5 versus row 95: the in-app milestone applies within 5 minutes, and the push after that. Same as B1.
- **G12.** The category dictionary also lists plurals, e.g. snack and snacks, medicine and medicines. Matching is whole-word, so a plural misses today.

## H. Lane W: admin console and infra
- **H1.** No admin page listing every config version in V1. Each setting's "Change history" already meets the PRD, and there's no design for a list.
- **H2.** Admin rate limit: only on revealing personal data, 30 an hour per staff member (proposed).
- **H3 (infra, needs a WS4 change; nothing applied until GCP exists).**
  - Give the admin api the exports bucket setting.
  - Let it create and delete files in that bucket.
  - Fix an existing gap: the hourly jobs can't delete expired or erased export files today. Use a narrow custom role (create and delete only, no read).
  - Optionally keep the admin api's CPU on after a response.

  **Recommendation:** WS4 writes these Terraform changes now, ready to apply when GCP exists.
- **H4.** An "inactive device" for the 90-day retention rule means one that was switched off, as built. A signed-in phone that hasn't been seen may still come back.
- **Accounts you'll need to supply later (no decision needed now):**
  - MSG91: the auth key, the DLT OTP template ID, the SMS app hash and the N05 template ID.
  - Sentry: the DSN. The server doesn't send to Sentry yet; that needs a design note.

## I. For your legal review (added to the release gates)
- **I1.** The code now deletes records automatically after these retention periods, all **Proposed** in retention.md §3.1, which says counsel signs them off before launch:
  - audit log: after 3 years;
  - a deleted account's consents: 3 years after deletion;
  - deletion requests: after 3 years;
  - export requests: after 1 year;
  - devices and webhook events: after 90 days;
  - staff accounts: 3 years after they were switched off.

  There's no real data yet, so nothing has been deleted. Counsel confirms or changes these before launch.

## J. Lane R, batch 2 (no bugs found in cycles, streaks or coins)
- **J1.** Accept matching of two-word category words such as "school fees". It also allows "light bill" and "eat out" later.
- **J2.** "pg": rent for typed entries. On statements, "PG" right after a known gateway name (Razorpay, PayU, Cashfree, CCAvenue, BillDesk) means the gateway and is ignored, so the rest of the line decides; a gateway line on its own reads "Check category". Plain "<name> PG" stays rent (lane M's M-Q7).
- **J3.** ~~Drop the "proposed" label on the late window~~ Done (docs/engine-late-window, merged into batch-9). The new label only repeats your rows 63 and 83. Say if you want it undone.
- **J4.** Marking a bill paid counts toward the streak for that day. Statement imports don't.
- **J5.** Keep admin approval (A-07) of a referral payout when the device check failed, admin only and audited, as the one exception in §12.5.
- **J6.** Show held referral coins and unsynced offline coins as two separate pending numbers, since a held referral can still be refused.
- **J7.** The family words (bhai, maa, didi, papa, behen, ghar, kids) and "food" count for typed entries only, not bank statements. On statements they hit names like "RAMESH BHAI PATEL" or "MAA TARA STORES", and "food" would catch restaurant names. This adds a small "not for statements" flag in the dictionary. The other 87 missing words are added now; none breaks anything in lane M's test corpus.

## K. Sign-in copy and the add bar (builder, OQ-B20–B23)
- **K1.** The phone-number button stays "Send code" and is always enabled; invalid numbers show an error. The PRD is updated to match.
- **K2.** The OTP limit message uses the PRD wording: "You've asked for a few codes already. Try again in {n} minutes." At the daily limit it says "Try again tomorrow, or contact support" instead of "Try again in 600 minutes".
- **K3.** The name screen button changes from "Save" to "Continue" (PRD §5.5).
- **K4.** The add bar stays hidden until tracking is set up. The new Set up card covers that.
- **K5.** ~~Offline message waits for a new library.~~ No longer needed: the connectivity library is already in the app and covered by its design note (0307), so the builder goes ahead with it as the PRD specifies.
- **H5.** Staff who were switched off before this change get today as their leaving date, since the real one isn't recorded. Their 3-year deletion clock starts from now. There's no live data yet, so this affects no one today.

## L. A test change for the day-1 money card
- **L1.** On the first day of tracking, the money card now shows Salary · Next salary · Spent (PRD §6.2), not "Lifestyle left". One existing phone test taps "Lifestyle left" on a day-1 account, so it would fail. I recommend moving that tap into the later test phase, which runs on an account with a few days behind it. Then both versions of the card are tested. Until you say yes, this screen stays out of batch-9.
- **L2.** Per PRD §3.2, buttons that need internet are disabled offline with "Needs internet" shown up front. An existing phone test (J15, offline save) asserts the Save button stays enabled offline. I recommend following the PRD and updating that test to check the line and the disabled button.
- **L3.** The PRD says a past cycle opens Spends "read-only" but doesn't say what that looks like. I recommend:
  - the title is the cycle's dates;
  - Spent and Income for that cycle;
  - the entries list, read-only, with no add bar;
  - that cycle's Insights;
  - no balance card, since balance is live-only.

  This is a new layout, so it needs your OK, or a design from docs/design.
- **L4.** Adding "coffee" as a Food word (categories.md §9.1) changes one existing test. "2 coffee 300" was expected to be "other" only because coffee wasn't a word yet; with coffee added it is "food". The test is about which number is the amount, and that stays as it is. I recommend changing the expected category to "food". The other 86 words go in now without coffee.
- **L5.** The goal tip opens the goal editor with its suggested date in words, and nothing pre-selected. The PRD wants a proposed date to confirm, but the editor only offers 3, 6 or 12 months.
- **L6.** Drop F2 (badges on share cards). Row 67 says no badges on share cards.
- **L7.** The batch-9 Android test run passed 91 of 92. The one failure is a test, not the app. Lane A's accessibility fix makes screen readers read the badge sheet's title and its "Earned" date separately. One badge test still looks for the old combined label. I recommend changing that test to check the title and the date separately inside the sheet; that's just as strict. Until then that test keeps failing, and the iPhone run likely hits it too.

## M. From your four lanes' reports (S, A, E, P), recommendation first

Security (lane S):
- **M1.** Pinning: accept ADR 0314, which pins both of Google's certificate authorities. This is the same item as C15.
- **M2.** DNS (Q7): put CAA records on api. and admin. only, not on the main domain. You also need to say who hosts paisaroll.com's DNS.
- **M3.** Sentry: create the project in the EU region, with IP storage off and server-side scrubbing on, and send the DSN.
- **M4.** Sentry install ID: keep it on sessions, because the crash-free KPI needs it, but remove it from native crash reports. Removing it changes two existing tests.
- **M5.** Consent notice: provide the company's legal name and the Grievance Officer, and have counsel review the wording before the first beta sign-up.
- **M6.** Re-consent after a major notice change: use P-Consent with a short "What's changed" list on top.
- **M7.** Store builds: provide an Expo token and eas.json before the release candidate.
- **M8.** iOS store builds drop local networking.
- **M9.** The iOS app switcher hides the code screens (PQ-16).

Accessibility (lane A):
- **M10.** Let the tests change so dates and amounts are read in full ("31 December", "fifteen thousand rupees").
- **M11.** At large text, the day map opens as a list, as the spec says. This changes existing tests and flows.
- **M12.** Passed MoneyRings are drawn at 100%, not 70%. At 70% they fail 3:1 contrast in the light theme.
- **M13.** The focus ring on hero cards uses accent.onInverse.
- **M14.** Declare the undeclared colour pairs, so CI checks them.
- **M15.** Badges stay two to a row at large text.
- **M16.** Toasts wait while touched, and story cards never advance by themselves.
- **M17.** The monthly read puts Close first in its reading order.
- **M18.** Ladder rows stay tappable; fix components.md §19 to match.
- **M19.** The consent hint moves above Continue and names the three required ticks.
- **M20.** Add "Try again" to the load errors on goal detail and You.

Phone tests (lane E):
- **M21.** Build "Keep my account" before launch (T6). Today, someone who signs back in during the 30-day wait gets errors.
- **M22.** When a deposit raises the level and hits a milestone, show the milestone first, then the level-up (T7). Lane B has built this as D3.
- **M23.** The Provisional chip is a button (T8). Lane B has built this as A2.
- **M24.** Raise the iOS test-run time limit from 210 to 240 minutes.

Performance (lane P):
- **M25.** Keep today's code limit (10 sends a day from one device, to any numbers) and correct auth-sessions.md.
- **M26.** Leave Sentry's web replay and feedback code out of the app, which saves about 150 KB.

Already done or settled: lane E's Q4 and Q18 test changes (B2) and the past-months fix (B3) are in section B.
