# Engine spec: `@paisaroll/engine`

> Owner: orchestrator · Implemented by WS1 in `packages/engine` · Spec date 2026-12-07 · Status: the orchestrator's reading of the sources. Where it differs from WS1's code, §20 lists the difference; neither side changes until the owner decides.

This is the exact, testable rule book for the money engine. Every rule names its source. A rule with no label is stated in that source. Labels mark everything else (§0.3).

---

## 0. How to read this spec

### 0.1 Source keys

| Key | Source | Notes |
|---|---|---|
| PR-BRD §nn | `docs/business/source/PaisaRoll_V1_BRD.docx` | Sections 01–08 |
| PR-ID §n | `docs/business/source/PaisaRoll_V1_Financial_Identity.md` | |
| PR-Bridge | `docs/business/source/PaisaRoll_Bridge_Story_Logic.docx` | |
| Workbook › Sheet!Cell | `docs/business/source/PaisaRoll_V1_Master_and_Tests.xlsx` (PR-XLSX), sha256 `07d6e20a1bb962da23d6f19b45e2c44197a616f9079e756454439bfd945dbac0` | Exported to `data/benchmarks/v1/*.json` |
| SH §n | `docs/business/source/Shugyo-BRD.pdf` | Earlier brand; cited only for rules PaisaRoll keeps |
| SH-J p.n | `docs/business/source/Shugyo-App-Journeys.pdf` | |
| SH-6.5 | `docs/business/source/Shugyo-Website-v6.5.html` (its demo script) | |
| Site | paisaroll.com `identity-engine.js` and `levelquiz.js`, vendored byte-identical at `packages/engine/test/parity/site/` (sha256 `65f29c58…`, `591d57ca…`) | Parity reference (owner decisions 3 and 5) |
| plan Cn / Dn / §n | `docs/plans/master-plan.md` | Decisions C1–C9, D1–D20; §2.3 derived rules |
| CL n | `docs/business/conflict-log.md` row n | Rows 30–34, 61 and 63 record the owner decisions of 2026-12-05/06 used here. Rows 35–59 are the PRD's product rulings (PRD §15) and this spec follows them; rows 39, 40, 47, 48, 49, 51 and 53 change engine behaviour |
| Q n | `docs/business/open-questions.md` | |
| WS1-n | `docs/plans/status/WS-1.md` on branch `ws1/engine`, open questions WS1-1 … WS1-36 | Each is built as config labelled `PROPOSED` |
| Owner-n | Same file, "Decisions recorded (owner, 2026-12-05)", items 1–6 | |
| R-table | WS1's table R1–R13 (R13 added while building): Shugyo's 50·30·20 thresholds re-based on PaisaRoll buckets | **Pending** business sign-off; no numbers are quoted here |
| Design | `docs/design/brand-and-tokens.md`, `docs/design/components.md`, `docs/design/research.md` | |
| Research | `docs/engineering/stack-research-2026-12.md` | |
| Parser doc | `docs/engineering/statement-parser.md` (WS5) | |
| PR-Cat §n | `docs/product/categories.md` | Product spec for categories, buckets and parser seeds; says this spec governs formulas |
| PRD §n | `docs/product/prd-v1.md` | |
| Sync doc §n | `docs/engineering/offline-sync.md` | Entry date window, logged day, clock correction |

### 0.2 Precedence

1. The owner's decisions: plan §2 (C1–C9, D1–D20), the rules derived in plan §2.3, and the owner decisions recorded in CL 30–34, CL 61, CL 63 and Owner-1…6.
2. PaisaRoll docs of 3 Dec (PR-BRD, PR-ID, PR-Bridge, PR-XLSX).
3. Site.
4. SH-6.5.
5. SH-BRD and SH-J.

Source: plan C2; CL "How conflicts are resolved". Owner-1 adds: where the PaisaRoll docs are silent, the engine follows Site, as config labelled `PROPOSED`.

### 0.3 Labels

| Label | Meaning | Sign-off |
|---|---|---|
| *(none)* | Stated in the cited source | — |
| **PROPOSED (site)** | The PaisaRoll docs are silent; the rule follows Site (Owner-1) | Q9 |
| **PROPOSED (engine)** | Neither the docs nor Site settle it; an engine extension or this spec's proposal | Listed in §19 for `open-questions.md` |
| **derived (plan §2.3) — business sign-off** | A Shugyo rule remapped onto PaisaRoll buckets | CL 4–6 |
| **derived example (plan D5)** | A worked example computed from the rules, not quoted | — |
| **seed — extend from data** | Dictionary words added without a business source | WS1 curates `data/categories/v1` |
| **R-table, pending** | Value waits for the R1–R13 re-basing table | Business sign-off (orchestrator gave the go to build, WS-1.md decision 7) |

All `PROPOSED` and `R-table` values live in versioned config (Q preamble: "engineering builds it as config"), never as literals in logic.

---

## 1. Purpose, principles, units, versioning, layout

### 1.1 Purpose

The engine turns quiz answers and tracker data into: salary benchmarks; the monthly plan; the identity (from a hidden score and caps); recommendations; the bridge stage and obstacle; the next milestone; tracker numbers (balance, left until salary, ₹ a day, plan vs actual); habits (streak, freeze, coins, referral eligibility); goal targets; insights; parsed text entries; EMI; INR formatting. It runs on the phone (offline quiz, plan, parser) and on the API (plan §6 engine table and architecture). Coins, streaks and referrals are server-authoritative; the phone shows them as pending until synced (plan §6 "Offline sync").

### 1.2 Principles

1. **Pure.** No I/O, no clock, no randomness, no time zone, no `Intl` (plan §6 "pure TS, no I/O"; plan §5.4 own formatter). Callers pass `today` and times.
2. **Deterministic.** The same inputs, `ENGINE_VERSION`, `benchmark_version` and config give byte-identical outputs on Hermes and Node (plan §6: one engine on phone and server).
3. **Money is integer paise** (plan §3 rule 4; PR-BRD §05 "paise precision"; SH §16). Branded `Paise`, checked with `Number.isSafeInteger` (Research §9).
4. **Unknown is not zero** (PR-BRD §01 inputs; plan §3 rule 2). An unknown makes the result provisional; it never adds or removes money.
5. **The score never leaves the engine's internal result** (plan §3 rule 1). The public result type carries no score, weight, threshold, points, rank, level or plank count, enforced at compile time (WS1 M2 guard) and by a runtime key scan.
6. **Keys, not copy.** The engine returns keys and amounts; strings live in i18n (D10). Site wording is the i18n reference (WS-1 notes).
7. **Config, not literals.** Every rate, multiple, threshold and `PROPOSED` value is in versioned config.

### 1.3 Units and rounding

| Rule | Detail | Source |
|---|---|---|
| Money | Integer paise in every input, output and intermediate | plan §3 rule 4 |
| Rates | Basis points (`Bps`): 15% = 1500 | WS1 `money.ts` |
| Rate × amount | `percentOf(a, bps) = roundHalfUp(a × bps ÷ 10000)`, integer arithmetic | Matches Site `pct(p, r) = Math.round(p × r / 100)` for whole percentages |
| Where rounding happens in the plan | Only on each `rate × S` term; the rest is exact `min`, `max` and subtraction, so plan lines always sum exactly (investment is the remainder) | PR-BRD §03 |
| Display | Whole rupees, half away from zero; never round before calculating | PR-BRD §05 "display rounded rupees"; Site `levelquiz.js` `inr` uses `Math.round(Math.abs(n))` |
| ₹1,000 rounding | **Only** for city salary anchors (`ROUND(Mumbai × factor / 1000) × 1000`). Never for user salaries, plans or targets | Workbook › Rules!B8 = 1000 ("Model convention"); Read me!B11 "Salary anchors rounded to nearest INR 1,000; cash to paise in implementation" |
| Comparisons | Ratios and multiples compare by integer cross-multiplication (`M × 10000 ≤ ref × 11000`, `E < 3 × S`), never through rounded values | plan §3 rule 3 "classify on the unrounded internal score" |
| Split for display | Parts that must add up (bars, shares) use the largest-remainder method | Research §9 |
| Dates | Calendar dates are `YYYY-MM-DD` in Asia/Kolkata; times are stored in UTC | plan §6; `docs/engineering/api.md` rule 7 |

### 1.4 Versioning

| Stamp | Meaning | Source |
|---|---|---|
| `ENGINE_VERSION` | Semver exported by the package. Major: a changed output for the same input. Minor: new outputs. Patch: no output change | plan §6 data model ("assessments: engine/benchmark version") |
| `benchmark_version` | `"v1"` = `data/benchmarks/v1/*.json`, each carrying the workbook sha256 above. A new workbook is a new folder; files are never edited in place | WS1 M1; glossary |
| `config_version` | **PROPOSED (engine).** Identifies the set of `PROPOSED`/R-table values in force, so a result can be traced to the values that produced it | Q preamble |

Every stored assessment and monthly plan carries all three. The engine recomputes on the PR-BRD §04 triggers (§5.4) and at each salary cycle; history is kept (PR-BRD §05).

### 1.5 Module layout

Logical modules and the files WS1 already uses (`packages/engine/src`). WS1 owns the paths; this table is not a request to rename.

| Module | File(s) | Contents | Spec |
|---|---|---|---|
| format | `money.ts` | `Paise`, `Bps`, rounding, `formatInr`, `formatInrCompact`, `amountToWords` | §16 |
| benchmarks | `benchmarks.ts` | City and age lookup, anchors, salary band, reference essentials, flags | §3 |
| plan: allocation | `allocation.ts` | `allocate` | §4 |
| plan: roll + emergency | `roll.ts`, `allocation.ts` | Roll close, EF completion, D5 attribution | §5 |
| plan: score | `assessment/score.ts` | Components, N/A normalisation | §7 |
| plan: identity | `assessment/identity.ts` | Bands, caps | §8 |
| plan: milestone | `assessment/milestone.ts` | Next identity, actions, ETA | §8.6 |
| plan: recommendations | `assessment/steps.ts` | Top 3 | §9 |
| plan: bridge | `assessment/bridge.ts`, `bridge-scene.ts` (subpath `@paisaroll/engine/bridge-scene`, render-only) | Stage key, obstacle; plank table | §10 |
| plan: orchestration | `assessment/assess.ts`, `answers.ts`, `facts.ts`, `config.ts`, `types.ts` | `assess()`, answers model, config, public vs internal types | §2 |
| categories | `categories.ts`, `data/categories/v1/categories.json` | Category → bucket, keywords | §6 |
| tracker | `tracker.ts`, `dates.ts` | Cycle, entry date window, balance, salary credit, outdated, left until salary, ₹ a day | §11 |
| habits | `habits/streak.ts`, `habits/coins.ts`, `habits/no-spend.ts`, `habits/referral.ts` | Streak + freeze, coin ledger, no-spend tap, referral predicate | §12 |
| goals | `goals.ts` | Targets, milestones, reward checks | §12.1 |
| insights | `insights.ts`, `analytics/buckets.ts`, `analytics/grade.ts`, `analytics/money-type.ts`, `analytics/goal-tip.ts`, `analytics/cycle.ts`, `analytics/config.ts` | Days of work, vs usual; bucket health, day-map bands, grade, money type, goal tip (R-table values pending) | §13 |
| parser | `parser.ts` | Hinglish/English text entries | §15 |
| emi | `emi.ts` | EMI and presets | §16.1 |

Statement-PDF detection runs in Python (`apps/statement-parser`, WS5), not in this package (§14).

---

## 2. Public interfaces

TypeScript-like signatures. Names follow WS1's code where it exists. Amounts are `Paise`; dates are `LocalDate` (`YYYY-MM-DD`, IST).

### 2.1 Answers: known, unknown, not applicable

```ts
type Answer<T> =
  | { status: 'known'; value: T }
  | { status: 'unknown' }          // "Not sure" (D1)
  | { status: 'not_applicable' };  // "No family to cover", "No one depends on my income", "No loan"

interface QuizAnswers {            // PR-BRD §01 "Inputs", five screens
  age: Answer<number>;             // whole years; under 18 is blocked by the app (plan §2.3)
  city: Answer<string>;
  salary: Answer<Paise>;           // monthly in-hand
  extraIncome: Answer<Paise>;      // shown separately; never in targets (PR-BRD §02)
  expenses: {
    homeBills: Answer<Paise>; dailyNeeds: Answer<Paise>; family: Answer<Paise>;
    emis: Answer<Paise>; lifestyle: Answer<Paise>;
  };
  insurance: {
    selfHealth: Answer<boolean>; familyHealth: Answer<boolean>; term: Answer<boolean>;
    premium: Answer<Paise>;        // monthly premiums; part of M (PR-BRD §03)
  };
  emergencyFund: Answer<Paise>;    // liquid balance, excluding long-term investments (PR-BRD §01 screen 4)
  monthlyInvestments: Answer<Paise>; // actual, excluding emergency and Roll (PR-BRD §01 screen 5)
}
```

Rules:

1. For an amount, `not_applicable` is a confirmed ₹0 (no loan → no EMI; PR-BRD §02 "no loan → no EMI allocation").
2. For insurance, `not_applicable` removes that component's weight (PR-BRD §06 "Exclude genuinely N/A weights").
3. Own health cover always applies: `selfHealth: not_applicable` is read as `unknown` (**PROPOSED (site)**, WS1-5).
4. `unknown` is never shown or stored as ₹0. Where the site's arithmetic needs a value, the engine follows the site (CL 31): an unknown expense is left out of M and an unknown emergency balance is computed as ₹0 (§4.1 rules 1 and 3). Every output that depends on it is flagged and provisional (§7.2, §8.3), and a bucket whose answer is unknown has no planned amount (`null`, §11.6).

### 2.2 Assessment

```ts
function assess(answers: QuizAnswers, opts?: {
  rollOpening?: Paise;   // actual Roll balance; omitted at quiz time (treated as ₹0 for allocation)
  rollSpend?: Paise;     // this cycle's Roll draw (D5), when known
  config?: AssessmentConfig; benchmarks?: BenchmarkData;
}): { result: AssessmentResult; internal: AssessmentInternal };

interface AssessmentResult {          // safe to return and sync
  identity: 'rookie' | 'grinder' | 'strategist' | 'money_master' | 'high_roller';
  provisional: boolean;
  reasons: { cap: CapKey; confirm: boolean }[];   // binding caps, for the personal reason
  plan: PublicPlan; next: NextMilestone; steps: Step[];
  bridge: { stage: 'no_quiz' | IdentityKey; obstacle: ObstacleKey | null };
  flags: AssessmentFlag[]; benchmarkVersion: string;
}
interface PublicPlan {
  essentials: Paise; emergency: Paise; lifestyle: Paise; roll: Paise; investment: Paise;
  deficit: Paise; emergencyTarget: Paise; rollCap: Paise; emergencyComplete: boolean;
  extraIncome: Paise; rollClosing?: Paise; rollExcess?: Paise;
}
interface AssessmentInternal {        // stored server-side for audit; never returned (plan §6 data model)
  score: number;                      // 0–100, unrounded
  baseIdentity: IdentityKey; caps: Cap[];
  components: Record<'cashflow'|'health'|'term'|'emergency'|'investments'|'lifestyle', ScoreComponent>;
  reference: BenchmarkReference;
}
type ComponentStatus = 'ok' | 'unknown' | 'not_applicable' | 'unassessable' | 'deficit';
```

Forbidden public keys at any depth: `score`, `scores`, `weight(s)`, `threshold(s)`, `points`, `level`, `rank`, `planks`, `anchors`, `components` (WS1 `types.ts`; `docs/engineering/api.md` rule 2).

### 2.3 Other public functions

```ts
// Benchmarks (§3)
resolveCity(name: string): City | null;
ageBand(age: number): AgeBand | null;
salaryAnchors(age: number, city: City): [Paise, Paise, Paise] | null;          // A, C, P
classifySalary(s: Paise, anchors): 'below_affordable'|'affordable'|'comfortable'|'premium';
referenceEssentials(age: number, city: City, s: Paise): { amount: Paise | null; flags: ReferenceFlag[] };

// Plan (§4, §5)
allocate(i: { salary: Paise; mandatory: Paise; emergencyBalance: Paise; rollOpening: Paise }, rules): Allocation;
closeRoll(i: { opening: Paise; contribution: Paise; spend: Paise }): { closing: Paise; excess: Paise };
attributeCycle(a: CycleActuals): CycleAttribution;                           // D5

// Categories (§6)
bucketOf(c: CategoryId, remaps?: BucketRemaps): BucketId;
categorize(words: string[]): CategoryId;
rollUp(entries: { category: CategoryId; amount: Paise }[], remaps?): Record<BucketId, Paise>;

// Tracker (§11)
cycleOf(today: LocalDate, salaryDay: 1..31): { start; end; nextSalary };
entryDateStatus(entryDate: LocalDate, receivedOn: LocalDate, salaryDay): 'current'|'late_closed'|'cycle_closed'|'entry_date_in_future';  // §11.7
LATE_ENTRY_DAYS = 7;  // CL 63: the closed cycle takes entries received up to salary day + LATE_ENTRY_DAYS − 1 (CL 63, CL 83; G26)
salaryCreditDue(salaryDate: LocalDate, loggedOn: LocalDate[]): boolean;  // days with an expense or a "No spend today" marker (§11.3; §20 D-24)
currentBalance(x: BalanceInput): { balance: Paise; credited: LocalDate[]; skipped: LocalDate[]; outdated: boolean };
  // BalanceInput: { balance: { amount; setOn; setAt }; salary; salaryChanges?: { on: LocalDate; amount: Paise }[]; salaryDay; today;
  //   entries: { kind: 'expense'|'income'; amount; on; loggedOn; loggedAt }[]; noSpendLoggedOn?: LocalDate[] }
  // salaryChanges: a change applies from the next salary day (SH §10.7). noSpendLoggedOn: every "No spend today" tap,
  // cleared ones included (CL 70), for the salary-credit look-back (CL 33)
leftUntilSalary(x: { balance: Paise; billsDue: Paise; setAsideRemaining: Paise }): Paise;
perDay(left: Paise, today: LocalDate, salaryDay): { perDay: Paise; daysToSalary: number; updateBalance: boolean };
planVsActual(plan, actualByBucket): Record<BucketId | PlanLine, { planned: Paise | null; actual: Paise }>;

// Habits (§12)
closeDay(s: StreakState, active: boolean): { state; outcome: 'extended'|'frozen'|'broken'|'idle'; weekCompleted: boolean };
noSpendCheck(x: { day: LocalDate; today: LocalDate; expenseDays: LocalDate[] }): { ok: true } | { ok: false; reason: 'not_today'|'has_expenses' };  // §12.3
buyFreeze(s: StreakState, coinsAvailable: number): { ok: true; state; coins: 50 } | { ok: false; reason: 'max_held'|'insufficient_coins' };
earn(ledger, req): { coins: number; entry: CoinEarnEntry | null; limit?: 'once'|'per_ref'|'per_month'|'daily_cap' };
spend(ledger, req): { ok: true; entry } | { ok: false; reason: 'insufficient_coins' };
reverse(ledger, req: { earnId; on; id }): { coins: number; entry: CoinEntry | null };  // unspent coins only; null when none are left (CL 34)
expireDue(ledger, today): CoinEntry[];   coinBalance(ledger): number;
clearNoSpendMark(x: { ledger; expenseOn: LocalDate; markedDays: LocalDate[]; today; id }): { cleared: boolean; coins: number; reversal: CoinEntry | null };  // §12.3 rule 4, CL 70
referralCheck(friend): { eligible: boolean; failed: ReferralFailure[] };

// Goals (§12.1)
monthsLeft(today, by): number; monthlyTarget(g): Paise; dailyTarget(monthly): Paise;
milestonesCrossed(before, after, target): (25|50|75|100)[];
milestoneRewards(before: Paise, after: Paise, target: Paise): number[];  // the 25/50/75 crossings that earn goal_milestone coins; none below ₹2,000 (PRD §9.9, PROPOSED)
goalRewardCheck(x): { eligible: boolean; failed: GoalRewardFailure[] };

// Insights (§13)
daysOfWork(spend, salary): { tenths: number } | null;
vsUsual(thisCycle, previous): { changeBps: number; cycles: number } | null;
moneyType(cycle, history): MoneyTypeResult;  grade(cycle, history): GradeResult | 'building_baseline';
dayMap(cycle, today): DayCell[];  insightTiles(cycle, history, lastShown): TileKey[];
dayBand(expenses: { amount: Paise; category }[], perDay: Paise | null, remaps?, day?: { noSpend?: boolean; future?: boolean }):
  'no_spend'|'nothing_logged'|'light'|'medium'|'dark'|'future';  // §13.4: the contract's DayCell.band keys (CL 74)

// Parser (§15), EMI and format (§16)
parseEntries(text: string): { items: ParsedItem[]; unparsed: string[] };
emi(i: { principal: Paise; annualRateBps: Bps; months: number }): { emi: Paise; total: Paise; interest: Paise };
formatInr(p: Paise): string; formatInrCompact(p: Paise): string; amountToWords(p: Paise): string;

// Version (§1.4)
ENGINE_VERSION: string;  // semver
```

