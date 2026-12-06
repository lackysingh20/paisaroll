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
| Q6 | How should a statement's 6-month category averages (Shugyo "suggested budgets", §11.6) relate to the PaisaRoll plan? | Shugyo §12 says there are no user-set category budgets; PaisaRoll plans come from the engine | Show the averages as "your usual spend" on the pattern screen. Use them to pre-fill salary, salary day and bills, but leave the plan unchanged | Product | Open |
| Q7 | Where is paisaroll.com's DNS hosted (registrar or DNS provider)? | WS4 needs it to add `api.`, `admin.`, `.well-known` and the deletion pages, ideally in Terraform | — | Owner | Open |
| Q8 | Should the business correct 20 cached anchor values in the workbook? On 20 of 405 City salary master rows (Kolkata, Jaipur, Nagpur, Surat; factor 0.7; exact halves), the stored value is ₹1,000 below the sheet's own formula `ROUND(Mumbai × factor / 1000) × 1000`. Example: ₹45,000 × 0.7 = ₹31,500 → ₹32,000, but the workbook stores ₹31,000 | The engine needs one rule | The engine uses the exact formula, which matches paisaroll.com (owner approved). The business corrects the cells in the next workbook version | Business | Open |
| Q9 | Sign off the engine rules that the docs leave open. They follow the live site (owner decision, 2026-12-05) or are engine extensions; see the table below | Release gate: every scoring rule needs sign-off | As listed below, all built as `PROPOSED` config | Business + financial professional | Open |
| Q10 | Statement-parser limits | Bigger limits cost memory and time on Cloud Run | 50 pages, 20 s parse time, 1 GiB parse memory, all configurable. Cloud Run: concurrency 2, 2 GiB | Owner | Open |
| Q11 | Infrastructure values awaiting a decision (full list in `infra/README.md`) | Needed before the first apply | GCP project IDs as proposed. Staging hostnames as proposed. Monthly budgets ₹40,000 prod and ₹10,000 staging. Per-IP limits 1,200/min overall and 30/min on OTP; staging starts in log-only mode. Privacy job runs hourly | Owner | Open |
| Q12 | Admin sign-in (D18 is still open): a Google Workspace / Cloud Identity organisation on paisaroll.com, or personal Gmail accounts on an allow-list? | Decides how IAP is set up. Also: without a GCP organisation, Google's always-on `_Required` audit-log bucket can't be pinned to India, and CERT-In expects logs kept in India for 180 days (`docs/engineering/observability.md`) | Workspace or free Cloud Identity organisation on paisaroll.com. The Gmail fallback works but needs one manual OAuth-client step in the console and leaves the audit-log location open | Owner | Open |
| Q13 | Sign off the product rules the docs leave open: 63 items (PQ-1 … PQ-63; PQ-21 and PQ-51 are now decided, conflict-log 33 and 62) and the proposed product conflict resolutions (P5, P6, P7, P8, P11, P13–P16 = conflict-log 39–50). P3 and P25 also need legal sign-off | Each is built as labelled config or copy until signed off (plan §2.4) | As listed, with reasons, in `docs/product/prd-v1.md` §16.2 and §15 | Business | Open |
| Q14 | EAS needs two Google service-account keys: one for Play Console submission and one for FCM push. The plan says no service-account keys anywhere | Store submission and Android push can't work without them. New Google Cloud organisations block key creation by default, so an exception may be needed | Allow exactly these two keys, each on a dedicated least-privilege account, held only in EAS's credential store (never in git or CI), rotated yearly, with an ADR recording the exception | Owner | Open |
| Q15 | Voice entry on phones without on-device speech recognition for the language: hide the mic, or allow cloud recognition? | Audio must not reach PaisaRoll or a third party without consent (`store-policies.md` §8; `consents.md` §2). Hiding the mic narrows a V1 feature (C3) on some phones | Show the mic only where on-device recognition is available; typed entry everywhere else | Owner, legal | Open |
| Q16 | Play's financial-features declaration lists "Rewards, points… and other incentives". Do coins fall under it? | A wrong declaration can hold up review (`store-policies.md` §9) | Declare it if Play's help text covers in-app points with no cash value; record the reason either way (coins: plan §3 rule 7) | Owner, legal | Open |
| Q17 | Engine readings the sources leave open: `engine-spec.md` §19 G5, G7, G9 (tile strength), G11–G14, G19, G21, G22 and G26–G29, and the change requests in §20 (D-2, D-4 to D-10, D-12, D-14 to D-16, D-18, D-22) | WS1 builds each as config or keeps the site's behaviour until answered (CL 31) | The "Proposed" column of each row | Owner, business | Open |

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

## Adding a question

Add the next `Q` number. Say why it matters and give a labelled proposal. Link the conflict-log row if one exists.
