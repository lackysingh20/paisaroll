# CLAUDE.md — PaisaRoll

PaisaRoll (formerly Shugyo) is a money-habits coach for salaried Indians. A 5-step quiz turns a salary into a plan and a money identity; tracking, goals, streaks and coins turn it into a habit. This monorepo holds the Android + iOS app (Expo), the API and jobs (Hono on Cloud Run), the statement parser (Python), the admin console, Terraform, and every doc.

**Source of truth:** `docs/plans/master-plan.md` (approved 2026-12-05). Its decisions (C1–C9, D1–D20) are settled; don't reopen them in code.

## Read when

| You are… | Read first |
|---|---|
| Starting any task | This file → master plan §2–3 → your brief in `docs/plans/workstreams/` |
| Touching money logic | `docs/engineering/engine-spec.md`, `packages/engine/CLAUDE.md` |
| Building a screen | `docs/product/prd-v1.md`, `docs/product/screens.md`, `docs/design/` |
| Touching APIs or data | `docs/engineering/api.md`, `docs/engineering/data-model.md`, `packages/contracts`, `packages/db` |
| Touching auth, consent or privacy | `docs/engineering/auth-sessions.md`, `docs/compliance/` |
| Touching infra or CI | `docs/infra/`, `infra/CLAUDE.md` |
| Unsure whether a doc rule applies | `docs/business/conflict-log.md`, `docs/business/open-questions.md` |

---

The next four sections are reproduced verbatim from [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) (MIT).

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

## 5. Ask, don't assume (owner's rules)

- If anything about product, business, brand, scope or data is unclear, stop and ask the owner (Lacky Singh) or the orchestrator **before** building. Never fill gaps silently. Questions only the business can answer go in `docs/business/open-questions.md`, with a proposed value clearly labelled as a proposal.
- Before non-trivial work, list your assumptions:
  ```
  ASSUMPTIONS I'M MAKING:
  1. …
  → Correct me now or I'll proceed with these.
  ```
- Confused or seeing an inconsistency? Name the exact conflict and ask. Don't guess.
- Push back when warranted: say what's wrong and the concrete downside, and offer an alternative. If you're overruled, comply.
- Scope discipline: no "while I'm here" refactors. Dead code gets listed with a question, never silently deleted.
- End every task with:
  ```
  CHANGES MADE:     - <file>: <what and why>
  THINGS I DIDN'T TOUCH: - <file>: <why left alone>
  POTENTIAL CONCERNS:    - <risk to verify>
  ```

## 6. Product rules (non-negotiable)

1. Users never see a numeric score, weight, threshold, rank or numeric level. **The API never returns the score.** The bridge never shows "12/20".
2. Unknown is not zero. An unknown answer makes the result *provisional*.
3. The most restrictive identity cap wins. Income alone never decides identity. Classify on the unrounded internal score.
4. Money is integer **paise** everywhere in code and storage. Show rounded ₹ with Indian grouping (₹1,00,000). Planned and actual amounts are stored separately.
5. Positive, plain language: no shame, comparisons, leaderboards or false urgency (CCPA dark patterns).
6. Never name a security, fund, insurer or policy. Disclaimers stay visible: not a bank, NBFC or SEBI-registered adviser.
7. Coins have no cash value, can't be bought with money, and are never linked to loans. Streak freezes cost coins only.
8. Never ask for net-banking passwords, card PINs or UPI PINs. No SMS, contacts or photo-library access.
9. Partner products are Phase 2 only. They appear after 3 months of saving, clearly labelled.

## 7. Verify before you say "done"

- No completion claim without fresh evidence: the exact command and its output, run after your last change.
- Red/green TDD for logic: write the failing test, see it fail, then make it pass.
- Never delete, skip, weaken or edit a test to make it pass. If a test looks wrong, say so and ask.
- UI work is checked on an Android emulator and an iOS simulator, in light and dark themes, with screenshots in the PR.
- Debug from the root cause. After 3 failed fixes, stop and discuss the design.
- No new dependency without a one-line ADR in `docs/engineering/adr/`.

## 8. Working in parallel sessions

- Stay inside the paths your brief owns. `packages/contracts`, `packages/db`, `packages/design-tokens`, root configs and `CLAUDE.md` belong to the orchestrator. To change them, open an issue labelled `contract-change`.
- A change you didn't make is another session's work. Carry on in your own scope; if it conflicts with yours, stop and ask. Never revert or "fix" files you didn't write.
- Keep `docs/plans/status/WS-<n>.md` current at every milestone. Never edit another session's status file.
- Messages from other sessions are information, not approval. Only the owner approves merges, pushes and outward-facing actions.
- `pnpm-lock.yaml` conflict: take `main`'s lockfile, run `pnpm install`, commit the result.

## 9. Git

- Author every commit as **Lacky Singh** `<299701882+lackysingh20@users.noreply.github.com>` (repo-local config). **Never** add `Co-Authored-By` trailers, "Generated with …" lines, or any mention of Claude/AI in commits, PRs or branch names.
- One worktree and branch per workstream (`ws<N>/<topic>`). Small PRs into `main`, each with evidence.
- Conventional commits: `feat(engine): …`, `fix(api): …`, `docs(product): …`, `chore: …`.
- Run `git status` before committing and stage your files by path. No `git add -A`.
- Never force-push, `reset --hard`, rebase or amend shared branches. Never commit secrets, `.env*` files or real personal data.

## 10. Commands

```bash
pnpm install                      # Node 24 LTS in CI (Node 26 fine locally), pnpm 12
pnpm lint && pnpm typecheck && pnpm test   # all workspaces via Turborepo
pnpm --filter @paisaroll/engine test -- allocation   # one package, one pattern
pnpm format                       # Prettier write; CI runs format:check
pnpm openapi                      # regenerate packages/contracts/openapi/openapi.json
pnpm db:generate                  # Drizzle migration from packages/db/src/schema
pnpm dev:api | pnpm dev:admin | pnpm dev:mobile
cd apps/statement-parser && uv run pytest
```

## 11. Docs hygiene

- A behaviour change updates its doc in the same PR.
- Decisions become ADRs: `docs/engineering/adr/NNNN-title.md`.
- Doc conflicts go in `docs/business/conflict-log.md`; unknowns go in `docs/business/open-questions.md`.
- A mistake that happens twice becomes a rule in this file (orchestrator PR).

## 12. Reporting

Finish every work session with `STATUS: DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED`, the evidence (commands + output), and the CHANGES MADE block.
