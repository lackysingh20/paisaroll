# Copy and style guide (V1)

> Status: V1 product spec. Applies to every user-facing string: app, push, SMS/WhatsApp templates, share cards, store listing, admin-editable content (FAQ, insight and notification copy). Legal review is a release gate (plan §8): every disclaimer below is a **draft** until the lawyer signs it off.
>
> Source keys: **plan** = master plan · **PR-ID** = PaisaRoll Financial Identity (3 Dec) · **PR-BRD** = PaisaRoll V1 BRD · **PR-BR** = Bridge Story Logic · **SH** = Shugyo BRD · **site** = paisaroll.com (reviewed 5 Dec 2026) · **research** = `docs/design/research.md`.

## 1. Voice

PaisaRoll is "a coach, not a loan-selling machine" (site). It talks like a kind, sharp friend who is good with money.

| We are | So we write | We are not |
|---|---|---|
| Kind | "Your Roll covered ₹800 of extras this month." | Judgemental: "You overspent again." |
| Plain | Short sentences, everyday words, numbers as numerals | Jargon: "liquidity buffer", "discretionary outflow" |
| Honest | "Some answers are 'Not sure', so this result is provisional." | Falsely precise or falsely upbeat |
| Encouraging about saving | "₹2,500 saved for your phone. Nice." | Celebrating spending or transactions (plan §5.7 item 1) |
| Indian | ₹, lakh grouping, salary day, EMIs, Hinglish touches | Imported idioms ("paycheck", "checking account") |
| Calm | One clear next step | Urgent, pushy or nagging (CCPA dark patterns, plan §5.1 item 9) |

**Guardrail: the kindly relative.** Monzo writes its year-in-review against two voices, a "kindly relative" and a "mean older sibling"; we only ever use the kindly relative (research §B "Monthly wrap"; plan §5.2 "Monthly read"). Test every line: would a caring aunt who is good with money say this to your face? If it would sting, rewrite it.

**Rules that are never broken** (plan §3 non-negotiables):
1. No shame, no comparisons with other people, no leaderboards, no false urgency (rule 5).
2. No numeric score, weight, threshold, rank or numeric level anywhere (rule 1). Identity names only.
3. Never name a security, fund, insurer, policy or lender, and never give advice (rule 6).
4. Coins are never described as money (rule 7).
5. Celebrate saving behaviour, never spending (plan §4 anti-repetition rules).

## 2. Tone by moment

| Moment | Tone | Example |
|---|---|---|
| Quiz | Warm, brief, say why we ask | "Your plan starts from your salary. In-hand means what reaches your bank after tax and PF." |
| Reveal / level-up | Proud, specific, short | "You're now The Strategist. Making smarter moves with your money." |
| Gap or obstacle | Matter-of-fact, then the next step | "Unexpected expenses could undo your progress. Next: build your emergency fund to one month's salary." |
| Over plan | Neutral fact + optional action | "Daily needs is ₹1,200 over plan. Update your plan?" |
| Broken streak | Fresh start | "New day, fresh start. Log one spend to begin a new streak." |
| Errors | Calm, what to do | "That code didn't match. Check it and try again." |
| Money worries (deficit) | Careful, no alarm | "Your essentials are more than your salary right now. Let's start with what you can control." |
| Legal / consent | Plain and exact, no Hinglish, no jokes | "I agree to receive account updates on SMS and WhatsApp." |

## 3. Identity names and taglines (exact, PR-ID §2; site)

These strings are fixed. They live in config (plan D11) with these values as the defaults. Do not shorten, re-punctuate or translate them in V1.

| Internal level | Identity (display name) | Tagline | Ladder label (short, site) |
|---|---|---|---|
| 1 | The Rookie | Your money journey begins. | Rookie |
| 2 | The Grinder | Building your financial foundation. | Grinder |
| 3 | The Strategist | Making smarter moves with your money. | Strategist |
| 4 | The Money Master | Protecting and growing your wealth. | Money Master |
| 5 | The High Roller | You've taken control of your financial game. | High Roller |

