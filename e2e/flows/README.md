# End-to-end flows (Maestro)

One folder per journey in [journeys.md](../../docs/product/journeys.md). The tool and runner are in ADR 0900 (accepted). Coverage and what each journey waits on: [journey-coverage.md](../../docs/qa/test-plans/journey-coverage.md).

| Flow | Journey | Backend |
|---|---|---|
| `j01-first-open/` | J1: intro → quiz → reveal → sign in → setup → suggested goal → first spend → reminders prompt | local Compose stack |
| `j02-skip-path/` | J2: skip the quiz → sign in → setup with salary → Find your money level → quiz | local Compose stack |
| `j15-plan-inputs/` | J15: change the emergency fund in plan inputs and see what changed. Runs after J1 on the same device | local Compose stack |
| `j20-under-18/` | J20 step 1: age 16 in the quiz is blocked and the draft is cleared | none |

`common/` holds subflows: `quiz.yaml` (synthetic answers) and `sign-in.yaml`.

## Rules

- Select by `testID` only, never visible text (testing.md §2.4). A missing ID is a request to the screen's owner.
- Sign in with the local Compose stack's test numbers and fixed code (`OTP_TEST_NUMBERS`, `OTP_TEST_CODE`; testing.md §6). The flows pass `TEST_PHONE` and `OTP_CODE` as env values. They are synthetic, and the stack's test adapter sends no SMS.
- Each flow that starts a journey uses `clearState`, so flows don't depend on each other, except J15, which needs J1's signed-in state.

## Checks that run without a device

```bash
maestro check-syntax e2e/flows/common/*.yaml e2e/flows/j*/*.yaml   # Maestro 2.14.0
node e2e/sweeps/flow-ids.mjs                                       # every id: exists in the app
```

`flow-ids.mjs` fails when a flow selects an ID the app no longer has. It can't tell whether the screen shows that ID at that moment; only a device run can.

## Running on a device

```bash
docker compose -f infra/docker/compose.yml up -d     # api with the test numbers
maestro test e2e/flows                               # config.yaml picks the j*/ folders
```

The app must point at the local api (a development build). The nightly workflow is WS4's (ADR 0900).

**Not yet run on a device.** These flows have only passed the two checks above. The first emulator run will shake out timing (waits, keyboard, scrolling).
