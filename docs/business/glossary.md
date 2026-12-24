# Glossary

Shared words for the business, product, design and engineering teams. Use these terms in code, copy and docs. For IDs such as P-Home, D5 or N12, see [the glossary of IDs](../glossary.md).

## Product terms

| Term | Meaning |
|---|---|
| **Identity** (money level) | One of five levels the quiz assigns: The Rookie → The Grinder → The Strategist → The Money Master → The High Roller. Caps decide it, never income alone. Names live in config |
| **Score** | The engine's hidden internal number behind an identity. **Never shown to users and never returned by the API** |
| **Cap** | An eligibility limit on identity, defined in `PaisaRoll_V1_Financial_Identity.md`. The most restrictive cap wins |
| **Provisional** | A result built on one or more "Not sure" answers. Shown with a label. Unknown is never treated as zero |
| **Unassessable** | Too many unknowns to give a result |
| **Ladder** | The visual of the five identities on the quiz result screen |
| **Bridge** | The 20-plank story visual on Home. Planks fill by identity; the next plank is highlighted |
| **Plank** | One step of the bridge. Users never see plank counts as numbers |
| **Obstacle** | The bridge's highest-priority real gap (e.g. no emergency fund) |
| **No-quiz state** | Home for users who skipped the quiz: 8 planks, obstacle "Spends money without a clear monthly plan", plus a "Find your money level" card |
| **Plan** | This month's salary split into plan lines |
| **Plan line** | Essentials · Emergency · Lifestyle · Monthly Roll · Investing |
| **Monthly Roll** (Roll) | A small monthly cushion. Lifestyle spend above plan draws it down (D5). It never goes negative, and any balance carries forward |
| **Excess** | Spend beyond the Roll balance. Recorded, never taken from emergency or investment money |
| **Category** | An everyday spend label: Food, Travel, Shopping, Bills, Rent, Family, EMIs, Health, Fun, Other |
| **Bucket** | Where a category rolls up: Home & Bills, Daily needs, Family, Loans & EMIs (all part of Essentials) and Lifestyle. Users can remap categories |
| **Planned vs actual** | What the plan set aside vs what really happened. Stored separately; a planned investment never counts as done |
| **₹ a day** | How much the user can spend per day until the next salary |
| **Left until salary** | Balance available until salary day |
| **Cycle** | Salary day to the day before the next salary day |
| **Salary day** | When salary is expected. The cycle closes and the monthly read appears |
| **Milestone** | The next concrete target that moves the user up a level, with an ETA (e.g. "₹50,000 emergency fund → The Strategist, ~7 months") |
| **Next steps** | The top three recommendations, one highlighted |
| **Streak** | Consecutive days with at least one entry |
| **Freeze** | Bought with 50 coins; hold at most 2. Applied automatically on a missed day. No repair after a break |
| **Coins** | Closed-loop rewards. No cash value, can't be bought, never linked to loans. 200/day cap; expire after 12 months, first in, first out (FIFO). The name is a placeholder (Q4) |
| **Badge** | Goal Achiever, 7-Day Streak, No-Spend Hero, ₹10K Saver, A Grade, Squad Builder |
| **Wrap theme** | Visual theme for the monthly read and share card, redeemable with coins |
| **Monthly read** | Wrap-style story cards on salary day. The name is a placeholder: "Your month" (Q4) |
| **Weekly check-in** | Short weekly review. Timing proposed: Sunday 7pm (Q3) |
| **Money type** | One of 15 spending personalities, revealed after enough data (10 entries / 15 days) |
| **Report grade** | A–D per category vs the user's own 3-cycle average. Shown from cycle 3 |
| **Day map** | Day-by-day spend heatmap for the cycle |
| **Plus** | Paid tier (₹99/month, ₹599/year). Built but switched off at launch; its features are free meanwhile |
| **Partner products** | Loans, credit score, cards. Phase 2 only; shown after 3 months of saving, clearly labelled |

## Data and engine terms

| Term | Meaning |
|---|---|
| **Paise** | Integer hundredths of a rupee. All money in code and storage is paise; screens show rounded ₹ with Indian grouping (₹1,00,000) |
| **Salary anchor** | One of 405 benchmark rows in the workbook's City salary master |
| **City factor** | Cost-of-living adjustment for one of 15 cities |
| **Benchmark version** / **engine version** | Stamped on every assessment, so results can be traced and recalculated |
| **Unsupported reference** | Benchmark flag for profiles outside the workbook's range (e.g. over 60) |

## Platform and compliance terms

| Term | Meaning |
|---|---|
| **DPDP** | India's Digital Personal Data Protection Act 2023 and its 2025 Rules |
| **CERT-In** | India's cyber-incident agency. Report incidents within 6 hours; keep logs for 180 days in India |
| **DLT** | TRAI's registry for SMS headers and templates, needed for OTP SMS |
| **CCPA** (India) | Central Consumer Protection Authority. Its 2023 guidelines list 13 dark patterns we must avoid |
| **IAP** | Google Identity-Aware Proxy, which guards the admin console (Google sign-in plus an allow-list) |
| **WIF** | Workload Identity Federation: GitHub Actions reaches GCP without stored keys |
| **Outbox** | The app's encrypted local queue of entries waiting to sync |
| **Orchestrator** | The session that owns the plan, contracts, schema, tokens and root config, and reviews every workstream |
| **Workstream (WS)** | A parallel build stream with exclusive paths, a brief and a status file |
