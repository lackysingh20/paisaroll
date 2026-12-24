# Screen states and the flows that check them

> **Status:** draft 1, 2026-12-26 · Owner: WS9 (lane E)
> **Sources:** the States column of [screens.md](../../product/screens.md) and the state rules in [prd-v1.md](../../product/prd-v1.md) §3.2. The app's code was read only to find test IDs. Journeys are in [journey-coverage.md](journey-coverage.md).

Each cell names a flow in `e2e/flows/`, or a code that says why there is none. **Bold** flows are new in this draft and haven't run on a device yet. "–" means screens.md doesn't give that screen that state. The Offline column is Android only, as Maestro can't switch the network off on iOS. For iOS, `j12-no-server/` and `j13-no-server/` (branch `ws9/e2e-ios-no-network`) check an api that can't be reached.

## Why a cell has no flow

| Code | Reason |
|---|---|
| U1 | **Loading** shows for as long as one request takes, against an api on the same machine: too short for Maestro to catch reliably, and a flow that sometimes sees it would be a flake. The app's tests cover the skeletons and their one "Loading" label |
| U2 | Needs the config request to fail at launch; the app's launch tests cover it |
| U3 | Needs `min_supported_version` or `maintenance_mode` changed on the server, which would stop every flow after it |
| U4 | The other validation messages: the app's own tests |
| U5 | No answer makes the engine fail (journey-coverage.md, A5) |
| U6 | This cycle's list is read from the phone, so it looks the same offline. A closed cycle offline is in the app's tests |
| U7 | Needs a code sent first. Each test number gets few sends (3 in 10 minutes), and every one of the four is used up to its limit or locked. A fifth number would allow it |
| U8 | Shown once, in the middle of a longer flow. Cutting the network there would change what that flow checks |
| U9 | The screen gives no words of its own for this state: it shows the saved or zero figures |
| E5 | **A server error.** A flow can't make the real api answer 500 without test-only code in it. The app's tests cover "Something went wrong on our side" |
| W1 | Shown by the system, or too briefly for a picture |
| W2 | The screen blocks screen capture on purpose, so its picture is black on Android |
| W3 | Shown once, or only with an account or a statement the screenshot pass doesn't have |
| W4 | Simulators have no microphone |
| W5 | Setting up a tracker earns coins, so no account in the run has an empty history |
| W6 | A code to a new number would need a fifth test number |
| W7 | Needs the export job's file and its 7-day expiry: the api's tests |
| W8 | The pages open in the phone's own browser |
| N1 | Not built in V1 |
| G3 | **Gap, needs an account the run doesn't have** at that point |

## The matrix

**Dark mode:** "S" means the screenshot pass takes the screen in the dark theme. It keeps a picture for a person to look at; nothing compares it.


### Shell and account

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Splash | – | – | every launch | U1 | U2 | U2 | W1 |
| P-SystemGate | – | – | U3 | – | U3 | – | W1 |
| P-RootWarning | – | – | N1 | – | – | – | N1 |
| P-Intro | `j01-first-open/` | – | `j01-first-open/` | – | – | – | S |
| P-Welcome | – | – | `j11-session-expired/`, `j13-delete/` | – | – | – | S |
| P-Phone | `j01-first-open/` | – | `j11-returning/` | – | `prd-gap/14` | `j01-phone-offline/`, `prd-gap/02` | S |
| P-OTP | `j01-first-open/` | – | `j11-returning/` | U1 | `j01-otp-errors/` | U7 | W2 |
| P-Consent | `j01-first-open/` | – | `j09-referral/` | – | U7 | U7 | W3 |
| P-Name | `j01-first-open/` | – | `j14-export/` | – | U7 | U7 | W3 |

### Assessment

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Quiz1 to P-Quiz5 | `j01-first-open/` | – | `j01-quiz-branches/`, `prd-gap/12` | – | `j20-under-18/`; the rest U4 | **`screen-states/11`** | S |
| P-Reveal | `j01-first-open/` | – | `j01-first-open/`, `j03-provisional/` | U1 | U5 | **`screen-states/11`** | S |
| P-HowCalc | – | – | `prd-gap/06` | – | – | – | S |
| P-Plan | – | G3 | `plan/01`, `prd-gap/06` | U1 | – | **`screen-states/10`** | S |
| P-PlanInputs | – | – | `j15-plan-inputs/` | U1 | E5 | `j15-offline-save/` | S |
| P-Level | – | G3 | `home/02` | U1 | – | – | S |
| P-LevelUp | – | – | `j07-salary-day/` | – | – | – | S |

### Home

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Home | `j01-first-open/` | `j02-skip-path/` | `home/01`, `home/03` | U1 | – | `j12-offline/02` | S |
| P-Setup | `j02-skip-path/` | – | `j15-salary-change/` | – | E5 | `prd-gap/03` | S |
| P-FirstSpend | `j01-first-open/` | – | – | – | – | U8 | S |
| P-NotifPrime | `j01-first-open/` | – | – | – | – | – | W3 |
| P-AnalyticsCard | `j01-first-open/` | – | – | – | – | U8 | S |

