# Open questions for the business team

These are questions only the business can answer.
- Until each one is answered, engineering builds it as config, with the proposed value clearly labelled `PROPOSED`.
- Nothing here is a decision.
- The BRD release gate requires every question to be signed off before launch.

| State | Meaning |
|---|---|
| **Open** | Waiting on the business |
| **Answered** | Owner's answer recorded; the config and docs are updated |

| # | Question | Why it matters | Proposed (not decided) | Who answers | State |
|---|---|---|---|---|---|
| Q1 | How should "verified adequate insurance coverage" be judged? | V1 only asks Yes / No / Not sure, with the premium optional. Adequacy can't be checked | A self-reported "Yes" counts as covered. Adequacy isn't assessed in V1 | Financial professional | Open |
| Q2 | What are the thresholds the docs leave undefined? Examples: the "high debt" and "lifestyle overspending" bridge obstacles | The engine needs a number for every rule | Use the live paisaroll.com quiz's values where they exist. Otherwise WS1 proposes config values, listed here as they're found | Business + financial professional | Open |
| Q3 | When does the weekly check-in arrive? | Notification schedule and job timing | Sunday 7pm IST, configurable | Product | Open |
| Q4 | Final names for the coins currency, the monthly read, and the three Wrap themes (Shugyo's Classic, Sunset, Royal Night), re-coloured to PaisaRoll | Copy, store listing, analytics event names | Coins · "Your month" · names to be chosen | Brand | Open |
| Q5 | Professional and legal validation: scoring, caps, allocation rules and copy, and the SEBI/IRDAI positioning | BRD §08 release gate. SEBI counts "financial planning" as investment advice | Book a SEBI/IRDAI positioning opinion and a financial-professional review before beta | Business / legal | Open |
| Q6 | How should a statement's 6-month category averages (Shugyo "suggested budgets", §11.6) relate to the PaisaRoll plan? | Shugyo §12 says there are no user-set category budgets; PaisaRoll plans come from the engine | Show the averages as "your usual spend" on the pattern screen. Use them to pre-fill salary, salary day and bills, but leave the plan unchanged | Product | **Decided** (owner, 2026-12-15): as proposed |
| Q7 | Where is paisaroll.com's DNS hosted (registrar or DNS provider)? | WS4 needs it to add `api.`, `admin.`, `.well-known` and the deletion pages, ideally in Terraform | — | Owner | Open |
| Q8 | Should the business correct 20 cached anchor values in the workbook? On 20 of 405 City salary master rows (Kolkata, Jaipur, Nagpur, Surat; factor 0.7; exact halves), the stored value is ₹1,000 below the sheet's own formula `ROUND(Mumbai × factor / 1000) × 1000`. Example: ₹45,000 × 0.7 = ₹31,500 → ₹32,000, but the workbook stores ₹31,000 | The engine needs one rule | The engine uses the exact formula, which matches paisaroll.com (owner approved). The business corrects the cells in the next workbook version | Business | Open |
| Q9 | Sign off the engine rules that the docs leave open. They follow the live site (owner decision, 2026-12-05) or are engine extensions; see the table below | Release gate: every scoring rule needs sign-off | As listed below, all built as `PROPOSED` config | Business + financial professional | Open |
| Q10 | Statement-parser limits | Bigger limits cost memory and time on Cloud Run | 50 pages, 20 s parse time, 1 GiB parse memory, all configurable. Cloud Run: concurrency 2, 2 GiB | Owner | Open |
| Q11 | Infrastructure values awaiting a decision (full list in `infra/README.md`) | Needed before the first apply | GCP project IDs as proposed. Staging hostnames as proposed. Monthly budgets ₹40,000 prod and ₹10,000 staging. Per-IP limits 1,200/min overall and 30/min on OTP; staging starts in log-only mode. Privacy job runs hourly | Owner | Open |
| Q12 | Admin sign-in (D18 is still open): a Google Workspace / Cloud Identity organisation on paisaroll.com, or personal Gmail accounts on an allow-list? | Decides how IAP is set up. Also: without a GCP organisation, Google's always-on `_Required` audit-log bucket can't be pinned to India, and CERT-In expects logs kept in India for 180 days (`docs/engineering/observability.md`) | Workspace or free Cloud Identity organisation on paisaroll.com. The Gmail fallback works but needs one manual OAuth-client step in the console and leaves the audit-log location open | Owner | Open |
| Q13 | Sign off the product rules the docs leave open: 63 items (PQ-1 … PQ-63; PQ-21 and PQ-51 are now decided, conflict-log 33 and 62) and the proposed product conflict resolutions (P5, P6, P7, P8, P11, P13–P16 = conflict-log 39–50). P3 and P25 also need legal sign-off | Each is built as labelled config or copy until signed off (plan §2.4) | As listed, with reasons, in `docs/product/prd-v1.md` §16.2 and §15 | Business | Open |
| Q14 | EAS needs two Google service-account keys: one for Play Console submission and one for FCM push. The plan says no service-account keys anywhere | Store submission and Android push can't work without them. New Google Cloud organisations block key creation by default, so an exception may be needed | Allow exactly these two keys, each on a dedicated least-privilege account, held only in EAS's credential store (never in git or CI), rotated yearly, with an ADR recording the exception | Owner | Open |
| Q15 | Voice entry on phones without on-device speech recognition for the language: hide the mic, or allow cloud recognition? | Audio must not reach PaisaRoll or a third party without consent (`store-policies.md` §8; `consents.md` §2). Hiding the mic narrows a V1 feature (C3) on some phones | Show the mic only where on-device recognition is available; typed entry everywhere else | Owner, legal | Decided (owner, 2026-12-22): as proposed; conflict-log 96 |
| Q16 | Play's financial-features declaration lists "Rewards, points… and other incentives". Do coins fall under it? | A wrong declaration can hold up review (`store-policies.md` §9) | Declare it if Play's help text covers in-app points with no cash value; record the reason either way (coins: plan §3 rule 7) | Owner, legal | Open |
| Q17 | Engine readings the sources leave open: `engine-spec.md` §19 G5, G7, G9 (tile strength), G11–G14, G19, G21, G22 and G26–G29, and the change requests in §20 (D-2, D-4 to D-10, D-12, D-14 to D-16, D-18, D-22) | WS1 builds each as config or keeps the site's behaviour until answered (CL 31) | The "Proposed" column of each row | Owner, business | Open |
| Q18 | Sign off the platform values WS2 built as `PROPOSED` (sign-in limits, the reading of SH-BRD §4.2, config caching, fraud markers, erasure timing); see the table below | None comes from a business document; each changes how often a real user is blocked or how long data is kept | As in the Q18 table | Owner; counsel for WS2-4 and WS2-5 | Open |
| Q19 | Sign off the domain rules WS6 built as `PROPOSED` (statements, bills, coin tasks, goals, sync and streak details); see the table below | Each is visible to users or decides coins, streaks or money shown | As in the Q19 table | Product | Partly decided (owner, 2026-12-15): statement rows WS6-1, 2 and 4–8 approved as built; WS6-3's question and WS6-9 onwards stay open |
| Q20 | How does the api keep how a friend's invite code arrived (`typed`, `install_referrer` or `link`) from sign-up until the friend's tracker setup? WS6 request 8 asks for `referralSource` on `VerifyOtpRequest`, but nothing can hold it in between: `users` has only `referred_by`, and WS6 writes the `referrals` row at setup | Until then every `referrals.attribution` is `typed` (WS6's labelled default), so install-referrer and link invites can't be told apart. The contract field alone would accept a value the api then drops, so contracts pass 4 held it | (a), the smaller change: a nullable `users.referral_source` column (the existing `referral_attribution` enum; a schema change), set at sign-up with `referred_by`; WS6 copies it into the referral row at setup, `typed` when empty. Then the optional contract field and a small edit in WS2's sign-in. Alternative (b), no schema change: sign-in writes the `referrals` row at sign-up as `joined`, and WS6's `qualifyReferral` decides that row instead of inserting one. This reverses WS6's choice to write the row at setup | Owner (schema change) | Open |
| Q21 | Store-review demo account: confirm the mechanism in `store-policies.md` §4 (a company-owned number on an API review allow-list, a fixed code kept in Secret Manager, rotated after each review, switched off between reviews) and who owns the number | Both stores reject an app their reviewers can't sign in to, and reviewers can't receive our SMS. `main` has no review allow-list in the OTP path, and the secret isn't in WS4's set (store-policies §15 S1) | Accept store-policies §4 as written. WS2 builds the allow-list and the seeded account, WS4 adds the secret, before the first store review (`docs/qa/release-checklist.md` Stage A) | Owner; WS2 and WS4 build | Open |
| Q22 | Closed beta (D16) and TestFlight: who are the testers, how are they invited, and when does the beta end? | Sets the Play closed-testing list, the invite wording counsel approves (dpdp D3) and the exit criteria for production | Testers: early-access sign-ups who accept a counsel-approved invite, plus the team on TestFlight internal. Exit: at least 2 weeks, crash-free sessions at least 99.5% (plan §3), no open Blocker defect | Owner; business team | Open |
| Q23 | G2 and G3 logistics: who recruits and runs the 5 G2 usability sessions, which physical phones are used for the G3 audit, and where do session and audit recordings live, given the repo is public? | The plan wants recordings in `docs/qa/`; recordings can show faces, voices or personal data, which can't go into a public repo | WS9 writes the G2 script and proposes the G3 models (`docs/qa/accessibility-audit-plan.md` §2); the business recruits users and supplies the phones; recordings go to private company storage, and `docs/qa/` keeps only the results and links | Owner; business team | Open |
| Q24 | Store privacy forms: confirm the answers that `store-policies.md` §7 doesn't cover (A1 marketing use of phone and email, A2 anonymous step counters, A3 IP addresses, A4 device model and OS, A5 parser corrections, A6 rewards and referral data, A7 statement password) | A missing data type on Play Data safety or the App Store privacy label can get an update rejected or removed | Declare them as in `docs/qa/store-listing/play-data-safety-draft.md` and `app-store-privacy-labels-draft.md` (rows marked Proposed); counsel reviews both drafts | Counsel; owner | Open |
| Q25 | Is the Play closed beta (D16) a "public launch" for the release gates? The pen test (security §11) and the BRD §08 gates are set for launch, while dpdp §3 and testing §5 set other items before beta | Decides which gates block the closed beta and which block production | No: the closed beta is not the public launch. The items the docs set "before beta" (privacy policy, grievance officer, processor contracts, invite approval, drills, MASVS gaps, G3, k6) block it; the pen test and the BRD §08 gates block production. See `docs/qa/release-checklist.md` §2 | Owner; counsel | Open |
| Q26 | Store set-up choices: India-only distribution (store-policies §15 S6), the Apple age rating (S3) and the rollout pace | Set once in each console; changing the country list later affects who already has the app | India only on both stores; Play staged rollout and App Store phased release, starting small and widening after 48 hours without a Blocker | Owner; counsel for S3 | Open |
| Q27 | When a user changes their salary day, what does the cycle in between look like? PRD §6 P-You says the change applies from the next cycle and the current cycle keeps its end date (Proposed) | Cycles are worked out from the salary day alone, so a cycle that starts on the old day and ends before the new one can't be stored. The cycle-close job leaves a pending change unapplied until this is settled (WS6 `ws6/jobs`) | Store the current cycle's start on `tracker_profiles`. At the close on the old salary day the new cycle runs from that day to the day before the next new salary day (one short or long cycle), then follows the new day. This needs a migration (orchestrator) | Product | Open |
| Q28 | What the 30 MB app-size budget (testing.md §2.3, SH §18.3) measures: the Play/App Store download size, or the installed size | The Android release APK for one ABI is 45 MB today, over 20 MB of it native libraries stored uncompressed (device-matrix.md); against the installed size the app is already over, against the download size it may not be | **PROPOSED:** the store download size for a mid-range arm64 phone (what the listing shows a user on mobile data), measured from WS4's store build with bundletool; the installed size reported alongside | Owner | Open |
| Q29 | WS1-34: should the lifestyle coin rule (R9) need some logging? Today it pays 50 coins at cycle end to a user who logs nothing, because ₹0 spent is within plan | Coins for doing nothing reward not tracking; a minimum asks something of a light user | Also require 10 or more expenses in the cycle (the insights minimum). Not built | Owner | Open |
| Q30 | WS1-35: Saved health early in a cycle. Deposits so far against the whole month's plan read "Low" in the first days, as in Shugyo | Product rule 5 (positive language): a "Low" label on day 2 reads as a judgement the user hasn't earned | No Saved label until the cycle's halfway point. Not built | Owner | Open |
| Q31 | WS1-37: does a "No spend today" tap keep the balance from going out of date after 8 days (SH §10.6: "you haven't logged expenses for 8 days")? | A user who honestly spends nothing is told the balance is out of date | Not built: only expenses and income count there today. The tap already counts for the salary credit (CL 33) | Owner | Open |
| Q32 | WS1-38: Foodie (R11) now that Eating out is its own category (CL 61) | Decides which spending earns the Foodie money type | The engine reads Food only, at 40% (R11). Alternative: Eating out at SH's 30%, which matches SH's "food orders" | Owner | Open |
| Q33 | Deleting one spend: ask first, or delete and offer Undo? | `prd-v1.md` §6.8 asks "Delete this spend? It comes off your totals."; `components.md` §11 specifies an Undo toast. A swipe action ([interaction-pass.md](../design/interaction-pass.md) SP1) needs one rule | **PROPOSED:** delete at once and show "Deleted ₹250 · Undo", from the swipe and from the edit form. The deletion is sent only when the toast closes. Goals, bills and accounts keep their confirm sheets | Owner | Decided (owner, 2026-12-23): as proposed; conflict-log 98 |
| Q34 | On the bucket screen, should tapping a category open its entries or move it to another bucket? | `prd-v1.md` §8.3 says tap to move; §6.11 says entry lists open pre-filtered from buckets. Today nothing on the bucket screen leads to the entries ([interaction-pass.md](../design/interaction-pass.md) IN1) | **PROPOSED:** the tap opens that category's entries; "Move a category to another bucket" becomes a button under the list | Owner | Decided (owner, 2026-12-23): as proposed; conflict-log 98 |
| Q35 | Put a "No spend today" chip on Home while today has no entries? | It makes a daily habit one tap, but the tap earns coins and keeps the streak, so an easier tap may be used on days with unlogged spends ([interaction-pass.md](../design/interaction-pass.md) HM3; conflict-log 33). It is a new Home element, not in `prd-v1.md` §6.2 | **PROPOSED:** yes, below the add bar, with no coin amount on it, hidden once anything is logged. Compare no-spend marks and later same-day spends before and after | Owner | Decided (owner, 2026-12-23): as proposed; conflict-log 98 |
| Q36 | Add a "What if" sheet to the plan, where people change their costs and watch the plan move? | The plan lines come from fixed rules (`prd-v1.md` §4.10), so they can't be dragged themselves. A preview is a new flow, and a preview people mistake for their real plan would mislead them ([interaction-pass.md](../design/interaction-pass.md) PL1) | **PROPOSED:** yes, as its own piece of work. Only the four essential buckets change; no salary, no money identity in the preview; nothing is saved until the normal plan-inputs review | Owner | Open |
| Q37 | Show which days a streak freeze covered? | The seven-day streak strip ([interaction-pass.md](../design/interaction-pass.md) RW1) needs it. The server records frozen days, but `GET /streak` doesn't return them, so this is an additive contract change | **PROPOSED:** yes. Add the last 7 days to `GET /streak`, each `logged`, `frozen`, `none` or `today`. Days with nothing say "Nothing logged" | Owner (contract: orchestrator) | Decided (owner, 2026-12-23): as proposed; conflict-log 98 |
| Q38 | May people tap the other money identities on the ladder to read about them? | It makes the ladder useful, but could invite "what do I need for that level?", which the app must not answer with thresholds ([interaction-pass.md](../design/interaction-pass.md) LV2; `prd-v1.md` §3.1) | **PROPOSED:** yes, name and fixed tagline only, with nothing about what a level needs | Owner | Decided (owner, 2026-12-23): as proposed; conflict-log 98 |
| Q39 | Show an example plan on the welcome screen, and with which numbers? | People could try the product before signing up, but invented numbers could read as a promise or steer their quiz answers ([interaction-pass.md](../design/interaction-pass.md) WE1) | **PROPOSED:** yes after the top 10, labelled "Example", with salaries of ₹30,000, ₹50,000 and ₹80,000 and example costs the business approves; the quiz still starts empty. Until then the welcome screen shows art only | Owner; business team | Open |
| Q40 | Interim art: are the rights to paisaroll.com's art confirmed, and which icons do categories use meanwhile? | Conflict-log 92 allows the site's mascot, town and 3D icons once the rights are confirmed; conflict-log 93 sets Material Symbols Rounded as the icon set. Both could apply to category icons ([interaction-pass.md](../design/interaction-pass.md) §3) | **PROPOSED:** Material Symbols for category icons in chips and rows (they are drawn for 20–24 points and follow the theme); the site's 3D icons only as larger pictures in empty states; never the site's coin, which carries ₹. No site art ships before the owner confirms the rights in writing | Owner | Decided (owner, 2026-12-23): as proposed; conflict-log 98 |

### Q9: engine rules awaiting sign-off

These are from WS1. Details and code locations are in `docs/plans/status/WS-1.md`.

| Ref | Rule | Proposed |
|---|---|---|
| WS1-2 | Investment score target ("applicable reference target" is undefined) | The plan's investment capacity. Only salary-funded investing counts |
| WS1-3 | "Not sure" answers in scoring | 0 points with the weight kept; the result is provisional |
| WS1-4 | Caps beyond the Financial Identity table | Missing family health cover where it applies → at most The Money Master. Any unknown expense, premium or investment → at most The Money Master ("unconfirmed") |
| WS1-5 | Own health cover answered "N/A" | Read as unknown; own cover always applies |
| WS1-6 | "High debt burden" obstacle | EMIs above 30% of salary. Exactly 30% doesn't count |
| WS1-7 | "Lifestyle overspending" obstacle | Lifestyle above the plan's lifestyle amount |
| WS1-8 | Obstacle when no gap is confirmed (e.g. only "Not sure" answers) | The no-quiz story: "Spends money without a clear monthly plan" |
| WS1-9 | Lifestyle score "1 = repeated excess", with no history at quiz time | 1 point for any lifestyle excess beyond the Roll. Revisit with tracker history |
| WS1-10 | Unknown expenses or premium (the app allows "Not sure"; the site's form can't produce it) | Left out of the plan maths; plan provisional; cash flow scores 0 of 25 with the weight kept; "unconfirmed" cap |
| WS1-11 | Unknown salary on the bridge | Plan-based obstacles don't fire; obstacle is "no clear plan" |
| WS1-12 | "Provisional" for an unsupported city | Shown as provisional, as the site engine says. The site's page hides it for "Other city"; the app will show it |
| WS1-13 | Which entries change a balance the user typed in (SH-BRD §10.7: "since that time") | Entries dated after the balance date, or on the same day and logged after it was set. A backdated entry such as "kal 500 petrol" is already in the bank balance |
| WS1-14 | A goal reward reversed after its coins were spent (SH-BRD §13.4) | **Decided by the owner, 2026-12-06** (conflict log 34): reverse only the coins still unspent; the balance never goes below zero |
| WS1-15 | Habit coins at the 200-a-day cap | The last grant is partial, up to the cap |
| WS1-16 | "Per month" coin limits (no-spend 8, referral 5, goal reward 1) | Calendar month of the earn date; cycle rewards are once per cycle |
| WS1-17 | "4 separate deposits" (SH-BRD §13.4) | Deposits on 4 different days |
| WS1-18 | "Balance updated in the last 7 days" (SH-BRD §13.4) | At most 7 days old |
| WS1-19 | Goal months left and rounding (SH-BRD §10.2) | A part month counts as one; the monthly target is rounded up to the rupee so the goal is met; daily = monthly ÷ 30, rounded to the rupee |
| WS1-20 | "Kal" in an expense entry (Hinglish for yesterday or tomorrow) | Yesterday: entries record money already spent |
| WS1-21 | Hinglish seed words | khana, sabzi, doodh → Food; dawai → Health; kiraya → Rent; bijli → Bills |
| WS1-22 | "vs usual" with fewer than 3 past cycles | Average what exists; the insight says how many cycles it used |
| WS1-23 | Mid-cycle ("so far") report card and Comeback Kid | Compare with earlier cycles up to the same day of the cycle, so rent paid on day 1 compares with rent paid on day 1 (`analytics/cycle.ts`) |
| WS1-24 | Money-type strength when the denominator is zero (nothing spent in the last 7 days) | Every strength stops at 5 (`MONEY_TYPE_CONFIG.strengthCap`) |
| WS1-25 | Night Owl: "after 10 pm" | Spends from 22:00 to 23:59 by the local hour the app supplies; 00:00–04:00 doesn't count; needs at least 10 expenses with a known time |
| WS1-26 | Payday Splurger and Early Spender when tracking began after the cycle's first day | Neither qualifies: there's no data for the first days |
| WS1-27 | Weekend Spender with no weekday spend | Doesn't qualify (no ratio to show) |
| WS1-28 | On-Track Saver: "a goal deposit every week" | Full 7-day weeks from the cycle start (or tracking start), each with a deposit; strength 1 |
| WS1-29 | Goal tip details (SH §12.6) | Typical = median spend in that category this cycle; cut = 2 × typical × 52 ÷ 12 a month, rounded down to the rupee, at most what the category cost this cycle; days to the goal = left × 30 ÷ monthly saving, rounded up |
| WS1-30 | Report card details (SH §12.8) | A category with no usual spend isn't graded; no spend at all → overall A; "fix one thing" is empty when every category is A; ties go to the larger spend |
| WS1-31 | Money-type ties at equal strength in the same group | Table order (Super Saver before On-Track Saver, …) |
| WS1-32 | Auto-Pay Fan | Subscriptions are flagged by the app. Strength is count ÷ 4 as written, so a type that qualifies only on the 8% rule is weak |
| WS1-34 | The lifestyle coin rule (R9) pays 50 coins to a user who logs nothing | **Question.** Proposed: also require 10 or more expenses in the cycle, the insights minimum (not built) |
| WS1-35 | Saved health early in a cycle: deposits so far vs the whole month's plan show "Low" in the first days, as in Shugyo | **Question** (product rule 5, positive language). Proposed: no Saved label until the cycle's halfway point (not built) |
| WS1-36 | Set-aside in "left until salary" when the quiz was skipped | ₹0 (nothing planned). Alternative: the custom goals' monthly targets |
| WS1-37 | Does a "No spend today" tap after the balance was set stop the balance going outdated at 8 days (SH §10.6: "you haven't logged expenses for 8 days")? | **Question.** Not built: only expenses and income count there today. The tap does count for the salary credit (CL 33) |
| WS1-38 | Foodie (R11) now that Eating out is its own category (CL 61) | **Question.** The engine still reads Food only, at 40%. Alternative: Eating out at SH's 30%, which matches SH's "food orders" |
| WS1-33 | An expense logged for a day already marked "No spend today" | **Decided by the owner, 2026-12-10** (conflict log 70) |
| WS1-39 | How salary days are counted for the first grade (CL 32) | **Decided by the owner, 2026-12-10** (conflict log 73) |
| WS1-40 | Day-map keys with no daily plan | **Decided by the owner, 2026-12-10** (conflict log 74) |
| WS1-41 | The no-spend monthly limit after a cleared day | **Decided by the owner, 2026-12-10** (conflict log 75) |

Moved from `docs/plans/status/WS-1.md` on 2026-12-14 (WS1-23 to WS1-38; WS1-33, 39, 40 and 41 are decided). Code locations and fuller detail stay in that file.

State (2026-12-20): every row above needs business **sign-off** (conflict log 81), except WS1-14, 33, 39, 40 and 41, which the owner decided. WS1-34, 35, 37 and 38 are real questions, not just sign-off: they are Q29 to Q32 in the main table.

### Q9 (continued): re-basing table R1–R13

Shugyo's thresholds assumed a 50·30·20 split; master plan §2.3 re-bases them on PaisaRoll's buckets. The orchestrator gave the go on R1–R12 on 2026-12-06; R13 was added while building. All are `PROPOSED` in `src/analytics/config.ts`.

| # | Shugyo rule (SH-BRD) | PaisaRoll rule | Why |
|---|---|---|---|
| R1 | Budget left = 80% of salary − spent (§10.7) | Plan minus actual for each of the 5 buckets. Home & Bills = home and bills + insurance premium; Daily needs, Family, Loans & EMIs as answered; Lifestyle = the plan's Lifestyle line. An unknown answer leaves that bucket without a plan | The 80% was "everything except saving"; PaisaRoll's spending lines are essentials and lifestyle |
| R2 | Left until salary = balance − bills due − goal money not yet deposited (§10.7) | Money set aside = the plan's Emergency and Investing amounts not yet deposited this cycle; custom-goal deposits count against Investing; the Roll stays in "left until salary" | Shugyo's set-aside was the 20% saving; ₹ a day must not include money meant for investing |
| R3 | Needs and Wants: within the ideal Healthy, up to 10% over Okay, more Low (§12.1) | Each essentials bucket against its own plan, same bands. Lifestyle: within plan Healthy; over but covered by the Roll Okay; beyond the Roll Low | D5, and the BRD's lifestyle score (5 within, 3 via the Roll, 1 excess) |
| R4 | Saved: 20%+ Healthy, 15–19% Okay, under 15% Low (§12.1) | Goal deposits against planned saving (R2): 100%+ Healthy, 75%+ Okay, less Low; no label when nothing is planned | 15 ÷ 20 = 75%; unknown is not zero |
| R5 | Super Saver: saved 20%+ of salary; strength saved% ÷ 20% (§12.7) | Deposits at least the planned saving; strength deposits ÷ planned | The same idea against the user's own plan |
| R6 | Payday Splurger: 40%+ of Wants spend in the first 5 days (§12.7) | 40%+ of Lifestyle-bucket spend in the first 5 days | Wants corresponds to Lifestyle |
| R7 | Steady Planner: all 3 buckets Healthy (§12.7) | Every bucket with a plan Healthy, and Saved Healthy (or nothing planned) | |
| R8 | Goal tip: the top Wants category (§12.6) | The top Lifestyle-bucket category; the rest unchanged (WS1-29) | |
| R9 | Coins: Wants within 30% at cycle end (§13.3) | Lifestyle within plan at cycle end, without the Roll; never on an unknown plan (see WS1-34) | Master plan §2.3 |
| R10 | Day map: under ₹300 light, ₹300–799 gold, ₹800+ dark (§12.5) | The day's Daily needs + Lifestyle spend against the daily plan ((Daily needs + Lifestyle plan) ÷ days in the cycle): under 1× light, to 2.5× gold, 2.5×+ dark. Grey only with no spend; a rent-only day is light | ₹300 ≈ Wants a day on Shugyo's ₹32,000 example and ₹800 ≈ 2.5× that; fixed rupee bands would be dark every day for a ₹1 lakh earner |
| R11 | Foodie: Food 30%+ of spend (§12.7) | Food 40%+ of spend. Alternative: keep 30% and count only food-ordering words, which needs a sub-tag in the dictionary | PaisaRoll's Food includes groceries ("kirana", "vegetables") |
| R12 | Big-Ticket: one expense 25%+ of cycle spend (§12.7) | One expense 25%+ of variable spend (R13): Home & Bills and Loans & EMIs left out of both the expense and the total | Otherwise rent qualifies every month |
| R13 *(new)* | Weekend Spender, Early Spender and Big-Ticket look at all spend (§12.7) | They look at variable spend: Home & Bills and Loans & EMIs left out | Rent and EMIs paid in the first days would make nearly everyone an Early Spender, and a weekend rent day a Weekend Spender |

Unchanged from SH-BRD (they don't depend on 50·30·20): days of work, vs usual, Comeback Kid 15%, Weekend Spender 1.5×, Night Owl 30% after 10 pm, Early Spender 40%, Shopaholic 25%, Traveller 20%, Auto-Pay Fan 4 or 8%, Little-by-Little 40 under ₹200, grade bands +5/+15/+30%, insights at 10+ expenses, money type at 10+ expenses and 15+ days, the selection steps, the goal reward's ₹2,000 minimum.

### Q18: platform values awaiting sign-off (WS2)

From `docs/plans/status/WS-2.md` (open questions), moved 2026-12-14. Code: `apps/api/src/core/policy.ts` and the privacy module.

| Ref | Rule | Proposed |
|---|---|---|
| WS2-1 | Sign-in limits that no business document sets | Per device 10 OTP sends a day; per IP 60 sends an hour. Verify: per device 10, per IP 100 in 10 minutes. Refresh: per device 20, per IP 600 in 10 minutes. A Play Integrity verdict is at most 2 minutes old |
| WS2-2 | Reading of SH-BRD §4.2 | "A day" is the IST calendar day. Wrong codes count per number across fresh codes, within 15 minutes and since the last correct code |
| WS2-3 | How long the app may cache `GET /config` | 300 seconds (`CONFIG_POLICY.cacheSeconds`) |
| WS2-4 | How long fraud markers of erased accounts are kept | 365 days (`PRIVACY_POLICY.fraudMarkerDays`; retention §7.3; `dpdp.md` L8) |
| WS2-5 | When an account deletion runs | 00:00 IST on day 30 after the request (retention §7.5), in batches of 100 accounts per hourly run |

### Q19: domain rules awaiting sign-off (WS6)

From `docs/plans/status/WS-6.md` (open questions), moved 2026-12-14. Code locations stay in that file. Two of WS6's items are already tracked: `tracker.reserve_planned_investing` on (PQ-18) and a salary-day change waiting for the next cycle (PQ-25).

| Ref | Rule | Proposed (built) |
|---|---|---|
| WS6-1 | Which debits "Also add this cycle's spends" offers | The parser's spend debits from the cycle start to today. The cycle is the tracker's or, with no tracker, the found salary day's; with neither there are none |
| WS6-2 | "Looks like you already added this" | A live expense of the same amount within 1 day |
| WS6-3 | A parser outage (503) and the 5-a-day limit | It still uses one of the day's 5 attempts, because the 2026-12-12 ruling counts every attempt. **Question:** should outages count? |
| WS6-4 | Apply with nothing ticked | Still marks the statement applied |
| WS6-5 | Editing a found bill before Apply | Only the found bill's key is checked; name, amount, day and category may change |
| WS6-6 | A ticked salary day equal to the current one | Cancels a pending salary-day change, as in P-Setup |
| WS6-7 | Statement spends, bill spends and the streak | Neither counts for the streak: server-made rows don't (M1 rule) |
| WS6-8 | "Delete data from this statement" | Keeps a salary or balance the statement set (they're the user's own answers now). On a statement never applied it still marks it `data_deleted`, and a later Apply gets 409 |
| WS6-9 | When a bill's due date counts as settled | A paid or skipped mark after the previous due date, up to this one; so a payment made before a due-day edit still covers that month |
| WS6-10 | One-off bills | Keep their single due date and stay listed |
| WS6-11 | The spend that "Mark paid" creates | Its note is the bill's name; like other server rows it is read-only on the phone |
| WS6-12 | Missed bills in "left until salary" | Missed bills from earlier in this cycle still count; earlier cycles' don't |
| WS6-13 | Coin tasks on the Rewards screen | Up to 4, in order: tracker setup and first goal (until earned), streak week (progress of 7), no-spend day and referral (this month's earns against the cap; hidden once full). A task earned today shows as earned |
| WS6-14 | Emergency-fund target | Steps from 1× to 3× to 6× monthly salary above the opening amount; reaching 100% of a step moves to the next, and only the 6× step completes the goal. Milestone coins once per goal, not per step. No known salary → 409 `quiz_not_taken`. Its name and target can't be edited |
| WS6-15 | A custom goal edited so saved ≥ target | Achieved, with no coins and no badge (the reward needs a deposit) |
| WS6-16 | Deposits to an achieved goal | Refused (409 `goal_not_active`) |
| WS6-17 | Deposits before tracker setup | Only dated today |
| WS6-18 | ₹10K Saver | Net deposits on goals that aren't deleted |
| WS6-19 | Sync limits and clock rules | As `offline-sync.md` §6, §7 and §9 (`entries/policy.ts`) |
| WS6-20 | Refunds and investment entries | Refunds reduce their category's spend; investment entries are accepted |
| WS6-21 | When a day counts for the streak | As soon as today is logged; an entry deleted later still counts for that day; only phone-made expense and income entries count; `freezesHeld` stays at most 2 even when a returned freeze would make 3 |
| WS6-22 | Sync edge cases | An update or delete for an entry the user doesn't own gets `invalid_entry`, not `gone`; edits and deletes need both the old and the new entry date inside the window; a no-spend marker uses one `change_seq` value |
| WS6-23 | "No spend today" | Follows the engine: no expense that day. The contract's text says "no entry" |
| WS6-24 | Emergency-fund goal on the skip path (journeys J2 step 4) | A salary from setup is enough; no quiz needed. It starts at zero with a target of one month's salary (the first step of WS6-14). With no identity yet, the suggested goal shows "Target: one month's salary" and no milestone line. A deposit doesn't re-run the assessment until the quiz is taken |

## Adding a question

Add the next `Q` number. Say why it matters and give a labelled proposal. Link the conflict-log row if one exists.