Usage rules:
1. The internal level number never appears in UI, accessibility labels, push text or share cards (PR-ID §1; plan §3 rule 1). It may appear in analytics as an identity code (`rookie` … `high_roller`), never as a number.
2. Reveal headline pattern: "You are {identity}" (site: "You are The Grinder"). Level-up: "You're now {identity}".
3. Example result line from PR-ID §5, usable as a Grinder reason opener: "You've got the foundation. Now let's build your future."
4. "The High Roller" stays (plan D11) and is checked in the 5-user test (plan §5.8 G2). Never pair it with gambling imagery or words (§6).
5. Provisional results add DIS-5 (§7), word for word (adapted from site: "Some answers are 'Not sure', so this identity is provisional.").
6. The ladder and the money rings never show counts ("8 of 20", "2/5"). Screen readers get words only, e.g. "You're The Grinder. Next: build your emergency fund to one month's salary." (plan §5.2 "Bridge"; the rings replace the bridge, conflict-log 104).

### 3.1 Obstacle lines (adapted to second person)

PR-BR §2 writes the obstacles about a character ("his salary…"). The app has no character or bridge scene (conflict-log 104); the lines are about the user, so they use "you/your". **Adapted copy — needs business sign-off** (open question in `prd-v1.md` §16).

| Priority | Condition (PR-BR §2) | PR-BR original | App line |
|---|---|---|---|
| — | Didn't take the quiz | Spends money without a clear monthly plan. | Spends money without a clear monthly plan. (no pronoun to adapt; same as plan §4) |
| 1 | Expenses exceed income | His salary cannot cover his monthly expenses. | Your salary can't cover your monthly expenses yet. |
| 2 | Excessive essential expenses | His basic needs consume most of his salary. | Basic needs are taking most of your salary. |
| 3 | High debt burden | Loan repayments eat into his monthly salary. | Loan repayments are eating into your salary. |
| 4 | Missing health insurance | Medical bills can disrupt his financial plans. | Medical bills could disrupt your plans. |
| 5 | Missing required term insurance | His family lacks protection if something happens. | Your family would need support if something happened to you. |
| 6 | Insufficient emergency fund | Unexpected expenses can undo his financial progress. | Unexpected expenses could undo your progress. |
| 7 | Insufficient investments | His money is not growing fast enough. | Your money isn't growing as fast as it could. |
| 8 | Lifestyle overspending | Unplanned purchases take away his available money. | Unplanned purchases are using up your spare money. |
| — | The High Roller | Successfully crosses the bridge. | You're at the top level. Keep it this way. (conflict-log 105) |

## 4. Words we use (glossary)

| Use | Not | Notes |
|---|---|---|
| spend / spends | expense, transaction | The tab is "Spends" (site). "Add a spend". |
| salary, salary day | paycheck, payday | "In-hand salary" when precision matters |
| Left until salary | budget left, remaining budget | SH glossary |
| ₹ a day | daily budget, daily limit | Shown as "₹516 a day" |
| Monthly Roll (short: Roll) | buffer fund, savings | Explained in one line where it first appears (P-Plan "Roll is for unplanned lifestyle spends…") (site: "surprise buffer") |
| plan, your monthly plan | budget | Plan lines: Essentials · Emergency · Lifestyle · Monthly Roll · Investing |
| emergency fund | rainy-day fund, corpus | |
| Investing (plan line) | investment advice, portfolio | It is an affordability amount, not a recommendation (plan §8 SEBI) |
| money level, money identity | score, rank, tier | Site uses both "money level" and "money identity" |
| report card grade | score, marks | Letters A … D only (SH §12.8) |
| coins | points, cash, rewards money | Name is a placeholder pending business sign-off (plan §2.4 Q4) |
| Your month | Wrap, statement | Placeholder name for the monthly read (plan §2.4 Q4) |
| weekly check-in | weekly review, report | |
| streak, streak freeze | lives, shields | |
| Bills & EMIs | dues | |
| Not sure | Don't know, Skip | A full answer, stored as unknown (plan §5.1 item 2) |

## 5. Hinglish touches (plan D10)

The app is English with a Hinglish voice. Hinglish adds warmth; English carries the meaning.

Rules:
1. Roman script only. No Devanagari in V1 copy.
2. At most **one** Hinglish phrase per screen, card or notification.
3. Never in: legal text, consents, disclaimers, privacy notices, errors that block the user, amounts, OTP/SMS templates, store policy text.
4. The sentence must still make sense to a reader who skips the Hinglish words.
5. Use only phrases from the approved list below; add new ones through the Hinglish copy review (plan §12 "Operations").

