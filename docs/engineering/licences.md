# Open-source licences

> Status: **Proposed**, 2026-12-26 (lane S). No list existed before this one, so the owner, with counsel, has to confirm both tables. An engineering list, not legal advice.

Every package that production code can reach in `pnpm-lock.yaml` is listed by licence in [`THIRD-PARTY-NOTICES.md`](../../THIRD-PARTY-NOTICES.md). `node e2e/sweeps/licences.mjs` fails when one is missing there, is listed under the wrong licence, or has a licence this page doesn't allow. After a dependency change, run it with `--write` to update the list.

"Production" here is wide: everything below a `dependencies` entry, including build tools such as Metro and the Sentry CLI that never reach a phone. What the app really ships, with the licence texts, is the shorter list on the app's licences screen ([ADR 0802](adr/0802-bundled-licence-list.md)). Everything on that list is in the "Allowed" table.

## Allowed

Permissive: they ask us to keep a notice, or nothing at all. In "A OR B", one allowed side is enough. In "A AND B", both must be allowed.

| Licence | What it asks |
|---|---|
| `MIT` | Keep the notice |
| `ISC` | Keep the notice |
| `BSD-2-Clause` | Keep the notice |
| `BSD-3-Clause` | Keep the notice; don't use the authors' names to promote |
| `Apache-2.0` | Keep the notice and any NOTICE file; say what was changed |
| `BlueOak-1.0.0` | Keep the notice, or a link to it |
| `Python-2.0` | Keep the notice |
| `OFL-1.1` | Fonts: keep the notice; don't sell the font by itself |
| `0BSD` | Nothing |
| `CC0-1.0` | Nothing |
| `Unlicense` | Nothing |

## Exceptions

One package each (or a family, with `*`), under a licence that isn't allowed in general. None of them is in the app that ships.

| Package | Licence | Why it is fine here |
|---|---|---|
| `lightningcss` | `MPL-2.0` | A build tool, used unmodified. The licence covers changes to its own files, and we make none |
| `lightningcss-*` | `MPL-2.0` | Its binary for each platform |
| `@sentry/cli` | `FSL-1.1-MIT` | Uploads source maps at build time. Source-available, not open source: it forbids only offering a competing product |
| `@sentry/cli-*` | `FSL-1.1-MIT` | Its binary for each platform |
| `caniuse-lite` | `CC-BY-4.0` | Browser data read at build time. Credit: [caniuse.com](https://caniuse.com), through [browserslist](https://github.com/browserslist/caniuse-lite) |

A new dependency that fails the check needs either another package or a row here, agreed with the owner in its ADR. Never add GPL, AGPL or SSPL code, or a package with no licence, without counsel.

## Not covered by the check

- **The statement parser's Python packages.** `uv.lock` holds no licences, and the parser isn't installed where the check runs.
- **Native iOS and Android libraries** (Hermes, the SDKs' own), fonts and art. Fonts and art are in ADR 0311 and [`asset-credits.md`](../design/asset-credits.md).
- **Tools we only run,** such as k6 ([ADR 0901](adr/0901-k6-load-tests.md)).
- **Whether a package's own `license` field is true.** The check believes it.
