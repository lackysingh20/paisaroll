# Dark-patterns pass

> **Status:** run 1, 2026-12-16, on `main` at `2bb52b1` · Owner: WS9 (brief M3 item 13)
> **Against:** [dark-patterns-checklist.md](../compliance/dark-patterns-checklist.md) §3 (every surface) and [copy-style.md](../product/copy-style.md) §6 (banned words). Not legal advice; counsel reviews the checklist with Q5.
> **Result:** no banned wording anywhere (sweep: 0 findings in 1,289 sentences). Every built surface passes the lines that apply to it. **4 findings**, all about surfaces that aren't built yet (§3). Re-run when they land.

## 1. Banned-words sweep (copy-style §6)

```bash
node e2e/sweeps/copy-words.mjs        # exit 1 on a banned word; "review" lines are printed for a person
node --test 'e2e/sweeps/*.test.mjs'   # 7 tests for the sweeps (with no-score's)
```

**Sources:** the same as the [no-score sweep](no-score-sweep.md) §2: app strings, screen text, identity config, push copy and the OTP SMS.

**Categories:**
- advice (allowed inside the disclaimer);
- promises;
- Phase 2 terms;
- fear-based streak copy;
- shame;
- comparisons;
- gambling;
- coins as money;
- false urgency;
- the old model;
- the old brand.

**For review only, not failures:** "bad" and condescension ("simply", "obviously", "just", "it's easy"), because they depend on context.

**Run 1:**
- **0 banned words.**
- **2 review lines, both fine:**
  - "just now", a timestamp in `spends/strings/en.ts`;
  - "a friend just joined", push N18.
- **Planted check:** "Hurry, don't lose your streak" in `home/strings/en.ts` was caught as `fear-streak` and `urgency`. The file was restored.

## 2. Surface checklists (§3)

✓ = checked and passes · — = not built on `main` yet

**Streak and streak-freeze prompts**
- ✓ **No countdowns, timers or "last chance" copy.** None in any string (sweep §1). The freeze intro (I04) is a calm statement (`home/strings/en.ts` `context.freezeIntro`).
- ✓ **The freeze price is stated in coins, with no money option.** The price comes from `FREEZE.costCoins` (engine). There's no purchase flow that takes money.
- ✓ **An auto-applied freeze is told after the fact, calmly.** N13: "We used a streak freeze for yesterday. Your {n}-day streak is safe." (`notifications/catalogue.ts`)
- — **At most 2 freezes held; no repair purchase.** The freeze purchase (P-Rewards, WS8) isn't built. The engine and API limits are WS1's and WS6's and are covered by their tests.

**Streak break**
- ✓ **No push about a broken streak.** The push catalogue has no such kind (N01–N20 read).
- ✓ **The fresh-start card celebrates starting again.** "New day, fresh start. Log one spend to begin a new streak." (I03). No banned words.
- — **The best streak stays visible as a personal record.** Not shown anywhere yet: Home shows the current streak only, and P-Rewards isn't built. **Finding F2.**

**Referral prompts**
- — **Shown only after a peak moment, once (I09).** The invite prompt isn't built; the `invite_prompt` moment exists in the contract.
- ✓ **No friend names or numbers shown.** N18 and N19 say "a friend", and nothing ranks invites.
- ✓ **No reward promised that the rules may refuse without saying when.** N19 promises +100 coins only once the friend "finished setting up". The consent screen's invite field promises nothing ("Have an invite code?").

**Notification nudges**
- ✓ **Quiet hours, daily cap and backoff live in the dispatcher.** `notifications/rules.ts` has `DAILY_CAP = 2` and `quietHoursEnd`. Features queue; the dispatcher decides.
- ✓ **No balance, salary or amounts in push text.** The no-score sweep's push check passes, and the dispatcher refuses any filled push with a rupee amount (`hasRupeeAmount`).
- — **Every class can be switched off in You → Reminders.** The API has `GET/PUT /notification-prefs`, but the You tab is still a placeholder (`app/(tabs)/you.tsx`), so there's no P-Reminders screen. **Finding F1** (blocks beta).

**Consent screens and permission pre-prompts**
- ✓ **Nothing pre-ticked.** All four P-Consent ticks start `false` (`app/(auth)/consents.tsx`).
- ✓ **"Allow" and "Not now" equal in size, weight and contrast.** In P-AnalyticsCard and P-NotifPrime both buttons use the same variant. A WS7 test compares their flattened styles (commit 8e1f734).
- ✓ **"Not now" doesn't return on the next open.** The analytics card and reminders prompt are marked done and recorded as server moments (WS7 `home/model/prompts.ts`, `/me/moments`). The single reminders retry after the first check-in is the PRD's (§6.5), not a nag.
- ✓ **Notice text visible before the ticks.** P-Consent shows the notice sections first and the ticks after them in the same scroll.

**Plus paywall**
- — Not built (Plus is off at launch). Run this list when it is.

**Account deletion**
- — **The in-app screens aren't built.** The API has deletion with a fresh OTP and a cancel route (`POST /privacy/delete`, `POST /privacy/delete/cancel`), plus the W-01 web route (`/web/privacy/delete/*`), all in `apps/api/src/modules/privacy/`. The You → Privacy & consents screens that use them aren't built. **Finding F3.** It also blocks the store forms, which require deletion inside the app (store-policies §5).

**Data export**
- — **The in-app screen isn't built.** The API has it (`POST /privacy/export`, `GET /privacy/export/{id}`, with a fresh OTP). **Finding F4.**

## 3. Findings

| # | Finding | Owner | Severity |
|---|---|---|---|
| F1 | No P-Reminders screen. Users can't switch classes off in the app; only the OS switch works. | WS8 (You) | Blocks closed beta (§3 notification nudges; consents) |
| F2 | The best streak isn't visible anywhere | WS8 (P-Rewards) | Before beta |
| F3 | No in-app account deletion screens (the API and the web route exist) | WS8 (You) | Blocks store submission (store-policies §5) |
| F4 | No in-app data export screen (the API exists) | WS8 (You) | Before beta (DPDP; checklist §3) |

## 4. How to re-run

1. Run the two sweeps in §1 and the [no-score sweep](no-score-sweep.md).
2. For each surface built since this run, tick its §3 lines with file references, as in §2.
3. Add the date and commit to the status line.

**Request to WS4:** add the sweeps to `ci.yml`.
