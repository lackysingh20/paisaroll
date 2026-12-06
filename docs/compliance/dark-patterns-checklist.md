# Dark-patterns checklist (CCPA 2023)

> **Not legal advice.** This turns the Central Consumer Protection Authority's 13 specified dark patterns into a review checklist. The definitions below are paraphrased; the legal text is Annexure 1 of the **Guidelines for Prevention and Regulation of Dark Patterns, 2023**. Counsel reviews this list with the rest of Q5.

Draft 1 · 6 Dec 2026 · Owner: orchestrator. Used by every UI PR (WS3, WS7, WS8, WS10), every copy change and every notification change (WS6).

**Short names:** plan = `docs/plans/master-plan.md` · SH = Shugyo BRD. Related rules: product rule 5 (no shame, comparisons, leaderboards or false urgency), `docs/product/copy-style.md` §6 (banned patterns), `docs/product/notifications.md` (G1–G13).

## 1. How to use it

1. Every PR that changes a screen, copy, a notification or a flow pastes §4 into its description and ticks each line. "N/A" needs a reason.
2. The reviewer checks the PR against §2 for the patterns it touches and against §3 for the surface it changes.
3. Anything unsure goes to the orchestrator before merge. Don't ship and fix later.
4. Screenshots in the PR (CLAUDE.md §7) must show the choice screens in full, with both buttons visible.

## 2. The 13 patterns

Each row: what the pattern is (paraphrased), how to check, and what it would look like in PaisaRoll (✗) next to what we do (✓).

### 2.1 False urgency

**What it is:** falsely stating or implying scarcity or time pressure to push an action.
**Check:** every time limit or quantity shown is real, and it comes from data, not copy.

| ✗ | ✓ |
|---|---|
| "Only 2 hours left to save your streak!" | Daily reminder: "Log today's spends to keep your streak going." (`notifications.md` N12) |
| Countdown timer on a streak-freeze sheet | Freeze intro: "A streak freeze costs 50 coins and covers one missed day." No countdown (I04) |
| "Plus price goes up tonight" (untrue) | A real coin expiry date, stated once: "{n} coins expire on {date}." (N17) |

### 2.2 Basket sneaking

**What it is:** adding items, services, donations or charges at checkout without the user's consent.
**Check:** nothing is added to a purchase or a coin spend that the user didn't pick.

| ✗ | ✓ |
|---|---|
| Spending coins on a theme also buys a freeze | Each coin spend is one item, confirmed on its own sheet |
| A future Plus checkout pre-adds a "support us" tip | Plus checkout is the store's own sheet with one product (`store-policies.md` §6) |

### 2.3 Confirm shaming

**What it is:** using guilt, fear, ridicule or shame to steer a choice.
**Check:** the "no" option is neutral words, and no copy blames or mocks the user.

| ✗ | ✓ |
|---|---|
| "No thanks, I don't care about my money" | "Not now" |
| "Are you sure? You'll lose everything you've built" on deletion | "Your data will be erased by {date}. Coins are forfeited because they have no cash value." Then **Delete my account** / **Keep my account** |
| Streak break: "You broke your streak" | "New day, fresh start. Log one spend to begin a new streak." (I03; no push about a broken streak) |

### 2.4 Forced action

**What it is:** making the user do something unrelated, buy something, share data or sign up for something else, to get what they came for.
**Check:** the core features work without optional consents, referrals, reviews or notifications.

| ✗ | ✓ |
|---|---|
| "Invite 3 friends to unlock goals" | All features free while Plus is off; referrals are optional (plan §2.3) |
| Analytics consent required to continue | Analytics optional; "Not now" records nothing and never returns (`consents.md` §4.3) |
| Notification permission asked at launch, blocking the app | Asked in context after the first spend, after a pre-prompt (`consents.md` §4.2) |

### 2.5 Subscription trap

**What it is:** making cancellation impossible or long-winded, hiding the cancel option, forcing payment details for a "free" trial, or unclear cancellation instructions.
**Check:** cancelling is as easy as subscribing, and a free trial needs no payment detail beyond the store's own flow.

| ✗ | ✓ (when Plus is switched on) |
|---|---|
| Cancel only by emailing support | "Manage subscription" opens the store's subscription page in one tap from You |
| Deleting the account while still being billed | P-Delete tells the user to cancel in the store first and links to it (`store-policies.md` §5) |

### 2.6 Interface interference

