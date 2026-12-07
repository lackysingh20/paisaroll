# WS9: QA, performance and release

| Wave | Branch | Status file | ADR range |
|---|---|---|---|
| 3 | `ws9/qa-release` | `docs/plans/status/WS-9.md` | 0900–0999 |

## Goal

Prove V1 is ready, then ship it: Maestro end-to-end flows on Android and iOS, a k6 load test at 500 requests a second, the accessibility audit (gate G3), the OWASP MASVS L1 checklist, store forms and listings, and the release path: Play closed beta for the early-access list (D16) and TestFlight internal, then the stores once the business release gates pass.

## Start

1. Branch from the new `main`: `git switch -c ws9/qa-release main`. Never use or merge the old `ws1`–`ws5` branches.
2. Start when the orchestrator says waves 1 and 2 have landed. M1 can start earlier against the local Compose stack once WS7 and WS8 have merged their first flows.

## Read first

1. Rules: `CLAUDE.md`, `docs/plans/workstreams/README.md`, `docs/qa/README.md`.
2. Master plan §8 (security, store rules, release gates), §10 (WS9 row), §11 (verification), §12.
3. `docs/engineering/testing.md` (all of it, especially §2.4, §2.5, §5–§6); `security.md` §7, §9, §11; `observability.md` §3.1 (SLOs); `architecture.md` §7–§8.
4. `docs/design/accessibility.md` §14–§15; `motion-haptics.md` §12.
5. `docs/compliance/store-policies.md` (all of it), `dark-patterns-checklist.md`, `dpdp.md`.
6. `docs/infra/cicd.md` §6 (`mobile.yml`), `environments.md`; runbooks `deploy-and-rollback.md` and `database-restore.md`.
7. `docs/product/journeys.md` (every journey is a test source) and `screens.md` (every state).

## You own (exclusive)

- `e2e/**` (Maestro flows), `load/**` (k6 scripts and the synthetic data seed).
- `docs/qa/**`: device matrix, accessibility audit, MASVS checklist, load reports, release checklist, `store-listing/` (copy, screenshots, data-safety and privacy answers), `test-plans/`.
- `docs/engineering/adr/0900-…` to `0999-…`. Maestro and k6 each need an ADR before you add them (`testing.md` §7).

**Not yours:**
- App code (WS3, WS7, WS8), the api (WS2, WS6, WS10): file defects with a failing test or a Maestro flow that reproduces them, and let the owner fix them.
- Workflows and Terraform (WS4): ask WS4 for the nightly E2E job, the size check and the temporary staging resize.
- `testID` props in app code: ask the screen's owner to add them.

## M1: End-to-end (Maestro)

1. The plan §11 flow on an Android emulator and an iOS simulator: quiz (slider + amount box) → reveal → OTP (test adapter) → setup → voice/text add → offline add → sync → goal → freeze purchase → monthly read → referral share. Plus the skip path (J2) and the under-18 block (J20).
2. Selectors are `testID`s, never visible text. Test numbers only, accepted only by the OTP test adapter (`testing.md` §6).
3. Offline: use a debug-only network switch where Maestro can't toggle the network (Proposed, `testing.md` §2.4).
4. Where it runs: nightly on `main` and on every release candidate. Decide macOS runners or Maestro on EAS Workflows in an ADR (the repo is now public, so recheck runner costs).
5. Journey coverage: one flow per journey in `journeys.md` that the app can drive (J1–J20), listed in `docs/qa/test-plans/`.

## M2: Load and performance

6. **k6** (`testing.md` §2.5): 500 rps for 15 minutes with p95 under 300 ms and under 0.1% failed requests; the salary-day and 21:00 spikes; the OTP-flood abuse scenario against Cloud Armor and the api limits.
7. **Data:** about 10,000 synthetic users with a few months of entries, made by a seed script in `load/`. No real data anywhere (`testing.md` §6).
8. **Environment:** staging can't take 500 rps. Ask WS4 for the temporary Terraform PR that raises staging to prod sizing and allows your generator's IP, and for its revert.
9. **App performance:** cold start under 2 s on a mid-range Android; screens under 1 s; app under 30 MB with a CI check (`testing.md` §2.3). Record results in `docs/qa/device-matrix.md`.

## M3: Audits (G3, MASVS, privacy)

10. **G3** (accessibility §14–§15): every pass on every device in the matrix, light and dark, portrait and landscape (CL 65), TalkBack and VoiceOver, 200% text, Reduce Motion, haptics off. Recordings in `docs/qa/`. The owner signs it off.
11. **MASVS L1** (`security.md` §9) in `docs/qa/masvs-checklist.md`, with evidence per item.
12. **No-score sweep:** no numeric score, rank, level number or plank count in any visible text, label, push or share card (plan §3 rule 1).
13. **Dark patterns:** run `dark-patterns-checklist.md` §3 over every surface.
14. **Drills with WS4:** rollback and database restore before beta (`testing.md` §2.9).

## M4: Store and release

15. **Forms** (`store-policies.md` §7, §9, §14): Google Data safety, Apple App Privacy, the financial-features declaration, review notes and the demo account (§4), the W-01 deletion link (§5).
16. **Listings** (`store-policies.md` §13): copy and screenshots in `docs/qa/store-listing/`, with disclaimers; no named funds, insurers or securities (product rule 6).
17. **Release checklist** in `docs/qa/release-checklist.md`: Play internal → **Play closed beta** for the early-access list → production after the business release gates (plan §8: financial-professional validation, legal review, provisional non-Mumbai benchmarks). iOS: TestFlight internal, then the App Store after Apple approves the organisation account (D9).
18. The owner does the store releases in the Play Console and App Store Connect (`cicd.md` §6). You prepare everything up to that click.

## Ask, don't guess

- The two Google service-account keys EAS needs (Q14) and whether coins fall under Play's financial-features declaration (Q16).
- The demo account for app review: which test number, and how it gets past OTP without weakening production (`store-policies.md` §4).
- Who the 5 G2 users and the beta testers are, and who runs the sessions (business; master plan §12).
- Any test you think is wrong: say so and ask. Never weaken or skip one.

## Done when

- Maestro flows pass on both platforms, nightly, with links in your status file.
- The k6 report shows the target met, or the owner has accepted the gap in writing.
- G3 is signed off; MASVS L1 has evidence for every item; store forms are complete.
- Your status file is current, and you've reported `STATUS: DONE`.
