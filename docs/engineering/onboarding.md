# From a fresh computer to a green gate

_For a new developer. Follow it top to bottom; every command runs from the repo root unless it says otherwise. At the end, every check CI runs on the code has passed on your computer. Written from a real first set-up on Linux, 2026-12-24, and its install steps run again in an empty Ubuntu 24.04 on 2026-12-26; not yet tried on a Mac or on Windows. What should differ there is in [§6](#6-on-a-mac) and [§7](#7-on-windows)._

## 1. Install the tools

| Tool | Version | Check | Notes |
|---|---|---|---|
| Git | any recent | `git --version` | |
| Node | 24 | `node --version` | With [nvm](https://github.com/nvm-sh/nvm#installing-and-updating): open a new terminal after installing it, then `nvm install 24`. With fnm: `fnm install 24`. An older Node earlier on your PATH is the usual cause of an "Unsupported engine" message |
| pnpm | 12.26.0 | `pnpm --version`, **inside the repo** (after §2's `cd`) | `corepack enable`, which comes with Node 24. The version comes from `package.json`; outside the repo you see the newest one instead. The first run downloads it, and may ask you first |
| Docker | running | `docker info` | [Docker Desktop](https://docs.docker.com/get-started/get-docker/), or Docker Engine on Linux. The api's tests start a Postgres 17, and the local stack runs in it. An installed Docker that isn't started fails the api's tests |
| uv | any recent | `uv --version` | [Install it](https://docs.astral.sh/uv/getting-started/installation/), then open a new terminal. Runs the statement parser's tests. It fetches Python 3.13 itself if you don't have it |

Allow about 15 GB of disk and 8 GB of memory. The app on an emulator also needs the Android SDK and JDK 17, or Xcode: see [apps/mobile/README.md](../../apps/mobile/README.md). The gate below needs neither.

## 2. Get the code

```bash
git clone https://github.com/lackysingh20/paisaroll.git
```

```bash
cd paisaroll
```

```bash
pnpm install --frozen-lockfile
```

Then read [CLAUDE.md](../../CLAUDE.md) (the working rules) and [the docs index](../README.md) (what to read for each kind of task). No `.env` file or account is needed for anything on this page.

## 3. Run the gate

**Code.** Lint, types, builds and every test in the JavaScript and TypeScript packages, including the api's tests against a real Postgres. It took about 9 minutes on a 4-core computer with 15 GB of memory:

```bash
pnpm turbo run lint typecheck test build
```

**Statement parser:**

```bash
cd apps/statement-parser && uv run pytest -q
```

**Sweeps** (no score shown, banned words, test IDs, accessibility, doc links, environment variables):

```bash
node --test 'e2e/sweeps/*.test.mjs'
```

```bash
for s in no-score copy-words flow-ids flow-order flow-text-selectors a11y doc-links env-docs test-data; do node "e2e/sweeps/$s.mjs" || echo "FAILED: $s"; done
```

**Formatting, and the database schema matching its migrations:**

```bash
pnpm format:check
```

```bash
pnpm db:generate && git status --short
```

The last one should print "No schema changes" and list no files. The rest of CI (image builds, secret and security scans, Terraform checks) runs on your pull request: [testing.md §5](testing.md#5-ci-gates).

## 4. If something fails on the first day

| What you see | Why | What to do |
|---|---|---|
| The api's tests stop with "Could not find a working container runtime strategy" | Docker isn't running | Start it, check with `docker info`, run again |
| One api test file times out: `production-settings.test.ts` or `admin-export-wiring.test.ts` | A busy computer. Both start real processes | Run it again on its own. If it fails twice, it's real |
| The engine's `invariants.test.ts` stops with "Test timed out in 5000ms" | A busy computer: Turborepo runs every package at once | Run it with `--concurrency=2`. The file passes on its own |
| The last lines are a mobile build error (`ENOENT … dist/metadata.json`) | Another task failed first, and Turborepo stopped the rest | Look for the first `FAIL` higher up, or run again with `--continue` |
| The local stack stops with "address already in use" on port 54320 | Another connection held that port for a moment | Run it again, or set `PG_PORT` to a port below 32768 |
| `nvm install` says no version was given | It reads `.nvmrc`, which is in the repo | `nvm install 24`, or run it inside the repo |
| Turborepo stops with "Exec format error" | The `pnpm` found first on your PATH is not the one Corepack installs | `which pnpm`: it should sit beside `node`. Remove the other one, or put Node's folder first |
| The tests can't start their clean-up container ("ryuk") | Some locked-down or cloud machines refuse it | Put `TESTCONTAINERS_RYUK_DISABLED=true` before the command, and remove leftover Postgres containers yourself |
| Image builds fail on certificates | A company proxy that re-signs HTTPS | Give Docker your company's certificate. Don't switch certificate checks off |

A failure that isn't here, on an untouched checkout, is worth reporting before you change anything.

## 5. Next

- **See it run:** the [README](../../README.md) starts the local stack and the app, with test phone numbers and their code.
- **One package at a time:** `pnpm --filter @paisaroll/engine test`. Most work needs only the packages you touched, then the whole gate once before you push.
- **Before your first change:** the plan and your brief in [plans](../plans/master-plan.md), branch and commit rules in CLAUDE.md §8 and §9.

## 6. On a Mac

_Nobody has followed this page on a Mac yet. This list comes from the lockfiles, the scripts, the pinned images, the iOS nightly (which runs on macOS 26) and the tools' own pages, read on 2026-12-24. If a step fails, correct it here._

**These steps differ from Ubuntu:**

| Step | On a Mac | Why |
|---|---|---|
| Which Mac | Apple chip, macOS 15 or later | The parser needs `pikepdf` and `cryptography`. Their ready-made Mac builds in `uv.lock` are for Apple chips only, and `pikepdf`'s need macOS 15. Anywhere else, `uv` builds them from source, which needs a C++ compiler, qpdf, Rust and OpenSSL. Not tried |
| Git | Run `xcode-select --install` first | macOS has no Git until Apple's command line tools are installed |
| Node | nvm works as on Ubuntu. If `nvm` isn't found in a new terminal, run `touch ~/.zshrc` and install it again | A Mac's terminal uses zsh, not bash. nvm's installer adds its lines to a profile file only if one exists |
| pnpm | With Node from nvm, `corepack enable` as on Ubuntu. With Node from Homebrew, `brew install corepack` first, and don't install Homebrew's `pnpm` as well | Homebrew packages Corepack separately, and its `corepack` and `pnpm` both install a `pnpm` command |
| Docker | Use [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/), and open it once before the gate. In Settings → Resources, give it at least 4 GB of memory (PROPOSED: not measured on a Mac) | There is no Docker Engine for macOS. Docker runs in a virtual machine with its own memory limit, and the api's tests run several Postgres databases at once |
| Colima or Rancher Desktop instead | Set `DOCKER_HOST` and `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE`, as [Testcontainers describes](https://node.testcontainers.org/supported-container-runtimes/) | The api's tests look for Docker Desktop's socket |
| uv | `brew install uv`, or the installer as on Ubuntu | The iOS nightly installs it with Homebrew |
| Android SDK, for the app only | It is in `~/Library/Android/sdk`, so set `ANDROID_HOME` to that in `~/.zshrc`. On an Apple chip, choose an **ARM 64** emulator image | Ubuntu's folder is `~/Android/Sdk` and its images are x86. The emulator needs no KVM set-up on a Mac |
| iOS, for the app only | **Mac only:** Xcode 26 or later with an iOS simulator, then the ad-hoc build in [apps/mobile/README.md](../../apps/mobile/README.md) | Apple's tools run only on macOS. `expo-modules-jsi` needs Swift 6.2, which comes with Xcode 26 |

**These steps are the same:**

- Everything in §2 and every command in §3. No command there uses an option that only Linux has.
- **Local stack:** every pinned image it uses also comes for Apple chips, so nothing is emulated.
- **File names:** no two files in the repo differ only in capital letters, which a Mac's disk would treat as one file.
- **`openssl`:** macOS ships LibreSSL instead. One api test calls it (`app-attest.test.ts`), and passed with LibreSSL 3.3.6 on Linux.

**One more thing that can go wrong:** on a Mac moved from Intel to an Apple chip, old Intel copies of Node or pnpm can stay in `/usr/local/bin`. macOS then says "Bad CPU type in executable", or runs them in translation and `pnpm install` fetches Intel packages. `node -p process.arch` should print `arm64`. Homebrew on an Apple chip uses `/opt/homebrew/bin`.

## 7. On Windows

_Nobody has followed this page on Windows yet. This list comes from the lockfiles, the scripts and the tools' own pages, read on 2026-12-25. If a step fails, correct it here._

**Work inside WSL2** (Ubuntu running in Windows), not in PowerShell or Git Bash. In the Ubuntu terminal, §1 to §3 are the Ubuntu steps. Plain Windows doesn't work: CI and the scripts are written for Linux, and nine of the checks in `e2e/sweeps/` compare file paths in a way that never matches a Windows path. They would check nothing, print nothing and look like a pass.

**These steps differ from Ubuntu:**

| Step | On Windows | Why |
|---|---|---|
| Which Windows | Windows 11 23H2 or later, or Windows 10 22H2, with virtualization switched on in the BIOS. 16 GB of memory (PROPOSED: not measured) | [Docker Desktop's requirements](https://docs.docker.com/desktop/setup/install/windows-install/). WSL gets [half of the computer's memory](https://learn.microsoft.com/en-us/windows/wsl/wsl-config#main-wsl-settings) unless you change it, and the gate needs about 8 GB |
| Ubuntu | In PowerShell as administrator, run `wsl --install`, then restart. `wsl -l -v` should show version 2 | It [installs WSL2 and Ubuntu](https://learn.microsoft.com/en-us/windows/wsl/install) |
| More memory for WSL | In **WSL Settings** (Start menu), raise the memory, then run `wsl --shutdown` in PowerShell | A new limit only applies after WSL restarts |
| Where the code goes | Clone in Ubuntu's own folders, such as `~/paisaroll`. Not under `/mnt/c` | `/mnt/c` is the Windows disk. It is [slower from Ubuntu](https://learn.microsoft.com/en-us/windows/wsl/filesystems#file-storage-and-performance-across-file-systems), and ignores capital letters in file names |
| Node, pnpm and uv | Install them inside Ubuntu, even if Windows has them. `which node pnpm uv` should show no path that starts with `/mnt/c` | WSL adds the Windows programs to Ubuntu's PATH, so a Windows copy can be picked up by mistake |
| Docker | Install [Docker Desktop](https://docs.docker.com/desktop/features/wsl/) on Windows with the WSL 2 engine, and check that your Ubuntu is on in Settings → Resources → WSL Integration. If Ubuntu already has its own Docker Engine, remove it first | Docker says the two can conflict. `docker info` should then work in the Ubuntu terminal |
| Signing in to GitHub, to push | Install Git for Windows as well, then set up its credential manager for Ubuntu as [Microsoft describes](https://learn.microsoft.com/en-us/windows/wsl/tutorials/wsl-git#git-credential-manager-setup). An SSH key made in Ubuntu also works | The two Gits keep separate settings |
| Editor | VS Code on Windows with its WSL extension. Run `code .` in the repo, in Ubuntu | The editor's lint and types then use Ubuntu's Node and packages |
| Android emulator, for the app only | Run it on Windows, from Android Studio, with **Windows Hypervisor Platform** on in "Turn Windows features on or off" | Google says a fast emulator [can't run inside another virtual machine](https://developer.android.com/studio/run/emulator-acceleration#restrictions), and WSL2 is one |
| Building the app from Ubuntu for that emulator | **Not worked out yet.** Expo's [WSL page](https://github.com/expo/fyi/blob/main/wsl.md) covers a real phone but no emulator. Until someone has tried it, use a phone, or the Android nightly | `expo run:android` in Ubuntu must reach the emulator through `adb` on Windows |
| iOS | Not possible. Use a Mac, or the iOS nightly | Apple's tools run only on macOS |

**These steps are the same:**

- Everything in §2 and every command in §3, typed in the Ubuntu terminal.
- **The parser:** `uv.lock` has ready-made Linux builds of `cryptography` and `pikepdf`, so nothing is built from source.
- **Line endings:** `.gitattributes` asks for Linux line endings everywhere, so Git for Windows doesn't change them.
- **Local stack:** the README's `localhost` addresses also open in a browser on Windows.
