# Interaction and visual pass: proposal

> **Status:** Proposal, 2026-12-22. **Nothing here is approved and nothing here is built.** The owner picks from §5; the picks become a future batch. Until then the PRD, `components.md` and `motion-haptics.md` stay as they are.

The owner finds the app too text-heavy and not interactive enough. This document goes through the 15 screens people see most and says what could become a control, a picture or something you can touch.

**The short version:** a good part of the problem is that the app doesn't yet draw what `components.md` already specifies. Pills, icon tiles, goal actions and bars are in the spec but show as plain text in the build. Five of the top 10 in §5 are mostly that (GL1, HM1, SP2 with EN2, RW2 and HM2), and they need little new design.

**How sources are cited.** Every proposal has a **Why** line with its sources: a PaisaRoll doc, [research.md](research.md), or a platform guideline. A source supports the pattern; it doesn't prove the pattern will work for our users. Anything the sources don't settle is marked **PROPOSED**.

**What "today" means.** The code at `7e2e1bc`, plus nightly screenshots from the newest runs that had finished: Android run `50806717840` and iOS run `50806721594` (both commit `1f77397`, 2026-12-21). In those shots P-MonthlyRead and P-CheckIn are still placeholders, so those two are described from code only.

## 1. Rules every proposal follows

| Rule | What it means here | Source |
|---|---|---|
| A gesture is never the only way | Every swipe has a button; every drag can also be tapped or typed | [WCAG 2.5.1][wcag-251], [WCAG 2.5.7][wcag-257]; [accessibility.md](accessibility.md) §2.2 |
| What can be tapped looks tappable | A chevron, button, pill or handle. No hidden hot spots | [NN/g contextual swipe][nng-swipe] |
| Charts work without touch | The value is printed; a tap only adds detail | [HIG charts][hig-charts] |
| Sliders explore, they don't record | A slider can preview. An amount that gets saved can always be typed | [NN/g sliders][nng-sliders]; research.md §A.3 |
| Calm motion | Existing tokens only. No confetti, coin showers, rolling counters or new haptics | [motion-haptics.md](motion-haptics.md) §5, §6.5, §7.3; conflict-log 94 |
| Product rules hold | No score, plank count, comparison, shame or urgency; coins never look like money | PRD §3.1; [copy-style.md](../product/copy-style.md) §6 |

**Build size:** **S** = existing components, one or two screens. **M** = a new component, or several screens. **L** = a new flow, or a contract change plus new UI.

**Words in the sketches** are existing copy where it exists. New wording is PROPOSED and goes through the copy review.

## 2. Screen by screen

### 2.1 Home (P-Home)

**Static today:** coins and streak are two bits of plain text; the money card has one control (Edit); the bridge card is a row of dots and four lines of text; the insight is a sentence.

#### HM1. Coins and streak as real pills

Draw the two pills the spec already describes: a coin glyph with the balance, and a flame with the day count and one snowflake per freeze held. Destinations stay the same.

```
Good evening, Asha
( ◉ 100 )  ( 🔥 6-day streak  ❄ )
```

- **Why:** components.md §24, §25; PRD §6.2 rows 2–3. An icon always sits with a label: [brand-and-tokens.md](brand-and-tokens.md) §7.
- **Component:** `CoinPill`, `StreakChip`. Both are specified, neither is built.
- **Rule at risk:** coins looking like money (rule 7). The glyph has no ₹ (art-direction.md §4.3), and the label says "100 coins. Opens rewards."

#### HM2. A money card you can open

The PRD says a tap on the Home card opens Spends, but today only Edit responds. Make the main amount open P-Spends, **Spent** open this cycle's entries, and **Lifestyle left** open the Lifestyle bucket. Each gets a chevron.

```
┌ Left until salary ─────────────┐
│ ₹23,890                      › │
│ ₹2,172 a day · 11 days         │
│ Updated 26 min ago        Edit │
│ Spent ›         Lifestyle left ›│
│ ₹13,030         ₹7,250         │
└────────────────────────────────┘
```

- **Why:** PRD §6.2 row 5 ("Tap → P-Spends") and §6.11 (lists open pre-filtered). Acting on the thing you can see: [NN/g direct manipulation][nng-direct].
- **Component:** the existing `MoneyCard`, with separate press areas of at least 48. The same card serves P-Spends, where the main amount isn't a link.
- **Rule at risk:** shame around spending (rule 5). The colours and wording don't change; there is no red and no "over" styling.

#### HM3. "No spend today" one tap away

While today has no entries, show a small chip under the add bar. One tap records the day, as in the add sheet, and the chip goes away. It isn't shown again that day.

```
[ Type 'Lunch 250'            ] (+)
( ✓ No spend today )
```

- **Why:** a streak should need one small healthy action (research.md §B Streaks). The marker exists and only a tap may set it (conflict-log 33). Today it sits inside P-AddSheet (PRD §6.7).
- **Component:** `Chip` (components.md §3), one new placement.
- **Rule at risk:** nagging, and coins for a false tap. It is a quiet chip with no timer and no coin amount on it, and the existing monthly cap still applies. A new Home element needs the owner: **[Q35][oq]**.