| Phrase | Meaning | Where it fits | Source |
|---|---|---|---|
| Salary aayi. | Salary came. | Intro card 1, salary-day push | site |
| Salary gayi. | Salary went. | Intro card 2 | site |
| Kahan gayi? | Where did it go? | Intro card 2 | site |
| Let's roll. | — | Intro card 3, primary CTA areas | site |
| Ab hoga full control! | Now you'll be in full control! | Reveal, setup done | site |
| Aaj 240 ka lunch | "Lunch for 240 today" | Add bar placeholder, first-spend guide | site |
| Aaj ka hisaab? | Today's accounts? | Daily reminder variant | Proposed |
| Shabaash! | Well done! | Saving milestones only, never spending | Proposed |
| Chalo, shuru karein. | Come on, let's start. | Empty states | Proposed |
| Bas ek spend. | Just one spend. | Streak nudge | Proposed |

"Proposed" phrases need the Hinglish copy review before release.

## 6. Banned words and patterns

| Category | Never write | Write instead / note |
|---|---|---|
| Advice | advice, advise, adviser/advisor, recommend (for products), "you should invest in" | "next step", "you could", "a common rule is". "Adviser" appears only inside the disclaimer. (plan §8 SEBI) |
| Promises | guaranteed, guarantee, assured, sure-shot, risk-free, safe returns, "grow your money X%" | Remove. No return figures anywhere. (PR-BRD §07: do not guarantee returns) |
| Named products | any fund, stock, insurer, policy, lender or card name in our copy | Generic categories only ("health cover", "term cover"). User-typed text is shown as typed. (plan §3 rule 6; IRDAI row in plan §8) |
| Phase 2 | loan offer, pre-approved, instant loan, credit score, card offer | Not in V1 UI. The EMI calculator may say "loan amount". (plan C6) |
| Fear-based streak copy | "Don't lose your streak", "Streak in danger", "Last chance", "Only 2 hours left", "You'll lose…", "Streak lost" | "Keep your 6-day streak going", "New day, fresh start" (plan §5.2 "Streaks and freezes") |
| Shame | overspent, wasted, bad, failed, careless, lazy, irresponsible, guilty, broke, "you blew" | "went over plan", "more than usual", "₹X beyond your Roll" |
| Comparisons | "than others", "than most people", "top 10%", "average Indian", rank, beat, leaderboard | Compare only with the user's own plan or own usual (plan §3 rule 5) |
| Scores | score, points, marks, "level 3", "12/20", "2 of 5" as progress toward a level | Identity names; grade letters only for the report card. Counts of the user's own items ("3 of 5 buckets within plan", "Step 2 of 5") are fine |
| Gambling | bet, jackpot, stake, lucky, "win coins", cash out, cashback (for coins) | "earn coins", "use coins for" (plan §5.7 item 12) |
| Coins as money | "worth ₹", "₹ value", convert, "redeem for cash", "free money" | "Coins have no cash value" |
| False urgency / nagging | Act now, Hurry, Don't miss out, Limited time, countdown timers to buy | State facts calmly, e.g. a real coin expiry date (CCPA; plan §5.7 item 3) |
| Confirm-shaming | "No thanks, I don't care about saving" | Neutral: "Not now", "Keep my account" (CCPA) |
| Condescension | simply, obviously, just (when the task is hard), "it's easy" | Describe the step |
| Old model | Needs / Wants / Saved, 50·30·20, budget left | PaisaRoll buckets and plan lines (plan §2.3) |
| Old brand | Shugyo | PaisaRoll. "Shugyo" appears only in internal docs as a citation. |

**Money type names under review.** SH §12.7 names include "Shopaholic", "Payday Splurger" and "Night Owl". They are kept in config as SH defines them, but "Shopaholic" and "Splurger" may read as judgement. **Proposed — needs business sign-off:** "Shopaholic" → "Shopping Lover", "Payday Splurger" → "Payday Treater". Until signed off, show the SH names with kind proof lines only.

## 7. Disclaimers (drafts for legal review)

