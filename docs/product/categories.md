# Spend categories, plan buckets and the Monthly Roll

> Status: V1 product spec. Owner: product. Read with `prd-v1.md` (area C and F) and `docs/engineering/engine-spec.md` (formulas win over this page if they ever differ; raise the difference in `docs/business/conflict-log.md`).
>
> Source keys: **plan** = `docs/plans/master-plan.md` · **SH** = Shugyo BRD (29 Nov) · **PR-BRD** = PaisaRoll V1 BRD (3 Dec) · **site** = paisaroll.com (reviewed 5 Dec 2026) · **site65** = Shugyo website v6.5. Items marked **Proposed — needs business sign-off** are defaults where the sources are silent; each one is listed in `prd-v1.md` §16.

## 1. Why two layers

People think in everyday words ("lunch", "auto", "rent"). The plan thinks in buckets that match the quiz ("Home & bills", "Daily needs"…). So every spend gets **one everyday category** (what the user picks or the parser suggests) and every category **rolls up into one plan bucket** (what the plan compares against). Users can change the roll-up (plan D4).

This replaces Shugyo's Needs / Wants / Saved buckets and the 50·30·20 "budget left" rule (SH §12.1, §10.7). Plan-vs-actual is now measured per PaisaRoll bucket (plan §2.3).

## 2. The 11 everyday categories (plan D4; conflict-log 61)

Order below is the default chip order on the add screen before the user has history. After 5 saved spends, chips reorder by the user's own frequency in the last 30 days (recent/frequent first, plan §5.2 "Add spend").

| # | Key (`category`) | Label (en-IN) | Covers (helper text, shown in the "What goes here?" sheet) | Suggested icon (Material Symbols Rounded, SH §3.2) | Default bucket |
|---|---|---|---|---|---|
| 1 | `food` | Food | Groceries, milk, vegetables, tiffin, chai, office lunch | `grocery` | Daily needs |
| 2 | `eating_out` | Eating out | Restaurants, cafés, food delivery, takeaway, dhaba (owner decision 2026-12-06, conflict-log 61) | `restaurant` | Lifestyle |
| 3 | `travel` | Travel | Auto, cab, metro, bus, train, fuel, parking, tolls, travel to work | `directions_bus` | Daily needs |
| 4 | `shopping` | Shopping | Clothes, shoes, gadgets, online orders, home items | `shopping_bag` | Lifestyle |
| 5 | `bills` | Bills | Electricity, water, gas, internet, mobile recharge, DTH, society maintenance, insurance premiums | `receipt_long` | Home & bills |
| 6 | `rent` | Rent | House or PG rent, home-loan EMI if that's how you pay for your home | `home` | Home & bills |
| 7 | `family` | Family | Money sent home, support for parents, children's school fees | `family_restroom` | Family |
| 8 | `emis` | EMIs | Bike, car, phone, personal-loan and card EMIs, other loan repayments | `event_repeat` | Loans & EMIs |
| 9 | `health` | Health | Medicines, doctor, tests, hospital, gym | `medical_services` | Daily needs |
| 10 | `fun` | Fun | Movies, outings, parties, trips, subscriptions, hobbies | `celebration` | Lifestyle |
| 11 | `other` | Other | Anything that doesn't fit above | `more_horiz` | Lifestyle |

Rules for labels and icons:
1. The label is always shown with the icon. Colour is never the only signal; category colours (if any) are decoration on surfaces, never text (plan §5.3 "Pastels are surfaces only", §5.7 item 7).
2. Labels are short English nouns. Hinglish never appears in category labels (copy-style §5). Hindi labels come later through i18n keys `categories.<key>.label` (plan D10).
3. Final icon choice belongs to `docs/design/components.md`; the icon names above are suggestions so engineering can build against something.
4. The set of 11 is fixed in V1. Users cannot add, rename or delete categories. **Proposed — needs business sign-off** (the docs only say users can change the mapping).
5. "Rent" covers a home-loan EMI when that is how the user pays for their home, matching the quiz helper for Home & bills (PR-BRD §02: "with ownership, shift rent to actual mortgage EMI"). Other EMIs go under EMIs.

## 3. The 5 plan buckets

The buckets are the five spending lines of quiz step 2 (site; PR-BRD §01 screen 2). They are fixed and cannot be renamed.