### 2.2 Spends (P-Spends)

**Static today:** entry rows are text with no icon. A tap opens the edit form; delete is at the bottom of that form.

#### SP1. Swipe a row to edit or delete, with Undo

Swiping a row left reveals two labelled buttons, **Edit** and **Delete**. The swipe alone never deletes. Delete removes the row and shows "Deleted ₹250 · Undo". Same on P-Spends and P-EntryList.

```
│ 🍴 Lunch               −₹250 │   at rest
│ Lunch    −₹250 [ Edit ][Delete]│   swiped left
└ Deleted ₹250            Undo ┘   toast
```

- **Why:** a swipe is the expected way to reveal row actions ([HIG gestures][hig-gestures]; [Android swipe to dismiss or update][android-swipe]). NN/g warns that swipes are easy to miss and easy to trigger by accident, and asks for a confirmation or an obvious Undo, with the item still in view ([NN/g][nng-swipe]). An Undo message after a delete is a standard use of a snackbar ([Android][android-snackbar]). components.md §11 already allows a swipe action and specifies the Undo toast.
- **Component:** new `SwipeRow` around `EntryRow`; `Toast` with its action. `react-native-gesture-handler` is already a dependency of the app.
- **Rule at risk:** accessibility. Tapping the row still opens the edit form with Delete in it, and screen readers get Edit and Delete as custom actions (accessibility.md §3.5). The swipe runs right to left only, so it doesn't fight the iOS back gesture.
- **Owner call:** PRD §6.8 asks "Delete this spend?" first, while components.md §11 says Undo: **[Q33][oq]**.

#### SP2. Category icons on every entry row

Put the 40-point category tile at the start of the row, so a list can be scanned by shape.

```
│ [🍴] Lunch                    −₹250 │
│      Eating out · 9:17 pm           │
```

- **Why:** components.md §11 (leading icon tile); brand-and-tokens.md §7 (one icon per category, the same everywhere). Apple suggests a small image at the leading end of a row, followed by a short label ([HIG lists][hig-lists]).
- **Component:** `EntryRow` gains a leading slot. The icon names are in `docs/product/categories.md` §2.
- **Rule at risk:** colour carrying meaning. Every tile uses the same two tokens; the shape and the written category tell them apart. Which icon style to use, given the interim 3D art: **[Q40][oq]**.

### 2.3 Add entry (P-Entry)

**Static today:** a form. Nothing on it reacts to the amount until after Save.

#### EN1. "Left until salary after this", live

Under the amount, show what would be left. It updates as the user types, the way P-VoiceText already does.

```
Amount
[ ₹ 250                     ]
Left until salary after this   ₹23,640
```

- **Why:** PRD §6.9 has this exact line for typed messages; the main form should match. Seeing the effect of an action at once is the core of [direct manipulation][nng-direct].
- **Component:** `AmountInput` plus the "left after" row from P-VoiceText, moved somewhere both can use.
- **Rule at risk:** shame before a spend. It is plain ink with no warning colour. If the result is below zero, the line is hidden and Save works as now (PRD §6.8 allows it). The new value replaces the old one with no rolling count, and screen readers hear it only when typing pauses.

#### EN2. Category chips with icons

Add the category icon to each chip, using the same set as SP2. On the selected chip the check replaces the icon, as specified.

```
( ✓ Eating out ) ( 🚌 Travel ) ( 🛍 Shopping )
```

- **Why:** the category variant with an icon is specified in components.md §3 (gap W3 in §0.5); brand-and-tokens.md §7 names chips.
- **Component:** `ChipGroup` gains an optional icon.
- **Rule at risk:** wrapping at 200% text. Chips already wrap; the icon sits inside the chip and scales with it.

### 2.4 Voice (P-VoiceText)

**Static today:** typing only; the empty screen shows an example in grey text and a disabled "Save 0 spends".

The mic itself isn't a proposal: conflict-log 96 already decided it (shown only where on-device recognition is available). It is the biggest interaction gain on this screen, so build it with these two.

#### VO1. Examples you can tap

While the field is empty, show two or three example chips. A tap fills the field, and the parsed row appears below, ready to change. Nothing is saved.

```
Try one:
( Lunch 250 ) ( Auto 80, chai 20 )
( Aaj 240 ka lunch )
```

- **Why:** the guided first spend already works this way: "tapping the example fills it for editing" (PRD §6.4). Empty screens should show what will appear and offer a way to start (research.md §B Home, [NN/g empty states][nng-empty]).
- **Component:** `Chip` in its action form.
- **Rule at risk:** made-up spends being saved by mistake. Save stays a separate tap, and the chips go once the field has text. At most one Hinglish example (copy-style.md §5).

#### VO2. Fix a missing amount in the list

When a part has no amount, show it as a row with an empty amount box instead of an error line that sends the user back to the text.

```
Lunch            −₹250  ( Eating out ) ×
Chai        [ ₹      ]  ( Eating out ) ×
```

