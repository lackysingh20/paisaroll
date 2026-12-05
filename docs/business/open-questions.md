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

## Adding a question

Add the next `Q` number. Say why it matters and give a labelled proposal. Link the conflict-log row if one exists.
