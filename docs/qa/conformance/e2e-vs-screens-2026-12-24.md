# Day-five e2e flows against screens.md

_Lane B, 2026-12-24. This is a read of 30 Maestro flows on `ws9/batch-9` (2bd02cf8) against `docs/product/screens.md`. It lists every check (`assertVisible`, `assertNotVisible`, `assertTrue`, `extendedWaitUntil`, or `scrollUntilVisible` used as a check) that asserts something screens.md doesn't say. testIDs alone are not findings. It reports findings only and changes nothing._

Classes:

- **PRD**: screens.md is silent, and the PRD or the conflict log covers it (cited).
- **STR**: screens.md is silent, and only the app's strings (`apps/mobile/src/features/*/strings`) hold it.
- **CON**: contradicts screens.md.

**Counts:** PRD 24 · STR 37 · CON 6 · total 67.

## 1. Contradictions (CON)

| # | Flow | Screen | Asserted | screens.md | Note |
|---|---|---|---|---|---|
| 1 | `screen-states/08-offline-forms.yaml:42` | P-GoalEdit | Save taps while offline, then "You're offline. Connect to the internet to save your goal." | Legend O: "actions that need the server are disabled with a reason"; P-GoalEdit "O (blocked: goals need internet to create)" | PRD §3.2 and l.763 also say disabled. Not in the test plan's mismatch table |
| 2 | `screen-states/08-offline-forms.yaml:80` | P-BillEdit | Save taps while offline, then "You're offline. Connect to the internet to save this bill." | O (blocked) plus the legend's "disabled" | Not in the test plan's mismatch table |
| 3 | `screen-states/04-insights.yaml:83` | P-CategoryMap | An error after Save offline ("…Connect to the internet to move categories.") | O (blocked) plus "disabled with a reason" | PRD §3.2 and owner decision L2 say disabled. The test plan notes it |
| 4 | `screen-states/05-you.yaml:82` | P-ProfileEdit | An error after Save offline | O (blocked) plus "disabled" | The test plan notes it |
| 5 | `screen-states/05-you.yaml:113` | P-Delete | An error after Send code offline | O (blocked) | The test plan notes it |
| 6 | `j12-offline/04-delete-waiting.yaml:62` | P-Entry | Delete brings up the Undo toast (`toast-action`), with no confirm sheet | "Delete (ConfirmSheet)" | PRD §6.8 (l.577) and conflict-log 98 (Q33) agree with the flow, so screens.md is the stale side |

In items 1–5 the docs agree with each other (the button should be disabled), and the flows assert the app's behaviour, not the docs'.

## 2. Findings by flow

### screen-states/01-goals.yaml
- :38 — "You're offline. Showing what we had saved." — P-Goals — screens.md has only the tab banner, "…Showing what was saved." — STR (goals `offlineList`)
- :49 — New goal disabled with "Needs internet" — P-Goals — screens.md: "O", no wording — PRD (§3.2; l.763)
- :73 — "Needs internet" by Take money out — P-GoalDetail — screens.md: P-Deposit "taking money out is blocked", no wording — PRD (§3.2, l.763)

### screen-states/02-spends.yaml
- :60 — "You're offline. Showing what we had saved." — P-Bills — screens.md: "O", no wording — STR (bills `offlineList`)
- :63 — "Needs internet" — P-Bills — screens.md: "O", nothing about blocked actions — PRD (§3.2)
- :70 — "You're offline. Connect to the internet to see past cycles." — P-CyclePicker — screens.md lists states "L, E (first cycle)" only, with no offline state — STR (spends `cycles.offline`)

### screen-states/03-rewards.yaml
- :53, :77, :91, :105 — "You're offline. Showing what we had saved." — P-Rewards, P-Themes, P-CoinHistory, P-Referral — screens.md: "O (cached…)", no wording — STR (rewards `offlineList`), 4 findings
- :66, :80 — "Needs internet" — P-Rewards, P-Themes — screens.md: "buying disabled", no wording — PRD (§3.2), 2 findings

### screen-states/04-insights.yaml
- :44 — "…Showing what we had saved." — P-Insights — screens.md has only the tab banner wording — STR (insights `offlineCached`)
- :55 — the same line — P-DayMap — screens.md: "O", no wording — STR
- :83 — CON, §1 item 3