| Bucket key | Label | What the plan amount is | Where the planned amount comes from |
|---|---|---|---|
| `home_bills` | Home & bills | User's own committed amount | Quiz step 2 "Home & bills" answer, plus the monthly insurance premium from step 3 if given (**Proposed — needs business sign-off**: premium sits in this bucket so it is counted once) |
| `daily_needs` | Daily needs | User's own committed amount | Quiz step 2 "Daily needs" |
| `family` | Family | User's own committed amount | Quiz step 2 "Family" |
| `loans_emis` | Loans & EMIs | User's own committed amount | Quiz step 2 "Loans & EMIs" |
| `lifestyle` | Lifestyle | The plan's recommended Lifestyle line (not the quiz answer) | Engine allocation: Lifestyle = min(10% of salary, what's left after essentials and emergency) (PR-BRD §03) |

Notes:
1. The four essentials buckets together are the plan's **Essentials** line ("actual commitments override reference expenses", PR-BRD §01). Their planned amounts are what the user said they spend; the plan doesn't invent targets for them.
2. The quiz "Lifestyle" answer is the user's *current* lifestyle spend. It feeds the assessment (PR-BRD §06 "Lifestyle / Roll" component) but the **planned** Lifestyle amount for tracking is the engine's Lifestyle line. Example (plan §11 parity case): salary ₹50,000, essentials ₹23,500 → Lifestyle plan ₹5,000.
3. "Not sure" in the quiz means the bucket has **no planned amount** (shown as "No plan amount yet · Add it"), never ₹0 (plan §3 rule 2). Actual spend is still tracked and shown.
4. Skip path (quiz not done): buckets show actual spend only, with the "Find your money level to see your plan" card (plan D2).

## 4. Default category → bucket map (plan §2.3)

| Category | Default bucket |
|---|---|
| Rent, Bills | Home & bills |
| Food, Travel, Health | Daily needs |
| Family | Family |
| EMIs | Loans & EMIs |
| Eating out, Shopping, Fun, Other | Lifestyle |

## 5. Remap rules (plan D4; SH §12.1, §12.4)

1. Users can move any category to any of the five buckets. Entry points: P-Bucket ("Wrong bucket? Tap any category to move it", SH §12.4) and You → Categories (P-CategoryMap).
2. The map is per user, stored server-side (`category_map`) and cached on the device, so bucket views work offline. Changing it needs internet, because the offline outbox carries entries only (`engineering/offline-sync.md` §1).
3. A remap takes effect for the **current cycle and later cycles**. The current cycle's plan-vs-actual and Roll draw are recomputed immediately. **Closed cycles keep the map they closed with**, so a monthly read and its insights always match (SH §12.7 "Analytics and Wrap must match for a closed cycle"). **Proposed — needs business sign-off.**
4. Entries store the category only. The bucket is derived when read, using the map in force for that entry's cycle (cycle snapshot for closed cycles).
5. "Reset to default" restores §4 for the current cycle onward.
6. Remapping a category into or out of Lifestyle changes the Roll draw for the current cycle (§7). The confirmation sheet says so in words: "Moving Fun to Daily needs means extra Fun spends won't use your Roll this month."
7. Every remap fires `category_remapped` (events.md).

## 6. How categories feed plan-vs-actual

For the current cycle (salary day → day before next salary day, SH §10.7):

1. **Actual per bucket** = sum of spend entries in the cycle whose category maps to that bucket, minus refunds attributed to those categories (§8.3), floored at ₹0 per category.
2. **Planned per bucket** = §3.
3. Each bucket shows: actual, planned, and one status in words, never colour alone:
   - "Within plan" (actual ≤ planned).
   - Essentials buckets over plan: "₹1,200 over plan" plus the link **"Update your plan"**, which opens P-PlanInputs at quiz step 2 with that bucket focused (plan D5). Essentials overspend **never** draws from the Roll, the emergency fund or the investing line.
   - Lifestyle over plan: handled by the Roll rule (§7): "Roll covered ₹800" or "₹400 beyond your Roll".
   - No planned amount (unknown or skip path): "No plan amount yet".
4. Planned and actual are stored separately (`monthly_plans`), and a planned amount never counts as done (plan §3 rule 4; PR-BRD §05).
5. Goal deposits, investments, card-bill payments, income and balance updates are not spends and never appear in any bucket (§8).