---

## 3. Benchmarks

### 3.1 Rules sheet

| Rule | Value | Cell | Status in workbook |
|---|---|---|---|
| Emergency target multiple | 6 | Workbook › Rules!B2 | Agreed |
| Emergency rate | 15% | Rules!B3 | Agreed |
| Lifestyle rate | 10% | Rules!B4 | Agreed target |
| Roll rate before EF complete | 5% | Rules!B5 | Agreed |
| Roll rate after EF complete | 10% | Rules!B6 | Agreed |
| Roll cap multiple | 1 | Rules!B7 | Agreed |
| Salary rounding | ₹1,000 | Rules!B8 | Model convention |

PR-BRD §01 lists the approved rules (EF 6× salary and 15%; lifestyle 10%; Roll 5%/10%; cap 1× salary; unused expense allocation becomes investment capacity; actual commitments override reference expenses) and the provisional ones (city factors, the 27 profiles, scoring thresholds, insurance adequacy, non-Mumbai data).

### 3.2 City factors

Workbook › City factors. Only Mumbai is "Approved base"; the other 14 are "Provisional".

| City | Factor | City | Factor | City | Factor |
|---|---|---|---|---|---|
| Mumbai | 1.00 | Chennai | 0.75 | Indore | 0.65 |
| Bengaluru | 0.90 | Kolkata | 0.70 | Lucknow | 0.65 |
| Pune | 0.85 | Jaipur | 0.70 | Ajmer | 0.55 |
| Delhi | 0.85 | Nagpur | 0.70 | Satara | 0.55 |
| Hyderabad | 0.80 | Surat | 0.70 | Rewa | 0.50 |

City matching: trimmed, case-insensitive name, plus the aliases `bangalore` → Bengaluru, `bombay` → Mumbai, `new delhi` → Delhi (**PROPOSED (site)**, `identity-engine.js` `ALIAS`). Anything else is unsupported (flag `city_unsupported`).

### 3.3 Age bands

Nine bands: 18–21, 22–24, 25–27, 28–30, 31–35, 36–40, 41–45, 46–50, 51–60 (Workbook › Mumbai profiles). `ageBand(age)` uses `floor(age)`; outside 18–60 there is no band and the flag is `age_unsupported` (PR-BRD §02 "age outside 18–60 … flag unsupported reference"). Under 18 is blocked by the app; over 60 is allowed with the flag (plan §2.3; CL 27).

### 3.4 Mumbai profiles (27 anchors)

Workbook › Mumbai profiles. Shares are of the anchor salary. Essentials = sum of the six shares; Emergency = Rules!B3; Lifestyle = Rules!B4; Roll = Rules!B5; Investment before = 1 − Essentials − 15% − 10% − 5%; Investment after = 1 − Essentials − 10% − Rules!B6. Reference essentials ₹ = salary × essentials share (exact; used for interpolation in §3.7). Every derived column was re-computed from the shares and matches the workbook's own formula results.

| Age band | Bracket | Salary ₹ | Home & Bills | Daily needs | Family | EMIs | Health | Term | Essentials | Emergency | Lifestyle | Roll | Invest (before EF done) | Invest (after) | Reference essentials ₹ |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| 18–21 | Affordable | 25,000 | 30% | 15% | 5% | 0% | 5% | 0% | 55% | 15% | 10% | 5% | 15% | 25% | 13,750 |
| 18–21 | Comfortable | 33,000 | 28% | 12% | 5% | 0% | 5% | 0% | 50% | 15% | 10% | 5% | 20% | 30% | 16,500 |
| 18–21 | Premium | 42,000 | 25% | 10% | 5% | 0% | 4% | 0% | 44% | 15% | 10% | 5% | 26% | 36% | 18,480 |
| 22–24 | Affordable | 30,000 | 30% | 12% | 5% | 3% | 5% | 0% | 55% | 15% | 10% | 5% | 15% | 25% | 16,500 |
| 22–24 | Comfortable | 42,000 | 27% | 10% | 5% | 3% | 5% | 0% | 50% | 15% | 10% | 5% | 20% | 30% | 21,000 |
| 22–24 | Premium | 55,000 | 23% | 8% | 5% | 3% | 4% | 0% | 43% | 15% | 10% | 5% | 27% | 37% | 23,650 |
| 25–27 | Affordable | 45,000 | 30% | 12% | 5% | 10% | 5% | 1% | 63% | 15% | 10% | 5% | 7% | 17% | 28,350 |
| 25–27 | Comfortable | 60,000 | 25% | 10% | 5% | 10% | 4% | 1% | 55% | 15% | 10% | 5% | 15% | 25% | 33,000 |
| 25–27 | Premium | 80,000 | 20% | 8% | 5% | 10% | 3% | 1% | 47% | 15% | 10% | 5% | 23% | 33% | 37,600 |
| 28–30 | Affordable | 60,000 | 20% | 10% | 8% | 20% | 4% | 2% | 64% | 15% | 10% | 5% | 6% | 16% | 38,400 |
| 28–30 | Comfortable | 85,000 | 15% | 10% | 8% | 18% | 3% | 1% | 55% | 15% | 10% | 5% | 15% | 25% | 46,750 |
| 28–30 | Premium | 1,15,000 | 12% | 8% | 7% | 15% | 3% | 1% | 46% | 15% | 10% | 5% | 24% | 34% | 52,900 |
| 31–35 | Affordable | 85,000 | 12% | 10% | 10% | 25% | 4% | 2% | 63% | 15% | 10% | 5% | 7% | 17% | 53,550 |
| 31–35 | Comfortable | 1,25,000 | 10% | 8% | 10% | 22% | 3% | 2% | 55% | 15% | 10% | 5% | 15% | 25% | 68,750 |
| 31–35 | Premium | 1,75,000 | 8% | 7% | 8% | 20% | 3% | 2% | 48% | 15% | 10% | 5% | 22% | 32% | 84,000 |
| 36–40 | Affordable | 1,10,000 | 10% | 10% | 12% | 25% | 4% | 2% | 63% | 15% | 10% | 5% | 7% | 17% | 69,300 |
| 36–40 | Comfortable | 1,60,000 | 8% | 8% | 12% | 22% | 3% | 2% | 55% | 15% | 10% | 5% | 15% | 25% | 88,000 |
| 36–40 | Premium | 2,25,000 | 7% | 7% | 10% | 18% | 3% | 2% | 47% | 15% | 10% | 5% | 23% | 33% | 1,05,750 |
| 41–45 | Affordable | 1,40,000 | 10% | 8% | 12% | 20% | 5% | 2% | 57% | 15% | 10% | 5% | 13% | 23% | 79,800 |
| 41–45 | Comfortable | 2,00,000 | 8% | 7% | 10% | 17% | 4% | 2% | 48% | 15% | 10% | 5% | 22% | 32% | 96,000 |
| 41–45 | Premium | 2,75,000 | 7% | 6% | 8% | 15% | 3% | 2% | 41% | 15% | 10% | 5% | 29% | 39% | 1,12,750 |
| 46–50 | Affordable | 1,60,000 | 10% | 8% | 10% | 15% | 5% | 2% | 50% | 15% | 10% | 5% | 20% | 30% | 80,000 |
| 46–50 | Comfortable | 2,25,000 | 8% | 7% | 9% | 15% | 4% | 2% | 45% | 15% | 10% | 5% | 25% | 35% | 1,01,250 |
| 46–50 | Premium | 3,25,000 | 7% | 6% | 7% | 12% | 3% | 2% | 37% | 15% | 10% | 5% | 33% | 43% | 1,20,250 |
| 51–60 | Affordable | 1,75,000 | 10% | 8% | 8% | 10% | 6% | 2% | 44% | 15% | 10% | 5% | 26% | 36% | 77,000 |
| 51–60 | Comfortable | 2,50,000 | 8% | 7% | 7% | 10% | 5% | 2% | 39% | 15% | 10% | 5% | 31% | 41% | 97,500 |
| 51–60 | Premium | 3,50,000 | 7% | 6% | 6% | 8% | 4% | 2% | 33% | 15% | 10% | 5% | 37% | 47% | 1,15,500 |

PR-BRD §02 notes on these categories: home ownership turns rent into a mortgage EMI; utilities and maintenance stay in Home & Bills; car running costs and car EMI are separate; no loan means no EMI allocation; don't apply the 15% research adjustment twice.

### 3.5 City salary master (405 anchors)

Formula (PR-BRD §02; Workbook › City salary master): `anchor = ROUND(Mumbai anchor × city factor / 1000) × 1000`, with exact halves rounding up. Computed in integers: `anchorInr = floor((mumbaiInr × factorHundredths + 50,000) / 100,000) × 1000` where `factorHundredths` is the factor × 100. Status: 27 "Approved Mumbai anchor", 378 "Modelled, unvalidated".

**Exact formula, not cached values (Owner-6, CL 30, Q8).** On 20 rows the workbook's cached value is ₹1,000 below its own formula (floating-point rounding of exact halves). The engine uses the exact value, which matches Site; the export keeps `workbook_cached_inr` on those rows. They are marked `*` below.

Anchors in ₹, Affordable / Comfortable / Premium per age band:

| City (factor) | 18–21 | 22–24 | 25–27 | 28–30 | 31–35 | 36–40 | 41–45 | 46–50 | 51–60 |
|---|---|---|---|---|---|---|---|---|---|
| Mumbai (1) | 25,000 / 33,000 / 42,000 | 30,000 / 42,000 / 55,000 | 45,000 / 60,000 / 80,000 | 60,000 / 85,000 / 1,15,000 | 85,000 / 1,25,000 / 1,75,000 | 1,10,000 / 1,60,000 / 2,25,000 | 1,40,000 / 2,00,000 / 2,75,000 | 1,60,000 / 2,25,000 / 3,25,000 | 1,75,000 / 2,50,000 / 3,50,000 |
| Bengaluru (0.9) | 23,000 / 30,000 / 38,000 | 27,000 / 38,000 / 50,000 | 41,000 / 54,000 / 72,000 | 54,000 / 77,000 / 1,04,000 | 77,000 / 1,13,000 / 1,58,000 | 99,000 / 1,44,000 / 2,03,000 | 1,26,000 / 1,80,000 / 2,48,000 | 1,44,000 / 2,03,000 / 2,93,000 | 1,58,000 / 2,25,000 / 3,15,000 |
| Pune (0.85) | 21,000 / 28,000 / 36,000 | 26,000 / 36,000 / 47,000 | 38,000 / 51,000 / 68,000 | 51,000 / 72,000 / 98,000 | 72,000 / 1,06,000 / 1,49,000 | 94,000 / 1,36,000 / 1,91,000 | 1,19,000 / 1,70,000 / 2,34,000 | 1,36,000 / 1,91,000 / 2,76,000 | 1,49,000 / 2,13,000 / 2,98,000 |
| Delhi (0.85) | 21,000 / 28,000 / 36,000 | 26,000 / 36,000 / 47,000 | 38,000 / 51,000 / 68,000 | 51,000 / 72,000 / 98,000 | 72,000 / 1,06,000 / 1,49,000 | 94,000 / 1,36,000 / 1,91,000 | 1,19,000 / 1,70,000 / 2,34,000 | 1,36,000 / 1,91,000 / 2,76,000 | 1,49,000 / 2,13,000 / 2,98,000 |
| Hyderabad (0.8) | 20,000 / 26,000 / 34,000 | 24,000 / 34,000 / 44,000 | 36,000 / 48,000 / 64,000 | 48,000 / 68,000 / 92,000 | 68,000 / 1,00,000 / 1,40,000 | 88,000 / 1,28,000 / 1,80,000 | 1,12,000 / 1,60,000 / 2,20,000 | 1,28,000 / 1,80,000 / 2,60,000 | 1,40,000 / 2,00,000 / 2,80,000 |
| Chennai (0.75) | 19,000 / 25,000 / 32,000 | 23,000 / 32,000 / 41,000 | 34,000 / 45,000 / 60,000 | 45,000 / 64,000 / 86,000 | 64,000 / 94,000 / 1,31,000 | 83,000 / 1,20,000 / 1,69,000 | 1,05,000 / 1,50,000 / 2,06,000 | 1,20,000 / 1,69,000 / 2,44,000 | 1,31,000 / 1,88,000 / 2,63,000 |
| Kolkata (0.7) | 18,000 / 23,000 / 29,000 | 21,000 / 29,000 / 39,000 | 32,000* / 42,000 / 56,000 | 42,000 / 60,000* / 81,000 | 60,000* / 88,000 / 1,23,000* | 77,000 / 1,12,000 / 1,58,000 | 98,000 / 1,40,000 / 1,93,000 | 1,12,000 / 1,58,000 / 2,28,000 | 1,23,000* / 1,75,000 / 2,45,000 |
| Jaipur (0.7) | 18,000 / 23,000 / 29,000 | 21,000 / 29,000 / 39,000 | 32,000* / 42,000 / 56,000 | 42,000 / 60,000* / 81,000 | 60,000* / 88,000 / 1,23,000* | 77,000 / 1,12,000 / 1,58,000 | 98,000 / 1,40,000 / 1,93,000 | 1,12,000 / 1,58,000 / 2,28,000 | 1,23,000* / 1,75,000 / 2,45,000 |
| Nagpur (0.7) | 18,000 / 23,000 / 29,000 | 21,000 / 29,000 / 39,000 | 32,000* / 42,000 / 56,000 | 42,000 / 60,000* / 81,000 | 60,000* / 88,000 / 1,23,000* | 77,000 / 1,12,000 / 1,58,000 | 98,000 / 1,40,000 / 1,93,000 | 1,12,000 / 1,58,000 / 2,28,000 | 1,23,000* / 1,75,000 / 2,45,000 |
| Surat (0.7) | 18,000 / 23,000 / 29,000 | 21,000 / 29,000 / 39,000 | 32,000* / 42,000 / 56,000 | 42,000 / 60,000* / 81,000 | 60,000* / 88,000 / 1,23,000* | 77,000 / 1,12,000 / 1,58,000 | 98,000 / 1,40,000 / 1,93,000 | 1,12,000 / 1,58,000 / 2,28,000 | 1,23,000* / 1,75,000 / 2,45,000 |
| Indore (0.65) | 16,000 / 21,000 / 27,000 | 20,000 / 27,000 / 36,000 | 29,000 / 39,000 / 52,000 | 39,000 / 55,000 / 75,000 | 55,000 / 81,000 / 1,14,000 | 72,000 / 1,04,000 / 1,46,000 | 91,000 / 1,30,000 / 1,79,000 | 1,04,000 / 1,46,000 / 2,11,000 | 1,14,000 / 1,63,000 / 2,28,000 |
| Lucknow (0.65) | 16,000 / 21,000 / 27,000 | 20,000 / 27,000 / 36,000 | 29,000 / 39,000 / 52,000 | 39,000 / 55,000 / 75,000 | 55,000 / 81,000 / 1,14,000 | 72,000 / 1,04,000 / 1,46,000 | 91,000 / 1,30,000 / 1,79,000 | 1,04,000 / 1,46,000 / 2,11,000 | 1,14,000 / 1,63,000 / 2,28,000 |
| Ajmer (0.55) | 14,000 / 18,000 / 23,000 | 17,000 / 23,000 / 30,000 | 25,000 / 33,000 / 44,000 | 33,000 / 47,000 / 63,000 | 47,000 / 69,000 / 96,000 | 61,000 / 88,000 / 1,24,000 | 77,000 / 1,10,000 / 1,51,000 | 88,000 / 1,24,000 / 1,79,000 | 96,000 / 1,38,000 / 1,93,000 |
| Satara (0.55) | 14,000 / 18,000 / 23,000 | 17,000 / 23,000 / 30,000 | 25,000 / 33,000 / 44,000 | 33,000 / 47,000 / 63,000 | 47,000 / 69,000 / 96,000 | 61,000 / 88,000 / 1,24,000 | 77,000 / 1,10,000 / 1,51,000 | 88,000 / 1,24,000 / 1,79,000 | 96,000 / 1,38,000 / 1,93,000 |
| Rewa (0.5) | 13,000 / 17,000 / 21,000 | 15,000 / 21,000 / 28,000 | 23,000 / 30,000 / 40,000 | 30,000 / 43,000 / 58,000 | 43,000 / 63,000 / 88,000 | 55,000 / 80,000 / 1,13,000 | 70,000 / 1,00,000 / 1,38,000 | 80,000 / 1,13,000 / 1,63,000 | 88,000 / 1,25,000 / 1,75,000 |

`*` cached workbook value is ₹1,000 lower: 25–27 Affordable ₹31,000; 28–30 Comfortable ₹59,000; 31–35 Affordable ₹59,000; 31–35 Premium ₹1,22,000; 51–60 Affordable ₹1,22,000 (same five cells in each of Kolkata, Jaipur, Nagpur, Surat). Every other cell equals the workbook.

### 3.6 Salary band (classification)

PR-BRD §02, with anchors A, C, P for the user's age band and city:

| Band | Rule |
|---|---|
| Below Affordable | S < A |
| Affordable | A ≤ S < C |
| Comfortable | C ≤ S < P |
| Premium | S ≥ P |

The band is internal (WS-1 notes: the public result carries no anchors). Income alone never decides identity (PR-ID §3; plan §3 rule 3); the band is used only for reference look-ups and audit.

### 3.7 Reference essentials (interpolation)

PR-BRD §02: interpolate reference rupee amounts linearly between adjacent anchors; outside the range use the nearest anchor and flag extrapolation (marked proposed in PR-BRD); don't copy Mumbai ratios to other cities.

1. Only for Mumbai. Any other supported city → `amount = null`, flag `expense_benchmark_unavailable` (PR-BRD §02; Site `refInfo`).
2. Anchor amounts `rA, rC, rP` = anchor salary × essentials share (§3.4 last column), in paise.
3. `S ≤ sA` → `rA`; flag `reference_extrapolated` when `S < sA`. `S ≥ sP` → `rP`; flag when `S > sP`.
4. Between two anchors `(s1, r1)` and `(s2, r2)`: `r = roundHalfUp(r1 + (r2 − r1) × (S − s1) ÷ (s2 − s1))` in paise (Site `refEss`).
5. Salary unknown → flag `salary_unknown`; salary 0 → flag `insufficient_income`; both → `amount = null` (PR-BRD §02 "unknown or zero salary → flag … insufficient income").
6. Continuity (PR-BRD §08 "Income band boundary"): approaching an anchor from either side changes the result by at most one paisa plus the slope (§17.9).

### 3.8 Flags

`age_unsupported`, `city_unsupported`, `salary_unknown`, `insufficient_income`, `expense_benchmark_unavailable`, `reference_extrapolated` (PR-BRD §02; Site). Assessment adds `expenses_incomplete`, `premium_unknown`, `emergency_unknown`, `investments_unknown`, `extra_income_not_in_targets` (PR-BRD §02 "additional income displayed separately"), and `check_dependents` (term or family health answered N/A while the family expense is above ₹0; PR-BRD §01 follow-up "dependents"; **PROPOSED (site)**).

---

## 4. Allocation

### 4.1 Inputs

| Symbol | Meaning | Source |
|---|---|---|
| S | Monthly in-hand salary. Extra income is never added | PR-BRD §02, §03 |
| M | Mandatory spend = home & bills + daily needs + family + EMIs + insurance premiums | PR-BRD §03 "M (mandatory incl. insurance and debt)"; Site `calculate` |
| E | Emergency fund balance at the start of the cycle | PR-BRD §03 |
| R | Monthly Roll opening balance | PR-BRD §03 |

Unknown inputs:

