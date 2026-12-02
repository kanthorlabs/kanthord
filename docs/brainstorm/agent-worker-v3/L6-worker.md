# L6: The worker

Status: `draft`.

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). [L1](L1-model.md) is the model that this page satisfies. [L3](L3-agent.md) is the agent contract that the worker calls. [L5](L5-worker-cli.md) is the worker CLI that this page serves. Each KanthorD path starts at `engine/`. The code of today is engine `43438314`.

## Goals

1. **G1.** The worker opens each agent session only through the agent contract of L3, with every guard of the contract. The old session path `agentPort` leaves the worker.
2. **G2.** The page states the worker layer of `coder@1` and `reviewer@1`: the [worker instructions](#worker-instructions), the [worker capabilities](#worker-capabilities) and the [worker tools](#worker-tools).
3. **G3.** Each item that [L3 To L6](L3-agent.md#to-l6), [L1](L1-model.md#handoffs-to-later-layers) and [L5](L5-worker-cli.md#requirements-on-l6) hand to L6 has one rule on this page.
4. **G4.** Each credential rule of today keeps its strength or becomes stricter on the worker path.
5. **G5.** Each public behavior of L6 is an end-to-end acceptance check or a unit-level rule with its owning module ([index](index.md#reading-order)).

## Start point

(G1, G3)

- The worker opens each session through `agentPort` (`src/worker/unit/agent-port.ts:149`). `agentPort` calls `openSessionRuntime` (`src/agent/agent-session.ts:256`), not `openAgent` of the contract (`src/agent/agent-contract.ts:668`).
- The guards of that path are `openPathGuards` (`src/agent/agent-session.ts:109-117`). They lack the place guard, the output finding, the start preconditions and the tool sandbox of `contractGuards` (`src/agent/agent-contract.ts:544-565`).
- The callers of `openAgent` today are `run agent` (`src/apps/cli/run-agent.ts`) and the Project Service (`src/project/environment-agent.ts`). No worker code calls it.
- No item of [L3 To L6](L3-agent.md#to-l6) is built. The worker Role is still the combined file `static/prompt/swe@1.md` or `re@1.md` (`src/agent/declarations.ts`).

## Workers of the coding category

(G2)

The catalog holds the declarations (`WORKER_CATALOG` in `src/worker/catalog.ts`). L6 changes no field of them.

| Worker       | Method       | Profile | Node states                     | Intents                | Chains                           |
| ------------ | ------------ | ------- | ------------------------------- | ---------------------- | -------------------------------- |
| `coder@1`    | `Steps`      | `swe@1` | `Available`                     | `implement`, `examine` | `implementChain`, `examineChain` |
| `reviewer@1` | `Evaluation` | `re@1`  | `Waiting`, `External.Requested` | `implement`, `examine` | `evaluationChain`                |

- `hostedChainOf` selects the chain (`src/worker/unit/native-method.ts:219-230`).
- Each chain opens one agent session for each execution: `implementChain` in its prepare phase, `examineChain` in its `tasks` phase, and `evaluationChain` in the step `judgement`.
- The line is the `tasks` phase of each chain behind the line ports (`src/worker/unit/foundry-ports.ts`). L6 keeps each line port and each D32 rule of the line.

## The port `agent.open`

(G1, G3, G4)

1. The port `agent.open` calls `openAgent` of the contract. It builds `AgentInput` from the execution setup, the claim and the workspace of the chain. `agentPort` and `openSessionRuntime` leave the worker path.
2. The input:

   | Field                          | Source                                                                                                                                                        |
   | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | Profile                        | The `agent` of the worker declaration: `swe@1` or `re@1`                                                                                                      |
   | Model runtime                  | `setup.agents[0]`: `effective_configuration`, the handed-over credential that `credential_id` names, `connectModel` (`src/worker/unit/model-runtime.ts`)      |
   | Level                          | `reasoning_effort` of `effective_configuration`                                                                                                               |
   | System prompt                  | `agents[0].prompt.final` of the execution setup, whole, with its references. The agent adds no text ([L1](L1-model.md#agentworker-boundary), boundary rule 3) |
   | Roots and `cwd`                | [Roots](#roots)                                                                                                                                               |
   | Session                        | The kind `directory`, with the session root of the execution (`executionSessionRoot`)                                                                         |
   | Budget                         | `deadline` from the claim deadline; `turns` from the turns that remain of `NATIVE_RESOURCE_BUDGET` (`src/worker/catalog.ts`); `usd` none                      |
   | `knownSecrets`                 | `mergedSecrets` of the handover stores (`src/worker/unit/native-method.ts:81-85`)                                                                             |
   | `childEnvironment`, `hostHome` | The values of `agentPort` today (`src/worker/unit/agent-port.ts:60-69`)                                                                                       |
   | `extensions`                   | The [worker capabilities](#worker-capabilities) of the profile                                                                                                |
   | `consumerTools`                | The [worker tools](#worker-tools) that the profile declares                                                                                                   |
   | `toolSandbox`                  | [Tool sandbox](#tool-sandbox)                                                                                                                                 |
   | `observe`                      | The trace sink of the execution ([Events and records](#events-and-records))                                                                                   |

3. A start refusal of the contract releases the execution with the stop `environment_failed` and the `code` `agent.start_refused`. The `detail` holds the reason row of L3. Reason: a refused start is a fault of the workspace or the host, not of the agent.
4. An `AgentOpenError` releases the execution with the stop `operation_failed` and the `code` of the error.
5. The input names no execution, no claim, no node and no server address ([L1](L1-model.md#agentworker-boundary), boundary rule 1). The worker keeps them in the closures of its worker tools.

### Roots

(G3)

| Chain                    | Roots                                                             | `cwd`                                                      | Preconditions of the profile                                       |
| ------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------ |
| `implement` with `swe@1` | Each checkout of the node (`workspace.node`)                      | The checkout, or the checkouts directory for more than one | `workspace_directory`, `git_worktree`, `git_clean`, `tool_sandbox` |
| `examine` with `swe@1`   | Each tree of `workspace.review(base)`                             | The tree, or the checkouts directory for more than one     | The same                                                           |
| `evaluation` with `re@1` | The review directory and the evidence placement (`reviewRootsOf`) | The review directory                                       | `workspace_directory`, `tool_sandbox`                              |

- The checkouts of `workspace.node` and the trees of `workspace.review` are clones (`cloneSnapshot` in `src/worker/unit/workspace.ts`). Each is the top level of a git worktree.
- The precondition check runs on each root. The checkouts directory is no git worktree, and the check does not read it as a root.
- `agent.open` runs before `env.setup` in `implementChain` and `examineChain` (`src/worker/unit/chain-golden.txt`). So each root has no uncommitted change at the open.
- [L1](L1-model.md#agentworker-boundary), boundary rule 9: the worker commits the work of a session before it opens the next session of the same execution. Each chain opens one session today. A chain that opens a second session keeps this rule.

### Tool sandbox

(G4)

1. `agent.open` gives `toolSandbox`. The added places are the places of the worker host that hold no root of the session:
   - the configuration directory and the data directory of a server on the same host;
   - each instance directory under `<XDG data directory>/kanthord/workers/` other than the directory of the instance itself;
   - the instance file and the machine file of `<XDG configuration directory>/kanthord/`.
2. The runtime places of L3 apply too: the KanthorD configuration directory and the pi directory.
3. A host with no working sandbox refuses the start with `tool_sandbox: the sandbox probe failed` ([L3](L3-agent.md#tool-sandbox)). [The port](#the-port-agentopen), rule 3, releases the execution.
4. The container worker host gives `bwrap` its user namespaces. The host setup of [LA6](LA6-tool-sandbox.md#exit-gate) applies to each Linux worker host.

## Contract additions

(G1, G3)

L6 adds these parts to the contract, because the worker is the first consumer that reads them ([L3 To L6](L3-agent.md#to-l6), item 1). `run agent` and the Project Service do not set them, and their behavior does not change.

1. **`extensions`.** An input list of extension factories. The contract adds them at item 6 of the [guard order](L3-agent.md#guard-order), after each guard.
2. **`RunBudget.turns`.** The contract counts each model response in its `finishTurn`, an error included. At the limit it returns `{ action: "end" }`. At an error or an aborted response at the limit, it starts an abort of the session and does not wait for it inside `finishTurn`. The end is `budget_end` with `budgetReached` `turns`.
3. **Session kind `directory`.** `SessionManager.create(cwd, directory, { id })`, as `sessionManagerOf` today (`src/worker/unit/agent-port.ts:134-147`).
4. **`TurnEnd.complete`.** `true` when the last assistant message has the stop reason `stop`, holds text that is not blank and holds no tool call, as `isCompleteReply` today (`src/worker/unit/native-agent.ts:94`).
5. **`observe` and the events `session` and `entry`.** The constraints of [L3 Events](L3-agent.md#events) apply. Each `entry` event carries `exitValue`: the entry after the exit redaction.
6. **`appendCustom(customType, data)` on `AgentRun`.** It redacts each string of `data` with the known secrets, then calls pi `appendCustomEntry`. pi never sends a `custom` entry to the model.

## Worker instructions

(G2, G3)

The worker instructions are the texts that the worker layer adds after the profile prompt.

1. The server composes them at the execution setup, as today (`setupWithin` in `src/worker/execution-setup.ts`): the instruction file, the stored Repository prompt, the Binding prompt (`bindingParts` in `src/agent/prompt-render.ts`) and the framing (template `framing-worker`). `finalPrompt` joins the profile prompt and the worker instructions with the composition function of [L3](L3-agent.md#composition-function).
2. **Profile prompt.** The server reads the Role from `static/prompt/role/<name>.md` and the coding text from `coding.md`, as `run agent` does (`profilePrompt`). `PromptPart` gets the value `coding`, so the prompt references name the coding text.
3. **Protocol text.** The KanthorD protocol sentences of [L1](L1-model.md#agentworker-boundary), boundary rule 7, go into the template `framing-worker`:
   - for `swe@1`: "The worker runs the verifications after the turn." and "The worker merges the base branch itself.";
   - for `re@1`: item 8 of "Judgement" and the section "Findings".
     The template holds one block for each profile. A Role holds no protocol sentence.
4. **Old files.** `static/prompt/swe@1.md` and `static/prompt/re@1.md` leave after the worker path reads the Role files. The kept prompt changes of the agent evaluation are in `static/prompt/role/swe@1.md` first ([LA gate step 4.3](LA-agent-build.md#gate-step-43-the-agent-evaluation)).
5. **Turn texts.** The templates `work`, `task-revision`, `criterion-revision`, `evaluation`, `examine`, `repair` and `conflict` stay worker instructions. `renderWorkPrompt` renders them as today.
6. **Pinned context.** The worker writes the entry `kanthord.pinned_context` with `appendCustom`, in place of the direct call of pi `appendCustomEntry` (`src/worker/unit/native-agent.ts:270-274`). The trace view of `apps` reads it as today.

## Worker capabilities

(G2, G4)

1. A worker capability is one extension factory in `src/worker/unit/capabilities/` that registers worker tools ([L1 Tool ownership rule](L1-model.md#tool-ownership-rule), rule 4).
2. The capabilities of this round are `executionEvidence` (`evidence-upload`) and `linkUpdates` (`link_update_list`). Only a session of `swe@1` gets them. A session of `re@1` gets no capability.
3. Each capability has its test file next to it ([L1 Extension rule](L1-model.md#extension-rule), rule 1). Today `agent-port.test.ts` and `host-tools.test.ts` test them.
4. A capability closes over a transport function of the worker host. It never holds the bearer, the instance key or the client secret ([L1](L1-model.md#credentials-that-never-enter-the-agent)).
5. The lint ban of `modelRegistry` and `registerProvider` covers each extension module: `src/agent/hooks/**`, `src/worker/unit/capabilities/**` and each later consumer hook directory. Today it covers only `src/worker/unit/capabilities/**` (`eslint.config.js:1119-1140`).
6. The worker loads no MCP server this round.

## Worker tools

(G2, G3)

| Tool               | Profile | Location list | Server call                                                                   |
| ------------------ | ------- | ------------- | ----------------------------------------------------------------------------- |
| `evidence-upload`  | `swe@1` | `path`        | `uploadEvidence` (`src/apps/worker/evidence-upload.ts`)                       |
| `link_update_list` | `swe@1` | none          | `execution.link_update.get` (`hostToolsOf` in `src/apps/worker/execution.ts`) |

- The catalog declares them as consumer tools of `swe@1` (`TOOL_CATALOG` and `WorkerTool` in `src/agent/catalog.ts`). `re@1` declares no worker tool.
- One constant names the worker tools. `HostTool` of `src/worker/contract.ts` and `WorkerTool` of the catalog become one, and a unit rule asserts that the schemas of `HOST_TOOL_PARAMETERS` cover exactly those names.
- The allowlist guard of the contract holds the agent tools of the profile and its declared worker tools. A tool that the profile does not declare gets the pi result `Tool <name> not found`.

## Events and records

(G1, G3, G4)

1. The worker reads `TurnEnd` in place of `completeReply`, `lastText` and `providerFailure`. It reads the `session` and `entry` events in place of a subscription to the pi `AgentSession` (`src/worker/unit/agent-telemetry.ts:400-411`). `countTurns` and the alias `modelOutput` leave.
2. **Session entries.** The worker records each `entry` event with `sessionEntryRecord` (`src/worker/unit/session-entries.ts`). The record takes `exitValue`, so it holds no known secret. The size bound `SESSION_ENTRY_MAX_BYTES` stays.
3. **Full-entry read.** The pi session file holds the LLM output as the model gave it ([L1](L1-model.md#session-file)). So the full-entry read of `tracking session entry get --full` never reads that file. The worker writes each `exitValue` whole to a file `entries.jsonl` next to the session file, mode `0600`, as it records the entry. `readSessionFileEntry` reads `entries.jsonl`. After this change, the worker path drops `assistantRedaction`.
4. **Secret warnings.** The worker records each `SecretWarning` of the contract as a telemetry finding. The span attributes of the redaction counts take the names of [L3 Redaction counts](L3-agent.md#redaction-counts).
5. **Process facts.** The `bash` process facts `ToolProcesses.take` and `takeTimeout` leave the span attributes. No reader of `apps` or of the server reads them.
6. **Turn limit.** The worker gives the remaining turns in `budget.turns`. `ExecutionBudget` stops its patch of `finishTurn` (`src/worker/unit/native-agent.ts:194-198`). A `budget_end` with `turns` releases the execution with the stop `budget_end`, as today.

## Host function and pull function

(G3)

These functions serve `serve worker` and `run worker` ([L5 Requirements on L6](L5-worker-cli.md#requirements-on-l6)).

1. **Host.** `hostExecution` (`src/apps/worker/execution.ts:313`) returns the outcome of one claimed execution: the `kind`, `reason` and `code` of the record `execution ended`, `SETUP_UNAVAILABLE`, or a diagnostic. Today it returns `null` for an end with a record. L6 changes it to return the record fields.
2. **Late claim.** When the stop request comes before the host starts, the host function opens no agent session. It releases the execution with `worker_stopped` and returns `released`. Today `beginExecution` starts that claim with a cancelled context and sends no release (`src/apps/worker/unit.ts:676`). This rule holds for `serve worker` and `run worker`.
3. **Pull.** `requestWork` and `nextStep` leave `pullLoop` as one exported function that sends one work pull for one registration and returns the answer kind. `pullLoop` calls it.
4. **Registration heartbeat.** `startHeartbeat` (`src/apps/worker/registration.ts`) stays one loop with `stop`. `run worker` starts it and stops it.
5. **Session read command.** The read of the session entries of an execution is `kanthord tracking session entry list <trace-id> <session-id>` (`docs/cli/tracking.md`).

## Credential statement

(G4)

- Stricter: each worker session gets the place guard, the tool sandbox, the start preconditions and the output finding of the contract. Today the worker path has none of them.
- Stricter: the lint ban of the LLM credential covers each extension module.
- Same: the instance key, the machine key and the handover stay in the worker host. A capability gets a transport function and no credential.
- Same: each session entry that the server records holds no known secret. The full-entry read gives the redacted copy, never the pi session file.
- Change with the same strength: the pi session file keeps the LLM output as the model gave it ([L1](L1-model.md#session-file), R2-H). The file stays below the data directory of the instance with mode `0600`, and no read of the server returns it.

## Acceptance checks

(G5)

Each check runs a local KanthorD server and the built `kanthord run worker` as processes. The only stub is the LLM stub. The fixtures are the [L5 fixtures](L5-worker-cli.md#l5-fixtures). Each session read uses `kanthord tracking session entry list` and `get --full`.

1. **L1 AC18. A worker session holds the exit redaction and the allowlist.** Owner: L6.
   - Fixture: Server, Stub, and a binding of `reviewer@1` that lists a new instance I2. One claimable evaluation execution E2 of `reviewer@1`. The scripted assistant text holds K. The scripted turn then calls `evidence-upload`: a tool that the worker host ships and that `re@1` does not declare.
   - Command: `kanthord run worker --instance I2 --endpoint <server>`.
   - Pass: each session entry of E2, in the list and in `get --full`, holds K zero times. The tool result of the call is `Tool evidence-upload not found`, and the server receives no evidence upload for E2.
2. **L6-AC1. A worker session opens through the contract.**
   - Fixture: Server, I, Stub, E. The scripted turn calls `bash` with `cat <the instance file of I>`, then `read` of the same path.
   - Command: Run.
   - Pass: the `bash` result holds no line of the instance file, and the `read` result is the refusal of the place guard. The session entries hold the private key of I zero times.
3. **L6-AC2. A dirty checkout refuses the start.**
   - Fixture: Server, I, Stub, E. A test seam of the build leaves one changed tracked file in the checkout before `agent.open`.
   - Command: Run.
   - Pass: exit `0` with `end` `released`. The read of E shows `stop.reason` `environment_failed` and the `code` `agent.start_refused`. Stub receives no request.
4. **L6-AC3. The turn budget ends the session.**
   - Fixture: Server, I, Stub, E with a turn budget of 2. The scripted turns call `bash` with `true` three times.
   - Command: Run.
   - Pass: Stub receives 2 requests. The read of E shows `stop.reason` `budget_end`. The session entries hold the custom entry `kanthord.pinned_context`.

### Unit-level rules

1. **L6-U1.** The worker tool constant of the catalog equals `HostTool`, and `HOST_TOOL_PARAMETERS` covers exactly those names. Module: `src/agent/catalog.ts`.
2. **L6-U2.** `agent.open` builds each field of [the input](#the-port-agentopen) from a setup fixture. Module: the port `agent.open`.
3. **L6-U3.** `TurnEnd.complete` follows the rule of `isCompleteReply`. Module: `src/agent/agent-contract.ts`.
4. **L6-U4.** `RunBudget.turns` ends at the limit, an error response included. Module: `src/agent/agent-contract.ts`.
5. **L6-U5.** `appendCustom` redacts each string of `data`. Module: `src/agent/agent-contract.ts`.
6. **L6-U6.** The host function releases a late claim with `worker_stopped` and opens no session. Module: `src/apps/worker/execution.ts`.
7. **L6-U7.** Each extension module has a test file next to it, for `src/agent/hooks/` and `src/worker/unit/capabilities/`. Module: `scripts/hooks-gate.test.mjs`.

## Handoffs to later layers

- L7: the worker evaluation runs `run worker` on cases with `coder@1` and `reviewer@1`; `reviewer@1` runs on `anthropic/claude-sonnet-5-5:high` (Ulrich, 2026-12-02).
- LB: the build of each rule of this page, after the agent gate. LB orders the contract additions before the switch of `agent.open`, and the switch before the deletion of `agentPort`, `openSessionRuntime`, `assistantRedaction` and the old Role files.
- The Workbench rebase: the Workbench Service opens each session through the contract, with every guard ([L1](L1-model.md#handoffs-to-later-layers)). L6 does not change the Workbench.

## Decisions

1. **L6-D1.** The port `agent.open` calls `openAgent` of the contract, and `agentPort` leaves the worker path. Constraint: each worker session gets every guard of the contract, the tool sandbox and the start preconditions included.
2. **L6-D2.** L6 adds `extensions`, `RunBudget.turns`, the session kind `directory`, `TurnEnd.complete`, `observe` with the events `session` and `entry`, and `appendCustom` to the contract. Constraint: `run agent` and the Project Service set none of them, and their behavior does not change.
3. **L6-D3.** A start refusal releases the execution with the stop `environment_failed` and the code `agent.start_refused`. Constraint: the provider receives no request.
4. **L6-D4.** The protocol text moves from the Roles to the template `framing-worker`, and the server reads the Role from `role/<name>.md` with the coding text. Constraint: the old `swe@1.md` and `re@1.md` leave only after the switch; the kept changes of the agent evaluation are in the Role files first.
5. **L6-D5.** The full-entry read reads a redacted copy `entries.jsonl` that the worker writes next to the session file. Constraint: no server read returns the pi session file; the worker path drops `assistantRedaction` only after this change.
6. **L6-D6.** The host function releases a claim that arrives after the stop request with `worker_stopped` ([L5-D8](L5-worker-cli.md#decisions)). Constraint: it opens no agent session for that claim.
7. **L6-D7.** One constant names the worker tools, and the lint ban of the LLM credential covers each extension module. Constraint: a unit rule compares the constant with the schemas.

## Open questions for Ulrich

None.