## 7. The Monthly Roll draw-down rule (plan D5)

The Monthly Roll is a spending buffer for unplanned lifestyle spends, not a savings instrument (PR-BRD §04). Each cycle has a Roll **opening** balance (carried from last cycle) and a **contribution** set by the plan (5% of salary before the emergency fund is complete, 10% after, capped so the Roll never exceeds one month's salary, PR-BRD §03–§04). The engine owns those numbers; this section owns how spends use them.

Definitions for one cycle:
- `L_plan` = planned Lifestyle amount (§3).
- `L_actual` = actual Lifestyle bucket spend (§6.1).
- `R_avail` = Roll opening + this cycle's contribution.

Rules:
1. Only **Lifestyle spend above `L_plan`** draws down the Roll: `excess = max(0, L_actual − L_plan)`.
2. `roll_spend = min(excess, R_avail)`.
3. `excess_beyond_roll = max(0, excess − R_avail)` is recorded as **excess spend** on the cycle (`monthly_plans.excess_spend`). It is shown in words ("₹400 more than your Roll this month") and never as a negative Roll.
4. `roll_closing = max(0, R_avail − roll_spend)`. **The Roll never goes negative** and **emergency or investment money is never touched** (PR-BRD §04; plan D5).
5. Essentials overspend is shown separately with "Update your plan" (§6.3) and does not touch the Roll.
6. The draw is live: it updates on every save, edit, delete, refund or remap in the current cycle (on device for instant display; the server value wins after sync). It is final at cycle close (cycle close job 00:10 on salary day, plan §6).
7. Unused Roll carries forward as next cycle's opening (PR-BRD §04). If salary falls below the existing Roll balance, the balance is kept and contributions pause (PR-BRD §04, §08).
8. Assessment link: lifestyle covered by the Roll matches the BRD score rule "3 points: affordable through Roll"; lifestyle within plan matches "5 within budget" (PR-BRD §06; plan D5). The score itself is never shown or returned (plan §3 rule 1).
9. Coin link: "Lifestyle within plan at cycle end, without using the Roll" earns the monthly habit coins (plan §2.3, replacing SH "Wants within 30%"): `roll_spend = 0` and `L_actual ≤ L_plan` at cycle close. Not available when `L_plan` is unknown or on the skip path.
10. Skip path or Lifestyle plan unknown: there is no Roll yet. Lifestyle spends are tracked; the Roll card says "Your Monthly Roll starts when you find your money level".

Worked example (plan §11 parity profile): salary ₹50,000; `L_plan` ₹5,000; Roll opening ₹0, contribution ₹2,500 → `R_avail` ₹2,500.

| Lifestyle spent so far | `excess` | Roll used | Roll left | Excess beyond Roll | What the user sees |
|---|---|---|---|---|---|
| ₹4,200 | ₹0 | ₹0 | ₹2,500 | ₹0 | "Within plan · Roll untouched" |
| ₹6,000 | ₹1,000 | ₹1,000 | ₹1,500 | ₹0 | "Roll covered ₹1,000 · ₹1,500 left" |
| ₹8,100 | ₹3,100 | ₹2,500 | ₹0 | ₹600 | "Roll used up · ₹600 more than your Roll" |

## 8. Entries that are not spends

The add sheet offers these alongside spends. None of them count in a bucket or in the Roll.

1. **Income** (`type = income`): bonus, freelance, gift, refund, other. Raises the balance (SH §10.4–10.5).
2. **Goal deposit / withdrawal** (`type = goal_deposit`, negative for a withdrawal): moves money between spending money and a goal, including the emergency fund. Counts as "saved" for insights and the north star (plan §3 KPIs). See `prd-v1.md` area D.
3. **Refund** (`income` with subtype `refund`): asks "Which category was this for?" and reduces that category's actual spend for the current cycle (floored at ₹0 per category) so a returned purchase doesn't keep using the Roll. **Proposed — needs business sign-off.**
4. **Investment** (`type = investment`): a SIP, RD or other long-term contribution. Counts towards the plan's Investing line as actual (never the planned amount, plan §3 rule 4). **Proposed — needs business sign-off** (the docs need an actual-investing record, PR-BRD §05, but don't define how it is logged).
5. **Card bill payment** (`type = card_bill_payment`): a record that the card bill was paid. It is not a spend and does **not** lower the balance again, because each card purchase already lowered the balance when it was logged as a spend. "Count underlying purchases once" (PR-BRD §05). Marking a credit-card bill as paid asks "Did you add these card spends one by one?" **Yes** → records a `card_bill_payment`; **No** → adds the bill amount as one spend in the category the user picks (default Shopping). **Decided (owner, 2026-12-24, conflict-log 107 C11):** asked only when the bill's name contains "card" or "credit".
6. **Balance update**: resets the balance base (SH §10.7). Not an entry in any total.
7. **Salary credit**: system-created on salary day (SH §10.7). Never a spend or "income entry" in bucket maths.

