# Regulatory boundaries

> **Not legal advice.** This is an engineering and product summary of the lines PaisaRoll must not cross, drawn from the sources cited. It is **not** a legal opinion. Master plan §8 and BRD §08 require a SEBI/IRDAI positioning opinion before launch (open question Q5). Anything marked *not verified* or *not researched* must be checked with counsel or a chartered accountant (CA).

Draft 1 · 6 Dec 2026 · Owner: orchestrator. Every workstream that writes user-facing copy reads §12.

**Short names:** plan = `docs/plans/master-plan.md` · SR = `docs/engineering/stack-research-2026-12.md` · DR = `docs/design/research.md` · SH = Shugyo BRD · PR-BRD = PaisaRoll V1 BRD.

## 1. Summary

| Regulator or law | What it covers | Where PaisaRoll stands in V1 | Hard line | Status |
|---|---|---|---|---|
| SEBI: Investment Advisers Regulations 2013 | Advice on securities, **including financial planning** | Plan has an "Investing" line: an affordable amount, never a product | Never name, rank or recommend a security or fund | Legal opinion needed before launch (Q5) |
| IRDAI | Soliciting or recommending insurance | Asks whether the user has cover; generic education only | Never name an insurer or policy; never sell | Opinion needed (Q5) |
| RBI | Lending, payments, prepaid instruments, credit information | No lending, no payments, no money held. Coins are in-app only | No loans or bureau pulls in V1 (C6) | Phase 2 needs its own review |
| Online Gaming Act 2025 | Online money games | Coins, streaks and badges with no money in or out | Coins never bought, never converted to money | Design rule (plan rule 7) |
| CCPA: Dark Patterns Guidelines 2023 | Manipulative design | Coaching app with streaks, nudges and a future paywall | No false urgency, shame, forced action or hidden costs | [`dark-patterns-checklist.md`](dark-patterns-checklist.md) |
| CERT-In Directions 2022 | Incident reporting, logs | Cloud service with personal data | Report within 6 hours; logs 180 days in India | Built in (`dpdp.md` §10; `retention.md` §9) |
| TRAI: TCCCPR 2018 and DLT | Commercial SMS | OTP and account SMS through MSG91 | Registered entity, header and templates; no promotional SMS until the §8 steps are done | `accounts-checklist.md` item 10 |
| Consumer protection (other) | E-commerce rules, misleading ads | Free app; Plus later | Plain, true claims | *Not researched* |
| GST and income tax | Tax on Plus revenue, store payouts | No revenue at launch | — | *Not researched: check with CA* |
| DPDP Act 2023 / IT Act s.43A | Personal data | Covered in [`dpdp.md`](dpdp.md) | — | — |

## 2. SEBI: investment advice

**The rule.**
- The SEBI (Investment Advisers) Regulations 2013 define investment advice as advice on investing in, buying, selling or dealing in securities or investment products, and on portfolios of them. The definition expressly **includes financial planning**.
- Giving such advice for consideration needs SEBI registration as an investment adviser.
- Advice in widely available publications or broadcasts is carved out. A personalised in-app plan is not that kind of general publication (SR §5; plan §8; *exact wording to be confirmed by counsel against the current regulations*).

**Where PaisaRoll sits.**
- The plan splits the user's own salary into Essentials · Emergency · Lifestyle · Monthly Roll · Investing (PR-BRD; conflict log #3).
- The **Investing** line is an *affordability number*: how much of the salary is free to set aside. It says nothing about where to put it.
- The identity ("The Strategist" and so on) describes habits, not products.
- **Risk:** a regulator or a court could still read a personalised monthly money plan as "financial planning". So the plan, its copy and the money-identity logic need a **written legal opinion before launch** (Q5; PR-BRD §08 release gate: "regulatory review before personalised investment recommendations").

**Hard lines (V1):**
1. Never name, rank, compare or link to any security, mutual fund, scheme, platform, broker or app (product rule 6).
2. Never suggest an asset class split ("put 60% in equity"), expected returns, or "best" options.
3. Never tie the investing amount to a product, risk profile or time to "beat inflation".
4. Educational content stays generic: what an emergency fund is, what compounding means. No calls to action towards a product.
5. The disclaimer stays visible: not a bank, NBFC or SEBI-registered adviser (product rule 6; `copy-style.md` §7).
6. Partner products are Phase 2, only after 3 months of saving, clearly labelled (plan rule 9). They need a fresh legal review, and may need registration or a tie-up with a registered entity.

