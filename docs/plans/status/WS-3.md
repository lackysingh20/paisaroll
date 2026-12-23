# WS-3 status: Mobile foundation + design system

_Branch `ws3/followups-b8` · updated 2026-12-22_

_Branch `ws3/followups-b7` · updated 2026-12-22_

_Branch `ws3/motion-pass` · updated 2026-12-22_

_Branch `ws3/system-gate` · updated 2026-12-20_

_Branch `ws3/shell-requests` · updated 2026-12-20_

_Branch `ws3/ui-swap` · updated 2026-12-20_

_Branch `ws3/foundation-complete` · updated 2026-12-20_

## Batch 8, lane H: platform follow-ups (2026-12-22, branch `ws3/followups-b8`, from `design/direction-ac` 676a7cb)

No new dependency, no contract change. Not checked on a device (the orchestrator runs the batch).

| # | What | Where | Evidence |
|---|---|---|---|
| 1 | While a screen reader is on, a toast with an action stays until the action is used or it is closed; otherwise 5 s, as before (CL 102). Follows `screenReaderChanged` while the toast is open. A plain toast still closes after 4 s | `packages/ui/src/Toast.tsx`, `core/shell/AppToastHost.tsx` | `ToastScreenReader.test.tsx` (6), `app-overlays.test.tsx` (+1), red first |
| 2 | `useMotionSetting` exported from `@paisaroll/ui`. **The app has no copies to switch:** `isReduceMotionEnabled` and `reduceMotionChanged` are read only in `useReduceMotion.ts`, and the app's screens already use `useReduceMotion`, which is built on it | `packages/ui/src/index.ts` | `useMotionSetting.test.ts` (1), red first |
| 3 | 12 unused shell strings deleted: `home.emptyTitle`, `home.emptyBody`, `spends.emptyTitle`, `spends.emptyBody`, `goals.emptyTitle`, `goals.emptyBody`, `you.emptyTitle`, `you.emptyBody`, `flows.quiz`, `flows.reveal`, `flows.monthlyRead`, `flows.checkIn` | `core/strings/en.ts` | typecheck |
| 4 | Art on P-SystemGate, for the update and for the pause | `core/shell/SystemGate.tsx` | `system-gate.test.tsx` (+2), red first |
| 5 | **`expo-symbols` stays in the app.** The Android tab bar needs it, see below | none | read in expo-router 58.0.34 |

**Who uses `expo-symbols`:** no code of ours. In expo-router, only `native-tabs/utils/materialIconConverter.android.js`, through `optional-libraries/expo-symbols.js`. It draws the `md` icons that `app/(tabs)/_layout.tsx` sets on all four tabs, and throws "NativeTabs.Trigger.Icon `md` icons on Android require 'expo-symbols'" when the package is missing. expo-router lists it as an optional peer, so an install without it gives no error. iOS uses the `sf` names and doesn't need it. ADR 0311 already says it stays for the tab bar.

### PROPOSED

- **A Close button** (the `close` icon, 48 × 48, after Undo) shows only while the toast stays open for a screen reader. Without it there would be no way to dismiss the toast. components.md §33 lists a Close.
- **Screen reader turned off while the toast is open:** the full 5 s start then.
- **`emptyArt.error` (the toolbox) for both gates.** Nothing in the set is made for an update.

### Concerns

1. **A delete is made only when its toast closes** (`features/spends/data/deletes.ts`). With a screen reader on, that can now be much later. If the app is closed first, the entry comes back.
2. **Plain toasts wait behind an open Undo toast,** and are announced only when they show. With a screen reader on, "Saved ₹250" can stay silent until Undo is used or closed.

### Open

- `common.loading` in `core/strings/en.ts` has no users either. It wasn't in batch 7's list, so it is still there. Delete it?
- `packages/ui/package.json` still lists `expo-symbols` (peer and dev), though nothing in the package imports it. Outside this lane's paths. Remove it there?

### Requests

- **WS8 / owner:** for concern 1, should a waiting delete be made when the app goes to the background?
- **Docs owner:** components.md §33 and accessibility.md §2.2.1 don't have CL 102's rule yet (5 s without a screen reader).

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/ui lint / typecheck       → exit 0
$ pnpm --filter @paisaroll/ui test                   → 37 suites, 389 passed
$ pnpm --filter @paisaroll/mobile lint / typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 144 passed, 144 total
Tests:       1357 passed, 1357 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (83 client events)
Art credits match assets/art (33 files)
$ node e2e/sweeps/no-score.mjs    → 214 files, 8897 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 214 files, 2263 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 84 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 215 files, 0 findings
$ node apps/admin/scripts/check-api-schema.mjs → match
$ pnpm format:check               → exit 0
```

## Batch 8, lane D: design and product docs catch-up (2026-12-22, branch `docs/batch8`, from `design/direction-ac` 676a7cb)

Docs only: no code, contract, dependency, test ID or art file changed (0 KB added).

| # | What | Where |
|---|---|---|
| 1 | The Lottie tick on a saved entry, with its Reduce Motion form | motion-haptics.md §5 |
| 2 | Entry swipe and its screen-reader actions; where bucket categories and earn tasks lead | components.md §11 |
| 3 | Delete with Undo instead of a question; "Left until salary after this" | components.md §12 |
| 4 | EmptyState's art slot, and `ArtObject` | components.md §31 |
| 5 | Toast: icon slot, action, queue, the CL 102 screen-reader rule, and what the code doesn't do yet | components.md §33 |
| 6 | Badges are icon tiles; the placeholders are now the A + C components | art-direction.md §4.4, §13 |
| 7 | J7 step 9: the invite sheet after Done, and "Not now" | journeys.md |

### PROPOSED (in the code, but no doc had approved it)

- The tick as an exception to motion-haptics.md §1 rules 1 and 3, and none on an offline save or an edit.
- Toast: an icon or an action, never both; the whole queue (plain toasts wait behind an action toast, a second action toast closes the first, anything else replaces the open toast).
- Art sizes and the art's one fade. The cases that hide "Left until salary after this", and its 1 s typing pause. Earn-task routes and dots; the category as P-EntryList's title.

### Concerns

1. **CL 102 isn't in the code on this base**: the Undo toast closes after 5 s for everyone, and there is no way to dismiss it, which CL 102 needs. §33 says so; the lane that builds it should remove that from its "Not in the code yet" row.
2. art-direction.md §13 names `MoneyRings`, `CoinGlyph` and `BadgeArt`, which lanes B and C are building. It is true once they merge.
3. The tick came from batch 7 lane A (`ws3/art-runtime`), not lane F as the brief says.

### Requests (outside this lane's sections, not changed)

- **Orchestrator:** components.md §0.5 row W8 still says EmptyState has no illustration slot, and W13 lists Toast and others as not built.
- **Orchestrator:** accessibility.md 2.2.1 and its open item 3 don't have the CL 102 rule yet.
- **Orchestrator:** motion-haptics.md §5 "Badge earned" says medallion (now a tile), and §10 says no Lottie file is commissioned for V1, though three free ones ship.
- **Orchestrator:** art-direction.md §4.3 still describes a lavender coin with a star, and the A11–A13 row of §1 still says medallions; both now differ from direction-ac.md.
- **Owner:** journeys J7 still says planks in step 8 (now rings, CL 104). Its branch says "Your first month was short, so this read covers {n} days."; the app says "This read covers {n} days." Which wording stays?

### Commands run after the last change (2026-12-22, Node 24.24.0)

```
$ node e2e/sweeps/no-score.mjs    → 214 files, 8904 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 214 files, 2274 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 84 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 215 files, 0 findings
$ pnpm format:check               → All matched files use Prettier code style!
```

## Lane D: interim art (2026-12-22, branch `design/interim-art`, from `ws9/batch-6` c4051dc, with `ws3/art-runtime` 47b0d66 merged in)

What was picked, why, and the sizes: `docs/design/interim-art.md`. 30 pictures, 90 files, 0.45 MB; the whole art folder with the animations and credits is 492 KB of 4096 KB.

| # | What | Where |
|---|---|---|
| 1 | 29 Fluent Emoji 3D objects (MIT) and the paisaroll.com town, WebP at 1x, 2x and 3x, each credited | `apps/mobile/assets/art/`, `credits.json` |
| 2 | `EmptyState` takes `art` (an `ArtImage` source); without it, the icon as before | `packages/ui/src/EmptyState.tsx` |
| 3 | Art on every `EmptyState` in `features/`, and in place of every `StateIcon` there (offline, error, statement upload, insights not ready) | `features/art/`, 20 screens and views |
| 4 | Goal type on goal cards; identity on P-Reveal and P-LevelUp; one object per P-CheckIn and P-MonthlyRead card; the town on P-Welcome | `GoalProgress`, `RevealScreen`, `LevelUpScreen`, `StoryCards`, `WelcomeScreen` |
| 5 | With the owner's OK (2026-12-22), in lane A's files: one credit covers a picture's three sizes, and Fluent Emoji's MIT text is in the licences list | `scripts/art-credits.mjs`, `scripts/licences.mjs`, `licences.json` |
| 6 | With the owner's OK (2026-12-22): the 6 empty, offline and error cases in `icons.test.tsx` expect the art instead of the icon it replaced | `features/spends/icons.test.tsx` |

### PROPOSED

- Every object except the five identity ones, which the owner named.
- Sizes: 28 on a 40 disc (goal cards), 80 on 112 (states, story cards), 120 on 168 (identities). The disc is `tint`, in both themes.
- P-Rewards shows the medal above the locked badges only until one is earned. interaction-pass.md §3 preferred the grid alone; the grid stays.
- P-CoinHistory's empty state gets a star. The town sits under the promise on P-Welcome.
- Offline and error states get a cloud and a toolbox, where interaction-pass.md §3 suggested keeping the icons.

### Concerns

1. **The small icons on paisaroll.com are Microsoft's Fluent Emoji 3D**, not the owner's own art. The app credits Microsoft; the website should keep Microsoft's notice too.
2. **Not seen on a device.** Objects were checked on both theme colours as images only. P-Welcome is about 210 points taller, so very short phones scroll to reach the last button.
3. Fluent Emoji 3D stops at 256 px, so identity objects are slightly soft on 3x phones.
4. **The goal picker still shows plain chips.** `ChipGroup` takes an icon name only, and picking a goal by tile is GL2, which isn't in this batch. `goalArt` has all seven, ready for it.

### Requests

- **Orchestrator:** `core/shell/SystemGate.tsx` (update, maintenance) uses `EmptyState` without art; it is outside this lane's paths. `emptyArt.error` would fit maintenance.
- **Orchestrator:** components.md §31 still says `EmptyState` has no illustration slot.
- **WS3:** `StateIcon` has no app users left except through `EmptyState`'s icon. Keep it?
## Lane H: platform follow-ups (2026-12-22, branch `ws3/followups-b7`, from `ws9/batch-6` 1014d0e)

No new dependency, no contract change. Not checked on a device (the orchestrator runs the batch).

| # | What | Where |
|---|---|---|
| 1 | `IconButton` draws `Icon` (Material Symbols) on both platforms; `icon` is now an `IconName`. `arrow_back`, `close` and `mic` joined the two fonts: 31 icons, 15,128 bytes (was 14,280) | `packages/ui/src/IconButton.tsx`, `apps/mobile/assets/fonts/`, ADR 0311 |
| 2 | The level-down test awaits `screen.unmount()`. With the rule broken (`rose` true for any change) the old test passes and the new one fails | `features/bridge/plan-inputs.test.tsx` |
| 3 | `Loaded`: the skeleton fades out on top while its content fades in, `short`, `standard`; instant under Reduce Motion; content that needed no loading just appears. At every `SkeletonBlock` in the app, and a test fails if one is added without it | `packages/ui/src/Loaded.tsx`, 35 screens and cards, `features/motion.test.tsx` |
| 4 | `TabPlaceholder.tsx` deleted; nothing imported it | `core/shell/` |
| 5 | Signing back in as the same account no longer reads the closed database: the provider drops the outbox when it closes it | `core/outbox/OutboxProvider.tsx` |
| 6 | `notification_opened` with `notification_id` and `variant`, once per tap, when its link opens. At launch it waits for analytics to start, or it would be lost | `core/push/notification-taps.ts`, events.md |
| 7 | Help opens signed out, from the link and from a tapped N03. If the session ends while Help or an article is open (N03 on the old phone), it stays open, with the start underneath for Back | `core/push/notification-taps.ts`, `core/session/useLeaveWhenSignedOut.ts`, `core/shell/help-signed-out.test.tsx` |
| 8 | N07 and N08 open `paisaroll://bills` | `catalogue.ts`, notifications.md |

### Outside the lane's paths

- **Agreed with the owner before building:** the feature screens for item 3; the icon fonts for item 1; the old N07/N08 link in two existing tests (`bill-reminders.test.ts`, `notification-links.test.tsx`).
- **Not asked about:** `packages/ui/test/motion.test.tsx` passed `icon="plus"`, an SF Symbol name, to `IconButton`; it is now `add`. `features/you/HelpScreen.tsx` has the signed-out WhatsApp link below. ADR 0311 has the new icon count and size.

### PROPOSED

