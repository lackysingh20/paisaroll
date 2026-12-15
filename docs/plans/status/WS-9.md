# WS-9 status: QA, store and release

_Branch `ws9/qa-release` · worktree `../paisaroll-ws9` · updated 2026-12-15_

## State

**Documentation part: DONE, with concerns.** Documents only: no app code, builds, emulators, network actions or store submissions. Not pushed; no PR yet (needs the owner's approval).
**M1 (Maestro), M2 (k6 and app performance), the device runs in M3 and the listings in M4: not started.** They wait on built screens, `eas.json`, testIDs, a deployed staging api, and the ADRs for Maestro and k6.

## Done

| # | Deliverable | Where | Brief item |
|---|---|---|---|
| 1 | OWASP MASVS L1 checklist: every control with status, evidence paths and gaps. 2 Met, 14 Partly, 3 Not yet, 5 N/A; §3 lists the gaps to close before the closed beta | [masvs-l1-checklist.md](../../qa/masvs-l1-checklist.md) | M3 item 11 (evidence read, not re-run) |
| 2 | Privacy data map: DM-01 to DM-33 with purpose, consent, storage, retention, processors and build state; additions A1–A7 beyond store-policies §7 | [privacy-data-map.md](../../qa/privacy-data-map.md) | M4 item 15 (input) |
| 3 | Play Data safety draft, marked DRAFT for business and legal review | [play-data-safety-draft.md](../../qa/store-listing/play-data-safety-draft.md) | M4 item 15 |
| 4 | App Store privacy labels draft, marked DRAFT for business and legal review | [app-store-privacy-labels-draft.md](../../qa/store-listing/app-store-privacy-labels-draft.md) | M4 item 15 |
| 5 | Release checklist: Play internal → closed testing → production, TestFlight → App Store; business gates G-1 to G-12 with owners; every external step marked business-run | [release-checklist.md](../../qa/release-checklist.md) | M4 items 17–18 |
| 6 | G3 accessibility audit plan: all 71 screens and 18 flows against passes A–F, both themes and landscape. A plan, not results | [accessibility-audit-plan.md](../../qa/accessibility-audit-plan.md) | M3 item 10 (plan) |
| 7 | QA file list updated | [docs/qa/README.md](../../qa/README.md) | — |
| 8 | Open questions Q21–Q26 added, each with a labelled proposal | [open-questions.md](../../business/open-questions.md) | "Ask, don't guess" |

## Left

- **M1:** Maestro ADR (runner choice), testIDs from screen owners, the flows and nightly job (WS4).
- **M2:** k6 ADR, seed script, staging resize (WS4), the 500 rps run; cold start, screen times and the 30 MB check; `device-matrix.md`.
- **M3:** G3 run on devices per the audit plan, then `accessibility-audit.md` and the owner's sign-off; re-run the MASVS checklist on a release build; no-score sweep; dark-patterns checklist §3; rollback and restore drills with WS4.
- **M4:** financial-features declaration, review notes and listing copy and screenshots in `store-listing/`; the demo account (Q21) built by WS2; the forms filled in by the owner after counsel answers Q24.

## Open questions

New: Q21 (store-review demo account), Q22 (beta testers and exit criteria), Q23 (G2 and G3 logistics, recordings in a public repo), Q24 (store privacy-form rows A1–A7), Q25 (is the closed beta the public launch), Q26 (distribution, age rating, rollout pace). Existing ones this work waits on: Q5, Q7, Q11, Q12, Q14, Q15, Q16, and store-policies §15 S1–S6.

## Concerns

- **Sign-up on `main` would be refused:** the app sends consent version `2026-12-01`, the api's live version is `1.0`, and there is no 18+ tick. WS3's consent rework covers it (release checklist E-4).
- **Doc drift** found while gathering evidence (MASVS checklist §5): security.md §5 says the database certificate isn't verified, but the code defaults to `verify-full` (M1); security.md says there is no CodeQL, but `ci.yml` runs it (M2); the iOS screenshot-blocking notes disagree (M3).
- **Naming:** the brief and the old README say `masvs-checklist.md`; the file is `masvs-l1-checklist.md`. The store drafts sit in `store-listing/`, as the brief says. The audit plan is a separate file from the planned results file.
- **Prettier doesn't cover these docs:** `.prettierignore` excludes `*.md`, so `pnpm exec prettier --check docs` passes without checking them.
- **Question numbers:** `main` already has a Q20 that this branch doesn't, so these start at Q21. Merging will conflict in the table rows after Q19 (both sides add rows); keep both.