| ID | Where | Draft text |
|---|---|---|
| DIS-1 General | Reveal, plan, level, insights, You → About & legal, store listing | PaisaRoll is a money-habits coach. It is not a bank, NBFC or SEBI-registered investment adviser, and nothing in the app is investment advice. (site footer) |
| DIS-2 Estimates | Plan, reveal, ₹ a day help sheet | Plans, levels and ₹ a day are estimates based on what you enter. Your real numbers may differ. (site65 terms "Estimates") |
| DIS-3 Investing line | Plan "Investing" bar sheet, How we calculated this | This is how much you could afford to put away each month. We don't suggest any particular fund, stock or product. (plan §8 SEBI) |
| DIS-4 Insurance | Quiz step 3, insurance gap and next-step cards | General information only. We don't recommend any insurer or policy. (plan §8 IRDAI) |
| DIS-5 Provisional | Reveal, plan, level when any answer is unknown | Some answers are "Not sure", so this result is provisional. Add them any time to firm it up. (site) |
| DIS-6 City references | Reveal / How we calculated this, non-Mumbai cities | Reference amounts for {city} are still being checked, so treat them as a guide. (plan §8 release gates: non-Mumbai benchmarks provisional) |
| DIS-7 Outside reference range | Age over 60, "Other city", age not given | We don't have reference amounts for this yet, so your plan uses your own numbers. (PR-BRD §02 "unsupported reference") |
| DIS-8 Coins | Rewards, coin history, theme and freeze sheets | Coins have no cash value. They can't be bought, sold, transferred or swapped for money, and they expire 12 months after you earn them. (SH §13.1; plan §3 rule 7) |
| DIS-9 Statement | Statement upload | We read your statement once to find patterns, then delete the file. It won't be shared with anyone. We never ask for your net-banking password. (SH §11.5; site) |
| DIS-10 Data promise | Phone screen, privacy screen, FAQ | We never ask for your net-banking password, card PIN or UPI PIN, and we never sell your data. (site) |
| DIS-11 EMI calculator | EMI result card | Estimates only. Your lender's Key Fact Statement shows the real terms. (site65 disclaimer) |
| DIS-12 Share card footer | Share images | paisaroll.com · Not financial advice. |

Rules:
1. DIS-1 stays visible (not behind a tap) on the reveal, plan and level screens (plan §3 rule 6). Elsewhere it may sit one tap away under "About these numbers".
2. Disclaimers use body text size, never smaller than the minimum text size in `docs/design/brand-and-tokens.md`, and meet contrast rules.
3. Disclaimer strings are admin-editable content (plan §3 area I), versioned, with the legal sign-off date recorded.

## 8. Numbers, money and dates

Money is stored as integer paise and shown as rounded rupees (plan §3 rule 4). Use the engine's INR formatter; never `toLocaleString` or `Intl` compact notation directly (plan §5.4: Hermes lacks compact notation on iOS).

