# Workstream protocol

Every workstream session follows this page and its own brief (`WS-<n>.md`). The root `CLAUDE.md` always applies.

## Start

1. Read `CLAUDE.md`, then master plan §2–3 (`docs/plans/master-plan.md`), then your brief.
2. Work in your own git worktree on branch `ws<N>/<topic>`, cut from `main`.
   - If your tool can create a worktree for you, use it.
   - Otherwise run `git worktree add ../paisaroll-ws<N> -b ws<N>/<topic> main` and work in that folder. Then run `pnpm install` there; pnpm's shared store makes it fast.
   - If you have to work in the main checkout itself (`/Users/lackysingh/Documents/Personal/paisaroll`):
     - Touch only your owned paths.
     - Don't commit or switch branches.
     - Don't run `pnpm install`; ask the orchestrator to.
3. Before non-trivial work, post the `ASSUMPTIONS I'M MAKING` block (CLAUDE.md §5).
4. Questions about product, business, brand, scope or data go to the owner, Lacky Singh. Don't guess.

## Ownership

- You may read anything. You write only inside the paths your brief owns.
- The orchestrator owns:
  - `packages/contracts`, `packages/db` and `packages/design-tokens`
  - root configs and every `CLAUDE.md`
  - `docs/business/`
  - `docs/plans/`, except your own status file

  To change any of these, raise a `contract-change` request: a GitHub issue once the repo is pushed, and until then the "Requests" section of your status file.
- The orchestrator is still writing the docs under `docs/product`, `docs/design`, `docs/engineering`, `docs/infra` and `docs/compliance`. Read them once they reach `main` (`git merge main`). Don't create or edit any of them unless your brief gives you that file.
- A change you didn't make is another session's work. Carry on within your own scope. If it conflicts with yours, stop and ask. Never revert it or "fix" it.

## Dependencies, decisions and unknowns

- Libraries named in master plan §6 are pre-approved. Anything else needs a one-line ADR before you add it.
- ADR files are `docs/engineering/adr/NNNN-title.md`. Each workstream has its own number range so parallel sessions never pick the same number:

  | Who | ADR numbers |
  |---|---|
  | Orchestrator | 0001–0099 |
  | Workstream N | N×100 to N×100+99 (WS1 0100–0199 … WS10 1000–1099) |

- For unknowns only the business can answer:
  1. List them under "Open questions" in your status file. The orchestrator moves them into `docs/business/open-questions.md`.
  2. Meanwhile, build them as config with a clearly labelled `PROPOSED` value.

## Status and reporting

- Create `docs/plans/status/WS-<N>.md` at your first milestone and keep it current. Never edit another session's status file.
- Use these sections: Milestone · Done (with evidence) · Next · Blocked · Open questions · Requests.
- End each milestone with three things:
  - `STATUS: DONE | DONE_WITH_CONCERNS | NEEDS_CONTEXT | BLOCKED`
  - the evidence: exact commands and their output, run after your last change
  - the `CHANGES MADE` block from `CLAUDE.md` §5

## Git

- **Commits:**
  - Author is Lacky Singh; the repo-local config already sets this.
  - Use conventional commits and stage files by path. No `git add -A`.
  - No mention of Claude or AI and no `Co-Authored-By` trailers, anywhere. That includes the filename `CLAUDE.md` in commit messages, branch names and PR titles; call it "contributor rules".
- Make small, reviewable commits on your own branch.
- Don't merge into `main`, push or open PRs unless the owner asks. The orchestrator reviews your branch and the owner approves merges.
- To pick up new work from `main` (contracts, docs, configs), run `git merge main` on your branch. Never rebase or force-push.
- If `pnpm-lock.yaml` conflicts, take `main`'s lockfile, run `pnpm install` and commit the result.

## Definition of done

- Tests, typecheck and lint pass for everything you own.
- Docs you own are updated.
- No dependency was added without approval.
- Your status file is current.
- You've reported `STATUS: DONE` with evidence.