### Spends

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Spends | – | **`screen-states/06`**; not set up `prd-gap/11` | `spends/`, `j08-balance-outdated/` | U1 | – | `j12-offline/02` | S |
| P-AddSheet | – | – | `j04-daily-habit/` | – | – | **`screen-states/02`** | S |
| P-Entry | – | – | `j04-daily-habit/`, `j04-delete-entry/` | – | `j04-refund/` | `j12-offline/` | S |
| P-VoiceText | – | – | `j19-voice-text/` | U1 | `j19-examples/`; microphone W4 | **`screen-states/10`** | S |
| P-Balance | – | – | `j08-balance-outdated/` | – | E5 | `prd-gap/03` | S |
| P-EntryList | – | **`screen-states/06`** | `j04-investment/02` | U1 | – | U6 | S |
| U7 | Needs a code sent first. Each test number gets few sends (3 in 10 minutes), and every one of the four is used up to its limit or locked. A fifth number would allow it |
| U8 | Shown once, in the middle of a longer flow. Cutting the network there would change what that flow checks |
| U9 | The screen gives no words of its own for this state: it shows the saved or zero figures |
| P-CyclePicker | – | **`screen-states/06`** | `insights/06` | U1 | – | **`screen-states/02`** | S |
| P-StmtUpload | – | – | `j10-statement/` | U1 | `prd-gap/07` | `prd-gap/03` | S |
| P-StmtPattern | – | – | `j10-statement/` | U1 | E5 | – | W3 |
| P-StmtReview | – | – | `j10-statement/` | – | E5 | U8 | W3 |
| P-Bills | – | **`screen-states/06`**; EMIs `prd-gap/10` | `j17-bills/` | U1 | – | **`screen-states/02`** | S |
| P-BillEdit | – | – | `j17-bills/` | – | **`screen-states/12`** | **`screen-states/08`** | S |

### Goals

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Goals | – | `prd-gap/04` | `j16-goals/`, achieved `prd-gap/05` | U1 | – | **`screen-states/01`** | S |
| P-GoalDetail | – | – | `j16-goals/`, `j16-take-out/` | U1 | – | **`screen-states/01`** | S |
| P-GoalEdit | `j01-first-open/` | – | `j16-goals/` | – | **`screen-states/12`** | **`screen-states/08`** | S |
| P-Deposit | – | – | `j16-goals/`, `j16-goal-date/` | – | U4 | The other validation messages: the app's own tests |

### Insights and reads

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Insights | – | **`screen-states/07`** | `insights/` | U1 | – | **`screen-states/04`** | S |
| P-Bucket | – | U9 | `insights/02`, `insights/05` | U1 | – | U9 | S |
| P-CategoryMap | – | – | `insights/02` | – | – | **`screen-states/04`** | S |
| P-DayMap | – | **`screen-states/07`** | `insights/` | U1 | – | **`screen-states/04`** | S |
| P-MoneyType | – | **`screen-states/07`** | `j06-money-type/` | U1 | – | – | S |
| P-MoneyTypeReveal | `j06-money-type/` | – | `insights/07` | – | – | – | S |
| P-Grade | – | **`screen-states/07`** | `j07-fourth-read/02` (held) | U1 | – | – | S |
| P-MonthlyRead | – | short read `insights/04` | `j07-monthly-read/` | U1 | – | **`screen-states/10`** | S |
| P-Share | – | – | `prd-gap/01`, `insights/08` | – | – | – | S |
| P-CheckIn | – | `j05-freeze/` | `j05-checkin/` | U1 | – | `j05-checkin-offline/` | S |

### Rewards

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Rewards | – | – | `rewards/`, pending `j04-held-coins/` | U1 | – | **`screen-states/03`** | S |
| P-CoinHistory | – | W5 | `rewards/`, `j16-goal-coins/` | U1 | – | **`screen-states/03`** | S |
| P-Themes | – | – | G3 | U1 | – | **`screen-states/03`** | S |
| P-FreezeSheet | – | – | `j05-freeze/` | – | G3 | G3 | S |
| P-StreakSheet | – | – | `rewards/` | – | – | – | S |
| P-BadgeSheet | – | locked `rewards/02` | earned `rewards/03` | – | – | – | S |
| P-Referral | – | `you/07` | `j09-referral/02` | U1 | – | **`screen-states/03`** | S |

### You

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-You | – | – | `you/01` | U1 | – | `j12-offline/02` | S |
| P-ProfileEdit | – | – | `you/02` | – | `you/02` | **`screen-states/05`** | S |
| P-PhoneChange | – | – | W6 | – | W6 | W6 | W2 |
| P-Reminders | – | – | `you/03` | – | – | **`screen-states/05`** | S |
| P-Privacy | – | – | `you/04`, `you/08` | U1 | – | **`screen-states/05`** | S |
| P-Export | – | – | requested `j14-export/`; ready and expired W7 | U1 | E5 | **`screen-states/05`** | S |
| P-Delete | – | – | `j13-delete/`, unsynced `j13-unsynced-warning/` | – | E5 | **`screen-states/05`** | W2 |
| P-Help | – | – | `you/05` | U1 | – | **`screen-states/10`** | S |
| P-FAQ | – | – | `you/05` | U1 | E5 | **`screen-states/10`** | S |
| P-Legal | – | – | `you/06` | – | – | W8 | S |
| P-Licences | – | – | `screens/07` | – | – | **`screen-states/10`** | S |
| P-EMI | – | – | **`screen-states/10`** | – | – | – | S |

### Plus

| Screen | First time | Empty | Filled | Loading | Error | Offline | Dark |
|---|---|---|---|---|---|---|---|
| P-Plus, P-PlusActive | – | – | N1 | – | N1 | N1 | N1 |

## Totals

66 rows. 268 cells apply: 186 have a flow or a picture, 5 are gaps (G3), and 77 have a reason why not.

## Where the app and the docs differ

PRD §3.2 says every action that needs the server is **disabled with "Needs internet"** when offline. On these screens the button stays on, and the message comes after the tap. Nothing fails silently, so the flows check the message the app gives. Which of the two is right is a question for the owner.

| Screen | Offline today |
|---|---|
| P-CategoryMap | Save stays on, then "You're offline. Connect to the internet to move categories." |
| P-ProfileEdit | Save stays on, then a line above it |
| P-Delete | Send code stays on, then a line under it |
