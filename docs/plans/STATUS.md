# Status board

The orchestrator updates this board. Each workstream keeps its own detail in `status/WS-<n>.md`. This board describes three refs: `origin/main`, `origin/ws9/batch-7` and `ws9/batch-8`.

_Last updated: 2026-12-23 IST_

## Workstreams

| WS | Name | State | Branch (latest work) | Notes |
|---|---|---|---|---|
| 0 | Orchestrator | Contracts passes 3 and 4 are on `main` (`orch/contracts-pass3` 8515b3d, `orch/contracts-pass4` 646d654). Owner decisions recorded up to conflict-log 96 on `main` (`7e2e1bc`), 97–103 on `ws9/batch-7` (`0a7bb68`), 104 on `ws9/batch-8` (`676a7cb`), 105 on `ws9/batch-8` (`docs/owner-decisions-1223`) | `design/direction-ac` | WS9 now integrates the batches. Open asks to the orchestrator: the `coveredDays` description in `packages/contracts/src/routes/insights.ts` (WS-6, covered-days lane) and a list of doc drift (WS-3 lanes D and H, WS-8 lane I) |
| 1 | Engine | M1–M3 and the follow-ups on `main`. Batch 3 lane E (conflict-log 81–82, engine-spec §2.3) on `main` | `ws5/parser-contract-and-dictionary` | §20 D-2, D-3 and D-16 open. R1–R13 and WS1-13 … 38 still `PROPOSED` (Q9, Q29–Q32). `WS-1.md` header last updated 2026-12-12 |
| 2 | Backend platform | M1, M2, export and N05, test clock, retention purge, OTP test numbers, load seed and notice wiring on `main`. Batch 6: admin retry builds the export at once (CL 91; WS6 in WS2's files, on `ws9/batch-7`) | `ws6/batch6-server` | The retry build needs three WS4 changes before it works in staging or prod (see "Waiting for the owner"). Live exports wait on the bucket; live N05 waits on the DLT template |
| 3 | Mobile foundation + design system | M2 and Storybook on `main`. Batch 6: links and taps, motion pass, icons. Batch 7: art runtime (lane A), interim art (lane D), follow-ups (lane H). Batch 8: iOS sheets fix, follow-ups (lane H), docs catch-up (lane D) | `ws3/followups-b8` | Batch 8 H: Undo toast stays while a screen reader is on (CL 102); `expo-symbols` stays for the Android tab bar. The iOS sheets fix (`e8476bd`) has had no iOS run yet. Not checked on a device |
| 4 | Infra & CI/CD | M1–M3 on `main`. Nightly Maestro, Docker mirror and daily OS patch layer on `main`. M4 (apply and operate) blocked | `ws4/os-patch-daily` | Blocked on the GCP account and the `production` environment in repo settings. `WS-4.md` last updated 2026-12-17. New request from WS2: export retry infra |
| 5 | Statement parser | M1–M3 on `main`. Batch 3 lane E (contract mirror, `eating_out`) and CL 86 merchants (`5149e03`) on `main` | `ws5/parser-contract-and-dictionary` | Bank templates stay provisional until real statements arrive |
| 6 | Backend domain | M1, M2 and the M3 lanes on `main`. Batch 6: `coveredDays`, N15/N20 from background deposits (CL 95). Batch 7: `GET /streak` last 7 days, `levelRiseAssessmentId`. Batch 8 G: `coveredDays` counts to today while a cycle is open | `ws6/covered-days` | Asked by WS8: accept a deposit dated in a just-closed cycle for 7 days, as for entries (owner question 6) |
| 7 | Mobile: onboarding → Home | M1 on `main`; Home, Welcome and I05 lanes on `main` (batch 5: `ws7/i05-card`). Batch 6 follow-ups; batch 7 interaction top 10 part 1 (lane E); batch 8 money rings and level-up (lane B) | `ws7/rings` | Two existing tests fail on batch 8 and were left alone (owner question 1). `ws7/bridge-v2` is held out (CL 101). Not checked on a device |
| 8 | Mobile: Spends, Goals, Insights, Rewards, You | M1, M2 and the M3–M4 lanes (Insights, Rewards, You) on `main`; batch 5 check-in, monthly read and invite sheet. Batch 6 follow-ups; batch 7 lanes F and I and the streak strip's app half; batch 8 deposit offline queue (lane I) and coin and badge tiles (lane C) | `ws8/coin-tiles` | `ws8/coin-badges-ladder` is held out (CL 101). Owner questions 2, 3, 5 and 6 come from here. Device check: not done |
| 9 | QA, performance & release | Docs part done. Testing in progress: nightly Android and iOS flows, sweeps in CI. Integrator for batch 8: 8 lanes and 4 later branches merged and gated (head in the Batches table) | `ws9/batch-8` | Device runs and their verdicts: `WS-9.md`, "Overnight 2026-12-22/23" |
| 10 | Admin console | M1–M3 on `main`, with A-07, A-11, A-06, the CC-1 routes and A-05 retry (batch 5, `ws10/a05-retry`) | `ws10/a05-retry` | `GET /admin/config/versions` is in the contract and not built. Coin adjustment stays admin only (CL 87) |

## Batches

Batches 1–4 merged into `main` on 2026-12-20 (up to `898db33`).

| Batch | Where | Lanes |
|---|---|---|
| 5 | `origin/main` = `origin/ws9/batch-5`, `7e2e1bc` | CL 86–90 docs (`96ef870`); parser merchants (`5149e03`); admin API types, licence list and Semgrep fixes; `ws9/screens-and-journeys`; `ws9/centre-scroll-prep`; `ws10/a05-retry`; `ws8/checkin-monthly-read`; `ws8/invite-sheet`; `ws7/i05-card`; CL 91–96 docs (`7e2e1bc`) |
| 6 | `origin/ws9/batch-6` (`1014d0e`), contained in `ws9/batch-7`; not on `main` | `ws6/batch6-server`; `design/interaction-pass`; `ws3/links-and-taps`; `ws8/batch6-followups`; `ws7/batch6-followups`; `ws3/motion-pass`; `ws3/icons`; `ws9/e2e-batch6`; the `/add` sheet fix (`1014d0e`) |
| 7 | `origin/ws9/batch-7` (`0cf9d36`); not on `main` | `ws9/test-reliability` (J); `ws3/art-runtime` (A); `design/interim-art` (D); `ws3/followups-b7` (H); `ws6/streak-strip`; `ws8/followups-b7` (I); `ws7/interaction-a` (E); `ws8/interaction-b` (F); deposit-times test fix (`3d3cb04`); CL 97–103 docs (`0a7bb68`); `ws9/e2e-batch6` again; `ws9/e2e-batch7` (K). Held out: `ws7/bridge-v2` and `ws8/coin-badges-ladder` (CL 101) |
| 8 | `ws9/batch-8`; not on `main`, waiting for the owner | Base `design/direction-ac` `676a7cb` (direction A + C, CL 104), whose parent is `ws9/batch-7` `0cf9d36`, so batch 8 contains batch 7. Lanes, in merge order: `ws3/ios-sheets-fix`; `ws3/followups-b8` (H); `ws6/covered-days` (G); `docs/batch8` (D); `ws8/followups-b8` (I); `ws7/rings` (B); `ws8/coin-tiles` (C); `ws9/e2e-batch8` (K). Then, overnight: `docs/owner-decisions-1223` (CL 105), `ws7/bridge-copy` (CL 105's two strings), `docs/batch9-catchup` (doc drift from lanes D and I; `coveredDays` description), `ws8/ix-in3` (interaction item IN3, one line per bucket on Insights) |

**Batch 8 gate on `52b7428`** (Node 24.24.0, pnpm 12.26.0; `WS-9.md`, "Overnight 2026-12-22/23"):

- `turbo run lint typecheck build`: 19 of 19. `ui` 461 passed, `contracts` 41 passed, api unit 187 passed.
- mobile: 1,424 passed, 2 failed (`home.test.tsx:404`, `bridge/level.test.tsx:95`; owner question 1).
- API types, migrations, events (83), art credits (33 files), admin API types, licences (90 packages): match.
- Sweeps: no-score, copy-words, flow-ids, flow-order, a11y all 0 findings; sweep self-tests 52 pass.
- Bundle: iOS 7.5 MB, Android 8.6 MB of 10; art 492 KB of 4,096. `pnpm format:check` clean.
- Run by the orchestrator on `9b63e96`: `maestro check-syntax` 85 files, 0 errors; actionlint clean apart from the known SC2337; gitleaks over `origin/main..HEAD` no leaks. To be re-run on the final head.
- Not run: api integration tests (no container runtime here).
- Each later merge was gated again (mobile, sweeps, format; contracts and the OpenAPI regeneration for `docs/batch9-catchup`); still only the two known failures. Device runs: `WS-9.md`.

**Batch 7 device runs:** recorded only on `origin/ws9/e2e-batch7`'s later commits (`0c8def0`, `a7d9bc1`), which are not in any of the three refs.

## Waiting for the owner

**Merges:** `ws9/batch-7` and `ws9/batch-8` into `main`. Batch 8 contains batch 7, so merging batch 8 brings both.

**Owner items:**

- **EXPO_TOKEN and `eas.json`:** `mobile.yml` skips until the `EXPO_TOKEN` secret and `apps/mobile/eas.json` exist. The owner creates the EAS project; WS3 then adds the build profiles (release-checklist E-1, E-2).
- **GCP:** no account yet. The bootstrap apply, any repo variable or secret, and WS4's M4 wait on it. The owner also creates the `production` environment in repo settings. Related: Q7 (DNS), Q11 (infra values), Q12 (admin sign-in), Q14 (service-account keys).
- **Play and Apple accounts:** Play Console and App Store Connect are business-run; the Apple organisation account needs a D-U-N-S number (release-checklist). Creation state: not recorded since 2026-12-15 ("not created yet").
- **MSG91 and DLT:** N05 stays inert until `MSG91_AUTH_KEY` and the DLT template id `MSG91_TEMPLATE_N05` exist. No promotional SMS until DLT promotional templates, preference scrubbing and a legal check (CL 64).
- **The WS4 infra for export retry:** `EXPORTS_BUCKET` on `admin_api`; `run-admin-api` in the exports bucket's `object_creators`; a decision on `cpu_idle = false` for admin-api. Until then a retry only queues the export (`WS-2.md`, batch 6 server lane).
- **Anonymised bank statements:** from 5 banks, so WS5 can confirm its templates.
- **The legal review:** Q5 (SEBI/IRDAI positioning), Q24 (store privacy forms), release gates G-1 to G-5 (privacy policy, processor contracts, beta invite text, pre-sign-up crash reports, CL 77). Counsel also confirms the k6 licence (ADR 0901).

**Open owner questions from tonight** (`WS-9.md`, "Overnight 2026-12-22/23"; nothing built for them):

1. No-quiz rings: empty, or 8 filled pieces? (`home.test.tsx:404`, `bridge/level.test.tsx:95`). The build follows the brief and `direction-ac.md` §3.1 (empty); §2 rule 3 still says "no quiz 8".
2. Locked badge tile: grey needs a new colour token; the tile is pale blue (`surface.cool`) now.
3. The "New" tag on badges: build it, or drop it? It has never been built; it needs a rule for "viewed".
4. Wording for a short first month on the monthly read: journeys J7 says "Your first month was short, so this read covers {n} days."; the app says "This read covers {n} days."
5. A milestone from a queued deposit that syncs within 5 minutes is never announced: no N15 or N20 (CL 95), and the milestone sheet has closed. Coins are still credited.
6. Deposits that cross salary day are refused (`cycle_closed`): same 7-day allowance as entries (CL 63)?
7. ~~The two strings that name the bridge~~: decided (CL 105) and built (`ws7/bridge-copy`). Three product docs still quote the old strings (WS-9 triage T1).
8. ~~Trimming the artist brief~~: decided (CL 105): A1–A4 and A10 dropped; A5–A9 and A13 stay.
9. Interaction-pass items 11–27: decided (CL 105): 11–18, 21, 23, 26, 27 approved; 19, 20, 24, 25 not. Approved items arrive as `ws*/ix-*` branches.

**Other open owner questions** (`open-questions.md`): Q1–Q5, Q7–Q14, Q16–Q18, Q20–Q32, Q36 and Q39 are open; Q19 is partly decided. Q15 and Q33–Q35, Q37, Q38, Q40 were decided (CL 96, 98).

## Conflict-log decisions since 2026-12-15

| Row | Decision |
|---|---|
| 80 | "₹ a day" stays as the feature's name in N09; no digits after ₹ in push (WS6, Proposed) |
| 81 | Engine rules the docs leave open built as labelled `PROPOSED` config (sign-off, Q9) |
| 82 | Shugyo thresholds re-based on PaisaRoll's buckets, R1–R13 (sign-off, Q9) |
| 83 | Deleting statement data after the late-entry window never changes the closed cycle |
| 84 | P-Welcome after refresh-token reuse: "You've been logged out. Log in to carry on." |
| 85 | Screen-reader focus on P-Welcome goes to the banner when one shows |
| 86 | Swiggy, Zomato and the food chains are Eating out; Swiggy Instamart stays Food |
| 87 | Coin adjustment (A-06) is admin only in V1 |
| 88 | A-05 retry re-queues an overdue export still `queued` or `processing` |
| 89 | I05 card: tracker days 8–21, fewer than 4 of the last 7 days logged, at most once per 30 days |
| 90 | WS8 builds the I09 invite sheet; Home's invite card turns on once it records the moment |
| 91 | Batch 5 `PROPOSED` lane choices accepted as built; admin retry also builds the export at once |
| 92 | Interim art from paisaroll.com, subject to confirming the rights |
| 93 | Material Symbols Rounded on both platforms, except the iOS system tab bar |
| 94 | Proposed motion rows in `motion-haptics.md` §5–6 accepted as written |
| 95 | A deposit is background when it reaches the server more than 5 minutes after its recorded time; N20 follows a level rise it causes |
| 96 | Voice mic only where on-device recognition exists; typed entry elsewhere (Q15) |
| 97 | Interim art sources: the owner's site art, Fluent Emoji 3D, 3dicons, LottieFiles free, art drawn in code; all credited. Revised by row 101 |
| 98 | Interaction pass top 10 approved; Q33 (delete with Undo), Q34, Q35, Q37, Q38, Q40 decided; Q36 and Q39 wait |
| 99 | Batch 7 small calls: await `unmount`, IconButton on Material Symbols, N07/N08 open bills, Help while signed out, delete `TabPlaceholder.tsx`, skeleton fade, the backdating fixture |
| 100 | All art and animation under 4 MB; each Lottie at most 50 KB, no masks or mattes |
| 101 | Storybook cartoon style rejected; `ws7/bridge-v2` and `ws8/coin-badges-ladder` held out of `main` |
| 102 | Undo toast: 5 s without a screen reader; stays until used or dismissed with one |
| 103 | Offline queue for goal deposits deferred to batch 8 (built in batch 8 lane I) |
| 104 | Visual direction A + C (`direction-ac.md`): calm cards, leaf coin, badge tiles, 7-day strip, five rings for the level; bridge scene retired |
| 105 | Bridge copy: "You're at the top level. Keep it this way." and "Something changed in your money level…"; artist brief trimmed; interaction-pass items 11–30 decided |

## External dependencies

| Item | Owner | State |
|---|---|---|
| Store, cloud, SMS, WhatsApp, Expo, Sentry, PostHog and RevenueCat accounts | Teammate (D14) | Not recorded since 2026-12-15 |
| Commissioned art | Business (D15) | Interim art in use (CL 92, 97); `direction-ac.md` replaces the storybook style (CL 104) |
| Anonymised bank statements from 5 banks | Business | Needed by WS5 |
| Legal and financial-professional validation | Business | Release gate (Q5, Q9) |
| Where paisaroll.com's DNS is hosted (Q7) | Owner | Open |

Older sections of this board (contracts passes 2–4, the 2026-12-05 to 2026-12-14 merges, cross-session rulings) are in git history before this update.
