# Release checklist

> **Status:** draft 1, 2026-12-15 · Owner: WS9 (prepares everything up to the console click) · Nothing here has been run yet.
> **Path:** Android: Play internal testing → **Play closed testing** for the early-access list (D16) → production after the business release gates. iOS: TestFlight internal → App Store once Apple approves the organisation account (D9). Android launches first (D9); no date is fixed (D13).
> **Sources:** master plan §8, §11 (release row), §12; [WS-9 brief](../plans/workstreams/WS-9.md) M4; [store-policies.md](../compliance/store-policies.md) §2–§14; [dpdp.md](../compliance/dpdp.md) §3, §5, §10; [security.md](../engineering/security.md) §11; [testing.md](../engineering/testing.md) §2.9, §5; [cicd.md](../infra/cicd.md) §6; [website-setup.md](../infra/website-setup.md); [open-questions.md](../business/open-questions.md).

## 1. Who runs what

Every step outside the repo is **business-run**: WS9 prepares the material and the evidence, and the named person does it.

| Owner | Runs |
|---|---|
| **Owner** (business-run) | Play Console and App Store Connect: forms, tracks, testers, the release click (cicd §6). Website, DNS and legal pages (D17). Signs off G3 and accepts gaps |
| **Teammate** (business-run, D14) | Store, cloud, SMS and vendor accounts (private accounts checklist) |
| **Counsel** (business-run) | Legal review, SEBI/IRDAI opinion, notice and copy wording (Q5) |
| **Financial professional** (business-run) | Validation of scoring, caps, insurance adequacy and allocation (plan §8) |
| **Business team** (business-run) | G2 users, beta invite list, support staffing (plan §12) |
| WS2, WS3, WS4, WS6, WS7, WS8, WS10 | Their code, config and workflows |
| WS9 | E2E, load, audits, store-form drafts, this checklist, the evidence |

## 2. Business release gates

From master plan §8 and §12 (BRD §08) and the docs that set a "before beta" date. "Before" is the stage that must not start until the gate is done. Q25 asks the owner to confirm that the closed beta is not the public launch.

| # | Gate | Source | Before | Owner | State |
|---|---|---|---|---|---|
| G-1 | Privacy policy live on paisaroll.com | dpdp §3 condition 1 | Closed beta | Owner, counsel | Open |
| G-2 | Grievance Officer named and published | dpdp §3 condition 2, D15 | Closed beta | Owner | Open |
| G-3 | Processor contracts recorded, with security terms | dpdp D21 | Closed beta | Owner, counsel | Open |
| G-4 | Beta invite text approved by counsel; matches what the website told sign-ups; opt-outs removed | dpdp D3 | Closed beta | Owner, counsel | Open |
| G-5 | Legal basis for pre-sign-up crash reports confirmed | conflict log 77 | Closed beta (any build that sends crashes) | Counsel | Open |
| G-6 | CERT-In incident types and channel confirmed; incident contact list current | dpdp L12, §10 | Closed beta | Counsel, incident lead | Open |
| G-7 | SEBI/IRDAI positioning opinion | plan §8; Q5 proposes before beta | Closed beta (Q5 proposal) | Counsel | Open |
| G-8 | Financial-professional validation of scoring, caps, insurance adequacy and allocation | plan §8 | Production | Financial professional | Open |
| G-9 | Legal review of copy, disclaimers and DPDP notices | plan §8 | Production (notice text before beta, G-1) | Counsel | Open |
| G-10 | Non-Mumbai benchmarks labelled provisional | plan §8 | Production | WS1, WS7 (check: WS9) | Open |
| G-11 | Every open question signed off | open-questions.md header (BRD gate) | Production | Owner, business | Open |
| G-12 | External pen test done and findings retested | plan §8, §11; security §11 | Production | Owner (vendor), WS9 | Open |

## 3. Engineering readiness (before the first store build)