1. An unknown expense or premium is left out of M; the plan is provisional and flagged `expenses_incomplete` / `premium_unknown`; the identity gets the "unconfirmed" cap (**PROPOSED (site)**, WS1-10; §8.2).
2. A premium counts only if at least one insurance answer is Yes (Site `levelquiz.js` `premiumOf`).
3. Unknown E is planned as "not complete" (the contribution is computed as if E were ₹0) and flagged `emergency_unknown` (**PROPOSED (site)**: `allocP(S, M, E || 0, …)`).
4. R is ₹0 at quiz time; afterwards it is the tracked Roll closing of the previous cycle (§5.1).
5. Unknown S: no plan (all lines ₹0, target ₹0), flag `salary_unknown` (Site).
6. Negative amounts are invalid input and throw (PR-BRD §03 "nonnegative").

### 4.2 Formulas

PR-BRD §03, and the column formulas of Workbook › Scenario tests (letters in brackets). Percentages use `pct` from §1.3.

```
target     = 6 × S                                                    [G]  Rules!B2
complete   = S > 0 and E ≥ target                                     [H]
emergency  = min(pct(S, 15%), max(0, target − E), max(0, S − M))      [I]  Rules!B3
lifestyle  = min(pct(S, 10%), max(0, S − M − emergency))              [J]  Rules!B4
rollRate   = complete ? 10% : 5%                                           Rules!B5, B6
roll       = min(pct(S, rollRate), max(0, 1 × S − R),
                 max(0, S − M − emergency − lifestyle))                [K]  Rules!B7
investment = max(0, S − M − emergency − lifestyle − roll)             [L]
deficit    = max(0, M − S)                                            [N]
rollCap    = 1 × S
check      = S + deficit − M − (emergency + lifestyle + roll + investment) = 0     [P]
```

Priority: mandatory → emergency → lifestyle → Roll → investments; the plan never borrows (PR-BRD §03). `investment` is capacity: a planned investment never counts as done (plan §3 rule 4).

### 4.3 Edge cases

| Case | Behaviour | Source / vector |
|---|---|---|
| S = 0 | target 0, not complete, every line 0, deficit = M | PR-BRD §03; Scenario 14 |
| M > S | every line 0, deficit = M − S; no negative contribution | PR-BRD §08 "Mandatory deficit"; Scenario 12 |
| M close to S | lines filled in priority order until the surplus runs out | Scenario 13 |
| E within one contribution of target | contribute the gap only | PR-BRD §04; Scenario 9 |
| E ≥ 6S | emergency 0; Roll rate 10% | PR-BRD §08 "Emergency complete"; Scenario 2 |
| R near cap | Roll contributes the gap; investment rises | PR-BRD §04; Scenario 3 |
| R ≥ cap | Roll 0; investment absorbs it | Scenario 4 |
| Salary falls below R | R kept as is (over the cap); contribution 0 | PR-BRD §04; Scenario 8 |
| Salary rises | target recomputed; emergency restarts | PR-BRD §08 "Salary rises"; Scenario 7 |
| Rent replaced by an EMI of the same amount | identical plan (M unchanged) | Scenario 10 |
| Loan paid off | M falls; freed money flows to investment | PR-BRD §04 "expense falls → release to investments"; Scenario 11 |

---

## 5. Monthly Roll, emergency fund lifecycle and D5

### 5.1 Monthly Roll

PR-BRD §04:

1. The Roll is a spending buffer for the same month's unplanned discretionary spend. Its balance carries forward.
2. Cap: 1 × S. At the cap, contributions pause and the money goes to investment. Near the cap, contribute the gap (§4.2 `roll`).
3. `closing = max(0, opening + contribution − rollSpend)`; `excess = max(0, rollSpend − opening − contribution)`, recorded separately. The Roll never goes negative and never silently draws on emergency or investment money.
4. If salary falls below the Roll balance, keep the balance and pause contributions. When spending brings it under the cap, contributions resume the next cycle (PR-BRD §08 "Roll spent / salary falls"; Scenarios 5→6 and 8).

### 5.2 Emergency fund lifecycle

PR-BRD §03–§04:

1. Completion is decided at the start of each cycle: `S > 0 and E ≥ 6S`.
2. When complete, the 15% contribution ends. From the next cycle 10 percentage points go to investment and 5 to the Roll (Roll rate 5% → 10%).
3. Contributions restart when the fund is drawn below the target or salary rises.
4. Near the target, contribute the gap only. Never auto-transfer reserves.
5. E in the tracker = quiz answer + recorded deposits to the emergency-fund system goal − recorded withdrawals. Planned contributions never count (plan §3 rule 4; plan §3 D "Emergency fund as a system goal fed by the plan"). How withdrawals are recorded is **PROPOSED (engine)** (§19 G3).

### 5.3 D5 attribution

plan D5 (CL 24): lifestyle spend above the planned lifestyle amount draws down the Roll; essentials overspend is shown separately with an "update your plan" suggestion; spend beyond the Roll balance is excess; the Roll never goes negative; emergency and investment money is never touched.

```
essentialsOverspend = max(0, essentialsActual − essentialsPlanned)   // shown separately
lifestyleOverspend  = max(0, lifestyleActual − lifestylePlanned)     // lifestylePlanned = plan.lifestyle
available           = rollOpening + rollContribution
rollDrawdown        = min(lifestyleOverspend, available)
excess              = lifestyleOverspend − rollDrawdown
rollClosing         = available − rollDrawdown       // = PR-BRD §04 closing with rollSpend = lifestyleOverspend
usedRoll            = rollDrawdown > 0
```

Rules:

1. `essentialsPlanned` = M from the profile: the user's commitments, not the reference (PR-BRD §01 "actual commitments override reference expenses"). If any essentials answer is unknown, `essentialsOverspend` is `null` (**PROPOSED (engine)**).
2. Essentials underspend does not offset lifestyle overspend: D5 names lifestyle above plan as the only Roll draw (derived).
3. During the cycle the same formula runs on spend so far, for display. The cycle-close job (00:10, plan §6) fixes the final figures; `rollClosing` becomes the next cycle's R. Late entries accepted under CL 63 can still change a closed cycle's actuals for 7 days; what that does to its Roll figures is §11.7 rule 5.
4. Lifestyle within plan at cycle end without using the Roll is the coin rule of plan §2.3 (§12.4): `lifestyleOverspend = 0` at cycle close. `usedRoll = false` alone is not enough, because with an empty Roll the overspend becomes excess without any draw. Its sign-off waits for the R-table (R-table, pending).

### 5.4 Recalculation triggers

PR-BRD §04 table: salary change → reclassify, recompute caps and budget; rent, loan or insurance change → update mandatory spend; monthly close → reconcile; an expense falls → release the money to investments; unknown obligations → plan provisional and ask. In the tracker a salary change applies from the next salary day (SH §10.7 edge cases).

### 5.5 Worked examples

Derived example (plan D5). Baseline (Scenario 1): S ₹60,000, M ₹30,000, E ₹0, R ₹0 → emergency ₹9,000, lifestyle ₹6,000, Roll ₹3,000, investment ₹12,000.

| # | Essentials actual | Lifestyle actual | Essentials overspend | Roll drawdown | Excess | Roll closing |
|---|--:|--:|--:|--:|--:|--:|
| D5-1 | ₹30,000 | ₹5,000 | ₹0 | ₹0 | ₹0 | ₹3,000 |
| D5-2 | ₹30,000 | ₹6,000 | ₹0 | ₹0 | ₹0 | ₹3,000 |
| D5-3 | ₹30,000 | ₹8,000 | ₹0 | ₹2,000 | ₹0 | ₹1,000 |
| D5-4 | ₹30,000 | ₹10,500 | ₹0 | ₹3,000 | ₹1,500 | ₹0 |
| D5-5 | ₹33,000 | ₹6,000 | ₹3,000 | ₹0 | ₹0 | ₹3,000 |
| D5-6 | ₹27,000 | ₹8,000 | ₹0 | ₹2,000 | ₹0 | ₹1,000 |

Two workbook scenarios read through D5 (same numbers as the workbook):

| # | Setup | Lifestyle actual | Roll drawdown | Excess | Roll closing | Workbook |
|---|---|--:|--:|--:|--:|---|
| D5-7 | Scenario 15: S ₹60,000, M ₹30,000, E ₹3,60,000, R ₹0 → lifestyle ₹6,000, Roll ₹6,000 | ₹14,000 | ₹6,000 | ₹2,000 | ₹0 | Roll spend ₹8,000 → closing ₹0, unfunded ₹2,000 |
| D5-8 | Scenario 5: S ₹60,000, M ₹30,000, E ₹3,60,000, R ₹60,000 → Roll contribution ₹0 | ₹21,000 | ₹15,000 | ₹0 | ₹45,000 | Roll spend ₹15,000 → closing ₹45,000 |

---

## 6. Categories and buckets

### 6.1 Default map

D4 categories as amended by CL 61 (owner, 2026-12-06: 11 categories), plan §2.3 buckets, ids as in `packages/contracts/src/common.ts` `Category` and PR-Cat §2, §4:

| Category (id) | Bucket (id) | Plan line |
|---|---|---|
| Rent (`rent`), Bills (`bills`) | Home & Bills (`home_bills`) | Essentials |
| Food (`food`), Travel (`travel`), Health (`health`) | Daily needs (`daily_needs`) | Essentials |
| Family (`family`) | Family (`family`) | Essentials |
| EMIs (`emis`) | Loans & EMIs (`loans_emis`) | Essentials |
| Eating out (`eating_out`), Shopping (`shopping`), Fun (`fun`), Other (`other`) | Lifestyle (`lifestyle`) | Lifestyle |

CL 61: Eating out covers restaurants, cafés, delivery and takeaway; Food keeps groceries, milk and tiffin in Daily needs. Users can move a category to another bucket; the choice is saved per user (D4; SH §12.1; CL 61 "users can still remap"). `bucketOf(category, remaps)` applies the user's remap first.

**Data file to update (WS1 owns it):** `data/categories/v1/categories.json` and `CATEGORY_IDS` in `categories.ts` still hold the 10 categories of D4, with no `eating_out`, and the file's test asserts exactly 10. They need `eating_out` → `lifestyle` and the keyword move in §6.3. The contract already lists 11 (`common.ts`). §20 D-17.

### 6.2 Roll-up rules

1. Each expense has exactly one category and counts once (PR-BRD §05).
2. Credit-card purchases count once, as the purchases; the card bill payment is not spend (PR-BRD §05; Parser doc non-spend kind `card_payment`).
3. Repayments of earlier revolving debt are obligations (EMIs), not lifestyle (PR-BRD §05).
4. Non-spend debits from statements (savings, card payment, ATM cash, own transfers) have no category and are left out of every total (Parser doc, owner decision).
5. `rollUp` returns every bucket, ₹0 where empty.
6. Premiums answered in the quiz are planned under Home & Bills, matching the dictionary's `insurance → bills` (**PROPOSED (engine)**, §19 G4).

### 6.3 Keyword matching

1. Whole words, case-insensitive ("rent" never matches "current") (Parser doc; WS1 `categorize`).
2. The first word in the text that is a keyword decides; no keyword → `other` (`fallback_category`).
3. A keyword belongs to one category only (WS1 test).
4. When a part holds keywords of both Food and Eating out ("lunch from swiggy"), Eating out wins: a delivered or restaurant meal is eating out under CL 61 (**PROPOSED (engine)**, §19 G28). Every other mix keeps rule 2.
5. Multi-word seeds in PR-Cat §9.1 ("light bill", "sent home", "eat out") match before their single words, longest first (**PROPOSED (engine)**), if WS1 adopts them.

Dictionary: the words on `ws1/engine` with CL 61 applied. The file still lists swiggy and zomato under Food and has no Eating out (§20 D-17).

| Category | Keywords | Source |
|---|---|---|
| Food | lunch, dinner | SH §11.3 |
| Eating out | swiggy, zomato | SH §11.3 put them under Food. CL 61 gives delivery to Eating out; the move is in the orchestrator's brief of 2026-12-06 and PR-Cat §9.1 |
| Eating out | restaurant | CL 61 ("restaurants"); orchestrator's brief of 2026-12-06; PR-Cat §9.1 |
| Food | grocery, groceries, kirana, vegetables | WS5 statement words |
| Food | khana, sabzi, doodh | seed — extend from data (WS1-21) |
| Travel | auto, uber, ola, metro, petrol | SH §11.3 |
| Shopping | amazon, myntra | SH §11.3 |
| Bills | recharge, electricity | SH §11.3 |
| Bills | broadband, wifi, water, gas, insurance, dth | WS5 statement words |
| Bills | bijli | seed — extend from data (WS1-21) |
| Rent | rent | SH §11.3 |
| Rent | kiraya | seed — extend from data (WS1-21) |
| EMIs | emi, loan | WS5 statement words |
| Health | hospital, clinic, pharmacy, medical, doctor, diagnostic | WS5 statement words |
| Health | dawai | seed — extend from data (WS1-21) |
| Fun | movie, cinema | WS5 statement words |
| Family, Other | — | — |

Words in SH-6.5's demo script not yet in the file, with their D4 home (proposed additions for WS1 to curate):

| Word(s) | SH-6.5 group | D4 category | Note |
|---|---|---|---|
| breakfast, coffee, food, snack | Food | Food | chai added to the file (owner, 2026-12-23) |
| cab, bus, fuel, train | Travel | Travel | |
| bill, electric | Bills | Bills | "electric" is a prefix in SH-6.5; whole-word matching needs the word itself |
| milk, ration, vegetable | Groceries | Food | PaisaRoll has no Groceries category; groceries are daily needs (derived, D4) |
| netflix, party | Fun & shopping | Fun | |
| shopping, clothes | Fun & shopping | Shopping | |
| emi | Bills | EMIs | Already in the file under EMIs (D4 has its own category) |