**Not researched:** SEBI's 2024 rules restricting regulated entities' associations with unregistered "finfluencers". They matter only if PaisaRoll later partners with SEBI-regulated firms.

## 3. IRDAI: insurance

**The rule.**
- Soliciting, recommending or arranging insurance for a fee needs IRDAI registration as an intermediary: corporate agent, broker or web aggregator (SR §5).
- SR §5 notes revised intermediary rules applying from 1 Jan 2027 (*details not verified; counsel to confirm*).

**Where PaisaRoll sits.**
- The quiz asks whether the user and family have health cover (Yes / No / Not sure) and an optional premium.
- A missing cover can cap the identity (WS1 rules; Q1, Q9).
- **Adequacy isn't assessed in V1** (Q1 proposal).

**Hard lines (V1):**
1. Never name an insurer, policy, plan or aggregator. Never show premiums from the market.
2. Never say how much cover the user "should buy" with a figure tied to a product. Generic education ("health cover protects your emergency fund") is fine.
3. No lead capture, referral links or "get a quote" buttons.
4. Phase 2 insurance offers need an IRDAI-registered partner and a separate legal review.

## 4. RBI

| Area | Rule | PaisaRoll V1 | Phase 2 |
|---|---|---|---|
| Digital lending | Lending through apps is governed by RBI's digital lending rules. SR §5 cites the consolidated NBFC Credit Facilities Directions 2025. Lending service providers must keep data in India, take explicit consent, and must not access contacts, files or media (SR §5) | **No lending.** The EMI calculator's loan button stays hidden (conflict log #19). No loan copy anywhere (`prd-v1.md` §2) | `lender_sharing` consent and `LenderAdapter` only after legal review. Play's personal-loan declaration (`store-policies.md` §9) |
| Credit information | Bureau data access is regulated. SR §5 (secondary source) says non-lenders may keep bureau data for at most 6 months | **No bureau pulls.** No PAN collected (conflict log #15) | `credit_bureau` consent per fetch (`consents.md` §4.7). Counsel confirms the access route and retention |
| Prepaid payment instruments (PPI) | Value stored and used to buy goods or services is a PPI. Closed-system instruments (issuer's own goods or services, no cash-out) are outside RBI authorisation (*not verified*) | **Coins** are earned, never bought, can't be cashed out or transferred, and buy only in-app themes and streak freezes (plan rule 7) | Any change to coins needs counsel first |
| Payments and data localisation | Payment system data must be stored in India (RBI 2018 direction; applies to payment system operators) | Not a payment system operator. Plus is billed by the stores (C5) | — |
| Account Aggregator | Consent-based financial data sharing through licensed AAs | Not used. Statements are uploaded by the user (SH §11.5) | *Not researched* |
| Recurring payments (e-mandate) | — | None. Plus renews through the stores | *Not researched* |

## 5. Online Gaming Act 2025

**The rule (summary, DR; PRS).**
- The Promotion and Regulation of Online Gaming Act, 2025 bans online money games: games where users pay or deposit money expecting winnings.
- It also bans advertising and facilitating them.

**Where PaisaRoll sits.**
- Coins, streaks, badges and themes reward a habit. No money goes in. Nothing of money value comes out.
- That keeps PaisaRoll outside "online money game" (*counsel to confirm as part of Q5*).

**Hard lines:**
1. Coins can **never** be bought with money, directly or indirectly. That includes bundles, "Plus gives 500 coins" and paying to restore a streak (plan rule 7; D6: freezes cost coins only).
2. Coins can **never** convert to money, vouchers, cashback, discounts on paid products, or anything usable outside the app.
3. Coins are never linked to loans or credit (plan rule 7).
4. No chance-based rewards: no spins, scratch cards, mystery boxes or random coin drops.
5. No leaderboards or competitions against other users (product rule 5).
6. Copy never uses betting words: "bet", "jackpot", "win cash", "odds".
   - "The High Roller" identity name was flagged as gambling slang (conflict log #17). D11 keeps it, tested with 5 users at gate G2. Names live in config.
7. Coins carry no expiry pressure copy (`dark-patterns-checklist.md`).

## 6. CCPA: dark patterns and consumer protection

- The Central Consumer Protection Authority's **Guidelines for Prevention and Regulation of Dark Patterns, 2023** list 13 specified dark patterns. They apply to platforms offering goods or services in India (DR; barandbench).
- SR §5 notes a June 2025 CCPA advisory asking platforms to self-audit for dark patterns (*details not verified*).
- PaisaRoll's controls are in [`dark-patterns-checklist.md`](dark-patterns-checklist.md), used on every UI PR.

**Not researched:**
- The **CCPA Guidelines on Misleading Advertisements and Endorsements, 2022**, which matter for store listings, ads and influencer campaigns.
- Whether the **Consumer Protection (E-Commerce) Rules, 2020** apply to a free app with a store-billed subscription. If they do, they bring grievance-officer and disclosure duties that overlap with DPDP's.

Check both with counsel before any marketing campaign or before Plus is switched on.

## 7. CERT-In Directions (28 Apr 2022)

| Duty | Our control | Status |
|---|---|---|
| Report listed cyber incidents to CERT-In **within 6 hours** of noticing them | Incident runbook step (`dpdp.md` §10; `docs/engineering/runbooks/incident-response.md`) | Reporting address: *verify on cert-in.org.in before launch* |
| Keep ICT system logs for **180 days, in India** | 400-day log bucket in `asia-south1` (`retention.md` §9) | Admin Activity logs are in India only with an organisation (Q12) |
| Sync system clocks to NIC or NPL time servers, or to servers traceable to them | Cloud Run and Cloud SQL use Google's time service | *Not verified:* whether Google's time source satisfies this. Counsel or CERT-In FAQ |
| Name a point of contact for CERT-In | Proposed: the security contact mailbox (`accounts-checklist.md` item 2) | *Not verified:* whether this applies to us and how to register |

## 8. TRAI: commercial SMS and DLT

**The rule.**
- The Telecom Commercial Communications Customer Preference Regulations, 2018 (TCCCPR) require every business sender to register on a telecom operator's DLT platform. That covers the business entity, the sender **header**, and every **message template** (SR §5).
- Rules in force (SR §5):

| Rule | Detail |
|---|---|
| Template variables | Each variable is type-tagged (TRAI direction of 18 Nov 2025) |
| Fixed text | At least 30% of the template is fixed (plan §8; *no primary source found*) |
| Inactive templates | Templates unused for 90 days are deactivated (plan §8; *no primary source found*) |
| Links and call-back numbers | Must be whitelisted (since 1 Oct 2024) |
| Third Amendment (18 Sep 2026) | Faster suspension of misbehaving senders (6-hour action; *details per SR, not verified*) |

**PaisaRoll V1.**
- **Only** OTP and account messages are sent. Account messages rest on the required `account_updates` consent; the login code rests on the user's own request (s.7(a), proposed: `dpdp.md` D9) (`consents.md` §2; `notifications.md` G7).
- The OTP template is in `auth-sessions.md` §2.6. It has no links.
- The deletion confirmation (N05) needs its own template.
- **Category:** OTPs from non-banks are usually registered as "service implicit" (vendor guidance, *not verified*; MSG91 confirms at registration).
- **Marketing consent is collected from V1, but nothing promotional is sent yet.** The optional tick (owner, 2026-12-07; `consents.md` §4.6) only records consent. Before any promotional SMS or WhatsApp:
  - promotional or service-explicit templates;
  - the DLT consent framework;
  - preference scrubbing;
  - a legal check.

**WhatsApp.**
- Meta's own template categories and rules apply (authentication, utility, marketing).
- Meta's rules, not TRAI's DLT, govern WhatsApp (*not verified* for every case; `accounts-checklist.md` item 11).

## 9. Consumer protection: other duties

| Topic | Status |
|---|---|
| Consumer Protection (E-Commerce) Rules, 2020: applicability | *Not researched: check with counsel* |
| Misleading advertisements and endorsements (CCPA 2022) | *Not researched* |
| Legal Metrology (Packaged Commodities) price display | Not applicable to digital services (*not verified*) |
| Subscription cancellation and auto-renew disclosures | Stores handle billing; our paywall copy follows `dark-patterns-checklist.md` §3. Indian rules on auto-renewal disclosure: *not researched* |

## 10. GST and income tax

All *not researched: check with a CA* before Plus is switched on or any revenue is earned:
- GST registration for the company, and whether app-store sales of Plus in India make us or the store liable for GST.
- Tax deduction at source on store payouts, and the treatment of foreign store entities.
- Whether coins, given free, have any GST effect. Likely none, since nothing is paid.
- Invoicing and record-keeping periods for revenue records. These set how long payment records are kept (`retention.md` §3.1, `entitlements`).

## 11. IT Act and SPDI Rules (until DPDP's core date)

- Until 13 May 2027, s.43A of the IT Act and the SPDI Rules 2011 likely still apply. That is the majority view; one alert disagrees (`dpdp.md` §3).
- Financial information is "sensitive personal data" under those rules. They expect "reasonable security practices"; IS/ISO/IEC 27001 is named as one example (*not verified*).
- `docs/engineering/security.md` controls (MASVS L1, encryption, access control, audit) are the evidence. Counsel to confirm whether a certification is expected.

## 12. Copy do and don't, by regulator

| Regulator | Do | Don't |
|---|---|---|
| SEBI | "You could set aside ₹11,500 a month." · "An emergency fund is money kept aside for surprises." · "Investing: the amount left after your essentials, safety net and fun" | "Invest ₹11,500 in an index fund." · "Top 5 SIPs." · "Get 12% returns." · "Beat inflation with equity." · Any fund, stock, platform or app name |
| IRDAI | "Health cover protects your savings from hospital bills." · "Do you have health cover? Yes / No / Not sure" | "Buy ₹10 lakh cover from <insurer>." · "Compare policies." · "Get a quote." · Any insurer or policy name |
| RBI | "PaisaRoll doesn't hold or move your money." · "EMI calculator: see how a loan EMI fits your plan" (no loan button in V1) | "Get a loan." · "Check your credit score." · "Instant cash." · "Pre-approved." · "Your coins wallet" |
| Online Gaming Act | "Earn coins by logging every day." · "Use 50 coins for a streak freeze." | "Buy coins." · "Win cash." · "Spin to win." · "Jackpot." · "Coins worth ₹…" · "Redeem coins for vouchers" |
| CCPA | "Your streak is on day 12." · "Want a 9pm nudge?" with equal "Not now" | "Only 2 hours left!" (fake) · "Don't lose everything." · "No, I don't want to save money" · Pre-ticked boxes |
| TRAI / DLT | OTP: "{code} is your PaisaRoll code. Valid 5 minutes. Never share it." | Links in OTP SMS · Promotional content in a service template · Unregistered variables |
| All | Disclaimer: "PaisaRoll is not a bank, NBFC, insurer or SEBI-registered investment adviser." | Comparisons with other users · Shame · Unverifiable claims ("India's #1") |

## 13. Open questions for counsel or CA

| # | Question | Blocks |
|---|---|---|
| R1 | Does the personalised monthly plan, including the Investing line and identity, count as "financial planning" under the SEBI IA Regulations? What wording keeps it outside? | Launch (Q5) |
| R2 | IRDAI: is asking about cover, and capping the identity when it's missing, acceptable education? What changes from 1 Jan 2027? | Launch (Q5) |
| R3 | Are coins outside PPI rules and outside the Online Gaming Act as designed (§4, §5)? | Launch |
| R4 | Do the E-Commerce Rules 2020 or the misleading-ads guidelines apply to PaisaRoll? | Plus, marketing |
| R5 | CERT-In: clock-sync and point-of-contact duties for a cloud-hosted app | Launch |
| R6 | GST and tax treatment of store-billed Plus | Plus |
| R7 | Play's Financial features answer: "financial advice" or not (`store-policies.md` §9) | Store submission |

## 14. Sources

- plan §2.3, §3 rules 1–9, §8, C5, C6, D6, D11; PR-BRD §08 (release gates); conflict log #3, #7, #15, #17, #19.
- SR §5 (SEBI IA, IRDAI, RBI digital lending, bureau retention, TRAI DLT dates, CERT-In, DPDP).
- DR (CCPA 13 patterns via barandbench; Online Gaming Act via PRS).
- `dpdp.md` §3 (SPDI transition), §10 (breach runbook); `consents.md`; `retention.md`; `store-policies.md`; `docs/engineering/auth-sessions.md` §2.6; `docs/product/notifications.md` G7, N05; `docs/product/copy-style.md` (disclaimers).
- Primary texts to read with counsel: SEBI (Investment Advisers) Regulations 2013 (as amended); CCPA Guidelines for Prevention and Regulation of Dark Patterns 2023; CERT-In Directions under s.70B(6) of the IT Act, 28 Apr 2022; TRAI TCCCPR 2018 and its amendments; Promotion and Regulation of Online Gaming Act 2025; RBI PPI Master Direction.