- **Help, signed out:** WhatsApp opens with no pre-filled message, because the message is only the support ID and there is none.
- **`notification_opened` is not sent** for a link that isn't ours, for another account's notification, or while signed out (analytics runs only for a signed-in user who allowed it). So N03 opened on a signed-out phone is never counted.

### Open

- The strings `home`, `spends`, `goals`, `you` and `flows` in `core/strings/en.ts` look unused now. Delete them?
- `expo-symbols` is still in the `package.json` of `packages/ui` and `apps/mobile`, though no code of ours imports it. Removing it changes the lockfile. Remove it?
- `params.ts` still fills `{id}` for N07 and N08, which no link uses now.
- `screen_viewed` for the first screen of a launch is probably lost the way `notification_opened` would have been: it is sent before analytics starts. Not checked or changed.
- The fonts are embedded, so a build made before this branch shows an empty box for the three new icons.

### Requests

- **Docs owner:** components.md §0.5 W11 and W14 still say `expo-symbols`; screens.md could say that P-Help opens signed out.

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/mobile lint / typecheck   → exit 0
$ pnpm --filter @paisaroll/ui lint / typecheck       → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 129 passed, 129 total
Tests:       1200 passed, 1200 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (81 client events)
Art credits match assets/art (33 files)
$ pnpm --filter @paisaroll/ui test
Test Suites: 34 passed, 34 total
Tests:       367 passed, 367 total
$ expo export (Android, iOS), then
$ node scripts/licences.mjs --check dist  → match the build (88 packages)
$ node e2e/sweeps/bundle-size.mjs         → ios 6.5 MB, android 7.5 MB of 10.0 MB; art 492 KB of 4096 KB
$ node e2e/sweeps/no-score.mjs    → 203 files, 8622 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 203 files, 2244 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 76 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 203 files, 0 findings
$ pnpm --filter @paisaroll/{ui,mobile,api} lint        → exit 0 each
$ pnpm --filter @paisaroll/{ui,mobile,api} typecheck   → exit 0 each
$ pnpm --filter @paisaroll/ui test       → 32 suites, 350 passed
$ pnpm --filter @paisaroll/mobile test   → 128 suites, 1190 passed; API types, migrations and events (81) match
$ pnpm --filter @paisaroll/api test      → 94 files, 1100 passed (unit and integration, Postgres 17)
$ node e2e/sweeps/no-score.mjs    → 201 files, 8597 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 201 files, 2226 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 76 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 200 files, 0 findings
$ pnpm format:check               → exit 0
```

## Lane E: motion and touch feedback (2026-12-22, branch `ws3/motion-pass`, from `ws9/batch-5` 7e2e1bc)

motion-haptics.md §5, one row per interaction, before and after. "App" is `apps/mobile/src/features`.

| Interaction | Before | After | Where |
|---|---|---|---|
| Button | Built | Built | `Button` (the scale moved to `usePressScale`, unchanged) |
| IconButton | Partly: jumped to 0.97, no timing | Built | `IconButton` |
| Pressable Card | Missing: cards sat in a bare Pressable | Built | `Card onPress`; App: Home bridge and insight, Insights tiles and money type, goal rows |
| Chip select | Partly: fill switched at once; haptic built | Built | `Chip` |
| SegmentedControl | Partly: two app copies, no slide; haptic built | Built | `SegmentedControl`; replaces EMI's copy and Insights' `ViewSwitcher` (both removed) |
| Tab change, screen push, keyboard, focus ring | Built (system) | Built (system) | not touched |
| Quiz step | Missing | Built | `useStepMotion`; App: `QuizScreen` |
| BottomSheet, ConfirmSheet | Partly: the system's modal slide, scrim slid too, no tokens | Built | `BottomSheet` (ConfirmSheet uses it) |
| Toast | Missing | Built | `Toast` |
| Skeleton | Partly: pulse built; no crossfade when content replaces it | **Partly**, see Concerns 1 | not touched |
| Row added after a save | Missing | Built | `AnimatedRows`; App: Spends recent, Entries, Bills, Goals |
| Row deleted | Missing | Built, except the Undo toast (Concerns 2) | as above |
| Number changes | Missing | Built | `Crossfade`; App: ₹ a day (`MoneyCard`), coins and streak (Home, P-Rewards) |
| Goal bar after a deposit | Missing | Built | `ProgressFill`; App: `GoalProgress` |
| PlanBar on P-Reveal | Built | Built | not touched |
| Field error | Partly: no fade; the haptic was missing on 3 submits | Built | `FieldError` in `TextField`, `AmountInput`, `QuizAmountInput`, `EmiAmountInput`; App: goal delete, plan answers save and category map save now play `error` once |
| Mic listening | Missing | Component built, **not on a screen**: there is no mic yet (conflict-log 96) | `ListeningRing` |
| Badge earned | Missing | Built | App: `Medallion`, Toast in `RewardsScreen` |
| Story card change | Built | Built | not touched |
| StepProgress | Missing | Built | `StepProgress` (`from`) |
| Coins earned | Partly: a Toast with no motion | Built, through Toast | `Toast` |
| Streak extended | Missing | Built | `Crossfade` on the streak |

Shared pieces: `useMotionValue` (one value, one token, one Reduce Motion column; a change of the setting mid-run jumps to the end, §8.3), `usePressScale`, `useStepMotion`, `useSheetExit`. All on RN `Animated`; no new dependency. Tests: `packages/ui/test/motion.test.tsx` (both modes per component), `apps/mobile/src/features/motion.test.tsx` (screens).

### PROPOSED
- Pressed hero Card: a `tint` overlay at 12%; components.md §10 gives a pressed fill only for light cards.
- ListeningRing: grows to 1.15 and fades to 40% at the peak. The doc says only "soft".
- Badge Toast words: "New badge: {badge}", from notifications.md I02. That is the one new string. It shows when P-Rewards learns of a badge earned since it last had them; several at once are joined with commas.
- Opacity easing where §5 names only a duration: `standard` for number, segment fill and border fades; `emphasizedDecelerate` in and `emphasizedAccelerate` out for rows and error text.
- A list animates only what changes while it is up. Its first rows, a new filter and a new cycle just appear.
- Screens and sheets that a sheet's button opens, open once the sheet has gone (200 ms). iOS refuses to present over a sheet that is still leaving. Used in the add sheet, the invite sheet, the streak, freeze and badge sheets, the milestone sheet and "what changed".

### Concerns
1. **Skeleton → content crossfade is not built.** The brief lists Skeleton as already built, but §5 also asks for this fade, and it needs a change at about 40 loading sites. Owner to say whether it's wanted.
2. **No Undo toast for a deleted row.** §5 names one; the app asks first (ConfirmSheet) and then says "deleted". Undo is a feature, not motion.
3. **Row height runs on the JS thread** (one row at a time, as §11 rule 2 allows); everything else uses the native driver. Check on the low-end Android device.
4. **Some motion may be out of sight.** A spend saved in the entry sheet expands its row while that sheet is still closing; Home unmounts its money card when it loses focus, so ₹ a day crossfades on Spends but not on coming back to Home.
5. **Jest setup changed** in `packages/ui` and `apps/mobile`: React Native's own no-animations mode is on, so a test sees the settled screen. The existing sheet test checks a settled scrim, which a timed entrance can't show at once. No existing test was edited.
6. P-FreezeSheet and P-CheckIn say "No haptic" in their files, and theme purchase follows the same sheet pattern, so a failure there still plays none. §7.2 could be read to include them.
7. No device check here; both themes and iOS sheet-to-screen hand-offs need the nightlies.

### Requests
- **Voice (the lane that adds the mic):** wrap the mic button in `ListeningRing` and show "Listening…" in words.
- **WS9:** the header comment of `e2e/sweeps/flow-ids.mjs` names `ViewSwitcher`; it is `SegmentedControl` now. The sweep itself passes.
- **WS7, WS8:** your screens now use the shared pieces above; please review.

## Lane F: icons everywhere the docs place them (2026-12-22, branch `ws3/icons`, from `ws9/batch-5` 7e2e1bc)

| # | What | Where |
|---|---|---|
| 1 | **`Icon`**: Material Symbols Rounded on both platforms (owner decision D2, conflict-log 93). Two embedded fonts, outlined and filled, holding only the 28 icons the app uses: 14,280 bytes together. ADR 0311; font licence in the app's licences list | `packages/ui/src/Icon.tsx`, `iconGlyphs.ts` (generated), `apps/mobile/assets/fonts/`, `app.json`, `scripts/licences.mjs`, `licences.json` |
| 2 | **`categoryIcons`**: one map for the 11 categories. Used on the category chips (add screen, voice, bill edit), entry rows (P-Spends, P-EntryList), the voice review list, P-Bucket's category rows, P-CategoryMap, the report card, the statement pattern and P-Bills | `packages/ui/src/categoryIcons.ts` and those screens |
| 3 | **`IconTile`**: 40 × 40, `md`, `tint` + `primary` (dark: `surface.raised` + `primary`), on the rows above | `packages/ui/src/IconTile.tsx` |
| 4 | **`expo-symbols` replaced** by `Icon` everywhere except the iOS tab bar and `IconButton` (see Open) | table below |
| 5 | **Empty, offline and error states** show a 48 icon in a circle: `EmptyState` takes `icon`; `StateIcon` is the same picture for screens that show plain text instead of an `EmptyState` | `packages/ui/src/EmptyState.tsx`, `StateIcon.tsx`, 20 screens and views |

### Old SF Symbol → Material Symbol

| SF Symbol (iOS before) | Material Symbol (both now) | Where |
|---|---|---|
| `checkmark` | `check` | Checkbox, Chip |
| `checkmark.circle.fill` | `check_circle`, filled | RevealChecklist |
| `chevron.right` | `chevron_right` | You rows, insights LinkRow, P-Rewards rows |
| `clock` | `schedule` | EntryRow "Waiting to sync", Home streak chip |
| `exclamationmark.circle.fill` | `error` | TextField, QuizAmountInput, EmiAmountInput |
| `info.circle` | `info` | Disclaimer |
| `lock.fill` | `lock` | Medallion, locked |
| `medal.fill` | `military_tech`, filled | Medallion, earned |
| `plus` | `add` | VoiceInputBar |

### PROPOSED
- State icons: no spends `receipt_long`, no goals `flag`, no bills `event`, insights not ready `insights`, statement upload before a file is picked `upload_file`, offline `cloud_off`, error `error` (names from the brief); no coin history `history` (mine).
- The state icon's circle is 80 wide.
- Offline and error icons go on the 17 screens whose load-failure block tells offline from error and offers Retry.
- Income rows show `payments` and investment rows `savings`: neither has a category, so categories.md §2 names no icon.
- Sizes moved to §7's set: the sync clock 14 → 16; the badge icon 28 → 24 in the grid (48 in the sheet, as before).
- The selected chip's check is 20 when the chip has an icon (components.md §3), so the chip keeps its width; chips without icons keep 16.

### Open
- **`IconButton` still uses `expo-symbols`.** `packages/ui/test/IconButton.test.tsx` passes `{ ios, android }` names and reads the native `tintColor` prop, so it can't pass with `Icon`, and lane rules forbid editing a test to make it pass. No app screen uses `IconButton`, so users see no SF Symbol. Needs the owner's OK to update that test; `arrow_back`, `close` and `mic` then join the font.
- **"What goes here?" sheet** (categories.md §2) isn't built in the app, so it has no icons.
- **"No badges yet"**: P-Rewards always shows all six badges, so there is no such state. `workspace_premium` isn't in the font.
- **Rows with no icon named in the docs:** add sheet, settings, rewards tasks, insight facts, goal cards (components.md §11, §21, §28 give them an icon but no name). Left as they are.
- **P-Spends "Upcoming bills"** has no category icon: the row doesn't show the category's label, and categories.md §2 rule 1 says the label is always shown with the icon.
- **InsightsView's five plan-bucket rows** have no icon: categories.md §3 names none for buckets.
- The fonts are native assets: a dev build made before this branch shows empty boxes until it is rebuilt.
- No device check here (no emulator).

### Requests
- **Shell (`core/shell`, outside this lane's paths):** `SystemGate` uses `EmptyState` without an icon; pick one for "update" and "paused".
- **WS7:** P-Setup, salary edit, P-Plan, P-Level and plan inputs show one load-failure text for offline and error; add `StateIcon` if wanted.
- **Docs owner:** components.md §0.5 (W3, W8, W11, W14) and brand-and-tokens.md §7's "Tab bar on iOS" row still describe `expo-symbols` or "Proposed". The ADR index has no rows for 0305–0310.

### Evidence (2026-12-22, Node 24.24.0)
- Red first: `packages/ui/test/Icon.test.tsx` and `icon-slots.test.tsx` (12 of 14 failed), `features/spends/icons.test.tsx` (13 of 13 failed). No existing test changed.
- ui 281/281; mobile 1046/1046 with API types, migrations and events; lint, typecheck, `format:check` and the five sweeps clean. `licences.mjs --check` matches a fresh export; bundle 7.0 MB Android, 6.0 MB iOS of 10 MB.
- `expo prebuild` puts both fonts in Android's `assets/fonts` and in iOS `UIAppFonts` (generated folders deleted afterwards).
- Two earlier mobile runs, on Node 22 with cold caches, hit the 15 s test timeout in `ui-swap.test.tsx` and then `emi.test.tsx`. Both pass alone and in the full Node 24 run.

## Lane C: dedupe, launch warning, sync tick, Storybook (2026-12-20, branch `ws3/foundation-complete`, from `ws9/batch-3` f1f1f17)

| # | What | Where | Evidence |
|---|---|---|---|
| 1 | **One copy of react-native-safe-area-context (and react-native).** Root cause: `debug` takes `supports-color` as an optional peer; the app resolved it to 10.x (via `openapi-typescript`) and `packages/ui` to 8.x (via jest), so pnpm made two peer variants of react-native, expo and safe-area-context. Fix: one pnpm override, `'debug>supports-color': '-'`, in `pnpm-workspace.yaml` (drops that optional peer). Chosen over a peer dependency because `packages/ui` already declares safe-area-context as a peer; its dev copy split only because the peer sets differed, so the smallest fix is at the cause. No new package. **BottomSheet stays on `SafeAreaView`**: with one copy the hook would work too, but `SafeAreaView` measures natively inside the Modal's own window and needs no provider (Storybook included), so it isn't less clean; only its comment changed | `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `packages/ui/src/BottomSheet.tsx` | `core/shell/one-native-copy.test.ts`: safe-area case red on the old lockfile, green now; `pnpm install --frozen-lockfile` from clean passes |
| 2 | **Resume launch without the modal warning.** A launch that resumes the draft now replaces Home with P-Welcome (a card) and pushes the quiz or reveal over it, so `(flows)` is never the root stack's first screen. Closing the flow lands on P-Welcome, as launch.ts already says. Fixed on the first attempt. Reference: the installed expo-router 58.0.34 (`NativeStackView.native.js`: "Add unstable_settings.anchor to the stack layout to place a non-modal screen before this route"); docs.expo.dev isn't reachable from this session | `app/(tabs)/index.tsx` | `core/shell/launch-presentation.test.tsx` +3: the quiz and reveal cases red then green; "closing lands on P-Welcome" passed before too (a guard) |
| 3 | **Streak "saved on this phone, syncing"** (offline-sync §10 row 1, WS8 request). While the server's `todayLogged` is false and the phone has an entry or a "No spend today" mark for today, the Home streak chip shows `predictToday`'s streak, a clock mark beside it, and reads "7-day streak. Saved on this phone, syncing." `usePendingStreak` sits beside `usePendingCoins` | `features/rewards/data/pending.ts`, `features/home/HomeScreen.tsx`, `features/home/strings/en.ts` (outside this lane's paths: the chip and the coin hook live there) | `features/home/streak-syncing.test.tsx` (4): red then green |
| 4 | **Storybook on the phone (M2 step 15, G1).** ADR 0310 first: `@storybook/react-native` 11.0.1 + `@storybook/react-native-ui-lite` 11.0.1 + `storybook` ~11.0.5 (dev deps of the app; master plan §6 names no version). Lite UI: no native module, so the current dev build runs it. Stories for all 24 `packages/ui` component files, each drawn in light and dark (one above the other) by the shared decorator; sheets pinned per theme. Six hero screens as Light and Dark stories. `pnpm --filter @paisaroll/mobile storybook`, then open `/storybook` | `packages/ui/stories/**`, `apps/mobile/.rnstorybook/`, `apps/mobile/metro.config.js`, `app/storybook.tsx`, `core/telemetry/screens.ts` (`storybook: null`) | `packages/ui/test/stories.test.tsx` (every component has stories; 104 story renders across both themes; six heroes); `core/shell/storybook-route.test.tsx` (2). **Production check:** `expo export --platform android --source-maps`, then the source map's module list. Off: 2,635 modules; the only Storybook-named one is the 13-line redirect route `src/app/storybook.tsx`; no `@storybook/*`, no `.rnstorybook`, no stories; bundle-size 6.9 MB of 10 MB. On (`EXPO_PUBLIC_STORYBOOK_ENABLED=true`): 3,506 modules, 134 Storybook |
| 5 | **a11y sweep over `packages/ui/src`** (granted here). `sweptFiles()` reads both folders; ui findings group as `ui`. Its two findings fixed: Checkbox and Chip set `accessibilityLabel={label}` (name = visible label, WCAG 2.5.3) | `e2e/sweeps/a11y.mjs` (+test), `packages/ui/src/Checkbox.tsx`, `Chip.tsx` | Self-test +2, red (missing export) then green; sweep 2 findings → 0 (185 files) |
| 6 | **Button press** (open question 6). Scale to 0.97 over `micro` (100 ms) with `standard` easing via RN `Animated` (native driver); pressed state tracked on press in/out (`testOnly_pressed` still works). Reduce Motion: no scale, the pressed fill only | `packages/ui/src/Button.tsx` | `test/Button.press.test.tsx` (3): the timing case red then green; the other two are guards |

### PROPOSED
- The six hero screens: **P-Welcome, P-Quiz, P-Reveal, P-Home, P-Spends, P-Goals** (no doc names them; the G2 path plus the tabs). Static compositions from `packages/ui` with sample data and placeholder copy, not the app's screens.
- The syncing mark is the clock EntryRow uses for "Waiting to sync" (`text.2`, 14); the spoken text "N-day streak. Saved on this phone, syncing."
- "Syncing" uses `predictToday`'s condition (server hasn't counted today, phone has an entry or mark), not the outbox's per-entry state.
- Reduce Motion on Button keeps the pressed fill and adds no opacity change (components.md §1 says "opacity only"; the fill already shows the press).
- `/storybook` is a route that redirects to `/` outside a Storybook build; `SCREEN_IDS.storybook = null`.