- **Why:** PRD §6.9 already asks for "Add an amount" inline (marked Proposed there); components.md §30 says every result is editable before saving.
- **Component:** a compact `AmountInput` in the existing row.
- **Rule at risk:** treating unknown as zero (rule 2). The box is empty, never ₹0, and Save waits until it's filled or removed.

### 2.5 Goals (P-Goals)

**Static today:** each goal is a card that opens detail. Adding money takes a tap to detail, then another to the form.

#### GL1. Add money from the goal card

Put a visible **Add money** button on each active goal card, here and on the P-Spends goal card. After saving, the user comes back and the bar grows from the old amount to the new one.

```
┌ Trip                          26% ┐
│ ▓▓▓▓▓|░░░░░|░░░░░|░░░░░            │
│ ₹1,600 of ₹6,000 · by Jun 2027    │
│                     [+ Add money] │
└───────────────────────────────────┘
```

- **Why:** components.md §21 lists the "Add money" action on this card; motion-haptics.md §5 already has the bar growing after a deposit. Motivation rises as people near a goal (research.md §A.7).
- **Component:** `GoalProgress` compact variant, plus `Button`. Opens the existing P-Deposit.
- **Rule at risk:** hidden controls. The brief's idea was tapping the bar itself. The bar is 8 points high and doesn't look like a button, so a labelled button does the job and the rest of the card still opens detail. Offline the button still works: the deposit waits to sync (conflict-log 103).

#### GL2. Start a goal by picking a tile

When there are no custom goals, show the goal tiles in place of the paragraph. A tap opens P-GoalEdit with that tile selected. The emergency fund keeps its own card above.

```
What are you saving for?
[📱 New phone] [✈ Trip]      [🏍 Bike]
[💍 Wedding]   [🎓 Education] [＋ Something else]
```

- **Why:** the tiles exist in PRD §7.4. An empty screen should offer the first step (research.md §B Home). Keep the bar low for setting a goal (research.md §B Goals).
- **Component:** the tile `Chip` variant (components.md §3), reused from P-GoalEdit.
- **Rule at risk:** pushing a purchase. The tiles are neutral, with no prices, brands or suggested amounts.

### 2.6 Goal detail (P-GoalDetail)

**Static today:** a bar, a sentence about pace, buttons, and a text list of money in and out.

#### GD1. Slide the date, see the monthly amount

For custom goals, a slider moves the finish date month by month, and the monthly amount follows. It is a preview until the user taps **Use this date**.

```
By when?              Jun 2027
( − ) ├────────●─────────┤ ( + )
Save ₹734 a month · about ₹24 a day
[ Use this date ]    Pick a date
```

- **Why:** PRD §7.4 already works the monthly amount out from the date. Apple suggests live feedback while a slider moves ([HIG sliders][hig-sliders]; the advice sits in its macOS section). The slider sets a month, not rupees, so research.md §A.3 (no sliders for exact amounts) isn't broken.
- **Component:** `Slider` (exists), `Button`; the engine's existing monthly-target rule.
- **Rule at risk:** drag-only control. The track can be tapped, − and + move one month, and Pick a date stays. Range PROPOSED: 1 to 24 months; later dates use Pick a date. Hidden for the emergency fund, whose date comes from the plan and is read-only.

#### GD2. One-tap amounts when adding money

On P-Deposit, offer this month's pace, and the last deposit if there was one, as chips. The field still starts empty.

```
Amount [ ₹                ]
( This month's ₹734 ) ( Same as last time ₹500 )
```

- **Why:** NN/g's advice to offer frequently used values (research.md §B Expense entry); rupee amounts are never prefilled (research.md §B Onboarding).
- **Component:** `Chip` in its action form, above the keypad.
- **Rule at risk:** steering people to save more than they planned. Only the user's own two numbers appear; no larger "stretch" amount.

#### GD3. Savings by month

Above the money in and out list, show up to 6 months of net savings as bars. A tap on a bar scrolls the list to that month.

```
₹500   ₹0   ₹800   ₹300
 ▓           ▓      ▓
Sep   Oct   Nov    Dec
```

- **Why:** components.md §18; bars are among the easiest charts to read (research.md §A.11); interaction is extra, never required ([HIG charts][hig-charts]).
- **Component:** `BarChart`, made tappable (shared with IN2).
- **Rule at risk:** shame for a ₹0 month. Printed plainly, no label and no "missed". Shown only from the second month with money in it. A month with more out than in prints its amount in words below the axis.

### 2.7 Rewards (P-Rewards)

**Static today:** a long page of text. The streak is one number, earn tasks can't be tapped, and every earned badge has the same medal icon.

#### RW1. A seven-day streak strip

On the streak card and in P-StreakSheet, show the last seven days as small cells with a shape in each. In the sheet it replaces most of the five paragraphs; the rest moves under "How streaks work".

```
 T   W   T   F   S   S   M
(✓) (✓) (❄) (✓) (✓) (–) (○)
                         today
✓ logged  ❄ freeze used  – nothing logged
```

