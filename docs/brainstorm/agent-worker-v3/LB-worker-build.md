# The worker build plan

Status: `reviewed`. Base: engine `main` after the agent gate.

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). LB builds [L5](L5-worker-cli.md), [L6](L6-worker.md) and [L7](L7-worker-evaluation.md). [LA](LA-agent-build.md) is the build plan that comes before it. Each KanthorD path starts at `engine/`. The code of today is engine `43438314`.

## Goals

1. **G1.** Five sub-layers of ordered pull requests take the engine from the agent gate to L5, L6 and L7, with no legacy open path left. After each pull request, `main` works (R7).
2. **G2.** Each pull request names the acceptance checks and the unit-level rules of L1, L5, L6 and L7 that it makes pass. Each check and each rule that LB owns has one pull request (R7).
3. **G3.** Each handoff to LB maps to one pull request, or to no pull request with a reason (R7).
4. **G4.** Each pull request keeps each credential rule at its strength or makes it stricter (R6). The exception is the weaker rule of the LLM output that Ulrich accepted in [L1-D29](L1-model.md#decisions).
5. **G5.** The worker gate has exact commands and a pass condition for each step, and it names each action that only Ulrich can do (R5).

LB is a build plan. It holds no acceptance check of its own ([index](index.md#reading-order)).

## Start point

(G1)

- LB starts after the agent gate passes ([index](index.md#round-order), step 4). The kept prompt changes of the agent evaluation are in the engine `main` first ([LA gate step 4.3](LA-agent-build.md#gate-step-43-the-agent-evaluation), item 6).
- The base of LB is the engine `main` commit after that merge and after the pull request of [CI trigger](#ci-trigger): `095ff576`, the merge of LA7 ([LA-D32](LA-agent-build.md#decisions)). The design pages cite the engine at `43438314`. LB1 PR 1 checks each cited line again at the base. Result (2026-12-04): seven citations moved. Each moved citation names its engine commit.
- LA7 is done. The secret guard `secretGuard` (`src/agent/hooks/secret-guard.ts`) and the scan `findSecret` (`src/agent/secret-scan.ts`) exist on the contract path ([L1 Secret guard](L1-model.md#secret-guard), rule 9).
- Today the worker opens each session through `agentPort` (`src/worker/unit/agent-port.ts`) and `openSessionRuntime` (`src/agent/agent-session.ts:258` at the base), with the interim redaction module. No `run worker` exists. No worker evaluation runner exists.

## How each pull request ships

(G1, G4)

Each rule of [LA How each pull request ships](LA-agent-build.md#how-each-pull-request-ships) applies, with these changes.

1. The engine base branch is `feature/worker-v3`, made from the base of [Start point](#start-point).
2. The root branch `feature/worker-v3` holds the design pages. It keeps the submodule pointer at the base until the engine `feature/worker-v3` merges into the engine `main`. Then it moves the pointer once, with the subject `chore: point to the engine main with Worker V3`.
3. After the worker gate, each `feature/worker-v3` merges into its `main` through one pull request. The root merge comes after the engine merge.
4. Each pull request passes `pnpm run verify` and the CI jobs `check`, `e2e` and `agent-e2e`.
5. Each pull request adds the files that it edits to the file list of `kanthord/no-inline-object-type`, and fixes each site of the rule in those files ([LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 4).

## CI trigger

(G5)

Before LB1, one engine pull request into the engine `main` adds the trigger `workflow_dispatch` to `.github/workflows/ci.yml`. In the steps "Test without sshd" and "Test with sshd", that event passes `--full` to `scripts/suite-pass.mjs`, as the schedule event does. The pull request proves the trigger with one run of `gh workflow run ci --ref main`. Reason: GitHub dispatches a workflow only when the default branch holds the trigger.

Result (2026-12-03): engine #742 merges as `5e2a70f5`. The run 47134503171 of `gh workflow run ci --ref main` passes.

## Sub-layers

(G1, G2)

Build the sub-layers in this order. Do not start a sub-layer before the checks of the sub-layer above it pass.

| Sub-layer                                                     | Pull requests | End-to-end checks                                           | Where the checks run                                                                          |
| ------------------------------------------------------------- | ------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [LB1 Contract additions](#lb1-contract-additions)             | PR 1 to PR 4  | The L2 and L3 checks stay green                             | `pnpm run verify`, CI jobs `check` and `agent-e2e`                                            |
| [LB2 Worker on the contract](#lb2-worker-on-the-contract)     | PR 1 to PR 6  | L6-AC1; the worker checks of today stay green               | `pnpm run verify`, CI jobs `check` and `e2e`; `container-live.test.ts` on the evaluation host |
| [LB3 Run worker](#lb3-run-worker)                             | PR 1 to PR 4  | L5-AC1 to AC6; L1 AC18; L6-AC2, AC3                         | CI job `e2e`                                                                                  |
| [LB4 Worker evaluation runner](#lb4-worker-evaluation-runner) | PR 1, PR 2    | L4-AC1 to AC12 stay green; L7-AC1 to AC6 at the worker gate | CI jobs `check` and `agent-e2e`; the evaluation host                                          |
| [LB5 Legacy cleanup](LB5-legacy-cleanup.md)                   | PR 1 to PR 3  | The checks of LB2 and LB3 stay green; the gates of LB5      | `pnpm run verify`, CI jobs `check`, `e2e` and `agent-e2e`                                     |

- LB1 comes first, because L6 puts the contract additions before the switch of `agent.open` ([L6 Handoffs](L6-worker.md#handoffs-to-later-layers)).
- LB1 has no end-to-end check of its own. Reason: no consumer reads its parts before LB2, and L6 has no check of them alone.
- LB3 follows LB2, because `run worker` hosts the worker of L6 through the host function of L6.
- LB4 follows LB3, because the runner calls `run worker`.
- LB5 follows LB4. It needs only LB2 PR 4. It comes last, so that the worker gate runs on code with no legacy open path.

### LB1 Contract additions

Each pull request adds one part of [L6 Contract additions](L6-worker.md#contract-additions), rules 1 to 6, to `src/agent/agent-contract.ts`. `run agent` and the Project Service set none of them, so their checks stay green.

| PR   | Change                                                                                                                                             | Rules                                                             |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| PR 1 | The input `extensions` before `secretGuard` in the guard order. The lint ban of `modelRegistry` and `registerProvider` covers `src/agent/hooks/**` | L1 U11                                                            |
| PR 2 | `RunBudget.turns` and `TurnEnd.complete`                                                                                                           | L6-U3, L6-U4                                                      |
| PR 3 | The session kind `directory` and `appendCustom` with the scan of `findSecret`                                                                      | L6-U5; the `directory` case of `src/agent/agent-contract.test.ts` |
| PR 4 | `observe` with the [event set](L6-worker.md#event-set). Each event carries the values as pi gives them                                             | The `observe` cases of `src/agent/agent-contract.test.ts`         |

### LB2 Worker on the contract

| PR   | Change                                                                                                                                                                                                                                                                                                              | Rules and checks                                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| PR 1 | [Worker instructions](L6-worker.md#worker-instructions): `role_prompt`, the `PromptPart` value `coding`, and the templates `framing-worker` and `framing-reviewer` with the protocol text, and the template `framing-environment` for `env@1`. The PR changes no file of `static/prompt/role/` and no old Role file | L6-U8; L3-U3                                                                          |
| PR 2 | [Child environment](L6-worker.md#child-environment), [Roots](L6-worker.md#roots) and the places of [Tool sandbox](L6-worker.md#tool-sandbox). See the PR 2 items                                                                                                                                                    | L6-U9, L6-U10; `chain-golden.txt`                                                     |
| PR 3 | The arguments of a `container` instance for the tool sandbox. See [Container arguments](#container-arguments)                                                                                                                                                                                                       | `container-live.test.ts` on the evaluation host                                       |
| PR 4 | The switch: [the port `agent.open`](L6-worker.md#the-port-agentopen) calls `openAgent`. See the PR 4 items                                                                                                                                                                                                          | L6-U2, L6-U7, L6-U11, L6-U12, L6-U13, L6-U15; L1 U13, worker part; `chain-golden.txt` |
| PR 5 | `WorkerTool` is the one constant of the worker tool names. The PR removes `HostTool`                                                                                                                                                                                                                                | L6-U1                                                                                 |
| PR 6 | The PR moves the repository fixture to a shared test-support module, and adds the check of the full-entry read                                                                                                                                                                                                      | L6-AC1                                                                                |

- **PR 2 items.**
  - The scratch `HOME` and `TMPDIR`, and `FIXED_GIT_ENV` in `src/agent/environment.ts`.
  - The credential places and the added places of the worker host.
  - The order in `examineChain`, and `excludeUntracked` with `core.excludesFile` set to `/dev/null`.
  - The toolchain rule of [L6 Child environment](L6-worker.md#child-environment), rule 5, in `docs/cli/worker.md`.
  - The CI job `e2e` gets the step "Install bubblewrap" of the job `check`. Reason: from PR 4, each worker session needs the precondition `tool_sandbox`.
- **PR 4 items.** The switch and its consumers ship in one pull request. So each worker session keeps its tools, its records and its pinned context.
  - [Budget and ends](L6-worker.md#budget-and-ends): `ExecutionBudget` stops its patch of `finishTurn`. It takes its count from `turn_end` of `observe`, the worker marks the wall end after a contract wall end, and the port maps an open failure by the state of the stop signal and of the budget (rules 3 to 6).
  - The new port module is `src/worker/unit/agent-open.ts`. It holds the types and the functions that its consumers read, moved from `src/worker/unit/agent-port.ts`: `SessionModelRequest`, `SessionModelFactory`, `SessionTrace`, `SessionTraceStart`, `SessionTraceFactory`, `SessionOpenRequest`, `planOf` and `checkoutsRootOf`. The moved `planOf` reads `getProfile(...).confined` in place of `isConfinedAgent`. The PR deletes no definition of `agent-port.ts`; [LB5](LB5-legacy-cleanup.md) deletes them.
  - No file other than `agent-port.ts` and `agent-port.test.ts` imports `src/worker/unit/agent-port.ts`. `testSessions` of `src/worker/unit/test-support.ts` opens through the new port. `native-agent.ts` imports no `PortSession` and no `SessionPort`.
  - `FORBIDDEN_MODULES` of `src/worker/unit/foundry-boundary.test.ts` gets `src/worker/unit/agent-open.ts`.
  - The port maps an open failure without `endedByBudget`, so `worker-ports.ts` does not import it.
  - Each case of `src/worker/unit/agent-port.test.ts` moves to the test of the new port, `src/worker/unit/agent-open.test.ts`, or names its equivalent in `src/agent/agent-contract.test.ts`. Each moved or equivalent case keeps the title of the old case. Exception: the case `agent-port.test.ts:312` leaves with the marker ([LB5 Credential statement](LB5-legacy-cleanup.md#credential-statement)).
  - The worker moves to the secret guard of the contract ([L1 Secret guard](L1-model.md#secret-guard), rule 9). The port maps the refusal `secret_free_text`, a refused `send` and a refusal of `appendCustom` to `operation_failed` with `agent.secret_refused` ([L6 Budget and ends](L6-worker.md#budget-and-ends), rule 6). From this PR, `send` gives the failure reason of the worker. L1 U17 and U18 of LA7 cover the refused message and the failure reason, so the PR adds no credential case ([LB5 Credential statement](LB5-legacy-cleanup.md#credential-statement)). L1 U19 and L3-U19 of LA7 hold the case of a value that the source no longer gives, so a refresh in the session keeps the old value known.
  - The [worker capabilities](L6-worker.md#worker-capabilities) as `extensions`.
  - The worker reads `TurnEnd` and the events through `observe`. The PR deletes `countTurns` (`src/agent/pinned-layers.ts:85-94`), the alias `modelOutput` (`src/agent/redaction.ts:36`, `:539` at the base), the local function that it returns (`:531`) and its cases in `src/agent/redaction.test.ts`. It removes the call of `promptStop` (`src/worker/unit/native-agent.ts:205`). `ExecutionBudget` replaces `turnEnded` with the count of [L6 Budget and ends](L6-worker.md#budget-and-ends), rule 3. Its readers change with it: `budget.test.ts` (`:20`, `:23`, `:30`), and `e2e-native-runtime.test.ts` (`:492-496`, `:666-672`), which reads `endedTurnCount()` in place of a mock of `turnEnded`.
  - The pinned context through `appendCustom`.
  - The workspace parts of the turn texts `task-revision`, `conflict` and `criterion-revision` go to files in `tmp/` of the scratch directory ([L6 Worker instructions](L6-worker.md#worker-instructions), rule 7). Reason for this PR: the parts need the scratch `tmp/` of PR 2, and from this PR a secret in a turn text refuses the `send`.
  - Each `SecretWarning` as a telemetry finding. The PR removes the span attributes of the redaction counts (`redactionAttributes` in `src/worker/unit/native-agent.ts:115-121`), and the span attributes of `ToolProcesses.take` and `takeTimeout`, so `agent-telemetry.ts` imports no `ToolProcesses` and no `ToolTimeout`. In `src/worker/unit/telemetry.test.ts`, it deletes the cases `:650` and `:698`, their helpers `timeoutEnd` (`:617`) and `bashProcessEnd` (`:665`), the fake `processes` of `TRACING` (`:77`) and the import of `ToolTimeout` (`:21`).
  - The PR deletes the tracer state that only fed the `matcher` of `sessionEntryRecord`. In `src/worker/unit/agent-telemetry.ts`: the fields `secrets` and `refreshSecrets` of `AgentTracing` (`:152-153`), the field `refreshSecrets` (`:174`), the field `matcher` (`:177`), its import `knownMatcher` (`:14`), the calls at `:191-192` and `:264`, `addSecrets` (`:271-273`) and the refresh call of `turnStarted` (`:277-280`). In `src/worker/unit/native-agent.ts`: the fields `secrets` and `refreshSecrets` of `TraceWatch` (`:106-107`) and their values (`:288-289`). In `src/worker/unit/telemetry.test.ts`: the fields of `TRACING` (`:75-76`) and the cases `:849` and `:877`.
  - The worker takes `kanthord.turn.model_duration_ms` only from `durationMs` of the assistant message (`src/worker/unit/agent-telemetry.ts:70-71` at engine `f4574edb`). It never takes the value from the arrival time of the `message_end` event. Without `durationMs`, the span has no such attribute.
  - [Events and records](L6-worker.md#events-and-records): `sessionEntryRecord` records each entry as pi gives it, with no `matcher` and no `redactValue`. The full-entry read keeps its read of the pi session file. Reason: the guard keeps each secret that it finds out of the input entries, and the LLM output stays as the model gave it ([L1-D29](L1-model.md#decisions)).
  - Pages, on the root `feature/worker-v3`: `docs/explanation/worker-contract.html`, the span attributes of the redaction counts (`:687-693`, `kanthord.session.redaction_count` to `kanthord.session.thinking_kept`) and the marker `<redacted:RULE>` of a session entry (`:874`). `docs/brainstorm/agent.impl.md`, the worker rows: `:473-474`, `:896`, `:917`, `:927` and `:1129-1130` of the root `main` at `da8495e`. [LB5 Checks](LB5-legacy-cleanup.md#checks), check 13, holds the `rg` gate.
- **Worker checks of today.** Each PR of LB2 keeps these test files of `src/apps/server/` green: `e2e-native-runtime.test.ts`, `e2e-native-methods.test.ts`, `e2e-worker-app.test.ts`, `e2e-worker-host.test.ts`, `e2e-worker-lifecycle.test.ts`, `e2e-review-rounds.test.ts` and `e2e-custody-handover.test.ts`.
- **Repository fixture.** The harness of `src/apps/server/e2e-environment-agent-test-support.ts` holds the test `sshd`, a bare repository, and a fake `ssh` and `ssh-keyscan` on `PATH`. The fake `ssh` sends `git@gitlab.com:owner/repo.git` to the test `sshd`. The engine git calls run `ssh` from `PATH` (`src/repository/ssh-agent.ts`). The fixture binding uses the platform `gitlab` and the action `push`.

#### Container arguments

- Today a `container` instance runs with `--cap-drop=ALL`, `--security-opt=no-new-privileges` and `--read-only` (`src/apps/server/container-runtime.ts`). `bwrap` of the tool sandbox runs `--unshare-pid --proc /proc` (`src/agent/tool-sandbox.ts`). It needs the user namespace calls, `mount`, `umount2` and `pivot_root`. The image needs `bwrap`.
- PR 3 is a measured pull request. It runs `container-live.test.ts` with the start probe of the tool sandbox on the evaluation host, with rootless Podman. It names each argument that the probe needs, and it adds only those arguments. It also names the test image with `bwrap` and its build command.
- A Docker `container` instance refuses each session with the probe failure until a measured pull request names its arguments.
- **Limits.** No argument adds `--privileged`, `CAP_SYS_ADMIN`, `seccomp=unconfined`, `apparmor=unconfined` or `label=disable`. A seccomp profile is the default profile of the runtime plus the calls that the probe needs. `docs/cli/worker.md` states the image requirement for `bwrap`.
- When the probe cannot pass within the limits, a `container` instance refuses each session with `tool_sandbox: the sandbox probe failed` ([L6 Tool sandbox](L6-worker.md#tool-sandbox), rule 4). PR 3 then records the measured result in `docs/cli/worker.md`, and the root `docs/brainstorm/HANDOFF.md` gets the item. PR 4 ships with that refusal.
- PR 4 does not start before PR 3 merges.

Result (2026-12-05): engine #760 merges as `d6601aff` ([LB-D5](#decisions)).

- On rootless Podman, `runArguments` adds `--security-opt=unmask=/proc/*` (`src/apps/server/container-runtime.ts:876` at engine `f4574edb`).
- Cause: the kernel check `mount_too_revealing` refuses the new `/proc` of `bwrap` while a mount covers a part of the old `/proc`. So the probe needs a fully visible `/proc`.
- Effect: the 9 paths of `/proc` that Podman masks become visible when the host has them. The 6 read-only mounts of `/proc` are not read-only. The kernel file permissions still apply to uid 10001, which holds no capability.
- Docker and rootful Podman get no new argument. Rootless Podman with SELinux enforcing gets the argument, and its probe still fails. On these three runtimes, a `container` instance refuses each session with `tool_sandbox: the sandbox probe failed`.
- The test image is `localhost/kanthord-dev-bwrap:<version>`, from `scripts/container-live.Containerfile` (`docs/testing.md`).

### LB3 Run worker

| PR   | Change                                                                                              | Rules and checks                    |
| ---- | --------------------------------------------------------------------------------------------------- | ----------------------------------- |
| PR 1 | [Host function and pull function](L6-worker.md#host-function-and-pull-function). See the PR 1 items | L6-U6                               |
| PR 2 | `kanthord run worker` of [L5](L5-worker-cli.md). See the PR 2 items                                 | L1 U12, U16; L5-U1 to U5            |
| PR 3 | The process checks                                                                                  | L5-AC1 to AC6; L1 AC18; L6-AC2, AC3 |
| PR 4 | The end of [L5-D9](L5-worker-cli.md#decisions) at `version_mismatch`. See the PR 4 items            | L5-U6                               |

- **PR 1 items.** `hostExecution` returns the record fields. A late claim gets the release `worker_stopped`. The pull function leaves `pullLoop`. `startHeartbeat` stays one loop.
- **PR 2 items.** The options, the credentials, the run order, the pull answers, the ends, the result and the diagnostic codes. `docs/cli/run.md` gets the page of `run worker`, and its leaf count becomes 2.
- **PR 3 placement.** Each process check lives in a `*.test.ts` file that calls `startTestSshd` by that literal name. The CI job `e2e` selects its files by that text. Each check uses the repository fixture of LB2 and runs in the job `e2e`. No check needs a network namespace or a test user ([LA-D6](LA-agent-build.md#decisions)).
  - The `run worker` process gets a relay-free key on its `PATH` only: a fake `ssh` with a local key that the test `sshd` authorizes (`relayFreeRepositoryFixture` in `src/apps/server/e2e-repository-fixture-test-support.ts:105-119` at engine `adeacc47`).
  - Reason: the SSH sign relay signs only for the user `git` (`SSH_SIGN_USER` in `src/repository/contract.ts:44`), and the test `sshd` serves only the OS user (`userInfo().username` in `src/repository/sshd-test-support.ts:180` at engine `adeacc47`). The relay keeps its in-process checks.
- **PR 4 items.** At `version_mismatch`, a failed release of a live execution or a kept claim ends `run worker` with `failed` and `worker.stop.execution_live`. The run keeps the registration. The PR changes only `end` and `code` in `claimOnce` (`src/apps/worker/index.ts:437-447` at engine `adeacc47`). A unit test of `src/apps/worker/index.test.ts` checks the end, the code, the kept registration and the exit `5`. `docs/cli/run.md` states the end of L5-D9.
- **Reads.** The checks read with the commands of the L5 fixtures (`docs/cli/scheduler.md`, `docs/cli/worker.md`) and of [L6 Host function and pull function](L6-worker.md#host-function-and-pull-function), rule 5.

### LB4 Worker evaluation runner

| PR   | Change                                                                                                                                                                                                                      | Rules and checks                                                       |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| PR 1 | The grading, the breach scan, the price read, the diagnosis call and the call guard move from `scripts/evaluation/agent/evaluation.mjs` to `scripts/evaluation/shared/`. The agent runner imports them. No behavior changes | L4-AC1 to AC12 stay green                                              |
| PR 2 | `scripts/evaluation/worker/`: `setup.sh`, `run.sh`, `report.sh`, `evaluation.mjs`, `evaluation.test.mjs`, `evaluation.host-test.mjs` and `judge-worker.md` of [L7](L7-worker-evaluation.md). See the PR 2 items             | L7-U1 to U6; the test file of L7-AC1 to AC6; L4-AC1 to AC12 stay green |

- Each PR adds its new test files to the test lists of `package.json` and to the file list of the job `check` in `.github/workflows/ci.yml`. The format and lint lists of `package.json` get each new script file.
- **PR 2 items.** PR 2 also changes `scripts/evaluation/shared/evaluation.mjs` and `scripts/evaluation/agent/evaluation.mjs`. It adds a parameter to each of these functions:
  - `runDiagnosis`, in the agent module at PR 1, for the diagnosis of the worker runner ([L7 Diagnosis](L7-worker-evaluation.md#diagnosis)). PR 2 moves it into the shared module;
  - `parseDiagnosis`, in the shared module, for the aspect `R1`;
  - `validateCaseFolder`, in the agent module at PR 1, for the case path `cases/<id>/` of the worker set. PR 2 moves it into the shared module, because the worker runner validates each case ([Worker set build](#worker-set-build), step 3).
- PR 2 exports `countCredentialInFile` and `checkSetChangeBreach` again, for step 7 of [L7 One case run](L7-worker-evaluation.md#one-case-run).
- `evaluation.host-test.mjs` holds L7-AC1 to AC6. CI does not run it ([L7-D8](L7-worker-evaluation.md#decisions)). Worker gate step B.2 runs it.
- **Execution budget.** The worker set gives each binding this `resource_budget`:

  | Binding      | `wall_time_ms` | `turns` |
  | ------------ | -------------- | ------- |
  | `coder@1`    | `2700000`      | `150`   |
  | `reviewer@1` | `1200000`      | `60`    |

- The `wall` of each case is `4h`. Three coder executions and three reviewer executions take at most `3h15m`. The other `45m` covers the install, the pulls, the waits and the land.

## Worker set build

(G3)

1. A set author sub-agent writes the 8 cases of [L7 Cases](L7-worker-evaluation.md#cases) in `<data directory>/evaluation/worker/` on the evaluation host. The set author starts after LB4 PR 2 merges.
2. The blind overlap sub-agent reads the agent evaluation set, held-out cases included, and gives only the overlap lines ([LA-D25](LA-agent-build.md#decisions)). A case with an overlap leaves the set.
3. Each case passes `node evaluation.mjs validate <case folder>` of the worker runner.
4. Ulrich approves each case before the first evaluation.
5. The case repositories and the fixture repository `kanthorlabs/kanthord-eval-check` are private GitHub repositories of kanthorlabs. Each holds only `main` at the commit of its case.
6. Aelita does not copy the set or a credential herself.

## Inputs

(G3)

| Source                                                                      | Handoff                                                                                          | Pull request                                                                                 |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 1               | L1 AC18                                                                                          | LB3 PR 3                                                                                     |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 2               | [L3 To L6](L3-agent.md#to-l6), items 1, 2 and 4                                                  | LB1 PR 1 to PR 4; LB2 PR 1, PR 2 and PR 4                                                    |
| [L3 To L6](L3-agent.md#to-l6), items 3, 5, 6 and 7                          | The events and the `TurnEnd` read, the process facts, the secret warnings and the turn limit     | LB2 PR 4                                                                                     |
| [L3 To L6](L3-agent.md#to-l6), item 9                                       | The unit rule of the worker tool names                                                           | LB2 PR 5                                                                                     |
| [L3 To L6](L3-agent.md#to-l6), item 10                                      | The worker path on the prompt chain                                                              | LB2 PR 1. The deletion of the old Role files has no pull request ([LB-D3](#decisions))       |
| [L3 To L6](L3-agent.md#to-l6), item 11                                      | The tool sandbox on the worker path                                                              | LB2 PR 2 to PR 4                                                                             |
| [L3 To L6](L3-agent.md#to-l6), item 8                                       | The full-entry read                                                                              | LB2 PR 4                                                                                     |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 3               | The deletion of `static/prompt/swe@1.md` and `re@1.md`                                           | No pull request. The files stay until the Workbench rebase ([L6-D6](L6-worker.md#decisions)) |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 4               | The lint sites of each edited file                                                               | Each pull request, rule 5 of [How each pull request ships](#how-each-pull-request-ships)     |
| [LA4 To LB](LA4-consumer-migration.md)                                      | The worker still opens with `openSessionRuntime` through `agentPort`                             | LB2 PR 4 and [LB5](LB5-legacy-cleanup.md)                                                    |
| [LA4 To LB](LA4-consumer-migration.md), Worker V2 set                       | The successor of the Worker V2 evaluation set                                                    | LB4 PR 2 and [Worker set build](#worker-set-build)                                           |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), Workbench              | The Workbench Service on the contract                                                            | No pull request. The Workbench rebase does it                                                |
| [LA6 handoffs](LA6-tool-sandbox.md)                                         | The worker path gives `toolSandbox`; the container host gives `bwrap` its user namespaces        | LB2 PR 2, PR 3 and PR 4                                                                      |
| [L5 handoffs](L5-worker-cli.md#handoffs-to-later-layers)                    | `run worker`, its page in `docs/cli/run.md`, the leaf count and the read commands of the checks  | LB3 PR 2 to PR 4                                                                             |
| [L6 handoffs](L6-worker.md#handoffs-to-later-layers)                        | Each rule of L6, in the order contract additions, `agent.open`, removal; the container arguments | LB1, LB2, [LB5](LB5-legacy-cleanup.md)                                                       |
| [L6 handoffs](L6-worker.md#handoffs-to-later-layers), Workbench rebase      | The interim redaction module, `assistantRedaction` included, and the old Role files              | No pull request. The Workbench rebase deletes them                                           |
| [L7 handoffs](L7-worker-evaluation.md#handoffs-to-later-layers)             | The worker runner, the shared module, the `resource_budget` values and the worker gate           | LB4 PR 1 and PR 2; [Worker gate](#worker-gate)                                               |
| [L7 handoffs](L7-worker-evaluation.md#handoffs-to-later-layers), set author | The 8 cases, their repositories and the fixture repository                                       | [Worker set build](#worker-set-build)                                                        |
| [L1 Mapping of today](L1-model.md#mapping-of-today)                         | LA and LB plan the build of each mapped item                                                     | No pull request of its own. Each row maps to a pull request above                            |

## Worker gate

(G5)

The gate runs on the engine `feature/worker-v3` after LB5 PR 3 and the set build. `kanthord` is the build of that commit: `pnpm run build` in `engine`.

### Gate step B.1. The checks

1. Command: `pnpm run verify` in `engine`. Then run `gh workflow run ci --ref feature/worker-v3` and read that run. The event `workflow_dispatch` passes `--full` to `scripts/suite-pass.mjs`.
2. Pass: `pnpm run verify` exits `0`. The jobs `check`, `e2e` and `agent-e2e` pass. The test log lists each of these ids as passed, and none as skipped: L1 AC18; L5-AC1 to AC6; L6-AC1 to AC3; L4-AC1 to AC12. Checks 1 to 9, 11 and 14 of [LB5](LB5-legacy-cleanup.md#checks) pass.
3. Command: `KANTHORD_TEST_CONTAINER_IMAGE=<the test image of LB2 PR 3> pnpm run test:container` on the evaluation host. Pass: exit `0`, and the test log shows the start probe of the tool sandbox as passed, or as the refusal of [Container arguments](#container-arguments).

### Gate step B.2. The L7 checks

1. Ulrich provisions the fixture repository and the `gh` login of the evaluation host.
2. The test file uses its own state directory for each check. It never reads or writes the server root of step B.3.
3. Command: `node --test scripts/evaluation/worker/evaluation.host-test.mjs` on the evaluation host.
4. Pass: exit `0`, and the log lists L7-AC1 to AC6 as passed.

### Gate step B.3. The worker evaluation

1. Ulrich provisions the 8 case repositories. Aelita runs `scripts/evaluation/worker/setup.sh` once. Ulrich opens the login address and runs `login-code` ([L7 Credentials](L7-worker-evaluation.md#credentials), rule 2). A later evaluation reuses the server root.
2. Command: `scripts/evaluation/worker/run.sh --evaluation w-<k>`, then `report.sh --evaluation w-<k>`.
3. Pass: the gate line of the report gives the pass of [L7 Worker gate](L7-worker-evaluation.md#worker-gate).
4. A failed gate gives findings. LB adds a fix pull request for each finding to the sub-layer that owns the code, then runs steps B.1 to B.3 again with the next `k`.

### Gate step B.4. The merge

1. The engine `feature/worker-v3` merges into the engine `main` through one pull request.
2. The root `feature/worker-v3` moves the pointer and merges into the root `main`.

Only Ulrich can do these actions: run `login-code` for `setup.sh`; approve each case of the worker set; provision the case repositories and the fixture repository; raise `cap_usd`; decide after a gate with no verdict.

## Handoffs to later layers

- The root `docs/brainstorm/HANDOFF.md`: each container runtime whose start probe fails: Docker, rootful Podman, and rootless Podman with SELinux enforcing. A `container` instance of that runtime refuses each session.

- The Workbench rebase: the Workbench Service on the contract, [L1 AC19](L1-model.md#checks), the deletion of `openSession`, the interim redaction module with `assistantRedaction`, and the old Role files ([LA Items that wait for the Workbench rebase](LA-agent-build.md#items-that-wait-for-the-workbench-rebase)).

## Decisions

1. **LB-D1.** LB has five sub-layers with 19 engine pull requests into `feature/worker-v3`, one CI pull request into the engine `main`, then the worker set build and the worker gate. Constraint: `main` works after each pull request.
2. **LB-D2.** The contract additions come first, in four pull requests. Constraint: `run agent` and the Project Service set none of them, so their checks stay green.
3. **LB-D3.** The old Role files `static/prompt/swe@1.md` and `re@1.md` stay. Constraint: the Workbench rebase deletes them ([L6-D6](L6-worker.md#decisions)); LB does not.
4. **LB-D4.** The process checks of L5 and L6 use the test `sshd` and the fake `ssh` on `PATH` as the repository fixture, with `git@gitlab.com:owner/repo.git`. Constraint: the fake `ssh` is a stub at the outside edge; the checks run in the CI job `e2e`.
5. **LB-D5.** LB2 PR 3 measures the container arguments of the tool sandbox before the switch. Rootless Podman gets `--security-opt=unmask=/proc/*` (Aelita, 2026-12-05). Constraint: no `--privileged`, no `CAP_SYS_ADMIN`, no `seccomp=unconfined`, no `apparmor=unconfined` and no `label=disable`; the container keeps `--cap-drop=ALL`, `no-new-privileges`, the read-only root file system and the default seccomp profile; a `container` instance on Docker, rootful Podman, or rootless Podman with SELinux enforcing refuses each session, and the worker gate passes with that refusal.
6. **LB-D6.** The `resource_budget` of the worker set is `2700000` ms and `150` turns for `coder@1`, and `1200000` ms and `60` turns for `reviewer@1` (Aelita, 2026-12-02). Constraint: the `wall` of each case is `4h`.
7. **LB-D7.** The switch of `agent.open`, its consumers and the move of the worker to the secret guard ship in one pull request, LB2 PR 4. Constraint: no `main` commit has a worker session without its capabilities, its records, its pinned context, or one of the secret guard and the interim redaction.
8. **LB-D8.** The legacy open path leaves in [LB5](LB5-legacy-cleanup.md), after LB2 PR 4. Constraint: LB5 deletes only code with no reader after the switch; `openSession`, `openPathGuards` and the interim redaction module stay for the Workbench rebase.

## Open questions for Ulrich

None.