| # | Item | Source | Owner | State |
|---|---|---|---|---|
| E-1 | `eas.json`, `expo-updates` and fingerprint runtime versions; `mobile.yml` stops skipping | cicd §6 | WS3 | Not on `main` |
| E-2 | `EXPO_TOKEN` set in GitHub; signing keys, APNs and FCM credentials, Play and App Store Connect keys in EAS | cicd §6, §8 | Owner (business-run) | Open |
| E-3 | The two Google service-account keys accepted as an exception (Q14) | security §3 rule 6 | Owner | Open |
| E-4 | Consent screen rework: itemised notice, 18+ tick, version from `/config` | [MASVS checklist](masvs-l1-checklist.md) PRIVACY-3; STATUS WS3 | WS3 | Done (`7e2e1bc`); notice wording with counsel (G-9) |
| E-5 | Portrait lock removed | conflict log 65 | WS3 | Done (`7e2e1bc`) |
| E-6 | Permission allow-list check in CI; `AD_ID` removed | store-policies §8 | WS3 | Partly: checks run nightly on end-to-end builds; a store build isn't checked yet |
| E-7 | Sentry in the app and api, scrubbed, source maps uploaded | observability §5; cicd §6 | WS3, WS2, WS4 | Partly: app done (off until its DSN is set); api SDK and source maps open |
| E-8 | Every item in the MASVS checklist §3 closed or accepted by the owner | security §11 | WS3, WS8, WS4 | Partly (see MASVS §3) |
| E-9 | App size under 30 MB with a CI check; cold start under 2 s on a mid-range Android | SH §18.3; testing §2.3 | WS9 measures; WS4 adds the check | Open |
| E-10 | Target API 36, 16 KB page support, Xcode 26 / iOS 26 SDK, privacy manifest | store-policies §10 | WS3 | Open |
| E-11 | `assetlinks.json` and the AASA file live and validated | website-setup §4, §9 | Owner (website); WS3 gives the fingerprints | Open |
| E-12 | Play Integrity linked to the GCP project; App Attest entitlement on | store-policies §11 | Owner, WS3 | Open |
| E-13 | api, worker and jobs deployed to staging and prod; GCP bootstrapped | cicd §5; STATUS WS4 | WS4, Owner | Open |
| E-14 | Maestro flows green nightly on Android and iOS | WS-9 brief M1 | WS9 | Running nightly; green on `ws9/batch-8` 7407455 (Android 77/77, iOS 69/69), with intermittent iOS timeouts (1 run in 4) |

## 4. Stage A: Play internal testing and TestFlight internal