PR-Cat §9.1 proposes a longer seed list for every category, including the rest of Eating out (cafe, café, dhaba, pizza, burger, biryani, takeaway, parcel and others) and defaults for ambiguous words (gym → Health, flight → Travel, gift → Other). Those are product proposals for WS1 to curate (seed — extend from data); only the swiggy, zomato and restaurant move is settled (CL 61 scope; orchestrator's brief). PR-Cat §10 acceptance check 1 expects "Swiggy 320" to be Eating out in Lifestyle (CL 61).

---

## 7. Score (internal only)

The score exists only in `AssessmentInternal`. It is stored server-side for audit and never returned by the API, shown, logged to analytics or synced (plan §3 rule 1; plan §6 data model; `docs/engineering/api.md` rule 2).

### 7.1 Partial-credit table

PR-BRD §06, verbatim:

| Component | Points | Calculation |
|---|---|---|
| Cash flow / essentials | 25 | 25 at/below reference; 20 up to 10% above; 15 up to 25%; 10 up to 50%; 5 above; 0 if deficit |
| Health protection | 20 | 10 self; 10 applicable family; verified adequate coverage |
| Term protection | 10 | 10 if applicable and adequate; 0 missing |
| Emergency | 25 | 25 × min(1, balance / target) |
| Investments | 15 | 15 × min(1, actual / applicable reference target) |
| Lifestyle / Roll | 5 | 5 within budget; 3 affordable through Roll; 1 repeated excess; 0 debt/emergency used for discretionary spend |

PR-BRD §06, verbatim: "Exclude genuinely N/A weights; normalize = 100 × earned / applicable weight. Unknown inputs are provisional, not N/A; do not confirm final score until resolved. For zero salary, unavailable expense benchmark or zero investment target, mark dependent component unassessable, not automatic full points. Investment score uses actual contributions and never rewards borrowing-funded investing."

### 7.2 Component rules

Checked top to bottom; the first matching row applies. `spend = M + lifestyle answer`.

**Cash flow / essentials (weight 25)**

| Condition | Points | Weight | Status | Source |
|---|--:|--:|---|---|
| S unknown or 0 | 0 | 0 | unassessable | PR-BRD §06 |
| M > S | 0 | 25 | deficit | PR-BRD §06 "0 if deficit"; deficit per PR-BRD §03 |
| No reference (city other than Mumbai, unsupported age) | 0 | 0 | unassessable | PR-BRD §06 "unavailable expense benchmark" |
| Any essentials answer or the premium unknown | 0 | 25 | unknown | **PROPOSED (site)** WS1-3, WS1-10 |
| M ≤ 1.00 × ref | 25 | 25 | ok | PR-BRD §06 |
| M ≤ 1.10 × ref | 20 | 25 | ok | PR-BRD §06 |
| M ≤ 1.25 × ref | 15 | 25 | ok | PR-BRD §06 |
| M ≤ 1.50 × ref | 10 | 25 | ok | PR-BRD §06 |
| otherwise | 5 | 25 | ok | PR-BRD §06 |

"Up to" is inclusive: exactly 10% above scores 20 (Site; WS1 edge tests at 1.0 / 1.1 / 1.25 / 1.5). Compare with integers: `M × 100 ≤ ref × 110`. Both M and the reference include insurance (§3.4 Health and Term shares).

**Health protection (weight 20)**

| Answer | Self (10) | Family (10) | Source |
|---|---|---|---|
| Yes | 10 points | 10 points | PR-BRD §06; adequacy is self-reported in V1 (Q1, PROPOSED) |
| No | 0, weight kept | 0, weight kept | PR-BRD §06 |
| Not sure | 0, weight kept, provisional | 0, weight kept, provisional | PR-BRD §06 "Unknown inputs are provisional, not N/A"; WS1-3 |
| N/A ("No family to cover") | — (read as Not sure, WS1-5) | weight removed | PR-BRD §06 |

**Term protection (weight 10)**: Yes → 10; No → 0; Not sure → 0, weight kept, provisional; N/A ("No one depends on my income") → weight removed (PR-BRD §06; Q1 for adequacy).

**Emergency (weight 25)**: S unknown or 0 → unassessable (weight 0). E unknown → 0 points, weight kept, provisional (WS1-3). Otherwise `25 × min(1, E ÷ 6S)` (PR-BRD §06).

**Investments (weight 15)**

1. S unknown or 0, or the plan's investment capacity is ₹0 → unassessable, weight 0 (PR-BRD §06 "zero investment target").
2. I unknown → 0 points, weight kept, provisional (WS1-3).
3. Otherwise `15 × min(1, counted ÷ capacity)` where `capacity = plan.investment` and `counted = min(I, max(0, S − spend))`: only salary-funded investing counts (**PROPOSED (site)**, WS1-2; PR-BRD §06 "never rewards borrowing-funded investing").

**Lifestyle / Roll (weight 5)**, at quiz time (one snapshot, no history):

| Condition | Points | Source |
|---|--:|---|
| S unknown or ₹0 | 0, weight dropped, `unassessable` | WS1 `score.ts` |
| Lifestyle unknown | 0, weight kept, provisional | WS1-3 |
| lifestyle ≤ plan.lifestyle | 5 | PR-BRD §06 "within budget" |
| spend > S | 0 | **PROPOSED (site)**: spending above salary means debt or savings paid for it |
| over = lifestyle − plan.lifestyle ≤ R + plan.roll | 3 | PR-BRD §06 "affordable through Roll"; D5 |
| otherwise | 1 | **PROPOSED (site)**, WS1-9: any excess beyond the Roll |

At quiz time R is ₹0, so "spend > S" and "affordable through Roll" never both hold. Once the tracker supplies R > 0 they can; §20 D-5 records the ordering question. With tracker history the component reads the last closed cycle's D5 attribution: no Roll used → 5; Roll used, no excess → 3; excess → 1 (**PROPOSED (engine)**; "repeated" is undefined, §19 G5).

### 7.3 Normalisation

`score = 100 × Σ points ÷ Σ weight` over components that are neither N/A nor unassessable (PR-BRD §06). Own health cover always applies (WS1-5), so Σ weight ≥ 10 and the division is always defined. The score is never rounded for classification (plan §3 rule 3).

### 7.4 Bands

PR-BRD §06 tags, renamed to the PR-ID identities (CL 16):

| Score | PR-BRD tag | Identity (key) |
|---|---|---|
| 0–20 | Rookie | The Rookie (`rookie`) |
| >20–40 | Builder | The Grinder (`grinder`) |
| >40–60 | Smart Saver | The Strategist (`strategist`) |
| >60–80 | Wealth Builder | The Money Master (`money_master`) |
| >80–100 | High Roller | The High Roller (`high_roller`) |

Exactly 20 is The Rookie and exactly 80 is The Money Master (lower bounds exclusive). Floors 20/40/60/80 are config (`identityFloors`).

### 7.5 Arithmetic

WS1 computes the score in floating point, in the same order as Site, so the internal score is bit-identical to paisaroll.com (Owner-3). This spec reads "classify on the unrounded score" as exact: compare `100 × Σ points` with `floor × Σ weight` as rationals. The two differ only for inputs that land exactly on a floor (§20 D-4).

---

## 8. Identity

### 8.1 Names

PR-ID §2 (names in config, D11):

| Key | Name | Line |
|---|---|---|
| `rookie` | The Rookie | Your money journey begins. |
| `grinder` | The Grinder | Building your financial foundation. |
| `strategist` | The Strategist | Making smarter moves with your money. |
| `money_master` | The Money Master | Protecting and growing your wealth. |
| `high_roller` | The High Roller | You've taken control of your financial game. |

### 8.2 Caps

`identity = min(band(score), every cap that applies)`: the most restrictive cap wins (PR-ID §3; PR-BRD §06; plan §3 rule 3). Score and identity are separate outputs (PR-BRD §06).

| Key | Applies when | At most | Source |
|---|---|---|---|
| `no_income` | S unknown or 0 | The Rookie | **PROPOSED (site)** |
| `basic_living` | home & bills + daily needs + family > S | The Rookie | PR-ID §3 "unable to afford basic living"; PR-BRD §06; the sum is **PROPOSED (site)** |
| `overspend` | known spend (M + lifestyle) > S | The Grinder | PR-ID §3 "monthly expenditure exceeds income"; PR-BRD §06 "total deficit"; Site |
| `self_health` | own health cover is No or Not sure | The Grinder | PR-ID §3; PR-BRD §06; "unknown is not confirmed protection" (PR-ID §3) |
| `ef1` | E unknown or E < 1 × S | The Grinder | PR-ID §3; PR-BRD §06 |
| `term` | term is No or Not sure (not N/A) | The Strategist | PR-ID §3 "applicable term insurance missing" |
| `ef3` | E < 3 × S | The Strategist | PR-ID §3; PR-BRD §06 |
| `ef6` | E < 6 × S | The Money Master | PR-ID §3; PR-BRD §06 |
| `family_health` | family cover is No or Not sure (not N/A) | The Money Master | **PROPOSED (site)**, WS1-4 |
| `unconfirmed` | any expense, the premium or investments unknown | The Money Master | **PROPOSED (site)**, WS1-4; PR-BRD §06 "unknown critical protection or unresolved major risk prevents confirmed High Roller" |

So The High Roller needs: score > 80, E ≥ 6S, own health Yes, term Yes or N/A, family health Yes or N/A, spend ≤ S, nothing unknown (PR-ID §3 "EF target met + major protection → High Roller eligible subject to score"). The multiples compare in integers (`E < 3 × S`). An unknown expense makes `overspend` fire only if the known parts already exceed S (unknown is not zero). Income band never enters a cap (PR-ID §3).

### 8.3 Provisional

The result is provisional when any of these holds (PR-ID §3 "provisional identity"; PR-BRD §06):

1. Salary, any expense, the premium (when it counts, §4.1), any insurance answer, the emergency fund or investments is unknown.
2. **PROPOSED (site)**, WS1-12: age or city unsupported, or salary unknown or 0. §20 D-7 records this spec's different reading.

A provisional result shows a label (glossary "Provisional") and the follow-ups of §9.3.

### 8.4 Personal reason

The reveal shows a personal reason (plan §4 stage 2). The engine returns the binding caps as `reasons: { cap, confirm }[]` (`confirm = true` when the cap binds because an answer is unknown). Site builds its sentence from the first strength that isn't about the cap's topic plus the cap reason (`levelquiz.js` strengths list: EF ≥ 6S; own and family health Yes; term Yes; investing ≥ 10% of S; spend within salary, with "no loan repayments" when EMIs are ₹0; EF ≥ 1 × S; own health Yes; investing above ₹0; fallback "Knowing your numbers is the first step"). PR-ID §5's example uses the same pattern: "You have controlled monthly expenses and no reported loan repayments", then the next step. The result must let the app render that sentence without re-deriving engine facts (§20 D-12). Explanation and milestone must match the actual gaps (PR-ID §6).

### 8.5 Unknown or zero salary

With S unknown, Site and WS1 return The Rookie (cap `no_income`), provisional, an empty plan and the step "add your monthly in-hand salary". With S = 0, WS1 reports only `no_income`: its caps are checked with else-if, so `basic_living` isn't added even when a basic expense exists. The identity is the same either way. The glossary defines "Unassessable: too many unknowns to give a result"; §20 D-6 records the reading that an unknown salary should give an unassessable result rather than The Rookie.

### 8.6 Next milestone and ETA

Plan §3 A ("next milestone with ETA"); glossary "Milestone"; plan §11 parity: ₹50,000 emergency fund → The Strategist, ~7 months (50,000 ÷ 7,500 = 6.7 → 7).

WS1 and Site (**PROPOSED (site)**):

1. `next` = the identity one above; `null` at The High Roller (`kind: 'stay'`: keep investing `max(I, plan.investment)` and review cover yearly).
2. If caps bind (`kind: 'clear_caps'`), the actions are the binding caps: confirm an unknown, get cover, trim spend by `spend − S`, or build the fund to `m × S`.
3. EF actions carry `etaMonths = ceil((m × S − E) ÷ plan.emergency)`; no ETA when `plan.emergency` is ₹0.
4. If no cap binds (the band itself is the limit, `kind: 'improve'`), the action is the first recommendation (§9).

This spec's reading (**PROPOSED (engine)**, §20 D-8): a milestone promises the next identity only if the action actually reaches it. When only EF caps bind, find the smallest E at which the identity reaches `next` with every other input unchanged (the score rises with E, so a search on whole rupees finds it), and simulate the ETA month by month with the plan's emergency contribution recomputed each month (it shrinks near the target). If EF growth alone can't reach `next`, list the other requirements without an ETA. For the plan §11 case both readings give ₹50,000 and 7 months (§17.11).

---

## 9. Recommendations

### 9.1 Order and limit

PR-BRD §07: rank gaps as cash-flow deficit, excessive essentials, missing health protection, missing applicable term, emergency shortfall, investment shortfall, lifestyle excess, exhausted Roll, then wealth-building. Show at most three, each with an amount, a reason and an achievable next action. Never recommend a security, fund, insurer or policy, and never promise returns (PR-BRD §07; plan §3 rule 6).

### 9.2 Step rules

`spend = M + lifestyle`. Step keys as in WS1 `steps.ts`. Conditions are **PROPOSED (site)** where PR-BRD §07 names the gap without a test.

| Rank | Key | Fires when | Amount | Source |
|---|---|---|---|---|
| 1 | `deficit` | spend > S | spend − S | PR-BRD §07; Site |
| 2 | `essentials` | Mumbai reference available, M > ref and M ≤ S | M − ref | Site |
| 3 | `health` | own or family cover is No (`missing: self / family / both`); Not sure gives a confirm step | none | PR-BRD §07; Site |
| 4 | `term` | term is No; Not sure gives a confirm step | none | PR-BRD §07; Site |
| 5 | `emergency` | E < 6S (E unknown gives a confirm step) | 6S − E, with `monthly = plan.emergency` | PR-BRD §07; Site |
| 6 | `investments` | I < plan.investment (I unknown gives a confirm step) | plan.investment − I | PR-BRD §07; WS1-2 |
| 7 | `lifestyle` | lifestyle > plan.lifestyle and spend ≤ S | lifestyle − plan.lifestyle | PR-BRD §07; Site |
| 8 | `roll` | Roll balance is ₹0, the plan has no Roll contribution, spend ≤ S | 5% of S | Site; §20 D-10 |
| 9 | `grow` | no other step | none | PR-BRD §07 "wealth-building opportunities" |

Health and term steps carry no amount: adequacy can't be judged in V1 (Q1), and a premium figure would read as insurance advice (plan §3 rule 6).

### 9.3 Follow-ups

PR-BRD §01 lists follow-ups (housing arrangement; dependents; premium and cover; loan type, outstanding and EMI; actual Roll opening and spend) and §08 requires "provisional score and follow-up" for unknown insurance or dependents. WS1 puts confirm steps inside the top three. This spec's reading: keep follow-ups in a separate list, so three unknowns can't push every real action out (plan §3 rule 2 "ask a follow-up only when it is genuinely needed"; PR-ID §4 "do not introduce mandatory follow-up questions solely to calculate a score"); §20 D-9. `check_dependents` (§3.8) raises the dependents follow-up.

---

## 10. Bridge

### 10.1 Stage

The public result carries a stage key only: `no_quiz | rookie | grinder | strategist | money_master | high_roller` (Owner-2). The stage equals the identity; `no_quiz` when the quiz was skipped (D2). Plank counts are storytelling, not scores (PR-Bridge), and live in a render-only table imported only by the scene renderer (`@paisaroll/engine/bridge-scene`). The bridge never shows "12/20" (plan §3 rule 1).

| Stage | Planks (of 20), render-only | PR-Bridge story |
|---|--:|---|
| `no_quiz` | 8 | "Spends money without a clear monthly plan." |
| `rookie` | 2 | |
| `grinder` | 8 | |
| `strategist` | 12 | |
| `money_master` | 16 | |
| `high_roller` | 20 | "Successfully crosses the bridge." |

### 10.2 Obstacle

PR-Bridge: show the first applicable obstacle in this order. Copy is the i18n reference; the engine returns the key.

| Priority | Key | PR-Bridge obstacle and copy | Fires when (**PROPOSED (site)** unless noted) |
|---|---|---|---|
| 1 | `deficit` | Expenses exceed income: "His salary cannot cover his monthly expenses." | spend > S |
| 2 | `essentials` | Excessive essential expenses: "His basic needs consume most of his salary." | the `essentials` step fires (§9.2) |
| 3 | `debt` | High debt burden: "Loan repayments eat into his monthly salary." | EMIs > 30% of S; exactly 30% doesn't (WS1-6; config `bridge.debtShareBps` 3000) |
| 4 | `health` | Missing health insurance: "Medical bills can disrupt his financial plans." | own or family cover is No |
| 5 | `term` | Missing required term insurance: "His family lacks protection if something happens." | term is No |
| 6 | `emergency` | Insufficient emergency fund: "Unexpected expenses can undo his financial progress." | E known and E < 6S |
| 7 | `investing` | Insufficient investments: "His money is not growing fast enough." | I known and I < plan.investment |
| 8 | `lifestyle` | Lifestyle overspending: "Unplanned purchases take away his available money." | lifestyle > plan.lifestyle (WS1-7) |
| — | `unplanned` | No-quiz story | nothing above fires (WS1-8), or the quiz was skipped |

Rules:

1. At The High Roller the obstacle is `null`: the figure crosses the bridge (PR-Bridge; Site).
2. "Not sure" never triggers an obstacle (WS1 test): unknown answers can't create a scene.
3. Without a salary, plan-based obstacles (deficit, debt, emergency, investing, lifestyle) don't fire (WS1-11).
4. Necessary expenses are not automatically leaks (PR-Bridge developer note); a Strategist with insurance skips the insurance obstacles (PR-Bridge).
5. The no-quiz state is `{ stage: 'no_quiz', obstacle: 'unplanned' }` (plan §4 skip path).
6. The bridge is recomputed with the identity at each cycle close (plan §4 stage 9).

---

## 11. Tracker

### 11.1 Setup values

| Field | Rule | Source |
|---|---|---|
| Salary | ₹1,000–₹10,00,000, asked at setup only if the quiz was skipped; never asked twice | SH §10.1; plan §2.3 skip path |
| Salary day | 1–31, default 1; 31 means the last day of the month | SH §10.1 |
| Balance today | ₹0–₹50,00,000; one number for all accounts and cash | SH §10.1 |

### 11.2 Cycle

1. A salary day of 29–31 falls on the last day of a shorter month (SH §10.7).
2. The cycle runs from salary day to the day before the next salary day (SH §10.7).
3. `cycleOf(today, salaryDay)` returns `{ start, end, nextSalary }`. Every date is in exactly one cycle (WS1 property).

### 11.3 Balance and salary credit

SH §10.7:

```
balance = last balance entered + salary credits since + income since − expenses since
          − goal deposits since + goal withdrawals since − investment entries since
```

The goal and investment terms come from CL 39 (**Proposed** (Q13); PRD §6.18 rule 2): the balance is spending money only, not SH §10.1's "total of all accounts and cash". A `card_bill_payment` doesn't change it (categories §8 rule 5).

1. "Since" means: dated after the balance date, or dated the same day and logged after the balance was set. A backdated entry is already inside the bank balance the user typed (**PROPOSED (engine)**, WS1-13).
2. Salary credit: on each salary day after the balance date (job at 00:05 IST, plan §6), salary is added only if an expense or a "No spend today" marker was **logged** on one of the 5 days before the salary day (`loggedOn ∈ [salaryDate − 5, salaryDate − 1]`). Otherwise the credit is skipped and the balance is outdated (SH §10.7; CL 33; PRD §6.18 rule 3; WS1 `salaryCreditDue`, §20 D-24).
3. An expense larger than the balance is allowed; the balance goes negative and the app shows "Update your balance". Deleting an entry reverses its effect. A salary change applies from the next salary day (SH §10.7 edge cases).
4. Goal deposits leave the balance and withdrawals return to it (CL 39, above), so money saved in goals is never counted as spendable (§19 G1).

### 11.4 Outdated

The balance is outdated when a salary credit was skipped since the balance was set, or the balance is 8 or more days old with no entries since. Updating the balance clears it (SH §10.6; WS1 `BALANCE_STALE_DAYS = 8`).

### 11.5 Left until salary and ₹ a day

SH §10.7:

```
leftUntilSalary = balance − unpaid bills due before the next salary − set-aside not yet deposited
perDay          = floor(leftUntilSalary ÷ daysToSalary)        // paise; daysToSalary = nextSalary − today, today counts
```

1. Bills come from the bills list (SH §11.4). Bill reminders are free while Plus is off (CL 10), so bills always count.
2. Set-aside not yet deposited (PRD §6.18 rule 5, **Proposed** there) = remaining planned Emergency (plan line − emergency-fund deposits this cycle) + remaining planned Investing (plan line − investment entries − custom-goal deposits this cycle), each floored at ₹0. Config `tracker.reserve_planned_investing` (default on). Skip path: the custom goals' monthly saving not yet deposited (SH §10.7 "goal set-aside").
3. `perDay` is floored to the paisa so `perDay × daysToSalary ≤ left` (**PROPOSED (engine)**, WS1). Never below ₹0: a negative `left` gives `perDay = 0` and `updateBalance = true` ("Update your balance", SH §10.7).
4. `daysToSalary ≥ 1` always; on salary day it is the full cycle length.

### 11.6 Plan vs actual per bucket

Shugyo's "budget left = salary × 80% − spent" becomes plan vs actual for each PaisaRoll bucket (plan §2.3; CL 4).

| Line | Planned | Actual | Source |
|---|---|---|---|
| Home & Bills, Daily needs, Family, Loans & EMIs | Per-bucket plan from the quiz answers (categories §3). A bucket whose answer is unknown has no planned amount (`null`, "No plan amount yet"), never ₹0 (categories §3 rule 3, §10 check 5) | `rollUp` of the cycle's expenses with the user's remaps | plan §2.3; D4 |
| Essentials (total) | M; provisional when an essentials answer is unknown, and essentials overspend isn't computed then (§19 G25) | Sum of the four buckets | PR-BRD §03 |
| Lifestyle | `plan.lifestyle` | Lifestyle bucket | D5 |
| Monthly Roll | `plan.roll` (contribution) | `rollDrawdown` (§5.3) | D5 |
| Emergency | `plan.emergency` | Deposits to the emergency-fund goal this cycle | plan §3 D |
| Investing | `plan.investment` | Recorded investments; never assumed from the plan | plan §3 rule 4; §19 G3 |

Planned and actual are stored separately (plan §3 rule 4; PR-BRD §05). Bucket health labels (Shugyo Healthy / Okay / Low, SH §12.1) are re-based in the R-table (R-table, pending).

### 11.7 Entries dated in the cycle that just closed

CL 63 (owner, 2026-12-06) replaces SH §10.5's "current cycle only" for this case. The server rule is in Sync doc §9; PRD §6.8 and §6.19, and PR-Cat §9.3, use the same window.

1. `entryDateStatus(entryDate, receivedOn, salaryDay)`, with the exported constant `LATE_ENTRY_DAYS = 7` (the last accepted day is salary day + `LATE_ENTRY_DAYS` − 1). The api reads both `current` and `late_closed` as accepted:

| Entry date | Result | Source |
|---|---|---|
| After `receivedOn` | `entry_date_in_future` | Sync doc §9 |
| In the cycle that contains `receivedOn` | `current` | SH §10.5 |
| In the cycle that just closed, and `receivedOn` ≤ salary day + 6 | `late_closed` | CL 63 |
| Older | `cycle_closed` | Sync doc §9; SH §10.5 |

2. `receivedOn` is the IST date the entry reaches the server: Sync doc §9 reads CL 63 as "the event arrives within 7 days of the close", whether it was made offline before the close or typed afterwards. On the phone the date picker passes today's date, so the phone and the server give the same answer for an entry typed now. The close is the start of salary day (cycle-close job 00:10, plan §6), and "within 7 days" is read as 7 IST days counting salary day: the last accepted day is salary day + 6 (CL 63, and CL 83's "salary day + 6"; §19 G26). Keeping this rule in the engine, so the phone and the server share one implementation, is **PROPOSED (engine)** (plan §6 "one engine on phone and server").
3. A `late_closed` entry updates that cycle's plan vs actual (§11.6) (CL 63) and moves the balance under the "since" rule of §11.3 (Sync doc §9).
4. That cycle's money type (§13.5) and report-card grade (§13.6) stay locked; the monthly read notes the late entries (§13.7) (CL 63).
5. Not settled by CL 63 (**PROPOSED (engine)**, §19 G27):
   - The closed cycle's D5 attribution (§5.3) is recomputed, so its Roll line in plan vs actual matches its Lifestyle line. A change in its `rollClosing` moves the current cycle's Roll opening by the same amount; the current cycle's planned contribution, fixed on salary day, is not recomputed. The Roll never goes negative. PR-Cat §7 rule 6 calls the draw "final at cycle close", so one of the two texts needs a reading.
   - Cycle rewards decided at the close (`lifestyle_within_plan`, `balance_fresh`, §12.4) are not revisited, in line with the locked money type and grade.
   - The identity worked out on salary day (§13.7 rule 1) stands; the next recalculation uses the updated figures.
   - A salary credit skipped at 00:05 (§11.3 rule 2) is checked again when an expense whose logged day falls in the 5-day window arrives late (logged day per Sync doc §9).
6. Later grades and "vs usual" average the updated totals of earlier cycles; only the closed cycle's own grade stays as it was (**PROPOSED (engine)**).

---

## 12. Goals, streaks, coins and referrals

### 12.1 Goals

| Rule | Detail | Source |
|---|---|---|
| Target | ₹500–₹50,00,000 | SH §10.2 |
| By when | 3, 6 or 12 months; default 6 | SH §10.2 |
| Months left | Whole months to the goal date; a part month counts as one; at least 1 | **PROPOSED (engine)**, WS1-19 |
| Save every month | `(target − saved) ÷ months left`, rounded **up** to the rupee so the goal is met; ₹0 once saved ≥ target | SH §10.2; rounding WS1-19 |
| A day | Monthly ÷ 30, rounded half-up to the rupee | SH §10.2 "rounded" |
| Milestones | 25%, 50%, 75%, 100%; each crossed once per goal | SH §13.3 |
| Emergency fund goal | System goal fed by the plan, created only when the user accepts it. Target: the next emergency-fund level (1×, then 3×, then 6× S, PR-ID §3), stepping up when reached; monthly `plan.emergency` | plan §3 D; PRD §7.6 rule 1 (**Proposed** there); PR-BRD §03 |
| First goal | Pre-filled from the next milestone, e.g. "Emergency fund ₹50,000 → The Strategist" | plan §4 stage 4 |
| How many | Up to 5 goals, free while Plus is off | CL 10 (SH §11.1 "up to 5 goals") |
| Set-aside | On salary day the goal's monthly saving leaves left until salary until deposited | SH §10.7 |

