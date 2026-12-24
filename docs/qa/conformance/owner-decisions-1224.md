# Conformance: owner decisions of 2026-12-24 (conflict-log 107) in lane R's areas

Lane R, night of 2026-12-23/24. Source: `docs/business/owner-decisions-2026-12-24.md` (sections G, J, L), the orchestrator's technical approvals (I1, P5, G5 goals), and lane D's two items. Each item is on its own branch off `ws9/batch-9`, red first, except L4 and J7, which share `categories.json` and one branch.

| Item | Decision | Branch · head | Test | State |
|---|---|---|---|---|
| G1 | Hide the quiz premium field until some cover is Yes | `ws8/conf-premium-field` · `c5789ab` | app `quiz/premium-field.test.tsx` | Merged |
| G2 | The api applies the premium rule on recompute; the engine stays identical to the site's | `ws6/conf-premium-api` · `8554ce2` | api `assessment.test.ts` "a premium counts only when some cover is Yes" | Merged |
| G3 | Keep the reveal reasons | — | — | No change |
| G4 | `notifications.variant` (migration 0006); N12 never repeats a variant | `ws6/conf-n12-variant` · `903e118` | api `pushes.test.ts` "never sends the same N12 variant twice in a row" | Built on `ws6/conf-n12-variant` (with migration 0006), **not gated or pushed** at the 07:00 stop |
| G5 | N14's first check-in in the app only | `ws6/conf-docs-1224` | — (code already; `pushes.test.ts` "not the first one") | Doc |
| G6 | In-app first holds for deposits only in V1 | `ws6/conf-docs-1224` | — | Doc |
| G7 | A deferred N16 goes out at the next 7 pm | `ws6/conf-n16-evening` · `668ad7b` | api `notification-rules.test.ts` "defers a capped N16 to the next day at 7 pm" | Merged |
| G8 | Numbers without ₹ in typed names are allowed | `ws6/conf-docs-1224` | — | Doc |
| G9 | Reject only the bad event in a batch | `ws6/conf-batch-reject` · `a5c86b1` | api `sync.test.ts` (scenario 18; the approved expectation change) | Pushed (gate passed; pushed after the stop) |
| G10 | Re-pushed entries keep their id, new event id | already in `offline-sync.md` §13 | — | Doc (done earlier) |
| B1 / G11 | In-app milestone within 5 minutes, push after | `ws6/conf-docs-1224` (N15 row) | app `deposits.test.ts` "sent at 4:59 and answered at 5:01" (batch 1) | Doc |
| G12 | Plurals in the dictionary | — | — | Built on `ws1/conf-plurals` · `12afae4` (58 plurals, screened against lane M's corpus), **not gated or pushed** at the stop |
| J4 | Marking a bill paid counts toward the streak | `ws6/conf-markpaid-streak` · `2dec717` | api `streaks.test.ts` "marking a bill paid logs the day for the streak" | Merged |
| J5 | A-07 is the one exception in §12.5 | `ws6/conf-docs-1224` | — | Doc |
| J6 | Two separate pending numbers in the app | — | — | **Held**: wording is with the owner (N24) |
| J7 | Typed-only words (bhai, maa, papa, behen, ghar, kids, food) | `ws1/conf-dictionary-1224` · `9dd30da` | engine `categories.test.ts` J7 | Merged; "didi" approved under J7 at 04:45, **not yet added** (stopped at 07:00) |
| L4 | "coffee" is Food; `parser.test.ts` "2 coffee 300" → food | `ws1/conf-dictionary-1224` · `9dd30da` | engine `categories.test.ts` L4, `parser.test.ts` | Merged with lane M's `ws5/dictionary-1224` |
| I1 (technical) | `tilesLocked` in the summary; "Add a few more spends" only then | `ws6/conf-tiles-locked` · `6c0004e` | api `insights-summary.test.ts`; app `insights.test.tsx` | Pushed; **held by the integrator**: lane B's newer `past-cycle.test.tsx` fixture needs `tilesLocked` (merge batch-9 in, add the field) |
| P5 (technical) | Block SMS, contacts and photo permissions in `app.json` | `ws8/conf-permissions` · `7130751` | app `core/permissions.test.ts` | Merged |
| G5 goals (technical) | The api refuses a past goal target date | `ws6/conf-goal-date` · `d87f316` | api `goals.test.ts` | Merged |
| Lane D 1 | A re-pushed entry keeps its saved time | `ws8/conf-resync-time` · `0994bee` | app `sync.test.ts` "a re-pushed entry keeps the time it was first saved" | Merged; server side with the owner (N25) |
| Lane D 2 | `LATE_ENTRY_DAYS` comment no longer says PROPOSED | `ws1/conf-dictionary-1224` | — | Merged |

## Questions raised by this work

1. **"didi" (J7).** `parser.test.ts` expects "gift didi" to be Other (categories.md: gift → Other, so the user checks it). Adding "didi" makes it Family. Recommendation: add "didi" and change that expectation to Family; a gift to didi is family spending, and the user can still change it.
2. **J6 wording.** Two pending numbers need copy and a layout for the Home coin pill and P-Rewards. Recommendation: P-Rewards shows "+N on hold" (held referral coins) and "+N syncing" (offline); the Home pill keeps one number (the sum) with an accessibility label naming both.
3. **Lane D 1 and the 48-hour rule.** The app now re-pushes an entry with its original saved time, but engine-spec §12.2 rule 2 dates an entry that arrives more than 48 hours after its save by the day the server receives it. So after a restore, an old entry still counts for today's streak on the server. Recommendation: the server ignores re-pushes after a resync for the streak (for example, an entry whose `occurredAt` is older than its cycle's start never logs a day).

## Not finished at the 07:00 IST stop

Built and committed locally, not gated or pushed: `ws6/conf-n12-variant` (G4, `903e118`), `ws1/conf-plurals` (G12, `12afae4`), `ws6/conf-goal-takeout` (a goals gap test, `f6b0a3c`). To do: "didi" under J7 (approved), and the `tilesLocked` fixture in lane B's `past-cycle.test.tsx` for `ws6/conf-tiles-locked`.
