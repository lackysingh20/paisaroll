# Overnight builder, 2026-12-22/23

Builder session for the owner's overnight queue. The integrator merges these branches into `ws9/batch-8`.

Base until `origin/ws9/batch-8` exists: `origin/design/direction-ac` (676a7cb).

## Branches

| # | Branch | Head | Base | STATUS |
|---|---|---|---|---|
| 1 | `docs/owner-decisions-1223` | b637a96 | `design/direction-ac` 676a7cb | DONE |

## What was built

### 1. Owner decisions recorded (`docs/owner-decisions-1223`)

- `docs/business/conflict-log.md`: row 105 (bridge copy, artist brief, interaction-pass items 11–30), owner, 2026-12-23, Decided.
- `docs/design/direction-ac.md` §5: marked Decided; the table's columns now read Before / Decided.
- `docs/design/art-direction.md` §1: banner for the cut-down brief; A1–A4 and A10 struck out; A9 keeps backgrounds only (its character poses came from A1); A11–A12 pointed at the coin and badge tiles drawn in code (direction-ac §3.6–3.7); A13 kept. §15: items 1, 2, 5 and 7 closed; item 6 decided.
- `docs/design/interaction-pass.md` §5: one note listing approved and not-approved ranks.

## PROPOSED choices

- art-direction §1: A11 (coin glyph) and A12 (badge medallions) were not named by the owner. I recorded them as covered by direction-ac's in-code coin and badge tiles (conflict-log 104), not as commissioned art. Correct me if they should stay in the brief.

## Gate evidence

Item 1 (docs only):

```
$ pnpm format:check
All matched files use Prettier code style!
```

## T-items handled

None yet.

## Owner questions (not built; my recommendation in brackets)

- No-quiz rings: empty, or 8 filled pieces. [Empty rings with the "take the quiz" line: unknown is not zero, and filled pieces would show a level the user hasn't earned.]
- The locked badge tile colour (grey needs a new token). [Use the existing muted `ink` at low opacity; no new token.]
- The badge "New" tag. [Keep it, as a text tag only, cleared on first view; no dot or count.]
- Short-first-month wording on the monthly read. [Say how many days it covers in words, e.g. "Your first 12 days", without comparison.]
- An unannounced milestone when a queued deposit syncs within 5 minutes. [Show the in-app celebration the next time the goal is opened; no notification (CL 95).]
- A 7-day allowance for deposits that cross salary day. [Count a deposit in the cycle of its recorded time, not its sync time, for up to 7 days.]
