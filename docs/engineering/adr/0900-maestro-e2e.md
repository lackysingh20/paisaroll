# 0900: Maestro for end-to-end flows, nightly on GitHub-hosted runners

- **Status:** Proposed (WS9). Needs the owner's acceptance, then WS4's nightly workflow.
- **Date:** 2026-12-16

**Context.** WS9 brief M1 and testing.md §2.4 call for the plan §11 flow and one flow per drivable journey (J1–J20) on an Android emulator and an iOS simulator. Master plan §6 names Maestro. testing.md §7 asks for an ADR before it's added. §2.4 leaves the runner choice open: GitHub-hosted runners (free, because the repo is public: C9, conflict log 68) or Maestro on EAS Workflows (alpha, $0.05 a test).

**Decision.**

**Tool:** Maestro CLI **2.14.0** (Apache-2.0; the latest tag on 2026-12-16).
- It's a developer tool installed on the runner, not an app or workspace dependency.
- Flows are YAML in `e2e/flows/`, one folder per journey.

**Selectors:** `testID`s only, never visible text (testing.md §2.4). A missing ID is a request to the screen's owner.

**Runner:** GitHub-hosted, in a nightly workflow on `main` and on every release candidate, not on each PR.
- Android runs on `ubuntu-latest` with KVM and the SDK emulator.
- iOS runs on `macos-latest` with a simulator build (`expo prebuild` and `xcodebuild` for the simulator; no signing).
- WS4 owns the workflow file. This ADR gives the job outline only.

**Backend:** the local Compose stack started in the job, with the OTP test adapter. It accepts a fixed code for listed test numbers only (testing.md §6). Staging is used only for release candidates.

**Offline steps:** Maestro can't switch the network on iOS simulators. Those steps use the debug-only network switch proposed in testing.md §2.4, which WS3 needs to add.

**Consequences.**
- Zero runner cost while the repo is public. If it goes private, revisit: macOS minutes count at 10×.
- No EAS dependency for testing, and no EAS project is needed to run flows.
- Nightly-only means a broken flow is found the next morning, not on the PR. Release candidates always run.
- Simulator builds take time; the job is expected to take about 30–45 minutes (an estimate; measure on the first runs).

**Rejected.**
- **Maestro on EAS Workflows:** alpha, paid per test, and it needs the EAS project, which doesn't exist yet.
- **Detox:** needs native test code and a heavier setup per platform; master plan §6 names Maestro.
- **Appium:** slower, flakier, and needs a server.