### screen-states/05-you.yaml
- :48 — "You're offline. Showing what we had saved. Needs internet" — P-Privacy — screens.md: "O (consent changes blocked…)", no wording — STR (you `offlineSaved`; the "Needs internet" part is PRD §3.2)
- :82 — CON, §1 item 4
- :90 — an error with Retry ("Try again") when opened offline — P-Export — screens.md: "O (blocked)", which doesn't describe this — STR
- :113 — CON, §1 item 5

### screen-states/06-empty-money.yaml
- :23 — "Add what you spent today. Log for 7 days in a row to earn 20 coins." — P-Spends — screens.md: "E (no spends yet)" — PRD (§6.6 row 6, l.561)
- :34 — "No spends here this cycle." — P-EntryList — screens.md: "E (no entries for the filter)" — STR
- :43 — "Your first cycle is still going." — P-CyclePicker — screens.md: "E (first cycle)" — STR
- :54 — "No bills yet" — P-Bills — screens.md: "E (no bills)" — STR (PROPOSED in strings)

### screen-states/07-empty-insights.yaml
- :22 — "Your money type unlocks after 10 spends" — P-Insights — screens.md: nothing — PRD (§8.2 row 4, l.804)
- :25 — "Add a few more spends to unlock your insights" — P-Insights — screens.md: "E (too little data)" — PRD (§8.2, l.811/880)
- :37 — "Your money type unlocks after 10 spends" — P-MoneyType — screens.md: "locked (not enough data)" — PRD (l.804, which is worded for the Insights card)
- :59 — "Your days will fill in as you log spends." — P-DayMap — screens.md: "E" — STR (PROPOSED)

### screen-states/08-offline-forms.yaml
- :42, :80 — CON, §1 items 1 and 2. The asserted wording is in app strings only.

### screen-states/09-offline-deposit.yaml
- :49 — toast "Saved. Waiting to sync" — P-Deposit — screens.md: "Save → back with Toast", "a deposit waits to sync", no wording — STR (goals `savedOffline`)
- :68 — a pending-deposit line (`queued-deposit`), which clears after sync — P-GoalDetail — screens.md states: L, O, achieved, with no pending deposit — STR (goals `queued.line`, PROPOSED)

### screen-states/10-offline-reading.yaml
- :52 — the level shows offline from cache — P-Level — screens.md states are "L, P, E" with no offline state, and the test plan marks P-Level Offline "–" — STR (PRD §4.8 silent)

### screen-states/12-form-errors.yaml
- :31 "Enter a target" (P-GoalEdit); :52 "Pick a due day", :56 "Enter an amount", :60 "Enter a name" (P-BillEdit) — screens.md: "Er" only — STR, 4 findings (3 PROPOSED)

### j12-no-server/01-add-and-sync.yaml
- :67 — the sync-done toast (I10, "All caught up. N spend synced.") — P-Spends — screens.md: nothing — STR (spends `caughtUp_*`). The check uses only the toast's id.

### j12-no-server/02-log-out.yaml
- :71 — "1 change hasn't synced yet. Logging out now removes it from this phone." — P-You log-out sheet — screens.md: "log out (ConfirmSheet)" only — PRD (§5.7 rule 4, l.459, covers the warning); the wording is in app strings only (PROPOSED)

### j12-log-out-unsynced/02-two-changes.yaml
- :44, :68 — row label "…Saved on this phone, waiting to sync" — P-Spends — screens.md: "Waiting to sync" (P-Entry O) — STR (spends `waitingA11y`); PRD l.561/689 also say "Waiting to sync"
- :87 — "2 changes haven't synced yet. Logging out now removes them from this phone." — P-You — PRD (l.459), wording in app strings only

### j12-offline/03-edit-waiting.yaml
- :45, :67 — row label "…Saved on this phone, waiting to sync" — P-Spends — STR, 2 findings

### j12-offline/04-delete-waiting.yaml
- :45 — the same row label — STR
- :62 — CON, §1 item 6

### j12-offline/05-opened-offline.yaml
- :52 — the same row label — STR

### j04-note-enter/flow.yaml
- :30 — Enter in the note saves and closes the form — P-Entry — screens.md: "Save → back with Toast" only — STR (no PRD, conflict-log or strings text; the flow cites accessibility.md)
- :45 — "chai" picks Food — P-Entry — screens.md: nothing — PRD (§6.8 keyword suggestion, l.572)

