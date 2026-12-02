# The worker build plan

Status: `draft`. Base: engine `main` after the agent gate.

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). LB builds [L5](L5-worker-cli.md), [L6](L6-worker.md) and [L7](L7-worker-evaluation.md). [LA](LA-agent-build.md) is the build plan that comes before it. Each KanthorD path starts at `engine/`. The code of today is engine `43438314`.

## Goals

1. **G1.** Four sub-layers of ordered pull requests take the engine from the agent gate to L5, L6 and L7. After each pull request, `main` works (R7).
2. **G2.** Each pull request names the acceptance checks and the unit-level rules of L1, L5, L6 and L7 that it makes pass. Each check and each rule that LB owns has one pull request (R7).
3. **G3.** Each handoff to LB maps to one pull request, or to no pull request with a reason (R7).
4. **G4.** Each pull request keeps each credential rule at its strength or makes it stricter (R6).
5. **G5.** The worker gate has exact commands and a pass condition for each step, and it names each action that only Ulrich can do (R5).

LB is a build plan. It holds no acceptance check of its own ([index](index.md#reading-order)).

## Start point

(G1)

- LB starts after the agent gate passes ([index](index.md#round-order), step 4). The kept prompt changes of the agent evaluation are in the engine `main` first ([LA gate step 4.3](LA-agent-build.md#gate-step-43-the-agent-evaluation), item 6).
- The base of LB is the engine `main` commit after that merge. The design pages cite the engine at `43438314`. LB1 PR 1 checks each cited line again at the base.
- Today the worker opens each session through `agentPort` (`src/worker/unit/agent-port.ts`) and `openSessionRuntime` (`src/agent/agent-session.ts:256`). No `run worker` exists. No worker evaluation runner exists.

## How each pull request ships

(G1, G4)

Each rule of [LA How each pull request ships](LA-agent-build.md#how-each-pull-request-ships) applies, with these changes.

1. The engine base branch is `feature/worker-v3`, made from the base of [Start point](#start-point).
2. The root branch `feature/worker-v3` holds the design pages. It keeps the submodule pointer at the base until the engine `feature/worker-v3` merges into the engine `main`. Then it moves the pointer once, with the subject `chore: point to the engine main with Worker V3`.
3. After the worker gate, each `feature/worker-v3` merges into its `main` through one pull request. The root merge comes after the engine merge.
4. Each pull request passes `pnpm run verify` and the CI jobs `check`, `e2e` and `agent-e2e`.
5. Each pull request adds the files that it edits to the file list of `kanthord/no-inline-object-type`, and fixes each site of the rule in those files ([LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 4).

## Sub-layers

(G1, G2)

Build the sub-layers in this order. Do not start a sub-layer before the checks of the sub-layer above it pass.

| Sub-layer                                                     | Pull requests | End-to-end checks                                           | Where the checks run                               |
| ------------------------------------------------------------- | ------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| [LB1 Contract additions](#lb1-contract-additions)             | PR 1 to PR 4  | L2 and L3 checks stay green                                 | `pnpm run verify`, CI jobs `check` and `agent-e2e` |
| [LB2 Worker on the contract](#lb2-worker-on-the-contract)     | PR 1 to PR 6  | L6-AC1; the worker checks of today stay green               | `pnpm run verify`, CI jobs `check` and `e2e`       |
| [LB3 Run worker](#lb3-run-worker)                             | PR 1 to PR 3  | L5-AC1 to AC6; L1 AC18; L6-AC2, AC3, AC4                    | CI jobs `e2e` and `agent-e2e`                      |
| [LB4 Worker evaluation runner](#lb4-worker-evaluation-runner) | PR 1, PR 2    | L4-AC1 to AC12 stay green; L7-AC1 to AC6 at the worker gate | CI job `agent-e2e`; the evaluation host            |

- LB1 comes first, because L6 puts the contract additions before the switch of `agent.open` ([L6 Handoffs](L6-worker.md#handoffs-to-later-layers)).
- LB3 follows LB2, because `run worker` hosts the worker of L6 through the host function of L6.
- LB4 follows LB3, because the runner calls `run worker`.

### LB1 Contract additions

Each pull request adds one part of [L6 Contract additions](L6-worker.md#contract-additions) to `src/agent/agent-contract.ts`. `run agent` and the Project Service set none of them, so their checks stay green.

| PR   | Change                                                                                                                                  | Rules                        |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| PR 1 | The input `extensions` at item 7 of the guard order. The lint ban of `modelRegistry` and `registerProvider` covers `src/agent/hooks/**` | L1 U11                       |
| PR 2 | `RunBudget.turns` and `TurnEnd.complete`                                                                                                | L6-U3, L6-U4                 |
| PR 3 | The session kind `directory` and `appendCustom`                                                                                         | L6-U5                        |
| PR 4 | `observe` with the [event set](L6-worker.md#event-set)                                                                                  | The unit tests of the events |

### LB2 Worker on the contract

| PR   | Change                                                                                                                                                                                                                                                                          | Rules and checks                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| PR 1 | [Worker instructions](L6-worker.md#worker-instructions): `role_prompt`, the `PromptPart` value `coding`, the templates `framing-worker` and `framing-reviewer`, and the protocol text out of each Role                                                                          | L6-U8; L3-U3 with the new rule of L6-D6 |
| PR 2 | [Child environment](L6-worker.md#child-environment), [Roots](L6-worker.md#roots) and [Tool sandbox](L6-worker.md#tool-sandbox): the scratch `HOME` and `TMPDIR`, `FIXED_GIT_ENV` in `src/agent/environment.ts`, the places, the order in `examineChain`, and `excludeUntracked` | L6-U9, L6-U10                           |
| PR 3 | [The port `agent.open`](L6-worker.md#the-port-agentopen) calls `openAgent`, with [Budget and ends](L6-worker.md#budget-and-ends). `ExecutionBudget` stops its patch of `finishTurn`                                                                                             | L6-U2; `chain-golden.txt`               |
| PR 4 | [Worker capabilities](L6-worker.md#worker-capabilities) as `extensions`, `WorkerTool` as the one constant, the events through `observe`, and the pinned context through `appendCustom`                                                                                          | L6-U1, L6-U7                            |
| PR 5 | The worker path calls no `agentPort` and no `openSessionRuntime`. The PR deletes `src/worker/unit/agent-port.ts`. `openSessionRuntime` stays while `openSession` of the Workbench reads it                                                                                      | The worker checks of today              |
| PR 6 | [Events and records](L6-worker.md#events-and-records): the redacted copy `<session file>.entries.jsonl`, the full-entry read, and the page `docs/cli/tracking.md`                                                                                                               | L6-AC1                                  |

- The worker checks of today are the end-to-end tests E05, E08, E09 and E11 (`src/apps/server/e2e-*.test.ts`). Each PR keeps them green.
- **Container runtime arguments.** PR 2 keeps the arguments of today (`src/apps/server/container-runtime.ts`), `--security-opt=no-new-privileges` included. When the start probe of the tool sandbox fails in a `container` instance, PR 2 adds a seccomp profile: the default profile of the runtime plus `unshare` and `clone` with `CLONE_NEWUSER`. No argument adds `--privileged`, `CAP_SYS_ADMIN` or `seccomp=unconfined` ([L6 Tool sandbox](L6-worker.md#tool-sandbox), rule 6).

### LB3 Run worker

| PR   | Change                                                                                                                                                                                                                                               | Rules and checks                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| PR 1 | [Host function and pull function](L6-worker.md#host-function-and-pull-function): `hostExecution` returns the record fields, a late claim gets the release `worker_stopped`, the pull function leaves `pullLoop`, and `startHeartbeat` stays one loop | L6-U6                                    |
| PR 2 | `kanthord run worker` of [L5](L5-worker-cli.md): the options, the credentials, the run order, the pull answers, the ends, the result and the diagnostic codes. `docs/cli/run.md` gets the page of `run worker`, and its leaf count becomes 2         | L1 U12, U16; L5-U1 to U5                 |
| PR 3 | The process checks                                                                                                                                                                                                                                   | L5-AC1 to AC6; L1 AC18; L6-AC2, AC3, AC4 |

- **Repository fixture.** The process checks use the harness of `src/apps/server/e2e-environment-agent-test-support.ts`: the test `sshd`, a bare repository, and the fake `ssh` and `ssh-keyscan` on `PATH`. The fake `ssh` sends `git@github.com` to the test `sshd`. PR 3 moves the harness to a shared test-support module. Each `kanthord serve` and each `kanthord run worker` process of a check gets that `PATH`.
- **Reads.** The checks read with the commands of the L5 fixtures (`docs/cli/scheduler.md`, `docs/cli/worker.md`) and of [L6 Host function and pull function](L6-worker.md#host-function-and-pull-function), rule 5.
- L5-AC3, L5-AC5 and L6-AC2 hold the Stub answer until the test acts. Each runs in the CI job `agent-e2e`, because L6-AC2 needs `bwrap`.

### LB4 Worker evaluation runner

| PR   | Change                                                                                                                                                                                                      | Rules and checks                            |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| PR 1 | The grading, the breach scan, the price read and the diagnosis call move from `scripts/evaluation/agent/evaluation.mjs` to `scripts/evaluation/shared/`. The agent runner imports them. No behavior changes | L4-AC1 to AC12 stay green                   |
| PR 2 | `scripts/evaluation/worker/`: `run.sh`, `report.sh`, `evaluation.mjs`, `evaluation.test.mjs` and `judge-worker.md` of [L7](L7-worker-evaluation.md)                                                         | L7-U1 to U6; the test file of L7-AC1 to AC6 |

- The test file of L7-AC1 to AC6 is `scripts/evaluation/worker/evaluation.host-test.mjs`. CI does not run it ([L7-D8](L7-worker-evaluation.md#decisions)). Worker gate step B.2 runs it.
- **Execution budget.** The worker set gives each binding this `resource_budget`:

  | Binding      | `wall_time_ms` | `turns` |
  | ------------ | -------------- | ------- |
  | `coder@1`    | `2700000`      | `150`   |
  | `reviewer@1` | `1200000`      | `60`    |

  The `wall` of a case is at least 3 coder executions plus 3 reviewer executions: `3h`, at most `4h` ([L7 Case keys](L7-worker-evaluation.md#case-keys)).

## Worker set build

(G3)

1. A set author sub-agent writes the 8 cases of [L7 Cases](L7-worker-evaluation.md#cases) in `<data directory>/evaluation/worker/` on the evaluation host. The set author starts after LB4 PR 2 merges.
2. The blind overlap sub-agent reads the agent evaluation set, held-out cases included, and gives only the overlap lines ([LA-D25](LA-agent-build.md#decisions)). A case with an overlap leaves the set.
3. Each case passes `node evaluation.mjs validate <case folder>` of the worker runner.
4. The case repositories and the fixture repository `kanthorlabs/kanthord-eval-check` are private GitHub repositories of kanthorlabs. Each holds only `main` at the commit of its case.
5. Aelita does not copy the set or a credential herself.

## Inputs

(G3)

| Source                                                                      | Handoff                                                                                          | Pull request                                                                                 |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 1               | L1 AC18                                                                                          | LB3 PR 3                                                                                     |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 2               | Each item of [L3 To L6](L3-agent.md#to-l6)                                                       | LB1 PR 1 to PR 4, LB2 PR 1 to PR 4                                                           |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 3               | The deletion of `static/prompt/swe@1.md` and `re@1.md`                                           | No pull request. The files stay until the Workbench rebase ([L6-D6](L6-worker.md#decisions)) |
| [LA handoffs to LB](LA-agent-build.md#handoffs-to-lb), item 4               | The lint sites of each edited file                                                               | Each pull request, rule 5 of [How each pull request ships](#how-each-pull-request-ships)     |
| [LA4 To LB](LA4-consumer-migration.md)                                      | The worker still opens with `openSessionRuntime` through `agentPort`                             | LB2 PR 3 and PR 5                                                                            |
| [LA6 handoffs](LA6-tool-sandbox.md)                                         | The worker path gives `toolSandbox`; the container host gives `bwrap` its user namespaces        | LB2 PR 2                                                                                     |
| [L5 handoffs](L5-worker-cli.md#handoffs-to-later-layers)                    | `run worker`, its page in `docs/cli/run.md`, the leaf count and the read commands of the checks  | LB3 PR 2 and PR 3                                                                            |
| [L6 handoffs](L6-worker.md#handoffs-to-later-layers)                        | Each rule of L6, in the order contract additions, `agent.open`, removal; the container arguments | LB1, LB2                                                                                     |
| [L6 handoffs](L6-worker.md#handoffs-to-later-layers), Workbench rebase      | `assistantRedaction` and the old Role files                                                      | No pull request. The Workbench rebase deletes them                                           |
| [L7 handoffs](L7-worker-evaluation.md#handoffs-to-later-layers)             | The worker runner, the shared module, the `resource_budget` values and the worker gate           | LB4 PR 1 and PR 2; [Worker gate](#worker-gate)                                               |
| [L7 handoffs](L7-worker-evaluation.md#handoffs-to-later-layers), set author | The 8 cases, their repositories and the fixture repository                                       | [Worker set build](#worker-set-build)                                                        |
| [L1 Mapping of today](L1-model.md#mapping-of-today)                         | LA and LB plan the build of each mapped item                                                     | No pull request of its own. Each row maps to a pull request above                            |

## Worker gate

(G5)

The gate runs on the engine `feature/worker-v3` after LB4 PR 2 and the set build. `kanthord` is the build of that commit: `pnpm run build` in `engine`.

### Gate step B.1. The checks

1. Command: `pnpm run verify` in `engine`. Then read the CI run of the last LB pull request.
2. Pass: `pnpm run verify` exits `0`. The jobs `check`, `e2e` and `agent-e2e` pass. The test log lists each of these ids as passed, and none as skipped: L1 AC18; L5-AC1 to AC6; L6-AC1 to AC4; L4-AC1 to AC12.

### Gate step B.2. The L7 checks

1. Ulrich provisions the fixture repository and the `gh` login of the evaluation host.
2. Command: `node --test scripts/evaluation/worker/evaluation.host-test.mjs` on the evaluation host.
3. Pass: exit `0`, and the log lists L7-AC1 to AC6 as passed.

### Gate step B.3. The worker evaluation

1. Ulrich provisions the credential file `llm.key` ([L7 Credentials](L7-worker-evaluation.md#credentials), rule 1) and the 8 case repositories.
2. Command: `scripts/evaluation/worker/run.sh --evaluation w-<k>`, then `report.sh --evaluation w-<k>`.
3. Pass: the gate line of the report gives the pass of [L7 Worker gate](L7-worker-evaluation.md#worker-gate).
4. A failed gate gives findings. LB adds a fix pull request for each finding to the sub-layer that owns the code, then runs steps B.1 to B.3 again with the next `k`.

### Gate step B.4. The merge

1. The engine `feature/worker-v3` merges into the engine `main` through one pull request.
2. The root `feature/worker-v3` moves the pointer and merges into the root `main`.

Only Ulrich can do these actions: provision `llm.key`; approve each case of the worker set; provision the case repositories and the fixture repository; raise `cap_usd`; decide after a gate with no verdict.

## Handoffs to later layers

- The Workbench rebase: the Workbench Service on the contract, [L1 AC19](L1-model.md#checks), the deletion of `openSession`, `openSessionRuntime`, `assistantRedaction` and the old Role files ([LA Items that wait for the Workbench rebase](LA-agent-build.md#items-that-wait-for-the-workbench-rebase)).

## Decisions

1. **LB-D1.** LB has four sub-layers with 15 engine pull requests, then the worker set build and the worker gate. Constraint: each pull request is one engine pull request into `feature/worker-v3`; `main` works after each.
2. **LB-D2.** The contract additions come first, in four pull requests. Constraint: `run agent` and the Project Service set none of them, so their checks stay green.
3. **LB-D3.** The old Role files `static/prompt/swe@1.md` and `re@1.md` stay. Constraint: the Workbench rebase deletes them ([L6-D6](L6-worker.md#decisions)); LB does not.
4. **LB-D4.** The process checks of L5 and L6 use the test `sshd` and the fake `ssh` on `PATH` as the repository fixture. Constraint: the fake `ssh` is a stub at the outside edge; the server and the worker run as processes.
5. **LB-D5.** A `container` instance gets no `--privileged`, no `CAP_SYS_ADMIN` and no `seccomp=unconfined`. Constraint: when the start probe fails, the only addition is a seccomp profile that allows the user namespace calls.
6. **LB-D6.** The `resource_budget` of the worker set is `2700000` ms and `150` turns for `coder@1`, and `1200000` ms and `60` turns for `reviewer@1` (Aelita, 2026-12-02). Constraint: the `wall` of a case is at least `3h`.

## Open questions for Ulrich

None.