| Item | Rule | Example |
|---|---|---|
| Currency | "₹" then digits, no space | ₹250 |
| Grouping | Indian lakh/crore grouping | ₹1,00,000 · ₹12,34,567 |
| Rounding | Round half up to the nearest rupee; paise are never shown | 4,999.95 → ₹5,000 |
| Parts and total shown together | Round with the largest-remainder method so the shown parts add up to the shown total (plan bars, bucket lists). **Proposed.** | ₹23,500 + ₹7,500 + ₹5,000 + ₹2,500 + ₹11,500 = ₹50,000 |
| Compact | Only where space is tight (chart axes, chips): ₹25K, ₹1.2L, ₹2.5Cr. Never for a primary amount. Accessibility label always gives the full amount. | ₹1.2L |
| Negative | Prefer words in sentences ("₹2,000 more than your salary"). In lists, spends show as "−₹250" with U+2212 minus; income "+₹1,000". | −₹250 |
| Unknown | "Not sure" or "No plan amount yet". Never ₹0 for an unknown. (plan §3 rule 2) | Family: No plan amount yet |
| Percentages | Whole numbers; only for the user's own data ("26% of salary") | 21% |
| Ratios | One decimal with × | 2.3× |
| Coins | "{n} coins", "+25 coins". Never with ₹. | +25 coins |
| Tabular figures | Every amount uses `fontVariant: ['tabular-nums']` (plan §5.4) | — |
| Screen readers | Amounts read as words in Indian English | "₹1,23,457" → "one lakh twenty-three thousand four hundred and fifty-seven rupees" (plan §5.6) |
| Dates | Day month, no leading zero; add year only if not the current year | 5 Dec · 5 Dec 2027 |
| Weekday | Three letters | Sat 28 Nov |
| Ranges | En dash; spaced only when a part contains a space | 1–30 Nov · 28 Nov – 27 Dec (cycle labels like "1–30 Nov" are never spaced) |
| Times | 12-hour, lower-case, space before am/pm; drop ":00" | 9 pm · 9:30 pm · 10 am |
| Relative | "just now", "2 min ago", "2 days ago", "Updated 2 days ago" | — |
| Time zone | All days and times are IST (Asia/Kolkata) (plan §6 offline sync) | — |
| Phone | Masked by default: "+91 ••••• ••210" (the contract's `Me.phoneMasked` format) | — |

## 9. Writing patterns

### 9.1 Screens and controls
1. Sentence case everywhere: titles, buttons, tabs, chips ("Save my plan", not "Save My Plan").
2. Titles ≤ 30 characters; buttons ≤ 20 characters and start with a verb ("Update bank balance", "Start my goal").
3. One primary action per screen (plan §4 anti-repetition rules). Secondary actions are text buttons.
4. Optional fields say "(optional)" in the label; required fields are not marked (plan §5.2).
5. Every question says why it is asked, in one helper line (plan §5.1 item 4).
6. Numbers as numerals, including small ones ("3 quick steps").
7. At most one exclamation mark per screen, never in errors, never about spending.
8. Contractions are fine ("you're", "don't").
9. Gender-neutral: "they", "your family". No assumptions about marriage, children or who earns.

### 9.2 Errors (what happened + what to do)
1. Say what to do, not what the user did wrong: "Enter a valid 10-digit mobile number" (SH §4.2), not "Invalid input".
2. Keep the user's input; put field errors under the field; validate when the user leaves a field (plan §5.2).
3. System errors: a banner with "Try again". No codes on screen except a short support reference when support may need it ("Ref PR-7K3Q").
4. Never blame the user, never use "oops", "uh-oh" or jokes in errors.

| Situation | Copy |
|---|---|
| No internet (blocking feature) | "You're offline. Connect to the internet to {do this}." |
| No internet (add spend) | "You're offline. We'll save this and sync when you're back online." |
| Server error | "Something went wrong on our side. Try again in a moment." |
| Timeout | "This is taking longer than usual. Try again." |
| Lockout | "Too many tries. Try again in 15 minutes." (SH §4.2) |

### 9.3 Empty states (what will appear + one action)
Pattern (NN/g via plan §5.2 "Home"): a short title, one line on what will show here, one button.
- Spends: "No spends yet" · "Add what you spent today. Log for 7 days in a row to earn 20 coins." · "Add a spend" (adapted from SH journeys p.11).
- Goals: "Save for what matters" · "Start with an emergency fund or a goal of your own." · then the goal tiles (no "New goal" on the empty screen; GL2, owner 2026-12-23).
- Insights (too little data): "Add a few more spends to unlock your insights" (SH §12.6).

### 9.4 Notifications
See `notifications.md`. Push text never contains balance or salary (plan §4); by our stricter proposal it contains no rupee amounts at all. Title ≤ 40 characters, body ≤ 110 characters, rotate variants, no fear or urgency.

## 10. Internationalisation (plan D10: English with Hinglish voice, Hindi-ready)

1. **Every string is externalised.** No literal user-facing text in components, including accessibility labels and share-card text.
2. **Locale:** V1 ships `en-IN` only. Hinglish phrases are part of `en-IN` strings. `hi-IN` is added later without code changes.
3. **Keys:** `feature.screen.element[.state]`, lower-case, dot-separated, stable. Examples: `quiz.step1.salary.label`, `quiz.step1.salary.helper`, `home.moneyCard.outdated.title`, `push.dailyReminder.v2.body`. Strings live in per-feature files owned by the feature's workstream (plan §10 coordination protocol).
4. **ICU MessageFormat** for plurals and selects. Never build plurals in code.
   - `{days, plural, one {# day to salary} other {# days to salary}}`
   - `{identity}` is passed as a resolved display name from config, never concatenated with "The".
5. **No string concatenation.** Whole sentences with named placeholders (`{amount}`, `{name}`, `{date}`), so translators can reorder words. Never "You saved " + amount + " for " + goal.
6. **Formatting stays out of strings.** Amounts, dates and times are formatted by the INR/date formatter and passed in already formatted.
7. **Room to grow.** Layouts allow at least 40% text expansion and wrap instead of truncating key text; test at 200% font size (plan §5.4).
8. **No text in images.** Share cards and illustrations render live text over art.
9. **Translator notes.** Each key has a short comment with context and character limit, e.g. "Button, ≤ 20 chars, saves the quiz result".
10. **Hindi later:** the Hindi font is Mukta (plan §5.4). Write source sentences that survive translation: avoid idioms, puns and English-only wordplay; prefer the respectful second person (it maps to "aap").
11. **Identity names and money type names** are config values with translations added later (plan D11), not hard-coded strings.
12. **Pseudo-locale** in development (accented and expanded text) to catch hard-coded or clipped strings. **Proposed.**
