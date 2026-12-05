# L6: The worker

Status: `reviewed`.

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). [L1](L1-model.md) is the model that this page satisfies. [L3](L3-agent.md) is the agent contract that the worker calls. [L5](L5-worker-cli.md) is the worker CLI that this page serves. Each KanthorD path starts at `engine/`. The code of today is engine `43438314`.

## Goals

1. **G1.** The worker opens each agent session only through the agent contract of L3, with every guard of the contract. The worker path stops the use of `agentPort`.
2. **G2.** The page states the worker layer of `coder@1` and `reviewer@1`: the [worker instructions](#worker-instructions), the [worker capabilities](#worker-capabilities) and the [worker tools](#worker-tools).
3. **G3.** Each item that [L3 To L6](L3-agent.md#to-l6), [L1](L1-model.md#handoffs-to-later-layers) and [L5](L5-worker-cli.md#requirements-on-l6) hand to L6 has one rule on this page.
4. **G4.** Each credential rule of today keeps its strength or becomes stricter on the worker path. The exception is the weaker rule of the LLM output that Ulrich accepted in [L1-D29](L1-model.md#decisions).
5. **G5.** Each public behavior of L6 is an end-to-end acceptance check or a unit-level rule with its owning module ([index](index.md#reading-order)).

## Start point

(G1, G3)

- At the LB base `095ff576`, the worker opens each session through `agentPort` (`src/worker/unit/agent-port.ts:150`). `agentPort` calls `openSessionRuntime` (`src/agent/agent-session.ts:258`), not `openAgent` of the contract (`src/agent/agent-contract.ts:734`).
- The guards of that path are `openPathGuards` (`src/agent/agent-session.ts:111-119` at the LB base). They lack the place guard, the secret guard, the start preconditions and the tool sandbox of `contractGuards` (`src/agent/agent-contract.ts:592-612` at the LB base).
- The callers of `openAgent` today are `run agent` (`src/apps/cli/run-agent.ts`) and the Project Service (`src/project/environment-agent.ts`). No worker code calls it.
- The engine holds no item of [L3 To L6](L3-agent.md#to-l6) today. The worker Role is still the combined file `static/prompt/swe@1.md` or `re@1.md` (`src/agent/declarations.ts:19,30`).

## Workers of the coding category

(G2)

The catalog holds the declarations (`WORKER_CATALOG` in `src/worker/catalog.ts`). L6 changes no field of them.

| Worker       | Method       | Profile | Node states                     | Intents                | Chains                           |
| ------------ | ------------ | ------- | ------------------------------- | ---------------------- | -------------------------------- |
| `coder@1`    | `Steps`      | `swe@1` | `Available`                     | `implement`, `examine` | `implementChain`, `examineChain` |
| `reviewer@1` | `Evaluation` | `re@1`  | `Waiting`, `External.Requested` | `implement`, `examine` | `evaluationChain`                |

- `hostedChainOf` selects the chain (`src/worker/unit/native-method.ts:219-230`).
- Each chain opens one agent session for each execution: `implementChain` in its `prepare` phase, `examineChain` in its `tasks` phase, and `evaluationChain` in the step `judgement`.
- The line is the `tasks` phase of each chain behind the line ports (`src/worker/unit/foundry-ports.ts`). L6 keeps each line port and each D32 rule of the line.

## The port `agent.open`

(G1, G3, G4)

1. The port `agent.open` calls `openAgent` of the contract. It builds `AgentInput` from the execution setup, the claim and the workspace of the chain. The worker path no longer calls `agentPort` or `openSessionRuntime`.
2. The input:

   | Field              | Source                                                                                                                                                                                                                                                                                        |
   | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | Profile            | The `agent` of the worker declaration: `swe@1` or `re@1`                                                                                                                                                                                                                                      |
   | Model runtime      | `setup.agents[0]`: `effective_configuration`, the handed-over credential that `credential_id` names, and `connectModel` (`src/worker/unit/model-runtime.ts`)                                                                                                                                  |
   | Level              | `reasoning_effort` of `effective_configuration`                                                                                                                                                                                                                                               |
   | System prompt      | `agents[0].prompt.final` of the execution setup, whole, with its references. The agent adds no text ([L1](L1-model.md#agentworker-boundary), boundary rule 3)                                                                                                                                 |
   | Roots and `cwd`    | [Roots](#roots)                                                                                                                                                                                                                                                                               |
   | Session            | The kind `directory`: the directory `executionSessionDirectory` of the execution and the session `id`, as `sessionManagerOf` today (`src/worker/unit/agent-port.ts:134-147`). When the host gives no session root (`sessionRoot` of `src/worker/unit/native-method.ts:69`), the kind `memory` |
   | Budget             | [Budget and ends](#budget-and-ends)                                                                                                                                                                                                                                                           |
   | `knownSecrets`     | `mergedSecrets` of the handover stores (`src/worker/unit/native-method.ts:81-85`)                                                                                                                                                                                                             |
   | `childEnvironment` | [Child environment](#child-environment)                                                                                                                                                                                                                                                       |
   | `hostHome`         | The scratch home of [Child environment](#child-environment)                                                                                                                                                                                                                                   |
   | `extensions`       | The [worker capabilities](#worker-capabilities) of the profile                                                                                                                                                                                                                                |
   | `consumerTools`    | None. The [worker capabilities](#worker-capabilities) register the [worker tools](#worker-tools)                                                                                                                                                                                              |
   | `toolSandbox`      | [Tool sandbox](#tool-sandbox)                                                                                                                                                                                                                                                                 |
   | `observe`          | The trace sink of the execution ([Events and records](#events-and-records))                                                                                                                                                                                                                   |

3. The input names no execution, no claim, no node and no server address ([L1](L1-model.md#agentworker-boundary), boundary rule 1). The worker keeps them in the closures of its worker tools.

### Child environment

(G4)

1. For each session, the worker host makes a scratch directory `<data directory>/worker/execution/<execution id>/<session id>/` with mode `0700`, and each directory above it with mode `0700`. It holds `home/` and `tmp/`. Reason: `<data directory>/tmp/` is the `TMPDIR` of the worker process (`src/apps/worker/index.ts:195-197`), so the scratch of the agent stays out of it.
2. The child environment is `childEnvironment(env)` of today (`src/agent/environment.ts`), with `HOME` set to `home/` and `TMPDIR` set to `tmp/`, plus the two names of the fixed git environment of `run agent` (`FIXED_GIT_ENV`). LB2 PR 2 moves that constant from `src/apps/cli/run-agent-environment.ts:85` to `src/agent/environment.ts:5` (engine `f4574edb`), so the worker imports no module of `src/apps/cli/`. Each other name of the child environment stays as today, for example `JAVA_HOME`.
3. Reason: the contract treats `HOME` and `TMPDIR` as open places (`OPEN_ENVIRONMENT_NAMES` in `src/agent/agent-contract.ts:211`). The real home of the OS user holds `.ssh`, `.config/kanthord` and the pi directory, so the place check refuses it (`placesOverlap` in `src/agent/start-preconditions.ts:135-144`).
4. The worker host removes `<data directory>/worker/execution/<execution id>/` at the end of the execution.
5. **Consequence.** The setup and the verification of the worker run with the worker environment (`host.env`, `src/worker/unit/native-method.ts:169`), so they read the real home. The agent `bash` reads the scratch home. A toolchain must reach the agent through `PATH` or the workspace, not through a file of the real home such as `~/.nvm` or `~/.rustup`. `docs/cli/worker.md` states this rule for each worker host.

### Roots

(G3)

| Chain                    | Roots                                                             | `cwd`                                                      | Preconditions of the profile                                       |
| ------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| `implement` with `swe@1` | Each checkout of the node (`workspace.node`)                      | The checkout, or the checkouts directory for more than one | `workspace_directory`, `git_worktree`, `git_clean`, `tool_sandbox` |
| `examine` with `swe@1`   | Each tree of `workspace.review(base)`                             | The tree, or the checkouts directory for more than one     | The same                                                           |
| `evaluation` with `re@1` | The review directory and the evidence placement (`reviewRootsOf`) | The review directory                                       | `workspace_directory`, `tool_sandbox`                              |

1. Each checkout of `workspace.node` and each tree of `workspace.review` is the top level of a git worktree. A tree of `workspace.review` is a clone (`cloneSnapshot`), or a reused tree (`prepareReviewTree` in `src/worker/unit/workspace.ts:787-797`). A checkout of `workspace.node` can be the checkout of an earlier execution of the node (`reuseNodeTree` in `src/worker/unit/workspace.ts:331-374`).
2. The precondition check runs on each root. The checkouts directory is no git worktree, and the check does not read it as a root.
3. The order of `agent.open` and `env.setup` differs by chain (`src/worker/unit/chain-golden.txt`). In `implementChain`, `agent.open` runs in `prepare` before `env.setup(live)` in `start`. In `examineChain`, `env.setup(examine)` runs in `prepare`, and `agent.open` runs later in `tasks`, in parallel with `verify.node` (`[PAR] tasks.inputs`).
4. **Order in `examineChain`.** `agent.open` completes before `verify.node` starts. Reason: `verify.node` runs the node commands in the same trees (`src/worker/unit/step-verify-node.ts:26-40`), and `git_clean` must not read a tree while a command writes to it. `chain-golden.txt` shows the two steps in sequence.
5. **Untracked output.** `git_clean` reads untracked files (`--untracked-files=normal`, `checkGitClean` in `src/agent/start-preconditions.ts:106-126`). The setup step already writes its untracked output to `.git/info/exclude` (`excludeUntracked` in `src/worker/unit/local-git.ts:1271-1293`). It lists the output with `--exclude-standard`, so a file that only the global ignore file of the worker user covers gets no entry. The precondition sets `core.excludesFile` to `/dev/null` and reads such a file as a change. So `excludeUntracked` lists the output with `core.excludesFile` set to `/dev/null` too.
6. **Tracked changes.** The setup step refuses a change of a tracked file with `environment_failed/setup_failed` (`TRACKED_CHECK` in `src/worker/unit/environment-setup.ts:57`). So a tracked change never reaches `agent.open` through the setup.
7. [L1](L1-model.md#agentworker-boundary), boundary rule 9: the worker commits the work of a session before it opens the next session of the same execution. Each chain opens one session today. A chain that opens a second session keeps this rule.

### Tool sandbox

(G4)

1. `credentialPlaces`: the KanthorD configuration directory (`directories(env).config`), which holds the instance files and the machine files, and the runtime credential places of [L3](L3-agent.md#tool-sandbox).
2. `addedPlaces`: the KanthorD data directory and the KanthorD state directory of the worker host. They hold the workspaces of other nodes, the tree pool, the session files, and the server state of a `server` or `container` host.
3. Open places: the roots, `cwd`, and `HOME` and `TMPDIR` of [Child environment](#child-environment). Each lies inside the data directory. The place check accepts an open place inside an added place. It refuses an added place inside an open place, and any overlap with a credential place (`placesOverlap`).
4. A host with no working sandbox refuses the start with `tool_sandbox: the sandbox probe failed` ([L3](L3-agent.md#tool-sandbox)).
5. **`server` and `container` instances.** A thread instance gets slot directories as its XDG variables (`threadEnvironment` in `src/apps/server/thread-driver.ts:50-60`). So `directories(env)` names the slot. For these placements, the host passes two credential places: the configuration directory of the server and the server configuration file. It passes the data and state directories of the server as added places. The server configuration file is the file that `--config` or `KANTHORD_CONFIG` names (`serverConfigFilePlaces` in `src/apps/server/index.ts`). Reason: the file holds `master_key`, and it can lie outside the configuration directory. A `container` instance passes each of these paths only when it exists in the container, because the container mounts only its slot.
6. The container worker host gives `bwrap` its user namespaces. LB names the container runtime arguments. The start probe proves them at each start. The host setup of [LA6](LA6-tool-sandbox.md#exit-gate) applies to each Linux worker host.

## Budget and ends

(G1, G3)

1. **Budget input.** `deadline` is `min(created_at + wall_time_ms, expired_at)` of the claim, as `ExecutionBudget` today (`src/worker/unit/budget.ts:40-43`). `turns` is the remaining turns of `setup.resource_budget` (`src/worker/execution-setup.ts:448`), from `resource_budget.turns` of the binding (`src/project/contract.ts:423`). `usd` is none.
2. `ExecutionBudget` stops its patch of `finishTurn` (`src/worker/unit/native-agent.ts:194-198`). The contract counts the turns.
3. **Turn count of the worker.** The chain reads `exhausted()` and `limit()` of `ExecutionBudget` between its steps. `AgentRun` has no turn callback (`src/agent/agent-contract.ts:177-184`). So `ExecutionBudget` takes its count from each `turn_end` event that it receives through `observe`, in place of `turnEnded()` (`src/worker/unit/native-agent.ts:213`). The count of `ExecutionBudget` is its count at the open plus `turn` of the last `turn_end` event. A repeated event changes no count.
4. **One count.** The contract counts at each pi `turn_end`, so the count of the worker equals the count of the contract on each pi path:
   - pi emits `turn_end` after each streamed response, an error response and an aborted response included (`dist/agent-loop.js:143-152` and `:179-180` of `@earendil-works/pi-agent-core` 1.1.0);
   - pi also emits `turn_end` when the agent loop throws, with no call of `finishTurn` (`handleRunFailure`, `dist/agent.js:364-379`). Today `countTurns` counts that turn too (`src/agent/pinned-layers.ts:85-94`).
5. **Wall end of the worker.** The contract timer reads `Date.now()` (`src/agent/run-budget.ts:22-37`). `ExecutionBudget` reads its own monotonic clock (`src/worker/unit/budget.ts:51-57`). So on a `TurnEnd` of `budget_end` with `budgetReached` `wall`, the worker calls `budget.wallDeadlineReached()` before `prompt` or `instruct` returns. Reason: without the call, `exhausted()` can give `false` after a wall end, and the step after the turn takes the path of a completed turn (`src/worker/unit/step-unit-turn.ts:33`, `turn-gate.ts:174`, `base-refresh.ts:344`).
6. **Ends.** The port maps each end of the contract to the stop of the release. Today `endedByBudget` maps the budget end (`src/worker/unit/worker-ports.ts:349-366`).

| Contract end                                                        | Release stop                                                                                                        |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `completed`                                                         | None: the chain continues                                                                                           |
| `budget_end` with `budgetReached` `wall`                            | The budget end of the chain today, with `wall_time`; in `evaluationChain`, `assessment_absent` with the code `null` |
| `budget_end` with `budgetReached` `turns`                           | The budget end of the chain today, with `turns`; in `evaluationChain`, `assessment_absent` with the code `null`     |
| `failed` with a provider failure                                    | `provider_failed`, code of the failure kind                                                                         |
| `failed` with the failure `internal`                                | `operation_failed`, code `agent.internal`                                                                           |
| `stopped`: the worker aborts the session at a stop or claim loss    | The stop of the chain today: `worker_stopped` or none                                                               |
| `refused`: a start precondition other than `secret_free_text` fails | `operation_failed`, code `agent.start_refused`                                                                      |
| `refused` with the precondition `secret_free_text` at the open      | `operation_failed`, code `agent.secret_refused`                                                                     |
| `refused` of a `send`, and a refusal of `appendCustom`              | `operation_failed`, code `agent.secret_refused`                                                                     |
| `AgentOpenError` while the stop signal is aborted                   | The stop that `run.failureOf` gives today: the stored stop of the run, `worker_stopped` at a worker stop            |
| `AgentOpenError` while `budget.exhausted()` holds                   | The budget end of the chain today, as `endedByBudget`                                                               |
| Each other `AgentOpenError`                                         | `operation_failed`, code of the error                                                                               |

- `agent.start_refused`, `agent.secret_refused` and `agent.internal` are no budget code, no provider code and no environment code. So `stopCodeFits` accepts them with `operation_failed` (`src/scheduler/contract.ts:140-163`).
- Reason for `operation_failed` and not `environment_failed`: `environment_failed` accepts only the codes of `EnvironmentFailure`, and it records a failed environment proof (`src/scheduler/release.ts`). A refused start is a fault of the host or the workspace.
- The `detail` of a refused start holds the reason row of L3. The provider receives no request.
- **Secret refusal.** The `detail` of `agent.secret_refused` holds the `reason` of the refusal: the text and the rule, never the value ([L1 Secret guard](L1-model.md#secret-guard), rule 4). The provider receives no request for the refused text. Reason for a separate code: the refused text is the system prompt, a turn text or a custom entry of the worker. A turn text holds no workspace part, because the worker writes each workspace part to a file ([Worker instructions](#worker-instructions), rule 7). So the refused text comes from the execution setup, the node content or the judgement, and the human removes the secret there.
- `chain-golden.txt` lists `operation_failed/agent.start_refused`, `operation_failed/agent.secret_refused` and `operation_failed/agent.internal` for each step that opens a session: each `agent.open` step and `judgement`. It lists `operation_failed/agent.secret_refused` and `operation_failed/agent.internal` for each other `[LLM]` step, which calls `send`: `unit.turn`, `base.refresh` and `examine.turn`.
- **Budget end at an open.** `openAgent` wraps each throw in `AgentOpenError` (`src/agent/agent-contract.ts:656-674`). So the match of `endedByBudget` on the raw error (`src/worker/unit/worker-ports.ts:356-361`) never holds after the switch. `AgentOpenError` holds only `code` and `message` (`src/agent/agent-contract.ts:186-191`). So the port reads the state of the stop signal and of the budget, not a field of the error. The stop signal is the signal of `run.operationContext`, as `endedByBudget` today. The rows apply in table order, so the stop row wins when both hold. The stop signal also aborts at `expired_at` of the claim and at each stored stop, `revoked` included (`src/worker/unit/execution-run.ts:177-180`, `:359-363`).
- **Clock at an open.** The open does not apply `budget.deadline` to its steps (engine `7b8a4127`). So the port checks the budget itself. `openBudgetEnded` calls `budget.wallDeadlineReached()` when `Date.now() >= budget.wallDeadline()`, and then reads `budget.exhausted()` (`src/worker/unit/agent-open.ts:274-277` at engine `f4574edb`). Before the open, the port returns the budget end when the stop signal is not aborted and `openBudgetEnded` gives `true` (`agentOpenPort` in `src/worker/unit/worker-ports.ts:340-345` at engine `f4574edb`). After an `AgentOpenError`, `openFailureOf` reads the same function. Reason: an open at a reached wall deadline maps to the budget end, not to `operation_failed`.
- **Budget end of each open.** `chain-golden.txt` lists the budget end for each `agent.open` step. Change: today the open of `implementChain` (`chain-golden.txt:12`) gets no budget end, because `agentOpenPort` maps the budget end only for a review open (`src/worker/unit/worker-ports.ts:352`). After the switch, an open of `implementChain` at an exhausted budget returns the budget end (`src/worker/unit/step-agent-open.ts:51`), and the chain ends with the budget end of `prepare` (`chain-golden.txt:39`).

## Contract additions

(G1, G3)

L6 adds these parts to the contract, because the worker is the first consumer that reads them ([L3 To L6](L3-agent.md#to-l6), item 1). `run agent` and the Project Service do not set them, and their behavior does not change.

1. **`extensions`.** An input list of extension factories. The contract adds them at the place of the consumer extensions in the [guard order](L3-agent.md#guard-order): after `pinnedLayersHook` and before `secretGuard`. So the secret guard sees the final tool result and the final message ([L1 Secret guard](L1-model.md#secret-guard), rule 7).
2. **`RunBudget.turns`.** The contract counts each pi `turn_end`, an error response, an aborted response and a failed run included ([Budget and ends](#budget-and-ends), rule 4). In its `finishTurn`, it returns `{ action: "end" }` when the count plus the current response reaches the limit, as `exhaustedAfterTurn` today (`src/worker/unit/budget.ts:79-81`). At each reach of the limit, it starts an abort of the session and does not wait for it inside `finishTurn`. Reason: an end of `finishTurn` alone does not stop pi. After an error response, the auto-retry of pi sends one more request (`dist/core/agent-session.js:1389-1396` of `@earendil-works/pi-coding-agent` 1.1.0). After a truncated reply, pi sends a compaction and a continuation. At each `turn_end`, when the count reaches the limit and no end is decided, the contract reaches the limit `turns` and starts an abort of the session. Reason: a failed run calls no `finishTurn` (`dist/agent.js:356-359` of `@earendil-works/pi-agent-core` 1.1.0). The end is `budget_end` with `budgetReached` `turns`, also for an error response of the current `send` at the limit ([L3 Budget](L3-agent.md#budget), limit and failure). The `turn_end` event of `observe` carries the count in `turn`.
3. **Session kind `directory`.** `{ kind: "directory", directory, id }`. The contract calls `SessionManager.create(cwd, directory, { id })`, as `sessionManagerOf` today.
4. **`TurnEnd.complete`.** It reads the last assistant message of the current `send`. It is `true` when that message has the stop reason `stop`, holds text that is not blank and holds no tool call. This is the rule of `isCompleteReply` today (`src/worker/unit/native-agent.ts:94`). A `send` with no assistant message gives `false`, also after a complete reply of an earlier `send`.
5. **`observe`.** An input function that receives the [events](#event-set). The constraints of [L3 Events](L3-agent.md#events) apply. The contract calls `observe` synchronously in its pi subscriber and does not await it. pi calls each subscriber before the run goes on (`dist/core/agent-session.js:650-653`, `:749-750` of `@earendil-works/pi-coding-agent` 1.1.0; `dist/agent.js:432-434` of `@earendil-works/pi-agent-core` 1.1.0). `turn_end` comes before `agent_end` (`dist/agent-loop.js:151-152`, `:180-182`; `dist/agent.js:378-379`). So a consumer that changes its state before its first `await` sees each `turn_end` before `send` returns.
   - **Copy.** Each object value of an event is a JSON copy of the pi value: `entry` of the `entry` event and `usage` of the `turn_end` event (`jsonCopy` in `src/agent/agent-contract.ts`). So a change that `observe` makes to an event never reaches pi or the model input.
   - **Failure.** The contract catches each throw of `observe`, each rejection of a promise that `observe` returns, and each failed copy. It records the failure `internal`, and the current `send` ends with `failed` and the failure `internal`. A failure can occur outside a `send`, for example at the open or in `appendCustom`. Then the next `send` ends with the failure `internal`, and pi gets no prompt. Reason: pi calls the subscriber with no catch, so a throw goes to `handleRunFailure` and gives a second `turn_end` for one response.
   - **Entry and `message_end`.** When the copy of an entry fails, the contract emits no `entry` event for it. The `message_end` event of that entry still comes. So a `message_end` event can name an entry that had no `entry` event.
6. **`appendCustom(customType, data)` on `AgentRun`.** It makes a JSON copy of `data`. It scans `customType`, and each string and each key of the copy, with `findSecret` (`src/agent/secret-scan.ts`), as [L1 Secret guard](L1-model.md#secret-guard), rule 4, states for a custom entry. With no finding, it calls pi `appendCustomEntry` with the copy, not with `data`, and returns `null`. On a finding, a failed scan or a failed copy, pi writes no entry, and `appendCustom` returns `{ rule, reason }`, the shape of `TurnEnd.refusal`. The reason names the rule, never the value. It never names a custom type that holds a finding: a finding in `customType` gives a reason with no type. pi never sends a `custom` entry to the model.

### Event set

The contract emits these events through `observe`. Each value is the value that pi gives, as a JSON copy ([Contract additions](#contract-additions), rule 5). Each input entry already passed the secret guard, and the LLM output stays as the model gave it ([L1 Session file](L1-model.md#session-file)). The contract forwards no `message_update`.

```ts
export const AgentEventType = {
  Session: "session",
  Entry: "entry",
  TurnStart: "turn_start",
  TurnEnd: "turn_end",
  MessageEnd: "message_end",
  ToolStart: "tool_start",
  ToolEnd: "tool_end",
} as const;
export type AgentEventType =
  (typeof AgentEventType)[keyof typeof AgentEventType];

export const AgentMessageRole = {
  User: "user",
  Assistant: "assistant",
  ToolResult: "toolResult",
} as const;
export type AgentMessageRole =
  (typeof AgentMessageRole)[keyof typeof AgentMessageRole];

export interface SessionEvent {
  type: typeof AgentEventType.Session;
  id: string;
  file: string | null;
  formatVersion: number;
}

export interface EntryEvent {
  type: typeof AgentEventType.Entry;
  entry: SessionEntry;
}

export interface TurnStartEvent {
  type: typeof AgentEventType.TurnStart;
  turn: number;
}

export interface TurnEndEvent {
  type: typeof AgentEventType.TurnEnd;
  turn: number;
  usage: Usage;
  stopReason: string;
}

export interface MessageEndEvent {
  type: typeof AgentEventType.MessageEnd;
  role: AgentMessageRole;
  entryId: string;
}

export interface ToolStartEvent {
  type: typeof AgentEventType.ToolStart;
  toolCallId: string;
  name: string;
  entryId: string;
}

export interface ToolEndEvent {
  type: typeof AgentEventType.ToolEnd;
  toolCallId: string;
  name: string;
  isError: boolean;
}

export type AgentEvent =
  | SessionEvent
  | EntryEvent
  | TurnStartEvent
  | TurnEndEvent
  | MessageEndEvent
  | ToolStartEvent
  | ToolEndEvent;
```

- Each event is one named interface, and `AgentEventType` is its discriminant. `AgentEvent` is the union of the named interfaces and holds no inline object type.
- `AgentEventType` and `AgentMessageRole` are const objects, each with a type of the same name. They are no TypeScript enums.
- `file` is `null` for the session kind `memory`.
- `turn` of `turn_start` is the count of the contract plus 1. `turn` of `turn_end` is the count after that turn.
- The event of a turn end is `TurnEndEvent`, so its name does not collide with the result `TurnEnd` of the contract.
- The string values stay those of the pi events, so the trace of `AgentTracer` keeps its names.

- The `entry` event of an assistant message comes before the `tool_start` event of each of its tool calls ([L3 Events](L3-agent.md#events)).
- `AgentTracer` builds the spans `agent.session`, `agent.turn` and `agent.tool` from these events. Today it reads the pi events `turn_start`, `turn_end`, `message_end`, `tool_execution_start` and `tool_execution_end` (`src/worker/unit/agent-telemetry.ts:207-211`).

## Worker instructions

(G2, G3)

The worker instructions are the texts that the worker layer adds after the profile prompt.

1. The server composes them at the execution setup, as today (`setupWithin` in `src/worker/execution-setup.ts`): the instruction file, the stored Repository prompt, the Binding prompt (`bindingParts` in `src/agent/prompt-render.ts`) and the framing. `finalPrompt` joins the profile prompt and the worker instructions with the composition function of [L3](L3-agent.md#composition-function).
2. **Profile prompt.** For a worker execution, the server reads the Standard `base.md`, the coding text `coding.md` and the Role `role/<name>.md`, in the chain order of `prompt-chain.ts`. `PromptPart` gets the value `coding`, so the prompt references name the coding text. The agent declaration gets the field `role_prompt` with the value `role/<name>.md`, next to `agent_prompt`, which the Workbench keeps (`src/agent/declarations.ts`). The agent directory overrides `role/<name>.md` and `coding.md` by the same relative names (`shippedRole` in `src/agent/prompt-files.ts:138-143`). An existing override `<name>.md` then serves only the Workbench.
3. **Framing.** Each profile has its own framing template: `framing-worker` for `swe@1`, the new `framing-reviewer` for `re@1` and the new `framing-environment` for `env@1` ([L6-D12](#decisions)). `framingTemplate` selects it by profile (`WORKER_FRAMING_TEMPLATES` in `src/agent/prompt-render.ts`). The agent directory overrides each template with `prompts/<template>.md`, as today. Consequence: an override `prompts/framing-worker.md` serves `swe@1` only and no longer changes `env@1`. An override `prompts/framing-reviewer.md` serves `re@1`.
4. **Protocol text.** The KanthorD protocol sentences of [L1](L1-model.md#agentworker-boundary), boundary rule 7, move from the Roles to the framing templates:
   - `framing-worker`: "The worker runs the verifications after the turn." and "The worker merges the base branch itself.";
   - `framing-reviewer`: item 8 of "Judgement" and the section "Findings" of `re@1.md`.

   A file under `role/` holds no protocol sentence.

5. **Composed text.** The composed text of a worker execution changes. The order is the Standard, the coding text, the Role, then the worker instructions. A new golden case of `finalPrompt` fixes it. The byte-equal rule of [L3-D8](L3-agent.md#decisions) stays for the Workbench and `env@1` only.
6. **Old files.** The Workbench reads `static/prompt/swe@1.md` and `re@1.md` through `agent_prompt` (`src/agent/declarations.ts:19,30`). So the old files stay until the Workbench rebase moves the Workbench to the Role files. The worker path no longer reads them. The kept prompt changes of the agent evaluation are in `static/prompt/role/swe@1.md` first ([LA gate step 4.3](LA-agent-build.md#gate-step-43-the-agent-evaluation)).
7. **Turn texts.** The templates `work`, `task-revision`, `criterion-revision`, `evaluation`, `examine`, `repair` and `conflict` stay worker instructions. `renderWorkPrompt` renders `work`, and `renderTemplate` renders each other template, as today.
   - **Workspace parts.** Three turn texts hold parts that come from the workspace or from a review of it:
     - `task-revision`: the output of the last verification, `{{output}}` (`static/prompt/template/task-revision.md:12`). `taskRevisionInstruction`, `releaseRevisionInstruction` and `affectedRevisionInstruction` render it (`src/worker/unit/judgement.ts:491-540`).
     - `conflict`: the base changes, `{{base_changes}}` (`static/prompt/template/conflict.md:5`). `conflictInstruction` renders it (`src/worker/unit/base-refresh.ts:69-78`).
     - `criterion-revision`: the findings of `re@1`, `{{#each findings}}` (`static/prompt/template/criterion-revision.md:5-7`). `criterionRevisionInstruction` renders it (`src/worker/unit/judgement.ts:572-591`).
   - The worker writes each workspace part to a new file with mode `0600` in `tmp/` of the scratch directory of the session ([Child environment](#child-environment)). The turn text names the absolute path of that file in place of the part. A finding of the secret guard then blocks one `read` of the file, not the execution ([L1 Secret guard](L1-model.md#secret-guard), rule 3).
   - Reason for `tmp/`: it is the `TMPDIR` of the session, an open place of the place guard ([Tool sandbox](#tool-sandbox), rule 3). It lies outside each root, so the file never joins the commit of the work. The three texts go only to a `swe@1` session of `implementChain`, which has no confinement.
   - Each other part of a turn text stays in the text. A secret in it refuses the `send` with `agent.secret_refused` ([L6-D11](#decisions)).
8. **Pinned context.** The worker writes the entry `kanthord.pinned_context` with `appendCustom`, in place of the direct call of pi `appendCustomEntry` (`src/worker/unit/native-agent.ts:270-274`). The trace view of `apps` reads it as today. A refusal of `appendCustom` ends the execution as [Budget and ends](#budget-and-ends), rule 6, states.

## Worker capabilities

(G2, G4)

1. A worker capability is one extension factory in `src/worker/unit/capabilities/` that registers worker tools ([L1 Tool ownership rule](L1-model.md#tool-ownership-rule), rule 4).
2. The capabilities of this round are `executionEvidence` (`evidence-upload`) and `linkUpdates` (`link_update_list`). Only a session of `swe@1` gets them. A session of `re@1` gets no capability.
3. Each capability has its test file next to it ([L1 Extension rule](L1-model.md#extension-rule), rule 1). Today `src/worker/unit/agent-port.test.ts` and `src/worker/unit/host-tools.test.ts` test them. `capabilities/host-tools.ts` holds shared helpers and no factory, so the gate of L6-U7 skips it.
4. A capability closes over a transport function of the worker host. It never holds the bearer, the instance key or the client secret ([L1](L1-model.md#credentials-that-never-enter-the-agent)).
5. The lint ban of `modelRegistry` and `registerProvider` covers each extension module: `src/agent/hooks/**` and `src/worker/unit/capabilities/**`. LB1 PR 1 adds `src/agent/hooks/**`: the ban is `providerReachBan` (`eslint.config.js:405-416` at engine `f4574edb`), and both globs apply it (`:1205-1225`).
6. The worker loads no MCP server this round.

## Worker tools

(G2, G3)

| Tool               | Profile | Location list | Server call                                                                   |
| ------------------ | ------- | ------------- | ----------------------------------------------------------------------------- |
| `evidence-upload`  | `swe@1` | `path`        | `uploadEvidence` (`src/apps/worker/evidence-upload.ts`)                       |
| `link_update_list` | `swe@1` | none          | `execution.link_update.get` (`hostToolsOf` in `src/apps/worker/execution.ts`) |

- The catalog declares them as consumer tools of `swe@1` (`TOOL_CATALOG` in `src/agent/catalog.ts`). `re@1` declares no worker tool.
- `WorkerTool` of `src/agent/catalog.ts` is the one constant of the worker tool names. `src/worker/contract.ts` imports it, and L6 removes `HostTool`. The worker module imports the agent module, never the reverse.
- `eslint.config.js` allows `src/worker/contract.ts` to import `src/agent/catalog.ts`. It refuses each other module of the agent component, except its contract. So the import closure of the worker contract reads the prompt files at load (`src/agent/prompt-assets.ts`).
- The allowlist guard of the contract holds the agent tools of the profile and its declared worker tools. A tool that the profile does not declare gets the pi result `Tool <name> not found`.

## Events and records

(G1, G3, G4)

1. The worker reads `TurnEnd` in place of `completeReply`, `lastText` and `providerFailure`. It reads the [events](#event-set) in place of a subscription to the pi `AgentSession` (`src/worker/unit/agent-telemetry.ts:410-412`). The worker removes `countTurns` and the alias `modelOutput`.
2. **Session entries.** The worker records each `entry` event with `sessionEntryRecord` (`src/worker/unit/session-entries.ts`). The record holds the entry as pi gives it: the worker removes the input `matcher` and the call of `redactValue` (`:127`, `:137`). No input entry holds a secret that the guard finds, and the LLM output stays as the model gave it ([L1 Session file](L1-model.md#session-file)). The size bound `SESSION_ENTRY_MAX_BYTES` stays.
3. **Full-entry read.** `readSessionFileEntry` reads the pi session file and selects the entry by the execution id, the session id and the entry id, as today (`src/worker/unit/session-store.ts:236-275`). The server read of a `server` or `container` instance and the instance read of a `worker` instance both use it (`src/worker/session-read.ts`, `src/apps/worker/session-reads.ts`). The worker writes no copy of the session file. `docs/cli/tracking.md`, section `session entry get --full`, stays: the read gives the entry as pi wrote it, with no redaction.
4. **`assistantRedaction`.** The worker path no longer calls it after the switch, because the contract path holds the secret guard. The module stays until the Workbench rebase, because `openSession` of the Workbench uses it ([L3 Interim redaction](L3-agent.md#interim-redaction)).
5. **Secret warnings.** The worker records each `SecretWarning` of `TurnEnd.warnings` as a telemetry finding: the rotate warning of [L1 Secret guard](L1-model.md#secret-guard), rule 8. The worker removes the span attributes of the redaction counts (`redactionAttributes` in `src/worker/unit/native-agent.ts:115-121`). Reason: no reader outside the tests reads those attributes.
6. **Process facts.** The worker removes the span attributes of `ToolProcesses.take` and `takeTimeout`. No reader outside `src/worker/unit` reads them.

## Host function and pull function

(G3)

These functions serve `serve worker` and `run worker` ([L5 Requirements on L6](L5-worker-cli.md#requirements-on-l6)).

1. **Host.** `hostExecution` (`src/apps/worker/execution.ts:313`) returns the outcome of one claimed execution: the `kind`, `reason` and `code` of the record `execution ended`, `SETUP_UNAVAILABLE`, or a diagnostic. Today it returns `null` for an end with a record. L6 changes it to return the record fields. `SETUP_UNAVAILABLE` carries the code of its `gateway.` refusal: `{ kind: "setup_unavailable", code }` (`failureOf` in `src/apps/worker/execution.ts:323-340` at engine `adeacc47`). So `run worker` ends with the code of the last refusal ([L5 Host ends](L5-worker-cli.md#host-ends)).
2. **Late claim.** `hostExecution` takes the stop signal of the worker host as an input. When the signal aborts before the host starts, the host function:
   - takes no handover and opens no agent session;
   - makes a new operation context with the deadline `expired_at` of the claim;
   - releases the execution with `further_work` `true` and the stop `{ reason: "worker_stopped", code: null }`;
   - returns `released`.

   Today `beginExecution` starts that claim with a cancelled context (`src/apps/worker/unit.ts:677`), and `hostExecution` throws at `context.signal.throwIfAborted()` (`src/apps/worker/execution.ts:339`). This rule holds for `serve worker` and `run worker`.

3. **Pull.** `requestWork` and `nextStep` leave `pullLoop` as one exported function that sends one work pull for one registration and returns the answer kind. `pullLoop` calls it.
4. **Registration heartbeat.** `startHeartbeat` (`src/apps/worker/registration.ts`) stays one loop with `stop`. `run worker` starts it and stops it.
5. **Session reads.** `kanthord tracking trace list --node <node-id>` gives the trace id. `kanthord tracking span list <trace-id>` gives the span `agent.session`. Its span id is the session id (`spanIdOf` in `src/worker/unit/native-agent.ts:149`), and its attribute `gen_ai.conversation.id` holds the same value. `kanthord tracking session entry list <trace-id> <session-id>` and `session entry get <trace-id> <session-id> <entry-id> --full` read the entries (`docs/cli/tracking.md`).

## Changes needed in upper layers

- [L1 AC18](L1-model.md#checks): the fixture uses a `reviewer@1` execution. `re@1` declares no worker tool, so `evidence-upload` is a shipped tool of the worker host that the profile does not declare. L1 AC18 then names that tool.
- [L5 fixtures](L5-worker-cli.md#l5-fixtures): the custody also holds K as the credential of `re@1`, for a `reviewer@1` binding.
- [L3 To L6](L3-agent.md#to-l6), item 1: the place of `extensions` is after `pinnedLayersHook` and before `secretGuard` in the guard order.
- [L3 To L6](L3-agent.md#to-l6), items 1, 3, 4 and 8: no refresh before a failure reason, because the guard reads the known-secret source before each scan ([L1 Secret guard](L1-model.md#secret-guard), rule 1). No `exitValue` on an event. `appendCustom` scans with `findSecret` and refuses ([Contract additions](#contract-additions), rule 6). The full-entry read reads the pi session file ([Events and records](#events-and-records), rule 3).
- [L3 To L6](L3-agent.md#to-l6), item 1, `RunBudget.turns`: the contract counts at each pi `turn_end` and decides the end in `finishTurn` with the count plus the current response ([Contract additions](#contract-additions), rule 2).
- [L3-D8](L3-agent.md#decisions): the byte-equal rule of the composed text holds for the Workbench and `env@1`. The worker text changes ([Worker instructions](#worker-instructions), rule 5).

## Credential statement

(G4)

- Stricter: each worker session gets the place guard, the tool sandbox, the start preconditions and the secret guard of the contract. Today the worker path has none of them.
- Stricter: a `bash` child of a worker session gets a scratch `HOME`. It reads no file of the KanthorD configuration, data or state directory outside its roots.
- Stricter: the lint ban of the LLM credential covers each extension module.
- Same: the instance key, the machine key and the handover stay in the worker host. A capability gets a transport function and no credential.
- Same: the failure reason of a failed model request, a throw or a provider error, holds no OAuth token from before or after a refresh inside that request. The contract scans each failure reason, and the guard reads the known-secret source before each scan ([L1 Secret guard](L1-model.md#secret-guard), rules 1 and 5). L1 U19 and L3-U19 hold the case of a value that the source no longer gives. Today `promptStop` and `providerFailure` give this rule.
- Same: no input entry of a worker session holds a secret that the guard finds. Today the input redaction replaces it with a marker.
- Same: a secret in a workspace part of a turn text never reaches the model. From LB2 PR 4, the guard blocks the `read` of its file ([Worker instructions](#worker-instructions), rule 7). Today the input redaction replaces it with a marker.
- Weaker, accepted by Ulrich ([L1-D29](L1-model.md#decisions)): the pi session file, each session entry that the server records, the full-entry read and `TurnEnd.text` keep the LLM output as the model gave it. Three readers of the worker take `TurnEnd.text` in place of `lastText`: the examine assessment (`src/worker/unit/step-examine-turn.ts:77`), the judgement (`src/worker/unit/judgement.ts:369`) and the coder report (`src/worker/unit/step-unit-leave.ts:24`). Today `lastText` returns `modelOutput`. A known secret in the LLM output gives the rotate warning ([Events and records](#events-and-records), rule 5). Today `assistantRedaction` and `sessionEntryRecord` redact it. The file stays below the data directory of the instance with mode `0600`.

## Acceptance checks

(G5)

Each check runs a local KanthorD server and the built `kanthord run worker` as processes, unless the check names a `server` instance. The only stub is the LLM stub. The fixtures are the [L5 fixtures](L5-worker-cli.md#l5-fixtures). The session reads are those of [Host function and pull function](#host-function-and-pull-function), rule 5.

1. **L1 AC18. A worker session holds the secret guard and the allowlist.** Owner: L6.
   - Fixture: Server, Stub, a binding of `reviewer@1` that lists a new instance I2, and one claimable evaluation execution E2 of `reviewer@1`. The repository of E2 holds a file whose text holds K. The scripted turn calls `read` on that file, then calls `evidence-upload`.
   - Command: `kanthord run worker --instance I2 --endpoint <server>`.
   - Pass: the request to Stub after the `read` holds the blocked text of [L1 Secret guard](L1-model.md#secret-guard), rule 3, with the rule `llm_credential`. No request body to Stub holds K. Each session entry of E2 in the list holds K zero times. The tool result of the call is `Tool evidence-upload not found`. The server holds no evidence of E2 from an upload.
2. **L6-AC1. The full-entry read gives the entry of the pi session file.**
   - Fixture: Server with a `server` instance of `coder@1`, Stub, E. The scripted assistant text is 70,000 bytes, so its record has `truncated` `true`.
   - Command: the server runs E. Then `session entry get <trace-id> <session-id> <entry-id> --full` of that entry.
   - Pass: the answer holds the whole scripted text, and its `entry` equals the line of that entry id in the pi session file of E. `truncated` is `false`.
3. **L6-AC2. A worker session runs under the place guard and the tool sandbox.**
   - Fixture: Server, I, Stub, E. The scripted turn calls `bash` with `cat <the instance file of I>`, then `read` of the same path.
   - Command: Run.
   - Pass: the `bash` result holds no line of the instance file. The `read` result is the block text `The path <path> is a denied place of this session.` (`src/agent/hooks/denied-places.ts:199`). The session entries hold the private key of I zero times.
4. **L6-AC3. The turn budget ends the session.**
   - Fixture: Server, I, Stub, E. `resource_budget.turns` of the binding is 2. The scripted turns call `bash` with `true` three times.
   - Command: Run.
   - Pass: Stub receives 2 requests. The read of E shows `stop.reason` `budget_end` and `stop.code` `turns`. The session entries hold the custom entry `kanthord.pinned_context`.

### Unit-level rules

1. **L6-U1.** The keys of `HOST_TOOL_PARAMETERS` equal the values of `WorkerTool`. Module: `src/worker/contract.ts`.
2. **L6-U2.** `agent.open` builds each field of [the input](#the-port-agentopen) from a setup fixture, and it maps a refused start of the contract to `operation_failed` with `agent.start_refused`. It maps the refusal `secret_free_text`, a refused `send` and a refusal of `appendCustom` to `operation_failed` with `agent.secret_refused`. Module: the port `agent.open`.
3. **L6-U3.** `TurnEnd.complete` follows the rule of `isCompleteReply`. Module: `src/agent/agent-contract.ts`.
4. **L6-U4.** `RunBudget.turns` ends at the limit, an error response included. Module: `src/agent/agent-contract.ts`.
5. **L6-U5.** `appendCustom` scans `customType`, and each key and each string of the JSON copy of `data`, with `findSecret`. A finding, a failed scan and a failed copy write no entry and return the refusal with the rule. Module: `src/agent/agent-contract.ts`.
6. **L6-U6.** The host function releases a late claim with `worker_stopped` and opens no session. Module: `src/apps/worker/execution.ts`.
7. **L6-U7.** Each extension factory module has a test file next to it, in `src/agent/hooks/` and `src/worker/unit/capabilities/`. Module: `scripts/hooks-gate.test.mjs`.
8. **L6-U8.** The golden case of `finalPrompt` for a worker execution holds the Standard, the coding text, the Role and the worker instructions in that order. No Role holds a protocol sentence. Module: `src/agent/prompt-render.test.ts`.
9. **L6-U9.** `excludeUntracked` writes a file that only a global ignore file covers to `.git/info/exclude`. Module: `src/worker/unit/local-git.ts`.
10. **L6-U10.** In `examineChain`, `agent.open` ends before `verify.node` starts. Module: `src/worker/unit/foundry-examine.ts`.
11. **L6-U11.** The count of `ExecutionBudget` equals the count of `RunBudget.turns` after an error response, an aborted response and a model runtime that throws. A repeated `turn_end` event changes no count. A failed run that takes the count to the limit ends with `budget_end` and `turns`, and the provider receives no further request. Module: the port `agent.open`.
12. **L6-U12.** An `AgentOpenError` at a review open with `budget.exhausted()` true and no stop maps to the budget end of the chain. With the stop signal aborted, it maps to the stop that `run.failureOf` gives. With `Date.now()` past `budget.wallDeadline()` and no wall end marked, it maps to the budget end. Module: the port `agent.open`.
13. **L6-U13.** After a `TurnEnd` of `budget_end` with `budgetReached` `wall`, `budget.exhausted()` gives `true` when `prompt` returns. Module: `src/worker/unit/native-agent.ts`.
14. **L6-U15.** The texts of `task-revision`, `conflict` and `criterion-revision` hold no verification output, no base change and no finding of `re@1`. Each names the path of a file in `tmp/` of the scratch directory, and that file holds the part with mode `0600`. Module: `src/worker/unit/judgement.ts` and `src/worker/unit/base-refresh.ts`.

## Forward compatibility

(G1)

A worker is a work routine. It can combine sessions of more than one profile, and more than one session of a profile, to do one job, and it gives each session its capabilities and tools. L6 opens one session for each execution. A later layer states a worker whose routine opens more than one session. These rules keep the L6 build open to that layer. They change no behavior of L6.

1. **Setup entry.** The port `agent.open` takes the agent entry of the execution setup as an input. The chain passes `setup.agents[0]` today. The port does not read the index itself.
2. **Session identity.** Each session has its own id, its own session file and its own span `agent.session`. The reads of [Host function and pull function](#host-function-and-pull-function), rule 5, select by the session id. No record or read assumes one session for each execution.
3. **Capabilities and tools.** The port selects the capabilities and the worker tools by the profile of the session, never by the worker. So two sessions of one routine with different profiles get different sets.
4. **Scratch directory.** [L6-D4](#decisions) gives one scratch `HOME` and `TMPDIR` for each session. So two sessions of one execution never share a scratch home, and a worker with more than one session needs no change of L6-D4.
5. **Budget.** The port computes the budget input of one session from the claim and the setup. The contract counts the turns of that session. The split of the execution budget across sessions belongs to the later layer.
6. **Ends.** The map of [Budget and ends](#budget-and-ends) is one function from one contract end to one release stop. A routine with more than one session combines the ends first. That rule belongs to the later layer.
7. **Order and roots.** [L1](L1-model.md#agentworker-boundary), boundary rule 9, holds for sessions in sequence. Sessions that run in parallel each need their own roots, because `git_clean` refuses a tree that another session writes. The merge of their work belongs to the routine of the later layer.

## Handoffs to later layers

- L7: the worker evaluation runs `run worker` on cases with `coder@1` and `reviewer@1`. `reviewer@1` runs on `anthropic/claude-sonnet-5-5:high` (Ulrich, 2026-12-02).
- LB: the build of each rule of this page, after the agent gate. LB puts the contract additions first, then the switch of `agent.open`, then the removal of the worker calls of `agentPort` and `openSessionRuntime`. The turn count and the wall end of [Budget and ends](#budget-and-ends), rules 3 to 5, and the budget end at an open land in the same step as the switch, with L6-U11, L6-U12 and L6-U13. The worker moves to the secret guard in that step ([L1 Secret guard](L1-model.md#secret-guard), rule 9). LA7 builds the guard on the contract path before LB starts. [LB5](LB5-legacy-cleanup.md) deletes the legacy open path after the switch. LB names the container runtime arguments of the sandbox.
- The Workbench rebase: the Workbench Service opens each session through the contract. The rebase then deletes the interim redaction module with `assistantRedaction` ([L3 Interim redaction](L3-agent.md#interim-redaction)) and the old Role files `static/prompt/swe@1.md` and `re@1.md`.

## Decisions

1. **L6-D1.** The port `agent.open` calls `openAgent` of the contract. Constraint: each worker session gets every guard of the contract, the tool sandbox and the start preconditions included; the worker path no longer calls `agentPort`.
2. **L6-D2.** L6 adds `extensions`, `RunBudget.turns`, the session kind `directory`, `TurnEnd.complete`, `observe` with its event set, and `appendCustom` to the contract. Constraint: `run agent` and the Project Service set none of them; `extensions` sit before `secretGuard` in the guard order.
3. **L6-D3.** A refused start releases the execution with `operation_failed` and the code `agent.start_refused`. Constraint: the provider receives no request; no environment proof records a failure.
4. **L6-D4.** A worker session gets a scratch `HOME` and `TMPDIR` in `<data directory>/worker/execution/<execution id>/<session id>/` (Ulrich, 2026-12-03). Constraint: the worker host removes the directory of the execution at its end; the data and state directories are added places, the configuration directory is a credential place, and only the roots, `cwd`, `HOME` and `TMPDIR` stay open.
5. **L6-D5.** `agent.open` completes before `verify.node` in `examineChain`, and `excludeUntracked` ignores the global ignore file. Constraint: `git_clean` reads no tree that a command writes, and setup output never fails it.
6. **L6-D6.** The protocol text moves to the framing templates `framing-worker` and `framing-reviewer`, and the server reads the Role from `role/<name>.md` with the coding text. Constraint: the old Role files stay until the Workbench rebase; a new golden case fixes the composed worker text.
7. **L6-D7.** The full-entry read reads the entry from the pi session file by the session id and the entry id. Constraint: the worker writes no copy of the session file; the read applies no redaction; the LLM output of the entry stays as the model gave it ([L1-D29](L1-model.md#decisions)).
8. **L6-D8.** The host function releases a claim that arrives after the stop request with `worker_stopped` ([L5-D8](L5-worker-cli.md#decisions)). Constraint: it takes no handover and opens no agent session for that claim.
9. **L6-D9.** `WorkerTool` of the catalog is the one constant of the worker tool names, and the lint ban of the LLM credential covers each extension module. Constraint: a unit rule compares the constant with the schemas.
10. **L6-D10.** The contract counts the turns at each pi `turn_end`, and `ExecutionBudget` takes its count from `turn` of the forwarded event. The worker marks the wall end on the clock of the contract. Constraint: the two counts are equal on each pi path, a failed run included; `observe` is synchronous; `exhausted()` gives `true` after each budget end of the contract; the end is `budget_end` with `turns` when the count reaches the limit on each pi path.

11. **L6-D11.** A text refusal of the secret guard releases the execution with `operation_failed` and the code `agent.secret_refused` (Aelita, 2026-12-03). A text refusal is the refusal `secret_free_text` of the open, a refused `send` or a refusal of `appendCustom`. The worker writes each workspace part of a turn text to a file in `tmp/` of the scratch directory. The turn text names the path of that file (Aelita, 2026-12-03). Constraint: the code applies only to a text that stays in the system prompt, a turn text or a custom entry; a finding in a workspace part blocks one `read`, not the execution; the `detail` names the text and the rule, never the value; the provider receives no request for the refused text.
12. **L6-D12.** `env@1` gets its own framing template `framing-environment`, byte-equal to `framing-worker` of the LB base `095ff576` (Aelita, 2026-12-04). Constraint: the composed text of `env@1` keeps the byte-equal rule of [L3-D8](L3-agent.md#decisions); an override `prompts/framing-worker.md` changes only `swe@1`; `prompts/framing-reviewer.md` serves `re@1`, and `prompts/framing-environment.md` serves `env@1`.

## Open questions for Ulrich

None.