1. [ ] §3 done, or each open item accepted by the owner in writing for an internal build. Run by: WS9 checks; Owner accepts.
2. [ ] Tag `mobile-v<version>` or run `mobile.yml` with `production-build`: EAS Build and Submit to the Play internal track and TestFlight (cicd §6). Run by: Owner (or WS4 on the owner's instruction).
3. [ ] Play Console: add internal testers (team only). Run by: Owner (business-run).
4. [ ] App Store Connect: add internal testers. Needs the Apple organisation account (D9). Run by: Owner (business-run).
5. [ ] WS9 smoke run on the store build: install from the track, sign in with a test number on staging, quiz, reveal, setup, add a spend, offline add and sync. Record the build number in `device-matrix.md`.
6. [ ] Re-run the [MASVS checklist](masvs-l1-checklist.md) on this build: merged manifest, Info.plist, cleartext off, SDK levels, exported components.

## 5. Stage B: Play closed testing (early-access list, D16)

Pre-conditions:
- [ ] Gates G-1 to G-7 done (Q25 confirms which apply).
- [ ] Drills before beta: rollback ([deploy-and-rollback](../engineering/runbooks/deploy-and-rollback.md)), database restore ([database-restore](../engineering/runbooks/database-restore.md)), incident tabletop (dpdp §10). Run by: WS4, incident lead; WS9 records.
- [ ] k6 report at 500 rps with p95 under 300 ms, or the gap accepted in writing (testing §2.5, §5). Run by: WS9; staging resize by WS4.
- [ ] G3 accessibility audit run and signed off ([audit plan](accessibility-audit-plan.md); testing §5). Run by: WS9; Owner signs.
- [ ] No-score sweep and the dark-patterns checklist §3 over every surface (WS-9 brief items 12–13). Run by: WS9.
- [ ] Data safety form filled in from the [Play draft](store-listing/play-data-safety-draft.md), after Q24. Run by: Owner (business-run).
- [ ] Financial features declaration: "no loans, no lending partners, no credit, no money movement, no investment or insurance products"; coins answered per Q16 (store-policies §9). Run by: Owner, counsel.
- [ ] Target audience 18+; content rating questionnaire (store-policies §12). Run by: Owner.
- [ ] Store listing: name, short description, description with the positioning statement and disclaimer, screenshots from real builds in both themes, privacy policy URL; no named funds, insurers or banks (store-policies §3, §13). WS9 drafts in `store-listing/`; Owner submits.
- [ ] Distribution set per Q26 (Proposed: India only). Run by: Owner.
- [ ] App access: the demo account works on the release build (Q21; store-policies §4). WS2 builds; Owner fills in the review notes.
- [ ] Support ready: WhatsApp number, phone line 9am–9pm, FAQ content (D12; plan §12). Run by: business team.

Steps:
1. [ ] Create the closed testing track and the tester list from the early-access sign-ups who accept the invite (Q22). Run by: Owner (business-run).
2. [ ] Send the counsel-approved invite (G-4). Run by: business team.
3. [ ] Promote the internal build that passed Stage A. Run by: Owner.
4. [ ] During the beta: WS9 watches crash-free sessions (target ≥ 99.5%, plan §3), the funnel counters and support tickets; files defects with failing tests. Exit criteria per Q22 (Proposed: at least 2 weeks, crash-free ≥ 99.5%, no open Blocker).

## 6. Stage C: Play production

Pre-conditions:
- [ ] Every gate in §2 done (G-8 to G-12 included).
- [ ] Closed-beta exit criteria met (Q22).
- [ ] Data safety form re-checked against the production build; W-01 live and linked (store-policies §5).
- [ ] Organisation account verified (store-policies §2). Organisation accounts don't need the 12-tester, 14-day closed test (store-policies §2); D16's beta runs anyway.

Steps:
1. [ ] Promote the beta build to production as a staged rollout (Q26, Proposed: start small). Run by: Owner (business-run).
2. [ ] Watch crash-free sessions, api error rate and p95 (observability), and support for 48 hours before widening (Q26, Proposed). Run by: WS9, on-call.
3. [ ] Halt the rollout if crash-free sessions drop below 99.5% or a Blocker appears (§9). Run by: Owner.

## 7. Stage D: App Store

Pre-conditions:
- [ ] Apple organisation account approved (D-U-N-S, legal entity; store-policies §2). Run by: Teammate, Owner.
- [ ] App Privacy filled in from the [Apple draft](store-listing/app-store-privacy-labels-draft.md); privacy manifest matches. Run by: Owner.
- [ ] Age rating answered (Q26; counsel on S3). Run by: Owner, counsel.
- [ ] Review notes from the store-policies §4 template, with the demo account and the synthetic sample statement. Run by: WS9 drafts; Owner submits.
- [ ] Positioning for ASRG 3.2.1(viii): the same positioning statement in the notes, the description and the website (store-policies §3).
- [ ] No in-app purchases configured while Plus is off (store-policies §6).

Steps:
1. [ ] Submit the TestFlight build that passed Stage A for App Review. Run by: Owner (business-run).
2. [ ] If rejected under 3.2.1(viii), reply with the positioning statement and the organisation's details (store-policies §3). Run by: Owner.
3. [ ] Release with phased release on (Q26, Proposed). Run by: Owner.

## 8. Every later release

- [ ] Over-the-air (JS-only) changes: `mobile.yml` `production-update` publishes to builds with the same native fingerprint (cicd §6). WS9 runs the smoke set on a preview build first.
- [ ] Native changes: a new store build through Stages A, C and D.
- [ ] Re-submit both privacy forms when a data type or processor changes, Plus turns on, or a Phase 2 flag turns on (store-policies §7 "Update triggers"; data map §6).
- [ ] Rotate the demo-account code after each review (store-policies §4).
- [ ] Re-run the MASVS checklist and the G3 checks for screens that changed.

## 9. Rollback

| What broke | Action | Runbook | Run by |
|---|---|---|---|
| api or jobs | Roll back the Cloud Run revision | [deploy-and-rollback](../engineering/runbooks/deploy-and-rollback.md) | WS4, on-call |
| JS bundle (OTA) | Republish the previous update to the `production` branch | cicd §6 | Owner or WS4 |
| Native build | Halt the Play staged rollout or pause the App Store phased release; ship a fixed build | Store consoles | Owner (business-run) |
| Data | Restore, then re-apply deletions made after the restore point | [database-restore](../engineering/runbooks/database-restore.md) §6 | WS4 |
| Security incident | CERT-In within 6 hours; DPDP notices | [incident-response](../engineering/runbooks/incident-response.md) | Incident lead |

## 10. Open questions this checklist waits on

Q5 (legal and SEBI/IRDAI), Q7 (DNS host), Q11 (infra values), Q12 (admin sign-in, audit-log location), Q14 (EAS keys), Q15 (on-device speech), Q16 (coins in the financial features declaration), and the new WS9 questions Q21–Q26 in [open-questions.md](../business/open-questions.md): demo account, beta testers and exit criteria, G2 and G3 logistics, privacy-form rows, whether the closed beta is public launch, and store set-up choices. store-policies §15 (S1–S6) also stays open.
