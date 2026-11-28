# LA6. The tool sandbox

Status: `draft`. Parent: [LA](LA-agent-build.md). Base: engine `main` `e3aa44e5`.

## Goal

LA6 builds the tool sandbox of the ruling of Ulrich of 2026-11-28 ("Agent rule, all runs"). Each `bash` child of every agent run runs under an OS sandbox, and the place guard blocks each file tool, for each denied place ([L1 Tool sandbox](L1-model.md#tool-sandbox), [L3 Tool sandbox](L3-agent.md#tool-sandbox)). `run agent` gains `--deny` ([L2 Tool sandbox](L2-agent-cli.md#tool-sandbox)). The evaluation runner passes its three roots as `--deny` places and stops its OS wrapper ([L4 Breach rules](L4-agent-evaluation.md#breach-rules)).

### Entry state

1. Engine `main` is `e3aa44e5`, the merge of Agent V2 (pull request #718). LA1, LA2, LA3 and LA5 are on it.
2. `openAgent` (`src/agent/agent-contract.ts`) builds `ToolProcesses` with the `ShellConfig` of pi. `agentPort` (`src/worker/unit/agent-port.ts:172`) builds its own `ToolProcesses`. Only `run agent` calls `openAgent`.
3. `bash` children start in `processBashOperations` (`src/agent/bash-process.ts:59`). pi `grep` and `find` start `rg` and `fd` from the runtime process (`dist/core/tools/grep.js:101`, `dist/core/tools/find.js:161` of `@earendil-works/pi-coding-agent`).
4. `osDenyWrapper` (`scripts/evaluation/agent/evaluation.mjs:1176`) wraps each agent call in `sandbox-exec` or `bwrap` and denies the set, the results base and the work root.
5. The CI jobs `check` and `agent-e2e` install `bwrap` and set `kernel.apparmor_restrict_unprivileged_userns=0` (`.github/workflows/ci.yml`). The job `e2e` runs no `run agent` check.

### Exit state

- Each `bash` command of a contract session runs under `sandbox-exec` or `bwrap`, with the places of L3.
- The place guard runs in each contract session. The runtime `bash` has the execution mode `sequential`.
- `run agent` takes `--deny`. A failed start probe gives `cli.run.agent.start_refused` with a `tool_sandbox:` reason.
- The evaluation runner starts no OS wrapper. It passes three `--deny` places to each call and stops at a `tool_sandbox:` refusal.
- `agentPort` and the worker path stay as they are.

## Scope

| Change  | File                                                                                                                                                                                                                                                                                            |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Added   | `src/agent/path-resolution.ts`, `src/agent/hooks/denied-places.ts`, `src/agent/tool-sandbox.ts`, `src/apps/cli/run-agent-places.ts`, each with its test file                                                                                                                                    |
| Changed | `src/agent/hooks/checkout-confinement.ts`, `src/agent/catalog.ts`, `src/agent/start-preconditions.ts`, `src/agent/agent-contract.ts`, `src/agent/tool-table.ts`, `src/apps/cli/run-agent.ts`, `src/apps/cli/run-agent-options.ts`, `scripts/evaluation/agent/evaluation.mjs`, `docs/cli/run.md` |
| Tests   | `src/apps/cli/e2e-run-agent-sandbox.test.ts`, `src/apps/cli/e2e-run-agent-linux.linux-test.ts`, `src/apps/cli/e2e-evaluation.linux-test.ts`, `scripts/evaluation/agent/evaluation.test.mjs`                                                                                                     |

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

### PR 2. The sandbox on, and the runner wrapper off

- Add `src/agent/tool-sandbox.ts`: the profile and the arguments of [L3 Mechanism](L3-agent.md#mechanism), the sandboxed `ShellConfig`, and steps 1 and 3 of [L3 Start probe](L3-agent.md#start-probe). `openSteps` gives the sandboxed `ShellConfig` to `ToolProcesses`.
- The runner removes `osDenyWrapper` and its probe, and stops the evaluation at a `tool_sandbox:` refusal. The two changes ship in one pull request. Reason: on macOS each `bash` call under the wrapper of today exits `71`.
- `docs/cli/run.md` states `--deny`, the three reasons, the rule for a run inside a Seatbelt sandbox and the set-user-ID rule of macOS.
- Makes pass: L2-AC17 with its three variants, L2-AC19, L2-AC21, L2-AC22; L4-AC11, L4-AC12; L3-U14, L3-U15; L4 unit-level rule 5 as changed.
- Keeps passing: L2-AC1 to L2-AC16 and L4-AC1 to L4-AC10. L2-AC17, variant 2, proves the exit code, the time limit and the kill of the process tree under the sandbox. L4-AC4 variants 5 to 7 now pass through the tool sandbox.

## Exit gate

1. `pnpm run verify` in `engine` on macOS, outside any Seatbelt sandbox, exits `0`.
2. The CI jobs `check`, `e2e` and `agent-e2e` pass on the head of `feature/tool-sandbox`. The test log lists L2-AC17 to L2-AC22, L4-AC11 and L4-AC12 as passed, and none as skipped.
3. Aelita runs the [L2 Gate procedure](L2-agent-cli.md#gate-procedure-the-real-credential-run) once on the build of PR 2. Pass: its six conditions.
4. After the merge into `main`, the running stage of the agent evaluation gets one new baseline at the new engine commit ([LA-D18](LA-agent-build.md#decisions)).

## Credential statement

- Stricter: a `bash` child reads and writes no credential place, and the place guard blocks each file tool call there. On macOS, a child gets no task port of the runtime process. A missing sandbox refuses the start.
- Same: the child environment, the `--auth` reader, the session file rules and the network of a child. On macOS, a child reads the start environment of the runtime process, as today ([L1](L1-model.md#reach-of-an-unconfined-session)).
- Changed for the evaluation runner: the OS rule moves from the whole `kanthord` process to the tool sandbox and the place guard **(Q2 of [L4](L4-agent-evaluation.md#open-questions-for-ulrich))**. The macOS rule of today has no deny on the rename of an ancestor, so `mv` of an ancestor of the set opens the set. The tool sandbox closes that gap.

## Handoffs

- [LA4](LA4-consumer-migration.md#pr-1-the-project-service-on-the-contract): LA4 PR 1 gives the Project Service call of `openAgent` a `toolSandbox` ([LA4 Credentials](LA4-consumer-migration.md#credentials)).
- L6 and LB: the worker path gives `toolSandbox` on the port `agent.open` ([L3 To L6](L3-agent.md#to-l6), item 11). The Docker worker host gives `bwrap` its user namespaces.
- The Workbench rebase maps `hostDenyRead` onto `credentialPlaces` ([L3 Workbench `bash`](L3-agent.md#workbench-bash)).

## Decisions

1. **LA6-D1.** LA6 has two engine pull requests on `feature/tool-sandbox` from `main` `e3aa44e5`. Constraint: PR 1 ships the guard, the places and `--deny` with the sandbox off; PR 2 turns the sandbox on and removes the runner wrapper in the same pull request.
2. **LA6-D2.** LA6 lands before LA4 PR 1. Constraint: LA4 PR 1 gives `toolSandbox` to the Project Service call.
3. **LA6-D3.** The runner change of LA6 PR 2 replaces [LA5-D32](LA5-evaluation-runner.md#decisions) and [LA5-D33](LA5-evaluation-runner.md#decisions). Constraint: the stage that runs at the merge gets one new baseline, and an iteration across the change has no verdict.
4. **LA6-D4.** L2-AC17, L2-AC18, L2-AC20, L2-AC21 and L2-AC22 run on macOS and on Linux. L2-AC19, L4-AC11 and L4-AC12 run only in the Linux job ([LA-D6](LA-agent-build.md#decisions)). L2-AC21 and the new baseline of the exit gate prove the runner path on macOS. Constraint: an implementation sub-agent runs `pnpm run verify` outside any Seatbelt sandbox, because the start probe fails inside one.

## Open questions for Ulrich

LA6 holds no open question of its own. Q1 of [L1](L1-model.md#open-questions-for-ulrich), Q2 of [L4](L4-agent-evaluation.md#open-questions-for-ulrich) and Q3 of [L3](L3-agent.md#open-questions-for-ulrich) apply to it.
