# Overnight integration report, 2026-12-22/23

_Integrator, branch `ws9/batch-8`. Written 05:00–05:30 IST on 23 Dec; updated at the last wake-up. Detail and every command: `WS-9.md`, section "Overnight 2026-12-22/23 (integrator)". The builder's own report: `overnight-builder-2026-12-23.md`._

## STATUS: DONE_WITH_CONCERNS

`ws9/batch-8` holds batch 7, all of batch 8 and tonight's 22 follow-up branches. Its local gate is clean apart from the two tests that wait for owner question 1. The last full device runs on 7407455 were green on both platforms: **Android 77 of 77, iOS 69 of 69**. The concerns: T3 (an intermittent iOS sign-in failure, cause not confirmed); owner question 1, which keeps two tests red; and the final head's own device runs, which were still going when this was written.

**Head:** see "Final head" at the end (this report's own commit is the head).

## Ready for the owner to approve a push to `main`?

**Yes, with three conditions.**

1. You decide owner question 1. Either answer makes `pnpm --filter @paisaroll/mobile test` green: "empty" means changing the two expectations lane B proposed; "8 filled pieces" means changing the code.
2. ~~T3~~ **Closed:** the iOS 400s are the designed `consents_required` answer. What remains are intermittent iOS timeouts (J2's consent screen, J15's link, J4's Home load), each seen in 1 of 4 iOS runs, and T4 on Android (1 of 6 runs). Your call whether they block; I don't think they should
3. ~~The orchestrator's morning check passes on the final head.~~ **Met:** all three passed on 2251d61 (see Final head).

The branch also contains all of batch 7 (`ws9/batch-7`, 0cf9d36), which isn't on `main` yet, and batch 6 inside it.

## What was merged (in order, all `--no-ff`, all authored by Lacky Singh)

| # | Branch | Head | What |
|---|---|---|---|
| — | base `design/direction-ac` | 676a7cb | Direction A + C (CL 104), on top of batch 7 |
| 1 | `ws3/ios-sheets-fix` | e8476bd | iOS bottom sheets show |
| 2 | `ws3/followups-b8` | 4401936 | Lane H: Undo toast stays while a screen reader is on (CL 102), `useMotionSetting`, strings, SystemGate art |
| 3 | `ws6/covered-days` | 5d258fb | Lane G |
| 4 | `docs/batch8` | 284a52d | Lane D |
| 5 | `ws8/followups-b8` | 0a84537 | Lane I: deposit offline queue |
| 6 | `ws7/rings` | 6c24572 | Lane B: MoneyRings |
| 7 | `ws8/coin-tiles` | 4571d27 | Lane C: coin and badge tiles |
| 8 | `ws9/e2e-batch8` | 876e3dd, then dfbdc50 | Lane K: flows, then its finish on B and C |
| 9 | `docs/owner-decisions-1223` | b637a96 | Conflict-log 105 |
| 10 | `ws7/bridge-copy` | 7cde61d | CL 105's two strings |
| 11 | `docs/batch9-catchup` | cfd1bc7 | Doc drift from lanes D and I; `coveredDays` description |
| 12 | `ws8/ix-in3` | 4fc62b7 | IN3 |
| 13 | `ws3/outbox-review` | e79d174 | Outbox review; "changes" in the unsynced warnings |
| 14 | `ws7/ix-ci2` | 3c971f1 | CI2 |
| 15 | `ws8/ix-gl2` | dc84a35 | GL2 |
| 16 | `ws8/ix-vo1` | a02e421 | VO1 (`ActionChip` in `packages/ui`) |
| 17 | `docs/t1-bridge-copy` | 21c3e81 | T1 |
| 18 | `ws3/ix-yo1` | 2cefc87 | YO1 (both icon fonts rebuilt) |
| 19 | `ws7/ix-ci1` | 0e39479 | CI1, with an additive contract change the orchestrator authorised |
| 20 | `ws9/e2e-overnight` | 5f71002 | Flows for CI1, CI2, YO1 |
| 21–25 | `ws8/ix-in2`, `ix-gd1`, `ix-mr1`, `ix-vo2`, `ix-gd2` | 2c3c250, a96bc5a, f7ef1fc, 77196e5, 386dc8b | The owner lane's interaction items |
| 26 | `ws8/ix-review-fixes` | 7a68aa5 | GD1's "Pick a date" link |
| 27 | `ws3/t2-gwpasan` | 5983d5b | T2 |
| 28 | `ws2/t3-request-log-code` | 11e8258 | T3 diagnosis: error code in the api's request log |
| 29 | `ws9/overnight-builder-report` | — | The builder's report |

**Not merged, as instructed:** `ws7/bridge-v2`, `ws8/coin-badges-ladder`, and `ws9/e2e-batch7` whole. None of them is an ancestor of the head, and no commit of the first two is in it. Of `ws9/e2e-batch7`, only lane K's two flow-only cherry-picks are in it (by patch-id). `1c76b2a` isn't in any ref on the remote.

**Interaction pass (CL 105):** all 12 approved items are merged except **PL2**, which is blocked on owner question 17.

**Conflicts:** only status files (`WS-3.md`, `WS-8.md`, kept every section), `packages/ui/package.json` (union), `pnpm-lock.yaml` (one side, `pnpm install` gave no change, frozen install passes) and one `screens.md` table (row by row). No code conflict needed a judgement call.

## Gate on d10be2f (Node 24.24.0, pnpm 12.26.0), after the last code change

```
$ pnpm install --frozen-lockfile                   → Done
$ pnpm turbo run lint typecheck build --continue --force → Tasks: 19 successful, 19 total
$ pnpm --filter @paisaroll/ui test                 → Test Suites: 41 passed; Tests: 471 passed
$ pnpm --filter @paisaroll/contracts test          → Test Files 5 passed; Tests 41 passed
$ (apps/api) npx vitest run --project unit         → Test Files 22 passed; Tests 187 passed
$ pnpm --filter @paisaroll/mobile test             → Test Suites: 2 failed, 148 passed, 150 total
                                                     Tests: 2 failed, 1466 passed, 1468 total
    the known two only: home.test.tsx:404 and bridge/level.test.tsx:95 (owner question 1)
  run by hand after jest's exit: API types match openapi.json · Database migrations match drizzle/ ·
  Analytics events match docs/product/events.md (83 client events) ·
  art-credits + gwp-asan plugin tests: 10 pass, 0 fail · Art credits match assets/art (33 files)
$ node e2e/sweeps/no-score.mjs    → 216 files, 9208 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 216 files, 2325 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 88 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 221 files, 0 findings
$ node --test e2e/sweeps/*.test.mjs → 53 pass, 0 fail
$ node apps/admin/scripts/check-api-schema.mjs → Admin API types match admin-openapi.json
$ pnpm format:check               → All matched files use Prettier code style!
$ node e2e/sweeps/bundle-size.mjs apps/mobile/dist → android 8.6 MB, ios 7.6 MB of 10.0; art 492 KB of 4096
$ (apps/mobile) node scripts/licences.mjs --check dist → match the build (90 packages)
$ git log --format='%an <%ae>' design/direction-ac..HEAD | sort | uniq -c → 124 Lacky Singh <299701882+lackysingh20@users.noreply.github.com>
$ commit messages design/direction-ac..HEAD: no tool attribution or co-author lines → none
$ git merge-base --is-ancestor 1c76b2a HEAD → exit 128 (absent)
```

**Not run here:**

- api integration tests: no container runtime in this session. The builder ran the full api suite with Postgres for its branches: 1113 passed.
- `maestro check-syntax`, actionlint and gitleaks: downloading the binaries was refused by this session's permissions. The orchestrator ran them on 3fd31c1 and fbe8f0e: check-syntax 85 files, 0 errors; actionlint clean apart from the known SC2337; gitleaks no leaks. They need re-running on the final head.

## Device nightlies

| Run | Platform | Commit | Result |
|---|---|---|---|
| 51100438307 | Android | 52b7428 | 75 of 76. One T2 crash (Screens insights, dark) |
| 51100444821 | iOS | 52b7428 | 49 passed, 15 failed, 7 not run. Rewards (flow), J2 (T3), then 13 flows and the aged step as a cascade of J2. The iOS sheets that failed in batch 7 all showed |
| 51119287908 | Android | 9245d37 (before T2) | 74 of 77. Screens spends (T2); Rewards and J7 level-up, probably T2 (no logcat that early) |
| **51164682285** | **Android** | **7407455** | **77 of 77, success.** No native crash |
| **51164687421** | **iOS** | **7407455** | **69 of 69, success.** Four `verify 400`s, each followed by a 200 (T3) |
| 51198346893 | iOS | 3897c13 | 66 of 69. J15 (link not taken within 10 s) and J4 (Home still loading after 10 s) timed out, and Bucket category failed as their cascade; all three passed in 51164687421. Its api log names T3's code |
| 51198351802 | Android | 3897c13 | 76 of 77. J1 quiz branches: the app's process died after "Start again" (T4). No native crash; every OTP verify 200 |
| **51213069689** | **Android** | **abb5546** | **77 of 77, success.** No app death (T4 didn't recur) |
| **51236722317** | **Android** | **cdc5375 (release candidate)** | **77 of 77, success** |
| **51236726003** | **iOS** | **cdc5375 (release candidate)** | **60 of 69: main flows 46/46**; the light screenshot pass failed from one edge-of-screen tap (flow fault, fixed on `ws9/batch-9`) and its cascade; dark screenshots and aged flows passed |

Batch 7 baselines: Android 70 of 72, iOS 54 of 65.

## Fixes made by the integrator

| Commit | What | Why |
|---|---|---|
| 13983d0 | `e2e/flows/rewards/flow.yaml` starts with `runFlow: ../common/relaunch.yaml` | Flow fault: Rewards was the one Home flow that waited for the coin pill straight after a bare `launchApp`, before Home had settled. The shared relaunch closes P-NotifPrime if it shows and waits up to 15 s for `home-greeting` first, as the passing Home pills flow does. Passed on both platforms afterwards. (My first reading blamed a sheet's dimming overlay; that layer is in every iOS hierarchy, so it wasn't the cause.) |

Everything else was status documentation. No test was edited, skipped or weakened.

## Triage

| # | State | What |
|---|---|---|
| T1 | **Done** (`docs/t1-bridge-copy`) | Three product docs quoted the old bridge strings |
| T2 | **Done for end-to-end builds** (`ws3/t2-gwpasan`) | Native crash at launch, about 1 in 100 on the Android 14 emulator: GWP-ASan trips on a free inside Hermes (issue #2225). Batch 7 found it, but the request to WS3 was only on the held-out `ws9/e2e-batch7`. Fixed for the nightly's builds only; store builds are owner question 21. Android had 0 crashes in 77 flows after it |
| T3 | **Closed, not a bug** | The iOS `verify 400`s are all `consents_required`: the api's designed answer for a new account before consents, after which the app shows P-Consent and verifies again (200). The one real failure (J2, 1 iOS run in 4) was P-Consent not showing within the flow's 20 s wait. Nothing to fix; watch J2 on iOS |
| T4 | **Open** (sent to the builder at 06:25 IST) | Android: the app's process died once after "Start again" on the reveal (1 run in 4; no app change since the 77/77 run). The cause isn't visible because the nightly prints only the tail of the device log. Asked: print every process death and native crash in full, then fix the cause |

## Owner questions, with a recommendation each

| # | Question | Recommendation |
|---|---|---|
| 1 | No-quiz rings: empty, or 8 filled pieces? Keeps `home.test.tsx:404` and `level.test.tsx:95` red | **Empty.** It matches `direction-ac.md` §3.1 and CL 104, and filled pieces would show progress with no data behind it. Then change exactly those two expectations to `expect(screen.queryAllByTestId('plank-built')).toHaveLength(0)` as lane B proposed, and fix §2 rule 3's "no quiz 8" |
| 2 | Locked badge tile: grey (needs a new colour token) or keep pale blue? | **Grey, with a WS3 token.** Locked reads clearer, and pale blue is close to the earned tiles |
| 3 | The "New" tag on badges: build or drop? | **Drop for V1.** It needs a "viewed" rule and adds a nudge with no clear value |
| 4 | Short first month on the monthly read: "Your first month was short, so this read covers {n} days." (J7) or "This read covers {n} days." (app)? | **J7's wording.** It says why the read is short, in plain words |
| 5 | A milestone from a queued deposit that syncs within 5 minutes is never announced | **Announce it in the app when the sync finishes** (the milestone sheet or a toast) if the app is open; no push |
| 6 | Deposits that cross salary day are refused: the same 7-day allowance as entries? | **Yes**, for consistency with CL 63 |
| 7 | The two bridge strings | **Decided** (CL 105), built and documented |
| 8 | Trimming the artist brief | **Decided** (CL 105) |
| 9 | Interaction-pass items 11–27 | **Decided** (CL 105); all approved items built except PL2 (17) |
| 10 | Tool downloads for the integrator | **Closed**: the orchestrator runs the three checks |
| 11 | components.md §33 still said CL 102 isn't built | **Closed**: `docs/batch9-catchup` fixed it |
| 12 | Unsynced warnings say "changes" instead of "entries" (PROPOSED) | **Keep "changes"**: "entries" was wrong whenever a deposit was waiting |
| 13 | IN3: "₹780 of ₹8,500" instead of "Planned ₹8,500 · Spent ₹780"? | **Keep the current line** until you've looked at the renders in `WS-8.md` |
| 14 | GL2: drop the picture and **New goal** from the tile screen? | **Drop New goal, keep the picture.** "Something else" does the same job |
| 15 | VO1: "chai" isn't in the category dictionary, so the doc's own example reads "Other" | **Add chai to Food** (WS5/WS1) |
| 16 | CI1 needed a contract change | **Closed**: authorised by the orchestrator, built and merged |
| 17 | PL2 needs an existing `plan.test.tsx` expectation changed | **Allow it**: the test describes the old layout, not a rule |
| 18 | IN2: build P-EntryList's bucket filter (PRD §6.11), so **See entries** shows only that bucket? | **Yes**, as a small follow-up |
| 19 | GD1: a date picker on P-GoalEdit (goals can't finish beyond 24 months now)? | **Not for V1.** Revisit if users ask |
| 20 | VO2: only "Add an amount" under the box (two existing tests change)? | **Yes** |
| 21 | T2: turn off GWP-ASan in store builds too? | **Yes, until Hermes fixes #2225**; revisit at the next React Native upgrade. It loses that checker's memory-bug reports |

## Other items for the owner (unchanged; in `STATUS.md`)

EXPO_TOKEN and `eas.json`; GCP; Play and Apple accounts; MSG91 and DLT; the WS4 infra for export retry; anonymised bank statements; the legal review.

`docs/plans/STATUS.md` was rewritten tonight to match `main` (batch 5), `ws9/batch-7` and `ws9/batch-8`.

## Final head

**2251d61** (05:30 IST), checked by the orchestrator: `maestro check-syntax` 85 files, 0 errors; actionlint clean apart from SC2337; gitleaks over `origin/main..HEAD` no leaks; every author is Lacky Singh; no commit carries tool attribution; `1c76b2a` absent; `origin/main` is an ancestor (a fast-forward is possible). This meets condition 3 above. Later commits, if any, are status updates only, recorded below.