## 9. Parser keyword hints (rules only, plan D7)

The text/voice parser is rules-only and runs on the device; no AI service sees entries (plan D7). The dictionary below seeds `@paisaroll/engine`; WS1 owns the final dictionary, matching order and tests in `docs/engineering/engine-spec.md`. Sources: SH §11.3 (base dictionary), SH §11.6 (UPI merchant names), site65 demo regexes, site ("Aaj 240 ka lunch" → Food). Merchant names are matched only to sort the user's own words; the app never promotes or recommends any merchant.

### 9.1 Category keywords (lower-case, matched on word boundaries; Roman-script Hinglish)

| Category | Seed keywords |
|---|---|
| Food | lunch, dinner, breakfast, nashta, khana, tiffin, dabba, chai, coffee, snack, food, grocery, groceries, kirana, sabzi, vegetables, fruits, milk, doodh, ration, atta, rice, blinkit, zepto, instamart, bigbasket, dmart |
| Eating out | restaurant, cafe, café, hotel (meal), dhaba, swiggy, zomato, pizza, burger, biryani, takeaway, parcel, dine, eat out, eating out (**Proposed** split; SH §11.3 sends swiggy/zomato to Food, which conflict-log 61 replaces) |
| Travel | auto, rickshaw, cab, taxi, uber, ola, rapido, metro, bus, train, local, irctc, ticket (with train/bus), petrol, diesel, fuel, cng, parking, toll, fastag, flight |
| Shopping | shopping, amazon, flipkart, myntra, ajio, meesho, nykaa, clothes, kapde, shirt, jeans, shoes, chappal, mall, sale, gadget, electronics, headphones |
| Bills | bill, electricity, bijli, light bill, water, gas, cylinder, lpg, wifi, internet, broadband, recharge, postpaid, mobile bill, dth, maintenance, society, premium, insurance |
| Rent | rent, kiraya, pg, hostel, room rent, flat rent, landlord |
| Family | ghar, ghar bheja, sent home, mummy, papa, maa, parents, family, bhai, behen, didi, kids, school fees, tuition |
| EMIs | emi, kist, installment, loan, bike emi, car emi, phone emi, home loan, personal loan, card emi |
| Health | medicine, medicines, dawai, doctor, clinic, hospital, pharmacy, chemist, lab, test, checkup, gym |
| Fun | movie, film, cinema, netflix, prime, hotstar, spotify, ott, party, drinks, beer, pub, outing, concert, game, trip, holiday, vacation |
| Other | No match. The item is saved as Other with a "Check category" chip (edit before save). |

Built dictionary (`data/categories/v1/categories.json`): every word above except *test, lab, local, sale, game, prime, bill, parcel*, *hotel (meal)* and *ticket (with train/bus)*. *coffee* is Food (owner, conflict-log 107 L4). *bhai, maa, didi, papa, behen, ghar, kids* (Family) and *food* (Food) are typed-only words: they count for typed entries, never as bank-statement keywords (owner, conflict-log 107 J7; "didi" approved 2026-12-24). It also has *medical* and *diagnostic* (Health). A two-word keyword ("school fees") is matched before the word it starts with. Words match whole, so the dictionary also lists the plurals of English count nouns (*snacks, cabs, movies, hospitals*…; not brand names, Hinglish words or mass nouns), screened against the statement-parser corpus (owner, conflict-log 107 G12).

Ambiguous words and their defaults (**Proposed — needs business sign-off**):

