# PaisaRoll — iOS + Android App · Master Plan (V1)

> Version 2 · **Approved by Lacky Singh on 2026-12-05** · Source of truth for every workstream. Changes go through the orchestrator.
> Every product, brand and business choice below was confirmed by you over 7 question rounds. Where the docs leave something open, it goes to the business team as a named open question (§2.4). Technology choices are my recommendations (you asked me to suggest them). Approved with the plan.

---

## 1. Context

**Why this exists.** PaisaRoll (earlier name **Shugyo**) is a money-habits coach for salaried Indians: *"a coach, not a loan-selling machine"* (paisaroll.com). In five quick steps it turns a monthly salary into a plan and a money identity, then makes tracking a daily habit.
- paisaroll.com is live. It runs the 5-step "Which money level are you?" quiz and collects early-access sign-ups.
- This repo will hold the **Android + iOS app** (one codebase), its backend, an internal admin tool, the infrastructure and the docs. Sizing: **~10,000 daily users**, built with 10× headroom.
- The UI comes from published UX research and the business team's own designs, not from AI invention.
- Building is split across parallel Claude sessions. This session orchestrates.

**Inputs read.** Every file in `docs/` and the live site.

| Source | Date | What it defines |
|---|---|---|
| `PaisaRoll_V1_BRD.docx` | 3 Dec | Financial engine: 5 onboarding screens; 405 salary anchors; allocation formulas; Monthly Roll lifecycle; paise precision; hidden score with partial-credit table; top-3 recommendations; acceptance tests; release gates |
| `PaisaRoll_V1_Financial_Identity.md` | 3 Dec | Approved identities: The Rookie → The Grinder → The Strategist → The Money Master → The High Roller. Eligibility caps; no numbers shown to users |
| `PaisaRoll_Bridge_Story_Logic.docx` | 3 Dec | 20-plank bridge filled according to identity. The obstacle shown is the highest-priority real gap |
| `PaisaRoll_V1_Master_and_Tests.xlsx` | 3 Dec | Rules, 15 city factors, 27 Mumbai profiles, 405-row salary master, 16 scenario tests |
| `color.jpeg` (`color` is a byte-identical copy) | 5 Dec | Core palette `#FBFBFB` `#E8F9FF` `#C4D9FF` `#C5BAFF` |
| `Shugyo-BRD.pdf` (52 pp) | 29 Nov | Full app spec: OTP and consents, tracker, goals, bills, statement upload, analytics (money type, grade, day map, Wrap), coins, badges, themes, privacy, notifications, data model, APIs, jobs, compliance, NFRs, events, open questions (§20) |
| `Shugyo-App-Journeys.pdf` (16 pp) | 29 Nov | Screen-by-screen flows. These are the business-approved layouts |
| `Shugyo-Website-Design.pdf`, `index (2).html`, `Shugyo-Website-v6.5.html` | 29–30 Nov | Earlier site. v6.5 marks loans "coming soon", adds Play billing with auto-renew and a 5-a-day free voice limit, and includes a 20-calculator JS engine |
| **paisaroll.com** (live) | now | Brand in use: colour tokens, Plus Jakarta Sans, 3D Indian-town scenes, Hinglish voice, quiz → identity + ladder → plan → "what you might be missing" → next steps. App preview with 4 tabs: Home · Spends · Goals · You. Public promises |

---

## 2. Decisions

### 2.1 Confirmed earlier

| # | Decision |
|---|---|
| C1 | Brand is PaisaRoll. Both spec sets apply. |
| C2 | When docs conflict, the newest wins: PaisaRoll docs (3 Dec) > paisaroll.com > Shugyo site v6.5 > Shugyo BRD/Journeys. Your direct decisions override all of them. Every conflict is logged in `docs/business/conflict-log.md`. |
| C3 | V1 habit features: voice + text add (Hinglish), bank statement PDF upload, coins/badges/rewards, bill & EMI reminders. Also in V1: quiz, identity, plan, manual entry, goals, streaks. |
| C4 | V1 insights: monthly read, weekly check-in, money type + report grade, day-by-day heatmap. |
| C5 | Free at launch. Plus (₹99/month, ₹599/year) is built on App Store / Play billing via RevenueCat, behind a remote flag that is **off**. |
| C6 | Loans, bureau credit score and credit cards → **Phase 2**. V1 builds only the hooks: data model, consent types, flags, adapter interfaces. |
| C7 | The JPG is the core palette, extended the way paisaroll.com extends it. |
| C8 | GCP Mumbai (`asia-south1`): **Cloud Run now, GKE later**. Everything ships as **Docker** images, every resource is created by **Terraform**, CI/CD runs on **GitHub Actions**. |
| C9 | Repo `github.com/lackysingh20/paisaroll`, **public** and source-available (all rights reserved, © PaisaRoll). The business source documents, cost estimates and accounts checklist live in the private `lackysingh20/paisaroll-business` repo. Changed from private by the owner on 2026-12-07 (conflict log 68). |

### 2.2 Confirmed today