### Concerns
- expo, expo-haptics and expo-symbols still have two peer variants (`@types/node` 24 vs 26 under jest, an optional peer of expo). Not the item asked for; react-native and safe-area-context are single. The mobile jest config already pins `expo-modules-core` for the same reason.
- `storybook.requires.ts` is generated: Metro rewrites it, unformatted, on every Storybook start, which then fails `format:check` if committed. Request below.
- A resume launch now mounts P-Welcome under the flow: its focus effect runs (the flow then takes focus), and if a deleted-account notice and a saved draft both exist, the notice counts as shown. Rare; device check welcome under the quiz.
- `Button` now renders `Animated.createAnimatedComponent(Pressable)`; the a11y sweep only matches `<Pressable>` by name (Button spreads props, so it was skipped before as well).
- No device or theme check here (no emulator); Storybook on the phone is unverified on hardware.

### Requests
- **Orchestrator:** add `apps/mobile/.rnstorybook/storybook.requires.ts` to the root `.prettierignore` (generated file), beside the other generated entries.
- **WS7:** the Home streak chip changed in `HomeScreen.tsx` (one hook, the chip's label and a mark); please review.
- **WS8:** `usePendingStreak` added to `features/rewards/data/pending.ts`; P-Rewards' streak could use it too.

### Commands run after the last change (2026-12-20, Node 24.22.3, pnpm 12.26.0)
See the lane report: clean `pnpm install --frozen-lockfile`; ui lint/typecheck/test (252/252); mobile lint/typecheck/test (907/907, API types, migrations, events); sweep self-tests 43/43; no-score, copy-words, flow-ids, flow-order, a11y all 0; `format:check` clean.

## Shared UI swap in Spends; bills saved on the phone (2026-12-20, branch `ws3/ui-swap`)

1. **Spends uses the `@paisaroll/ui` pieces.**
   - P-Entry and P-Balance use `AmountInput`. Spends' toasts (P-Entry, P-Balance, P-Spends, P-EntryList and the I10 "All caught up" toast in `caught-up.ts`) use the shared `showToast` and appear in the app-wide `AppToastHost`. P-EntryList no longer has its own host.
   - P-Spends uses `VoiceInputBar` with the existing `addBar.*` strings.
   - The rows on P-Spends and P-EntryList are the shared `EntryRow`, through `spends/ui/LocalEntryRow.tsx`. That wrapper turns a `LocalEntry` into the row's text, spoken label, "Waiting to sync" and reject reason (offline-sync §6), and also holds `DayHeading`.
   - `spends/ui/EntryRow.tsx` is deleted: nothing imports it now.
2. **Still in place, because screens outside this lane import them:**
   - `spends/ui/Toast.tsx`: Home, Bills, Goals, You, Rewards, Voice, Statements, EMI and Insights, plus 13 test files through `resetToastForTests`.
   - `spends/ui/AmountField.tsx`: Bills, Goals, Home setup and salary edit.
   - `spends/ui/AddBar.tsx`: Home.
   - P-Spends keeps the Spends-folder `ToastHost`, but only as a bridge. Voice, P-BillEdit, P-GoalEdit, P-Deposit and statement review still fire that store and then return to Spends. Both stores share the `toast` test ID, so two toasts at once would draw twice. No test hits that case.
3. **Bills kept on the phone:**
   - New snapshot key `bills` in `core/outbox/types.ts`.
   - `useBills()` reads and saves the `GET /bills` list through `outbox.snapshot('bills')` / `saveSnapshot`, as `useGoals()` does. P-Bills and the Spends bills block now show the saved list after an offline restart.
   - The list is in the local database, so a sign-out deletes it along with everything else.
   - Out of lane: `features/bills/data/bills.ts` changed, because the task needed it (one hook, same shape as goals). WS8 request 4: `tracker` is confirmed as the key for `TrackerSummary`.
   - **PROPOSED:** the key name `bills`. offline-sync §3 lists the snapshot rows and doesn't name bills yet, so that doc needs a line.

**Evidence:**
- `spends/ui-swap.test.tsx` (4 tests) failed first (4 failed), then passed: caught-up toast in `toast-host`, `entry-amount-box` and `balance-amount-box`, bills snapshot saved, offline restart shows bills on P-Bills and in the Spends block.
- Mutation: the bills cache not saving fails 2 tests (the new one and `bills.test.tsx` offline).
- Mobile jest: 88 suites, 796/796 (792 before plus 4). No existing test changed. Lint, typecheck and Prettier clean.
- `check-api-schema` fails on `main` before and after this branch (`schema.d.ts is stale`). Not touched here.
- Run on Node 22. No device check (no emulator in this session).

**Requests:**
- WS8 and WS7: swap `spends/ui/Toast` for `@paisaroll/ui`'s `showToast`, and drop each `FocusedToastHost`/`ToastHost`. Swap `AmountField` for `AmountInput` (same props) and `AddBar` for `VoiceInputBar` (Home). Change the test files' `resetToastForTests` import too. Once nothing imports them, delete `Toast.tsx`, `AmountField.tsx` and `AddBar.tsx`, and the P-Spends bridge host.
- Docs owner: add `bills` to the snapshot list in offline-sync §3.
- Device: check toasts that fire under a native sheet or modal (noted in the shell requests section).

## WS8 shell requests (2026-12-20, branch `ws3/shell-requests`)

From WS-8.md "Requests > To WS3". Red first for each; WS8's own copies and tests are untouched.

1. **Sheets and the voice modal (screens.md §5):** the root layout presents `entry/new`, `entry/[id]`, `balance` and `cycles` as `formSheet`, and `voice` as `fullScreenModal` (screens.md's legend: "Modal" = full-screen modal). Five `Stack.Screen` lines added after `(auth)`; nothing else in the stack changed. Test: `core/shell/app-overlays.test.tsx` reads each route's native presentation.
   - **PROPOSED:** default sheet detents (full height) and no grabber; every one of these screens already has its own Close. Device check pending (keyboard over the keypad sheets on Android especially).
2. **One app-wide ToastHost:** `core/shell/AppToastHost.tsx`, mounted after the root `Stack`, `bottomOffset` = safe-area bottom + `TAB_BAR_ROOM`.
   - **PROPOSED:** `TAB_BAR_ROOM` = 80 dp (NativeTabs gives JS no height). components.md §33 says "above the tab bar and the add bar"; a screen with a low add bar may still want more room.
   - The host listens to `@paisaroll/ui`'s `showToast`. WS8's `showToast` (and the I10 "caught up" toast) still go through WS8's own store and per-screen hosts until WS8 swaps; the two stores don't share toasts, so nothing shows twice.
   - A toast fired while a native sheet or modal is open draws under it (native layers sit above the root view). Toasts after "Save → back" are fine.
3. **Promoted to `packages/ui`** (string-free: callers pass translated text), each with tests in light and dark:
   - `showToast(text, spoken?)`, `ToastHost` (`bottomOffset`), `TOAST_MS`, `resetToastForTests` (from WS8's `ui/Toast.tsx`; `FocusedToastHost` is not promoted: one app-wide host replaces it).
   - `AmountInput` (keypad variant; from `ui/AmountField.tsx`, same props; digits-to-paise moved inside, 8 digits max as before).
   - `EntryRow` (ListRow entry variant; from `ui/EntryRow.tsx`): takes `title`, `subtitle`, `amount`, `direction`, `accessibilityLabel`, `pendingLabel`, `rejected`, instead of a `LocalEntry`, so the outbox types and the reject-code wording stay in the feature.
   - `VoiceInputBar` (typing only, no mic yet; from `ui/AddBar.tsx`): `label`, `placeholder`, `addLabel`. Keeps the `add-bar-input` and `add-button` test IDs for Maestro.
   - Not built from §33 yet: enter/exit motion, queueing, the action and Close slots, and "longer with a screen reader" (WS8's copy didn't have them either).
4. **`SkeletonBlock paused`:** holds the block still. Screens pass `paused={!useIsFocused()}` (`useIsFocused` from `expo-router`); `packages/ui` stays free of the router.
5. **Sign-out reason `account_deleted`:** `useSession().signOutDeletedAccount(scheduledFor)` forgets the tokens without calling `/auth/logout` (the deletion already revoked every session), sets `signedOutReason = 'account_deleted'` and `deletionScheduledFor` (from `DeletionRequest.scheduledFor`), and returns to the start through `useLeaveWhenSignedOut`. The outbox deletes the local database as for a voluntary sign-out (P-Delete warns about unsynced entries first, PRD §10.7).
   - **PROPOSED:** the reason lives in memory, like the others, so after a restart Welcome shows no banner.
   - Banner copy is in PRD §4.2: "Your account will be deleted on {date}. Sign in before then to keep it." The banner itself goes in WS7's `WelcomeScreen` (request below).

**Evidence:** red then green for each (`app-overlays.test.tsx` 6 failed → 6 passed with the layout change; `account-deleted.test.tsx` 1 failed → passed; the ui tests failed on missing exports; the `paused` test fails with the guard removed). `@paisaroll/ui` 82/82, mobile 573/573 (plus the API-schema, migration and events checks), lint and typecheck clean in both, Prettier clean. Run on Node 22 here (CI uses 24). No device check yet (no emulator in this session).

**Follow-ups for other lanes**
- WS8: swap your `Toast`, `AmountField`, `EntryRow` and `AddBar` for the `@paisaroll/ui` ones, drop the per-screen `FocusedToastHost`s, move `showCaughtUp` to the ui `showToast`, pass `paused={!useIsFocused()}` to `SkeletonBlock`s, and call `signOutDeletedAccount(res.scheduledFor)` after `POST /privacy/delete` in P-Delete.
- WS7: Welcome banner for `signedOutReason === 'account_deleted'` with the PRD §4.2 copy and `deletionScheduledFor` as the date. The other two banners can use the same field (`session_revoked` etc.).


## P-SystemGate (2026-12-20, done by the orchestrator, `ws3/system-gate`)

- `core/shell/system-gate.ts`: an installed version below this platform's `minSupportedAppVersion` must update; `flags.maintenanceMode` pauses the app; an update wins over a pause; no config yet lets the app open; a version it can't read never blocks. `core/shell/SystemGate.tsx`: PRD §12.1's copy, the store link (Play by package name; iOS from `values["store.iosUrl"]`, no button without it) or Retry. `SystemGateBoundary` in the root layout stands in for every route while a gate applies, so nothing gets past it (screens.md names a `/system-gate` modal; rendering in place is the stronger "not dismissible").
- **PROPOSED:** the flag key `maintenanceMode` (PRD §14.2 says `maintenance_mode`; flags are camelCase in the contract), the `store.iosUrl` value, and the body, button and retry lines. Admin-editable gate copy (A-09) isn't delivered to the app yet. WS2: the api's config doesn't publish `maintenanceMode` yet, so the pause can't be switched on until it does.
- Evidence: 14 tests, red first; two mutations caught (version compare reversed: 7 failures; maintenance check inverted: 2). Mobile 580/580, lint and typecheck clean.
- **P-RootWarning not built:** the app has no root or jailbreak signal. Options: a native library (new dependency, needs an ADR), or the api returning Play Integrity's device verdict from device registration (contract change, Android only). Recommendation: the Play Integrity verdict, since the api already decodes it and it adds no dependency; iOS then shows no warning (warn only).
## I10 "All caught up" toast (2026-12-17, done by the orchestrator; found by WS9 writing J12)

- notifications.md I10 "All caught up. {n} spends synced." wasn't built. Now: `core/outbox/caught-up.ts` remembers the spends waiting when a sync couldn't reach the server (`waiting`); at the next `done` it counts those now synced and calls `OutboxOptions.onCaughtUp`, which the root layout wires to the spends toast (`features/spends/caught-up.ts`, strings in the spends table, singular "1 spend").
- **PROPOSED (owner's standing rule, record and build):** it is said only after a sync that failed to reach the server, so an ordinary online save stays quiet; it counts spends only (not income, edits or no-spend marks); a stop (signed out) forgets the list.
- The store gained `pendingSpendIds()` (internal `OutboxStore`, not the public `Outbox`, so screen fakes are unchanged).
- Not done: the `sync_completed` analytics event (its properties `duration_band` and `was_offline_hours` need definitions); the offline banner (no layout in `docs/design`, owner's call).
- Evidence: tracker tests 6/6 and the store and wording tests, red first; two mutations caught (toast with 0 spends; list not cleared, so it repeats). Mobile 555/555, lint and typecheck pass. The provider wiring has no test of its own (a successful push needs the sync tests' fake server); a device run checks it.

## Milestone

**M1 Shell and design system: DONE.** Code, tests, and device checks on an Android emulator and an iOS simulator, in light and dark.
**M2 Platform plumbing: in progress.** Steps 11 (typed API client), 12 (auth screens), the review follow-ups and pass 2, and steps 13 (encrypted outbox, preferences) and 14 (config, telemetry, push-token stub) are done in code and tests (below). Their device check is half done: Android passed (portrait and landscape, light and dark); iOS is blocked (below). Step 15 (Storybook, G1) comes after.

## Done (with evidence)

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | App identity: `PaisaRoll` · `paisaroll` · scheme `paisaroll` · `com.paisaroll.app` (D20) on both platforms · `userInterfaceStyle: automatic` (D8) · portrait. Template code, Expo/React logos, `reset-project.js`, explore tab and web target removed; neutral token-coloured placeholder icon and splash, light and dark (D15) | `apps/mobile/app.json`, `assets/images/` | `npx expo config --type public` |
| 2 | Native tabs Home · Spends · Goals · You (SF Symbols on iOS, Material Symbols on Android, labels always shown). Full-screen flow stubs with no tab bar: `quiz`, `reveal`, `monthly-read`, `check-in`, anchored on the tabs so a link-opened flow closes back to Home | `src/app/(tabs)/`, `src/app/(flows)/` | `app-shell.test.tsx` (10 tests); Android screenshots |
| 3 | `@paisaroll/design-tokens` v0: the brief's exact values; the brand-and-tokens.md §3.4 aliases and dark resolution, labelled **PROPOSED** (owner: "Brief + proposed aliases"); WCAG 2.x contrast for 40 declared pairs × 2 themes; negative tests for violet on lavender (3.5:1) and white on `primary.light` (4.05:1) | `packages/design-tokens` | 92 Vitest tests |
| 4 | `ThemeProvider` follows the phone setting and updates live; `useTheme()`; navigation theme built from tokens; ESLint rejects hex / `rgb()` / `hsl()` / named colour literals in `apps/mobile` and `packages/ui` | `packages/ui/src/theme.tsx`, `src/core/theme/`, `packages/ui/eslint-no-color-literals.js` | `theme.test.tsx`, `navigationTheme.test.ts`; rule checked against a planted file (3/3 literals rejected) |
| 5 | Plus Jakarta Sans 400–800 embedded with the expo-font plugin (no Light or Thin); **₹ (U+20B9) present** with a real outline in every embedded weight, plus `tnum`, so Inter isn't needed; tabular figures on every amount style; font scaling never turned off | `app.json`, `packages/ui/src/fonts.ts` | fontTools check (below); ADR 0301; ₹ visible in the Android Home screenshot; 200% screenshot |
| 6 | `packages/ui`: Text, Button (primary / secondary / text; 48 min; pressed; 0.38 disabled), Card (default / outlined / hero), Screen, AmountText (engine `formatInr` + `amountToWords`), ChipGroup (single-select, radio semantics, check icon), EmptyState, Skeleton. `useReduceMotion()` reacts to live changes | `packages/ui/src` | 40 Jest/RNTL tests; mutation check: 5 planted bugs → 5 failures |
| 7 | Haptics map (Plan §5.5) on iOS and Android, with the global on/off stub `setHapticsEnabled` | `packages/ui/src/haptics.ts` | `haptics.test.ts` |
| 8 | i18n: i18next + react-i18next + expo-localization; per-feature namespaces with type-checked keys; Hindi-ready `Translation<T>`; the convention for WS7/WS8 is in `apps/mobile/README.md` "Strings" | `src/core/i18n`, `src/core/strings` | `i18n.test.ts`; ADR 0300 |
| 9 | jest-expo + RNTL 14, `lint` / `typecheck` / `test` scripts in all three packages; Prettier clean | package.json files | Commands below; ADR 0302 |
| 10 | Device check on Android (API 36 emulator, Pixel 7) and iOS (iPhone 17 simulator, iOS 27.2): light, dark, full-screen flow, about 200% text | `apps/mobile/screenshots/m1/` | Screenshots below |

### ₹ glyph check (2026-12-05)

```
$ uv run --with fonttools python check_glyph.py  (static files from @expo-google-fonts/plus-jakarta-sans 0.4.2)
PlusJakartaSans_400Regular.ttf   ps: PlusJakartaSans-Regular   ₹: True  Version 2.071
PlusJakartaSans_500Medium.ttf    ps: PlusJakartaSans-Medium    ₹: True
PlusJakartaSans_600SemiBold.ttf  ps: PlusJakartaSans-SemiBold  ₹: True
PlusJakartaSans_700Bold.ttf      ps: PlusJakartaSans-Bold      ₹: True
PlusJakartaSans_800ExtraBold.ttf ps: PlusJakartaSans-ExtraBold ₹: True
uni20B9: 2 contours, advance 681 · GSUB has tnum
```

### Commands run after the last change

```
$ pnpm turbo run lint typecheck test --filter=@paisaroll/mobile --filter=@paisaroll/ui --filter=@paisaroll/design-tokens
@paisaroll/design-tokens:test:  Tests  92 passed (92)
@paisaroll/ui:test:      Tests:       40 passed, 40 total
@paisaroll/mobile:test:  Tests:       17 passed, 17 total
 Tasks:    9 successful, 9 total
$ pnpm lint        →  Tasks: 4 successful, 4 total
$ pnpm typecheck   →  Tasks: 4 successful, 4 total
$ pnpm test        →  Tasks: 4 successful, 4 total
$ npx prettier --check packages/ui packages/design-tokens apps/mobile
  (clean except apps/mobile/expo-env.d.ts, which is generated and git-ignored; see Requests)
$ npx expo run:android   →  BUILD SUCCESSFUL in 12m 53s; installed on paisaroll_api36
$ npx expo run:ios --device <iPhone 17>   →  › Build Succeeded · 0 error(s), and 1 warning(s); installed and opened
$ maestro test quiz.yaml / tab.yaml (4 runs)   →  every step COMPLETED; screenshots taken with simctl
```

### Screenshots: Android emulator (API 36)

| Light | Dark |
|---|---|
| ![Home light](../../../apps/mobile/screenshots/m1/android-light-home.png) | ![Home dark](../../../apps/mobile/screenshots/m1/android-dark-home.png) |
| ![Quiz stub light](../../../apps/mobile/screenshots/m1/android-light-quiz.png) | ![Quiz stub dark](../../../apps/mobile/screenshots/m1/android-dark-quiz.png) |
| ![Spends at 200% text](../../../apps/mobile/screenshots/m1/android-light-spends-200pct.png) | ![Goals dark](../../../apps/mobile/screenshots/m1/android-dark-goals.png) |

### Screenshots: iOS simulator (iPhone 17, iOS 27.2)

The tab bar is the system Liquid Glass bar, with SF Symbols that fill when selected. The flows are full-screen modals with no tab bar. Large text is the iOS `accessibility-large` size (about 194%, the closest to 200%).

| Light | Dark |
|---|---|
| ![Home light](../../../apps/mobile/screenshots/m1/ios-light-home.png) | ![Home dark](../../../apps/mobile/screenshots/m1/ios-dark-home.png) |
| ![Quiz stub light](../../../apps/mobile/screenshots/m1/ios-light-quiz.png) | ![Quiz stub dark](../../../apps/mobile/screenshots/m1/ios-dark-quiz.png) |
| ![Spends at large text](../../../apps/mobile/screenshots/m1/ios-light-spends-200pct.png) | ![Goals dark](../../../apps/mobile/screenshots/m1/ios-dark-goals.png) |

On iOS the simulator asks "Open in PaisaRoll?" before opening a `paisaroll://` link; Maestro (master plan §6) taps through it. Real users only see this when following a link from another app.

Found and fixed on the device: unselected Android tabs hid their labels (now `labelVisibilityMode="labeled"`), and a link-opened flow had no screen beneath it (now `unstable_settings.anchor = '(tabs)'`, with a test that fails without it).

## M2 so far (evidence)

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 11 | Typed API client: openapi-fetch + openapi-typescript types generated from `packages/contracts`, committed, with a staleness check; bearer tokens; **single-flight** refresh with rotation (reuse would revoke the session); sign-out when refresh is rejected; no sign-out when offline; tokens in expo-secure-store (this device only); install-scoped `deviceId` in MMKV; one `ApiError` shape; `platformFetch` for Expo's WinterCG fetch | `apps/mobile/src/core/api`, `scripts/check-api-schema.mjs` | 19 tests incl. 5 concurrent requests → 1 refresh (mutation-checked: removing single-flight fails it); `PUBLIC_ROUTES` checked against the contract; ADR 0303 |
| 12 | Auth screens: phone (+91, validation on leaving the field) → one OTP field (iOS `oneTimeCode`, Android SMS Retriever local module, resend countdown, WhatsApp after the 2nd resend, FLAG_SECURE) → consents for new users only (2 required, marketing optional, none pre-ticked; referral pre-filled from the invite link or Play Install Referrer) → name + optional email. Invite route `/r/{code}`; App Links / Universal Links configured for `paisaroll.com/r/` | `src/app/(auth)`, `src/app/r/[code].tsx`, `src/core/auth`, `src/core/session`, `modules/sms-retriever`, `packages/ui` TextField + Checkbox | Jest: new-user flow end to end (two verifies; consents and referral in the second), returning user (no consent screen), invalid number (nothing sent), wrong code (server message shown), WhatsApp after 2 resends, the first step can be closed, an unreadable Keychain means signed out; ADR 0304. **Device check below** |

### M2 step 12 device check

The API has only `/health` so far, so the device check ran against a throwaway local stand-in for the four auth endpoints (not committed), with `EXPO_PUBLIC_API_URL`. Maestro walked phone → code → consents → name → Home on the Android emulator (API 36) and the iOS simulator (iPhone 17, iOS 27.2), in light and dark. Every run reached the stand-in in the agreed order: `send` → `verify` (no consents, 422 `consents_required`) → `verify` with the same code, the two required consents and the referral code → `PATCH /me` → Home. On Android, hardware back on the name step keeps the user there.

The OTP and consent screenshots are blank on purpose: `expo-screen-capture` blocks capture on those screens (FLAG_SECURE on Android).

| | Phone | Code | Consents | Name |
|---|---|---|---|---|
| Android light | ![](../../../apps/mobile/screenshots/m2/android-light-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/android-light-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/android-light-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/android-light-4-profile.png) |
| Android dark | ![](../../../apps/mobile/screenshots/m2/android-dark-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/android-dark-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/android-dark-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/android-dark-4-profile.png) |
| iOS light | ![](../../../apps/mobile/screenshots/m2/ios-light-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/ios-light-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/ios-light-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/ios-light-4-profile.png) |
| iOS dark | ![](../../../apps/mobile/screenshots/m2/ios-dark-1-phone.png) | ![](../../../apps/mobile/screenshots/m2/ios-dark-2-otp.png) | ![](../../../apps/mobile/screenshots/m2/ios-dark-3-consents.png) | ![](../../../apps/mobile/screenshots/m2/ios-dark-4-profile.png) |

Found and fixed on devices, each with a test that fails without the fix:
1. **Every API call failed on device:** the global fetch is Expo's WinterCG implementation, which rejects the `Request` objects openapi-fetch builds. The client now calls fetch with a URL and plain init (`platformFetch`).
2. **"Send code" needed two taps:** the first tap only closed the keyboard. `Screen` now passes taps through (`keyboardShouldPersistTaps="handled"`).
3. **The app could hang on launch** if the Keychain/Keystore can't be read (seen in an unsigned simulator build; real phones can hit it before first unlock). It now treats that as signed out.
4. **No way out of sign-in on iOS:** the first step now has Close. **No way back into a used code:** the name step has no back button, swipe or hardware back.


## M2 review follow-ups and pass 2 (2026-12-11)

Commits `61f2753` (ui) and `c802190` (mobile) on `ws3/mobile-m2`, after merging `main` at `192e715`.

| # | Item | Where | Evidence |
|---|---|---|---|
| R1 | **Consent screen to consents.md §4.1 and PRD §5.4 (release blocker):** itemised notice (what we use and why, never asked for, where data goes, how long, your choices, questions or complaints), Terms and Privacy in the in-app browser, four ticks (18 or older, terms and privacy, account updates required; marketing optional; none pre-ticked; the reason shows while Continue is off) | `src/app/(auth)/consents.tsx`, `src/core/auth/strings/en.ts`, ADR 0305 | `sign-in.test.tsx`: 18+ gate, every notice row, both links open `openBrowserAsync` |
| R2 | Sign-up sends `ageConfirmed: true` and each consent's `documentVersion` (from `GET /config`, `consent.<type>.version`) and `locale`; `consents_required` and `age_confirmation_required` both show the consent screen | `src/core/auth`, `src/core/config` | `consents.test.ts`, `config.test.tsx`, new-user flow test |
| R3 | **Invite code (owner, 2026-12-10; ADR 0200 #3):** 8 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, any case. The field trims, upper-cases and keeps 8 (paste-safe, no native `maxLength`). A bad code shows a hint on leaving the field, is left out, and never blocks sign-up | `src/core/auth/referral.ts`, `consents.tsx` | `referral.test.ts` (look-alikes 0/O/1/I rejected); paste test fails without the cleaner (checked) |
| R4 | `deviceId` is a UUIDv7 (RFC 9562) in secure storage, this device only. Android `allowBackup: false`; a fresh install clears Keychain items an earlier install left behind | `src/core/ids.ts`, `src/core/api/device.ts`, `src/core/install.ts`, `app.json` | RFC 9562 test vector; `device.test.ts`, `install.test.ts` |
| R5 | `signOut` refreshes first, then sends the current refresh token; a forced sign-out (refresh 400/401/403) returns the user to the start; a 5xx keeps the session | `src/core/session`, `src/core/api/auth-fetch.ts` | `sign-out.test.tsx`, `useLeaveWhenSignedOut.test.tsx`, `auth-fetch.test.ts` (late 401, 403, 5xx) |
| R6 | Requests follow the caller's `request.signal` and time out after 15 s; network, timeout and abort are told apart, and only a network failure reads "You're offline" (copy-style §9.2) | `platform-fetch.ts`, `errors.ts` | `platform-fetch.test.ts`, `client.test.ts` |
| R7 | The Keychain is written before the memory cache | `token-store.ts` | A failed write or delete keeps the old cache |
| R8 | Pasted phone numbers (`+91 98765 43210`) and codes are cleaned before any length cap | `src/core/auth/phone.ts` | `phone.test.ts`, paste test |
| R9 | Errors are announced on iOS (`useAnnounce`; iOS has no live regions) | `packages/ui/src/useAnnounce.ts`, TextField, auth screens | `useAnnounce.test.tsx`, `TextField.test.tsx` |
| R10 | Landscape unlocked (CL 65): `orientation: default` | `app.json` | Device check pending (below) |
| R11 | Tests for the used-code back navigation (hardware back on the name step is consumed), a late 401 and `signOut` | `sign-in.test.tsx`, `auth-fetch.test.ts`, `sign-out.test.tsx` | Included above |
| R12 | `onError` and `tint.pressed` in use: Button `destructive` / `destructiveText`, IconButton `standard` / `tonal` / `filled` | `packages/ui` | `Button.test.tsx`, `IconButton.test.tsx`; components.md §0.5 W2, W13, W14 |
| R13 | Reviewed the orchestrator's `PUBLIC_ROUTES` edit (`7112e2b`) and `schema.d.ts`: match the contract; no change | `src/core/api` | Route sync test and the schema staleness check pass |

One existing test changed its input, not its intent: in `client.test.ts` "a missing connection" now throws `TransportError('network')` instead of a raw `TypeError`, because `platformFetch` now classifies transport failures; a raw `TypeError` maps to `unknown`.

### Commands run after the last change (2026-12-11)

```
$ pnpm turbo run lint typecheck test --filter=@paisaroll/mobile --filter=@paisaroll/ui --filter=@paisaroll/design-tokens --force
@paisaroll/design-tokens:test:  Tests  101 passed (101)
@paisaroll/ui:test:      Tests:       62 passed, 62 total
@paisaroll/mobile:test:  Tests:       117 passed, 117 total
 Tasks:    9 successful, 9 total
$ npx prettier --check apps/mobile packages/ui   →  All matched files use Prettier code style!
```

The act() warning seen earlier came from two un-awaited `fireEvent` calls (async in RNTL 14); fixed, and the run above has none.

## M2 steps 13–14 (2026-12-12)

Commits `c83bee4`, `306f0ce` (step 13), `3408828`, `ea8b29c` (step 14) on `ws3/mobile-m2`, after merging `main` at `22d417a` (the `@sentry/cli` build is denied there; both `@sentry/cli` 2.58.6, from `@sentry/bundler-plugins`, and 3.8.0 run their own binary from `@sentry/cli-darwin`, and the lockfile has the Linux x64 and arm64 binaries for both).

| # | Item | Where | Evidence |
|---|---|---|---|
| 13.1 | **Encrypted database per user:** expo-sqlite with SQLCipher, file `user-<id>.db`, a random 256-bit key in the Keychain/Keystore (this device only). Another user's file is deleted first; a lost key starts the file again and says so (`wasReset`, offline-sync §12). Drizzle schema (entries, outbox, sync_meta, snapshots) with drizzle-kit migrations inlined into the bundle | `src/core/db`, `drizzle/`, `scripts/inline-migrations.mjs`, ADR 0306 | `db.test.ts` (6), on `node:sqlite` with a simulated key (`__mocks__/expo-sqlite.ts`); schema-drift test |
| 13.2 | **Outbox writes:** each row and its event in one transaction; unsent events folded (create + update, create + delete, update + update); server-made entries read-only; "No spend today" only on an empty day, once | `src/core/outbox/store.ts` | `store.test.ts` (15) |
| 13.3 | **Sync engine (offline-sync §6–§7, §11, §13):** push oldest first in batches of up to 100; applied, duplicate, rejected and gone; 400 isolates; 401/403 stop; 410 pulls everything again and re-pushes what a restore lost; 413 halves; 429/503 wait for `Retry-After`; 5xx back off with full jitter up to 5 min, and after 5 failures split the batch to set the poison event aside as `stuck` (reported to Sentry by code); events left in flight by a killed app are resent; pull by cursor until `hasMore` is false; unsynced local edits win over a pull | `src/core/outbox/sync.ts` | `sync.test.ts`: 17 scenario tests against a fake `/entries` (scenarios 1, 2, 5, 12, 13, 15, 17–20), plus **40 seeded fault-injection runs** checked against a model of the user's edits (ADR 0008). Planted bugs, each caught: no poison isolation, no in-flight recovery, no 413 halving, a pull overwriting a pending edit, an entry marked synced while an edit is unsent (scenario tests); edits folded into already-sent events, a field lost in update + update (fault-injection runs) |
| 13.4 | **When sync runs (§11):** at launch, 2 s after a change, on foreground, on reconnect (expo-network), every 15 min in the foreground, and when a backoff ends; one run at a time | `scheduler.ts`, ADR 0307 | `scheduler.test.ts` (7) |
| 13.5 | **`useOutbox()`:** opens on sign-in; a voluntary sign-out deletes the database, a forced one keeps it encrypted; `prepareSignOut()` syncs and returns what would be lost | `OutboxProvider.tsx`, `_layout.tsx` | `OutboxProvider.test.tsx` (3) |
| 13.6 | **Preferences (MMKV):** the haptics switch is saved and applied at launch | `src/core/prefs` | `prefs.test.ts` (2); components.md W6, motion-haptics §7.4 |
| 13.7 | The session keeps the user id (names the database and the telemetry identity); a stored session without one asks for sign-in again | `auth-fetch.ts`, `SessionProvider.tsx` | `SessionProvider.test.tsx` and the session tests |
| 14.1 | **Sentry from launch** when `EXPO_PUBLIC_SENTRY_DSN` is set: errors only (no tracing, replay, screenshots, view hierarchy or HTTP payloads), `sendDefaultPii` off; `beforeSend` / `beforeBreadcrumb` keep route templates and the internal user id only, and mask numbers, amounts, emails and tokens; console breadcrumbs off in release | `src/core/telemetry/sentry.ts`, `scrub.ts`, ADR 0308 | `scrub.test.ts` (19), `sentry.test.ts` (3) |
| 14.2 | **PostHog after consent:** EU host; the user UUID is the only identity (bootstrapped, no anonymous id); autocapture, lifecycle, replay, surveys, error capture, flags, remote config and GeoIP off; own MMKV queue. Withdrawing calls `optOut()` at once; sign-out flushes and forgets | `analytics.ts`, ADR 0309 | `analytics.test.ts` (14) |
| 14.3 | **Typed `track()`:** the 77 client events and their properties are generated from events.md §4 and checked in `pnpm test`; values must be codes, bands, lists of codes, counts or booleans; anything that looks like a phone number, email, free text or an exact amount throws in development and is dropped in release | `events.ts`, `scripts/events-catalogue.mjs` | Drift check fails on a removed property (checked) |
| 14.4 | **Consent gating:** `useTelemetry()` reads the `analytics` consent from `GET /consents` (kept on the phone for offline launches), sets it with the notice version from `/config`, and counts pre-sign-up quiz steps anonymously (`POST /metrics/funnel`: step and IST date, no token or id; nothing once signed in) | `TelemetryProvider.tsx` | `TelemetryProvider.test.tsx` (9), including events.md §7 criteria 3 and 4 |
| 14.5 | **Push-token stub:** `registerPushToken()` → `PUT /devices/push-token` | `src/core/push` | `push-token.test.ts` (2) |
| 14.6 | Config client: built in M2 step 12 (`src/core/config`); unchanged | — | `config.test.tsx` |

### Commands run after the last change (2026-12-12)

```
$ pnpm lint        →  Tasks: 8 successful, 8 total
$ pnpm typecheck   →  Tasks: 8 successful, 8 total
$ pnpm test        →  Tasks: 8 successful, 8 total
  @paisaroll/mobile:test: Test Suites: 31 passed, 31 total · Tests: 254 passed, 254 total
$ pnpm --filter @paisaroll/mobile test   (after one more sync test)
  Test Suites: 31 passed, 31 total · Tests: 255 passed, 255 total, and the three checks above
  @paisaroll/mobile:test: API types match openapi.json
  @paisaroll/mobile:test: Database migrations match drizzle/
  @paisaroll/mobile:test: Analytics events match docs/product/events.md (77 client events)
  @paisaroll/ui:test:     Tests: 62 passed, 62 total
$ pnpm format:check  →  All matched files use Prettier code style!
$ pnpm install       →  exit 0
```

### Device check (2026-12-12 and 2026-12-14): Android done; iOS to do

One native build covers the review follow-ups and steps 13–14 (`expo-web-browser`, SQLCipher, expo-network, Sentry, PostHog). Android: `expo run:android` debug build on the emulator (API 36). Metro pointed `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_SENTRY_DSN` at a throwaway local stand-in (not committed), so nothing left the machine; `EXPO_PUBLIC_POSTHOG_KEY` was unset.

- **Sign-up, light and dark portrait:** Maestro walked phone → code → consents → name → Home. The stand-in saw `otp/send` → `otp/verify` with no consents (400 `consents_required`) → `GET /config` → `otp/verify` with `terms_privacy`, `account_updates` and `ageConfirmed: true` → then, with the bearer token, `GET /consents`, the outbox's first pull `GET /entries` (no cursor, `limit=500`) and `PATCH /me`.
- **Encrypted database:** `files/SQLite/user-<id>.db` starts with random bytes, not `SQLite format 3`, and has no readable table names. The key is in SecureStore (Android Keystore); the MMKV file next to it holds only the owner's internal user ID.
- **`allowBackup`:** the installed package's flags are `DEBUGGABLE HAS_CODE ALLOW_CLEAR_USER_DATA`, with no `ALLOW_BACKUP`.
- **Screen capture:** on the code and consent screens the window flags include `SECURE`, and screenshots come out black. The screenshots of those two screens were taken with the two `usePreventScreenCapture()` calls commented out locally for that pass, then restored (`git status` clean).
- **`expo-modules-core`:** three peer variants are installed; the Android bundle contains one (Requests 12).
- **Sentry:** native init works. Across 12 clean installs it sent only release-health `session` envelopes; none held the planted phone number, name, code or tokens. Each carries a random per-install `did` (open question 13).
- **Found:** in landscape, Android opens its full-screen keyboard over the auth fields (open question 14). The grey row on the first consent screenshot is Android's focus highlight: Maestro types with key events, which leave touch mode.
- **Sign-up, light and dark landscape (2026-12-14):** the same walk, phone → code → consents → name → Home, in both themes, with the same calls at the stand-in. Eight more `session` envelopes; none held the planted data. Two flow fixes, neither an app fault: after a cold boot under load, an emulator "Pixel Launcher isn't responding" dialog covered Home, so the flow now taps Wait. In landscape, reaching the ticks on the long consent notice takes more swipes, so the scroll timeout is now 60 s.
- **Found (design):** in landscape the auth screens use the full width, so lines in the consent notice run to about 105 characters. Proposed: cap the content width on wide screens. This is for the design owner; nothing is changed.

Still to do: a retake of the dark portrait phone step (it caught Home again before the sheet was drawn; the flow now waits for the animation, and the landscape pass shows that screen in dark), then iOS in light and dark, portrait and landscape. Screenshots are committed with the full set.

## Test IDs for Maestro (2026-12-16, WS9 request)

ADR 0900: flows select by `testID` only. Added, with no change in behaviour:
- `ChipGroup` takes `testID`; each chip gets `<testID>-<value>` (2 tests in `Chip.test.tsx`).
- Auth: `phone-submit`, `consents-age`, `consents-terms`, `consents-updates`, `consents-marketing`, `consents-submit`, `profile-submit`.
- Quiz (WS7): `quiz-city-*`, `quiz-selfHealth-*`, `quiz-familyHealth-*`, `quiz-term-*`, and `quiz-<field>-chips-zero` / `-chips-unknown` for each amount's None (or Nothing yet) and Not sure chips.
- Suggested goal (WS8): `goal-suggested-start`, `goal-suggested-later`.

## Next

1. Finish the device check: all of iOS and the dark portrait phone retake on Android (above; blocked).
2. M2 step 15: Storybook on the device, with the components and static hero-screen compositions (gate G1).
3. When WS7 asks: promote AmountInput, StepProgress, Disclaimer, BottomSheet, ConfirmSheet and the provisional chip into `packages/ui`; review WS7's `app-shell.test.tsx` edit once it is on `main`.

## Blocked

- **Device check (iOS):** on 2026-12-14 the pods installed and the Xcode build got about 400 files in. Then the Mac idle-slept on battery for four hours, because the build ran in the background and the app's keep-awake hold was refused. On waking, the load reached about 360 with swap nearly full, so I stopped. Needs the owner: the Mac on power and kept awake (or allow the keep-awake hold), with about 12 GB free. The generated `apps/mobile/ios/` (2.7 GB, git-ignored) is kept, so the next build resumes where this one stopped.

## Open questions

1. **Theme aliases and dark resolution** (brand-and-tokens.md §3.4): built and labelled PROPOSED, pending sign-off.
2. **Android "celebrate" haptic:** Plan §5.5 says "one success" on Android. `expo-haptics` can only do that through `notificationAsync`, which Expo says uses the older Vibrator API on Android. **Proposed:** keep it (one short success), or use `AndroidHaptics.Confirm`.
3. **Shell placeholder copy** (tab empty states, flow stubs) is PLACEHOLDER until `docs/product/copy-style.md` lands.
4. **Play Install Referrer format:** PROPOSED as `code={CODE}` (the code format itself is decided, R3).
5. **Legal pages:** consent links PROPOSED as `https://paisaroll.com/terms` and `/privacy`. consents.md §11 also asks for three links (withdraw, rights, Board) that have no URLs yet; the notice shows them as text.
6. **Button press:** a 0.97 scale while pressed with no transition, so it doesn't animate over 100ms as components.md §1 describes. **Proposed:** add the timed transition with the Storybook work in M2.
7. **Company and grievance officer** in the notice are placeholders until legal supplies them.
8. **Notice text vs version:** the notice text ships in the app, but its version comes from `GET /config`. A version bump without an app release would record a version whose text the user never saw. **Proposed:** serve the notice text with its version, or bump the version only with a release.
9. **Resync window (offline-sync §13):** after a 410, the app re-pushes a lost entry only if its date is on or after the earliest entry the full pull returned. If the server ever returns a window rather than everything, older entries might be lost; if it returned nothing, nothing is re-pushed (an entry is never wrongly marked `id_conflict`). **Proposed:** the pull response states the window it covers (Requests 10). `id_conflict` regeneration (Proposed in the spec) is not built.
10. **Haptics switch through sign-out:** kept, because it belongs to the phone (motion-haptics §7.4, **Proposed**).
11. **Analytics on an offline sign-out:** events still queued are dropped with the identity. **Proposed:** accept (analytics only).
12. **Render errors:** errors caught by Expo Router's error boundary may not reach Sentry. **Proposed:** report them from the root error boundary with the device-check build.
13. **Sentry install ID before sign-in:** the crash-free-sessions KPI (plan §3) needs Sentry release-health sessions, and the native SDK puts a random per-install ID (`did`) on the sessions it sends before sign-in. The app can't strip it from JS. The owner's rule is "no user before sign-in" (2026-12-10). Options: (a) treat it as a pseudonymous install ID, not a user, and keep sessions (**Proposed**); (b) turn session tracking off and measure crash-free sessions another way. Also to check: whether native error events before sign-in carry the same ID as `user.id`. No error was triggered on the device.
14. **Android landscape keyboard:** in landscape on a phone, Android opens its full-screen keyboard over the auth fields, hiding the title and the code screen's resend timer while the user types. This is the platform default. **Proposed:** keep it. If design wants the screen visible, `TextField` can set React Native's `disableFullscreenUI`.

## Release gates

- **Sentry legal basis (owner, 2026-12-10):** Sentry runs from launch, scrubbed (no user ID before sign-in, internal ID only after; IP not stored; no name, number, amount or token). Legal confirms the basis before release.
- **Consent notice:** legal signs off the §4.1 notice text, the company name and the grievance officer.
- **Vendor project settings (observability.md §5–6, Proposed):** Sentry server-side scrubbing and "don't store IP addresses" on (native crashes don't pass through the app's `beforeSend`); PostHog "discard client IP" on. Owner or WS2 sets them before release.
- **Source maps:** the Sentry Expo plugin and Metro config for uploads come with the CI work (infra/cicd.md §6); without them, release stack traces are minified.

## Owner decisions for M2 (2026-12-10)

- **Sentry:** from launch, scrubbed, as in Release gates.
- **PostHog:** the distinct ID is the user UUID, set only after analytics is allowed. No install ID and no PostHog identity before sign-up.
- **Order:** outbox (13) and config + telemetry (14) first, then Storybook (15).
- **Invite code:** 8 characters from ADR 0200's alphabet, case-insensitive; trim, upper-case, max 8; never block sign-up.

## Owner decisions for M2 (2026-12-06)

- **Sign-up order:** verify the OTP first, without consents. If the server answers that consents are required (a new user), show the consent screen and verify again with the same code, sending the consents and the referral code. Returning users never see the consent screen.
- **Consents:** `terms_privacy` and `account_updates` are required at sign-up; `marketing` is optional.
- **Referral code:** an optional field on the consent step, pre-filled from the invite link or the Play Install Referrer, and sent with verify.
- **Consent document version:** from `GET /config` (built, R2).

## Notes for the team

- **iOS builds need an Apple team** now that the app has the Associated Domains entitlement: `expo run:ios` refuses to build without one, even for the simulator. Until D14's Apple account exists, use the unsigned/ad-hoc simulator build in `apps/mobile/README.md`.

## Requests (contract-change)

1. ~~`pnpm-workspace.yaml` `@parcel/watcher` build~~: done on `main` (`allowBuilds`).
2. **`.prettierignore`:** add `apps/mobile/expo-env.d.ts` (written by `expo start`, git-ignored), so a local `pnpm format:check` stays clean.
3. ~~Review of `packages/design-tokens` v0~~: done in contracts pass 2.
4. ~~`consents_required` error~~: done in pass 2 (400).
5. **`GET /config`:** versions are done; still wanted: the document URLs (Terms, Privacy, and the withdraw, rights and Board links of consents.md §11), and the notice text with its version (open question 8).
6. **paisaroll.com `.well-known` files** (D17): `assetlinks.json` for `com.paisaroll.app` (App Links for `/r/*`) and `apple-app-site-association` with `applinks` and `webcredentials` for the app (Universal Links, and iOS one-time-code autofill from the domain-bound SMS line).
7. **SMS template:** the server's Android SMS must end with the app hash (`getAppHash()` in `modules/sms-retriever`; differs for debug, release and Play-signed builds). The iOS line is `@paisaroll.com #<code>`.
8. **screens.md route names and the invite field:** screens.md names the routes `/(auth)/consent` and `/(auth)/name` (built: `consents`, `profile`), and puts the invite code on P-Name (also PRD §5.10 #6), while PRD §5.4 and the owner put it on P-Consent. The app follows the owner; the docs need aligning.
9. **Follow-ups not built yet:** back on P-Consent should return to P-Welcome (WS7's route); the re-consent screen for a MAJOR notice bump; the force-update screen; certificate pinning; dark `error.strong` resolves to `error`, so the destructive pressed fill matches its rest fill in dark.
10. **Pull window (contract):** `GET /entries` with no cursor states the date window it covers, so a resync can tell a lost entry from one outside the window (open question 9).
11. **pnpm skills approval:** `pnpm install` lists `expo-sqlite` as "awaiting approval" for its agent-skills folder (not a build script). WS3 left it unapproved; root config decides.
12. **`expo-modules-core` twice:** the install has peer variants of the same version (three, by the device check). Jest pins one (`jest.config.js`). The Android bundle contains one, so no fix is needed if the iOS bundle agrees.

## Screen and error events, statement upload event (2026-12-20, branch `ws3/screen-events`, from `ws3/shell-requests`)

Asked for by the orchestrator. No new dependency, no contract change.

| # | Deliverable | Where | Evidence |
|---|---|---|---|
| 1 | **`screen_viewed`** (events.md §4.1): sent each time the focused route changes, from the root navigator (`useScreenViews()` in `app/_layout.tsx`). `screen_id` is the screens.md P-ID for the route pattern (Expo Router segments, `index` dropped), never the URL or its params; `entry` is the screen before (null at launch). It also sets the common `screen_id` property, so later events carry the current screen | `core/telemetry/screens.ts` | `screens.test.tsx`: every route file is in the table; every P-ID is in screens.md; Balance → Entry gives two events, a param change none |
| 2 | **`error_shown`** hook: `useErrorShown({ code, retryable } \| null)` sends once per code while shown, with the current `screen_id`; a code that isn't snake_case (old server text, anything personal) goes as `unknown` | `core/telemetry/screens.ts` | `screens.test.tsx` (2) |
| 3 | **`statement_upload_started`** (events.md §4.4): sent when P-StmtUpload opens, with `from` from the route's `?from=` when it's `add_sheet`, `suggestion` or `setup`; anything else is left out. The Spends add sheet opens it with `?from=add_sheet` | `features/statements/StmtUploadScreen.tsx`, `features/spends/SpendsScreen.tsx` | `upload-events.test.tsx` (5) |

Found on the way: with the React Compiler on, reading then writing a module variable in one effect sent the new screen as `entry` (the read was moved after the write). The swap is now one function call (`enterScreen`); the test caught it.

### PROPOSED / open

- The quiz route maps to no screen (steps live in one route; `quiz_step_completed` counts them), and `r/[code]` is a redirect. P-Setup covers both `/setup` and `/you/salary`. In-screen bottom sheets that aren't routes (P-AddSheet, P-AnalyticsCard, P-NotifPrime, the parser prompt) don't send `screen_viewed`.
- Two routes in a row with the same P-ID (e.g. `/entry/new` then `/entry/[id]`) send one event.
- `entry` is the previous screen only; `push` / `deep_link` aren't told apart yet.
- Request to WS7: open P-StmtUpload with `?from=add_sheet` from Home's add sheet and `?from=setup` from P-Setup (both still open `/statement/upload`, so `from` is left out).

### `error_shown` wired per screen (orchestrator's decision, 2026-12-20)

No shared component (no layout for one): each screen calls `useErrorShown()` in its existing error branch, so the event goes only when the error is drawn. `errorShownOf(e)` gives the API's `code`; `retryable` is true for no connection, time-outs, 429 and 5xx. An offline state drawn as an error is `network`. Form checks (an invalid number, a missing amount, "needs salary and balance") are not errors and send nothing.

| Screen | Error branch | Test |
|---|---|---|
| P-Phone, P-OTP (code and resend), P-Consent, P-Name | the `error` text under the form (`app/(auth)/*.tsx`) | `core/auth/error-shown.test.tsx` (5) |
| P-Spends (and Home, which uses the same card) | `MoneyCard` `card-error` (error, or offline with nothing saved) | `features/spends/error-shown.test.tsx` (6) |
| P-CyclePicker, P-EntryList (past cycle), P-Balance | the offline/error rows; the save failure | same file |
| P-StmtUpload | not a PDF (`not_pdf`), over 10 MB (`too_large`), no notice version (`unknown`), the upload's API code (never its message) | `features/statements/error-shown.test.tsx` (3) |
| P-StmtReview | Apply failing | same file |

P-VoiceText has no server error state: its messages ("couldn't find an amount", "before your last salary cycle") are form checks, so nothing is sent. Mutation check: the money card's call removed (2 fail); P-OTP's failure not recorded (1 fail).

The statements tests are in their own file: in `statements.test.tsx`, any test placed after the last one ("names the choose, submit, use and apply buttons for Maestro", which unmounts by hand) can't find the screen. That test isn't changed; worth a look by its owner.

### Requests: `error_shown` for other features' screens (owners to add `useErrorShown` in these branches)

| Owner | Screen | Error branch |
|---|---|---|
| WS8 (goals) | P-Goals | `features/goals/GoalsScreen.tsx:49` |
| WS8 (goals) | P-GoalDetail | `features/goals/GoalDetailScreen.tsx:42`, `:145`, `:178` |
| WS8 (goals) | P-GoalEdit | `features/goals/GoalEditScreen.tsx:298`, `:311`, `:349` |
| WS8 (goals) | P-Deposit | `features/goals/DepositScreen.tsx:170` |
| WS8 (bills) | P-Bills | `features/bills/BillsScreen.tsx:73`, `:93`, `:306` |
| WS8 (bills) | P-BillEdit | `features/bills/BillEditScreen.tsx:232` |
| WS7 | P-Home (save-plan card) | `features/home/HomeScreen.tsx:306` |
| WS7 | P-Setup | `features/home/SetupScreen.tsx:167` |
| WS7 | P-Setup (edit) | `features/home/SalaryEditScreen.tsx:155` |
| WS7 | P-Plan | `features/bridge/PlanScreen.tsx:51` |
| WS7 | P-Level | `features/bridge/LevelScreen.tsx:42` |
| WS7 | P-PlanInputs | `features/bridge/PlanInputsScreen.tsx:93`, `:158` |
| WS7 | P-Reveal | `features/reveal/RevealScreen.tsx:122` |

### Commands run after the last change (2026-12-20)

```
$ cd apps/mobile
$ npx tsc --noEmit                      → exit 0
$ npx eslint . --max-warnings 0         → exit 0
$ pnpm test
Tests:       599 passed, 599 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (77 client events)
$ pnpm format:check (repo root)         → All matched files use Prettier code style!
```

## Lane C: one shared UI kit, shell requests closed (2026-12-20, branch `ws3/ui-kit-complete`, from `main` 25bfd6e)

| # | What | Where | Evidence |
|---|---|---|---|
| 1 | Promoted to `@paisaroll/ui`, tokens only, tests in light and dark: `QuizAmountInput` (quiz variant, with `QuizAmountValue`/`QuizAmountInputStrings`), `EmiAmountInput` (EMI variant, was WS8's `SliderField`), `Slider` + `nearestIndex`, `StepProgress`, `Disclaimer`, `Heading`, `BottomSheet`, `ConfirmSheet` (new `destructive` prop: confirm is the filled destructive Button, components.md §13), `ProvisionalChip`, and `SCRIM_OPACITY` (0.4, **PROPOSED**). The destructive Button variant already existed | `packages/ui/src/*`, `packages/ui/test/*` (8 new files) | 35 new tests failed first (missing exports), then pass; ui 118/118 |
| 2 | Every feature imports Toast, AmountInput (all three variants), VoiceInputBar, EntryRow and the item-1 components from `@paisaroll/ui`. Local copies deleted (10 files). The per-screen `ToastHost`/`FocusedToastHost` mounts are gone: the root `AppToastHost` is the one host and the ui store the one store (also closes WS7's "toast shows twice" concern). ConfirmSheet's `destructive` is on: delete entry (3 places), delete bill, delete goal, delete statement data, log out, delete account, Start again | `apps/mobile/src/features/**` (imports and call sites) | No existing test changed; mobile 792/792 after the swap |
| 3a | `(onboarding)` route group for P-Intro and P-Welcome (a card in the root stack), so a signed-out launch to either no longer warns "(flows) uses presentation fullScreenModal but is the first screen". URLs and screen ids unchanged (screens.md already lists `/(onboarding)/…`) | `app/(onboarding)/`, `app/_layout.tsx`, `core/telemetry/screens.ts` | `core/shell/launch-presentation.test.tsx`: red (the warning) then green |
| 3b | `/phone?from=login|skip|save` (**PROPOSED** values): `phoneHref()` and `readPhoneFrom()`; Welcome, Intro, the quiz's Do it later and the reveal's Save my plan pass it. P-Phone doesn't act on it yet | `core/auth/phone-from.ts` | `core/auth/phone-from.test.tsx` (red then green) |
| 3c | `Screen`: `keyboardDismissMode="on-drag"` | `packages/ui/src/Screen.tsx` | `Screen.test.tsx` +1, red then green |
| 3d | `GestureHandlerRootView`: **not added**. Nothing imports react-native-gesture-handler; the Slider uses responder props and works without it. Add it with the first gesture-handler user | — | `grep` |
| 3e | MMKV mock: already met by `jest.setup.ts` (per-id stores across `createMMKV`, `getBoolean`); pinned with a test. `draft-store.test.ts` still has its own older mock (a test file: left alone) | `core/mmkv-mock.test.ts` | 4 tests (characterisation: green on first run) |
| 3f | Launch gate owner (**PROPOSED**, owner to confirm): WS3 owns the shell that runs it (`app/(tabs)/index.tsx`, the root layout, `useLeaveWhenSignedOut`); WS7 owns the rules it applies (`features/home/launch.ts`: intro seen, draft resume) | — | — |
| 4 | auth-fetch passes the server's `error.reason` with the code (`onSignedOut(code, reason?)`, the reason only when the body has one). `useSession().signedOutDetail` keeps it; `endedOnAnotherPhone(session)` is true only for `session_revoked` + `signed_in_elsewhere`, for Welcome's "another phone" banner | `core/api/auth-fetch.ts`, `core/session/SessionProvider.tsx` | `session-end-reason.test.ts` (2), `session-end.test.tsx` (3), red then green |
| 5 | **PROPOSED:** `account_deleted` + `scheduledFor` survive a restart: written to secure storage (this device only) by `signOutDeletedAccount`, restored on a signed-out launch, cleared when P-Welcome shows the banner (`signedOutNoticeShown()`), on sign-in, and on reinstall (install-scoped key) | `core/session/signed-out-notice.ts`, `SessionProvider.tsx`, `core/install.ts`, `features/intro/WelcomeScreen.tsx` (one effect) | `deleted-notice.test.tsx` (5), red then green |
| — | `schema.d.ts` regenerated: `main`'s copy missed `/insights/year` and `pendingCoins`, so the mobile test script's staleness check failed before any change here | `core/api/schema.d.ts` | `check-api-schema.mjs` passes |

### Kept, and why
- `features/spends/ui/Toast.tsx`, `features/quiz/ui/Slider.tsx`, `features/quiz/ui/nearestIndex.ts`: one-line re-exports of `@paisaroll/ui`, because existing tests import these paths (`resetToastForTests` in 13 test files, `Slider.test.tsx`, `model/scales.test.ts`). No copy of the component is left in them.
- `features/spends/ui/EntryRow.tsx`: now only maps a `LocalEntry` and its reject code to the ui `EntryRow`'s text (plus `DayHeading`, `rejectKey`).

### Concerns
- **Two copies of react-native-safe-area-context** (same version, different pnpm peer sets): the app and `@paisaroll/ui` resolve different ones, so a ui component calling `useSafeAreaInsets()` finds no provider and throws. The promoted BottomSheet uses `SafeAreaView edges={['bottom']}` instead (bottom inset + 16, as before). Device check needed (sheet padding over the home indicator, both platforms). A `moduleNameMapper`/dedupe is a root-config change for the orchestrator.
- **Resume launch still warns:** a signed-out launch that resumes an unfinished quiz or reveal still replaces Home with `(flows)`, which then warns. Two fixes in the root layout (presentation from the navigation state) failed: the options are computed from the state before the replace. Left as is.
- **The API doesn't send `reason` yet.** `ErrorResponse` has no `reason` field and `session_revoked` is thrown without one (`revokedReason` is only stored). Request below.
- **The a11y sweep reads `apps/mobile/src` only**, so components moved to `packages/ui` leave its view. Run by hand on `packages/ui/src`: 0 findings in the promoted files; 2 in older ones (`Checkbox.tsx`, `Chip.tsx`, a `Pressable` whose label comes through props).
- The toast now draws under a native sheet or modal (WS3 lane note from the first ToastHost change); screens that showed a toast from their own host inside a formSheet now rely on the root host.
- Device and theme checks: none here (no emulator); the orchestrator's batch run covers them.

### Requests
- **WS2 + contract owner:** add optional `reason` to `ErrorResponse.error` (additive) and send it with `session_revoked` (`signed_in_elsewhere`, `signed_in_again`, `admin_revoke`, `deletion_requested`, …), per auth-sessions.md §10.
- **WS7:** build Welcome's "You logged in on another phone" banner on `endedOnAnotherPhone(useSession())`; decide whether P-Phone acts on `from`.
- **WS9:** extend `e2e/sweeps/a11y.mjs` to `packages/ui/src`.
- **Orchestrator:** dedupe react-native-safe-area-context (root config); move `SCRIM_OPACITY` into design-tokens once signed off.

## Lane C: notification links, taps, link log, no-spend mark state (2026-12-22, branch `ws3/links-and-taps`, from `ws9/batch-5` 7e2e1bc)

No new dependency, no contract change. Not checked on a device (the orchestrator runs the batch).

### Every link in notifications.md

`core/shell/notification-links.test.tsx` opens each one from a cold start and over an open screen, and fails if notifications.md gains a link that isn't in its table.

| Link (`paisaroll://`) | Notification | Screen (screens.md) | Route file (`src/app/`) |
|---|---|---|---|
| `add` | N12 | P-AddSheet | `add.tsx` (**new**) |
| `balance` | N10 | P-Balance | `balance.tsx` |
| `bills/{id}` | N07, N08 | P-BillEdit (see Docs conflict) | `bills/[id].tsx` |
| `check-in/{weekId}` | N14 | P-CheckIn, the current week | `(flows)/check-in/[weekId].tsx` (**new**) → `(flows)/check-in.tsx` |
| `goals/{id}` | N15 | P-GoalDetail | `goals/[id]/index.tsx` |
| `home` | N09 | P-Home | `home.tsx` (**new**) → `(tabs)/index.tsx` |
| `insights/money-type/reveal` | N16 | P-MoneyTypeReveal | `insights/money-type/reveal.tsx` |
| `invite` | N18 | P-Referral | `invite.tsx` |
| `level-up` | N20 | P-LevelUp (Home if the level didn't rise, or it was already shown) | `(flows)/level-up.tsx` |
| `monthly-read/{cycleId}` | N11, and N09/N10 merged | P-MonthlyRead for that cycle (the API sends its start date) | `(flows)/monthly-read/[cycleId].tsx` (**new**) → `(flows)/monthly-read.tsx?cycle=` |
| `rewards` | N17, N19 | P-Rewards | `rewards/index.tsx` |
| `rewards/streak` | N13 | P-StreakSheet | `rewards/streak.tsx` |
| `you/help` | N03 | P-Help | `you/help/index.tsx` |
| `you/privacy/export` | N04 | P-Export | `you/privacy/export.tsx` |

### Built

| # | What | Where | Evidence |
|---|---|---|---|
| 1 | The four missing routes. `check-in` and `monthly-read` pass `from=push`, which both screens already read. `home` goes back to the Home already open (a redirect stacked a second copy of the tabs). `add` is the sheet itself, since it was only state inside Home and P-Spends: same component, rows and events as P-Spends; without a tracker it goes Home | `app/add.tsx`, `app/home.tsx`, `app/(flows)/*/[…].tsx`, `core/telemetry/screens.ts` | `notification-links.test.tsx` (42; the new routes red first) |
| 2 | `useNotificationTaps()` in the root layout: cold start and warm taps, `paisaroll://` only, through the router, once per tap. Anything else is ignored with `notification_link_ignored <kind>` | `core/push/notification-taps.ts`, `notification-responses.ts` | `notification-taps.test.tsx` (11). Mutations: 7 guards removed one at a time, each fails a test |
| 3 | `link received: <path>` for each link, the launch link included, only when `EXPO_PUBLIC_APP_ENV` is `local`, the name both nightlies set (there is no `EXPO_PUBLIC_E2E`). Uses `console.warn`, as `sync_failed` does: the app has no other logger | `core/telemetry/received-links.ts` | `received-links.test.tsx` (5) |
| 4 | `FlowPlaceholder.tsx` deleted; it had no test. Its two strings (`common.close`, `flows.stubBody`) went with it | `core/shell/`, `core/strings/en.ts` | typecheck |
| 5 | `storybook.requires.ts` ignored by Prettier | `.prettierignore` | `format:check` |
| 6 | `outbox.noSpendSyncState(day)`: `pending` (also when stuck, like an entry), `synced`, `rejected`, or null when never marked on this phone | `core/outbox/{types,store,OutboxProvider}` | `store.test.ts` +2, `sync.test.ts` +1, red first |

Outside the lane's paths, because the above needs it: one line in `features/spends/testing/memory-outbox.tsx` (the fake must implement the new `Outbox` method) and a stub in `jest.setup.ts` (`home.test.tsx` and `you.test.tsx` replace `expo-notifications` without the hooks the root layout now calls).

### PROPOSED

- **A tap while signed out** waits until sign-in and its screens are done, then opens only if the account last signed in on this phone comes back. Another account, or none known, drops it. The last account's id (nothing else) is kept in MMKV `paisaroll.push`, through sign-out.
- **`/add` replaces itself** with the chosen screen, so closing that screen goes to Home, not back to the sheet.

### Docs conflict

- **N07/N08:** screens.md lists them as an entry to P-Bills, but `paisaroll://bills/{id}` is P-BillEdit's route, which has no "Mark paid", while N08 v2 says "Tap to mark it paid". The link opens P-BillEdit, as the route table says. The owner to choose: keep it, or send `paisaroll://bills`.

### Requests

- **WS9:** the iOS nightly doesn't capture the app's own log (Android's logcat step does), so item 3 can't settle the iOS case until it does, e.g. `xcrun simctl spawn <udid> log stream` for the app's process, kept with the other logs.
- **WS8:** `usePendingStreak` can use `outbox.noSpendSyncState(today) === 'pending'`.
- **WS8:** P-MonthlyRead marks the read as opened only when it has no `cycle`, so Home's card stays after the N11 push opened the newest read.
- **Owner / WS2:** N03 goes to a phone that was just signed out, so its link to Help waits for sign-in. Should Help open signed out?
- **WS6:** the push has no account id, so a notification left in the tray by an earlier account opens in the account signed in now (its bill or goal is then not found).
- **Orchestrator:** `notification_opened` (events.md) is still not sent; the tap handler has its `kind` and `variant`. `core/shell/TabPlaceholder.tsx` and the shell strings for it have no users left either. Delete them?

### Found, not fixed: signing back in can crash Home

Signing out and back in as the **same account** without restarting the app can throw "Access to closed resource" from Home. `OutboxProvider` keeps the closed outbox in state, and its `userId` matches again at sign-in, so screens read the closed database until the new one opens. Reproduced in Jest with the real outbox and the tap handler stubbed out, so it isn't from this lane; not tried on a device. It is on the path of item 2's "opens after sign-in". Likely fix: clear `open` in the effect's cleanup in `core/outbox/OutboxProvider.tsx`. `notification-taps.test.tsx` uses the in-memory outbox, so it doesn't cover this.

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/mobile lint        → exit 0
$ pnpm --filter @paisaroll/mobile typecheck   → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 121 passed, 121 total
Tests:       1094 passed, 1094 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (78 client events)
$ node e2e/sweeps/no-score.mjs    → 204 files, 8539 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 204 files, 2237 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 68 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 193 files, 0 findings
$ pnpm format:check               → exit 0
```

## Batch 7, lane A: art runtime, credits and Lottie (2026-12-22, branch `ws3/art-runtime`)

Base: `origin/ws9/batch-6`. Dependency commit for lanes B and C: `d86733ab3939a4d398530cfed6b2bed79f66e846`.

### Built

| # | What | Where | Evidence |
|---|---|---|---|
| 1 | `react-native-svg` 15.16.0 and `lottie-react-native` ~7.5.2, at the versions in Expo SDK 58's list | ADR 0312, 0313 | lockfile, `licences.json` |
| 2 | `<Lottie>`: plays once; `plays` repeats it but never past 5 s; Reduce Motion shows the last frame or `stillFrame`; pauses in the background and while `paused`, then carries on; decorative without a label | `packages/ui/src/Lottie.tsx` | `Lottie.test.tsx` (11), red first |
| 3 | `<ArtImage>`: light and dark sources, fixed shape, fade of `short`, instant under Reduce Motion, decorative without a label | `packages/ui/src/ArtImage.tsx` | `ArtImage.test.tsx` (6), red first |
| 4 | Credits: `credits.json`, `art-credits.mjs --check` in the mobile `test` script, `credits:generate` for `docs/design/asset-credits.md`, "Art and animation" on Licences | `apps/mobile/{assets/art,scripts}`, `LicencesScreen.tsx` | `art-credits.test.mjs` (5), `you-followups.test.tsx` (+1), red first |
| 5 | Three animations: success tick (2.0 KB, 1.4 s), loading dots (2.0 KB, 1.4 s), listening pulse (12.4 KB, 4.7 s). No masks, mattes, images, text or expressions. The tick is in the toast for a saved entry, 24 wide, once. The other two aren't placed | `assets/art/lottie/`, `Toast.tsx`, `EntryScreen.tsx` | `saved-tick.test.tsx` (2), `Toast.test.tsx` (+1), red first |
| 6 | `bundle-size.mjs` totals `assets/art/` and fails above 4 MB | `e2e/sweeps/` | `bundle-size.test.mjs` (+2), red first |

**Art size:** 18 KB of 4,096 KB, credits file included.

**Licence:** the Lottie Simple License (FL 9.13.21) was read at lottiefiles.com/page/license, and each file's own page says "Free to use under the Lottie Simple License". It allows commercial use and changes. Changed files must keep the same licence. The files are used unchanged.

Outside the lane's paths, because the items need it: `features/spends/EntryScreen.tsx` (passes the tick to the toast) and its test; `e2e/sweeps/bundle-size*` (item 6); one line in `.prettierignore` (formatting would multiply the Lottie files' size); `packages/ui/package.json` and `packages/ui/{stories,test}`.

### PROPOSED

- **`paused` is set by the screen**, as `SkeletonBlock`'s is: `packages/ui` doesn't know about navigation or scrolling. The background is handled inside `<Lottie>`.
- **No tick on "Saved. Waiting to sync"**: the entry isn't on the server yet.
- **"Art and animation" comes first** on Licences, above the long package list.

### Requests

- **Orchestrator:** motion-haptics.md §2 rule 1 and §3 (no decorative motion when a spend is saved) and §10 ("No Lottie file is commissioned") now disagree with conflict-log 97 and this lane's brief. The brief was followed; the doc needs a line.
- **Orchestrator:** conflict-log rows 97–100, which the ADRs cite, aren't on this branch's base.
- **Voice's lane:** "Saved 2 spends" (`VoiceTextScreen.tsx`) has no tick; pass the same `<Lottie>` as `showToast`'s third argument if it should.

### Not checked

Playback on a phone. The tests use a stand-in for the native player, and the files were looked at in lottie-web. The app needs a new development build for the two native modules.

### Commands run after the last code change (2026-12-22, Node 24.24.0)

```
$ pnpm --filter @paisaroll/ui test             → 366 passed, 366 total
$ pnpm --filter @paisaroll/ui lint, typecheck  → exit 0
$ pnpm --filter @paisaroll/mobile lint, typecheck → exit 0
$ pnpm --filter @paisaroll/mobile test
Test Suites: 128 passed, 128 total
Tests:       1152 passed, 1152 total
API types match openapi.json
Database migrations match drizzle/
Analytics events match docs/product/events.md (81 client events)
Art credits match assets/art (3 files)
$ node e2e/sweeps/no-score.mjs    → 202 files, 8596 strings checked, 0 findings
$ node e2e/sweeps/copy-words.mjs  → 202 files, 2244 strings checked, 0 findings
$ node e2e/sweeps/flow-ids.mjs    → 76 flow files, 0 unknown IDs
$ node e2e/sweeps/flow-order.mjs  → 3 configs, 0 problems
$ node e2e/sweeps/a11y.mjs        → 202 files, 0 findings
$ node --test 'e2e/sweeps/*.test.mjs' → 51 passed, 0 failed
$ node e2e/sweeps/bundle-size.mjs apps/mobile/dist → android 7.1 MB, ios 6.0 MB of 10.0 MB; art 18 KB of 4096 KB
$ node scripts/licences.mjs --check dist → match the build (87 packages)
$ node apps/admin/scripts/check-api-schema.mjs → match
$ pnpm format:check               → exit 0
```

## iOS sheets: a sheet that stays below the screen (`ws3/ios-sheets-fix`, from `ws9/batch-7` 0cf9d36, 2026-12-22)

**Seen (iOS 51034253077, WS-9.md):** P-StreakSheet, P-FreezeSheet and P-Privacy's required-consent sheet opened with their dim backdrop and no sheet, in some openings and not others. People see this too: it isn't only Maestro. (`add-sheet` in the same run was a different fault: the tap hit the tab bar.)

**Cause, from the code; not reproduced on a device.** `BottomSheet` gave the sheet new animated nodes twice while it opened: from `opacity` to `translateY` when the Reduce Motion setting was read, and to a new `translateY` when `onLayout` measured the sheet. React Native 0.88 compares nodes by identity, so each was a swap, and on the new architecture iOS doesn't undo what the old node last wrote to the view (`RCTPropsAnimatedNode restoreDefaultValues` returns early). Depending on timing, the sheet can keep "one sheet down" or "invisible". The backdrop's nodes never change, and it always shows. The slide came in 51ad532 (batch 6); batch 5 had none of these failures. Android's nightly turns animations off, so it only fades there.

Not the cause: the toast host, `Loaded`, Lottie and `ArtImage`. None of them is inside the Modal on the required-consent sheet, which failed too.

**Fix (`packages/ui/src/BottomSheet.tsx`):** the scrim's and the sheet's nodes are made once per opening, and the sheet has none until the setting is known. `onLayout` is gone.

**PROPOSED:** the slide's distance is the window's longer side, not the sheet's height. Same duration and curve; a short sheet moves faster over the part you see.

**Tests, red first (`motion.test.tsx`):** the sheet moves by the same nodes from start to end, whatever its layout reports; nothing is animated on it until the setting is known.

**Still open:** an iOS run on this branch (Rewards, Screens rewards, J13). `AnimatedRows`, `SegmentedControl` and `ProgressFill` also build their distance from `onLayout`; no failure has been seen there, so they are unchanged.

## Q21: GWP-ASan off in store builds too (`ws3/t2-gwpasan-store`)

The owner approved conflict-log row 106, question 21. `plugins/with-e2e-gwp-asan.js` now sets `android:gwpAsanMode="never"` in every Android build, not only when `E2E_CLEARTEXT=1`. This stops the rare Hermes crash at launch (T2, Hermes #2225). Store builds lose GWP-ASan's memory-bug reports. Revisit at the next React Native upgrade, or once Hermes fixes #2225.

**Test, red first:** the store-build case in `with-e2e-gwp-asan.test.mjs` asked for no manifest change. It now asks for one, as row 106 decided. It failed against the old plugin (`actual: 'undefined', expected: 'function'`) and passes now: 3 of 3.