| Word | Default | Why |
|---|---|---|
| gym | Health | Fitness is closer to health than fun for most users |
| trip, holiday | Fun | A holiday is discretionary; daily commuting words map to Travel |
| flight | Travel | Usually transport; the user can change it |
| fees, school fees | Family | Most salaried users pay these for children or siblings |
| insurance, premium | Bills | Keeps premiums in Home & bills, where the quiz premium is planned (§3) |
| gift | Other | Could be family or friends; Other asks the user to check |
| emi with a shopping word ("phone emi") | EMIs | The repayment is the commitment, not the purchase |
| card bill, credit card bill | not a spend | Suggests "Card bill payment" (§8.5) |

### 9.2 Type keywords

| Suggests | Seed keywords |
|---|---|
| Income | salary (outside salary day), bonus, freelance, refund, cashback, received, mila, aaya, gift received |
| Goal deposit | saved, bachaya, "<goal name> mein" (e.g. "phone mein 2000") — suggests a deposit to the matching goal, user confirms |
| Investment | sip, rd, ppf, nps, invested (**Proposed**, with §8.4) |

### 9.3 Amount and date hints (for WS1; engine spec governs)

- Separators between items: comma, "and", "aur", "&", "+", new line (SH §11.3 plus Hinglish "aur").
- Amount forms: `250`, `₹250`, `rs 250`, `rs. 250`, `250 rupees`, `250 rupaye`, `1,500`, `1.5k`, `2k`, `5 sau` (500), `2 hazaar` (2,000), `dedh hazaar` (1,500), `dhai hazaar` (2,500). The number becomes the amount; a part with no number is shown as "Couldn't read" for the user to fix.
- Word order is free: "Lunch 250", "250 lunch", "Aaj 240 ka lunch", "250 ka lunch aur 80 ka auto".
- Date words: `aaj` / today → today; `kal` / yesterday → yesterday (only backwards, never tomorrow); `parso` → day before yesterday. Dates in the current cycle are allowed, and so are dates in the cycle that just closed until 7 days after its close (conflict-log 63, which replaces SH §10.5 here). Older dates show "That's before your last salary cycle".
- Validation per item: ₹1–₹10,00,000 (SH §10.5).
- Voice: on-device speech-to-text (Android SpeechRecognizer, iOS on-device recognition), then the same parser (SH §11.3, §17.1). If on-device recognition isn't available, voice is unavailable and the user types instead; audio never goes to a server (plan D7).

### 9.4 Learning without AI

1. **Per-user memory (on device):** when a user changes a parsed item's category, the phrase → category pair is remembered for that user and wins next time. **Proposed — needs business sign-off.**
2. **Shared dictionary growth:** corrections can grow the shared dictionary only from consented, anonymised corrections (plan §8 risk table). Consent is the optional `parser_improvement` prompt shown once at the first correction (`compliance/consents.md` §4.4). Saved examples carry no amounts, dates, digits, phone numbers, UPI IDs, emails or user identifiers.
3. The dictionary is versioned with the engine; a dictionary change ships as an app update or OTA update, never as a remote call.

## 10. Acceptance checks for this page

1. Given a fresh account, when the user adds "Swiggy 320", then the item is Eating out and rolls up to Lifestyle (conflict-log 61); "Milk 60" is Food and rolls up to Daily needs.
2. Given the default map, when the user moves Fun to Daily needs mid-cycle, then this cycle's Lifestyle actual and Roll draw drop by the Fun total, and last month's closed numbers do not change.
3. Given `L_plan` ₹5,000 and `R_avail` ₹2,500, when Lifestyle spend reaches ₹8,100, then the Roll shows ₹0 left, excess ₹600 is recorded, and no balance anywhere is negative.
4. Given Daily needs is ₹1,200 over plan, then the Roll is unchanged and the bucket shows "₹1,200 over plan · Update your plan".
5. Given the quiz answer for Family was "Not sure", then the Family bucket shows actual spend and "No plan amount yet", never ₹0 planned.
6. Given a goal deposit of ₹2,000, then no bucket total and no Roll value changes.
7. Given "kal 500 petrol" typed on the first day of a cycle, then the item is dated in the cycle that just closed and saved, updating that cycle's plan vs actual (conflict-log 63). Given a date more than 7 days after that cycle's close, then the parser shows "That's before your last salary cycle" and does not save the item.
