# Conflict log

Places where the business documents disagree, and how each disagreement is resolved.

## How conflicts are resolved

1. **The owner's direct decisions win.** These are C1–C9 and D1–D20 in master plan §2.
2. **Otherwise, the newest source wins (C2):**

   | Rank | Source | Date |
   |---|---|---|
   | 1 | PaisaRoll docs | 3 Dec |
   | 2 | paisaroll.com | live |
   | 3 | Shugyo site v6.5 | 30 Nov |
   | 4 | Shugyo BRD / Journeys | 29 Nov |

3. Every resolution that changes a business rule needs **business sign-off** before launch. That is a BRD release gate.

## Sources

| Short name | File |
|---|---|
| PR-BRD | `source/PaisaRoll_V1_BRD.docx` |
| PR-ID | `source/PaisaRoll_V1_Financial_Identity.md` |
| PR-Bridge | `source/PaisaRoll_Bridge_Story_Logic.docx` |
| PR-XLSX | `source/PaisaRoll_V1_Master_and_Tests.xlsx` |
| SH-BRD | `source/Shugyo-BRD.pdf` |
| SH-J | `source/Shugyo-App-Journeys.pdf` |
| SH-6.5 | `source/Shugyo-Website-v6.5.html` |
| Site | paisaroll.com (live) |

## Status values

| Status | Meaning |
|---|---|
| **Decided** | The owner decided it |
| **Rule** | Settled by the newest-wins rule (C2) |
| **Sign-off** | Applied, but the business must confirm it before launch |
| **Open** | Not yet settled; see `open-questions.md` |

## Log