**Goal reward (250 coins) checks**, all must pass (SH §13.4):

| Check | Rule | Failure key |
|---|---|---|
| Age | Goal created ≥ 30 days before today | `goal_too_new` |
| Size | Target ≥ ₹2,000 | `target_too_small` |
| Deposits | At least 4 deposits, on 4 different days (**PROPOSED (engine)**, WS1-17) | `too_few_deposits` |
| Fresh balance | Balance set at most 7 days ago (**PROPOSED (engine)**, WS1-18) | `balance_not_recent` |

SH §13.4's "balance ≥ goal amount" check is dropped: goal money leaves the spending balance (CL 40, **Proposed** (Q13); PRD §7.6 rule 5). WS1 still has `balance_below_goal` (§20 D-23).

Deleting the goal or lowering its target within 30 days after the reward reverses it (SH §13.4), under the CL 34 rule (§12.4). One goal reward per calendar month (SH §13.3; month per WS1-16).

### 12.2 Streak and freeze

D6, SH §10.7, CL 33:

1. A streak day is an IST calendar day with at least one entry: an expense, an income, or a "No spend today" tap (CL 33). A balance update is not an entry (**PROPOSED (engine)**: SH §10.7 counts entries; the balance edit is not one, SH §10.4).
2. A day counts on the date the entry was **logged**, not the date the money moved, so a backdated entry can't repair a missed day (D6 "no repair after a break"; **PROPOSED (engine)**). The logged day is the IST date of the clock-corrected save time; if the clock skew is over 10 minutes or the entry arrives more than 48 hours after it was saved, it is the IST date the server received it (Sync doc §9, proposed there). A late entry under CL 63 counts for the streak on its logged day, never on its entry date.
3. Each day is closed after IST midnight. The server closes the last 3 IST days again on every push and in the 01:00 job (Sync doc §10; PRD §9.5 rule 5), so an entry that arrives within 48 hours of its save counts on its logged day: a `frozen` or `broken` day becomes `extended` and a used freeze is returned (vectors S-9, S-10). The function is pure, so closing a day again from the state before it gives the same result as closing it on time with the entry present:

| State | Day had an entry | Outcome | New state |
|---|---|---|---|
| any | yes | `extended` | current + 1; best = max(best, current) |
| current = 0 | no | `idle` | unchanged; no freeze used |
| current > 0, freezes ≥ 1 | no | `frozen` | current unchanged; freezes − 1 (applied automatically, D6) |
| current > 0, freezes = 0 | no | `broken` | current = 0 (strict, SH §10.7) |

4. Freeze: costs 50 coins, at most 2 held, bought with coins only and never sold for money (D6). `buyFreeze` fails with `max_held` at 2 and `insufficient_coins` below 50 unexpired coins.
5. The weekly reward (20 coins) is earned on every 7th streak day (7, 14, 21, …). A frozen day doesn't advance the count, so it doesn't count towards the 7 (SH §13.3; WS1).
6. Several missed days in a row each use one freeze; when none are left the streak breaks.
7. The 7-Day Streak badge is earned the first time the streak reaches 7 (SH §13.6).

### 12.3 No-spend days

CL 33 (owner, 2026-12-06): the user taps "No spend today". The tap counts as that day's entry for the streak and earns the no-spend coins. A day with nothing logged earns nothing. The orchestrator's brief of 2026-12-06 adds that the tap is one per IST day and can't be backdated; the row's wording ("No spend today") implies this without stating it, and WS1 built it that way.

1. `noSpendCheck` accepts the tap only for today (IST) and only if no expense dated today exists: otherwise `not_today` or `has_expenses` (CL 33 as briefed; WS1 `habits/no-spend.ts`). Nothing in the date picker, the parser or a late entry (§11.7) can mark an earlier day.
2. One mark per day: a second tap the same day changes nothing, and the coins are paid once a day (CL 33 as briefed; WS1 `coins.ts`).
3. Coins: 5 per no-spend day, at most 8 per calendar month (SH §13.3; WS1-16). The cap counts days whose coins stand: a day cleared under rule 4 frees its slot only when all its coins were taken back; if any had been spent, it still counts (owner, 2026-12-10, CL 75).
4. If an expense dated on a marked day is added afterwards (later that day, or backdated from a later day, including a late entry under CL 63), the mark is cleared and that day's no-spend coins are reversed under the CL 34 rule. The streak day stays counted, because the tap was logged that day (§12.2 rule 2) (owner, 2026-12-10, CL 70; §19 G13; WS1-33, not built yet).
5. No-Spend Hero badge: 8 no-spend days in one cycle (SH §13.6; WS1 `NO_SPEND_HERO_DAYS`). A day cleared under rule 4 doesn't count, because its mark is gone (CL 70).

### 12.4 Coins

Ground rules (SH §13.1; plan §3 rule 7): no cash value, no transfer, no cash-out; only PaisaRoll's own rewards; never linked to loans; coins expire 12 months after they are earned, oldest first; 10 coins = ₹1 is an internal cost figure, never shown.

**V1 earn table** (SH §13.3, with plan §2.3 changes; WS1 `COIN_RULES`):

| Reason key | Coins | Limit | Habit (daily cap) | Source |
|---|--:|---|---|---|
| `tracker_setup` | 50 | Once | No | SH §13.3, §10.1 |
| `first_goal` | 25 | Once | No | SH §13.3 |
| `goal_milestone` | 25 | Per goal and milestone (25/50/75%); target ≥ ₹2,000 | No | SH §13.3; PRD §9.9 (**Proposed** scope there) |
| `goal_achieved` | 250 | Per goal; 1 per calendar month; §12.1 checks | No | SH §13.3–13.4 |
| `streak_week` | 20 | Every 7th streak day | Yes | SH §13.3 |
| `no_spend_day` | 5 | 8 per calendar month | Yes | SH §13.3; CL 33 |
| `lifestyle_within_plan` | 50 | Once per cycle | Yes | derived (plan §2.3) — business sign-off; predicate `lifestyleOverspend = 0` at cycle close (§5.3), R-table, pending. WS1-34 asks whether 10 or more expenses in the cycle should also be required, so a user who logs nothing isn't paid |
| `balance_fresh` | 20 | Once per cycle; balance never outdated during the cycle | Yes | SH §13.3 |
| `weekly_checkin` | 10 | Once a week, on Done | Yes (**PROPOSED (engine)**) | PRD §9.6 rule 3, §9.9 (**Proposed** there) |
| `referral` | 100 | Per friend; 5 per calendar month | No | plan §2.3 |

Not in V1: credit-score check (Phase 2, C6); Plus 2× on habits (Plus off, C5; config multiplier 1).

Rules:

1. **Daily cap**: at most 200 coins a day from habit rewards (SH §13.4). Habit rewards are the rows Shugyo doubles for Plus (SH §13.3 "Plus 2×" column). At the cap the last grant is partial (**PROPOSED (engine)**, WS1-15).
2. **Per-month limits** use the calendar month of the earn date; cycle rewards are once per cycle (**PROPOSED (engine)**, WS1-16).
3. **Expiry**: `expiresOn = earn date + 12 months`, clamped to the month's last day (29 Feb 2028 → 28 Feb 2029). The nightly job (02:00 IST, plan §6) writes one `expire` entry for what is left of each lot whose `expiresOn ≤ today`. A push goes out 30 days before (SH §13.7).
4. **Spending**: only unexpired coins count; spends take the oldest lots first (FIFO, SH §13.1). V1 spend reasons: `streak_freeze` (50, D6) and `wrap_theme` (Sunset 50, Royal Night 100, SH §13.5–13.6; names pending Q4). Plus months (990), memberships and score refresh aren't offered in V1 (C5, C6, CL 12).
5. **Ledger**: the balance is always the sum of the ledger, never stored (SH §13.7). Entry: id, user, type (`earn` / `spend` / `expire` / `reverse`), reason, amount (+/−), date, `expiresOn` on earns, ref (goal, cycle, friend).
6. **Reversal** (CL 34, owner 2026-12-06): reversing a reward takes back only the coins of that reward still unspent (the remainder of its own lot). The balance never goes below zero. WS1's `coins.ts` now does this (WS1-14, decided; §20 D-13 resolved).

### 12.5 Referral eligibility

plan §2.3 (CL 15), replacing the BRD's "friend's PAN is new" because V1 collects no PAN. The referrer earns 100 coins only when every check passes:

| Check | Failure key |
|---|---|
| Friend's phone number never registered before | `phone_seen` |
| Friend's device never seen before | `device_seen` |
| Device passes Play Integrity (Android) or App Attest (iOS), verified server-side | `integrity_failed` |
| Friend finished tracker setup | `setup_unfinished` |

Plus: at most 5 referral rewards per calendar month (plan §2.3; WS1-16); one account per device and per mobile number (SH §13.4). Squad Builder badge at 3 qualified friends (plan §2.3).

One exception, admin only and audited: an admin may approve a held referral payout when the device check failed or was missing (A-07; PRD §9.8, §13.7; owner, conflict-log 107 J5).

### 12.6 Badges

plan §3 E; SH §13.6 (Phone Achiever renamed Goal Achiever):

| Badge | Earned when |
|---|---|
| Goal Achiever | A goal reaches 100% |
| 7-Day Streak | Streak reaches 7 |
| No-Spend Hero | 8 no-spend days in one cycle |
| ₹10K Saver | ₹10,000 saved in total: the sum of goal deposits, including the emergency-fund goal (**PROPOSED (engine)**) |
| A Grade | Overall report-card grade A for a closed cycle, awarded at the cycle close only, never for a mid-cycle "so far" grade (§13.6; conflict-log 107 C6) |
| Squad Builder | 3 qualified referrals |

---

## 13. Insights

### 13.1 Minimum data

Insights need 10 or more expenses in the cycle; otherwise "Add a few more expenses to unlock your insights" (SH §12.6).

### 13.2 Formulas

SH §12.6:

| Insight | Formula | Rounding |
|---|---|---|
| Days of work | category spend ÷ (salary ÷ 30) | One decimal, half-up: `tenths = roundHalfUp(spend × 300 ÷ salary)`; `null` without a salary (WS1) |
| Goal share | amount ÷ goal target × 100 | Whole percent, half-up (**PROPOSED (engine)**) |
| vs usual | (this cycle − 3-cycle average) ÷ 3-cycle average | Basis points, half-up (WS1); `null` when the average is ₹0 |

How many past cycles "usual" needs is a difference: WS1 averages whatever exists (WS1-22); this spec reads the 3-cycle average as a full 3 cycles, the same rule the owner set for the grade (CL 32). §20 D-14. While a cycle is open it is compared up to the same day of each earlier cycle; a finished cycle is compared with whole cycles, so a 28-day February counts all of a 31-day January (`samePoint`, as the grade does; **PROPOSED (engine)**).

### 13.3 Insight tiles and goal tip

1. Pool: merchant group, biggest day, category jump ≥ 15%, no-spend days, subscriptions, days of work. Show the 2 highest-scoring; never the same insight two cycles in a row (SH §12.6). How a tile is scored is not defined in any source (**PROPOSED (engine)**, §19 G9).
2. Home shows one new micro-insight a day from a pool with cooldowns (plan §4 stage 6); cooldown length is **PROPOSED (engine)**, §19 G9.
3. Goal tip: take the top category of the Lifestyle bucket (Shugyo: Wants), cut 2 typical transactions a week, add the saving to the monthly goal amount, recompute the goal date; show only if the date moves by 2 weeks or more (SH §12.6; bucket remap in the R-table, pending). Suggestions are budgeting moves only, never a product (Design components; plan §3 rule 6).

### 13.4 Day map

SH §12.5. One cell per day of the cycle. The engine returns the contract's `DayCell.band` keys (owner, 2026-12-10, CL 74). With a daily plan, a day is banded against it (R10, **PROPOSED**, R-table pending sign-off). With no daily plan (for example the skip path before the quiz), the fixed SH amounts below apply, so the map is never blank. Both sets of thresholds are kept in config:

| Key | Day spend (fixed SH value, used when there is no plan) |
|---|---|
| `no_spend` | ₹0 with a "No spend today" tap (CL 33) |
| `nothing_logged` | ₹0 and nothing logged (CL 33 separates a confirmed no-spend day from an unlogged one) |
| `light` | below ₹300 |
| `medium` | ₹300–₹799 |
| `dark` | ₹800 or more |
| `future` | a day after today |

`dayBand(expenses, perDay, remaps, { noSpend, future })` returns the key. `future` wins; then, with no spend, `no_spend` only when `noSpend` is set: pass it only for a day whose mark still stands (a mark cleared under CL 70 gives `nothing_logged`). The two sets of thresholds read different spend: with no daily plan (`perDay` null), **all** of the day's spend against the fixed amounts; with a plan (R10), only the day's **Daily needs + Lifestyle** spend against `perDay`, so a rent-only day is `light`.

Flags: `today` (outlined), `future` (dashed). Facts: no-spend days vs last cycle, the weekday with the highest average, the biggest day; weekday-average bars (SH §12.5). Day spend = expenses dated that day. A bill marked paid counts only through the entry it creates: a credit-card bill records a `card_bill_payment` (not a spend), or one spend when the user says the card spends weren't logged (CL 48, **Proposed** (Q13); categories §8 rule 5; PR-BRD §05 "count underlying purchases once").

### 13.5 Money type

SH §12.7: 15 types, each with a qualifying rule and a strength; the strongest wins. Thresholds that assumed 50·30·20 are re-based on PaisaRoll buckets and kept in config (plan §2.3; CL 6). Re-based values are in the R-table (R-table, pending).

| Group | Type | Qualifies (SH §12.7) | Strength | Proof line (SH) | PaisaRoll |
|---|---|---|---|---|---|
| Saving | Super Saver | Saved ≥ 20% of salary | saved% ÷ 20% | "You saved 24% of your salary" | Re-based: R-table, pending |
| Saving | On-Track Saver | Goal deposit made every week | weeks on time ÷ weeks | "4 of 4 goal deposits on time" | Unchanged |
| Saving | Comeback Kid | Spend ≥ 15% below own 3-cycle average | drop% ÷ 15% | "18% less than your usual" | Unchanged |
| When | Weekend Spender | Weekend daily average ≥ 1.5× weekday average | ratio ÷ 1.5 | "Weekends cost 2.3× weekdays" | Unchanged |
| When | Payday Splurger | ≥ 40% of Wants spend in the first 5 days after salary | share ÷ 40% | "45% spent in the first 5 days" | Wants → Lifestyle bucket: R-table, pending |
| When | Night Owl | ≥ 30% of expenses after 10 pm | share ÷ 30% | "1 in 3 spends after 10 pm" | Unchanged; counts entries with a logged time (IST); statement rows have none and are left out (**PROPOSED (engine)**) |
| When | Early Spender | Last 7 days' spend ≤ 40% of the first 7 days | (first ÷ last) ÷ 2.5 | "Spent big early, tight at month end" | Unchanged; last 7 days at ₹0 needs a strength cap (§19 G14) |
| What | Foodie | Food ≥ 30% of spend | share ÷ 30% | "Food was 34% of your spends" | SH's Food here meant food orders (SH §12.1 puts "Food orders" in Wants). PaisaRoll's Food is groceries and tiffin, and CL 61 gives food orders their own category, Eating out. Which category or categories Foodie reads, and at what share: R-table, pending (R11) |
| What | Shopaholic | Shopping ≥ 25% | share ÷ 25% | "₹4,100 on shopping" | Unchanged |
| What | Traveller | Travel ≥ 20% | share ÷ 20% | "Travel took 22%" | Unchanged |
| What | Auto-Pay Fan | 4+ subscriptions or ≥ 8% of spend | count ÷ 4 | "5 subscriptions, ₹1,240" | "Subscription" is undefined in PaisaRoll (§19 G12) |
| How | Little-by-Little | 40+ expenses under ₹200 | count ÷ 40 | "52 small spends add up to ₹4,900" | Unchanged |
| How | Big-Ticket Buyer | One expense ≥ 25% of cycle spend | share ÷ 25% | "One ₹6,000 buy this month" | Excluding rent and EMIs: R-table, pending |
| How | Steady Planner | All 3 buckets Healthy | 1.0 | "All 3 buckets healthy" | Re-based on PaisaRoll lines: R-table, pending |
| Fallback | Balanced | Nothing qualifies | — | "No big swings this month" | Unchanged |

Selection (SH §12.7, steps verbatim in substance):

1. Unlock: 10+ expenses and 15+ days of data, else "Your money type unlocks after 10 expenses" (also plan §4 stage 8).
2. Compute every qualifying type and its strength.
3. If a Saving type is within 10% of the top strength, it wins. Read as `strength ≥ 0.9 × top` (**PROPOSED (engine)**).
4. If the winner was the type in each of the last 2 cycles, use the second-best if its strength ≥ 0.8 × the winner's; otherwise keep it and show "3 months in a row".
5. Ties: Saving > How > When > What, then higher strength.
6. Nothing qualifies → Balanced.
7. Also show one "also" type from a different group: the best qualifying type outside the winner's group.

During the cycle the type is "so far this month" and can change; it locks on salary day, and the monthly read and insights must match for a closed cycle (SH §12.7). Late entries accepted under CL 63 never change a locked type (CL 63; §11.7).

### 13.6 Report-card grade

SH §12.8; CL 32 (owner, 2026-12-06):

1. Each category is graded against the user's own 3-cycle average: A = at or below the average, or up to +5%; B = above +5% up to +15%; C = above +15% up to +30%; D = above +30%. Bounds are inclusive at the top (`this × 100 ≤ avg × 105` is A) (**PROPOSED (engine)** for the edges).
2. The first grade appears on the 4th salary day, against a full 3-cycle average. Until then the monthly read says "building your baseline" (CL 32). Salary days are counted from after tracker setup: the setup day is never salary day 1, even when setup falls on a salary day. The closed cycle is graded against the 3 full cycles before it (owner, 2026-12-10, CL 73). A short first cycle (joined mid-cycle) doesn't count as one of the 3, so the first grade may come one salary day later (PRD PQ-45, **Proposed** there; vector GR-1a).
3. A category with no spend in those 3 cycles isn't graded (**PROPOSED (engine)**, WS1 proposal).
4. Overall grade: weighted by spend share and mapped to A, A−, B+, B, B−, C+, C, D (SH §12.8). The mapping is **PROPOSED (engine)** (WS1 proposal, §19 G11): A = 4, B = 3, C = 2, D = 1; weighted average ≥ 3.75 A, ≥ 3.5 A−, ≥ 3.25 B+, ≥ 2.75 B, ≥ 2.5 B−, ≥ 2.25 C+, ≥ 1.75 C, else D.
5. "Fix one thing" = the worst-graded category with the largest spend (SH §12.8).
6. A cycle's grade locks on salary day; late entries accepted under CL 63 don't change it (CL 63; §11.7).

### 13.7 Monthly read

SH §12.9; plan §3 F and §4 stage 9:

