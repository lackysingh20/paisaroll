# QA

Quality, performance and release records. The owner is WS9 (wave 3). Until then, other workstreams add their test notes here, and WS9 consolidates them.

- **Strategy:** `docs/engineering/testing.md`
- **End-to-end flows:** `e2e/` (Maestro)
- **Load tests:** `load/` (k6)

## What lives here

| File (planned) | Contents |
|---|---|
| `device-matrix.md` | Phones and OS versions we test on, mid- and low-end Android first. Cold start under 2 s; app size under 30 MB |
| `accessibility-audit.md` | WCAG 2.2 AA audit in light and dark themes: TalkBack, VoiceOver, 200% text, Reduce Motion |
| `masvs-checklist.md` | OWASP MASVS L1 results |
| `load-test-reports/` | k6 runs. Target: 500 rps with p95 under 300 ms |
| `release-checklist.md` | Play closed beta → production and TestFlight → App Store steps, including the business release gates |
| `store-listing/` | Listing copy, screenshots, data-safety and privacy answers |
| `test-plans/` | Feature test plans, including the G2 usability test with 5 target users |

## Rules

- Every UI change is checked on an Android emulator and an iOS simulator, in light and dark themes, with screenshots in the PR.
- A bug fix starts with a failing test that reproduces it.
- Never delete, skip or weaken a test to make it pass.