- **Why:** some slack motivates more than rigid rules, and people whose streak breaks are more likely to quit (research.md §A.8, §B Streaks). The shapes and the words "Nothing logged" follow the day map (components.md §22; PRD §8.5). Rules move one level down: [NN/g progressive disclosure][nng-progressive].
- **Component:** new `StreakStrip`, sharing cell styles with `Heatmap`.
- **Rule at risk:** shame, and loss-aversion pressure. An empty day is a quiet dash, never red or crossed out. Today is an open circle with no timer. Nothing on the strip sells a freeze.
- **Owner call:** the server records which days a freeze covered, but the API doesn't return them. That needs an additive field: **[Q37][oq]**.

#### RW2. Earn tasks you can act on

Make each task row open the place where it's done, and draw progress for tasks that have it.

```
Log 7 days in a row               ›
●○○○○○○  6 days left
Mark a no-spend day      +5 coins ›
```

- **Why:** components.md §11 (Task variant: progress plus a tag); PRD §9.2 ("progress chips"); goal-gradient (research.md §A.7).
- **Component:** `ListRow` Task variant. Opens P-Entry, P-AddSheet or P-Referral.
- **Rule at risk:** rewarding activity for its own sake (research.md §A.10). Tasks, coins and caps don't change. "6 days left" is what remains, not a deadline (PROPOSED: "6 days to go" reads less like a countdown). A tap never earns coins by itself.

#### RW3. Six different badges

Until the medallion art arrives, give each badge its own symbol in the medallion, and show locked badges as that symbol with a small lock.

```
(🔥)        (🐷)         (👥🔒)
7-Day       ₹10K Saver   Squad Builder
Earned      Earned       Locked · 3 friends
```

