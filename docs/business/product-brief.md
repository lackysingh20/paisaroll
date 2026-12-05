# Product brief

What PaisaRoll is, who it serves, and how it intends to win, in one page.

| Detail | Source |
|---|---|
| Owner decisions | Master plan §2 |
| Full V1 definition | Master plan §3 and `docs/product/prd-v1.md` |

## One line

PaisaRoll turns a monthly salary into a plan, a level and a daily habit. It is "a coach, not a loan-selling machine" (paisaroll.com).

## The problem

- Many salaried Indians in their first or second job live paycheck to paycheck, even on a decent salary.
- Money arrives on salary day and drains away through UPI taps that nobody adds up.
- People rarely know:
  - whether they have an emergency fund
  - whether they're insured enough
  - whether they can afford to invest
- Most finance apps either sell loans and cards, or ask for 40 screens of data before showing anything useful.

## Who it's for

- Salaried Indians, mostly aged 21–35. Ages 18–60 are supported; under-18s are blocked.
- Take-home pay from ₹15k to ₹1L+ a month.
- UPI-native and often on mid- or low-end Android phones, so speed and app size matter.
- English with a Hinglish voice. The app is ready for Hindi later.

## What they get

1. **A money level in five quick steps.** The quiz gives one of five identities:
   - The Rookie
   - The Grinder
   - The Strategist
   - The Money Master
   - The High Roller

   Each comes with a ladder showing where you are and the next step up.

   Users never see a score.
2. **A plan for this month's salary.** Five lines:
   - Essentials
   - Emergency
   - Lifestyle
   - Monthly Roll: a small cushion that absorbs lifestyle overspend
   - Investing

   Alongside the plan:
   - what you might be missing
   - the top three next steps
   - the next milestone, with an ETA
3. **A daily habit.** Tracking itself:
   - "₹ a day" and "left until salary".
   - Spends added by voice or text ("Aaj 240 ka lunch").
   - Statement upload.
   - Bill reminders.
   - Offline add.

   Keeping the habit going:
   - Goals and streaks.
   - Coins, badges and a coin-bought streak freeze.
4. **Insights that feel personal.**
   - Plan vs actual.
   - Money type and report grade.
   - A day-by-day heatmap.
   - A weekly check-in and a monthly read on salary day.
5. **A story that moves forward.** Each stage of the journey unlocks something new, and nothing repeats. The bridge on Home fills plank by plank as the user levels up.

## How it's different

- **Coach first.** Partner products (loans, credit score, cards) are Phase 2, appear only after 3 months of saving, and are clearly labelled.
- **Respectful by design:**
  - No shame, comparisons, leaderboards or false urgency.
  - No dark patterns, as required by India's CCPA 2023 guidelines.
  - Never asks for banking passwords, card PINs or UPI PINs.
  - No access to SMS, contacts or photos.
- **Collects little.** Five quiz screens, skippable. Unknown answers make the result provisional; they are never treated as zero.
- **Private.**
  - Built to DPDP obligations from day one.
  - Data stays in India (GCP Mumbai).
  - No data sale.
  - Statements are read in memory and never stored.

## Business model

| Phase | Model |
|---|---|
| Launch | Free. Everything in V1 is free |
| Later | **Plus**: ₹99/month or ₹599/year through App Store / Play billing. Built in V1 but switched off by a remote flag |
| Phase 2 | Partner products for users who have saved for 3+ months, clearly labelled. Needs RBI, SEBI and IRDAI-compliant partners and registrations |

Coins are a closed loop. They have no cash value, can't be bought, and are never linked to loans.

## How we'll know it works

| Group | Target |
|---|---|
| Activation | Quiz start → reveal ≥ 80% · reveal → account ≥ 60% · tracker setup ≥ 70% |
| Habit | D1/D7/D30 retention · logging 3+ days a week ≥ 25% · weekly check-in completion · monthly read opens |
| Progress | Level-ups per month · referral conversion |
| Quality | Crash-free sessions ≥ 99.5% |
| **North star** | Share of monthly actives who saved this month (emergency fund or a goal deposit) |

## Launch approach

1. Android closed beta, inviting the paisaroll.com early-access list (they retake the quiz).
2. Android production after the business release gates (legal and financial-professional validation).
3. iOS follows once the Apple organisation account and App Review are through.

There is no fixed date; quality comes first.

## Business-owned dependencies

- Store, cloud and messaging accounts: a teammate is creating them; checklist in `docs/plans/accounts-checklist.md`.
- Commissioned 3D/Rive art.
- Anonymised bank statements for the parser.
- Legal and financial-professional sign-off.
- Answers to `open-questions.md`.
- Support staffing: WhatsApp and phone, 9am–9pm.
- Five target users for the G2 usability test.