### j04-refused-spend/01-refused.yaml
- :45/:47 — a refused row, "Not saved. Set up your money first, then try again.", and its icon — P-EntryList — screens.md has no such state — STR (spends `rejected`, `tracker_not_set_up`)

### j04-refused-spend/02-fixed.yaml
- :39 — a refused entry saved again is kept and loses its icon — P-EntryList / P-Entry — screens.md: nothing — STR (no PRD or conflict-log text; the flow cites offline-sync §8)

### j07-fourth-read/01-monthly-read.yaml
- :19 — "So far this month" not shown on a closed month — P-MonthlyRead — screens.md: nothing — PRD (§8.9)
- :33 — "Spent, three thousand four hundred rupees" — P-MonthlyRead — screens.md: "StoryCard (5)" — PRD (§8.9 card 2, l.854)
- :47 "Overall grade: B", :48 "Fix one thing: Shopping" — the report card inside the read — screens.md puts "fix one thing" on P-Grade only — PRD (§8.9 card 3, l.855; §8.8), 2 findings

### j07-fourth-read/02-report-card.yaml
- :25 — "Overall grade: … So far this month" — P-Grade — screens.md states: L, building baseline ("so far this month" is listed for P-MoneyType only) — STR (insights `grade.soFar`)

### j07-fourth-read/03-month-summary.yaml
- :16 — the past cycle's "Spent, …" heading — P-EntryList `?cycle=` — screens.md lists no summary; P-CyclePicker says "read-only views" — PRD (§6.12; conflict-log 107 L3)
- :23/:29 — an Activity · Insights segment on the past-cycle list, leading to that cycle's buckets — screens.md: nothing — PRD (§6.12; conflict-log 107 L3)

### j01-otp-errors/flow.yaml
- :27 "That code didn't match. 2 tries left.", :61 "…1 try left." — P-OTP — screens.md: "Er (wrong…)" — PRD (§5.3, l.423), 2 findings
- :36 — "That code has expired. Get a new one." — PRD (§5.3, l.422)
- :47 "Didn't get it? Resend in …", :51 "Resend code" — screens.md: "resend timer", no wording — STR (core/auth), 2 findings
- :55 — "You've asked for a few codes already. Try again in N minutes." on P-OTP — screens.md lists "rate limited" for P-Phone only; P-OTP's Er is "wrong, expired, locked" — PRD (§5.2, l.411; conflict-log 107 K2)
- :66 — "Too many tries. Try again in 15 minutes." — screens.md: "locked" — PRD (§5.3, l.423)

### largest-text/01-tabs.yaml
- :77 — a disclaimer on Insights (`insights-dis-1`) — P-Insights — screens.md's components list no Disclaimer for this screen — STR (insights `dis1`; only the general rule R6). Low weight.

### largest-text/03-plan-rewards-you.yaml
- :128 — `help-email` shows only in the "no contacts" fallback ("Support contacts will be here soon. Meanwhile, write to {email}.") — P-Help — screens.md: "WhatsApp · phone call · P-FAQ" — STR (you `help.noContact`, PROPOSED; PRD §10.8 lists WhatsApp and Call only)
- :147 — the app version (`legal-version`) — P-Legal — screens.md: nothing — PRD (§10.9, l.1094)

### No findings
`screen-states/11-offline-quiz.yaml`, `j13-no-server/flow.yaml`, `largest-text/02-forms.yaml`.

## 3. Notes

- **The second offline line.** screens.md (legend O) and PRD §3.2 give one banner on the four tabs: "You're offline. Showing what was saved." Many cached screens also show their own line, "You're offline. Showing what we had saved.", and the flows assert that line in 9 places. It is filed as STR, not CON, but its wording differs from the documented banner.
- **`docs/qa/test-plans/screen-states.md` contradicts itself twice.** It points P-CyclePicker's Offline cell to `screen-states/02`, though screens.md gives P-CyclePicker no offline state. It marks P-Level Offline "–", yet `screen-states/10` checks it.
- **Copy still marked PROPOSED, asserted word for word:** "No bills yet", "Enter a target", "Pick a due day", "Enter a name", the DayMap empty line, the two log-out unsynced warnings, the pending-deposit line and the Help fallback. Changing any of them changes these flows.