- **Why:** components.md §26 and PRD §9.7 (round medallion with its own icon; Goal Achiever's icon follows the goal).
- **Component:** `Medallion` gains an `icon` prop. Symbols PROPOSED: flame, calendar with a tick, piggy bank, star, people, and the goal's own icon.
- **Rule at risk:** collectible pressure. All six stay visible, with how to earn each in words. No mystery badges and no "almost there" prompts.

### 2.8 Insights (P-Insights, P-Bucket)

**Static today:** the five bars do open P-Bucket, but it takes three lines of text to say each one. Inside P-Bucket, tapping a category offers to *move* it; there is no way from there to its entries.

#### IN1. Bar → category → entries

In P-Bucket, tapping a category opens its entries for the period. Moving it becomes a labelled button under the list.

```
Eating out        ₹4,200 · 9 spends ›   → entries
Shopping          ₹2,100 · 3 spends ›   → entries
[ Move a category to another bucket ]
```

- **Why:** P-EntryList is already specified to open "pre-filtered from insight tiles and buckets" (PRD §6.11), and the category filter exists. Apple's advice for charts is the same: keep them simple, "letting people choose when they want additional details" ([HIG charting data][hig-charting]).
- **Component:** `LinkRow`, P-EntryList, P-CategoryMap. All exist.
- **Rule at risk:** none of the product rules, but it changes PRD §8.3 ("Tap any category to move it"): **[Q34][oq]**.

#### IN2. Bars you can tap

In P-Bucket's 3-month and year charts, tapping a column selects it, prints its full amount, and offers **See entries** for that cycle.

```
₹9.8K   ₹11K   ₹12K
 ░       ░      ▓ ← selected
Oct     Nov    Dec
Dec: ₹12,000 so far      See entries ›
```

- **Why:** let people interact with the data when it helps, and make the whole column the target when marks are small ([HIG charts][hig-charts]).
- **Component:** `BarChart` with an optional `onSelect`; the selected bar uses `primary`, as "Highest" does now.
- **Rule at risk:** detail reachable only by touch. Every amount stays printed, in the compact form copy-style.md §8 allows on charts, and each bar is a button for screen readers.

#### IN3. One line per bucket

Print the amount once and turn the status into an icon plus words. Buckets with nothing planned and nothing spent fold into one row.

```
Daily needs                 ₹780 of ₹8,500
▓░░░░░░░░░░░░░░|              ✓ Within plan
Nothing planned or spent: Family, Loans & EMIs ⌄
```

- **Why:** "Keep a chart simple, letting people choose when they want additional details" ([HIG charting data][hig-charting]); [progressive disclosure][nng-progressive].
- **Component:** `PlanBar`, plan-vs-actual variant (components.md §17).
- **Rule at risk:** unknown shown as zero (rule 2). A bucket answered "Not sure" never folds away; it keeps "No plan amount yet". The planned marker and the status words stay, so colour isn't the only cue.

### 2.9 Monthly read (P-MonthlyRead)

**Static today (from code):** you can swipe or tap between cards, but each card is text on a plain colour. The four number tiles don't respond.

#### MR1. Tiles that open the story behind them

**Biggest day** opens that day's entries and **Top category** opens that category for the month. Tiles that open something carry a chevron. Back returns to the same card.

```
┌ Spent ────────┐ ┌ Biggest day  › ┐
│ ₹32,400       │ │ Sat 14 · ₹4,200│
└───────────────┘ └────────────────┘
┌ Top category ›┐ ┌ No-spend days ─┐
│ Eating out    │ │ 6              │
└───────────────┘ └────────────────┘
```

- **Why:** the same facts already open filtered lists elsewhere: insight tiles (PRD §8.2 row 5) and day cells (PRD §8.5).
- **Component:** `StatTiles` with an optional `onPress`.
- **Rule at risk:** a mis-tap that turns the card. A press on a tile must not also count as a tap on that half of the screen. Tiles without a chevron keep turning the card.

#### MR2. Show the plan check as bars

On the numbers card, draw the five plan-vs-actual bars small, with the existing sentence as the caption.

```
Home & Bills  ▓▓▓▓▓▓░░|
Daily needs   ▓▓▓░░░░|
Lifestyle     ▓▓▓▓▓|
3 of 5 buckets within plan
```

- **Why:** components.md §17 lists P-MonthlyRead as a PlanBar screen; PRD §8.9 card 2 has the words.
- **Component:** `PlanBar`, compact and not tappable. The cycle's bucket figures come from the insights summary; confirm at build that past cycles have them, or add an additive field.
- **Rule at risk:** "3 of 5" reading as a score, and shame when little was within plan. It counts buckets, as the PRD words it. The build says nothing when no bucket is within plan; the bars then hide too.

### 2.10 Check-in (P-CheckIn)

**Static today (from code):** up to five cards, each a heading with one or two sentences.

#### CI1. A picture on the first two cards

**Your week** shows the seven-day strip (RW1). **Spending** shows the Lifestyle bar with what's left.

```
Your week                Spending
(✓)(✓)(❄)(✓)(✓)(–)(✓)    Lifestyle  ▓▓▓░░░░|
You logged 5 days        ₹3,250 left this cycle
```

- **Why:** the card contents are PRD §9.6 rule 2; StreakChip already lists P-CheckIn (components.md §24); bars plus words (research.md §A.11).
- **Component:** `StreakStrip` (from RW1), `PlanBar`.
- **Rule at risk:** shame in a thin week. The caption counts logged days only, never missed ones, and a week with none hides the strip.

#### CI2. "Try next" that does something

The "One thing to try" card gets one button to the place where that step is done.

```
One thing to try
Build your emergency fund
[ Add money ]
```

- **Why:** PRD §9.6 card 4. One highlighted next step (research.md §B Plan, Hick's law). End on something useful (research.md §A.6).
- **Component:** `Button` (secondary) in `StoryCards`. It uses the same step-to-screen table as LV1.
- **Rule at risk:** pressure, and product advice (rule 6). Next still works without it, and it doesn't affect the check-in coins. Insurance and investing steps get no "buy" button (see LV1).

### 2.11 Plan (P-Plan)

**Static today:** five bars, two of which open sheets with nothing to show it; a table of four Roll amounts; one button.

#### PL1. "What if" sheet

**Try different numbers** opens a sheet with a slider and a typed box for each of the four essential buckets. The five plan bars move as the values change. Closing it changes nothing. **Use these numbers** opens P-PlanInputs with them filled in, to review and save as usual.

```
What if…                       Close
Home & Bills [₹18,000] ├────●───┤
Daily needs  [₹ 7,000] ├──●─────┤
─────────────────────────────────
Emergency    ▓▓▓▓      ₹7,500
Lifestyle    ▓▓▓       ₹5,000
Investing    ▓▓▓▓▓     ₹10,000
Just a preview. Your plan hasn't changed.
```

- **Why:** plans can change "without guilt, stress, or second-guessing" ([YNAB][ynab], research.md §B Plan). A slider paired with a typed box is the approved input (components.md §4), and Apple suggests the same pairing ([HIG sliders][hig-sliders]).
- **Component:** the quiz's amount slider and `PlanBars`, in a `BottomSheet`. The engine already runs on the phone for the reveal.
- **Rule at risk:**
  - *Dragging the plan itself.* The brief suggested a plan slider. The five plan lines come from fixed engine rules (PRD §4.10 rule 1), so dragging "Investing" would show a plan the app can't keep. The user moves what they control, and the plan follows.
  - *A hidden score.* The sheet shows money only: no identity or "you'd level up", or it becomes a way to game the level.
  - *Salary.* It's left out: research.md §F.5 rules out sliders for salary.
- **Owner call:** **[Q36][oq]**.

#### PL2. The Roll as a bar

Replace the four-line table with one bar for used and left, and the amounts as labels. "At the start" and "Added" go one tap down.

```
Monthly Roll                       ⌄
▓▓▓▓░░░░░░░░░░░░░
₹700 used            ₹1,800 left
Unused Roll carries forward.
```

- **Why:** components.md §17 (Summary: one bar with "spent / left"); PRD §4.6 lists the amounts; [progressive disclosure][nng-progressive].
- **Component:** `PlanBar`, summary variant. Also fits the Roll card on P-Insights.
- **Rule at risk:** losing a required amount. All four stay on the card once opened, and screen readers hear all four either way.

### 2.12 Level (P-Level)

**Static today:** the most text-heavy screen. Three step cards carry four pieces of text each, and one button for all of them sits far below.

#### LV1. Next steps that open and act

Show each step as a title and amount. The first is open; a tap opens another. Where a step has somewhere to go, its button is inside the card.

```
Build your emergency fund   ₹3,00,000 ⌃
  Set aside ₹7,500 a month.
  [ Start my fund ]
Grow your monthly investing ₹8,500   ⌄
Protect your health                  ⌄
```

- **Why:** "Show 3 next steps with one highlighted" and put the explanation one level down (research.md §B Plan). The button exists today, but away from its step.
- **Component:** new `StepCard`, shared with RE1. PROPOSED table of buttons:

| Step | Button | Opens |
|---|---|---|
| Emergency fund, no goal yet | Start my fund | P-GoalEdit (suggested) |
| Emergency fund, goal exists | Add money | P-Deposit |
| "Confirm…" steps | Add my answer | That P-PlanInputs step |
| Health or term cover | I have cover now | The insurance step in P-PlanInputs |
| Investing | None; DIS-3 shows when opened | — |

- **Rule at risk:** advice and named products (rule 6). The cover button only updates the user's own answer, and investing gets no button; neither leads to a product. Partner products are Phase 2 (rule 9).

#### LV2. Tap a rung to meet that identity

Each rung opens a small sheet with that identity's name and its fixed tagline, plus "You're here" on the user's own.

```
        ▁▂▃▅▇
Rookie  Grinder  [Strategist]  …
┌ The Strategist ────────────────┐
│ Making smarter moves with your │
│ money.                         │
└────────────────────────────────┘
```

- **Why:** the names and taglines are fixed copy (copy-style.md §3). Details on request ([HIG charting data][hig-charting]).
- **Component:** `Ladder` with an optional `onSelect`; `BottomSheet`.
- **Rule at risk:** revealing thresholds or ranking people (rules 1 and 5). The sheet never says what a level "needs", who is there, or how far away it is. The ladder is one image for screen readers today; it would become five buttons with word-only labels. **[Q38][oq]**.

### 2.13 Reveal (P-Reveal)

**Static today:** the checks and the identity moment work well. After them comes a long scroll of text. The plan bars look the same as on P-Plan but don't respond.

#### RE1. Let people open the plan and the steps

Same order, same content, less at once. Essentials and Investing open the sheets they open on P-Plan. The three steps use `StepCard` from LV1, first one open.

```
Your monthly plan
Essentials            ₹23,500 ›
▓▓▓▓▓▓▓▓░░░░░░░░
…
1 Protect your health            ⌃
  You don't have your own health
  insurance yet.
2 Build your emergency fund      ⌄
```

- **Why:** PRD §4.6 (the two sheets); "how we calculated this" one level down (research.md §B Plan). The peak is the identity, so what follows should be light (research.md §A.6).
- **Component:** `PlanBars` with `actions` (exists), `StepCard`.
- **Rule at risk:** the fixed order in PRD §4.4 and hidden disclaimers. Nothing moves; DIS-1 stays visible. Each step's title and amount always show, and the buttons from LV1 appear only once signed in, so **Save my plan** stays the one main action.

### 2.14 You (P-You)

**Static today:** 15 rows of equal weight, all text. The profile card shows an initial.

#### YO1. Icons and three groups

Give each row its icon tile and add a small heading per group. The PRD's order doesn't change.

```
Your money
[▤] Your level            ›
[₹] Salary and salary date ›
Habits
[★] Rewards               ›
App
[?] Help                  ›
```

- **Why:** components.md §11 (icon tile). Grouped lists with headers help people find their way ([HIG lists][hig-lists]).
- **Component:** `NavRow` with an icon; a `Heading` per group. PROPOSED groups, in PRD order: **Your money** (Your level to Categories), **Habits** (Rewards, Invite friends, Reminders), **App** (Haptics to About & legal).
- **Rule at risk:** burying privacy or log out. Privacy, Help, Legal and Log out keep their places and aren't folded.

#### YO2. A profile card that shows who you are

Add the money identity and earned badges under the name. The identity opens P-Level and the badges open P-Rewards.

```
(A) Asha              Edit
    +91 ••••• ••210
The Grinder  ▂▃░░░         ›
(🔥)(🐷)  2 badges          ›
```

- **Why:** earned badges are meant to show on P-You (PRD §9.7; components.md §26); the identity is the heart of the product (PRD §4.8).
- **Component:** profile `Card`, `Medallion`, and a small `Ladder` without labels.
- **Rule at risk:** a rank (rule 1). The name is the label and there is no number; screen readers hear "The Grinder. Opens your level." With no quiz it says "Find your money level"; with no badges that line is absent.

### 2.15 Welcome (P-Welcome)

**Static today:** the brand as text, a promise, three buttons, and a lot of empty space.

#### WE1. A plan you can play with before signing up

Show an example plan: three salary chips and the five bars. A tap changes the bars. It says "Example" and saves nothing.

```
Your salary, planned. Every month.
Example:  ( ₹30,000 ) (✓ ₹50,000 ) ( ₹80,000 )
Essentials   ▓▓▓▓▓▓▓▓
Emergency    ▓▓▓
Lifestyle    ▓▓
An example, not your plan.
[ Find my money level ]
```

- **Why:** the long onboarding flows that work include "a chance to try the product" (research.md §A.5, [Mobbin][mobbin-onboarding]).
- **Component:** `ChipGroup`, `PlanBars`, the engine on the phone.
- **Rule at risk:** a promise, or a default that anchors the quiz. It's labelled an example, with DIS-2 visible, and the quiz still starts empty. The example's expenses must be agreed, not made up: **[Q39][oq]**. If the owner prefers art here, §3 covers it; the screen doesn't have room for both.

## 3. Art: where it goes, and what shows until then

The owner decided on 2026-12-22 to use paisaroll.com's existing art for now, **once the rights are confirmed** (conflict-log 92). "Interim" below is that art. **Until the rights are confirmed, the "Shows now" column stays.**

| Art | Goes on | Shows now | Interim, once rights are confirmed (PROPOSED) |
|---|---|---|---|
| A1 Character | P-Intro cards; inside A2–A4 | Text only | Site mascot, still, on P-Intro and P-Welcome |
| A2 Bridge | P-Home, P-Level, P-LevelUp | Flat planks, without the simple figure or obstacle icon art-direction.md §13 asks for | The planks stay, plus the mascot, still, and the obstacle icon |
| A3 Identity scenes | P-Reveal, P-LevelUp | Nothing. art-direction.md §13 asks for an icon tile per identity | The icon tile. The site has one mascot, not five scenes, and one picture for all five would say nothing |
| A4 Ladder | P-Reveal, P-Level | Native token ladder | No change; it stays as the fallback anyway |
| A5 Empty states: no spends | P-Spends, P-EntryList | Title, line, button | Site 3D icon (needs an illustration slot, W8) |
| A5: no goals | P-Goals | Same | The goal tiles from GL2; no picture needed |
| A5: insights not ready | P-Insights | One sentence in a card | Site 3D icon |
| A5: no bills | P-Bills | Title, line, button | Site 3D icon |
| A5: no badges yet | P-Rewards | Grid of locked badges | The grid is better than an empty picture |
| A5: statement upload | P-StmtUpload | Text | Site 3D icon |
| A5: offline, something went wrong | Error states, P-SystemGate | Text | Material Symbols icon tile; a cheerful mascot is wrong here |
| A6 Wrap backgrounds | P-MonthlyRead, P-Share, P-Themes | Token colours | Token colours. The town picture behind numbers would hurt reading |
| A7 App icon | Phone home screen, stores | Placeholder from the site mark | No change |
| A8 Splash mark | P-Splash | Placeholder from the site mark | No change |
| A9 Store art | Play and App Store listings | None | None: store art waits for the commission |
| A10 Bridge fallbacks | Wherever A2 can't load | The flat planks | The flat planks |
| A11 Coin glyph | CoinPill, P-Rewards, P-CoinHistory | No glyph; the word "coins" | A plain token circle with a star. **Not the site's coin: it carries ₹**, which art-direction.md §4.3 forbids |
| A12 Badge medallions | P-Rewards, P-BadgeSheet, P-You, P-GoalDetail | One medal symbol for all | Six symbols (RW3) |
| A13 Category icons | Chips, entry rows, insights | No icons | Material Symbols Rounded in chips and rows; see **[Q40][oq]** |

Before any interim picture ships: check it in the dark theme and at 200% text, hide it from screen readers when it's decoration, and keep it inside the size budgets in art-direction.md §9.

## 4. Considered and left out

| Idea | Why not |
|---|---|
| Tapping the goal bar itself to add money | The bar is 8 points high and doesn't look like a control. GL1 does the same with a button |
| Dragging the five plan lines | The engine sets them (PRD §4.10 rule 1). PL1 instead |
| A swipe that deletes at once | Easy to do by accident ([NN/g][nng-swipe]). SP1 reveals buttons |
| Swipe actions on goals and bills | One meaning in one place first. Deleting a goal can take back coins, so it keeps its ConfirmSheet |
| Pie or donut of spending | PRD §8.2; research.md §F.8 |
| Counting-up amounts, coin bursts, cards that advance alone | conflict-log 94 |
| A full streak calendar | The day map already is a calendar. Months of dashes work against "fresh start" |
| Actions only on long press | accessibility.md §3.5 |

**Small mismatches seen in the build.** Not proposals; each already has a rule. For whoever owns the screen:

| Where | Mismatch | Rule |
|---|---|---|
| P-Home, P-Spends add bar | Says "Type or say" while there is no mic | conflict-log 96: typed entry where there's no mic |
| P-VoiceText | The disabled button reads "Save 0 spends" | PRD §6.9: "Save N spends" for parsed items |
| P-DayMap weekday bars | Amounts are cut off ("₹12,8…") | copy-style.md §8: compact form on charts (₹12.8K) |
| P-Home, P-Level bridge | Planks draw as dots | art-direction.md §13: rounded bars |

## 5. Priority

**User value** is a judgement from how often the screen is seen and how much text or how many taps the change removes. It isn't measured. The G2 usability sessions are the place to test it.

| Rank | ID | Proposal | Value | Size | Needs first |
|---|---|---|---|---|---|
| **1** | GL1 | Add money from the goal card | High | S | — |
| **2** | HM1 | Coins and streak pills | High | S | — |
| **3** | SP2 + EN2 | Category icons on rows and chips | High | S | Q40 |
| **4** | IN1 | Bar → category → entries | High | S | Q34 |
| **5** | LV1 + RE1 | Next steps that open and act; tappable reveal | High | M | — |
| **6** | SP1 | Swipe to edit or delete, with Undo | High | M | Q33 |
| **7** | RW1 | Seven-day streak strip | High | M | Q37 (contract) |
| **8** | EN1 | "Left until salary after this", live | Medium | S | — |
| **9** | RW2 | Earn tasks you can act on | Medium | S | — |
| **10** | HM2 | Money card you can open | Medium | S | — |
| 11 | CI2 | "Try next" button | Medium | S | LV1 |
| 12 | IN3 | One line per bucket | Medium | S | — |
| 13 | CI1 | Pictures on the check-in | Medium | S | RW1 |
| 14 | PL2 | Roll as a bar | Medium | S | — |
| 15 | YO1 | Icons and groups on You | Medium | S | — |
| 16 | VO1 | Tappable examples | Medium | S | — |
| 17 | GL2 | Start a goal from a tile | Medium | S | — |
| 18 | MR1 | Tiles that open entries | Medium | S | — |
| 19 | RW3 | Six different badges | Medium | S | — |
| 20 | PL1 | What-if sheet | High | L | Q36 |
| 21 | GD1 | Slide the goal date | Medium | M | — |
| 22 | HM3 | "No spend today" on Home | Medium | S | Q35 |
| 23 | IN2 | Tappable bar charts | Medium | M | — |
| 24 | MR2 | Plan bars on the monthly read | Medium | M | Past-cycle data |
| 25 | YO2 | Identity and badges on the profile card | Medium | M | RW3 |
| 26 | VO2 | Fix a missing amount inline | Low | S | — |
| 27 | GD2 | One-tap deposit amounts | Low | S | — |
| 28 | WE1 | Example plan on Welcome | Medium | M | Q39 |
| 29 | GD3 | Savings by month | Low | M | IN2 |
| 30 | LV2 | Tap a rung | Low | M | Q38 |

**Owner decision, 2026-12-23 (conflict-log 105):** after the top 10 (row 98), ranks 11 CI2, 12 IN3, 13 CI1, 14 PL2, 15 YO1, 16 VO1, 17 GL2, 18 MR1, 21 GD1, 23 IN2, 26 VO2 and 27 GD2 are approved. 19 RW3, 20 PL1, 24 MR2, 25 YO2, 28 WE1 and 29 GD3 are not approved.

**The top 10 are the proposed batch.** Seven are small and three are medium. Six of them (GL1, HM1, LV1 + RE1, EN1, RW2 and HM2) don't wait on an open question, so they can start as soon as the batch is approved. PL1 is the most interactive idea here, but it's also the largest, so it's better as its own piece of work.

## 6. Open questions

Eight need the owner. Each is in [open-questions.md][oq] with a proposed answer: **Q33** delete with Undo or a question · **Q34** what a category tap does · **Q35** "No spend today" on Home · **Q36** the what-if sheet · **Q37** showing frozen days · **Q38** tappable ladder · **Q39** example plan on Welcome · **Q40** interim art and icon style.

[oq]: ../business/open-questions.md
[wcag-251]: https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html
[wcag-257]: https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html
[nng-swipe]: https://www.nngroup.com/articles/contextual-swipe/
[nng-direct]: https://www.nngroup.com/articles/direct-manipulation/
[nng-sliders]: https://www.nngroup.com/articles/gui-slider-controls/
[nng-empty]: https://www.nngroup.com/articles/empty-state-interface-design/
[nng-progressive]: https://www.nngroup.com/articles/progressive-disclosure/
[hig-gestures]: https://developer.apple.com/design/human-interface-guidelines/gestures
[hig-lists]: https://developer.apple.com/design/human-interface-guidelines/lists-and-tables
[hig-charts]: https://developer.apple.com/design/human-interface-guidelines/charts
[hig-charting]: https://developer.apple.com/design/human-interface-guidelines/charting-data
[hig-sliders]: https://developer.apple.com/design/human-interface-guidelines/sliders
[android-swipe]: https://developer.android.com/develop/ui/compose/touch-input/user-interactions/swipe-to-dismiss
[android-snackbar]: https://developer.android.com/develop/ui/compose/components/snackbar
[ynab]: https://ynab.com/method
[mobbin-onboarding]: https://mobbin.com/blog/the-long-onboarding-a-study-of-1-460-flows
