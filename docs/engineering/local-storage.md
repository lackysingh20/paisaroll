# What the app keeps on the phone, and every shape it has had

An app update must read what the last version saved. This lists every store and key with its version history, from git (first build 6 Dec 2026). The tests are in `apps/mobile/src/core/db/local-storage-upgrades.test.ts`.

**When you change a stored shape**

1. Read the old shape too, or migrate it. Never drop a change that hasn't synced.
2. Add a row here and a test that writes the old shape by hand.
3. The database changes only through a new migration (`pnpm --filter @paisaroll/mobile db:generate`). Never edit a migration that phones have run: they won't run it again. Once a version with a new migration is released, copy the migration into `core/db/testing/shipped-migrations.ts`.

## The encrypted database (`user-<user id>.db`)

| Version | Since | Change |
|---|---|---|
| `0000_freezing_kronos` | 12 Dec (306f0ce2) | `entries`, `outbox`, `sync_meta`, `snapshots`. The only migration so far |

The columns are the same since, but some values inside them changed:

| Where | Since | Change | Reading the old shape |
|---|---|---|---|
| `outbox.op` | 22 Dec (265b3fcd) | `goal.deposit` added | Older rows don't have it. A version from before 22 Dec would not send one, so don't downgrade |
| `snapshots` `coins` | 20 Dec (20597ec3) | `pendingCoins` added, optional | Missing counts as none held |
| `snapshots` `plan` | 25 Dec | First written: `data` holds what P-Plan loads (assessment, plan, quiz answers; `null` without a quiz). `{}` once the answers or the tracker were saved and the plan was not read again | No older shape |
| `snapshots` `coinHistory`, `deposits:<goal id>` | 25 Dec | First written: the pages of `GET /coins/history` read so far, and one goal's `GET /goals/{id}/deposits` | No older shape |

A snapshot is a server answer (`streak`, `coins`, `coinHistory`, `referrals`, `tracker`, `plan`, `goals`, `deposits:<goal id>`, `bills`) and is fetched again as soon as there is internet. Offline after an update, a screen can get the old shape. So a new field in one of those answers has to be optional for the app.

## Secure storage (Keychain, Keystore)

| Key | Since | Shape | History |
|---|---|---|---|
| `paisaroll.session.v1` | 6 Dec | Tokens, expiry, `userId` | `userId` added 12 Dec (c83bee4d). Without it, the app asks for sign-in again. That version had no offline data, so nothing is lost |
| `paisaroll.device.v1` | 11 Dec | Device id | 6 to 11 Dec it was `deviceId` in the MMKV store `paisaroll.device`. That isn't read any more: such a phone gets a new id and signs in again, as above |
| `paisaroll.dbkey.v1` | 12 Dec | The database key, hex | One shape |
| `paisaroll.quizDraftKey` | 11 Dec | The quiz draft's key | One shape |
| `paisaroll.signedOutNotice.v1` | 20 Dec | Reason and erase date | One shape |

## MMKV

| Store | Key | Since | History |
|---|---|---|---|
| `paisaroll.install` | `installed` | 11 Dec | One shape. A phone without it (6 to 11 Dec) counts as a new install and signs in again |
| `paisaroll.db` | `owner` | 12 Dec | One shape |
| `paisaroll.config` | `appConfig.v1` | 11 Dec | One shape |
| `paisaroll.prefs` | `haptics.enabled` | 12 Dec | One shape |
| `paisaroll.telemetry` | `consent.analytics` | 12 Dec | One shape: `<user id>:granted` or `:withdrawn` |
| `paisaroll.analytics` | PostHog's own keys | 12 Dec | Written and read by its SDK. Emptied the moment the user signs out or withdraws, offline too |
| `paisaroll.referral` | `pending`, `installReferrerChecked` | 6 Dec | One shape each |
| `paisaroll.push` | `lastAccount` | 22 Dec | One shape |
| `paisaroll.onboarding` | `introSeen` | 11 Dec | One shape |
| `paisaroll.quiz` | `draft` (encrypted) | 11 Dec | `v: 1`, one shape. Anything else is deleted, and so is a draft past its expiry |
| `paisaroll.you` | `export.<user id>` | 20 Dec | One shape |
| `paisaroll.home` | `lastVisit` | 16 Dec | One shape |
| `paisaroll.home` | `prompt.*.<user id>` | 16 Dec | `due` or `done` |
| `paisaroll.home` | `seen.monthlyRead`, `seen.levelDown`, `seen.inviteCard`, `seen.statementSuggestion`, `seen.moneyTypeReveal`, each `.<user id>` | 16 to 23 Dec | One shape each |
| `paisaroll.home` | `seen.levelUp.<user id>` | 16 Dec | Since 22 Dec (c51c4e10) each assessment also has its own key, `seen.levelUp.<user id>.<assessment id>`. The old key is still read |