**What it is:** design that highlights some information and hides or obscures other relevant information, steering the user away from what they intended.
**Check:** choice buttons have equal size, weight and contrast. Important facts aren't greyed out, tiny or below the fold.

| ✗ | ✓ |
|---|---|
| "Allow" as a big filled button, "Not now" as faint text | Equal-prominence buttons on every consent and permission pre-prompt (`consents.md` §1 rule 4; design-token test) |
| Disclaimer in light grey 10 pt | Disclaimers at body size and contrast (`copy-style.md` §7; WCAG 2.2 AA) |
| "Delete my account" hidden three menus deep | You → Privacy & consents → Delete my account |

### 2.7 Bait and switch

**What it is:** advertising one outcome and delivering another.
**Check:** what a button, card or notification promises is what happens.

| ✗ | ✓ |
|---|---|
| "Free" in the listing, then statement upload behind Plus | Free while Plus is off, and the listing says so plainly (conflict log #9–10) |
| A push "You earned 100 coins!" that opens a Plus paywall | N19 opens the coin history it talks about |

### 2.8 Drip pricing

**What it is:** hiding parts of the price until late, showing a lower price than the real one, or charging extra after purchase.
**Check:** the full price, period and renewal show before the user taps buy.

| ✗ | ✓ (when Plus is switched on) |
|---|---|
| "₹99" without "/month, renews automatically" | "₹99 a month or ₹599 a year. Renews automatically until you cancel in {store}." |
| "Save 50%" on the yearly plan | "Save 49%": ₹599 vs 12 × ₹99 = ₹1,188 is a 49.6% saving. Round **down**, never up |

### 2.9 Disguised advertisement

**What it is:** ads made to look like other content, such as user content, news or advice.
**Check:** V1 has no ads or partner content. Phase 2 partner products appear only after 3 months of saving, labelled as partner offers (plan rule 9).

| ✗ | ✓ |
|---|---|
| An "insight" card recommending a named fund | Insights talk about the user's own numbers only. No products named (product rule 6) |
| A referral bonus disguised as a "tip" | Referral invite clearly labelled, shown once after a peak moment (I09) |

### 2.10 Nagging

**What it is:** repeated requests, prompts or interruptions unrelated to what the user wants to do.
**Check:** each prompt has a frequency cap and a stop rule, written in the spec.

| ✗ | ✓ |
|---|---|
| Reminder push every hour until the user logs | At most 2 non-transactional pushes a day; quiet hours 10 pm–8 am (plan §4; `notifications.md` G3–G4) |
| Asking for notifications on every app open | Asked once at the first spend; offered once more after the first weekly check-in, then never (`prd-v1.md` §6) |
| Referral sheet after every save | Referral invite once, after the first level-up or monthly read (I09) |
| Unopened reminders keep coming forever | Backoff after 5 unopened; stop after 21 days without an app open (G11, Proposed) |

### 2.11 Trick question

**What it is:** confusing or ambiguous wording, such as double negatives, that misleads the user's answer.
**Check:** each choice reads as one plain positive statement. Ticks mean "yes".

| ✗ | ✓ |
|---|---|
| "Untick if you don't want to not receive reminders" | "Want a 9pm nudge?" **Turn on reminders** / **Not now** |
| A toggle whose "off" state means "share" | Every toggle: on = allowed, off = not allowed, labelled |

### 2.12 SaaS billing

**What it is:** recurring charges in a software-as-a-service model, for example moving a free trial into a paid plan silently, or billing for unused features.
**Check:** no automatic move from free to paid without a clear choice and a notice before the first charge.

| ✗ | ✓ (when Plus is switched on) |
|---|---|
| Trial converts with no reminder | Trial terms shown before start; the store sends its renewal notices; our copy says when the first charge happens |
| Plus features stay billed after a downgrade | Entitlement follows RevenueCat's state (`data-model.md` `entitlements`) |

### 2.13 Rogue malware

**What it is:** ransomware or scareware that misleads users into paying or installing something, for example a fake virus warning.
**Check:** the app never shows fake system alerts, and links only to the stores or our domain.

| ✗ | ✓ |
|---|---|
| "Your phone is at risk! Install our security update" | Root/jailbreak signal is a calm warning only, with no download (`security.md` §7) |
| Links to unofficial APKs | Store listings and `paisaroll.com` only |

## 3. Surface checklists

**Streak and streak-freeze prompts**
- [ ] No countdowns, timers or "last chance" copy (I04).
- [ ] The freeze price is stated in coins. There's no money option, ever (plan rule 7; D6).
- [ ] An auto-applied freeze is told after the fact, calmly (N13).
- [ ] At most 2 freezes held; no repair purchase (D6).

**Streak break**
- [ ] No push about a broken streak (`notifications.md` §2.4).
- [ ] The fresh-start card celebrates starting again; no "lost", "broke", "failed" (copy-style banned list).
- [ ] The best streak stays visible as a personal record, never compared with others.

**Referral prompts**
- [ ] Shown only after a peak moment, once (I09). Also reachable from P-Rewards and P-You.
- [ ] No friend names or numbers shown; invites counted, never ranked (journeys J9).
- [ ] No reward promised that the rules may refuse without saying when ("when a friend finishes setting up", "up to 5 a month").

**Notification nudges**
- [ ] Quiet hours, daily cap and backoff applied by the dispatcher, not by each feature (`notifications.md` §4).
- [ ] No balance, salary or amounts in push text (plan §4; `copy-style.md`).
- [ ] Every class can be switched off in You → Reminders.

**Consent screens and permission pre-prompts**
- [ ] Nothing pre-ticked; optional items default to off (`consents.md` §1).
- [ ] "Allow" and "Not now" equal in size, weight and contrast.
- [ ] "Not now" doesn't return on the next open.
- [ ] Notice text visible before the ticks, not behind a link only (`consents.md` §4.1).

**Plus paywall (built, off at launch)**
- [ ] Full price, period, renewal and cancel route shown before the buy button (§2.5, §2.8, §2.12).
- [ ] Savings rounded down ("Save 49%").
- [ ] A close button the same size as other controls, top corner, visible from first render.
- [ ] No fake discounts, strike-through prices that never applied, or "limited time" unless the offer really ends, with its date shown.
- [ ] Coins never offered as a purchase or bundled with Plus (`regulatory-boundaries.md` §5).

**Account deletion**
- [ ] At most 3 steps after You → Privacy & consents: explain → OTP → confirm (`prd-v1.md` §10.7).
- [ ] Neutral copy; no guilt, no "are you really sure" loops.
- [ ] What's kept and why is stated once, plainly (`retention.md` §7).
- [ ] The web route works the same way (W-01).

**Data export**
- [ ] No extra steps beyond the fresh OTP; no survey before the download.

## 4. PR checklist (copy into the PR description)

```
Dark patterns (docs/compliance/dark-patterns-checklist.md)
- [ ] No false urgency: every timer, limit or scarcity claim is real (2.1)
- [ ] Nothing added to a purchase or coin spend without the user picking it (2.2)
- [ ] "No" options are neutral; no guilt or shame copy (2.3)
- [ ] Core features don't depend on optional consents, referrals or permissions (2.4)
- [ ] Cancelling or deleting is as easy as starting (2.5)
- [ ] Choice buttons have equal prominence; key facts aren't hidden (2.6)
- [ ] The result matches what the button, card or push promised (2.7)
- [ ] Full price, period and renewal shown up front; savings rounded down (2.8)
- [ ] No ads or product names disguised as content (2.9)
- [ ] Each prompt has a cap and a stop rule; quiet hours and the 2-a-day cap respected (2.10)
- [ ] Plain positive wording; no double negatives (2.11)
- [ ] No silent free-to-paid moves (2.12)
- [ ] No fake system alerts or off-store downloads (2.13)
- [ ] Surface checklist in §3 done for: <surface or N/A with reason>
- [ ] Screenshots show both choices in light and dark themes
```

## 5. Sources

- CCPA, Guidelines for Prevention and Regulation of Dark Patterns, 2023 (notified 30 Nov 2023), Annexure 1: the 13 specified patterns. Summary via barandbench, as cited in `docs/design/research.md`.
- `docs/engineering/stack-research-2026-12.md` §5: June 2025 CCPA advisory on self-audits (*details not verified*).
- plan §2.3, §3 rules 5 and 7, §4 (push rules), §5.1 item 9, §5.7, D6, C5; conflict log #9–10, #14.
- `docs/product/copy-style.md` §1, §6 and disclaimers; `docs/product/notifications.md` G3, G4, G11, I03, I04, I09, N12, N13, N17, N19; `docs/product/prd-v1.md` §6, §10.7; `docs/product/journeys.md` J9.
- `consents.md` §1, §4; `retention.md` §7; `store-policies.md` §5–6; `regulatory-boundaries.md` §5.
