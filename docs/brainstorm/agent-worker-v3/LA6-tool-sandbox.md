# LA6. The tool sandbox

Status: `draft`. Parent: [LA](LA-agent-build.md). Base: engine `main` `e3aa44e5`.

## Goal

LA6 builds the tool sandbox of the ruling of Ulrich of 2026-11-28 ("Agent rule, all runs"). Each `bash` child of every agent run runs under an OS sandbox, and the place guard blocks each file tool, for each denied place ([L1 Tool sandbox](L1-model.md#tool-sandbox), [L3 Tool sandbox](L3-agent.md#tool-sandbox)). `run agent` gains `--deny` ([L2 Tool sandbox](L2-agent-cli.md#tool-sandbox)), and it starts again with a reduced environment before it reads a credential ([L2 Start environment](L2-agent-cli.md#start-environment)). The evaluation runs on Linux only: the runner keeps its OS wrapper, adds a mount of each parent of each root, and passes its three roots as `--deny` places ([L4 Breach rules](L4-agent-evaluation.md#breach-rules)).

### Entry state

1. Engine `main` is `e3aa44e5`, the merge of Agent V2 (pull request #718). LA1, LA2, LA3 and LA5 are on it.
2. `openAgent` (`src/agent/agent-contract.ts`) builds `ToolProcesses` with the `ShellConfig` of pi. `agentPort` (`src/worker/unit/agent-port.ts:172`) builds its own `ToolProcesses`. Only `run agent` calls `openAgent`.
3. `bash` children start in `processBashOperations` (`src/agent/bash-process.ts:59`). pi `grep` and `find` start `rg` and `fd` from the runtime process (`dist/core/tools/grep.js:101`, `dist/core/tools/find.js:161` of `@earendil-works/pi-coding-agent`).
4. `osDenyWrapper` (`scripts/evaluation/agent/evaluation.mjs:1176`) wraps each agent call in `sandbox-exec` or `bwrap` and denies the set, the results base and the work root. It makes no parent of a root a mount point. The real-wrapper tests of `evaluation.test.mjs` require a wrapper on `darwin` (`realWrapper`).
5. `run agent` removes the ambient names from `process.env` at step 6 only (`withoutAmbientCredentials` in `src/apps/cli/run-agent-environment.ts`). The start environment of the process keeps them.
6. The CI jobs `check` and `agent-e2e` install `bwrap` and set `kernel.apparmor_restrict_unprivileged_userns=0` (`.github/workflows/ci.yml`). The job `e2e` runs no `run agent` check.

### Exit state

- Each `bash` command of a contract session runs under `sandbox-exec` or `bwrap`, with the places of L3.
- The place guard runs in each contract session. The runtime `bash` has the execution mode `sequential`.
- `run agent` takes `--deny`. A failed start probe gives `cli.run.agent.start_refused` with a `tool_sandbox:` reason.
- `run agent` starts again with `process.execve` and the environment of `startEnvironment` when its environment holds a name outside the kept names.
- The evaluation runner refuses each platform other than `linux`. On Linux it wraps each call in `bwrap` with a mount of each parent of each root, keeps its start probe, passes three `--deny` places to each call, and stops at a `tool_sandbox:` refusal.
- On a macOS developer machine, `run agent` runs each `bash` command under `sandbox-exec`, and `run.sh` refuses with the fixed text of [L4](L4-agent-evaluation.md#breach-rules).
- `agentPort` and the worker path stay as they are.

## Scope

| Change  | File                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added   | `src/agent/path-resolution.ts`, `src/agent/hooks/denied-places.ts`, `src/agent/tool-sandbox.ts`, `src/apps/cli/run-agent-places.ts`, each with its test file                                                                                                                                                                                                                                              |
| Changed | `src/agent/hooks/checkout-confinement.ts`, `src/agent/catalog.ts`, `src/agent/start-preconditions.ts`, `src/agent/agent-contract.ts`, `src/agent/tool-table.ts`, `src/apps/cli/run-agent.ts`, `src/apps/cli/run-agent-options.ts`, `src/apps/cli/run-agent-environment.ts`, `src/apps/cli/run-agent-start.ts`, `scripts/evaluation/agent/evaluation.mjs`, `scripts/play-run-agent.mjs`, `docs/cli/run.md` |
| Tests   | `src/apps/cli/e2e-run-agent-sandbox.test.ts`, `src/apps/cli/e2e-run-agent-start.test.ts`, `src/apps/cli/e2e-run-agent-linux.linux-test.ts`, `src/apps/cli/e2e-evaluation.linux-test.ts`, `scripts/evaluation/agent/evaluation.test.mjs`                                                                                                                                                                   |

Each added file and each changed `src/` file joins the file list of `kanthord/no-inline-object-type` ([LA-D2](LA-agent-build.md#decisions)).

## Pull requests

Each pull request is one engine pull request into the engine branch `feature/tool-sandbox`, made from `main` at `e3aa44e5`. The branch merges into `main` after the [exit gate](#exit-gate). `main` works after each pull request.

### PR 1. The places, the place guard and `--deny`

- Move the path resolution of `checkoutConfinement` to `src/agent/path-resolution.ts`. `checkoutConfinement` keeps its behavior.
- Add `deniedPlaces` ([L3 Place guard](L3-agent.md#place-guard)) and its place in the guard order. Add `bash` with an empty location list to `TOOL_CATALOG`.
- Add `ToolSandbox` to `AgentInput`, the credential places of the runtime, and step 2 of the precondition `tool_sandbox` for each profile.
- Set `executionMode: "sequential"` on the runtime `bash`.
- Add `--deny` and `run-agent-places.ts` to `run agent`.
- The runner passes the three `--deny` places and keeps `osDenyWrapper`. The guard runs in the runtime process, so it needs no nested sandbox.
- Makes pass: L2-AC18, L2-AC20; L2 unit-level rules 1 and 13; L3-U2, L3-U16, L3-U17, and L3-U15 for step 2.

### PR 2. The sandbox on, and the runner on Linux only

- Add `src/agent/tool-sandbox.ts`: the profile and the arguments of [L3 Mechanism](L3-agent.md#mechanism), the sandboxed `ShellConfig`, and steps 1 and 3 of [L3 Start probe](L3-agent.md#start-probe). `openSteps` gives the sandboxed `ShellConfig` to `ToolProcesses`.
- `runCommand` refuses each platform other than `linux` with the fixed text of L4 OS read-deny rule 1, before `startRun`. `osDenyWrapper` loses its `darwin` branch, and its `bwrap` arguments gain a `--bind` of each parent of each root. The runner keeps its start probe, and it stops the evaluation at a `tool_sandbox:` refusal. `realWrapper` of `evaluation.test.mjs` skips each real-wrapper test on a platform other than `linux`. These changes ship with the sandbox. Reason: on macOS each `bash` call under the Seatbelt wrapper exits `71`, so the refusal must land first or together.
- `docs/cli/run.md` states `--deny`, the three reasons, the rule for a run inside a Seatbelt sandbox and the set-user-ID rule of macOS.
- `main` on a macOS developer machine after this pull request: `run agent` runs `bash` under `sandbox-exec`; `pnpm run verify` runs the unit tests of the runner with a fake wrapper and skips the real-wrapper tests; `run.sh` refuses at start with exit `1`.
- Makes pass: L2-AC17 with its three variants, L2-AC19, L2-AC21, L2-AC22; L4-AC11, L4-AC12; L3-U14, L3-U15; L4 unit-level rules 5 and 13 as changed.
- Keeps passing: L2-AC1 to L2-AC16 and L4-AC1 to L4-AC10. L2-AC17, variant 2, proves the exit code, the time limit and the kill of the process tree under the sandbox. L4-AC4 variants 5 to 7 pass through the wrapper and the nested sandbox.

### PR 3. The reduced start environment

- Add `startEnvironment` to `src/apps/cli/run-agent-environment.ts` and the restart step to `src/apps/cli/run-agent-start.ts` ([L2 Start environment](L2-agent-cli.md#start-environment)). `runAgent` calls the step at the end of step 1.
- `docs/cli/run.md` states the restart and the `start_environment:` reasons.
- `scripts/play-run-agent.mjs` takes the repeatable option `--deny` and passes each value to `run agent` ([L2-D34](L2-agent-cli.md#decisions)).
- Makes pass: L2-AC23; L2 unit-level rules 14 and 15.
- Keeps passing: L2-AC1 to L2-AC22 and L4-AC1 to L4-AC12. A restart keeps the process id, the arguments and each kept name. The Run fixture sets only kept names: `HOME`, `TMPDIR`, `XDG_STATE_HOME` and `PATH`. No earlier check needs another name to reach the run.

## Exit gate

1. `pnpm run verify` in `engine` on macOS, outside any Seatbelt sandbox, exits `0`.
2. The CI jobs `check`, `e2e` and `agent-e2e` pass on the head of `feature/tool-sandbox`. The test log lists L2-AC17 to L2-AC23, L4-AC11 and L4-AC12 as passed, and none as skipped.
3. Aelita runs the [L2 Gate procedure](L2-agent-cli.md#gate-procedure-the-real-credential-run) once on the build of PR 3, on macOS. Pass: its seven conditions ([L2-D34](L2-agent-cli.md#decisions)).
4. After the merge into `main`, the running stage of the agent evaluation gets one new baseline at the new engine commit, on the Linux server of LA6-D5 ([LA-D18](LA-agent-build.md#decisions)).

**Host setup.** Each Linux host that runs `run.sh` or the Linux checks has this setup. The CI jobs `check` and `agent-e2e` have it today (`.github/workflows/ci.yml`).

1. The package `bubblewrap` gives `/usr/bin/bwrap`.
2. Unprivileged user namespaces are open: `kernel.apparmor_restrict_unprivileged_userns=0` on Ubuntu 24.04, `kernel.unprivileged_userns_clone=1` on Debian 13, and no AppArmor profile confines `bwrap`. On Ubuntu 26.04, `apparmor_parser -R /etc/apparmor.d/bwrap-userns-restrict` unloads the profile that refuses a nested `bwrap`.
3. A nested user namespace is open: `user.max_user_namespaces` is above `0`, and the wrapper takes no `--disable-userns`.

A host without this setup fails the start probe of the runner or the precondition `tool_sandbox`, and the evaluation stops with exit `1` (L4 OS read-deny rule 6). L4-AC11 proves the nested `bwrap` in the job `agent-e2e`.

## Credential statement

- Stricter: a `bash` child reads and writes no credential place, and the place guard blocks each file tool call there. On macOS, a child gets no task port of the runtime process. A missing sandbox refuses the start.
- Stricter: the start environment of the `run agent` process holds only the kept names after PR 3. No other variable of the shell reaches the run, pi or a provider library, a Node setting included. On macOS, a child still reads the kept names, and the start environment of each other process of the OS user ([L1](L1-model.md#reach-of-an-unconfined-session)).
- Same: the child environment, the `--auth` reader, the session file rules and the network of a child.
- Stricter for the evaluation runner: the OS wrapper stays around the whole `kanthord` process, and the tool sandbox adds the credential places and the run folder for each `bash` child. No process of a call can move a parent of a root. The evaluation runs on Linux only.

## Handoffs

- [LA4](LA4-consumer-migration.md#pr-1-the-project-service-on-the-contract): LA4 PR 1 gives the Project Service call of `openAgent` a `toolSandbox` ([LA4 Credentials](LA4-consumer-migration.md#credentials)).
- L6 and LB: the worker path gives `toolSandbox` on the port `agent.open` ([L3 To L6](L3-agent.md#to-l6), item 11). The Docker worker host gives `bwrap` its user namespaces.
- The Workbench rebase maps `hostDenyRead` onto `credentialPlaces` ([L3 Workbench `bash`](L3-agent.md#workbench-bash)).

## Decisions

1. **LA6-D1.** LA6 has three engine pull requests on `feature/tool-sandbox` from `main` `e3aa44e5`. Constraint: PR 1 ships the guard, the places and `--deny` with the sandbox off; PR 2 turns the sandbox on and makes the runner Linux only in the same pull request; PR 3 adds the reduced start environment; `main` works on macOS and on Linux after each pull request.
2. **LA6-D2.** LA6 lands before LA4 PR 1. Constraint: LA4 PR 1 gives `toolSandbox` to the Project Service call.
3. **LA6-D3.** The runner change of LA6 PR 2 changes [LA5-D32](LA5-evaluation-runner.md#decisions) and [LA5-D33](LA5-evaluation-runner.md#decisions): the wrapper runs on Linux only and mounts each parent of each root ([L4-D21](L4-agent-evaluation.md#decisions)). Constraint: the stage that runs at the merge gets one new baseline on a Linux host, and an iteration across the change has no verdict.
4. **LA6-D4.** L2-AC17, L2-AC18, L2-AC20, L2-AC21, L2-AC22 and L2-AC23 run on macOS and on Linux. L2-AC19, L4-AC11 and L4-AC12 run only in the Linux job ([LA-D6](LA-agent-build.md#decisions)). Constraint: an implementation sub-agent runs `pnpm run verify` outside any Seatbelt sandbox, because the start probe fails inside one.
5. **LA6-D5.** The live evaluation runs on the Debian 13 server `homelab` (Ulrich, 2026-11-29). Constraint: the server has the [host setup](#exit-gate); the set, the results base and the `auth.json` of Ulrich (mode `0600`, owned by the evaluation user) live under one OS user; the OAuth refresh of that file happens on the server, so the Mac and the server never use the same `auth.json` at the same time.
6. **LA6-D6.** PR 1 implements the places this way. Constraint: `contractGuards(input, profile, parts)` takes `{ pinHook, places }`; the open places are the roots, `cwd`, and `HOME` and `TMPDIR` of `childEnvironment`; the runtime places use `userInfo().homedir` and `piAgentDirectory()`; step 2 compares real paths as text, and an added place equal to an open place refuses the start; `KANTHORD_CONFIG` is a place when its value is not empty; `agent-contract.ts` re-exports `realPlace` for `run-agent-places.ts`, so the ESLint boundary rule stays; the runner passes `--deny` for the set, the results base and the work base on each run call and each judge call.
7. **LA6-D7.** PR 2 implements the sandbox this way. Constraint: on Linux, step 2 binds only the ancestors of a place that exists; the arguments put each `--tmpfs` of an added place before each bind of an open place; places are unique by real path, and ancestors sort shortest first, then by text; the probe runs `/bin/sh -c 'cat "$1"; cat "$2"' sh <O> <D>`, with files `.kanthord-sandbox-probe-<uuid>` made with `wx` and the git environment of the precondition; a child environment with no `TMPDIR` fails the probe; a profile with no `bash` keeps the pi `ShellConfig`; the runner stop line is `evaluation: stop: run agent exit 1: tool_sandbox: <reason>`; the runner unit tests use a fake wrapper by default.
8. **LA6-D8.** PR 3 implements the start environment this way. Constraint: `START_ENVIRONMENT_NAMES` holds `PATH`, `LANG`, `HOME`, `TMPDIR`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME`, `KANTHORD_CONFIG`, `__CF_USER_TEXT_ENCODING` and the marker; `startEnvironment` drops each name with no value; the refusal text is `run agent: the start environment is not reduced.` with the `reason` row and no value of a variable; a script start keeps `process.execArgv`, so a preload that sets a name outside the list refuses after the restart; the in-process test helper passes `startEnvironment` of the host; `play:agent` resolves each `--deny` value against the directory of the caller before it writes `run.sh`.
9. **LA6-D9.** The tool sandbox passes the `bwrap` arguments on file descriptor 3 ([L3-D56](L3-agent.md#decisions), engine #732). Constraint: a `ps` of a tool command names no denied place, so the runner breach `protected_path` holds only for a path that the agent names; a Linux test reads `/proc/1/cmdline` and descriptor 3 in the sandbox and finds no denied place.
10. **LA6-D10.** The `shared/frontend/node_modules` of the evaluation set holds the `linux-x64` packages of `rollup` and `esbuild` at the versions that the set pins, next to the `darwin-arm64` packages. Constraint: the manifest `shared.sha256` records them in the set commit `37c89ab`; each copy of the set uses that commit; `validate` passes for each dev case on the Linux server before a baseline.
11. **LA6-D11.** The stage 2 baseline at engine `47d59d03` and set `37c89ab` is `s2-b3` ([LA-D17](LA-agent-build.md#decisions), [LA-D18](LA-agent-build.md#decisions)). Constraint: no stage 2 iteration uses `s2-b3` as its parent, because [LA-D22](LA-agent-build.md#decisions) replaces the dev cases.

## Open questions for Ulrich

None.