| # | Topic | Conflict | Resolution | Basis | Status |
|---|---|---|---|---|---|
| 1 | Brand | SH-* say "Shugyo"; PR-* and Site say "PaisaRoll" | PaisaRoll everywhere. Both spec sets still apply where they don't conflict | C1 | Decided |
| 2 | Palette | Shugyo site colours vs `color.jpeg` / Site | JPG core palette (#FBFBFB, #E8F9FF, #C4D9FF, #C5BAFF), extended the way Site extends it | C7 | Decided |
| 3 | Salary split | SH-BRD §12 splits salary into 3 buckets (50·30·20) | PaisaRoll plan lines from PR-BRD: Essentials · Emergency · Lifestyle · Monthly Roll · Investing | C2 | Rule |
| 4 | Budget left | SH-BRD: "budget left = 80% of salary − spent" | Plan vs actual for each PaisaRoll bucket | Master plan §2.3 | Sign-off |
| 5 | Coin rule for wants | SH-BRD §13: coins if wants stay within 30% at cycle end | Coins if lifestyle stays within plan at cycle end, without using the Monthly Roll | Master plan §2.3 | Sign-off |
| 6 | Money-type and insight thresholds | SH-BRD §12 thresholds assume 50·30·20 | Recomputed on PaisaRoll buckets and kept in config | Master plan §2.3 | Sign-off |
| 7 | Payments | SH-BRD §11.1: Pay → Razorpay | Store billing (App Store / Play) through RevenueCat. Store policy requires it for digital subscriptions | C5 | Decided |
| 8 | Auto-renew | SH-BRD: no auto-renew; SH-6.5: Play billing with auto-renew | Plus auto-renews through the stores | C2 | Rule |
| 9 | Plus at launch | SH-BRD: paid Plus tier (₹99/month, ₹599/year) gates features | Built, but behind a remote flag that is off. Free at launch | C5 | Decided |
| 10 | Plus-only features | SH-BRD §11.3–11.5 and SH-6.5 gate statement upload, voice/text add (SH-6.5: 5 a day free), 5 goals, bill reminders and analytics behind Plus | All free while Plus is off. Statement upload and unlimited voice are free; SH-BRD's "HTTP 403 without Plus" is not built | Master plan §2.3 | Sign-off |
| 11 | Loans, credit score, cards | SH-BRD includes a loan journey, bureau score and card offers in V1 | Phase 2. V1 builds only hooks: data model, consent types, flags, adapter interfaces | C6 | Decided |
| 12 | Memberships | ₹10 / ₹49 memberships in the earlier site material | Phase 2 | C6 | Decided |
| 13 | Launch order | Shugyo material sets its own iOS timeline | Build both. Android store launch first; iOS follows Apple org-account approval | D9 | Decided |
| 14 | Streak breaks | SH-BRD: strict daily streak, no recovery | Strict streak plus a freeze bought with coins: 50 coins, hold at most 2, auto-applied, no repair, never sold for money | D6 | Decided |
| 15 | Referral fraud check | SH-BRD: the friend's PAN must be new | V1 collects no PAN. Instead: new phone and new device, the device passes Play Integrity / App Attest, and the friend completes tracker setup. 100 coins, at most 5 a month | Master plan §2.3 | Sign-off |
| 16 | Identity names | SH-BRD names differ from PR-ID | PR-ID names: The Rookie → The Grinder → The Strategist → The Money Master → The High Roller | C2 | Rule |
| 17 | "The High Roller" | Name may read as gambling slang | Keep it and test it with 5 users at gate G2. Names live in config | D11 | Decided |
| 18 | Support | SH-BRD: in-app chat | WhatsApp Business chat, phone call (9am–9pm) and in-app FAQ | D12 | Decided |
| 19 | Calculators | SH-6.5 ships 20 calculators | V1 app has the EMI calculator only. Its loan button stays hidden until Phase 2 | Master plan §3 H | Decided |
| 20 | Wrap themes | SH-BRD names Classic, Sunset, Royal Night in Shugyo colours | Re-coloured to the PaisaRoll palette. Final names pending | Master plan §2.4 | Open (Q4) |
| 21 | Quiz amount inputs | Site quiz uses sliders; exact rupee amounts need a typed path (research, master plan §5.2) | Slider plus an editable amount box with numeric keypad; "Not sure" on every question | D1 | Decided |
| 22 | Progress visual | Site uses a ladder; PR-Bridge uses a 20-plank bridge | Ladder on the quiz result, bridge on Home | D3 | Decided |
| 23 | Spend categories | SH-BRD §11.3 has a short dictionary (Food, Travel, Shopping, Rent, Bills, Other) | Ten everyday categories (Food, Travel, Shopping, Bills, Rent, Family, EMIs, Health, Fun, Other), rolled up into plan buckets; users can remap | D4 | Decided |
| 24 | What the Monthly Roll pays for | PR-BRD defines the Roll; SH-BRD has no equivalent | Lifestyle overspend draws down the Roll. Essentials overspend is shown separately. Spend beyond the Roll is recorded as excess. The Roll never goes negative | D5 | Decided |
| 25 | Statement "suggested budgets" | SH-BRD §11.6: 6-month category averages become budgets. SH-BRD §12: no user-set category budgets | The parser returns the averages as a pattern. How the app uses them alongside the plan is pending | — | Open (Q6) |
| 26 | Session length | JWT 30 minutes in SH-BRD vs longer-session norms | Keep 30-minute access tokens, plus a rotating 30-day refresh token with reuse detection | SH-BRD | Decided |
| 27 | Minimum age | Workbook bands start at 18; Shugyo is silent | Under-18s are blocked (DPDP needs verifiable parental consent). Over-60 is allowed, with benchmarks flagged "unsupported reference" (PR-BRD) | Master plan §2.3 | Sign-off |
| 28 | Quiz skip | Site quiz is required before results | The quiz is skippable. Home then shows a no-quiz bridge state and a "Find your money level" card | D2 | Decided |
| 29 | Early-access sign-ups | Site collects early-access sign-ups; import not specified | Invite them to the Android closed beta; they retake the quiz in the app. No web-quiz import in V1 | D16 | Decided |
| 30 | Workbook anchors vs its own formula | PR-XLSX City salary master stores 20 values ₹1,000 below `ROUND(Mumbai × factor / 1000) × 1000` (floating-point rounding of exact halves) | The engine uses the exact formula, which matches paisaroll.com. The export keeps the cached value for audit | Owner (2026-12-05) | Sign-off (Q8) |
| 31 | Engine rules the docs leave open | PR-BRD and PR-ID are silent or ambiguous on 11 rules (WS1-2 … WS1-12) | Follow the live paisaroll.com engine where it defines the rule; otherwise use a labelled engine extension. All built as `PROPOSED` config | Owner (2026-12-05) | Sign-off (Q9) |
| 32 | When the report-card grade first appears | Master plan §4 stage 9 says "from cycle 3"; SH-BRD §12.8 grades each category against the user's own 3-cycle average | First grade on the 4th salary day, against a full 3-cycle average. Until then the read says "building your baseline" | Owner (2026-12-06) | Decided |
| 33 | How a no-spend day is recorded | SH-BRD §12.5 colours ₹0 days as no-spend and §13 pays 5 coins each (8 a month); §10 counts a streak day only with an entry. Silent on how a day qualifies | The user taps "No spend today". It counts as that day's entry for the streak and earns the coins. A day with nothing logged earns nothing | Owner (2026-12-06) | Decided |
| 34 | Reversing a goal reward whose coins were spent | SH-BRD §13.4 reverses the reward within 30 days; silent when the coins are gone | Reverse only the coins still unspent. The balance never goes below zero (WS1-14) | Owner (2026-12-06) | Decided |
| 35 | P1: Layout fit | SH §5 "one page, no scroll"; SH §18.3 font scale 1.3× | Text scales to 200%; screens scroll | plan §5.1 rule 11, §5.4 (PRD §15) | Rule |
| 36 | P2: OTP input | SH §4.2 six OTP boxes | Single OTP field | plan §6 Auth (iOS 26 multi-box bugs) (PRD §15) | Rule |
| 37 | P3: Consent ticks | SH §4.2 ticks on the OTP screen; tick 2 "account and loan updates" | Separate P-Consent after OTP; "account messages"; 18+ tick added | consents §3, §4.1, §9; plan C6 (PRD §15) | Rule (legal sign-off) |
| 38 | P4: Wrong-OTP limit | SH §4.2: 3 wrong → 15-minute lock; stack research suggests 5 | SH value kept | plan C2 (business docs over research) (PRD §15) | Rule |
| 39 | P5: Balance meaning | SH §10.1 "total of all accounts and cash" | Spending money only; goal deposits leave the balance | §6.18 rule 2 (PRD §15) | Proposed (Q13) |
| 40 | P6: Goal reward check | SH §13.4 "balance ≥ goal amount" | Dropped (follows P5) | §7.6 rule 5 (PRD §15) | Proposed (Q13) |
| 41 | P7: Reveal share button | site "Send my plan on WhatsApp"; plan §3 F share card without amounts | "Share on WhatsApp" with identity + milestone only | plan §3 F (PRD §15) | Proposed (Q13) label |
| 42 | P8: Theme prices | site65 "50–150"; SH §13.5 Sunset 50, Royal Night 100 | 50 and 100 | SH names specific themes; site65 gives a range only (PRD §15) | Proposed (Q13) |
| 43 | P9: Voice entries | site65 "5 voice entries a day" free | Unlimited | plan §2.3; CL 10 (PRD §15) | Rule |
| 44 | P10: Amounts in the monthly read | SH §12.9 cards show amounts; plan §3 F share card has none | In-app cards may show the user's own amounts; share cards never | plan §3 F; SH §12.9 (PRD §15) | Rule |
| 45 | P11: Recent entries count | SH §10.3 last 2 | Last 5 | §6.6 (PRD §15) | Proposed (Q13) |
| 46 | P12: Export delivery | SH §14.2 email | In the app | consents §4.8 (PRD §15) | Rule |
| 47 | P13: Statement transactions | SH §11.6 "Save transactions with source = statement" | "Applied items only": keep the pattern summary plus what the user ticks on review (salary, bills, today's balance). Past transactions are never stored. An optional "Also add this cycle's spends" (off by default) adds only the ticked debits from this cycle. With no tracker yet, Apply sets it up from the statement (PRD §6.15). Every upload that reaches the parser counts toward the 5 a day (PRD §6.13). The owner first chose "Every transaction", then switched to this rule: storing every transaction would need contract, schema and consent changes and risks double-counting logged spends | site65 privacy ("only the summary is kept"); Q6 (PRD §15) | Owner (2026-12-12) | Decided |
| 48 | P14: Card bill "mark paid" | SH §11.4 creates an expense; PR-BRD §05 count purchases once | Ask whether card spends were logged; record payment or one spend | categories §8 (PRD §15) | Proposed (Q13) |
| 49 | P15: EMI calculator tip | SH §9 "Lenders usually prefer total EMIs under 40%" | Sentence dropped; loan buttons hidden; "Add as an EMI reminder" added | plan C6, §3 H (PRD §15) | Proposed (Q13) |
| 50 | P16: Money type names | SH §12.7 "Shopaholic", "Payday Splurger" | Renames proposed; SH names until sign-off | copy-style §6; plan §3 rule 5 (PRD §15) | Proposed (Q13) |
| 51 | P17: Offline scope | sync §1 entries only (expense, income) | "No spend today" marker and investment entries use the same outbox | §12.6 (PRD §15) | Accepted; added in contracts pass 2 |
| 52 | P18: Category remap offline | earlier draft of categories §5 (offline remap) vs sync §1 | Remap needs internet; cached map used for display | sync §1 (PRD §15) | Rule |
| 53 | P19: Monthly read last card | SH §12.9 "next month's goal target" | Next milestone (+ level-up teaser) | plan §5.2 "ends on next month's milestone" (PRD §15) | Rule |
| 54 | P20: Setup salary field | SH §10.1 always asks salary | Only when salary is unknown | plan §2.3 (PRD §15) | Rule |
| 55 | P21: Settings entry | SH §5 gear icon on Home | You tab | plan §4 navigation (PRD §15) | Rule |
| 56 | P22: Plus-only views | SH §12.4 Week/Year, §12.5 day map, §12.9 Wrap, §10.2 one goal, §11.4 bills | All free | plan §2.3; CL 10 (PRD §15) | Rule |
| 57 | P23: Coin redemption tiles | SH §13.2, §13.5 Plus month, memberships, score refresh | Hidden; freeze and themes only | plan C5, C6 (PRD §15) | Rule |
| 58 | P24: Splash promise | SH §4.1 "Loans, cards and your money" | PaisaRoll 3-card intro | plan §4 stage 0; C6 (PRD §15) | Rule |
| 59 | P25: Pre-sign-up analytics | earlier events draft (install ID) | Anonymous counters only | consents §10 option A (PRD §15) | Rule (legal sign-off) |
| 60 | Nudge job cadence | Master plan §6 schedules `nudges` at 21:00; plan §3 E and SH-BRD §14.1 let the user change the reminder time (PRD §10.4: 15-minute steps) | `nudges` runs every 15 minutes and reminds the users whose chosen time falls in that slot; `notifications-dispatch` sends queued pushes every 5 minutes | Follows from plan §3 E (editable reminder time) | Rule |
| 61 | Eating out and food delivery | Master plan §2.3 maps Food, which covered eating out, to Daily needs; SH-BRD §12.1 puts "Food orders" in Wants; the quiz's Lifestyle helper lists eating out | New category `eating_out` ("Eating out": restaurants, cafés, delivery, takeaway) in Lifestyle. Food keeps groceries, milk and tiffin in Daily needs. D4 becomes 11 categories; users can still remap | Owner (2026-12-06) | Decided |
| 62 | Account deletion: restore window | SH-BRD §14.1 "deletes personal data within 30 days"; draft PRD "no restore"; the contract has `POST /privacy/delete/cancel` | The account is switched off and signed out at once. Signing in within 30 days offers "Keep my account", which cancels the deletion. Everything is erased on day 30, and only then can the same number start a new account. Counsel confirms the wording | Owner (2026-12-06) | Decided |
| 63 | Entries dated in a closed cycle | SH-BRD §10.5 allows dates in the current cycle only; offline entries made before salary day can arrive after it | Entries dated in the cycle that just closed are accepted for 7 days after its close, whether made offline before the close or typed afterwards. That cycle's plan vs actual updates; its money type and grade stay locked; the monthly read notes the late entries | Owner (2026-12-06) | Decided |
| 64 | Marketing consent at sign-up | `prd-v1.md` §2 (out of V1), `consents.md` §2 and `regulatory-boundaries.md` §8: `marketing` defined but not shown in V1 | WS3 built an optional marketing tick on P-Consent ("Send me money tips and PaisaRoll news"), recorded in `docs/plans/status/WS-3.md` as an owner decision for M2 (2026-12-06) | The optional tick stays. Notice, P-Privacy switch and withdrawal added; copy changes to drop "money tips" (SEBI advice risk, **Proposed** copy); nothing promotional is sent until DLT promotional templates, preference scrubbing and a legal check are done | Owner (2026-12-07) | Decided |
| 65 | App orientation | WS3's app config locks portrait; the plan's standard is WCAG 2.2 AA, whose 1.3.4 allows a lock only when one orientation is essential | Portrait and landscape both supported; WS3 removes the lock; landscape is checked on every screen in QA (`accessibility.md` §2, §16) | Owner (2026-12-07) | Decided |
| 66 | Who gets the success haptic | Master plan §5.5 and PRD §3.3 rule 7: the reveal and a level-up only; PRD §7.6 rule 8 and §14.1 rule 6 also gave it to goal milestones, streak badges and check-ins | The reveal and a level-up only; the other moments keep their visual celebration and Toast (`motion-haptics.md` §6.5) | Owner (2026-12-07) | Decided |
| 67 | Share card content | Master plan §3 F: identity and next milestone; PRD §8.10 also had the money type name and this month's badges | Identity, tagline and next milestone name only; from P-MoneyTypeReveal, the money type name and its line instead (`components.md` ShareCard) | Owner (2026-12-07) | Decided |
| 68 | Repo visibility | Master plan C9: private repo | The owner wants to build in public | Public, source-available: all rights reserved, © PaisaRoll (`LICENSE`). Before the first push, the business source documents (`docs/business/source/`, except its index), `docs/infra/costs.md` and `docs/plans/accounts-checklist.md` are removed from git history and kept in the private `lackysingh20/paisaroll-business` repo. `data/benchmarks/v1/*.json` stays public because the app ships it. The engine's workbook check runs only where the private repo is checked out. CLAUDE.md files stay as they are | Owner (2026-12-07) | Decided |
| 69 | Name characters | SH-BRD §4.3 and `prd-v1.md` §5.5, §10.3: "2–50 letters and spaces". That refuses common Indian and Christian names such as D'Souza and R.K. Sharma, and Hindi names in Devanagari (D10: Hindi-ready) | 2–50 characters: letters (English, accented Latin or Devanagari), spaces, apostrophes (' and ’), full stops and hyphens, starting with a letter. Digits, @ and other symbols are still refused. Built in the contract (`UpdateMeRequest.name`) in contracts pass 2; WS3's app check and string follow once confirmed | Orchestrator proposal (contracts pass 2, 2026-12-07); WCAG 3.3 and plan §5.1 "collect less, never block a real answer" | Proposed |
| 70 | A spend on a day marked "No spend today" | CL 33 says how a no-spend day is recorded and paid; it is silent when an expense dated that day is added afterwards (engine-spec §12.3 rule 4, §19 G13; WS1-33) | The mark is cleared and that day's no-spend coins are reversed under the CL 34 rule (unspent coins only; the balance never goes below zero). The streak day stays counted, because the tap was logged that day. This applies to an expense added later that day, backdated from a later day, or arriving as a late entry under CL 63 | Owner (2026-12-10) | Decided |
| 71 | Quiz slider steps | `prd-v1.md` §4.3 and PQ-4 propose salary steps of ₹1,000 to ₹50,000, ₹5,000 to ₹2,00,000 and ₹25,000 to ₹10,00,000, and expense steps of ₹500; paisaroll.com's quiz (`levelquiz.js`) uses different scales | The app's sliders use the site's scales, for parity, in one config table. The typed amount box still accepts any whole rupee in range. WS7 extracted the steps from `levelquiz.js` (checked against the live file on 2026-12-11); they are in `prd-v1.md` §4.3 | Owner (2026-12-10) | Decided |
| 72 | How the quiz asks for age | paisaroll.com's quiz uses an age slider from 18 to 60; `prd-v1.md` §4.3 proposes a number field with "Prefer not to say", 18–100; plan §2.3 allows over-60s with benchmarks flagged "unsupported reference" | A number field (2–3 digits) plus a "Prefer not to say" chip, accepting 18–100. Under 18 blocks (J20). "Prefer not to say" is unknown and makes the result provisional. A slider capped at 60 can't record an over-60 age, and exact values need a typed path (plan §5.1 principle 3) | Owner (2026-12-10) | Decided |
| 73 | Counting salary days for the first grade | CL 32 says the first grade comes on the 4th salary day against a full 3-cycle average, without saying whether the setup day counts; the engine grades a closed cycle against the 3 full cycles before it | Salary days are counted from after tracker setup: the setup day is never salary day 1, even when setup falls on a salary day. First grade on the 4th salary day; one later if the user joined mid-cycle (engine-spec §13, vectors GR-1, GR-1a) | Owner (2026-12-10) | Decided |
| 74 | Day map with no plan | The contract's `DayCell.band` has `no_spend`, `nothing_logged`, `light`, `medium`, `dark`, `future`; the engine's proposed R10 bands a day against the daily plan and had an `unavailable` band when there is no plan; PRD §8 and SH §12.5 use fixed amounts | The engine returns the contract's keys. With a plan, R10 applies (pending R-table sign-off). With no plan, the fixed SH amounts apply: below ₹300 light, ₹300–₹799 medium, ₹800 or more dark. No `unavailable` band; the map is never blank | Owner (2026-12-10) | Decided |
| 75 | No-spend cap after a cleared day | CL 70 clears a no-spend mark and reverses only the coins still unspent (CL 34); the 8-a-month cap (SH §13.3) is silent on cleared days | The cap counts days whose coins stand. A cleared day frees its slot only when all its coins were taken back; if any had been spent, it still counts. A cleared day never counts towards the No-Spend Hero badge | Owner (2026-12-10) | Decided |
| 76 | What a signed-in account may do during the deletion wait | CL 62 switches the account off and offers "Keep my account" on sign-in, without saying what that session may do; `retention.md` §7.5 proposed a restricted session | While the account is `deletion_scheduled`, the session that sign-in creates may call only `GET /me`, `POST /privacy/delete/cancel` and `/auth/logout`. Every other secured route refuses with 403 `deletion_scheduled` | Owner (2026-12-10) | Decided |
| 77 | Crash reports before sign-up | `consents.md` rests crash diagnostics on `terms_privacy`, which only exists after sign-up; the intro and quiz run before it | Sentry runs from app launch, scrubbed, with no user ID before sign-in and IP not stored. Legal confirms the basis for pre-sign-up crash reports before release (a release gate) | Owner (2026-12-10) | Decided |
| 78 | Analytics distinct ID | `events.md` §2 uses the user UUID after opt-in; `observability.md` §6 proposed a random per-install ID (`consents.md` §12 C8) | The pseudonymous user UUID, set only after the user allows analytics. No install ID and no PostHog identity before sign-up | Owner (2026-12-10) | Decided |
| 79 | Invite code format | `prd-v1.md` §5.5 and PQ-14 propose 6 letters or digits; the API generates 8 characters (WS2 ADR 0200) | 8 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no 0/O/1/I), case-insensitive. An unknown code is ignored and never blocks sign-up | Owner (2026-12-10) | Decided |
| 80 | "₹ a day" in the N09 copy | `notifications.md` §2 N09 copy says "See today's ₹ a day" and "Your ₹ a day is ready"; §5 criterion 6 says no push text includes "₹ a day or any rupee amount" | Read as: never the ₹-a-day *amount*. The feature's name stays in the N09 copy as written; the G2 check refuses any digits after ₹. It is sent only on a first salary day with no month to read, since §3's merged copy replaces it otherwise | WS6 (2026-12-15) | Proposed |
| 81 | Engine rules the docs leave open (tracker, coins, insights) | SH-BRD §10–§13 and the PaisaRoll docs are silent or ambiguous on WS1-13 … WS1-41 (balance timing, coin caps, money-type edges, goal tips, report-card details, ties) | Each built as labelled `PROPOSED` config in `packages/engine`, as listed in `open-questions.md` Q9. WS1-14, 33 and 39–41 are decided (CL 34, 70, 73–75). WS1-34, 35, 37 and 38 are open owner questions (Q29–Q32) | Engine-spec §19; WS1 | Sign-off (Q9) |
| 82 | Shugyo thresholds re-based on PaisaRoll's buckets (R1–R13) | SH-BRD §10.7, §12 and §13.3 assume a 50·30·20 split (Needs, Wants, Saved); PaisaRoll plans five spending buckets plus Emergency and Investing (master plan §2.3, D4, D5) | Each Shugyo threshold is restated against the user's own plan, as in the R1–R13 table in `open-questions.md` Q9. The orchestrator gave the go on R1–R12 (2026-12-06); R13 was added while building. All are `PROPOSED` in `packages/engine/src/analytics/config.ts` | Master plan §2.3 | Sign-off (Q9) |
| 83 | Deleting statement data after the late-entry window | `DELETE /statements/{id}/data` tombstones the statement's spends; CL 63 reopens a closed cycle for 7 days, but nothing said whether a deletion after that window moves the closed cycle (PR-Cat §7 rule 6 "final at cycle close") | Never. Once the window shuts (salary day + 6) the closed cycle is final: its stored read, D5 Roll and the next cycle's Roll opening don't change; only the live balance moves. Inside the window, `applyLateEntries` runs as for any late entry (WS-6.md option a) | Owner, 2026-12-20 | Decided |
| 84 | P-Welcome text after refresh-token reuse | `journeys.md` J11 E said "For your safety, please log in again."; `prd-v1.md` §4.2 lists only "You've been logged out. Log in to carry on." for a server-ended session (WS7 builds it for `refresh_reused` too) | The PRD text: "You've been logged out. Log in to carry on." J11 E updated | Owner, 2026-12-20 | Decided |
| 85 | Screen-reader focus on P-Welcome with a banner | `accessibility.md` §3.4: a new screen focuses its heading; the P-Welcome banner says why the user is there | Focus goes to the banner when one shows, else to the promise heading. Added to §3.4 as the one exception | Owner, 2026-12-20 | Decided |
| 86 | Statement merchants vs Eating out | CL 61 moved delivery and restaurant words to Eating out for typed entries; the statement parser's merchant list still put Swiggy, Zomato and the chains under Food | Swiggy and Zomato → `eating_out`; Swiggy Instamart stays `food` (groceries); Domino's, McDonald's, KFC and Starbucks → `eating_out`. The parser tests that asserted `food` for them now assert `eating_out` | Owner, 2026-12-20 | Decided |
| 87 | Who may adjust coins (A-06) | `prd-v1.md` §13.1 proposes support within ±500; `auth-sessions.md` §8 and the admin contract say admin only | Admin only in V1 (WS-10 open question 1) | Owner, 2026-12-20 | Decided |
| 88 | What A-05 "retry" does | `prd-v1.md` §13 lists a retry on privacy requests; the status enum has no `failed` state | Retry re-queues an export that is past `dueBy` while still `queued` or `processing` (WS-10 open question 6, CC-1 B) | Owner, 2026-12-20 | Decided |
| 89 | When the I05 statement-suggestion card shows | `journeys.md` says "weeks 2–3, sparse logging" with no threshold | Tracker days 8–21, when fewer than 4 of the last 7 days have an entry; at most once per 30 days (WS-7 recommendation) | Owner, 2026-12-20 | Decided |
| 90 | Who builds the I09 invite sheet | The I09 sheet sets the `invite_prompt` moment that the Home invite card waits for, but no brief owned it | WS8 builds it next batch, with P-Referral; the Home invite card (WS7) turns on once it records the moment | Owner, 2026-12-20 | Decided |
| 91 | Batch 5 lane choices marked PROPOSED | WS-7, WS-8 and WS-10 status sections (2026-12-22) list choices the docs don't settle | Accepted as built: A-05 retry double-click rule (same person, same reason, still queued: no second audit row); P-CheckIn and P-MonthlyRead choices; I09 sheet choices (skipped offline; its Invite also marks Home's invite card seen); I05 card choices (last-shown date per phone; hidden after a successful upload). Admin retry also builds that export at once (next batch) | Owner, 2026-12-22 | Decided |
| 92 | App art until the commissioned art arrives | `art-direction.md` §2.1 and §15 item 2: the site's 3D files "can't be used as delivered art"; Plan D15 commissions new art | Use paisaroll.com's existing art (mascot, town, 3D icons) in the app as interim art, subject to the owner confirming the rights; send `art-direction.md` to an artist in parallel | Owner, 2026-12-22 | Decided (rights to confirm) |
| 93 | Icon set on iOS | `brand-and-tokens.md` §7 Proposed row; the app used SF Symbols through `expo-symbols` | Material Symbols Rounded on Android and iOS everywhere except the iOS system tab bar, which keeps SF Symbols | Owner, 2026-12-22 | Decided |
| 94 | Motion rows marked Proposed | `motion-haptics.md` §5–6 Proposed rows (no rolling counters, no shake, no coin bursts, no auto-advance, reveal and level-up timelines) | Accepted as written | Owner, 2026-12-22 | Decided |
| 95 | Which goal deposits send N15, and N20 after them | `notifications.md` N15/N20 say "background event only"; G9 keeps in-app deposits to the in-app celebration | A deposit is background when it reaches the server more than 5 minutes after its recorded time; N20 follows a level rise caused by such a deposit | Owner, 2026-12-22 | Decided |
| 96 | Voice mic without on-device speech recognition (Q15) | `store-policies.md` §8; `consents.md` §2 | Show the mic only where on-device recognition is available; typed entry everywhere else | Owner, 2026-12-22 | Decided |

## Adding a conflict

Add a row with the next number. Name the exact sections in conflict, the resolution and its basis. Put anything not yet decided in `open-questions.md` too.