1. Created on salary day for the cycle that just ended. Order on salary day: cycle close and D5 attribution (§5.3) → monthly read → plan rolls over (Roll carries forward) → identity recalculated → level-up moment if the identity rose (plan §4 stage 9).
2. Five cards (SH §12.9): headline (a saving moment, e.g. "You saved ₹2,500 for your phone"); four stats (Spent, Biggest day, Top category, No-spend days); report card (grade, comparison with last month, fix one thing; "building your baseline" before the 4th salary day); money type; next month: the next milestone and its ETA, plus a level-up teaser when the level rose (CL 53; PRD §8.9).
3. The share card shows the identity and the next milestone only, never amounts (plan §3 F), so the milestone appears without its amount.
4. Name and themes: "Your month" and the Wrap theme names are not final (Q4).
5. Late entries (CL 63; §11.7): the read gains the note "Updated with late entries" (PRD §8.9; Sync doc §9). Its Spent, Biggest day, Top category and No-spend days figures are recomputed from the updated entries, so the read and Insights still match (SH §12.7); its report card and money type stay locked (CL 63). Which cards recompute is **PROPOSED (engine)** (§19 G27). The engine returns the recomputed facts (§11.7). The api builds and stores the monthly read (WS6's brief, item 12): it sets `lateEntries: true` and keeps the locked report card and money type. The copy is the app's (D10).

### 13.8 Weekly check-in

In V1 (C4); timing proposed Sunday 7pm IST (Q3). Its cards are in PRD §9.6 (**Proposed** there): days logged and streak; spent this week and Lifestyle left this cycle; one win; one thing to try; bills due and days to salary. Done earns `weekly_checkin` (§12.4).

---

## 14. Statement detection

Statement PDFs are parsed by the Python service `apps/statement-parser` (WS5), not by this package. Its contract and the owner's decisions are in the Parser doc. This section records the source rules so the two stay consistent; the engine's only shared asset is the category dictionary (§6.3).

| Rule | Detail | Source |
|---|---|---|
| File | PDF only, at most 10 MB; password optional; read in memory, never stored | SH §11.5–11.6; plan §6 |
| Length | 3–6 months. Under 3: "Upload at least 3 months". Over 6: only the latest 6 months are kept, with a warning | SH §11.6; Parser doc (owner) |
| Rows | Date, description, debit, credit, balance | SH §11.6 |
| Banks | HDFC, SBI, ICICI, Axis, Kotak first; others through the generic table parser | SH §11.6; plan §3 C |
| Category | In order: non-spend kinds (savings, card payment, ATM cash, own transfer: no category); merchant names; EMI codes; dictionary keywords (whole words); NACH/ACH/ECS mandates → EMIs; else Other | SH §11.6 "same dictionary as 11.3, plus UPI merchant names"; Parser doc (owner) |
| Salary | Credits within ±10% of each other, on dates within ±3 days of one day of the month (month-end aware), in 3+ months → salary amount (latest credit) and salary day (median, clamped to the month's length) | SH §11.6; Parser doc |
| Bills | Spend debits to the same payee within ±5%, within ±3 days of one day of the month, in 3+ months, plus a frequency guard (payments are at least half of that payee's debits) | SH §11.6 "same amount (±5%) on a similar date"; Parser doc (owner) |
| Pattern | Calendar months; monthly averages prorated by days covered ÷ 30.4375; per-category averages rounded **up** to ₹500 | SH §11.6–11.7; Parser doc |
| Closing balance | Used only if the statement ends 0–7 days before today; else ask "What's your balance today?" | SH §11.6 |
| Saved data | Only the items the user applies (salary, salary day, bills) and the pattern summary; transactions aren't saved, except an optional import of the current cycle's rows with `source = statement` | CL 47 (**Proposed** (Q13)); SH §11.6 |

How the app uses the results:

1. The per-category averages are shown as "your usual spend". They pre-fill salary, salary day and bills but leave the plan unchanged (Q6, proposed).
2. Rows from the optional current-cycle import (CL 47) enter the tracker with the parser's category; non-spend debits never become expenses (Parser doc).
3. Imported rows carry no time of day, so Night Owl ignores them (§13.5).
4. Imported rows don't count as streak entries: the streak rewards daily logging (**PROPOSED (engine)**, §19 G15).

---

## 15. Text parser (English and Hinglish)

Rules only: no outside service ever sees an entry (D7). Voice uses on-device speech-to-text, then the same parser (SH §11.3). Unlimited while Plus is off (plan §2.3). Reference examples: "Aaj 240 ka lunch", "Lunch 250, auto 80", "kal 500 petrol" (plan §6).

### 15.1 Grammar

1. **Split** the text into parts on commas, "and" and new lines (SH §11.3; SH-6.5 splits on `,` and `\band\b`). WS1 also splits on `;` and on Hinglish "aur" (seed — extend from data). PR-Cat §9.3 adds "&" and "+"; WS1 doesn't split on them yet (**PROPOSED (engine)**, §20 D-18).
2. **Grouping commas** inside a number (`1,200`, `1,20,000`) don't split. WS1 treats every digit-comma-digit as grouping. This spec accepts only valid groupings (Indian `d{1,2}(,dd)*,ddd` or international `d{1,3}(,ddd)+`), so "250,80" splits into two parts (§20 D-16).
3. **Amount**: each part is words plus a number (SH §11.3), and the number can stand anywhere in the part (plan §6 examples). Accepted forms:

| Form | Example | Source |
|---|---|---|
| Plain | `240` | SH §11.3 |
| Rupee sign or Rs prefix | `₹240`, `Rs 240`, `Rs.240` | SH-6.5 (optional ₹, "rs" or "rs." before the number) |
| Grouping | `1,200`, `1,20,000` | SH-6.5 (`\d[\d,]*`) |
| Decimal | `99.50` | WS1 |
| Thousands suffix | `2.5k` → ₹2,500 | **PROPOSED (engine)**: orchestrator brief; WS1 |
| Suffixes | `240rs`, `240/-` | seed — extend from data (WS1) |
| Words after the number | `250 rupees`, `250 rupaye` | PR-Cat §9.3; the words are fillers (rule 7) |
| Hinglish multipliers | `5 sau` → ₹500, `2 hazaar` → ₹2,000, `dedh hazaar` → ₹1,500, `dhai hazaar` → ₹2,500 | **PROPOSED (engine)** from PR-Cat §9.3: `sau` × 100 and `hazaar` × 1,000, after a number or after `dedh` (1.5) or `dhai` (2.5); other spellings are seed — extend from data. Not in WS1 (§20 D-18) |

4. **Range**: ₹1–₹10,00,000 (SH §10.5). A part with no number, or a number outside the range, goes to `unparsed` as typed.
5. **Several numbers in one part**: WS1 takes the first as the amount and flags `ambiguous`. This spec prefers a number with a currency marker (₹, Rs, k), else the last number (SH-6.5 reads the number at the end), and flags `ambiguous` (§20 D-15). Either way the user reviews the list before saving.
6. **Date words** set `dayOffset`: `aaj`, `today`, `abhi` → 0; `kal`, `yesterday` → −1 (Hinglish "kal" also means tomorrow; entries are for money already spent: **PROPOSED (engine)**, WS1-20; PR-Cat §9.3 agrees, "only backwards, never tomorrow"); `parso`, `parson`, "day before yesterday" → −2 (**PROPOSED (engine)**; PR-Cat §9.3 lists `parso`). A date word applies to its part and carries forward to later parts until another date word appears (WS1). The caller turns the offset into a date and checks it with `entryDateStatus` (§11.7): a date in the cycle that just closed is accepted within its 7-day window (CL 63; PR-Cat §9.3 and §10 check 7); an older date is not saved and the app asks for another date (`cycle_closed`, Sync doc §9).
7. **Fillers** removed from the label: ka, ki, ke, ko, pe, par, me, mein, for, on, at, spent, paid, the, a, an, of, rs, inr, rupees, rupaye, rupay (seed — extend from data; WS1).
8. **Label**: the remaining words, at most 40 characters (SH §10.5 "What was it?" 40 chars).
9. **Category**: `categorize(words)` (§6.3).
10. The app shows the "understood" list with category chips and "left until salary after this" before saving (SH §11.3).
11. The parser never throws (WS1 property).

```ts
interface ParsedItem { label: string; amount: Paise; category: CategoryId; dayOffset: 0 | -1 | -2; ambiguous?: true }
interface ParseResult { items: ParsedItem[]; unparsed: string[] }
```

### 15.2 Not supported in V1

Number words other than the PR-Cat §9.3 multipliers ("pachaas", "two fifty"), "lakh"/"lac" suffixes and Devanagari digits appear in no source; they are not parsed (§19 G7). "dhai sau" (₹250) parses through the multiplier rule above.

---

## 16. EMI and INR formatting

### 16.1 EMI

SH §9:

```
r        = yearly rate ÷ 12 ÷ 100
EMI      = P × r × (1 + r)^n ÷ ((1 + r)^n − 1);   EMI = P ÷ n when r = 0
EMI      → rounded to the nearest rupee
total    = rounded EMI × n
interest = total − P
```

Check value (SH §9): ₹20,000 at 24% for 6 months → EMI ₹3,571, interest ₹1,426, total ₹21,426.

Presets (SH §9):

| Loan type | Default amount | Amount range | Default tenure | Tenure choices | Default rate | Rate range |
|---|---|---|---|---|---|---|
| Home | ₹30,00,000 | ₹1,00,000–₹1,00,00,000 | 240 months | 5–30 years | 8.5% | 6–15% |
| Personal | ₹20,000 | ₹5,000–₹5,00,000 | 6 months | 3, 6, 9, 12, 18, 24 months | 24% | 12–36% |
| Card | ₹50,000 | ₹5,000–₹5,00,000 | 12 months | 3–24 months | 15% | 12–42% |

Tip: "This EMI is 11% of your salary." The share is EMI ÷ salary as a whole percent, half-up; none without a salary (SH §9; WS1). SH §9's second sentence, "Lenders usually prefer total EMIs under 40%", is dropped as lending guidance, and "Add as an EMI reminder" is added (CL 49, **Proposed** (Q13); C6; PRD §11 rule 4). The calculator's loan button stays hidden until Phase 2 (plan §3 H; CL 19).

`(1 + r)^n` must give the same bits on Hermes and Node. WS1 uses the `**` operator; this spec asks for exponentiation by repeated squaring with plain multiplications (§20 D-3).

### 16.2 Full amounts

1. `formatInr(p)`: whole rupees (half away from zero) with Indian grouping: ₹1,23,457; ₹1,00,00,000 (plan §3 rule 4; plan §5.4). No `Intl`: Hermes lacks compact `Intl` on iOS and Android behaviour varies (plan §5.4; Design research).
2. Negative amounts put a minus sign before ₹: "−₹250" with U+2212, as in SH-J p.12 ("−₹250", copied into Design components) and Site `levelquiz.js` `inr`. WS1 uses ASCII "-" (§20 D-1).
3. A value that rounds to ₹0 shows "₹0" with no sign (**PROPOSED (engine)**).
4. Coins are whole numbers with Indian grouping and no ₹ sign (Design components, coin pill).

### 16.3 Compact amounts

Plan §5.4 and Design (brand-and-tokens §4.3): ₹1,23,457 · 1.2L · 2.5Cr, used only where space is tight (chart labels, tiles), never in a field being edited or where the exact value matters.

Required: ₹1,23,457 → ₹1.2L; ₹1,00,000 → ₹1L; ₹2,50,00,000 → ₹2.5Cr. Beyond these the sources are silent. WS1 shows the full amount below ₹1 lakh and one decimal at L and Cr (₹12,34,567 → ₹12.3L). Design research quotes `Intl.NumberFormat('en-IN')` compact output as the reference, which gives ₹45K and ₹12L (two significant digits). One rule must be picked (§20 D-2).

### 16.4 Amounts as words

Screen readers hear amounts as words (plan §5.6): Indian system, rounded rupees. ₹1,00,000 → "one lakh rupees"; ₹1,20,500 → "one lakh twenty thousand five hundred rupees"; ₹1 → "one rupee"; ₹0 → "zero rupees"; negatives start with "minus" (WS1 `amountToWords`).

---

## 17. Golden vectors

All amounts are rupees here; tests use paise (× 100). Vectors marked "site" were run through the vendored Site engine on 2026-12-06. Scores appear only because tests need them; they are internal values.

### 17.1 Workbook scenarios (allocation and Roll)

Workbook › Scenario tests, all 16 rows. Every row was re-computed in integer paise with §4.2 and §5.1: all match the workbook's expected values and its own formula results, and the allocation check `S + Deficit − M − (EF + Lifestyle + Roll + Investment)` is 0 on every row. **No mismatches.**

| # | Scenario | S | M | E | R | Roll spend | Target | Complete | EF | Lifestyle | Roll | Investment | Roll closing | Deficit | Excess |
|---|---|--:|--:|--:|--:|--:|--:|---|--:|--:|--:|--:|--:|--:|--:|
| 1 | Baseline | 60,000 | 30,000 | 0 | 0 | 0 | 3,60,000 | No | 9,000 | 6,000 | 3,000 | 12,000 | 3,000 | 0 | 0 |
| 2 | Emergency complete | 60,000 | 30,000 | 3,60,000 | 0 | 0 | 3,60,000 | Yes | 0 | 6,000 | 6,000 | 18,000 | 6,000 | 0 | 0 |
| 3 | Roll near cap | 60,000 | 30,000 | 3,60,000 | 58,000 | 0 | 3,60,000 | Yes | 0 | 6,000 | 2,000 | 22,000 | 60,000 | 0 | 0 |
| 4 | Roll full | 60,000 | 30,000 | 3,60,000 | 60,000 | 0 | 3,60,000 | Yes | 0 | 6,000 | 0 | 24,000 | 60,000 | 0 | 0 |
| 5 | Roll spent at cap | 60,000 | 30,000 | 3,60,000 | 60,000 | 15,000 | 3,60,000 | Yes | 0 | 6,000 | 0 | 24,000 | 45,000 | 0 | 0 |
| 6 | Next cycle | 60,000 | 30,000 | 3,60,000 | 45,000 | 0 | 3,60,000 | Yes | 0 | 6,000 | 6,000 | 18,000 | 51,000 | 0 | 0 |
| 7 | Salary increase | 80,000 | 15,000 | 3,60,000 | 45,000 | 0 | 4,80,000 | No | 12,000 | 8,000 | 4,000 | 41,000 | 49,000 | 0 | 0 |
| 8 | Salary decrease over cap | 50,000 | 20,000 | 3,60,000 | 60,000 | 0 | 3,00,000 | Yes | 0 | 5,000 | 0 | 25,000 | 60,000 | 0 | 0 |
| 9 | Emergency near target | 60,000 | 30,000 | 3,58,000 | 0 | 0 | 3,60,000 | No | 2,000 | 6,000 | 3,000 | 19,000 | 3,000 | 0 | 0 |
| 10 | Rent replaced by EMI | 60,000 | 30,000 | 0 | 0 | 0 | 3,60,000 | No | 9,000 | 6,000 | 3,000 | 12,000 | 3,000 | 0 | 0 |
| 11 | Loan paid off | 60,000 | 15,000 | 3,60,000 | 0 | 0 | 3,60,000 | Yes | 0 | 6,000 | 6,000 | 33,000 | 6,000 | 0 | 0 |
| 12 | Mandatory deficit | 30,000 | 35,000 | 0 | 0 | 0 | 1,80,000 | No | 0 | 0 | 0 | 0 | 0 | 5,000 | 0 |
| 13 | Tight cash flow | 30,000 | 28,000 | 0 | 0 | 0 | 1,80,000 | No | 2,000 | 0 | 0 | 0 | 0 | 0 | 0 |
| 14 | Zero income | 0 | 10,000 | 0 | 0 | 0 | 0 | No | 0 | 0 | 0 | 0 | 0 | 10,000 | 0 |
| 15 | Roll overspend | 60,000 | 30,000 | 3,60,000 | 0 | 8,000 | 3,60,000 | Yes | 0 | 6,000 | 6,000 | 18,000 | 0 | 0 | 2,000 |
| 16 | Full roll before EF | 60,000 | 30,000 | 0 | 60,000 | 0 | 3,60,000 | No | 9,000 | 6,000 | 0 | 15,000 | 60,000 | 0 | 0 |

"Excess" is the workbook's "unfunded Roll spend" (column O = `MAX(0, F − E − K)`).

### 17.2 Rounding

| S (₹) | M | EF | Lifestyle | Roll | Investment | Note |
|--:|--:|--:|--:|--:|--:|---|
| 33,333.33 | 20,000 | 5,000.00 | 3,333.33 | 1,666.67 | 3,333.33 | 15% = 4,999.9995 → 5,000.00; 5% = 1,666.6665 → 1,666.67; lines sum to S − M exactly |
| 33,333.00 | 20,000 | 4,999.95 | 3,333.30 | 1,666.65 | 3,333.10 | exact percentages, no rounding needed |

### 17.3 PR-BRD §08 acceptance tests

| Test area (PR-BRD §08) | Expected behaviour (verbatim) | Vector |
|---|---|---|
| Emergency complete | 15% contribution stops; Roll increases from 5% to 10% | Scenario 1 → 2: EF 9,000 → 0; Roll 3,000 → 6,000 |
| Roll near/full cap | Partial contribution or zero; residual investment increases | Scenarios 3 and 4: Roll 2,000 / 0; investment 22,000 / 24,000 (vs 18,000 in Scenario 2) |
| Roll spent / salary falls | Resume next cycle; retain existing over-cap balance | Scenario 5 → 6: Roll resumes at 6,000; Scenario 8: ₹60,000 kept above the ₹50,000 cap, contribution 0 |
| Salary rises | Recompute emergency target, restart contribution if needed | Scenario 7: target 4,80,000; EF 12,000 restarts |
| Mandatory deficit | No negative contribution; flag deficit | Scenario 12: every line 0, deficit 5,000 |
| Unknown insurance / dependents | Provisional score and follow-up required | §17.6 I6 (term Not sure → provisional, confirm term); `check_dependents` vector in §17.7 |
| Income band boundary | No discontinuity in interpolated reference expense amounts | §17.9 B-7 |
| Score override | Most restrictive ceiling wins; no false High Roller | §17.6 I4 (score 91.67 → capped at The Money Master by `ef6`), I6 (86.25 → The Strategist by `term`) |

### 17.4 Plan §11 parity

Age 25, Mumbai, ₹50,000 salary, ₹23,500 essentials, health insured, no dependants (family health and term N/A), emergency fund ₹0, investments ₹0 (lifestyle ₹4,000 for the vector; any value up to the plan's ₹5,000 gives the same result):

| Output | Value |
|---|---|
| Identity | The Grinder (caps `ef1`, `ef3`, `ef6`; base The Strategist) |
| Plan | Essentials ₹23,500 / Emergency ₹7,500 / Lifestyle ₹5,000 / Roll ₹2,500 / Investing ₹11,500 |
| Next milestone | ₹50,000 emergency fund → The Strategist, 7 months (50,000 ÷ 7,500 = 6.7 → 7) |
| Bridge | `grinder`, obstacle `emergency` |

PR-ID §5 example: ₹50,000 salary, ₹25,000 expenses including the health premium, fund ₹0, investments ₹0 → target ₹3,00,000, EF ₹7,500, Roll ₹2,500 (lifestyle ₹5,000, investing ₹10,000), The Grinder capped by the fund below one month's salary, next The Strategist.

### 17.5 PR-ID §6 acceptance criteria

| Criterion | Test |
|---|---|
| Five names map to the internal bands | Score 20 → The Rookie; 20.01 → The Grinder; 40 → The Grinder; 60 → The Strategist; 80 → The Money Master; 80.01 → The High Roller (no caps) |
| EF below 1× salary never above The Grinder | Property §18 P-9 |
| Most restrictive cap wins | I4, I6, I10 |
| No numeric score, weight or level in the UI | Compile-time guard (§2.2) + runtime key scan over random results |
| Explanation and milestone match the gaps | I6 milestone confirms term; I10 milestone asks for own health cover |
| Allocation rules unchanged by identity | Plans in §17.6 equal `allocate()` on the same inputs |

### 17.6 Identity vectors (site)

Mumbai unless noted; premium ₹0. Amounts: home / daily / family / EMIs / lifestyle. Insurance: own / family / term.

| # | Age, S | Expenses | Insurance | E | I | Score | Caps | Identity | Next milestone (site) | Steps | Obstacle |
|---|---|---|---|--:|--:|--:|---|---|---|---|---|
| I1 | 25, 50,000 | 14,000 / 6,000 / 0 / 3,500 / 4,000 | Yes / N/A / N/A | 0 | 0 | 50.00 | ef1, ef3, ef6 | The Grinder | ₹50,000 → The Strategist, 7 months | emergency 3,00,000; investments 11,500 | emergency |
| I2 | 22, 30,000 | 15,000 / 9,000 / 3,000 / 3,000 / 0 | No / N/A / N/A | 0 | 0 | 15.38 | self_health, ef1, ef3, ef6 | The Rookie | free ₹13,500 a month → The Grinder | essentials 13,500; health; emergency 1,80,000 | essentials |
| I3 | 25, 20,000 | 14,000 / 8,000 / 0 / 0 / 0 | Yes / N/A / N/A | 0 | 0 | 23.08 | basic_living, overspend, ef1, ef3, ef6 | The Rookie | cut home, daily and family costs by ₹2,000 → The Grinder | deficit 2,000; emergency 1,20,000 | deficit |
| I4 | 30, 1,00,000 | 20,000 / 12,000 / 5,000 / 3,000 / 8,000 | Yes / Yes / Yes | 4,00,000 | 30,000 | 91.67 | ef6 | The Money Master | ₹6,00,000 → The High Roller, 14 months | emergency 2,00,000 | emergency |
| I5 | as I4 | as I4 | Yes / Yes / Yes | 6,00,000 | 30,000 | 96.25 | — | The High Roller | stay: keep investing ₹40,000 | investments 10,000 | none |
| I6 | as I4 | as I4 | Yes / Yes / Not sure | 6,00,000 | 30,000 | 86.25 | term | The Strategist, provisional | confirm term → The Money Master | term (confirm); investments 10,000 | investing |
| I7 | 28, 30,000 | 20,000 / 10,000 / 0 / 5,000 / 0 | Yes / N/A / N/A | 0 | 0 | 23.08 | overspend, ef1, ef3, ef6 | The Grinder | trim ₹5,000 and build ₹30,000 → The Strategist | deficit 5,000; emergency 1,80,000 | deficit |
| I8 | 30, 1,00,000, Pune | as I4 | Yes / Yes / Yes | 6,00,000 | 30,000 | 95.00 | — | The High Roller | stay | investments 10,000 | none |
| I9 | 27, 60,000 | 18,000 / 8,000 / 2,000 / 0 / 5,000 | Yes / N/A / N/A | 1,20,000 | 10,000 | 73.81 | ef3, ef6 | The Strategist | ₹1,80,000 → The Money Master, 7 months | emergency 2,40,000; investments 4,000 | emergency |
| I10 | as I9 | as I9 | No / N/A / N/A | 1,20,000 | 10,000 | 61.31 | self_health, ef3, ef6 | The Grinder | own health cover → The Strategist | health; emergency 2,40,000; investments 4,000 | health |
| I11 | 25, Not sure | as I1 | Yes / N/A / N/A | 0 | 0 | 100.00 | no_income | The Rookie, provisional | add your salary → The Grinder | — | unplanned (WS1-11) |
| I12 | 64, 1,00,000 | as I4 | Yes / Yes / Yes | 6,00,000 | 30,000 | 95.00 | — | The High Roller, provisional (`age_unsupported`) | stay | investments 10,000 | none |

Plans: I1 23,500 / 7,500 / 5,000 / 2,500 / 11,500; I2 all lines 0 (M = S); I3 deficit 2,000; I4 40,000 / 15,000 / 10,000 / 5,000 / 30,000; I5, I6, I8, I12 40,000 / 0 / 10,000 / 10,000 / 40,000; I7 deficit 5,000; I9, I10 28,000 / 9,000 / 6,000 / 3,000 / 14,000. References: I1 29,900; I2 16,500; I3 28,350 (extrapolated); I4 49,825; I7 38,400 (extrapolated); I9 33,000; I8, I11, I12 none.

I11 and I12 are the vectors for §20 D-6 and D-7: under this spec's reading I11 is unassessable with the no-quiz bridge, and I12 is not provisional.

### 17.7 Bridge vectors

| # | Case | Stage | Obstacle |
|---|---|---|---|
| BR-1 | Quiz skipped | `no_quiz` | `unplanned` |
| BR-2 | Age 25, S 50,000; 5,000 / 5,000 / 0 / 15,000 / 5,000; Yes / N/A / N/A; E 0; I 0 (EMIs exactly 30%) | `grinder` | `emergency` |
| BR-3 | BR-2 with EMIs ₹15,001 | `grinder` | `debt` |
| BR-4 | I6 (term Not sure) | `strategist` | `investing`: Not sure never triggers `term` |
| BR-5 | I1 with E Not sure | `grinder` | `investing` (E unknown can't trigger `emergency`) |
| BR-6 | I5 | `high_roller` | `null` |
| BR-7 | I1 with family expense ₹5,000 and family health N/A | `grinder` | `emergency`; flag `check_dependents` |

Planks (render-only): `no_quiz` 8, `rookie` 2, `grinder` 8, `strategist` 12, `money_master` 16, `high_roller` 20.

### 17.8 D5 and D6

D5: the eight rows of §5.5 (D5-1 … D5-8).

D6 and CL 33 (streak and freeze):

| # | Start (current, freezes, coins) | Day | Expected |
|---|---|---|---|
| S-1 | 6, 0, — | entry logged | `extended`, current 7, weekly reward due (20 coins) |
| S-2 | 6, 1, — | nothing logged | `frozen`, current 6, freezes 0; next active day → 7 → weekly reward |
| S-3 | 6, 0, — | nothing logged | `broken`, current 0; no repair |
| S-4 | 0, 2, — | nothing logged | `idle`, freezes stay 2 |
| S-5 | 10, 2, — | three missed days | frozen, frozen, broken → current 0, freezes 0 |
| S-6 | 3, 1, 50 coins | buy freeze | ok: freezes 2, ledger `spend` −50 (`streak_freeze`) |
| S-7 | 3, 2, 500 coins | buy freeze | `max_held` |
| S-8 | 3, 0, 49 coins | buy freeze | `insufficient_coins` |
| S-9 | 6, 0, — | nothing synced by 01:00, so day 7 closes `broken`; an entry saved offline at 22:00 on day 7 syncs at 09:00 on day 8 | day 7 closed again: `extended`, current 7, weekly reward due |
| S-10 | 6, 1, — | day 7 closes `frozen` (freezes 0); an entry saved at 21:00 on day 7 arrives at 10:00 on day 8 | day 7 closed again: `extended`, current 7, the freeze is returned (freezes 1) |
| S-16 | 4, 0, — | day D empty; on D+1 the user logs an expense dated D | D still missed (`broken`): the logged date counts (§12.2 rule 2) |
| S-17 | 4, 0, — | "No spend today" tapped on D, no expense dated D | `extended`; 5 coins (`no_spend_day`) |
| S-11 | any | entry at 23:59:59 IST vs 00:00:00 IST | counts for D vs D+1. The caller turns the save time into its IST date; the engine takes the date (§12.2 rule 2) |
| S-12 | any | On D+1 the user tries to mark D | `not_today`; nothing changes (CL 33 as briefed) |
| S-13 | any | Expense ₹120 dated D, then a tap on D | `has_expenses`; the expense is D's streak entry |
| S-14 | any | Second tap on D | No change; 5 coins paid once |
| S-15 | 4, 0, — | Tap on D (5 coins, unspent); on D+1 an expense dated D is added | D's mark cleared; 5 coins reversed; D stays a streak day (CL 70, G13) |

### 17.9 Benchmarks

| # | Input | Expected |
|---|---|---|
| B-1 | Mumbai, 25, ₹50,000 | Affordable; reference ₹29,900 |
| B-2 | Mumbai, 25, ₹45,000 | Affordable (S = A); ₹28,350; no flag |
| B-3 | Mumbai, 25, ₹30,000 | Below Affordable; ₹28,350; `reference_extrapolated` |
| B-4 | Mumbai, 25, ₹1,00,000 | Premium; ₹37,600; `reference_extrapolated` |
| B-5 | Mumbai, 30, ₹1,00,000 | Comfortable; ₹49,825 |
| B-6 | Mumbai, 22, ₹42,000 | Comfortable; ₹21,000 |
| B-7 | Mumbai, 25, ₹59,999.99 and ₹60,000.01 | Both ₹33,000.00 after rounding to the paisa (continuity at the anchor) |
| B-8 | Kolkata, 25, ₹31,500 | Below Affordable (anchor ₹32,000, exact formula; the cached ₹31,000 would say Affordable) |
| B-9 | Pune, 30, ₹1,00,000 | Premium (anchors 51,000 / 72,000 / 98,000); reference none, `expense_benchmark_unavailable` |
| B-10 | Age 64; age 17.9 | `age_unsupported` (17.9 floors to 17) |
| B-11 | "bangalore"; "Other city" | Bengaluru; `city_unsupported` |
| B-12 | Salary ₹0; salary Not sure | `insufficient_income`; `salary_unknown` |

### 17.10 Tracker

| # | Input | Expected |
|---|---|---|
| T-1 | `cycleOf(2026-02-27, 31)` | start 2026-01-31, end 2026-02-27, next 2026-02-28 |
| T-2 | `cycleOf(2026-02-28, 31)` | start 2026-02-28, end 2026-03-30, next 2026-03-31 |
| T-3 | `cycleOf(2028-02-29, 30)` | start 2028-02-29, next 2028-03-30 |
| T-4 | Salary day 2026-12-01; expense logged 2026-11-26 | credit due |
| T-5 | Same, last expense logged 2026-11-25 | credit skipped; outdated |
| T-5a | As T-5, plus a "No spend today" marker logged 2026-11-28 | credit due (CL 33) |
| T-6 | Salary day 1. Balance ₹20,000 set 2026-12-01 10:00; expense ₹500 dated 11-30 logged 12-02; expense ₹300 dated 12-01 logged 12:00; income ₹1,000 dated 12-03; today 12-04 | ₹20,700 (the backdated ₹500 is already in the typed balance) |
| T-7 | Balance set 2026-11-28, today 2026-12-06, no entries since | outdated (8 days) |
| T-8 | Left ₹9,000, today 2026-12-06, salary day 1 | 26 days to salary; ₹ a day 346.15 (shown ₹346) |
| T-9 | Left −₹500 | ₹ a day ₹0; "Update your balance" |
| T-10 | `entryDateStatus(2026-11-30, received 2026-12-07, salary day 1)` | `late_closed` (close 12-01; last accepted day 12-07, PROPOSED boundary) |
| T-11 | Same, received 2026-12-08 | `cycle_closed` |
| T-12 | `entryDateStatus(2026-10-31, received 2026-12-02, 1)` | `cycle_closed` (two cycles back) |
| T-13 | `entryDateStatus(2026-12-08, received 2026-12-07, 1)` | `entry_date_in_future` |
| T-14 | `entryDateStatus(2026-12-05, received 2026-12-07, 1)` | `current` |
| T-15 | Salary day 31: entry 2026-02-27, received 2026-03-06 / 2026-03-07 | `late_closed` / `cycle_closed` (cycle 01-31 … 02-27 closes on 02-28, as in T-1 and T-2) |
| T-16 | Derived example (plan D5), numbers of PR-Cat §7: Lifestyle plan ₹5,000; Roll opening ₹0 + contribution ₹2,500. Closed cycle's Lifestyle ₹6,000 (Roll used ₹1,000, closing ₹1,500). On day 3 a late Eating out entry ₹800 dated in that cycle arrives | Lifestyle actual ₹6,800; Roll used ₹1,800; closing ₹700; current cycle's Roll opening ₹1,500 → ₹700 (PROPOSED, G27); money type and grade unchanged; monthly read `lateEntries: true` (set by the api, §13.7 rule 5) |

### 17.11 Milestones

| # | Case | Site and WS1 | This spec (§8.6) |
|---|---|---|---|
| M-1 | Plan §11 (I1) | ₹50,000 → The Strategist, 7 months | Same (score 55.21 at ₹50,000, above the 40 floor) |
| M-2 | I4 | ₹6,00,000 → The High Roller, 14 months | Same (no other gap) |
| M-3 | I9 | ₹1,80,000 → The Money Master, 7 months | Same (score 79.02 at ₹1,80,000, above the 60 floor) |
| M-4 | Pune, 29, S 57,000; 11,500 / 3,000 / 5,000 / 7,000 / 7,500; Yes / No / Yes; E 1,14,000; I 5,000 (The Strategist) | ₹1,71,000 → The Money Master, 7 months. But with ₹1,71,000 Site still returns The Strategist (score 54.80) | Smallest fund that reaches The Money Master: ₹2,24,393; at ₹8,550 a month that is 13 months |

### 17.12 Coins, goals, referrals

| # | Case | Expected |
|---|---|---|
| C-1 | 190 habit coins already today; weekly streak reward | 10 coins granted, limit `daily_cap` (WS1-15) |
| C-2 | 9th no-spend day in a calendar month | 0 coins, `per_month` |
| C-3 | Earned 2026-12-06 | expires 2027-12-06; the job that day expires what is left |
| C-4 | Earned 2028-02-29 | expires 2029-02-28 |
| C-5 | Lots: A 50 (Jan), B 100 (Mar); spend 70 | A 0, B 80 |
| C-6 | Only lot: goal reward 250; spend 200; goal deleted 10 days after the reward | reverse 50; balance 0 (CL 34) |
| C-7 | Lots A 100 (older), reward R 250; spend 200 (A 100, R 100); reversal | reverse R's remaining 150; balance 0 |
| C-8 | 80 coins, 60 of them expired | spending 50 fails (`insufficient_coins`) |
| G-1 | Target 15,000, saved 0, 6 months | ₹2,500 a month; ₹83 a day |
| G-2 | Target 15,000, saved 6,000, 4 months | ₹2,250; ₹75 |
| G-3 | Target 10,000, saved 0, 3 months | ₹3,334 (rounded up); ₹111 |
| G-4 | Today 2026-12-06; by 2027-06-06 / 2027-06-07 | 6 / 7 months left |
| G-5 | Target 10,000; deposit takes saved from 2,400 to 5,100 | crosses 25% and 50% |
| G-6 | Goal created 2026-11-06, checked 2026-12-06 / created 2026-11-07 | passes / `goal_too_new` |
| G-7 | Target ₹1,999 | `target_too_small` |
| G-8 | 4 deposits on 3 different days | `too_few_deposits` |
| G-9 | Balance set 8 days ago; balance ₹14,999 for a ₹15,000 target | `balance_not_recent` only (CL 40 drops `balance_below_goal`) |
| G-10 | Reward on 2026-12-06; target lowered 2027-01-05 / 2027-01-06 | reversal due (30 days) / not due |
| RF-1 | New phone, new device, attestation passed, setup finished | eligible, 100 coins |
| RF-2 | Device seen before | `device_seen` |
| RF-3 | 6th qualified friend in a calendar month | 0 coins, `per_month` |

### 17.13 Insights

| # | Case | Expected |
|---|---|---|
| IN-1 | Food ₹4,000, salary ₹30,000 | 4.0 days of work |
| IN-2 | ₹3,100, salary ₹32,000 | 2.9 days |
| IN-3 | This cycle ₹12,000; previous 10,000, 11,000, 12,000 | +9.09% (909 bps) |
| IN-4 | This cycle ₹12,000; only 2 previous cycles | WS1: average of 2, `cycles: 2`. This spec: none until 3 cycles (§20 D-14) |
| MT-1 | Weekend 1.533 (2.3×), Foodie 1.133 (34%), Comeback Kid 1.40 (21% below usual) | Comeback Kid (1.40 ≥ 0.9 × 1.533 = 1.38); also Weekend Spender. Foodie's 1.133 uses SH's 30% line; under R11's proposed 40% (§19, WS1-38) Food at 34% doesn't qualify, and the result is the same |
| MT-2 | Weekend 1.533 won the last 2 cycles; second best Foodie 1.133 | Keep Weekend Spender, "3 months in a row" (1.133 < 0.8 × 1.533 = 1.227). Same result if Foodie doesn't qualify (R11, as MT-1) |
| MT-3 | As MT-2 with Traveller 1.30 (26%) second | Traveller |
| MT-4 | 9 expenses | locked: "Your money type unlocks after 10 expenses" |
| GR-1 | Salary days 1–3 / 4th | "building your baseline" / first grade (CL 32) |
| GR-1a | Joined mid-cycle: salary days 1–4 / 5th | "building your baseline" / first grade (PQ-45, **Proposed**) |
| GR-2 | Category average ₹1,000: spend 1,050 / 1,051 / 1,150 / 1,151 / 1,300 / 1,301 | A / B / B / C / C / D |
| GR-3 | Food 50% A, Shopping 30% C, Travel 20% B | weighted 3.2 → B (PROPOSED mapping); fix one thing: Shopping |
| DM-1 | No plan: ₹0 with tap / ₹0 without / ₹299 / ₹300 / ₹799 / ₹800 | `no_spend` / `nothing_logged` / `light` / `medium` / `medium` / `dark` (CL 74) |

### 17.14 Parser

| # | Text | Expected |
|---|---|---|
| P-1 | "Aaj 240 ka lunch" | lunch, ₹240, Food, today (plan §6; Site) |
| P-2 | "Lunch 250, auto 80" | lunch ₹250 Food; auto ₹80 Travel |
| P-3 | "kal 500 petrol" | petrol, ₹500, Travel, yesterday |
| P-4 | "₹1,200 rent" | rent, ₹1,200, Rent |
| P-5 | "Rs.99 recharge" | recharge, ₹99, Bills |
| P-6 | "2.5k amazon" | amazon, ₹2,500, Shopping |
| P-7 | "kal 500 petrol aur 200 khana" | both yesterday; Travel ₹500, Food ₹200 |
| P-8 | "parso 150 dawai" | ₹150, Health, 2 days ago |
| P-9 | "samosa 30 and vada pav 20" | two items, Other (no keyword in any source) |
| P-10 | "dinner" / "lunch 0" / "car 20,00,000" | each in `unparsed` |
| P-11 | "2 samosa 40" | WS1: ₹2, ambiguous. This spec: ₹40, ambiguous (§20 D-15) |
| P-12 | "Lunch 250,80 auto" | WS1: one item ₹25,080. This spec: lunch ₹250 and auto ₹80 (§20 D-16) |
| P-13 | "Swiggy 320" | swiggy, ₹320, Eating out → Lifestyle (CL 61). WS1 today: Food (§20 D-17) |
| P-14 | "zomato 450, kirana 600" | Eating out ₹450; Food ₹600 |
| P-15 | "lunch from swiggy 320" | ₹320, Eating out (§6.3 rule 4, PROPOSED) |
| P-16 | "dedh hazaar rent" / "5 sau doodh" / "dhai sau chai" | ₹1,500 Rent / ₹500 Food / ₹250 (PROPOSED multipliers; WS1 today: `unparsed` / ₹5 / `unparsed`, §20 D-18) |
| P-17 | "lunch 250 + auto 80" and "lunch 250 & auto 80" | two items each (PROPOSED; WS1 today: one item ₹250 flagged `ambiguous`, §20 D-18) |
| P-18 | "kal 500 petrol" typed 2026-12-01, salary day 1 | dated 2026-11-30, `late_closed`: saved into the closed cycle (CL 63; PR-Cat §10 check 7) |

Categories (§6):

| # | Case | Expected |
|---|---|---|
| CAT-1 | `bucketOf('eating_out')` | `lifestyle` (CL 61) |
| CAT-2 | `rollUp` of Food ₹600, Eating out ₹450, Rent ₹12,000 | Home & Bills ₹12,000; Daily needs ₹600; Family ₹0; Loans & EMIs ₹0; Lifestyle ₹450 |
| CAT-3 | CAT-2 with Eating out remapped to Daily needs | Daily needs ₹1,050; Lifestyle ₹0 (CL 61 "users can still remap") |

### 17.15 EMI and formatting

| # | Input | Expected |
|---|---|---|
| E-1 | ₹20,000, 24%, 6 months | EMI ₹3,571; total ₹21,426; interest ₹1,426 (SH §9 check) |
| E-2 | ₹30,00,000, 8.5%, 240 | ₹26,035; ₹62,48,400; ₹32,48,400 |
| E-3 | ₹50,000, 15%, 12 | ₹4,513; ₹54,156; ₹4,156 |
| E-4 | ₹12,000, 0%, 12 | ₹1,000; ₹12,000; ₹0 |
| E-5 | ₹5,00,000, 36%, 24 | ₹29,524; ₹7,08,576; ₹2,08,576 |
| E-6 | ₹1,00,000, 12%, 3 | ₹34,002; ₹1,02,006; ₹2,006 |
| F-1 | 1,23,456.50 / 0.49 / 0.50 / 1,00,00,000 | ₹1,23,457 / ₹0 / ₹1 / ₹1,00,00,000 |
| F-2 | −250 | "−₹250" (U+2212; §20 D-1) |
| F-3 | −0.40 | "₹0" (PROPOSED) |
| F-4 | Compact 1,23,457 / 1,00,000 / 2,50,00,000 | ₹1.2L / ₹1L / ₹2.5Cr |
| F-5 | Compact 45,000 / 12,34,567 | WS1 ₹45,000 / ₹12.3L; Intl-style ₹45K / ₹12L (§20 D-2) |
| F-6 | Words 1,00,000 / 1,20,500 / 1 | "one lakh rupees" / "one lakh twenty thousand five hundred rupees" / "one rupee" |

---

## 18. Property invariants (fast-check)

Research §9: totals preserved, nothing negative, rounding within bounds, merges idempotent.

| # | Area | Property |
|---|---|---|
| P-1 | Allocation | Every line ≥ 0; `S + deficit − M − (EF + lifestyle + Roll + investment) = 0` |
| P-2 | Allocation | EF ≤ pct(S, 15%) and ≤ max(0, 6S − E); lifestyle ≤ pct(S, 10%); Roll ≤ pct(S, rate) and ≤ max(0, S − R) |
| P-3 | Allocation | E ≥ 6S and S > 0 ⇒ EF = 0 and the Roll rate is 10% |
| P-4 | Allocation | Raising M never raises EF, lifestyle, Roll or investment |
| P-5 | Roll / D5 | closing ≥ 0; drawdown + excess = lifestyle overspend; drawdown ≤ opening + contribution; closing = opening + contribution − drawdown |
| P-6 | D5 | Changing essentials actual never changes Roll closing or excess; EF and investment are never inputs to the draw |
| P-7 | Benchmarks | Reference is continuous: the difference between `ref(s + 1 paisa)` and `ref(s)` is at most 1 paisa plus the slope; classification is monotone in salary |
| P-8 | Score | 0 ≤ score ≤ 100; Σ weight ≥ 10; an N/A component never changes the score of an otherwise identical input by more than its weight's share |
| P-9 | Identity | identity = min(band, caps); E < S ⇒ at most The Grinder; any unknown ⇒ not The High Roller; income band alone never changes identity |
| P-10 | Public result | No forbidden key at any depth (runtime scan over random inputs) |
| P-11 | Provisional | Any unknown input ⇒ provisional |
| P-12 | Determinism | Same input ⇒ deep-equal output |
| P-13 | Bridge | stage = identity (or `no_quiz`); The High Roller ⇒ obstacle `null`; replacing a Yes/No answer with Not sure never creates a new obstacle |
| P-14 | Recommendations | At most 3; order follows PR-BRD §07 |
| P-15 | Tracker | Every date is in exactly one cycle; a cycle is 28–31 days; daysToSalary ≥ 1; perDay × daysToSalary ≤ left |
| P-16 | Coins | balance = ledger sum; balance ≥ 0 (CL 34); no lot negative; a spend never exceeds unexpired coins; habit coins per day ≤ 200; no coin outlives 12 months |
| P-17 | Streak | 0 ≤ freezes ≤ 2; a missed day never increases `current`; `broken` ⇒ current 0 |
| P-18 | Goals | monthly × monthsLeft ≥ gap and (monthly − ₹1) × monthsLeft < gap |
| P-19 | Parser | Never throws; every amount in ₹1–₹10,00,000; every non-empty part lands in `items` or `unparsed` |
| P-20 | Format | `formatInr(p)` parsed back equals the rounded rupees; grouping matches the Indian pattern |
| P-21 | EMI | total = EMI × n; r = 0 ⇒ EMI = round(P ÷ n) |
| P-22 | Categories | Every one of the 11 categories maps to exactly one bucket, with or without remaps; the `rollUp` total equals the sum of the entries |
| P-23 | Entry dates | `entryDateStatus` is `current` for every date in the cycle of `receivedOn` up to `receivedOn`; never `late_closed` for a date two cycles back or once `receivedOn` > salary day + 6; a `late_closed` entry never changes the closed cycle's money type or grade |
| P-24 | No-spend | A mark exists only for a day it was tapped on; a day with an expense dated on it never keeps a mark |

---

## 19. Gaps and open questions

Everything below is built as config with the proposed value labelled `PROPOSED` until answered (Q preamble). "New" items are for the orchestrator to add to `docs/business/open-questions.md`; the others already have a home there or in WS-1.md.

| # | Question | Why it matters | Proposed (not decided) | Where |
|---|---|---|---|---|
| G1 | What does "left until salary" subtract besides bills? Under SH's formula money deposited into a goal stays in the balance | ₹ a day could invite spending of saved money | Answered: goal deposits leave the balance (§11.3), and left until salary subtracts this cycle's set-aside not yet deposited (§11.4 rule 2) | CL 39 (**Proposed** (Q13)); PRD §6.18 rules 2, 5, 6 |
| G2 | Which values feed the reassessment at cycle close? | Identity changes on salary day (plan §4 stage 9) | M from the profile unless the user updates it (D5 asks "update your plan"); E from the emergency-fund goal; I from the Step 5 answer until the user edits it, since investment entries show in plan vs actual but don't change it (PRD §4.10 rule 10, **Proposed** there); lifestyle score from the closed cycle's D5 attribution (§7.2); R = Roll closing | New |
| G3 | How are actual investments and emergency-fund withdrawals recorded? | Investing actuals (§11.6) and E | Answered: an investment entry (`type = investment`) counts as actual Investing; the emergency-fund goal accepts withdrawals | CL 51; PRD §6.8, §7.6 rule 3; categories §8 rule 4 (**Proposed** there) |
| G4 | Which bucket holds insurance premiums? | Per-bucket plan vs actual | Answered: Home & Bills, matching the dictionary's `insurance → bills` | categories §3 (**Proposed** there), §9 |
| G5 | Lifestyle score "1 repeated excess" with tracker history | PR-BRD §06 doesn't define "repeated" | Any excess in the last closed cycle scores 1 (keeps WS1-9) until defined | WS1-9 |
| G6 | Result when salary is "Not sure" | §8.5 | See §20 D-6 | Q9 |
| G7 | Number words beyond PR-Cat §9.3's `sau`, `hazaar`, `dedh`, `dhai` ("pachaas", "two fifty"), "lakh"/"lac" suffixes, Devanagari digits in text and voice entries | No business source covers them; voice-to-text may produce them | The PR-Cat §9.3 multipliers are parsed (§15.1); the rest is not parsed in V1 and lands in `unparsed` for the user to fix | New |
| G8 | Provisional for an over-60 user or an unsupported city | §8.3 | See §20 D-7 | WS1-12 |
| G9 | How insight tiles are scored, and the cooldown for the daily micro-insight | SH §12.6 says "highest-scoring" without a score; plan §4 stage 6 says "cooldowns" | Strength = observed ÷ threshold (category jump ÷ 15%; no-spend days ÷ last cycle's; biggest day ÷ average day; days of work ÷ 1); cooldown 7 days | Cooldown answered by PRD §8.11 rule 3 (7 days, config `insights.cooldown_days`, **Proposed** there); tile strength stays open |
| G10 | Weekly check-in content | C4 puts it in V1 | Answered: the cards in PRD §9.6 (§13.8) | PRD §9.6 (**Proposed** there); Q3 covers timing |
| G11 | Overall grade mapping (A, A−, … D) | SH §12.8 names the letters, not the cut-offs | A=4 … D=1 weighted by spend share; ≥3.75 A, ≥3.5 A−, ≥3.25 B+, ≥2.75 B, ≥2.5 B−, ≥2.25 C+, ≥1.75 C, else D (WS1 proposal) | WS-1.md Blocked |
| G12 | What is a "subscription" for Auto-Pay Fan? | PaisaRoll has no subscriptions category | Recurring bills (bills list or statement bills) in Bills, Fun or Other, excluding rent and EMIs | New |
| G13 | "No spend today" tapped, then an expense dated that day is added | CL 33 is silent on the correction | The mark clears and that day's no-spend coins are reversed (unspent coins only, CL 34); the streak day stays counted | Decided: owner, 2026-12-10 (CL 70); WS1-33 |
| G14 | Early Spender when the last 7 days' spend is ₹0 | (first ÷ last) divides by zero | Every money-type strength stops at 5 (config), as WS1 built it | WS1-24 |
| G15 | Do statement-imported rows count as streak entries? | An upload could fill many days at once | No: the streak counts entries the user logs | New |
| G16 | Milestone promise when the score, not a cap, blocks the next identity | §8.6 | See §20 D-8 | Q9 |
| G17 | Negative sign and compact format | §16.2–16.3 | See §20 D-1, D-2 | New |
| G18 | "₹10,000 saved in total" (₹10K Saver badge) | Which savings count? | Net deposits (deposits minus withdrawals) into goals and the emergency fund | PRD §9.7 (**Proposed** "net" there) |
| G19 | R1–R13: Shugyo's 50·30·20 thresholds re-based on PaisaRoll buckets | Bucket plan and health, set-aside, Super Saver, Payday Splurger, Steady Planner, goal tip, lifestyle coin rule, day-map bands, Foodie (Food, Eating out or both, now that CL 61 split them), Big-Ticket and the timing types on variable spend | WS1's table, pending business sign-off | WS-1.md "Re-basing table" |
| G20 | High-debt obstacle threshold | Site uses 30% of salary; SH §9's tip says lenders prefer total EMIs under 40% | 30% (Site outranks SH-BRD, C2) | WS1-6, Q2 |
| G21 | "Excessive essential expenses": PR-Bridge's copy says "basic needs consume most of his salary", but the Site rule compares with the Mumbai reference, so the obstacle never fires outside Mumbai | Users in 14 cities never see this obstacle | Keep the Site rule; business to confirm whether a salary-share test is wanted | New |
| G22 | Small readings: goal share rounds half-up to a whole percent; "within 10% of the top strength" = ≥ 0.9 × top; grade bands inclusive at the top; ₹ a day floored to the paisa; a ₹0 rounded amount has no sign | Exact tests need one reading | As stated | New |
| G23 | Insurance adequacy | V1 can't verify cover | Self-reported Yes counts | Q1 |
| G24 | Streak day by logged date; balance updates aren't entries | D6 "no repair" vs SH §10.5 backdating | As in §12.2 | New |
| G25 | Essentials overspend when an essentials answer is unknown | D5 needs a planned amount | Not computed (`null`); the plan stays provisional | New |
| G26 | When the 7-day late-entry window ends, and which date it is measured on | CL 63 says "for 7 days after its close"; Sync doc §9 says "arrives within 7 days" | Answered: measured on the IST date the server receives the entry; last accepted day = salary day + 6 (§11.7) | Decided: owner (CL 63, 2026-12-06: "whether made offline before the close or typed afterwards"; CL 83, 2026-12-20: "salary day + 6") |
| G27 | What else a late entry changes in a closed cycle | CL 63 settles plan vs actual, money type, grade and the read's note. It doesn't settle the Roll draw (PR-Cat §7 rule 6 says "final at cycle close"), cycle coins, the identity, a skipped salary credit, or which read cards recompute | As §11.7 rule 5 and §13.7 rule 5: Roll recomputed and carried into the current opening; cycle coins and identity not revisited; salary credit rechecked; the four stats recompute | New |
| G28 | Food and Eating out keywords in one part ("lunch from swiggy") | The first-keyword rule (§6.3 rule 2) would say Food, splitting delivered meals between two buckets | Eating out wins over Food | New |
| G29 | Comeback Kid with fewer than 3 past cycles | Its rule compares with the user's own 3-cycle average (§13.5); D-14 covers only "vs usual" | Doesn't qualify until 3 full cycles exist, matching the grade (CL 32) | New |

---

## 20. Differences to reconcile

Where this spec's reading differs from WS1's code or recorded proposals on `ws1/engine`. Neither side changes until the owner decides; WS1 logs each in its status file (WS-1 brief item 4). The last column says what decides it. D-11 and D-13 are kept for their numbers but are resolved; D-21 was removed (categories.md already follows CL 61). D-20 is a difference between another doc and this spec.

Where WS1 follows the site, the owner's decision (CL 31) makes WS1's behaviour the default, and this spec's reading is a **change request** until the owner or the business accepts it. That applies to D-5, D-6, D-7, D-8 and D-10; PRD §4.10 rule 6 and §4.11 already describe WS1's behaviour.

| # | Topic | Source | WS1 behaviour | This spec's reading | Decided by |
|---|---|---|---|---|---|
| D-1 | Minus sign | SH-J p.12 ("−₹250", in Design components); Site `levelquiz.js` `inr`; copy-style §8 | ASCII "-₹250" (`money.ts`) | U+2212 "−₹250" | Settled by copy-style §8 (U+2212); WS1 to change `money.ts` |
| D-2 | Compact amounts beyond the plan's examples | plan §5.4; Design research (quotes `Intl` en-IN compact output) | Full amount below ₹1 lakh; one decimal at L and Cr: ₹45,000, ₹12.3L | `Intl`-style: ₹45K, ₹12L (two significant digits) | Partly settled: copy-style §8 uses compact only on chart axes and chips (₹25K, ₹1.2L, ₹2.5Cr); the digits rule is still open (owner / design) |
| D-3 | `(1 + r)^n` in the EMI | plan §6 (one engine on Hermes and Node); SH §9 | `**` operator (`emi.ts`) | Repeated squaring with plain multiplication. The two methods already differ in the last digits (₹30,00,000 at 8.5% for 240 months: 26034.697000966018 vs 26034.697000965985); rounded EMIs agree on every vector, so the risk is a half-rupee edge | WS1 + orchestrator |
| D-4 | Score arithmetic at band floors | plan §3 rule 3 | Floating point in Site's order, bit-identical to the site (Owner-3) | Exact rational comparison with the floors | Owner (parity vs exactness) |
| D-5 | Lifestyle score when the Roll balance is above ₹0 | PR-BRD §06 "3 affordable through Roll"; D5 | spend > S scores 0 before the Roll is checked (Site order) | The Roll is checked first: overspend covered by the Roll balance scores 3 even if total spend exceeds salary. Same result whenever R = ₹0 (all quiz-time cases) | Business (Q9) |
| D-6 | Salary "Not sure" | Glossary "Unassessable"; plan §3 rule 5 (no shame); PR-BRD §06 | The Rookie, provisional; bridge `rookie` + `unplanned` (WS1-11) | Unassessable: no identity shown, bridge `no_quiz` + `unplanned`, and the salary follow-up (vector I11) | Owner |
| D-7 | Provisional for unsupported age or city | PR-BRD §02 ("flag unsupported reference"); plan §2.3 (over 60 allowed) | Provisional (WS1-12) | Benchmark flag only; provisional only for unknown answers. Otherwise an over-60 user can never get a confirmed identity (vector I12) | Business (Q9) |
| D-8 | Milestone when only emergency-fund caps bind | plan §3 A; glossary "moves the user up a level"; PR-ID §6 | Promises the next identity at `m × S` with `ceil((m × S − E) ÷ plan.emergency)` months, even when the score stays below the next floor | Smallest fund that actually reaches the next identity, ETA simulated month by month; other requirements listed without an ETA (vector M-4: ₹2,24,393 and 13 months, not ₹1,71,000 and 7) | Owner |
| D-9 | Where follow-up questions go | PR-BRD §01 follow-ups, §07 "at most three", §08; PR-ID §4; plan §3 rule 2 | Confirm steps compete for the top three (`steps.ts`) | Separate follow-up list; the top three are gap actions | Owner / product |
| D-10 | "Exhausted Roll" step | PR-BRD §07 | Fires when the Roll balance is ₹0, the plan has no Roll contribution and spend ≤ S; never at quiz time | Fires when the last closed cycle drew the Roll to ₹0 or recorded excess (D5); amount = the excess | Business (Q9) |
| D-11 | When the report-card grade starts | CL 32 (owner, 2026-12-06): first grade on the 4th salary day against a full 3-cycle average | Now follows CL 32: `building_baseline` until 3 full cycles (`analytics/grade.ts`, `GRADE_CONFIG.cycles`) | CL 32 as decided | Resolved |
| D-12 | Personal reason | plan §4 stage 2; PR-ID §4–§5 | Public result carries only the binding caps (`reasons`) | Also return the first applicable strength key (Site's strengths list, §8.4), so the app renders Site's sentence without re-deriving engine facts | Orchestrator (contract) |
| D-13 | Reversing a goal reward whose coins were spent | CL 34 (owner, 2026-12-06) | Now follows CL 34: only the reward's unspent coins; balance never below zero (`coins.ts`, WS1-14) | Same (vectors C-6, C-7) | Resolved |
| D-14 | "vs usual" with fewer than 3 past cycles | SH §12.6 ("3-cycle average"); CL 32 by analogy | Averages what exists and reports `cycles` (WS1-22) | No comparison until 3 full cycles, matching the grade rule | Business |
| D-15 | Several numbers in one entry part | SH-6.5 (reads the number at the end) | First number, flagged `ambiguous` | Currency-marked number (₹, Rs, k) first, else the last number; flagged `ambiguous` (vector P-11) | Owner / product |
| D-16 | Commas between digits | SH §11.3 (split by comma) | Every digit-comma-digit is grouping: "Lunch 250,80 auto" → one item ₹25,080 | Only valid Indian or international groupings; "250,80" splits into ₹250 and ₹80 (vector P-12) | WS1 + orchestrator |
| D-17 | Eating out category | CL 61 (owner, 2026-12-06); PR-Cat §2, §4, §9.1; `common.ts` `Category` | 10 categories, no `eating_out`; swiggy and zomato under Food; `test/categories.test.ts` asserts exactly 10 (`categories.ts`, `data/categories/v1/categories.json`) | 11 categories; `eating_out` → Lifestyle; swiggy, zomato, restaurant → Eating out; Eating out beats Food when both appear (PROPOSED, G28) (vectors P-13 … P-15, CAT-1 … CAT-3) | Decided (CL 61); WS1 to update its data file, ids and test |
| D-18 | "&" and "+" separators; `sau`, `hazaar`, `dedh`, `dhai` | PR-Cat §9.3 (product; "engine spec governs") | Not split; not read: "lunch 250 + auto 80" → one item ₹250 `ambiguous`; "dedh hazaar rent" → `unparsed`; "5 sau doodh" → ₹5 | Split on both; multipliers read (vectors P-16, P-17) | Owner / product |
| D-19 | Entry date window | CL 63 (owner, 2026-12-06); Sync doc §9 | No window function yet (not built) | `entryDateStatus` in the engine; last accepted day salary day + 6, measured on the receipt date (CL 63, CL 83; G26; vectors T-10 … T-15, P-18) | Decided (CL 63; boundary CL 83) |
| D-20 | Which entries move a typed balance | Sync doc §9 "Balance since that time" (proposed there for this spec) compares the save time with the time the balance was set | Same as this spec (WS1-13) | Entry date after the balance date, or the same date and saved after the balance was set (WS1-13). A backdated entry saved after the balance was typed is already in the bank balance (vector T-6), which a save-time-only rule would count twice. Sync doc's own example (lunch saved 14:00, balance set 18:00, same day) gives the same answer under both | Orchestrator (Sync doc to align) |
| D-22 | "and" in amount words | copy-style §8 ("four hundred and fifty-seven rupees") | No "and" (`amountToWords`) | No "and" (§16.4, F-6) | Copy and engine owners (components.md §0.6 S7) |
| D-23 | Goal reward "balance covers goal" check | CL 40 (**Proposed** (Q13)); PRD §7.6 rule 5 | `balance_below_goal` in `goals.ts` | Dropped (§12.1) | Business (Q13); WS1 removes it once CL 40 is signed off |
| D-24 | Salary credit lookback | CL 33; PRD §6.18 rule 3 | `salaryCreditDue` takes expense days only (`expenseLoggedOn`) | Expense or "No spend today" marker days (§11.3 rule 2; vector T-5a) | WS1 (follows CL 33, an owner decision) |

**Agreed (no difference):** allocation and the 16 scenarios; Roll lifecycle and D5 attribution; exact-formula anchors (Owner-6); interpolation and flags; investment score target and funding cap (WS1-2); "Not sure" scoring (WS1-3); every cap including `family_health` and `unconfirmed` (WS1-4); own health N/A (WS1-5); bridge stage key and render-only planks (Owner-2); obstacle rules (WS1-6 … WS1-8, WS1-11); health and term steps without amounts; tracker cycle, balance, salary credit, outdated, ₹ a day (WS1-13); goal targets and reward checks (WS1-17 … WS1-19); coin earn table, daily cap, monthly limits, expiry (WS1-15, WS1-16); streak and freeze; referral predicate; parser date words (WS1-20) and seed words (WS1-21); the report-card start (CL 32) and coin reversal (CL 34), both now built as decided; the no-spend tap for today only and only with no expense that day (CL 33, `habits/no-spend.ts`); No-Spend Hero at 8 in a cycle; the money-type strength cap of 5 (WS1-24).