| # | Topic | Your decision |
|---|---|---|
| D1 | Quiz amount inputs | **Slider plus an editable amount box** (numeric keypad). "Not sure" on every question. |
| D2 | Quiz skip | **Skippable.** "Do it later" → sign-up → Home in the bridge's "no quiz yet" state, with a persistent "Find your money level" card. |
| D3 | Progress visuals | **Ladder** on the quiz result (as on the website). **Bridge** on Home for the ongoing story. |
| D4 | Spend categories | **Everyday categories**: Food, Travel, Shopping, Bills, Rent, Family, EMIs, Health, Fun, Other. Each rolls up into a plan bucket. Users can change the mapping. |
| D5 | What draws down the Monthly Roll | **Lifestyle spend above the planned lifestyle amount.** Essentials overspend is shown separately with an "update your plan" suggestion. Spend beyond the Roll balance is recorded as excess: the Roll never goes negative and emergency/investment money is never touched. This matches the BRD score rule "3 points: affordable through Roll". |
| D6 | Streaks | Strict daily streak (BRD) plus a **streak freeze bought with coins**: 50 coins, hold at most 2, applied automatically on a missed day. No repair after a break. Never sold for money. |
| D7 | Parsing | **Rules only.** No AI provider sees voice/text entries or statements. |
| D8 | Optional extras | All three in V1: **referrals**, **dark mode** (follows the phone's setting), **internal admin tool**. |
| D9 | Launch order | Build Android and iOS together. **Android store launch first**; iOS follows once the Apple organisation account and App Review are through. |
| D10 | Language | English with Hinglish voice. Hindi-ready (all strings externalised). |
| D11 | "The High Roller" | Keep it. Check it in the 5-user test. Identity names live in config. |
| D12 | Support | **WhatsApp Business chat + phone call (9am–9pm) + in-app FAQ.** |
| D13 | Launch date | None fixed. Quality first. |
| D14 | Store/cloud/SMS accounts | None exist yet; a teammate is creating them in parallel. I hand them an exact checklist. |
| D15 | 3D art | Nothing usable yet. **Commission new art.** Engineering uses placeholders until it arrives. |
| D16 | Early-access sign-ups | Invited to the Android closed beta. They retake the quiz in the app. |
| D17 | paisaroll.com | You control DNS and hosting. We add `api.` and `admin.` subdomains, `.well-known` files, referral link paths and the legal/deletion pages. |
| D18 | Admin sign-in | Not decided yet. Build on **Google sign-in with an allow-list via Identity-Aware Proxy (IAP)**; it can be swapped later. |
| D19 | Git identity | Author **"Lacky Singh"** with lackysingh20's GitHub noreply email. **No mention of Claude or AI** in commits, trailers, branch names or PRs. This becomes a CLAUDE.md rule for every session. |
| D20 | App ID | **`com.paisaroll.app`** on both stores. |

### 2.3 Rules that follow from your decisions or the docs (logged in the conflict log for business sign-off)
- Shugyo's "budget left = 80% of salary − spent" (50·30·20) becomes **plan-vs-actual per PaisaRoll bucket**.
- Coin rule "wants within 30% at cycle end" becomes "**lifestyle within plan at cycle end, without using the Roll**". Money-type and insight thresholds are recomputed on PaisaRoll buckets and kept in config.
- Default category → bucket map (users can remap):

| Category | Bucket |
|---|---|
| Rent, Bills | Home & Bills |
| Food, Travel, Health | Daily needs |
| Family | Family |
| EMIs | Loans & EMIs |
| Shopping, Fun, Other | Lifestyle |

- **Referral fraud check.** The BRD's "friend's PAN is new" can't work because V1 collects no PAN. It becomes: the friend's phone and device are both new, the device passes Play Integrity (Android) or App Attest (iOS), and the friend finishes tracker setup. Reward: 100 coins, at most 5 a month. Squad Builder badge at 3 friends.
- **Plus-only features are free while Plus is off**: statement upload, unlimited voice entries.
- **Skip path.** Tracker setup asks for salary only if the quiz was skipped. Salary is never asked twice; the quiz pre-fills it later.
- **Age.** Under 18 is blocked: DPDP requires verifiable parental consent, and the workbook bands start at 18. Over 60 is allowed, with benchmarks flagged "unsupported reference" (BRD).
- **Plus auto-renews** through the stores (site v6.5 overrides the BRD's "no auto-renew"). Razorpay is replaced by store billing, which store policy requires for digital subscriptions.

### 2.4 Open questions for the business team
These are not assumptions. They are listed in `docs/business/open-questions.md`, built as config with a clearly labelled proposed value, and must be signed off before launch (BRD release gate).
1. **Insurance "verified adequate coverage."** V1 only asks Yes / No / Not sure (premium optional). Proposed: a self-reported Yes counts as covered; adequacy isn't assessed in V1. The financial professional confirms.
2. **Thresholds the docs leave undefined**, if any remain after WS1 extracts every rule (for example the "high debt" and "lifestyle overspending" bridge obstacles). Where the docs are silent, the live paisaroll.com quiz is the reference: WS1 reads its public JS for parity.
3. **Weekly check-in timing.** Proposed: Sunday 7pm, configurable.
4. **Placeholder names** for coins ("Coins") and the monthly read ("Your month"). Shugyo Wrap theme names (Classic, Sunset, Royal Night) to be re-coloured to the PaisaRoll palette.
5. **Professional and legal validation** of the scoring, caps, allocation rules and copy (BRD §08; SEBI/IRDAI positioning in §8).

---

## 3. Product definition (V1)

**One line.** PaisaRoll turns a monthly salary into a plan, a level and a daily habit.

**Users.**
- Salaried Indians, mostly 21–35 (18–60 supported), earning ₹15k to ₹1L+ in hand.
- First or second job, UPI-native, often living paycheck to paycheck.
- Mostly Android, often on mid- and low-end phones, so performance budgets matter.

**V1 features** (PR = PaisaRoll docs, SH = Shugyo BRD)

| Area | V1 contents |
|---|---|
| **A. Assessment** | 5-step quiz (D1, skippable D2) → identity + ladder → monthly plan (Essentials · Emergency · Lifestyle · Monthly Roll · Investing) → "what you might be missing" (Bridge §2 priority) → top-3 next steps (PR §07) → next milestone with ETA. Unknowns give a *provisional* result. Recalculation triggers per PR §04. |
| **B. Account** | Phone OTP: SMS, with WhatsApp as fallback after the 2nd resend. Two required consents (SH §4.2). Name, optional email, optional referral code (pre-filled from the link). One active device. Sessions: JWT 30 min + rotating refresh 30 days. |
| **C. Tracker** | Setup: salary date + today's balance, plus salary if the quiz was skipped. ₹ a day; left until salary; "outdated" state; salary-credit rule (SH §10.7). Manual add; **voice/text add** (Hinglish + English, rules-based). Income; balance update. **Statement upload → pattern → auto-setup** (SH §11.5–11.7; HDFC, SBI, ICICI, Axis, Kotak first). **Bills & EMI reminders** (SH §11.4). Offline add with sync. Categories roll up into plan buckets (D4); Roll draw-down per D5. |
| **D. Goals** | Emergency fund as a system goal fed by the plan, plus custom goals. Deposits; 25/50/75/100% milestones; reward anti-fraud checks (SH §13.4). |
| **E. Habits & rewards** | Strict streak + **coin-bought freeze** (D6). 9pm reminder (time editable). **Weekly check-in.** **Coins**: earn rules, 200/day cap, 12-month FIFO expiry, ledger-only balance (SH §13). **Badges**: Goal Achiever, 7-Day Streak, No-Spend Hero, ₹10K Saver, A Grade, Squad Builder. **Redeem coins for** Wrap themes and streak freezes. **Referrals** (§2.3). |
| **F. Insights** | Plan vs actual by bucket. **Money type** (15 types, SH §12.7). **Report grade** A–D vs your own 3-cycle average (SH §12.8). Insight tiles (SH §12.6). **Day-by-day heatmap** (SH §12.5). **Monthly read** on salary day, Wrap-style 5 cards; the share card shows identity and milestone only, never amounts. Level-up moments. |
| **G. You / Settings** | Profile. Plan inputs (edits trigger recalculation). Salary and salary date. Reminders. Haptics on/off. Theme follows the phone. Privacy & consents. Data export (72h) and account deletion (30 days, OTP), in-app **and** via a web link (Play requires both). Help: WhatsApp, call 9–9, FAQ. |
| **H. Tools** | EMI calculator (SH §9). Its loan button stays hidden until Phase 2. |
| **I. Admin (internal)** | Support lookup by phone (masked by default; revealing data needs a reason and is logged). Revoke sessions, unlock OTP lockouts. Export/delete request queue. Coin adjustments with a reason. Referral fraud review. Feature flags and config. Content (FAQ, insight and notification copy). Full audit log. Roles: viewer / support / admin. |
| **J. Platform** | Remote config; Plus entitlement plumbing (off); partner adapter interfaces (no partner calls); PII-free analytics events (SH §19 adapted); push (SH §15 adapted); accessibility; offline; light + dark themes. |

**Not in V1:**
- Partner products: loans (LSP/NBFC), bureau score, card offers, ₹10/₹49 memberships.
- Monetisation and language: Plus switched on, Hindi UI.
- Integrations and data sources: importing website quiz results, AI parsing, Account Aggregator, Truecaller login, reading SMS.

**Non-negotiable product rules** (copied into CLAUDE.md and the PRD)
1. Never show a numeric score, weight, threshold, rank or numeric level. **The API never returns the score.** The bridge never shows "12/20".
2. Unknown is not zero. Unknowns make the result provisional. Ask a follow-up only when it is genuinely needed.
3. The most restrictive cap wins. Income alone never decides identity. Classify on the unrounded internal score.
4. Money is stored as integer paise and shown as rounded rupees with Indian grouping (₹1,00,000). Plan and actual are stored separately; a planned investment never counts as done.
5. Positive, actionable language: no shame, no comparisons, no leaderboards, no false urgency.
6. Never recommend a specific security, fund, insurer or policy. Disclaimers stay visible: not a bank, NBFC, or SEBI-registered adviser.
7. Coins have no cash value, can't be bought with money, live in a closed loop, and are never linked to loans. Streak freezes cost coins only.
8. Never ask for net-banking passwords, card PINs or UPI PINs. No SMS, contacts or photo-library access.
9. Partner products (Phase 2) appear only after 3 months of saving and are clearly labelled.

**KPIs** (event spec in `docs/product/events.md`)

| Group | Targets and measures |
|---|---|
| Activation funnel | Quiz start → reveal ≥ 80%; reveal → account ≥ 60%; tracker setup ≥ 70% |
| Retention & habit | D1 / D7 / D30 retention; logging on 3+ days a week ≥ 25%; weekly check-in completion; monthly read opens |
| Progress & growth | Level-ups per month; referral conversion |
| Quality | Crash-free sessions ≥ 99.5% |
| **North star** | Share of monthly actives who saved this month (emergency fund or goal deposit) |

---

## 4. User journey: every stage unlocks something new, nothing repeats

| # | Stage | Trigger | What the user gets | Unlock |
|---|---|---|---|---|
| 0 | First open | Install | 3-card story: *Salary aayi → Salary gayi → Let's roll*. Skippable, shown once | — |
| 1 | Quiz | Start (or "Do it later" → skip path) | 5 steps, one theme each. Slider + amount box; live "spent / left" bar; "Not sure" everywhere | — |
| 2 | Reveal | Quiz done | Short staged reveal (real results only, ≤2s, tap to skip) → identity + ladder → personal reason → plan bars → what you might be missing → next milestone + ETA | Identity |
| 3 | Save | "Save my plan" | OTP → consents → name → referral code (optional). **No question is ever asked twice.** | Account |
| 4 | Setup | After save | Salary date + today's balance only. First goal pre-filled from the next milestone (e.g. "Emergency fund ₹50,000 → The Strategist") | Tracker, goal |
| 5 | First spend | Setup done | Guided "Aaj 240 ka lunch". ₹ a day updates live. **Notification permission is asked here**, tied to the 9pm reminder, not at launch | Streak day 1, coins |
| 6 | Days 1–6 | Daily | ₹ a day, left until salary. One new micro-insight a day from a pool with cooldowns. 9pm nudge only if nothing was logged | Streak |
| 7 | Day 7 | 7-day streak | First weekly check-in + 7-Day Streak badge + coins. Freeze introduced ("Protect your streak: 50 coins") | Check-in, freeze |
| 8 | 10 entries / 15 days | Data threshold (SH §12.7) | Money type revealed as a story card | Money type |
| 9 | Salary day | Cycle close | Monthly read → plan rolls over (Roll carries forward) → identity recalculated → level-up moment (planks animate). Grade appears from cycle 3 ("building your baseline" until then) | Monthly read, grade |
| 10 | After a peak moment | Level-up or first monthly read | Invite friends (referral) | Referrals |
| 11 | Weeks 2–3 | Sparse logging | One suggestion to upload a statement, at most once every 30 days | Statement |
| 12 | Month 3+ | 3 months of saving | *(Phase 2)* clearly labelled partner slot | — |

**Skip path.** "Do it later" → OTP → setup (salary included) → Home shows the no-quiz bridge (8 planks, obstacle "Spends money without a clear monthly plan") and a "Find your money level" card until the quiz is done. Known answers are pre-filled.

**Anti-repetition rules.**
- One source of truth per answer (`financial_profile`).
- Each return visit leads with what changed since the last visit.
- One primary action per screen.
- Insights never repeat back-to-back.
- Celebrate saving behaviour, never spending.

**Notification rules.**
- Quiet hours 10pm–8am (SH).
- At most 2 non-transactional pushes a day.
- No nudge once the user has already acted.
- Copy variants rotate.
- Push text never contains balance or salary.

**Navigation.**
- 4 tabs: **Home · Spends · Goals · You**. Expo Router native tabs, which use the system tab bar on iOS 26.
- An add bar (voice + text) sits on Home and Spends.
- Full-screen flows hide the tab bar: quiz, reveal, monthly read, check-in.
- `docs/product/screens.md` maps every PaisaRoll screen (`P-…`) to its Shugyo screen (`S-…`) and lists its states: empty, loading, error, offline, provisional, dark.

---

## 5. UI/UX system: research-grounded, not invented

Layouts start from the business's own Shugyo App Journeys and are re-skinned in the paisaroll.com visual language. Each screen is then refined with the cited patterns below. Every screen spec in `docs/design/` names the research it applies.

### 5.1 Principles (sources in §5.9)
1. **One question, or one tight group, per screen**, with a Back link that keeps answers (GOV.UK, NN/g wizards). "Step 2 of 5" is shown because the total is fixed.
2. **"Not sure" is a full answer.** It is stored as `unknown`, never as 0 (GOV.UK).
3. **Exact rupee amounts need a typed path** (NN/g sliders, Baymard keypads). This is why D1 pairs the slider with an amount box.
4. **Say why you're asking; never ask twice** (Growth.design; WCAG 3.3.7 Redundant Entry).
5. **Reflect answers back as a plan.** The long onboarding flows that work end in a personal plan (Mobbin, 1,460-flow study).
6. **Design the peak and the end**: the reveal and every monthly read (Peak-End rule).
7. **Show progress and start people partway** (goal-gradient; endowed progress). Planks already exist, *with a stated reason*.
8. **Reward healthy habits, never transaction volume.** Robinhood removed its confetti under regulatory scrutiny; Zerodha says activity and results are inversely related in finance.
9. **No judgment.** Kind, plain tone (Monzo tone of voice; 11:FS). Confirm-shaming is one of India's 13 listed dark patterns (CCPA 2023).
10. **Simple charts with words**: labelled bars and lines, no pies (NN/g). Every chart has a descriptive title and accessibility label (Apple HIG).
11. **Accessibility minimums:**
    - Contrast 4.5:1 for text, 3:1 for large text and UI.
    - Targets 44pt (iOS) / 48dp (Android).
    - Text scales to 200%.
    - Reduce Motion respected (WCAG 2.2, Apple, Android).
12. **Collect less.** Five screens is already short: finance apps average 40 onboarding screens (Mobbin), and "collect less data" is Built for Mars' first lesson.

### 5.2 Patterns per flow
- **Quiz amount inputs (D1):**
  - Label sits above the control. The slider moves in coarse steps on a non-linear scale for salary.
  - Tapping the amount box opens the numeric keypad and formats as you type (₹1,00,000). The slider track can be tapped as well as dragged (WCAG 2.5.7).
  - **No pre-filled amounts**: defaults anchor people (NN/g). Untouched fields show as empty, and Next stays disabled until there's an answer or "Not sure".
  - Optional fields say "(optional)". Validation runs when the user leaves a field.
  - Screen 1 order: age, then city, then salary, then additional income (easy before sensitive).
  - Insurance uses single-select chips: Yes / No / Not sure / Not applicable.
- **Reveal:**
  - Staged lines show *real* checks: emergency fund, then insurance, then investing. Total ≤2s, tap to skip, no fake progress bar. Labour-perception research warns against theatre.
  - Order: identity + ladder → personal reason → plan as labelled horizontal bars with values printed → "What you might be missing" → 3 next steps, one highlighted (Hick's law) → milestone + ETA.
  - Exactly one success haptic.
  - "How we calculated this" sits one level down (progressive disclosure).
- **Bridge (Home):**
  - Plank count comes from identity; the next plank is highlighted.
  - No numbers on screen. Screen readers get a words-only description, e.g. "You're The Grinder. Next: build your emergency fund to one month's salary."
- **Home:**
  - A few glanceable modules: ₹ a day, left until salary, bridge, one insight.
  - Skeleton screens on first load.
  - Empty states explain what will appear and offer one action (NN/g).
- **Add spend:**
  - Keypad first → recent/frequent category chips → save. Voice/text bar alongside.
  - Responds within 400ms (Doherty threshold). Light haptic on save. No decorative motion on this frequent action.
- **Goals:** Labelled progress; deposits; milestones. Duolingo found that a mandatory goal slowed habit formation, so a goal is suggested, never forced.
- **Streaks and freezes:** Logging one entry keeps the streak alive. A freeze is held in advance and applied automatically. A broken streak gets a fresh-start message, never shame. No countdown pressure to buy freezes (CCPA false urgency).
- **Monthly read:**
  - A card appears only when there is enough data (Spotify Wrapped rule).
  - Kind voice only; Monzo's year-in-review "kindly relative" guardrail.
  - Ends on next month's milestone.
- **Settings and consent (DPDP §6, Rule 3):**
  - Standalone plain-language notices listing each data item, purpose and how to withdraw.
  - Withdrawing consent is as easy as giving it.
  - Permissions are asked in context with a clear benefit (Hopper case study).
  - Haptics toggle.
- **Charts:** Labels or patterns, never pastel colour alone. The four brand pastels reach only 1.04–1.71:1 against each other.

### 5.3 Colour: tokens from paisaroll.com + the JPG

Contrast ratios are my WCAG 2.x calculations.

| Token | Hex | Role | Check |
|---|---|---|---|
| `bg` | `#FBFBFB` | App background | Ink on it 16.4:1 |
| `surface.cool` | `#E8F9FF` | Cards | Ink 15.7:1 |
| `surface.blue` | `#C4D9FF` | Secondary container, labelled chart fills | Ink 11.9:1 |
| `surface.lavender` | `#C5BAFF` | Primary container, highlights | Ink 9.6:1; **violet text on it only 3.5:1 ✗** |
| `tint` | `#EEEAFF` | Subtle fills | Ink ≈15:1 |
| `primary` | `#5B45E0` | Buttons, links on light backgrounds | White label 6.2:1; on `bg` 6.0:1 |
| `primary.pressed` | `#4B36C8` | Pressed state | Higher than primary |
| `primary.light` | `#7B66FF` | Decoration, large text only | White on it 4.05:1 ✗ for small text |
| `ink` | `#1B1640` | Headings, amounts, **all text on pastels**, dark cards | — |
| `text.2` | `#45416B` | Secondary text | 9.1:1 on `bg`; 5.3:1 on lavender |
| `text.3` | `#5A5785` | Tertiary text, light backgrounds only | 6.5:1; 3.8:1 on lavender ✗ |
| `muted` | `#7D79AD` | Large text and non-text only | 3.9:1 on `bg` |
| `onDark.muted` | `#C9C6E8` | Text on ink cards | 10.3:1 |
| `success` | `#0B7559` | Always with icon + text | 5.5:1 |
| `error` | `#C93A30` / `#A3291F` | Errors | 4.9:1 / higher |

**Rules:**
- Pastels are surfaces only. Text on any pastel is `ink`.
- Every declared foreground/background pair has a contrast unit test in `packages/design-tokens`, run in CI.

**Dark theme** (D8), candidates from the research to verify in Phase 0:

| Role | Value | Contrast |
|---|---|---|
| Surface | `#141218` | — |
| Text | `#E6E0E9` | 14.4:1 |
| Primary accent | `#C5BAFF` with `#381E72` labels | 7.4:1 |
| Success / warning / error | `#7CD591` / `#EEB154` / `#F2B8B5` | ≥9.8:1 |

- Pastels become accents, not large fills. Avoid pure white text. Show elevation with lighter surfaces (Material dark theme; Apple: aim for 7:1 on small text).
- Full ramps are generated in a perceptual colour space (Material Color Utilities HCT / Leonardo) from the brand hues, then checked.

**Liquid Glass (iOS 26):** native tab and navigation bars only. Never behind numbers or content (Apple Materials; NN/g legibility findings).

### 5.4 Typography and numbers
- **Plus Jakarta Sans**, matching the website. It has tabular figures from v2.600.
  - **Phase 0 checks the ₹ glyph (U+20B9).** If it's missing, amounts use **Inter**, which has ₹, tabular figures and an OFL licence.
  - Hindi later: **Mukta** (Devanagari + Latin, tabular figures).
  - No Light or Thin weights.
- `fontVariant: ['tabular-nums']` on every amount.
- Font scaling stays on. Layouts are tested at 200%; only share cards cap scaling.
- **Own INR formatter** in the engine (₹1,23,457 · 1.2L · 2.5Cr), with tests. Hermes doesn't support compact `Intl` notation on iOS.

### 5.5 Motion and haptics
- **Durations:**
  - ~100ms for micro feedback.
  - 200–300ms for sheets and screen changes; at most 400ms for large moves.
  - 450–1000ms only for the reveal and the monthly read.
- **Easing:** standard `cubic-bezier(0.2,0,0,1)`, entry `(0.05,0.7,0.1,1)`, never linear (NN/g; Material tokens). Expressive springs only for hero moments; Google's own research cautions expressive motion "might not be suitable for a banking interface".
- **Reduce Motion** swaps movement for fades. The app listens for live changes; Reanimated's hook only reads the setting at start.
- **Haptics map** (Expo Haptics):

| Event | iOS | Android |
|---|---|---|
| Chip or segment change | Selection | `Segment_Tick` |
| Spend saved | Light impact | `Confirm` |
| Error | Error | `Reject` |
| Reveal or level-up | One success | One success |

  Haptics are brief, optional and never the only signal.
- **Rive:** settle animations, pause off-screen. **Lottie:** avoid masks and mattes on Android.

### 5.6 Accessibility
- **Standard:** WCAG 2.2 AA, in both themes.
- **Screen readers:** every amount is read as words ("one lakh rupees"); flows are tested with TalkBack and VoiceOver.
- **Signals:** colour is never the only signal.
- **Layout:** layouts hold at 200% text; no motion-only meaning.

### 5.7 Anti-patterns we will not ship
1. Confetti for spending or transactions.
2. Leaderboards or comparisons with others.
3. Confirm-shaming, nagging or false urgency.
4. Loading theatre longer than the real work.
5. Salary steppers, or sliders without a typed path.
6. "Not sure" treated as ₹0.
7. Pastel text or icons, and charts separated by pastel colour alone.
8. Pie charts.
9. Glass behind numbers.
10. Motion on every tap, or long buzzy vibrations.
11. A paywall before personalisation.
12. Streak repairs for money, or coins that convert to money (India's Online Gaming Act treats money-convertible tokens as stakes).

### 5.8 Art direction and gates
- **Art (D15): commission a 3D/Rive artist.** The brief goes in `docs/design/art-direction.md`, written in Phase 0 from the paisaroll.com style.

  | Deliverable | Specification |
  |---|---|
  | Character rig | Rive, data-bound via **View Models** (state-machine inputs are deprecated in Rive's React Native runtime 0.5+) |
  | Bridge | Planks 0–20, obstacles 1–8, celebrate |
  | Scenes | 5 identity scenes, ladder |
  | Other art | Empty states, 3 Wrap backgrounds, app icon, splash, store screenshots |

  - Budgets: art ≤ ~4MB, keeping the app under 30MB (SH NFR).
  - Engineering builds against placeholders behind a `<BridgeScene>` abstraction with a static fallback.
- **Gates:**
  - **G1:** tokens (light + dark) and 6 hero screens in Storybook → you review.
  - **G2:** clickable quiz → reveal → Home on Android devices, tested with **5 target users** run by the business team (NN/g); this includes the "High Roller" name check → fixes.
  - **G3:** all flows, plus an accessibility audit in both themes.

### 5.9 Key sources (full cited pack copied to `docs/design/research.md`)
- **NN/g:** nngroup.com/articles/ → gui-slider-controls, wizards, the-power-of-defaults, animation-duration, progressive-disclosure, choosing-chart-types, mobile-input-checklist, empty-state-interface-design, skeleton-screens, dark-mode, liquid-glass, deceptive-patterns.
- **Laws of UX:** lawsofux.com → goal-gradient-effect, peak-end-rule, doherty-threshold, hicks-law.
- **WCAG 2.2:** w3.org/WAI/WCAG22/Understanding → contrast-minimum, non-text-contrast, redundant-entry, dragging-movements, animation-from-interactions.
- **Apple HIG:** accessibility, dark-mode, playing-haptics, motion, color, materials, onboarding, typography, charting-data.
- **Android:** haptics-principles, accessibility/apps; Material 3 `MotionScheme`; material-color-utilities.
- **Patterns and case studies:**
  - design-system.service.gov.uk/patterns/question-pages
  - baymard.com/blog/mobile-touch-keyboards
  - mobbin.com/blog/the-long-onboarding-a-study-of-1-460-flows
  - builtformars.com/case-studies/opening-12-bank-accounts
  - growth.design (spotify-wrapped-psychology, labor-perception-bias, grammarly-onboarding-survey, hopper-permission-requests-ux)
  - blog.duolingo.com (improving-the-streak, how-streaks-keep-…)
  - engineering.atspotify.com (Wrapped 2019)
  - monzo.com/tone-of-voice
  - zerodha.com/z-connect/subtext/dark-patterns-in-finance-apps
  - cnbc.com (Robinhood confetti, 2021)
- **Type:** rsms.me/inter, github.com/tokotype/PlusJakartaSans, fontsource Mukta.
- **India law:** barandbench (CCPA dark patterns), dpdpa.com §6, scconline (DPDP Rules 2025).

---

## 6. Architecture and stack

```
Android / iOS app — Expo SDK 58 · React Native 0.88 · TypeScript
  • @paisaroll/engine on device (quiz, plan, parser work offline)
  • SQLite (SQLCipher) outbox · MMKV prefs · Keychain/Keystore tokens
        │ HTTPS, certificate pinning (CA keys + backup)
        ▼
api.paisaroll.com ── HTTPS Load Balancer + Cloud Armor (WAF, per-IP rate limits)
        ├──▶ Cloud Run "api" (Hono) ──▶ Cloud SQL Postgres (HA, private IP, PITR)
        │        ├──▶ Cloud Tasks ──▶ Cloud Run "worker" (push fan-out, exports, parse jobs)
        │        ├──▶ Cloud Run "statement-parser" (Python, internal only, in-memory)
        │        └──▶ Secret Manager
admin.paisaroll.com ── Load Balancer + IAP (Google sign-in, allow-list)
        ├──▶ Cloud Run "admin-web" (static SPA)
        └──▶ Cloud Run "admin-api" (Hono, same image as api)
Cloud Scheduler ──▶ Cloud Run Jobs: salary credit 00:05 · cycle close 00:10 · coins 01:00 / expiry 02:00
                    · bill reminders 10:00 · nudges 21:00 · weekly check-in · data-export/delete runs
External: MSG91 SMS OTP (DLT) · WhatsApp Business (OTP fallback) · Expo Push → FCM/APNs
          · RevenueCat (flag off) · Sentry · PostHog (EU) · Play Integrity / App Attest
CI/CD: GitHub Actions → Artifact Registry → Cloud Run   |   GitHub Actions → EAS Build / Submit / Update
```

**Stack** (versions checked Dec 2026; pinned in Phase 0)

| Layer | Choice | Why | Alternative | Watch-outs |
|---|---|---|---|---|
| Monorepo | pnpm 12 + Turborepo 2.11, TS strict, eslint boundary rules | Shared engine + contracts, cached affected-only CI | Nx 24 | Single React/RN version enforced via pnpm overrides (Expo requirement) |
| Mobile | **Expo SDK 58** (RN 0.88, React 19.3, New Architecture only), Expo Router + native tabs | One TS codebase; OTA updates; engine shared with backend | Flutter 3.50 (engine would need a Dart rewrite) | Soak-test each SDK upgrade (past Hermes V1 regression) |
| Motion / graphics | Reanimated 4, react-native-skia 2 (charts, heatmap), **Rive** `@rive-app/react-native` 0.5 (View Models), Lottie 7 | Native-thread motion, rich scenes | Legacy `rive-react-native` 9.8 | Rive RN is pre-1.0 → `<BridgeScene>` abstraction + fallback |
| Local data | expo-sqlite (SQLCipher) + Drizzle + **custom outbox sync**; MMKV 4; expo-secure-store | One writer per user, so simple sync; encrypted at rest | PowerSync (has an India region) | We own sync correctness → property + fault-injection tests |
| App state | TanStack Query, Zustand, react-hook-form + zod | | | |
| API | **Node 24 LTS + Hono 4 + `@hono/zod-openapi` (zod 4) → OpenAPI 3.1**; mobile client via openapi-typescript + openapi-fetch | Contract-first and vendor-neutral, for parallel teams | oRPC (contract-first, smaller project); Fastify 5 | ts-rest was archived Oct 2026, so avoided |
| Database | **Cloud SQL Postgres 17** (HA, PITR) + Drizzle 0.45 | Ledgers need strong consistency | Prisma 7 | Money as `bigint` paise |
| Jobs | Cloud Scheduler → Cloud Run Jobs; Cloud Tasks for per-user async | Serverless, Terraform-managed, no extra broker | pg-boss | Every handler idempotent |
| Cache / rate limits | **None at launch**: Postgres tables + Cloud Armor | Simplicity first | Memorystore (Valkey) once measured | |
| Statement parser | Python 3.13 + FastAPI + pdfplumber + pikepdf (password PDFs) | Best PDF table tooling | | File never stored (SH) |
| Auth | MSG91 SMS OTP + WhatsApp authentication template; Android SMS Retriever (11-char app hash, ≤140 bytes); iOS `oneTimeCode` + domain-bound SMS line `@paisaroll.com #123456`; **single OTP field** | SH §4.2; best India pricing | Gupshup | Multi-box OTP fields are buggy on iOS 26 |
| Sessions | JWT 30 min (BRD) + opaque refresh 30 days, stored hashed, **rotated with reuse detection** (RFC 9700); one active device; fresh OTP for phone change, export, delete | | | |
| Device integrity | Play Integrity (Android) / App Attest (iOS), verified server-side | Referral fraud, SMS-pumping defence | | |
| Push | expo-notifications + **Expo Push Service** (FCM v1 + APNs credentials in EAS; access-token security on) | Both platforms, one API, receipts | Direct FCM/APNs | |
| Payments | RevenueCat (`react-native-purchases` 12) → StoreKit 2 / Play Billing 8; flag `plus_enabled=false` | Store billing is mandatory for digital subscriptions | Own StoreKit/Play code | Idempotent webhooks; re-fetch the subscriber after each event |
| Analytics | **PostHog Cloud (EU)**: no PII, amounts banded, autocapture and replay off | Free tier of 1M events | Mixpanel / Amplitude | |
| Flags / config | Own `/config` endpoint + `app_config` table, edited in admin | No extra vendor | PostHog flags | |
| Errors / telemetry | Sentry (app + API, PII scrubbing); OpenTelemetry → Cloud Logging / Monitoring / Trace | | | |
| Admin | Vite + React + TanStack Router/Query SPA; admin-api in Hono; IAP; roles in DB | Small and fully containerised | Retool | |
| Testing | Vitest + fast-check; Jest + jest-expo + RNTL 14; **Maestro** E2E; Testcontainers; k6 | | Detox | |
| Builds | EAS Build / Submit / Update (fingerprint runtime versions) triggered from GitHub Actions | | Fastlane | At ~30k MAU the EAS Production plan (~$199/mo) beats Starter |

**Capacity at 10k daily users, with 10× headroom:**
- **Load:** about 3 sessions × 15 calls a day ≈ 450k requests/day ≈ 5 rps on average. Salary-day mornings and the 9pm nudge may reach about 50 rps. **Load-tested at 500 rps, p95 < 300ms.**
- **Cloud Run:** `api` keeps 1–2 minimum instances, concurrency 80, maximum 30.
- **Cloud SQL:** 2 vCPU / 8GB HA. Connection budget: max instances × pool ≤ 100.
- **Scaling path:** larger SQL tier → read replica → Memorystore → GKE Autopilot, adopted only if Cloud Run limits bite (sidecars, long-running workers, sustained >1k rps).

**Data model** (full schema in Phase 0; extends SH §16 with PR §05):

| Group | Tables |
|---|---|
| Identity & access | `users` (referral_code, referred_by), `consents`, `sessions` (refresh family), `devices` (attestation), `otp_requests` (hashed, attempts, lockouts), `rate_limits` |
| Assessment | `financial_profiles` (versioned answers incl. unknown flags), `assessments` (engine/benchmark version, internal score **never exposed**, status, identity, caps, recommendations, bridge state), `monthly_plans` (planned vs actual; emergency and Roll opening / contribution / spend / closing; excess spend) |
| Tracking | `tracker_profile`, `entries` (client UUIDv7, idempotency key, tombstones), `category_map`, `goals`, `goal_deposits`, `bills`, `statements` (audit only) |
| Engagement | `streaks`, `streak_freezes`, `coin_ledger` (earn / spend / expire / reverse), `badges`, `themes_owned`, `referrals`, `weekly_checkins`, `monthly_summaries`, `notifications`, `notification_prefs` |
| Platform | `entitlements`, `app_config`, `benchmark_versions`, `content` (versioned FAQ and copy), `staff_users` (role), `audit_log` (staff and system actions) |

**API surface** (v1, contract-first):
- **Auth:** `/auth/otp/send|verify`, `/auth/refresh`, `/auth/logout`.
- **Account & privacy:** `/me`, `/consents`, `/privacy/export|delete`, `/devices`, `/config`.
- **Assessment & plan:** `/profile/financial`, `/assessment`, `/plan/current|history`.
- **Tracking:**
  - `/tracker/profile`; `/entries` (batch push + cursor pull); `/categories`.
  - `/goals` (+ `/deposits`); `/bills` (+ `/paid`); `/statements` (upload → pattern → apply).
- **Insights & rewards:**
  - `/insights/summary|daymap|monthly-read|weekly-checkin`.
  - `/streak` (+ `/freeze`); `/coins` (+ `/redeem`); `/badges`; `/themes`; `/referrals`.
- **Webhooks:** `/webhooks/revenuecat` (inert).
- **admin-api** (separate service, IAP-verified JWT header):
  - `/admin/users/search`, `/admin/users/:id` (masked), `/admin/users/:id/sessions/revoke`.
  - `/admin/privacy/requests`, `/admin/coins/adjust`, `/admin/referrals/review`.
  - `/admin/config`, `/admin/content`, `/admin/audit`.
- **Phase-2 adapters:** `CreditBureauAdapter`, `LenderAdapter`, `CardOffersAdapter` (types and docs only).

**Engine** (`@paisaroll/engine`, pure TS, no I/O):

| Area | Contents |
|---|---|
| Benchmarks | Exported from the xlsx: 405 anchors; classification; linear interpolation; extrapolation and unsupported flags |
| Plan | Allocation + deficit; Roll lifecycle + **D5 attribution**; score with N/A normalisation and provisional/unassessable states (BRD partial-credit table); identity caps; top-3 recommendations; bridge planks + obstacle; milestone ETA |
| Tracker | Balance, salary credit, left until salary, ₹ a day; category → bucket roll-up |
| Habits | Streak + freeze; coin earn caps, FIFO expiry, ledger balance; referral-eligibility predicate |
| Goals | Monthly/daily saving targets; reward anti-fraud checks |
| Insights | Days of work, vs usual, money type (15 types + 7-step selection), grade, day-map bands |
| Utilities | **Hinglish/English text parser** ("Aaj 240 ka lunch", "Lunch 250, auto 80", "kal 500 petrol"); EMI; INR formatter |

**Offline sync.**
- The SQLite outbox holds append-only entry events with client UUIDv7 and an idempotency key; deletes are tombstones. The server pulls by cursor.
- Coins, streaks and referrals are **server-authoritative**; the app shows "pending" values meanwhile.
- All days are computed in Asia/Kolkata and stored in UTC.

---

## 7. Infrastructure, containers & CI/CD (GCP · Terraform · Docker · GitHub Actions)

**Environments.**
- `local`: Docker Compose with Postgres, api, admin, parser.
- `staging` and `prod`: **separate GCP projects** in `asia-south1`; backups and DR in `asia-south2` (Delhi).
- Mobile build profiles: `development`, `preview` (staging API), `production`.

**Terraform** (`infra/terraform/`):
- `bootstrap/`: versioned GCS state bucket + GitHub **Workload Identity Federation**, so there are no service-account keys anywhere.
- `modules/`:
  - Foundation: `project-services`, `network` (VPC, Direct VPC egress), `iam` (least-privilege service accounts), `artifact-registry`.
  - Compute and data: `cloud-run-service`, `cloud-run-job`, `cloudsql-postgres`, `secrets`, `scheduler`, `tasks`.
  - Edge: `lb-armor` (managed certs for `api.` and `admin.`, Cloud Armor), `iap` (admin).
  - Operations: `logging` (asia-south1 log buckets, retention ≥ 1 year), `monitoring` (uptime checks, SLO alerts, budgets).
- `envs/{staging,prod}`: pinned module versions.
- No console changes; a scheduled `plan` detects drift.
- DNS records live wherever paisaroll.com's DNS is hosted. If that provider has a Terraform provider (Cloud DNS, Cloudflare, …) they're Terraform-managed; otherwise they're documented in `docs/infra/website-setup.md`. Phase 0 confirms which provider.
- **Until the GCP account exists (D14)**, WS4 writes and statically checks everything (fmt, validate, tflint, checkov) and runs the full stack in Compose. It applies to staging the day billing is ready.

**Containers.** Three images, all multi-stage, non-root, distroless or slim, with healthchecks, tagged by git SHA, scanned in Artifact Registry, and **promoted from staging to prod without rebuilding**:

| Image | Runs as |
|---|---|
| `api` | `api`, `admin-api`, `worker` and the `migrate` job (same image, different commands) |
| `admin-web` | Admin SPA |
| `statement-parser` | Internal parser service |

The mobile app is a store binary, not a container. Its pipeline is GitHub Actions + EAS. If EAS cloud builds ever need replacing, Android can be built in Docker on Linux runners.

**GitHub Actions:**

| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | PR | Cached pnpm install → lint, typecheck, unit tests (Turborepo affected) → engine golden tests → token contrast tests → OpenAPI breaking-change diff (**planned**, not in CI yet) → Docker build (all three images, on every PR) → Trivy → gitleaks → CodeQL |
| `infra.yml` | PR / merge on `infra/**` | fmt, validate, tflint, checkov → `plan` posted as a PR comment → apply to staging on merge; prod needs an approval |
| `deploy-services.yml` | Merge to `main` | Build + push → migrate job → no-traffic revision → smoke test → staging traffic. Prod: approval → canary 10% → 100%. Rollback = traffic back to the previous revision |
| `mobile.yml` | Tag / manual / JS-only merge | EAS Build (Android + iOS) → EAS Submit (Play internal / TestFlight). **EAS Update** OTA to `preview` / `production` channels |
| `security.yml` | Weekly | Dependency check (OSV-Scanner; also on PRs that change a lockfile), Renovate (**planned**, not set up), `terraform plan` drift check. GitHub's dependency review runs on PRs, in `ci.yml` |

_Checked against `.github/workflows/`, 2026-12-26._ Every other step above exists. The steps that reach Google Cloud (plans, applies, deploys, drift) are skipped until the GCP account is set up, and `mobile.yml` until its Expo token is. What is planned and what is waiting is listed in [testing §5.1](../engineering/testing.md#51-what-ci-does-not-do-yet).

**GitHub plan check.** Private repos on GitHub Free have **no branch protection and no deployment approvals**. The token can't read the plan tier, so Phase 0 tests the API. If the account is on Free, I'll tell you and you choose: GitHub Pro (~US$4/month, which also raises Actions minutes from 2,000 to 3,000) or CI checks plus my review only.

**Monthly cost** (rough; verified with the GCP calculator in Phase 0):

| Item | Estimate |
|---|---|
| Prod GCP | ≈ US$350–450: Cloud SQL HA ~220–250 · always-on Cloud Run ~60 · LB + Armor ~30 · logs, tasks, registry, secrets ~30–80 |
| Staging | ≈ US$80–120 |
| Third parties | EAS $19–199 · Sentry ~$26 · PostHog free tier at first · RevenueCat $0 below $2.5k MTR · MSG91 OTP ≈ ₹5–15k · WhatsApp Business per-message · Apple $99/yr · Google $25 once |

---

## 8. Security, privacy & compliance

These are research facts, not legal advice; a lawyer validates before launch.

**Security baseline:**
- **Platform:**
  - TLS everywhere; Cloud Armor; Secret Manager; WIF for CI; least-privilege IAM.
  - Private-IP database; encryption at rest, with app-level encryption + HMAC lookup for phone numbers.
  - No PII, OTP or tokens in logs (Pino redaction).
- **Rate limits and app hardening:**
  - Rate limits per phone, IP and device (SH §18.2).
  - Root/jailbreak warning only; `FLAG_SECURE` on OTP screens.
  - Certificate pinning to CA keys with backups (Google-managed certs rotate).
- **Access and testing:**
  - Authorisation/IDOR tests on every endpoint; admin behind IAP with role checks and an audit log.
  - OWASP MASVS L1; external pen test before public launch.

**DPDP Act 2023 + Rules** (notified 13 Nov 2025):
- Consent-manager rules apply from 13 Nov 2026; **core obligations from 13 May 2027**. We build to them now.
- **Consent and notices:**
  - Standalone plain-language notice listing each data item and its purpose, with how to withdraw, exercise rights and complain to the Board.
  - Available in English or an Eighth-Schedule language (Hindi-ready helps).
  - Per-purpose consent ledger.
  - Withdrawal as easy as giving consent.
- **Breach response:** inform users without delay, plus a detailed report to the Board within 72h.
- **Retention and rights:**
  - Processing logs kept ≥ 1 year.
  - Rights requests answered within 90 days; the app's targets are tighter (export 72h, deletion 30 days).
- **Users and data use:** under-18s blocked; no data sale.

**CERT-In (already in force):** cyber incidents reported within **6 hours**; logs kept **180 days in India** (our asia-south1 log buckets keep 1 year).

**Regulatory boundaries:**

| Regulator | Rule for V1 | Why |
|---|---|---|
| **SEBI** | The plan's "investing" line is an affordability number. Never name a security, fund or allocation across securities; avoid "advice" wording; keep the disclaimer. **A legal opinion is required before launch.** A paid Plus that recommends specific funds would need IA registration. | Since Dec 2024 "investment advice" includes *financial planning* |
| **IRDAI** | Only generic "consider health/term cover" education: no insurer or policy names, no lead passing. | Phase 2 lead passing needs intermediary registration; new rules start 1 Jan 2027 |
| **RBI** | Not applicable in V1. Phase 2 loan referrals need an NBFC partner on RBI's digital lending app list, India-only data storage, and no access to contacts/files/media. | Digital Lending rules (now in the NBFC Credit Facilities Directions 2025) |

**Store rules:**

| Rule | Requirement | What we do |
|---|---|---|
| Apple 5.1.1(ix) | Finance apps need an **organisation** developer account | In the accounts checklist |
| Apple 3.2.1(viii) | "Money management" apps are a review risk | Position as a budgeting/habit tool with clear disclaimers |
| Apple 5.1.1(v) | In-app account deletion | Built (Settings) |
| Apple 3.1.1 | In-app purchase for Plus | RevenueCat, flag off |
| Google Play | Financial-features declaration | Declare "no loans" |
| Google Play | Data safety form | Completed before launch |
| Google Play | Account deletion in-app **and** via a web link | Both built |
| Google Play | Play Billing Library 8 | Handled by RevenueCat |

**Consumer protection:** an internal **dark-patterns checklist** in `docs/compliance/` covering the CCPA's 13 patterns, including confirm-shaming, false urgency, nagging and subscription traps. It is reviewed on every UI PR.

**SMS:** TRAI DLT templates need tagged variables, ≥30% fixed text and whitelisted URLs; unused templates deactivate after 90 days. WhatsApp Business billing must move to INR by 31 Dec 2026 (teammate's checklist).

**Release gates (business-owned, BRD §08):**
- Financial-professional validation of scoring, caps, insurance adequacy and allocation.
- Legal review of copy, disclaimers, DPDP notices and the SEBI/IRDAI positioning.
- Non-Mumbai benchmarks stay labelled provisional.

**Top risks → mitigations:**

| Risk | Mitigation |
|---|---|
| Account/DLT approvals slow (D14) | Checklist handed over in Phase 0; development uses test adapters (OTP, push, billing); real ones swap in by config |
| Apple review (finance positioning, org account) | Android launches first (D9); iOS goes to TestFlight early to surface review issues |
| Statement formats vary | Bank templates + generic fallback + user correction screen; anonymised fixtures from the business |
| Hinglish accuracy without AI (D7) | Edit-before-save; dictionary grown from consented, anonymised corrections |
| Engine rules still provisional | `engine_version` / `benchmark_version` on every assessment; config thresholds; "provisional" labels; open-questions sign-off |
| Rive RN is pre-1.0 | `<BridgeScene>` abstraction with a static fallback |
| App size > 30MB | Size budget enforced in CI |
| Parallel sessions collide | Exclusive path ownership; orchestrator owns contracts, schema and tokens |
| Referral fraud | Device attestation, new phone + device, setup-completion condition, admin review queue, monthly cap |

---

## 9. Repository, docs, CLAUDE.md, README & GitHub

```
paisaroll/
├── CLAUDE.md · README.md · package.json · pnpm-workspace.yaml · turbo.json · tsconfig.base.json
│   · .nvmrc · .editorconfig · .gitignore · .gitattributes
├── .claude/{settings.json, skills/}        # deny rules + format hook; project skills
├── .github/{workflows/, CODEOWNERS, pull_request_template.md, ISSUE_TEMPLATE/, renovate.json}
├── apps/
│   ├── mobile/            # Expo app · CLAUDE.md (imports Expo's AGENTS.md)
│   ├── api/               # Hono · src/{core, modules/<m>, admin, jobs} · entrypoints server/admin/worker/migrate · Dockerfile · CLAUDE.md
│   ├── admin/             # Vite React SPA · Dockerfile
│   └── statement-parser/  # Python · Dockerfile · CLAUDE.md
├── packages/
│   ├── engine/            # pure financial logic + golden tests · CLAUDE.md
│   ├── contracts/         # zod → OpenAPI 3.1 + generated client
│   ├── db/                # Drizzle schema, migrations, seeds (benchmarks)
│   ├── design-tokens/     # light/dark tokens + contrast tests
│   ├── ui/                # RN components + Storybook
│   └── config/            # eslint / tsconfig / prettier presets
├── infra/{terraform/{bootstrap, modules, envs/{staging,prod}}, docker/compose.yml} · CLAUDE.md
├── data/benchmarks/v1/    # JSON exported from the master workbook
├── e2e/ (Maestro) · load/ (k6) · scripts/ (xlsx export, codegen, release)
└── docs/
    ├── README.md          # index: every doc, one line, when to read it
    ├── business/{source/ (all 11 originals, byte-identical, + index), product-brief, conflict-log, open-questions, glossary}
    ├── product/{prd-v1, journeys, screens, categories, notifications, events, copy-style}
    ├── design/{research, brand-and-tokens, components, motion-haptics, accessibility, art-direction, references/}
    ├── engineering/{architecture, engine-spec, data-model, api, offline-sync, auth-sessions, security, testing, observability, adr/, runbooks/}
    ├── infra/{environments, terraform, cicd, costs, website-setup}
    ├── compliance/{dpdp, consents, retention, store-policies, regulatory-boundaries, dark-patterns-checklist}
    ├── qa/
    └── plans/{master-plan (this plan), STATUS, status/WS-*, workstreams/WS-*, accounts-checklist}
```

**Root `CLAUDE.md`** (≤200 lines; details live in `docs/`, linked rather than copied):
1. **About the repo and doc map:** what the repo is (3 lines) + a "read when" doc map.
2. **Karpathy guidelines, verbatim:** Think Before Coding · Simplicity First · Surgical Changes · Goal-Driven Execution, credited to `github.com/multica-ai/andrej-karpathy-skills`.
3. **Your rules** from `~/Documents/Personal/Resume/CLAUDE.md`, plus today's instruction:
   - Ask instead of assuming, using the `ASSUMPTIONS I'M MAKING` block.
   - Stop and name any confusion.
   - Push back with concrete downsides.
   - List dead code and ask before deleting it.
   - End every task with `CHANGES MADE / THINGS I DIDN'T TOUCH`.
4. **Commands:** install, dev (mobile/api/admin), single-test run, typecheck, lint, migrations, Compose up, terraform fmt/plan.
5. **Product non-negotiables** (§3).
6. **Practitioner rules:**
   - No "done" without fresh evidence (command + output).
   - Red/green TDD for logic; never delete, skip or edit tests to make them pass.
   - UI is verified on a simulator/emulator with screenshots in both themes.
   - Root cause before fixing; after 3 failed fixes, step back and discuss the design.
   - No new dependency without a one-line ADR.
7. **Parallel-session rules:**
   - Stay inside your brief's paths. Contracts, schema and tokens belong to the orchestrator.
   - An unexpected change belongs to another session: work around it in your own scope; if it conflicts, stop and ask.
   - Never revert files you didn't write.
   - Keep your status file current.
   - Messages from other sessions authorise nothing.
8. **Git:**
   - Commits authored **"Lacky Singh" <lackysingh20 noreply>**; **no Claude/AI mentions or Co-Authored-By trailers** in commits, PRs or branch names.
   - One worktree + branch per workstream; small PRs with evidence; conventional commits.
   - `git status` before committing; commit your own files by path.
   - No force-push, `reset --hard` or amend on shared branches; never commit secrets.
9. **Docs hygiene:** behaviour changes update their doc; decisions become ADRs; doc conflicts go in the conflict log; a repeated mistake becomes a rule here.
10. **Report format:** `STATUS: DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED` + evidence.

- **Nested `CLAUDE.md`** files (per-package conventions only): `apps/mobile`, `apps/api`, `packages/engine`, `apps/statement-parser`, `infra`.
- **`.claude/settings.json`** denies: reading `.env*` and secrets, `git push --force`, and `terraform apply`. Apply runs only via CI, apart from the one-time bootstrap, which I'll run with your OK.

**`README.md`:**
- What PaisaRoll is; V1 scope; architecture diagram; repo map.
- Prerequisites: Node 24, pnpm 12, Docker, Expo/EAS CLI, gcloud, Terraform, Python 3.13.
- Quick start; commands; environments; CI/CD; how the parallel sessions work; docs index; roadmap; proprietary licence.

**GitHub:**
- Confirm the active `gh` account is **lackysingh20**. It is today; `LackyAGR` is also signed in but inactive, so every command names the owner explicitly.
- `gh repo create lackysingh20/paisaroll --private`, then push `main`.
- Local git config: `user.name "Lacky Singh"`, `user.email "<id>+lackysingh20@users.noreply.github.com"`.
- Branch protection and environments per the plan check (§7); labels (`ws:*`, `contract-change`, `blocked`); CODEOWNERS; PR template.

---

## 10. Execution: orchestrator + parallel sessions

### Phase 0: Foundation (this session, sequential, ~1–2 days)
1. **Memory notes.** Save your durable preferences: ask before assuming; git identity with no AI mentions.
2. **Initialise the repo.** `git init` at the repo root (`paisaroll/`); repo-local identity (D19); `.gitignore` and base configs.
3. **Move the business files.** Move all 11 into `docs/business/source/` **unchanged**, proven by matching sha256 checksums before and after, and add their index.
4. **Write the core docs.** `CLAUDE.md`, `README.md`, and:
   - Product: brief, **conflict log** (seeded with the ~20 conflicts found), **open questions**, PRD, journeys, screens, categories.
   - Engineering: **engine spec** (formulas, BRD partial-credit table, and test vectors from the xlsx and BRD §08), architecture and ADRs.
   - Design: research and tokens, plus the **art brief**.
   - Setup and compliance: **accounts checklist** for your teammate, **website setup** (records and `.well-known` files), compliance checklists.
5. **Scaffold the monorepo:** pnpm, Turborepo, TypeScript, eslint, prettier. Every app and package compiles and has one passing test.
6. **Contracts v0, DB schema v0 + first migration.** Contracts: zod → OpenAPI for every V1 and admin endpoint. Both are orchestrator-owned from here on.
7. **Design tokens v0** (light + dark) with contrast tests. Check the ₹ glyph in Plus Jakarta Sans.
8. **CI and session plumbing:** CI skeleton, `.claude/settings.json`, PR template, CODEOWNERS.
9. **Briefs:** workstream briefs WS1–WS10 + `STATUS.md`.
10. **Create the repo:** private repo, push, plan check, protections.
11. **Hand-off:** a paste-ready command for each session ("Read CLAUDE.md and docs/plans/workstreams/WS-x.md, then execute it"). If you prefer, I start the sessions for you.

### Workstreams (each has its own worktree/branch and **exclusive paths**)

| WS | Wave | Owns | Needs | Delivers / done when |
|---|---|---|---|---|
| **WS1 Engine** | 1 | `packages/engine`, `data/benchmarks`, `scripts/xlsx-export` | Phase 0 | All engine modules; 16 xlsx scenarios + BRD §08 + identity criteria + bridge rules + D5/D6 rules as golden tests; fast-check properties (non-negative, allocations sum, caps never exceeded, Roll never negative); parity with ≥10 paisaroll.com quiz results; 100% branch coverage on allocation/score/identity |
| **WS2 Backend platform** | 1 | `apps/api/src/core`, `apps/api/src/modules/{auth,users,consents,devices,config,privacy,entitlements,partners}` | Phase 0 | OTP (MSG91 + WhatsApp + test adapters), sessions with rotation and reuse detection, one active device, attestation verification, consents ledger, export/delete jobs, config, RevenueCat webhook (inert), partner interfaces, rate limits; Testcontainers integration tests; authz/IDOR tests |
| **WS3 Mobile foundation + design system** | 1 | `packages/design-tokens`, `packages/ui`, `apps/mobile/app/_layout*`, `apps/mobile/src/core/**`, auth routes | Phase 0 | App shell with native tabs; light/dark theming; i18n; typed API client; auth screens (single OTP field, SMS Retriever, `oneTimeCode`, referral code field, Play Install Referrer); encrypted offline outbox; Sentry/PostHog/config wiring; Storybook → **G1** |
| **WS4 Infra & CI/CD** | 1 | `infra/**`, `.github/workflows/**`, all Dockerfiles (with service owners) | Phase 0; GCP billing for apply | Terraform modules + envs (statically checked now, applied once billing exists); Compose stack; all 5 workflows; staging deploy via Actions; monitoring, alerts, budgets; IAP for admin (with WS10) |
| **WS5 Statement parser** | 1 | `apps/statement-parser/**` | Phase 0; anonymised statements | 5 bank templates + generic parser; categories, salary and bill detection (SH §11.6); password PDFs; in-memory only; contract + fixture tests |
| **WS6 Backend domain** | 2 | `apps/api/src/modules/{assessment,plan,tracker,entries,categories,goals,bills,streaks,coins,badges,themes,referrals,insights,checkins,notifications}`, `apps/api/src/jobs/**` | WS1 v1, WS2 core | Every domain endpoint built on the engine; batch sync; scheduled jobs; Expo push; referral rewards + fraud checks; contract test proving no `score` in any response |
| **WS7 Mobile: onboarding → Home** | 2 | `apps/mobile/src/features/{intro,quiz,reveal,plan,home,bridge,levelup}` + routes | WS3, WS1 | Story intro; quiz (slider + amount box); skip path; reveal + ladder; plan; Home (₹ a day, bridge placeholder → Rive); level-up → **G2** test |
| **WS8 Mobile: Spends, Goals, Insights, Rewards, You** | 2 | `apps/mobile/src/features/{spends,voice,statements,bills,goals,insights,checkin,monthlyread,rewards,referrals,settings,help,emi}` + routes | WS3, contracts | Add sheet; voice/text; statements; bills; goals; insights (money type, grade, heatmap); check-in; monthly read; coins/badges/themes/freeze; referral sharing; settings/privacy/delete; WhatsApp/call/FAQ help; EMI |
| **WS9 QA, performance & release** | 3 | `e2e/**`, `load/**`, `docs/qa/**`, store listing assets | Waves 1–2 | Maestro E2E on Android + iOS; k6 at 500 rps; accessibility audit in both themes; MASVS; store forms; **Play closed beta** for early-access users; TestFlight internal |
| **WS10 Admin console** | 2 | `apps/admin/**`, `apps/api/src/admin/**` | WS2 core, contracts | Support lookup (masked + reason-logged reveal), session revoke / OTP unlock, privacy queue, coin adjustments, referral review, config + content editors, audit log, roles; IAP header verification; tests |

**Parallel capacity:**
- Wave 1: 5 sessions.
- Wave 2: 4 sessions (WS6, WS7, WS8, WS10), while WS4 and WS5 continue.
- Wave 3: 1–2 sessions.
- The orchestrator reviews and merges PRs, owns contracts, schema and tokens, keeps `STATUS.md`, and runs integration.

**External blockers** (none of them stops coding):

| Dependency | Who it blocks | Workaround until it's ready |
|---|---|---|
| MSG91/DLT + WhatsApp | Real OTP | Test adapter |
| GCP billing | Deploys | Compose stack |
| Artist | Final bridge/character art | Placeholders |
| Statements | Parser accuracy | Synthetic fixtures |
| Play Console / Apple org | Store submission | Internal builds |

**Coordination protocol** (in every brief):
- Branch `ws<N>/<name>`. PRs into `main` need green CI and an orchestrator review; you approve merges.
- Contract, schema or token changes: issue labelled `contract-change` → orchestrator PR → workers rebase.
- Each session writes only its own `docs/plans/status/WS-x.md`. Strings live in per-feature i18n files.
- **Definition of done:**
  - Tests, typecheck and lint pass locally and in CI.
  - Docs updated; screenshots (light + dark) for UI.
  - No new dependency without an ADR.
  - Status file updated; `STATUS: DONE` with evidence.

**Phase 2 (after V1):**
- Partner products, in order: bureau score → cards → LSP loans.
- Plus switch-on + paywall.
- Hindi UI.
- AI-assisted parsing (consent + DPDP review).
- Account Aggregator; Truecaller login (Android).
- Importing web-quiz results.

---

## 11. Verification (end to end)

| Area | Checks |
|---|---|
| **Phase 0** | `pnpm install && pnpm turbo lint typecheck test` green locally and in Actions; moved business files' sha256 unchanged; `docs/README.md` links resolve; repo private (`gh repo view --json visibility`); commit author shows "Lacky Singh" with no AI trailers |
| **Engine** | Golden and property suites green; paisaroll.com parity (below); D5 attribution and D6 freeze cases covered |
| **API** | Testcontainers integration tests; OpenAPI response validation; **no-`score` leakage test**; authz/IDOR suite; OTP rate-limit + lockout tests; referral fraud tests (repeat device / repeat phone / failed attestation); admin endpoints reject requests without a valid IAP assertion |
| **Mobile** | RNTL unit tests; Storybook (G1, both themes); Maestro on Android emulator + iOS simulator (below); TalkBack/VoiceOver + 200% text audit; cold start < 2s on a mid-range Android; size budget < 30MB |
| **Infra** | `terraform validate/plan` clean in CI; staging deploy via Actions; smoke tests; rollback drill; DB restore drill; k6 at 500 rps with p95 < 300ms |
| **Security** | gitleaks / CodeQL / Trivy clean; MASVS L1 checklist; dark-patterns checklist; pen test before public launch |
| **Release** | Play internal → **Play closed beta** (early-access list) → production after the business release gates (§8). iOS: TestFlight internal from Wave 2 → App Store once the Apple org account is approved |

**Engine parity example.** Age 25, Mumbai, ₹50,000 salary, ₹23,500 essentials, health insured, no dependants, emergency fund ₹0, investments ₹0:

| Output | Value |
|---|---|
| Identity | **The Grinder** |
| Plan | Essentials ₹23,500 / Emergency ₹7,500 / Lifestyle ₹5,000 / Roll ₹2,500 / Investing ₹11,500 |
| Next milestone | ₹50,000 emergency fund → The Strategist, ~7 months |

This matches the live site and the BRD formulas (50,000 ÷ 7,500 = 6.7 → 7).

**Maestro E2E flow:** quiz (slider + amount box) → reveal → OTP (test adapter) → setup → voice/text add → offline add → sync → goal → freeze purchase → monthly read → referral share. Plus the skip path.

## 12. Timeline & business-owned dependencies

**Timeline.** No fixed date (D13).
- Phase 0: ≈ 1–2 days.
- Wave 1: ≈ 2–3 weeks. Wave 2: ≈ 3–4 weeks. Wave 3: ≈ 2 weeks.
- That's about **9–10 weeks to an Android closed beta**. It's an estimate, not a commitment, and it assumes accounts and art arrive in time. iOS ships to TestFlight alongside; its store launch follows Apple approval.

**Owned by you or the business team:**

| Owner | What's needed |
|---|---|
| **Teammate (accounts, D14)** | Apple Developer org (D-U-N-S), Play Console org, GCP organisation + billing, MSG91 + DLT (entity, header, OTP template with Android app hash), WhatsApp Business (Meta verification, INR billing), Expo/EAS org, Sentry, PostHog, RevenueCat. Exact steps in `docs/plans/accounts-checklist.md` |
| **Website (D17)** | Add the DNS records and `.well-known` files listed in `docs/infra/website-setup.md`; host privacy policy, terms and the account-deletion page |
| **Art (D15)** | Commission the 3D/Rive artist from the art brief |
| **Legal & validation** | Privacy policy and terms; grievance officer; SEBI/IRDAI positioning opinion; financial-professional sign-off on the engine; answers to `open-questions.md` |
| **Operations** | Anonymised statements from 5 banks; the early-access list for beta invites; support staffing (WhatsApp number, phone line, 9am–9pm); Hinglish copy review; 5 users for the G2 test |
