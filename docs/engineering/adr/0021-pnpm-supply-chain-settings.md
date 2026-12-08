# ADR 0021: pnpm supply-chain settings

- **Status:** Accepted
- **Workstream:** Orchestrator

**Decision:** `pnpm-workspace.yaml` sets the three settings Semgrep's `package_managers.pnpm` rules ask for (CI's Semgrep job in `.github/workflows/ci.yml`):

| Setting | Value | Effect |
|---|---|---|
| `minimumReleaseAge` | `10080` (7 days) | pnpm installs a version only once it is 7 days old. Setting it explicitly makes it strict: pnpm fails instead of falling back to a newer version. Semgrep refuses anything shorter (1 and 3 days were tried) |
| `trustPolicy` | `no-downgrade` | pnpm fails if a version has weaker publish trust (trusted publisher, provenance) than a release published before it: a sign of a taken-over package |
| `blockExoticSubdeps` | `true` | Only direct dependencies may come from git or tarball URLs. This is pnpm 12's default; it is written out for Semgrep |

pnpm applies all three to every lockfile entry on each install, not only when resolving.

**Exceptions** (exact versions only, so a later version gets no pass):
- `minimumReleaseAgeExclude`: the 105 lockfile entries published 2026-12-01 to 2026-12-04, before the rule came in. All are older than 7 days by 2026-12-11; delete the list after that date. The alternative, re-resolving the lockfile, would have moved 105 packages (Babel, Expo and others) to older versions across every workstream.
- `trustPolicyExclude`: `eslint-import-resolver-typescript@3.10.1`. pnpm calls it a high-risk downgrade because 4.3+, published earlier, carries provenance. 3.10.1 is the 3.x maintenance release (2025-04-21) by the same maintainer, required by Expo's `eslint-config-expo` 58, and used only for linting.

**For workstreams:** a dependency version under 7 days old will not install. If a fix can't wait, ask the orchestrator for an exact-version entry in `minimumReleaseAgeExclude`, with the reason. Never turn the settings off, and never set `trustLockfile`, which skips the lockfile checks.

**Checked:** a fresh clone installs with `pnpm install --frozen-lockfile`; Semgrep 1.188.0 (CI's pinned image, `p/default`) reports no pnpm findings.
