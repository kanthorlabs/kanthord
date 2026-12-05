# L3: The agent

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). [L1](L1-model.md) is the model and [L2](L2-agent-cli.md) is the public surface that this page satisfies. Each KanthorD path starts at `engine/`. Each pi path starts at `@earendil-works/pi-coding-agent/` (pi `1.1.0`), unless the path names another pi package. The code of today is engine `c864130e`. The Workbench code of the branch is `origin/feature/workbench-v2` at `0d901afa`.

## Goals

1. **G1.** Each file of `src/agent/` has one owner: the agent runtime, the server part, or a consumer that the file moves to. The runtime imports no worker, project, mission or scheduler module ([L1-D5](L1-model.md#decisions)).
2. **G2.** One agent contract fixes the input type and the output type of a run. It fixes the shape and the invariants of the output, not the model text ([Output](#output)). Each requirement of [L2](L2-agent-cli.md#requirements-on-l3) maps to one contract part and one check.
3. **G3.** The runtime catalog declares the full tool set of each profile by name, consumer tools included. A declared consumer tool with no implementation leaves the model request.
4. **G4.** The profile prompt is the Standard, the shared coding text and the Role. One pure composition function joins the system prompt, and its output is the input of `system_prompt_digest`.
5. **G5.** Each profile declares its start preconditions. A failed precondition refuses the start with a stable id and a reason, before any request, file write or workspace change.
6. **G6.** The guards hold in one fixed order. The secret guard blocks each secret that it finds before the model receives it ([L1-D29](L1-model.md#decisions)).
7. **G7.** The contract enforces the stop, the forced stop, the wall budget and the list-price budget. It gives the class of a failure from the pi predicates.
8. **G8.** Each pi extension is one module with one factory and its own test file ([L1 Extension rule](L1-model.md#extension-rule)).
9. **G9.** Each public behavior of L3 is an end-to-end acceptance check or a unit-level rule with its owning module and test file ([index](index.md#reading-order)).
10. **G10.** Each open path of today has a stated shape and guard list. The worker path keeps it until L6. The Workbench path keeps it until the rebase of the Workbench branch.

## Agent runtime files

(G1)

### File assignment

Change: the runtime and the server part of `src/agent/` separate by file. A file of the runtime imports no file of the server part. The server part can import the runtime.

| File (today)                                           | Owner after L3                           | Responsibility, and the change                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `agent-contract.ts` (new)                              | Runtime                                  | The agent contract: `openAgent`, the input, the run handle, the output and `AgentOpenError` ([Input and output contract](#input-and-output-contract))                                                                                                                                                                                                                                |
| `agent-session.ts`                                     | Runtime                                  | The pi session open: `sessionParts`, `openSessionRuntime`, `openSession`, `closeRuntime`, `withDeadline`. Change: `sessionParts` builds the guard list of each path ([Guards](#guards); [Open paths until L6 and the Workbench change](#open-paths-until-l6-and-the-workbench-change))                                                                                               |
| `catalog.ts`                                           | Runtime                                  | The runtime catalog: the profiles, `AgentTools`, the tool names, `TOOL_CATALOG` and the preconditions. Change: [Profile catalog](#profile-catalog). It imports no worker module and no `contract.ts`                                                                                                                                                                                 |
| `declarations.ts` (new)                                | Server part                              | `AGENT_DECLARATIONS` of the configuration owners, keyed by `AgentName`: `overridable_fields`, `workbench` and the server Role text. It reads the tool set from the runtime catalog                                                                                                                                                                                                   |
| `prompt-chain.ts` (new)                                | Runtime                                  | `composeSystemPrompt`, `profilePrompt` and `systemPromptDigest` ([Profile prompts](#profile-prompts))                                                                                                                                                                                                                                                                                |
| `prompt-assets.ts`                                     | Runtime                                  | The shipped prompt texts. Change: it adds the shared coding text and the Role files of [Prompt files](#prompt-files). The server part imports the constants that it reads                                                                                                                                                                                                            |
| `start-preconditions.ts` (new)                         | Runtime                                  | The precondition checks of [Start preconditions](#start-preconditions)                                                                                                                                                                                                                                                                                                               |
| `run-budget.ts` (new)                                  | Runtime                                  | The wall and list-price limits of [Budget](#budget) and the `finishTurn` of `endAfterTurn`                                                                                                                                                                                                                                                                                           |
| `run-outcome.ts` (new)                                 | Runtime                                  | The end, the class, the failure kind and the totals of [End and class](#end-and-class)                                                                                                                                                                                                                                                                                               |
| `redaction.ts` (new)                                   | Runtime                                  | Interim. The redaction state of one session: the marker table, the matchers, the counts, `text` and `modelOutput`. It comes from `sensitiveTextRedaction` less its two factories. It leaves with the last interim module ([Interim redaction](#interim-redaction))                                                                                                                   |
| `sensitive-text.ts`                                    | Runtime                                  | The rule set, `knownMatcher`, `findPatternText`, `mapSensitiveStrings` and `redactValue`. LA7 adds `structuredContent` to `FREE_KEYS`                                                                                                                                                                                                                                                |
| `secret-scan.ts` (new)                                 | Runtime                                  | `findSecret` and `SecretFinding`, the one scan function of the guard and of the contract, and `sessionSecrets`, the session source wrapper ([Scan function](#scan-function)). LA7 adds it                                                                                                                                                                                            |
| `hooks/secret-guard.ts` (new)                          | Runtime                                  | `secretGuard`, the extension of the secret guard ([Guard extension](#guard-extension)). LA7 adds it                                                                                                                                                                                                                                                                                  |
| `known-secrets.ts` (new)                               | Server part                              | `credentialSecrets` and `mergedSecrets` for the consumers ([LA1-D8](LA1-run-skeleton.md#decisions)). No runtime module imports it, because it imports `src/custody/contract.ts`                                                                                                                                                                                                      |
| `tool-table.ts`                                        | Runtime                                  | The wrapped `bash` and `ToolProcesses`. Change: [Child processes](#child-processes)                                                                                                                                                                                                                                                                                                  |
| `bash-process.ts`                                      | Runtime                                  | The process operations of `bash`. Unchanged                                                                                                                                                                                                                                                                                                                                          |
| `environment.ts`                                       | Runtime                                  | `childEnvironment`. Unchanged                                                                                                                                                                                                                                                                                                                                                        |
| `pi.ts`                                                | Runtime                                  | `loadPi`, the pi directory. Unchanged                                                                                                                                                                                                                                                                                                                                                |
| `pi-tools.ts`                                          | Runtime                                  | The pi tool install. Change: the code constant moves here from `WorkerErrorCode.StartToolMissing` (`src/worker/contract.ts:1061`). The value `worker.start.tool_missing` stays, because `docs/cli/worker.md:1341` documents it for `serve server` and `serve worker`                                                                                                                 |
| `pinned-layers.ts`                                     | Runtime                                  | `pinInference`, the system prompt pin and the work pin of each stream call, and the state of the work pin ([Pinned layers](#pinned-layers)). Change: the signature is `setWork(work: WorkPin \| null)`, with `interface WorkPin { text: string }`. `null` clears the work pin. A `WorkPrompt` fits that shape, so the file imports no `prompt-composer.ts` and the worker call stays |
| `hooks/*.ts`                                           | Runtime                                  | The extensions of [Extension modules](#extension-modules)                                                                                                                                                                                                                                                                                                                            |
| `hooks/tool-approval.ts`                               | Workbench Service                        | Consumer hook of the Workbench. It moves to `src/workbench/tool-approval.ts` with the [Workbench change](#constraints-on-the-workbench-branch-at-rebase)                                                                                                                                                                                                                             |
| `agent-port.ts`                                        | Worker layer                             | It moves unchanged to `src/worker/unit/agent-port.ts`, next to its test of today. L6 rewires it on the contract as the worker port `agent.open`                                                                                                                                                                                                                                      |
| `session-directory.ts`, `review-roots.ts`              | Worker layer                             | They compute the session directory and the roots input ([L1 Tool inventory](L1-model.md#tool-inventory)). They move unchanged to `src/worker/unit/`                                                                                                                                                                                                                                  |
| `capabilities/*.ts`                                    | Worker layer                             | `executionEvidence`, `linkUpdates`, `SessionHostTools`, `asToolError`. They move unchanged to `src/worker/unit/capabilities/` (L6)                                                                                                                                                                                                                                                   |
| `HOST_TOOL_PARAMETERS` and two schemas of `catalog.ts` | Worker contract                          | `HOST_TOOL_PARAMETERS`, `EVIDENCE_UPLOAD_PARAMETERS` and `LINK_UPDATE_LIST_PARAMETERS` move to `src/worker/contract.ts`, next to `HostTool`. Their readers are `src/worker/tool-declarations.ts` and the capabilities                                                                                                                                                                |
| `hooks/sensitive-text-redaction.ts`                    | Split                                    | The state goes to `redaction.ts`, the factories to four interim hook modules ([Extension modules](#extension-modules)). `credentialSecrets` and `mergedSecrets` go to `src/agent/known-secrets.ts` ([LA1-D8](LA1-run-skeleton.md#decisions))                                                                                                                                         |
| `contract.ts`                                          | Server part                              | `AgentName`, the schemas, the operations. It imports `src/scheduler/contract.ts`, so no runtime file imports it                                                                                                                                                                                                                                                                      |
| `prompt-render.ts`                                     | Server part                              | The part reads: `layerOf`, `headingOf`, `promptPart`, `bindingParts`, `framing`. It keeps `finalPrompt` with the unresolved-part rule ([Composition function](#composition-function)). `systemPrompt` leaves                                                                                                                                                                         |
| `prompt-composer.ts`                                   | Server part                              | `renderWorkPrompt` and `digest`: the turn text from the templates of the server part                                                                                                                                                                                                                                                                                                 |
| `config.ts`, `index.ts`                                | Server part                              | The configuration schema and the exports of `AgentComponent`                                                                                                                                                                                                                                                                                                                         |
| Each other file of `src/agent/`                        | Server part                              | `service.ts`, `configuration.ts`, `enablements.ts`, `cooldowns.ts`, `migrations.ts`, `prompt-resolve.ts`, `prompt-source.ts`, `prompt-files.ts`, `instruction-files.ts`, `prompt-templates.ts`, as L1 assigns                                                                                                                                                                        |
| `test-support.ts`, `sensitive-text-test-support.ts`    | The owner of the modules that they serve | Test support. No production module imports them                                                                                                                                                                                                                                                                                                                                      |
| `redaction-test-support.ts`                            | The owner of the modules that it serves  | Interim test support of the redaction. It leaves with `redaction.ts`                                                                                                                                                                                                                                                                                                                 |

### Import rule

Today the runtime imports three modules outside its allowed set:

- `src/worker/contract.ts`: `HostTool` and `LINK_UPDATE_LIMIT_*` in `catalog.ts`, `AgentSetup` and `ExecutionSetup` in `agent-port.ts`, `WorkerErrorCode` in `pi-tools.ts`, `HostTools` in `capabilities/host-tools.ts`.
- `src/tracking/contract.ts`: `SpanStatus` in `agent-port.ts`. That module imports `src/worker/contract.ts` (`src/tracking/contract.ts:25`).
- `src/custody/contract.ts`: `SecretShape` in `hooks/sensitive-text-redaction.ts`, for `credentialSecrets`.

The rulings:

1. **`SpanStatus`.** It leaves the runtime. The trace belongs to the consumer ([L1 Statelessness](L1-model.md#statelessness), check 4). `SessionTrace` moves with `agent-port.ts` to the worker layer, and the worker sets the span status from the [output](#output).
2. **`SecretShape`.** `credentialSecrets` and `mergedSecrets` read a pi `CredentialStore` that the consumer holds. They move to `src/agent/known-secrets.ts` ([LA1-D8](LA1-run-skeleton.md#decisions)). The runtime takes `KnownSecrets` as input and imports no custody module.
3. **The worker contract.** Each import leaves with the moves of the [file assignment](#file-assignment). The catalog owns the names of the worker tools. `HostTool` of `src/worker/contract.ts` keeps its values, and a unit rule of L6 asserts that they equal the catalog names.
4. **`ProviderFailure` (new design).** `ProviderFailure` stays in `src/scheduler/contract.ts` ([LA1-D8](LA1-run-skeleton.md#decisions)). `run-outcome.ts` imports `providerFailureOf` from `src/scheduler/contract.ts`, where it now lives ([LA1-D13](LA1-run-skeleton.md#decisions)). `src/scheduler/contract.ts` is in the allowed set below.

Change: the import check of [L1-D5](L1-model.md#decisions) uses an allowed set. The import closure of each runtime module, type imports included, holds only these modules:

- the built-in modules of Node;
- `@earendil-works/pi-coding-agent`, `@earendil-works/pi-ai`, `@earendil-works/pi-agent-core` and `zod`;
- the modules of `src/kernel/`. The closure stops at a kernel module: a package that a kernel module imports is allowed, for example `simple-git` of `src/kernel/git-environment.ts`. No kernel module imports a module of a service today;
- `src/scheduler/contract.ts`, for `ProviderFailure` and `providerFailureOf`. Its closure holds only `zod` and modules of `src/kernel/`;
- the runtime modules of `src/agent/`;
- after the rebase of `feature/workbench-v2`: `@anthropic-ai/sandbox-runtime`, for `bash-sandbox.ts` ([Constraints on the Workbench branch at rebase](#constraints-on-the-workbench-branch-at-rebase)).

The check also refuses each reference to `setGlobalDispatcher` and `EnvHttpProxyAgent` in a runtime module ([L2 requirement 9](L2-agent-cli.md#requirements-on-l3)). pi does not export `configureHttpDispatcher` from `dist/index.d.ts`, so no runtime module can call it.

## Input and output contract

(G2)

### Input

```ts
export interface AgentInput {
  profile: ProfileName;
  model: ModelSelection;
  systemPrompt: string;
  workspace: Workspace;
  budget: RunBudget;
  session: SessionRecord;
  knownSecrets: KnownSecrets;
  childEnvironment: Readonly<Record<string, string>>;
  hostHome: string;
  consumerTools: readonly ToolDefinition[];
  toolSandbox: ToolSandbox;
  signal: AbortSignal;
}

export interface ToolSandbox {
  credentialPlaces: readonly string[];
  addedPlaces: readonly string[];
}

export interface ModelSelection {
  runtime: ModelRuntime;
  model: Model<Api>;
  thinkingLevel: ThinkingLevel;
}

export interface Workspace {
  cwd: string;
  roots: readonly string[];
}

export interface RunBudget {
  deadline: number | null;
  usd: number | null;
}

export const SessionKind = {
  NewFile: "new_file",
  Memory: "memory",
} as const;

export interface NewFileSession {
  kind: typeof SessionKind.NewFile;
  path: string;
}

export interface MemorySession {
  kind: typeof SessionKind.Memory;
}

export type SessionRecord = NewFileSession | MemorySession;

export type KnownSecrets = () => Promise<readonly string[]>;
```

Each field and its reader:

| Field              | Rule                                                                                                                                                                                                                                                                                                                                                                            | Reader                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `profile`          | A name of the runtime catalog. The contract asserts it                                                                                                                                                                                                                                                                                                                          | Each consumer                                             |
| `model`            | The model runtime holds the credential store ([L1 LLM credential](L1-model.md#llm-credential)). `thinkingLevel` must be in `getSupportedThinkingLevels(model)` (`@earendil-works/pi-ai`, `dist/models.d.ts:262`). Else the open throws `agent.level_unsupported`. The contract never clamps. pi clamps the level (`dist/core/sdk.js:143`), and a supported level stays the same | Each consumer                                             |
| `systemPrompt`     | The composed system prompt, whole. The agent adds no text ([L1 boundary rule 3](L1-model.md#agentworker-boundary)). The server consumers pass `finalPrompt` of the server part. `run agent` passes `composeSystemPrompt(profilePrompt(profile), contextTexts)` ([Composition function](#composition-function))                                                                  | Each consumer                                             |
| `workspace.cwd`    | An absolute path. The working directory of the session and the `cwd` of the session header                                                                                                                                                                                                                                                                                      | Each consumer                                             |
| `workspace.roots`  | Absolute paths, not empty. The directories of the start preconditions and of the confinement                                                                                                                                                                                                                                                                                    | Each consumer                                             |
| `budget`           | `deadline` is an epoch time in milliseconds. Each `null` is no limit ([Budget](#budget))                                                                                                                                                                                                                                                                                        | `run agent`. L6 adds the worker as a reader of `deadline` |
| `session`          | [Session record](#session-record)                                                                                                                                                                                                                                                                                                                                               | Each consumer                                             |
| `knownSecrets`     | The source of the known secrets. The contract wraps it with `sessionSecrets` at the open, and `findSecret` reads the wrapper before each scan ([Scan function](#scan-function)). Interim until LA7: the contract reads it at the open and at each turn start                                                                                                                    | Each consumer                                             |
| `childEnvironment` | The names of a child process and of the precondition `git` commands ([Child processes](#child-processes); [Start preconditions](#start-preconditions))                                                                                                                                                                                                                          | Each consumer                                             |
| `hostHome`         | The base of the `<cwd>` section that `homeRelativeCwd` writes                                                                                                                                                                                                                                                                                                                   | Each consumer                                             |
| `consumerTools`    | The pi tool definitions of declared consumer tools. A name outside the declared consumer tools of the profile makes the open throw `agent.tool_undeclared` ([L3-D6](#decisions))                                                                                                                                                                                                | Project Service; the Workbench branch after its rebase    |
| `toolSandbox`      | `credentialPlaces`: the credential places that only the consumer knows, as absolute paths. `addedPlaces`: the added places of the consumer. The runtime adds its own credential places ([Tool sandbox](#tool-sandbox))                                                                                                                                                          | Each consumer                                             |
| `signal`           | The stop signal. An abort starts the graceful stop ([Stop and forced stop](#stop-and-forced-stop))                                                                                                                                                                                                                                                                              | Each consumer                                             |

- The input names no execution, no claim, no node and no server address ([L1 boundary rule 1](L1-model.md#agentworker-boundary)). Change: today `SessionOpenRequest` carries `claim.execution_id` and `setup.agents` (`src/agent/agent-port.ts`).
- The [Workbench change](#constraints-on-the-workbench-branch-at-rebase) adds three inputs at the rebase of the branch, each with its reader: `workspace.confine`, the session kind `resume` and `bashSandbox`. They do not exist on `main` before that rebase.

### Session record

| Kind       | pi call                                                                                                                                                                 | Rule                                                                                                                                                                   | Consumer        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `new_file` | `SessionManager.open(path, dirname(path), cwd)`. With no file at the path, pi starts a new session and keeps the explicit path (`dist/core/session-manager.js:685-689`) | The contract asserts that `lstat` finds no entry at the path. pi creates the file at the first conversation entry with `openSync(path, "wx")` (`_persist`, `:794-814`) | `run agent`     |
| `memory`   | `SessionManager.inMemory(cwd)`                                                                                                                                          | No file. The consumer reads no record of the session                                                                                                                   | Project Service |

### Open order

`openAgent(input): Promise<AgentOpen>` does these steps in order:

1. Find the profile in the runtime catalog. Check the names of `consumerTools` against the declared consumer tools. Check `thinkingLevel`.
2. Wrap `knownSecrets` with `sessionSecrets` ([Scan function](#scan-function)). Scan `systemPrompt` with `findSecret` and that wrapper. A finding or a throw returns `AgentRefused` with the precondition `secret_free_text` ([Texts of the consumer](#texts-of-the-consumer)). Then check the [start preconditions](#start-preconditions) of the profile. A failure returns `AgentRefused` and does nothing else.
3. Compute `systemPromptDigest` of `systemPrompt`.
4. Interim until LA7: read the known secrets for the redaction state. The input redaction reads them again at each turn start ([Interim redaction](#interim-redaction)). From LA7, `findSecret` reads the wrapper of step 2 before each scan, and this step does nothing.
5. Load pi. Build the session manager of the [session record](#session-record), the wrapped `bash`, the guard list and the pi session runtime. The pi option `tools` holds the declared names of the session ([A declared consumer tool with no implementation](#a-declared-consumer-tool-with-no-implementation)). The option `customTools` holds the wrapped `bash` and `consumerTools`. Bind the error listener (`extensionRunner.onError`) after pi creates the session and before `bindExtensions`. An error of any extension at the load fails the open ([Guard extension](#guard-extension), load).
6. Pin the system prompt with `pinInference`. It takes the composed system prompt that passed the scan of step 2. Interim until LA7: it takes the redacted system prompt of `sessionParts`, as today (`src/worker/unit/agent-port.ts:202`; `src/agent/agent-session.ts:138-141`). Start the budget timer and the stop listener.
7. Return `AgentOpened`.

- Steps 1 and 2 write no file and send no request. Steps 3 to 6 send no provider request. `bindExtensions` emits only `session_start` ([L2 requirement 13](L2-agent-cli.md#requirements-on-l3)). pi writes the session file only at the first conversation entry, so a refused or failed open leaves no session file.
- **Failed open.** Each failure of the open that is no refusal throws one error class, `AgentOpenError`, with a code and a message. The contract scans the message with `findSecret`. A finding or a throw replaces the message with `FAILURE_REASON_BLOCKED` ([Texts of the consumer](#texts-of-the-consumer)). Interim until LA7: the message passes `exitText`.

| Code                      | Condition                                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent.tool_undeclared`   | Step 1: a name of `consumerTools` is no declared consumer tool of the profile                                                                   |
| `agent.level_unsupported` | Step 1: the model does not support `thinkingLevel`                                                                                              |
| `agent.open_failed`       | Steps 3 to 6: pi fails to load, a setup step passes `RUNTIME_SETUP_DEADLINE_MS`, a guard throws, an extension fails to load, or `signal` aborts |

- **Abort during the open.** An abort of `signal` before step 7 closes each part that the open made and throws `agent.open_failed` with the message `aborted`. No session file exists, because no conversation entry exists.

### Run handle

```ts
export const AgentOpenKind = {
  Refused: "refused",
  Opened: "opened",
} as const;

export interface AgentRefused {
  kind: typeof AgentOpenKind.Refused;
  refusal: StartRefusal;
}

export interface AgentOpened {
  kind: typeof AgentOpenKind.Opened;
  run: AgentRun;
}

export type AgentOpen = AgentRefused | AgentOpened;

export interface StartRefusal {
  precondition: StartPrecondition;
  reason: string;
}

export interface SendOptions {
  work: string | null;
}

export interface AgentRun {
  readonly systemPromptDigest: string;
  send(text: string, options: SendOptions): Promise<TurnEnd>;
  endAfterTurn(): void;
  forceStop(): TurnEnd;
  close(): Promise<void>;
}
```

- `send` scans `text` and `work` with `findSecret` first. A finding or a throw returns a `TurnEnd` with the end `refused` ([Texts of the consumer](#texts-of-the-consumer)). The work pin does not change, and pi gets no prompt. Else `send` sets the work pin of the pinned layers to `work` ([Pinned layers](#pinned-layers)). It calls `session.prompt(text, { expandPromptTemplates: false })` and waits for the end of the agent loop. One `send` runs at a time; a second call during a `send` throws.
- Interim until LA7: `send` passes `text` and `work` through the input redaction and sets the work pin to the redacted `work`.
- `work` is the work pin: the task text that stays in each stream call after a compaction ([Pinned layers](#pinned-layers)). A text replaces the pin, and `null` clears it. Example: the worker sends the work prompt "Implement node N, criterion C" with `work` equal to that prompt. A later `send` of "The verification failed: ..." keeps `work` equal to the work prompt. `run agent` passes its message as `work`.
- `endAfterTurn` ends the agent loop at the end of the current turn, after each tool result of the batch ([Project Service](#project-service)). The contract reads the flag in its `finishTurn` ([Budget](#budget)). The end is `completed`. Each `send` clears the flag at its start, so a flag that a tool sets late in one `send` does not end the next `send`.
- `forceStop` returns at once ([Stop and forced stop](#stop-and-forced-stop)).
- Interim until LA7: `AgentRun` also has `redactionSummary()`, with the counts of the redaction state. LA7 removes it, because no reader decides on the counts ([L3-D59](#decisions)).
- `close` aborts the session, disposes the runtime through `closeRuntime`, and kills each child process that is still alive. `closeRuntime` waits at most `RUNTIME_SETUP_DEADLINE_MS` (30 s) for the abort and the dispose. After that limit, it disposes the session with no wait (`src/agent/agent-session.ts`). A second `close`, or a `close` after `forceStop`, does nothing.

### Output

```ts
export const RunEnd = {
  Completed: "completed",
  BudgetEnd: "budget_end",
  Stopped: "stopped",
  Failed: "failed",
  Refused: "refused",
} as const;
export type RunEnd = (typeof RunEnd)[keyof typeof RunEnd];

export const BudgetLimit = {
  Wall: "wall",
  Usd: "usd",
} as const;
export type BudgetLimit = (typeof BudgetLimit)[keyof typeof BudgetLimit];

export const FailureClass = {
  Retryable: "retryable",
  Terminal: "terminal",
} as const;
export type FailureClass = (typeof FailureClass)[keyof typeof FailureClass];

export const InternalFailure = {
  Internal: "internal",
} as const;

export interface TurnEnd {
  end: RunEnd;
  budgetReached: BudgetLimit | null;
  failure: RunFailure | null;
  refusal: MessageRefusal | null;
  text: string | null;
  totals: RunTotals;
  warnings: readonly SecretWarning[];
}

export interface MessageRefusal {
  rule: SensitiveRule | typeof SCAN_FAILED;
  reason: string;
}

export interface RunFailure {
  kind: ProviderFailure | typeof InternalFailure.Internal;
  class: FailureClass;
  reason: string;
}

export interface RunTotals {
  modelCalls: number;
  toolCalls: number;
  usage: TokenUsage;
  listPriceUsd: number;
}

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface SecretWarning {
  rule: SensitiveRule;
  count: number;
}
```

| Field           | Value                                                                                                                                                                                    | Reader          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `end`           | [End and class](#end-and-class)                                                                                                                                                          | Each consumer   |
| `budgetReached` | The first limit that ended the run, for `budget_end`; else `null`                                                                                                                        | `run agent`     |
| `failure`       | For `failed` only. `reason` is the error text, or `FAILURE_REASON_BLOCKED` when the scan finds a secret ([Texts of the consumer](#texts-of-the-consumer))                                | Each consumer   |
| `refusal`       | For `refused` only. The rule of the finding, or `scan_failed` for a throw, and the reason of [Texts of the consumer](#texts-of-the-consumer)                                             | `run agent`     |
| `text`          | `getLastAssistantText()` of the session as the model gave it, or `null` with no assistant text. It can be the text of an earlier `send`, when the current `send` gives no assistant text | `run agent`; L6 |
| `totals`        | The totals since the open: the assistant messages, the tool call blocks of the assistant messages, the token sums and the sum of `usage.cost.total`                                      | `run agent`; L6 |
| `warnings`      | The rotate warnings since the last `send` returned, in order ([Rotate warning](#rotate-warning))                                                                                         | `run agent`; L6 |

**What the output fixes.** These rules hold for each run, also with a real model:

- Each `TurnEnd` has every field of its type.
- `end` is one of the five values. `budgetReached` is not `null` only for `budget_end`. `failure` is not `null` only for `failed`. `refusal` is not `null` only for `refused`.
- `systemPromptDigest` is a pure function of the input. Two runs with the same input give the same digest.
- `failure.reason` and the `AgentOpenError` message hold no secret that `findSecret` finds.
- `refusal.reason` names the text and the rule. It holds no value and no place of a value.
- A `refused` end makes no model call and no turn, so `totals` does not change.
- Interim until LA7: `text`, `failure.reason` and the `AgentOpenError` message pass `exitText`, and the end `refused` does not exist.
- `totals` equals the sums over the assistant messages since the open.
- Each child process ends before `send` returns.

**What the output does not fix.** These parts depend on the model and the provider: the model text, the tool calls and their order, the values of `totals` and `warnings`, and the end of a run. An acceptance check asserts exact values only because the LLM stub scripts the model.

### Events

- The L3 contract emits no event and has no `observe` input. Reason: no L3 consumer reads an event. `run agent` reads only `TurnEnd`. The first readers are the worker (L6) and the Workbench branch at its rebase ([Constraints on the Workbench branch at rebase](#constraints-on-the-workbench-branch-at-rebase)).
- No consumer gets the `AgentSession`, the session manager or a raw message. Change: today `PortSession` gives `session` to the worker (`src/agent/agent-port.ts`), and the Workbench and the Project Service hold the `AgentSession`.
- **Constraints on the reader that adds events.**
  - Each event carries the values as pi gives them. The guard changes a message at `message_end`, before pi emits the event and persists the entry ([Guard extension](#guard-extension), persist). The contract applies no exit redaction ([Exit redaction](#exit-redaction)).
  - The contract forwards no `tool_execution_update` event. Its `partialResult` is a tool output before the `tool_result` handler of the guard scans it (`emitToolExecutionUpdate`, `@earendil-works/pi-agent-core`, `dist/agent-loop.js:541-548`).
  - The `entry` event of an assistant message comes before the `tool_execution_start` event of each of its tool calls. pi persists a message at its `message_end` (`_handleAgentEvent`), and the worker span attribute `kanthord.session.entry_id` needs this order.

### Requirement map

Each requirement of [L2](L2-agent-cli.md#requirements-on-l3) and the contract part that meets it. L3 meets each requirement.

| L2 requirement                     | Contract part                                                                                                                                                                                                                                                                                                                                                           | Check                                   |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1. Input                           | `AgentInput`: `systemPrompt` from `composeSystemPrompt(profilePrompt(profile), contextTexts)`, `workspace` `{ cwd: W, roots: [W] }`, `session.kind` `new_file`, no `consumerTools`. The message goes to `send` with `work` equal to the message. No clamp of `thinkingLevel`                                                                                            | L2-AC1, L2-AC13, L3-U7                  |
| 2. Catalog                         | `getProfile` and `PROFILE_NAMES` of `catalog.ts`; `profilePrompt` and `composeSystemPrompt` of `prompt-chain.ts`                                                                                                                                                                                                                                                        | L2-AC8, L3-U2                           |
| 3. Declared consumer tools         | The pi option `tools` holds the declared names. pi declares only a registered tool ([A declared consumer tool with no implementation](#a-declared-consumer-tool-with-no-implementation))                                                                                                                                                                                | L2-AC1, L3-AC3                          |
| 4. Start refusal                   | `AgentOpen` `refused` with `StartRefusal`, at step 2 of the [open order](#open-order)                                                                                                                                                                                                                                                                                   | L2-AC12, L3-AC5, L3-U4                  |
| 5. Session file                    | `SessionRecord` `new_file`; the header `cwd` is `workspace.cwd`                                                                                                                                                                                                                                                                                                         | L2-AC1, L2-AC3                          |
| 6. Output                          | `TurnEnd`, `systemPromptDigest`                                                                                                                                                                                                                                                                                                                                         | L2-AC1, L2-AC10, L3-U5                  |
| 7. Secret guard                    | `secretGuard` ([Guard extension](#guard-extension)). `findSecret` on `systemPrompt` (`secret_free_text`), on the `text` and `work` of `send` (end `refused`), on `failure.reason` and on the `AgentOpenError` message ([Texts of the consumer](#texts-of-the-consumer)). `text` as the model gave it. Interim until LA7: `exitText` ([Exit redaction](#exit-redaction)) | L2-AC4, L2-AC24, L3-AC1, L1 U17, L1 U18 |
| 8. Silence                         | No runtime module writes to `process.stdout` or `process.stderr`. The extension errors go to the error listener                                                                                                                                                                                                                                                         | L3-U7                                   |
| 9. No proxy from the environment   | The [import rule](#import-rule) refuses `setGlobalDispatcher` and `EnvHttpProxyAgent`                                                                                                                                                                                                                                                                                   | L2-AC2, L1 U15                          |
| 10. pi directory and resources     | `sessionParts`: `noExtensions`, `noSkills`, `noPromptTemplates`, `noThemes`, `noContextFiles`, `SettingsManager.inMemory`, the model runtime as service                                                                                                                                                                                                                 | L2-AC2, L2-AC7                          |
| 11. Budget                         | `RunBudget.deadline`, `RunBudget.usd`; `budgetReached`                                                                                                                                                                                                                                                                                                                  | L2-AC10, L3-U6                          |
| 12. Place of the context texts     | `composeSystemPrompt` places the context texts after the profile prompt ([Prompt chain](#prompt-chain))                                                                                                                                                                                                                                                                 | L2-AC8, L3-AC2, L3-U1                   |
| 13. No request at the open         | [Open order](#open-order)                                                                                                                                                                                                                                                                                                                                               | L2-AC12, L3-U7                          |
| 14. Child processes                | `killGroupAtEnd` on each command; `ToolProcesses.killAll` at the end of `send` and at `close`                                                                                                                                                                                                                                                                           | L2-AC11, L3-U11                         |
| 15. Child environment              | [Child processes](#child-processes)                                                                                                                                                                                                                                                                                                                                     | L2-AC2, L3-U11                          |
| 16. Error text of a failed request | `secretGuard` scans the `errorMessage` of an `assistant` message at `message_end`. It keeps the kind and the class of the raw text ([Guard extension](#guard-extension)). Interim until LA7: `inputRedaction` redacts it ([Interim redaction](#interim-redaction))                                                                                                      | L3-AC1, L2-AC10, L1 U18                 |
| 17. Abort                          | `signal` ([Stop and forced stop](#stop-and-forced-stop))                                                                                                                                                                                                                                                                                                                | L2-AC11, L3-U7                          |
| 18. Forced stop                    | `forceStop()`                                                                                                                                                                                                                                                                                                                                                           | L3-U7; L2 unit rule 11                  |

## Profile catalog

(G3)

### Coding tools

Change: the runtime catalog lists every profile that opens an agent session. `AGENT_NAMES` of the server part keeps the configuration owners. Today `AGENT_DECLARATIONS` holds `swe@1`, `re@1` and `env@1` (`src/agent/catalog.ts`).

The full tool set of each profile:

| Profile | Agent tools                                           | Declared consumer tools                       | Confined | Start preconditions                                                | Profile prompt                         |
| ------- | ----------------------------------------------------- | --------------------------------------------- | -------- | ------------------------------------------------------------------ | -------------------------------------- |
| `swe@1` | `read`, `edit`, `write`, `grep`, `find`, `ls`, `bash` | `host`: `evidence-upload`, `link_update_list` | No       | `workspace_directory`, `git_worktree`, `git_clean`, `tool_sandbox` | Standard, coding text, `role/swe@1.md` |
| `re@1`  | `read`, `grep`, `find`, `ls`                          | none                                          | Yes      | `workspace_directory`, `tool_sandbox`                              | Standard, coding text, `role/re@1.md`  |
| `env@1` | `read`, `grep`, `find`, `ls`                          | `environment`: `probe`, `environment_write`   | Yes      | `workspace_directory`, `tool_sandbox`                              | Standard, `env@1.md`                   |

- `re@1` and `env@1` are confined. Change: confinement is the property `confined` of the profile. Today `CONFINED_AGENTS` holds only `re@1` (`src/agent/catalog.ts`), and the Project Service adds the confinement to `env@1` itself (`src/project/environment-agent.ts:306`).
- The Workbench branch adds its profiles and tools at its rebase ([Constraints on the Workbench branch at rebase](#constraints-on-the-workbench-branch-at-rebase)).

### Consumer tool declaration

The catalog takes the field shape `AgentTools` of the branch (`git show origin/feature/workbench-v2:src/agent/catalog.ts`). The runtime catalog of `main` holds only the fields that have a reader:

```ts
export interface AgentTools {
  builtin: readonly BuiltinTool[];
  host: readonly WorkerTool[];
  environment: readonly EnvironmentTool[];
}

export interface Profile {
  name: ProfileName;
  tools: AgentTools;
  confined: boolean;
  preconditions: readonly StartPrecondition[];
  prompt: ProfilePromptFiles;
}
```

- `builtin` holds the agent tools. `host` holds the worker tools, read by the worker. `environment` holds the consumer tools of the Project Service. Change: today `EnvironmentTool` exists in `catalog.ts`, but `env@1` declares neither tool.
- The declared names of a session are the agent tools of the profile plus each consumer tool name of every field.
- `WorkerTool` holds `evidence-upload` and `link_update_list`. Their parameter schemas move to `src/worker/contract.ts`.
- `TOOL_CATALOG` keeps one location list for each declared tool, also an empty list ([L1 tool ownership rule 7](L1-model.md#tool-ownership-rule)). Today `bash` has no entry (`src/agent/catalog.ts:70-81`). So the confinement blocks `bash` in a confined session with `The tool bash has no location rule in this session.` (`src/agent/hooks/checkout-confinement.ts`). No confined profile declares `bash` today, so no entry has a reader.

### A declared consumer tool with no implementation

- The contract passes the declared names of the session in the pi option `tools`. pi declares a tool to the model only when the tool is registered (`_applyToolLoadout` in `dist/core/agent-session.js:1155-1159`). A declared name with no implementation is thus absent from the model request, and the session opens and runs ([L2 requirement 3](L2-agent-cli.md#requirements-on-l3)).
- A model call of a name that is not active gets the pi result `Tool <name> not found` (`@earendil-works/pi-agent-core`, `dist/agent-loop.js:481-488`). No `tool_call` handler runs for it. Example: `run agent swe@1` gives no implementation of `evidence-upload` and `link_update_list`.
- pi registers no tool outside the option `tools`, also no tool of `customTools` or of an extension (`_refreshToolRegistry`, `dist/core/agent-session.js:2808-2821`; `_isAllowedTool`, `:1118-1124`). An extension tool that the profile does not declare thus gets `Tool <name> not found` at a call, and its implementation does not run.
- Change: a name of `consumerTools` outside the declared consumer tools makes the open throw `agent.tool_undeclared`. Reason: pi drops it with no signal, and the consumer then believes that the model has the tool.
- **Reach of the allowlist guard.** pi keeps an MCP tool registered unless the allowlist filters MCP (`_isAllowedTool`). A tool can call a registered `codemode` or `deferred` tool through `ctx.executeTool` (`_getCallableTools`, `:1140-1148`). That nested call reaches `tool_call`. The allowlist guard blocks only such a nested call of a name outside the declared names. [L1 U6](L1-model.md#unit-level-rules) is a unit test of the handler.

## Profile prompts

(G4)

### Prompt chain

The KanthorD prompt chain of a session, in this order:

1. **Profile prompt.** The Standard (`base.md`), the shared coding text (coding profiles only), the Role.
2. **Repository prompt place, layer 2.** The instruction file and the stored Repository prompt of each repository; for `run agent`, the context texts in input order.
3. **Binding prompt place, layer 3.** The Binding prompt of each repository.
4. **Consumer texts.** The framing of the consumer (worker or Workbench).

**Add a part.** The chain is one ordered list of `PromptText` parts. One join makes the system prompt ([Composition function](#composition-function)).

- Add a profile part in `profilePrompt`, at its place in layer 1.
- Add a consumer part to the instruction list before the framing. The framing stays last, and `finalPrompt` asserts it.
- A later part governs an earlier part.
- Each new part of the server part gets a `PromptPart` kind, so its reference reaches the span.
- L3-U1 proves the byte-equal text of each consumer of today.

The precedence of [agent.md](../agent.md#prompt-composer) stays. `run agent` has no layer 3 text and no framing. In stage 2, the [evaluation](L4-agent-evaluation.md#one-evaluation-run) gives the binding prompt of a kind of project as one context text. The Workbench part `workbench.md` stays in layer 1 after the Role, as today (`promptFiles` in `src/agent/prompt-files.ts`).

### Composition function

```ts
export interface PromptText {
  heading: string | null;
  text: string;
}

export function composeSystemPrompt(
  profile: readonly PromptText[],
  instructions: readonly PromptText[],
): string;

export function profilePrompt(name: ProfileName): readonly PromptText[];

export function systemPromptDigest(composed: string): string;
```

- `composeSystemPrompt` is pure. It renders each part as `heading + "\n\n" + text` when the part has a heading, else as `text`. It joins the profile parts, then the instruction parts, with `"\n\n"`. It changes no text. It asserts that the profile list is not empty. An empty text renders as is, because an empty instruction file or agent-directory file resolves today with an empty text.
- This is the join of today: `partText` and the join of `finalPrompt` (`src/agent/prompt-render.ts:204-216`).
- **Callers.** `composeSystemPrompt` has two callers:
  - `run agent`: `composeSystemPrompt(profilePrompt(profile), contextTexts)`, each context text with no heading ([L2 Prompt](L2-agent-cli.md#prompt), rule 3). It passes the result in `systemPrompt`.
  - `finalPrompt` of `prompt-render.ts`, in the server part. It keeps the unresolved-part rule of today. It asserts that the last part is the framing. It returns `null` when a part is not resolved. Else it maps the parts to `PromptText` and calls `composeSystemPrompt`. The profile list is the parts of layer 1 before the first part of another layer. The instruction list is the rest, the framing included. Its callers stay: `prompt-resolve.ts`, `service.ts` and `src/worker/execution-setup.ts`.
- Change: `systemPrompt` of `prompt-render.ts` leaves ([L1-D10](L1-model.md#decisions)). Its two callers, the Workbench Service and the Project Service, append the framing part and call `finalPrompt`. They assert that the result is not `null`. The composed text of a worker execution, a Workbench session and an `env@1` session stays byte-equal ([L3-D8](#decisions)).
- `profilePrompt` gives the shipped parts of a profile, each with no heading.
- `systemPromptDigest` is the SHA-256 hex digest of the output of `composeSystemPrompt`: the composed text that pi gets. It takes the text before pi adds `<cwd>` (`dist/core/system-prompt.js:110`).

### Prompt files

The shared coding text is the three sections `## Code principles`, `## Code` and `## Tests`. Today `swe@1.md` and `re@1.md` hold these three sections byte-equal (`static/prompt/swe@1.md`, `static/prompt/re@1.md`).

| File (new)                    | Content                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `static/prompt/coding.md`     | The sections `## Code principles`, `## Code` and `## Tests` of `swe@1.md`, byte-equal                     |
| `static/prompt/role/swe@1.md` | `## Role` of `swe@1.md`; `## Execution` of `swe@1.md` less the protocol text; `## Findings` of `swe@1.md` |
| `static/prompt/role/re@1.md`  | `## Role` of `re@1.md`; `## Judgement` items 1 to 7 of `re@1.md`                                          |

The protocol text that leaves `## Execution` ([L1 boundary rule 7](L1-model.md#agentworker-boundary), [L1-D12](L1-model.md#decisions)):

- Item 4 loses the sentence "The worker runs the verifications after the turn."
- Item 5 changes in two ways:
  - It loses the sentence "The worker merges the base branch itself."
  - Its first sentence names the node branch, so it becomes: "**Merge no branch.** Merge, rebase or cherry-pick no other branch into the branch of the workspace."
- In `re@1.md`, item 8 of `## Judgement` and the section `## Findings` leave.

- No Role holds a convention of one repository ([L1 E1, fit rule 6](L1-model.md#e1-project-context-through-the-binding-prompt-fits-with-a-fit-rule)).
- The worker path keeps `swe@1.md` and `re@1.md` of today in layer 1. L6 moves the worker path to the chain. It adds the part `coding` to `PromptPart`. It points the server Role at `role/<name>.md` and deletes the old files. Until then the text exists twice, and [L3-U3](#unit-level-rules) fails on a difference. A change of the `swe@1` text from the [evaluation](L4-agent-evaluation.md) edits both copies in one change.
- The build adds each new file of `static/prompt/` to the shipped assets (`shippedAsset` in `src/kernel/assets.ts`).

## Start preconditions

(G5)

```ts
export const StartPrecondition = {
  WorkspaceDirectory: "workspace_directory",
  GitWorktree: "git_worktree",
  GitClean: "git_clean",
  ToolSandbox: "tool_sandbox",
  SecretFreeText: "secret_free_text",
} as const;
export type StartPrecondition =
  (typeof StartPrecondition)[keyof typeof StartPrecondition];
```

| Id                    | Pass condition                                                                                                                 | Reason text                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `workspace_directory` | `workspace.cwd` and each root are absolute paths of directories that exist (`stat`)                                            | `the working directory or a root is no directory`            |
| `git_worktree`        | For each root, `git -C <root> rev-parse --show-toplevel` exits `0` and prints the real path of the root (`realpath`)           | `a root is not the top level of a git worktree`              |
| `git_clean`           | For each root, `git -C <root> --no-optional-locks status --porcelain=v1 --untracked-files=normal` exits `0` and prints nothing | `a root holds an uncommitted change`                         |
| `tool_sandbox`        | The steps of [Start probe](#start-probe) pass                                                                                  | One of the three texts of [Start probe](#start-probe)        |
| `secret_free_text`    | `findSecret` of `systemPrompt` finds nothing and does not throw                                                                | `the system prompt contains possible sensitive data: <rule>` |

- `secret_free_text` holds for every profile, and no profile declares it. The contract checks it first, before the list of the profile ([Texts of the consumer](#texts-of-the-consumer)). LA7 adds it.
- The checks run in the order of the profile list, root by root. The first failure gives the refusal. `StartRefusal.reason` is `<id>: <reason text>`. `run agent` writes it in the `reason` row of `cli.run.agent.start_refused` ([L2 Run order](L2-agent-cli.md#run-order), step 9). The reason holds no path.
- `git_worktree` is stricter than "inside a git worktree": a subdirectory of a worktree fails. Reason: a session in a subdirectory changes files that `git_clean` of that subdirectory does not see.
- An ignored file is no uncommitted change. An untracked file that no ignore rule covers is an uncommitted change.
- **Environment.** Each `git` command runs with `isolatedGitEnvironment(childEnvironment({ ...input.childEnvironment, PATH }))`. `PATH` is the `PATH` of `input.childEnvironment` when the input holds one. Else it is the `PATH` of the runtime process. No other name of the runtime process reaches the check. `isolatedGitEnvironment` (`src/kernel/git-environment.ts`) sets no global and no system configuration, `core.excludesFile` and `core.attributesFile` to `/dev/null`, `core.hooksPath` to `/dev/null` and `core.fsmonitor` to `false`.
- **What runs.** The check runs no fsmonitor command and no hook. A `filter.<driver>.clean` or `filter.<driver>.process` command of the repository configuration can run, when `git status` hashes a file that an attribute assigns to that driver. The contract does not disable filters, because Git LFS and other filter drivers need them.
- **No write.** `--no-optional-locks` stops the refresh write of the index, so the check changes no file of the workspace ([L1 AC10](L1-model.md#checks)).
- **Differences from a `git status` of the developer.** The global ignore file and the global filter drivers are absent. A file that only a global ignore rule covers is thus an uncommitted change. [LA](LA-agent-build.md) writes this text in `docs/cli/run.md`.
- Each command has the deadline `RUNTIME_SETUP_DEADLINE_MS` (`src/agent/agent-session.ts`). A timeout fails the precondition of that command.
- **Every consumer.** The list holds for every consumer ([L1 handoff](L1-model.md#handoffs-to-later-layers)). The worker gives roots that pass: the checkouts of a node, each the top level of a git worktree with no uncommitted change. L6 states the roots of each chain.
- **Sandbox.** Each profile declares `tool_sandbox` as its last precondition. Steps 1 and 3 of [Start probe](#start-probe) run only for a profile that declares `bash`.
- **Read-only profiles.** `re@1` and `env@1` declare `workspace_directory` and `tool_sandbox`. They change no file, so a change in their workspace cannot mix with their work.
- **Resume.** The session kind `resume` arrives with the [Workbench change](#constraints-on-the-workbench-branch-at-rebase), with its precondition rule.
- Change: today `openSession` checks no precondition (`src/agent/agent-session.ts`).

## Guards

(G6)

### Guard order

`sessionParts` builds the extension list of each contract session in this order. pi runs the handlers of one event in extension order, and the first `block` of `tool_call` wins (`emitToolCall`, `dist/core/extensions/runner.js:957-972`).

1. `homeRelativeCwd(hostHome)`: the `<cwd>` section.
2. `toolAllowlist(declaredNames)`: blocks a nested call of a name outside the declared names of the session ([Reach of the allowlist guard](#a-declared-consumer-tool-with-no-implementation)).
3. `checkoutConfinement({ cwd, roots })`, when the profile is confined. It checks the input and freezes it.
4. `deniedPlaces(places)`, for every profile: the [place guard](#place-guard).
5. `pinnedLayersHook`: the work pin of each agent-loop request ([Pinned layers](#pinned-layers)).
6. The place of the consumer extensions that L6 adds: worker capabilities and consumer hooks, in input order, for example `toolApproval`.
7. `secretGuard(secrets, state)`: the [guard extension](#guard-extension). It is the last extension of the session, so no consumer handler changes a blocked call, a blocked result or a replaced message.

- No consumer can remove or reorder a guard: the consumer gives only item 6 ([L1-D8](L1-model.md#decisions)).
- Change: today the contract path holds the interim order of `contractGuards` (`src/agent/agent-contract.ts:549-565`). From LA7, `secretGuard` replaces `markerRestore`, `inputRedaction` and `outputFinding`, and it comes last.
- Interim until LA7: the contract path holds the interim order of [L3-D10](#decisions), with `markerRestore`, `inputRedaction` and `outputFinding` ([Interim redaction](#interim-redaction)).
- Each guard handler catches its own error and fails closed. The allowlist, the confinement and the place guard block. `secretGuard` blocks the call or replaces the result or the message ([Guard extension](#guard-extension), fail closed). When a `tool_result` or a `message_end` handler still throws, pi emits the error and keeps the message unchanged (`dist/core/extensions/runner.js:886-895`, `:934-943`). When a `tool_call` handler throws, pi blocks the call, and the error text becomes the tool result (`@earendil-works/pi-agent-core`, `dist/agent-loop.js:533-537`). No error event fires.
- The error listener of the contract records the failure, and the run ends with the end `failed` and the failure `internal` (`src/agent/agent-contract.ts:631-633`). It does not stop the agent loop. The raw message thus reaches the model and the session file first. The catch in each handler is the only protection.
- The open paths of today keep their own guard list until their consumers move ([Open paths until L6 and the Workbench change](#open-paths-until-l6-and-the-workbench-change)).

### Allowlist block text

The block text of `toolAllowlist` is fixed once, as today (`src/agent/hooks/tool-allowlist.ts`):

```text
The tool <name> is not declared for this agent.
```

`<name>` is the tool name of the call. [L1 U6](L1-model.md#unit-level-rules) compares with this text.

### Confinement roots

- The roots input is `workspace.roots`, and the base of a relative path is `workspace.cwd`.
- `run agent`: `cwd` and the one root are the workspace ([L2 Options](L2-agent-cli.md#options)).
- Worker: L6 gives the roots. Today `planOf` gives the review directory and its evidence placement (`reviewRootsOf`, `src/agent/review-roots.ts`).
- Project Service: the checkout is `cwd` and the one root, as today (`src/project/environment-agent.ts:306`).

### Pinned layers

Each contract session holds two pin mechanisms. A stream call is each call of `streamFunction` of the pi agent. An agent-loop request is a stream call of the agent loop. Each mechanism covers its own set of stream calls. pi `1.1.0` keeps the last 20000 tokens of a session as they are (`keepRecentTokens`, `dist/core/compaction/compaction.js:53-57`). A compaction replaces each older entry with a summary that the model writes. pi can compact inside one `send`, before the next assistant response (`dist/core/agent-session.js:424-432`, `:541`).

- **Work pin.** It keeps the task text in each stream call. Reason: after a compaction, the first user message is a model summary, not the task text.
- **System prompt pin.** It keeps the composed system prompt in each stream call. No consumer sets it.
- **`pinnedLayersHook`: each agent-loop request.** pi emits the event `context` before each agent-loop request (`dist/core/sdk.js:278-283`; `@earendil-works/pi-agent-core`, `dist/agent-loop.js:263-264`). The hook adds the work pin to that request.
- **`pinInference`: each stream call.** It wraps `streamFunction` of the pi agent, so each stream call goes through it. pi sends each compaction summary request through `streamFunction` with no `context` event (`dist/core/agent-session.js:2144-2148`). `pinContext` adds the composed system prompt first when the first message does not hold it (`src/agent/pinned-layers.ts:52-61`). It adds the work text after the system messages when no user message equals it (`:64-71`).

| Stream call                | System prompt pin                                                                                                                             | Work pin                                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Agent-loop request         | Adds nothing: the system message of the request is the composed text                                                                          | `pinnedLayersHook` adds it at `context`. `pinContext` then finds it and adds nothing |
| Compaction summary request | Adds the composed text before `SUMMARIZATION_SYSTEM_PROMPT`, the system message of the summary (`dist/core/compaction/compaction.js:498-509`) | `pinContext` adds it                                                                 |

**How the work pin works at `context`.**

1. pi emits the event `context` before each agent-loop request. The event holds the messages that pi built from the session for that request, with no system message (`dist/core/extensions/runner.js:1012-1014`).
2. `pinnedLayersHook` removes each earlier `kanthord.prompt-layer` message from that list.
3. It looks for a user message whose text equals the work pin.
4. When no such message exists, it inserts one hidden custom message (`customType` `kanthord.prompt-layer`, `display: false`) with the work pin at the head of the list.
5. pi puts the current system message in front of the returned list (`restoreSystemMessages`, `dist/core/extensions/runner.js:101-106`).
6. The insert holds for that request only. pi appends nothing to the session file.
7. The work text passed the scan of `send` before the pin ([Texts of the consumer](#texts-of-the-consumer)), so the inserted message holds no secret that `findSecret` finds. Interim until LA7: `inputRedaction` runs later at the same `context` event and redacts the inserted message.

**Example.** The worker runs `swe@1` with the work prompt as its first message and as `work`.

| Moment                                           | Messages that pi builds                                                        | Insert                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Turn 3, before a compaction                      | System message, the work prompt, the turns since                               | None: a user message equals the work pin                   |
| The compaction summary request                   | `SUMMARIZATION_SYSTEM_PROMPT`, the summary prompt                              | `pinContext` adds the composed text and the work prompt    |
| Turn 40, after a compaction at about 180k tokens | System message, the summary, the last 20000 tokens, "Verification failed: ..." | The work prompt, after the system message                  |
| Each later request of the session                | As turn 40, plus the new turns                                                 | The work prompt again, because the session never stores it |

- Change: none. Both mechanisms stay as today: `pinnedLayersHook` (`src/agent/hooks/pinned-layers.ts:20-50`) and `pinContext` (`src/agent/pinned-layers.ts:52-71`). The worker path of today adds `pins.hook` to its hooks and calls `pinInference` (`src/agent/agent-port.ts:169-205`).
- `src/worker/unit/pinned-layers.test.ts` asserts both request sets today (`:40-124`, `:186-239`, `:241-447`). It moves to `src/agent/pinned-layers.test.ts`, next to `pinned-layers.ts`. The moved test uses Faux and the test consumer of the [L1 shared fixtures](L1-model.md#shared-fixtures). It drops its imports of `src/worker/unit/test-support.ts`, `prompt-composer.ts`, `prompt-render.ts`, `prompt-templates.ts` (`SHIPPED_TEMPLATES`), `openSession`, `countTurns` and `getAgentDeclaration(...).agent_prompt`.

## Tool sandbox

(G5, G6)

Ulrich ruled on 2026-11-28 ("Agent rule, all runs"). [L1 Tool sandbox](L1-model.md#tool-sandbox) states the model rule. This section states the mechanism of the contract path. `openSteps` of `agent-contract.ts` owns it; `agentPort` of the worker does not use it.

### Places

1. **Credential places of the runtime.** The runtime computes these places itself, with no environment variable. `<home>` is `homedir` of `os.userInfo()`.
   - `<home>/.config/kanthord`;
   - the pi directory of the session (`piAgentDirectory` in `src/agent/pi.ts`), and `<home>/.pi/agent`;
   - `<home>/.ssh`, `<home>/.gnupg`, `<home>/.aws`, `<home>/.azure` and `<home>/.config/gcloud`.
   - No workspace of a consumer lies in these places. The KanthorD data and state places hold workspaces: the `env@1` checkout lies in `<state>/environments` (`src/project/environment-agent.ts:157`), and an instance of the worker lies in `<data>/workers` and `<state>/workers` (`src/apps/worker/instance-config.ts:58`). So each consumer gives the data and state places that hold no workspace of its session.
2. **Credential places of the consumer.** `toolSandbox.credentialPlaces`. The consumer computes them before its ambient removal, because they depend on its environment. [L2](L2-agent-cli.md#tool-sandbox) states the list of `run agent`.
3. **Added places.** `toolSandbox.addedPlaces`.
4. **Open places.** Each root of `workspace.roots`, `workspace.cwd`, and `HOME` and `TMPDIR` of `input.childEnvironment`.
5. **Real path.** The runtime uses the real path of each place: the real path of the nearest entry that exists, joined with the rest of the path. Seatbelt and `bwrap` act on real paths, for example `/private/tmp` on macOS.
6. **Directory, file or absent.** A place that exists as a file is a file place. A place that exists as a directory is a directory place. A place that does not exist is an absent place.

### Mechanism

The runtime gives `ToolProcesses` a sandboxed `ShellConfig`. `ShellConfig` is the KanthorD type of `src/agent/bash-process.ts`; the exported pi call `getShellConfig` gives the shell of pi. Its `shell` is the absolute path of the sandbox program, and its `args` are the sandbox arguments, then the shell and the shell arguments of pi. On Linux, `args` hold `--args 3`, and `descriptorArgs` holds the `bwrap` arguments. `processBashOperations` starts each command with that argument list and sends `descriptorArgs` on descriptor 3 (`src/agent/bash-process.ts`), so no shell string holds a path. `agentPort` keeps the `ShellConfig` of pi.

- **macOS.** The program is `/usr/bin/sandbox-exec -p <profile>`. The profile holds these rules, in this order, because the last matching rule wins:
  1. `(version 1)(allow default)`;
  2. `(deny file-read* file-write* (subpath "<added>"))` for each added place;
  3. `(allow file-read* file-write* (subpath "<open>"))` for each open place inside an added place, and `(allow file-read-metadata (literal "<ancestor>"))` for each ancestor of that open place up to its added place;
  4. `(deny file-read* file-write* (subpath "<place>"))` for each credential directory place and each absent credential place, `(literal "<place>")` for each credential file place;
  5. `(allow file-read* process-exec (subpath "<pi directory>/bin"))` ([L1-D27](L1-model.md#decisions));
  6. `(deny file-write* (literal "<ancestor>"))` for each ancestor of each denied place, up to `/`;
  7. `(deny mach-priv-task-port (target others))`, then `(allow mach-priv-task-port (target same-sandbox))`.
  - Rule 6 keeps a child from a rename of an ancestor. Without it, `mv` of an ancestor moves a denied place out from under its rule. Under rules 2 to 6, a read, a write, a rename, a symbolic link and a hard link into a denied place fail. A file inside an ancestor stays writable.
  - Rule 7 keeps a child from the task port of each process outside its sandbox. Without it, a debugger in a child attaches to the runtime process and reads the credential in its memory. A debugger still attaches to a process of its own command.
  - Seatbelt matches a rule against the path of the file itself. Another spelling of a path reaches the same rule: an upper-case form, or the form under `/System/Volumes/Data`.
  - Seatbelt refuses the start of a set-user-ID program in a child, for example `/bin/ps` and `sudo`.
  - No rule of the profile blocks `sysctl kern.procargs2`. A child thus reads the start arguments and the start environment of each process of the OS user ([L1](L1-model.md#reach-of-an-unconfined-session)). `run agent` starts again with only the kept names before it reads a credential ([L2 Start environment](L2-agent-cli.md#start-environment)).
  - The profile escapes each `\` and each `"` of a path.
- **Linux.** The program is `/usr/bin/bwrap`. Its command line holds `--args 3`, the shell, the shell arguments and the command. File descriptor 3 holds these arguments, each with a NUL end, in this order:
  1. `--dev-bind / / --unshare-pid --proc /proc --die-with-parent`;
  2. `--bind <ancestor> <ancestor>` for each ancestor of each denied place below `/` that lies in no denied place, the shortest path first;
  3. `--tmpfs <added>` for each added directory place and `--ro-bind /dev/null <added>` for each added file place, then `--bind <open> <open>` for each open place inside an added place;
  4. `--tmpfs <place>` for each credential directory place, and `--ro-bind /dev/null <place>` for each credential file place;
  - A denied place that lies inside another denied place gets no mount and no `--remount-ro` of its own. Reason: the mount of the outer place hides it, and a later mount of the outer place hides an earlier inner mount, so its `--remount-ro` fails. Example: the evaluation set lies inside `$XDG_DATA_HOME/kanthord`;
  5. `--ro-bind <pi directory>/bin <pi directory>/bin`;
  6. `--remount-ro <place>` for each `--tmpfs` place;
  7. `--`.
  - `bwrap` stays as PID 1 of the sandbox, so a child reads its command line in `/proc/1/cmdline`. The places are on descriptor 3, so that command line names no place. `bwrap` closes descriptor 3 before the command starts. The mount table of the child (`/proc/self/mountinfo`) still lists each mount point.
  - A child sees an empty read-only directory at a directory place, and an empty read-only file at a file place. A mount point cannot be renamed or removed (`EBUSY`). Step 2 makes each ancestor a mount point, so a child cannot move a denied place of the host. A move across such a mount point gives `EXDEV`, and `mv` then copies.
  - `--unshare-pid` and the new `/proc` hide each process outside the sandbox. A child cannot read `/proc/<pid>/environ` or `/proc/<pid>/mem` of the runtime process.
  - `bwrap` needs an existing mount point, so an absent place gets no mount on Linux. A child can then create it. The runtime creates no directory of the user for a mount, because a run changes no file of `HOME` ([L1 AC1](L1-model.md#checks)). On macOS the deny of an absent place also denies its creation.
  - The Linux jobs prove the order and the effects ([L2](L2-agent-cli.md#checks), L2-AC17 to L2-AC19). Each Linux rule of this section is a design claim until LA6 PR 2 passes these checks.
- **Process tree.** The sandbox program is the leader of the process group of the command. The kill of the tree at the end, at a timeout, at an abort and at `forceStop` reaches each process of the command, as today. The exit code of the command reaches the tool result. On macOS, a process that leaves the process group of its command survives the end of the command, for example a job of `set -m`. It keeps the sandbox of its command. On Linux, each process of a command ends with the PID namespace of the command.
- **Execution mode.** The runtime `bash` sets `executionMode: "sequential"` (`AgentTool` in `@earendil-works/pi-agent-core`, `dist/types.d.ts`). pi then runs a batch with a `bash` call one call at a time (`dist/agent-loop.js:368`). Reason: no file tool runs while a `bash` command can change a link that the place guard resolved.

### Start probe

The precondition `tool_sandbox` runs these steps in order. Steps 1 and 3 run only for a profile that declares `bash`. The first failure refuses the start with its reason. It sends no provider request, and it runs before pi loads.

1. The platform is `darwin` with `/usr/bin/sandbox-exec`, or `linux` with `/usr/bin/bwrap`. The runtime reads no `PATH` for the program, and it checks only that the program exists. Else the reason is `tool_sandbox: the OS sandbox is absent`. A program that exists but cannot run fails step 3.
2. No open place lies inside a credential place or holds one, and no added place lies inside an open place. Else the reason is `tool_sandbox: an open place overlaps a denied place`.
3. The runtime writes a probe file with a random token D in the pi directory, and a probe file with a random token O in `TMPDIR` of the child environment. Each file has mode `0600`. It runs `/bin/sh -c` with one command that prints both files, through the sandbox program, the sandbox arguments and, on Linux, descriptor 3 of each `bash` command. Reason: the precondition runs before pi loads, so the shell of pi is not known yet. The probe passes when the command output holds O and does not hold D. It removes both files. The deadline is `RUNTIME_SETUP_DEADLINE_MS`. Else the reason is `tool_sandbox: the sandbox probe failed`.

- On macOS, `sandbox-exec` inside another Seatbelt sandbox with a rule other than `(allow default)` exits `71` with `sandbox_apply: Operation not permitted`. So a run inside such a sandbox, for example the sandbox of an agent harness, fails step 3. Run `run agent` outside such a sandbox.
- No switch turns the sandbox off.

### Place guard

`deniedPlaces({ cwd, credentialPlaces, addedPlaces, openPlaces })` in `src/agent/hooks/denied-places.ts` is one extension factory. It holds the places of [Places](#places) after the runtime adds its own. It uses the path resolution of `checkoutConfinement`: the candidates of a path, `resolveNearest` and `inside`. That resolution moves to `src/agent/path-resolution.ts`, so each module keeps one factory. The guard adds the identity comparison of rule 3. `checkoutConfinement` keeps the text comparison: it is an allow list, so another spelling of a path fails closed.

1. It checks each location field of the call, as `TOOL_CATALOG` names it. It blocks a tool with no catalog entry.
2. It resolves each candidate of the path to the real path of the nearest entry that exists, joined with the rest of the path.
3. It compares by file identity: the device number and the inode number of `stat`. A path reaches a place when its nearest entry, or an ancestor of that entry, has the identity of the place. A path also reaches a place when its real path lies inside the place as text; this rule covers an absent place. Reason: a deny list on text alone fails open. On macOS, an upper-case form of a path and the form under `/System/Volumes/Data` name the same file, and `realpathSync` keeps both forms.
4. It blocks a path that reaches a credential place.
5. It blocks a path that reaches an added place, unless an open place inside that added place comes first on the way up from the entry.
6. For `grep` and `find`, it also blocks a path whose entry is an ancestor of a denied place, by the same identity rule. Reason: `rg --hidden` and `fd --hidden` walk the tree under the path.
7. It blocks a path that does not resolve.
8. The block text is `The path <path> is a denied place of this session.`, with the path as the model gave it.

- `TOOL_CATALOG` gains the entry `bash` with an empty location list. The guard thus passes `bash`; the sandbox covers it.
- `ls` of an ancestor of a denied place passes. It lists names, and the guard blocks each read inside the place.
- The guard checks a path before pi opens it. A process that changes a link between the check and the open defeats the check. The OS wrapper of the evaluation runner covers the whole runtime process ([L4](L4-agent-evaluation.md#breach-rules)), so this race reaches no root of the evaluation. The `sequential` mode removes a parallel `bash` call. On Linux, the PID namespace ends each process of an earlier command. On macOS, a process that left the process group of an earlier command stays ([Mechanism](#mechanism), process tree).
- The guard does not see a hard link that exists before the run, from outside a directory place to a file inside it. The OS sandbox has the same limit.

## Secret guard

(G6)

This section builds [L1 Secret guard](L1-model.md#secret-guard) on the contract path. LA7 builds it after LA6. Until LA7, the contract path holds the redaction of [Interim redaction](#interim-redaction).

### Scan function

`findSecret(value, secrets)` of `src/agent/secret-scan.ts` is the one scan function of the guard and of the contract.

```ts
export interface SecretFinding {
  rule: SensitiveRule;
}

export function findSecret(
  value: unknown,
  secrets: KnownSecrets,
): Promise<SecretFinding | null>;

export function sessionSecrets(source: KnownSecrets): KnownSecrets;
```

- `sessionSecrets(source)` is the one session source wrapper of `secret-scan.ts`. The contract builds it at the open. It passes the wrapper to `secretGuard` and to each `findSecret` call of the session.
  - At each read, the wrapper reads the source and adds each value that the source gives. It never drops a value. So a value that a refresh replaces stays known ([L1 Secret guard](L1-model.md#secret-guard), rule 1).
  - A read of the source that fails throws, so the scan blocks.
- `findSecret` reads the wrapper first. A read that fails throws.
- It walks each string of `value` (`mapSensitiveStrings`) and gives the first finding of the known-secret matcher (`knownMatcher`), then of the pattern rules (`findPatternText`), of `src/agent/sensitive-text.ts`. The exemptions of the rule set stay. Inside `structuredContent`, it also walks the structural keys, for example `id` and `type`: `FREE_KEYS` of `sensitive-text.ts` holds `structuredContent`.
- It skips an `env_assignment` or a `connection_secret` finding when the exact name `PWD` or `OLDPWD` starts the line: after only spaces, an optional `<file>:<line>:` prefix of `grep` and an optional `export ` or `- `. The separator after the name is `=` or `: `. These names hold directories, and the shell sets them in each process ([LA7-D11](LA7-secret-guard.md#decisions); Ulrich, 2026-12-03). The rule set of `sensitive-text.ts` does not change.
  - A finding in the middle of a line stays, for example after `;` in `Server=x;PWD=<value>` or `Server=x;Uid=u:1:PWD=<value>`.
  - For a skipped finding, `findSecret` scans the text of the finding alone and gives its first finding. So `PWD=<JWT>` still gives `jwt`.
- It gives no value, no position and no count of a finding.
- A text above `SENSITIVE_SCAN_MAX_CHARACTERS` throws (`src/agent/sensitive-text.ts:971-972`). Each caller treats a throw as a finding.
- `KnownSecrets` moves from `redaction.ts` to `secret-scan.ts`. Reason: `known-secrets.ts` imports `src/custody/contract.ts`, and no runtime module imports it ([LA1-D8](LA1-run-skeleton.md#decisions)).

### Guard extension

`secretGuard(secrets, state)` of `src/agent/hooks/secret-guard.ts` is one pi extension factory. `state` is the guard state of the session: the warnings and the raw failure of the last provider error.

| Event         | Scan                                                                     | On a finding or a throw                                                                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tool_call`   | The known secrets in each string of the input                            | `{ block: true, reason }` with the text `TOOL_INPUT_BLOCKED`                                                                                                                                                                                         |
| `tool_result` | `findSecret` of `content`, `details` and `structuredContent`             | `{ content: [TOOL_RESULT_BLOCKED], details: {}, isError: true }`. pi drops `structuredContent` with the new `content`                                                                                                                                |
| `message_end` | A `toolResult` message: `findSecret` of the message                      | The message with `content` `[TOOL_RESULT_BLOCKED]`, `details` `{}` and `isError` `true`, without `nestedCalls` and `structuredContent`. This covers the immediate results of pi                                                                      |
| `message_end` | An `assistant` message: `findSecret` of `errorMessage` and `diagnostics` | The guard removes `diagnostics`, and a string `errorMessage` becomes `FAILURE_REASON_BLOCKED`. An `errorMessage` that is not a string gives the `scan_failed` text. The guard first stores the failure kind and the class of the raw text in `state` |
| `message_end` | An `assistant` message: the known secrets in each string of `content`    | One `SecretWarning` in `state` ([Rotate warning](#rotate-warning)). The message does not change                                                                                                                                                      |

The fixed texts, with `<rule>` as the rule of the finding:

```text
TOOL_INPUT_BLOCKED:     blocked: the input holds a value of a known credential: <rule>. No tool receives this value.
TOOL_RESULT_BLOCKED:    blocked: the tool ran, and its output contains possible sensitive data: <rule>. Do not read this content again.
FAILURE_REASON_BLOCKED: blocked: the failure reason contains possible sensitive data: <rule>.
```

`secret-guard.ts` exports, for each blocked text, the text before `<rule>` and the text after it: `TOOL_INPUT_BLOCKED_BEFORE` and `TOOL_INPUT_BLOCKED_AFTER`, and the same pair for `TOOL_RESULT_BLOCKED` and `FAILURE_REASON_BLOCKED`. A reader outside the runtime, for example the evaluation runner, compares both parts ([L4 Diagnosis](L4-agent-evaluation.md#diagnosis), rule 11).

- **Fail closed.** Each handler catches its own error and returns the blocked result with the text `scan_failed` in the place of the rule. Reason: pi passes a result unchanged when a `tool_result` or a `message_end` handler throws (`dist/core/extensions/runner.js:934-943` and `:886-895`).
- **Load.** The open reads `resourceLoader.getExtensions().errors` after the reload. An error of any extension fails the open with `agent.open_failed`. Reason: pi opens a session without an extension whose factory throws (`dist/core/resource-loader.js:872-889`).
- **Order.** `secretGuard` is the last extension of the session ([Guard order](#guard-order)). So no consumer handler changes a blocked result.
- **Persist.** pi replaces a message at `message_end` in place, before it persists the entry (`_replaceMessageInPlace`, `dist/core/agent-session.js:864-877`). So the agent state, the events and the session file get the blocked text.

**Example.** `.env` holds `STRIPE_SECRET_KEY=sk_live_51HxQ...`.

1. The model calls `read` on `.env`.
2. The tool runs. `tool_result` finds the rule `saas_token` in `content`.
3. The model receives `blocked: the tool ran, and its output contains possible sensitive data: saas_token. Do not read this content again.`
4. The session file holds the same blocked text. No entry holds `sk_live_51HxQ...`.

### Texts of the consumer

| Text                                     | Where                                           | On a finding or a throw                                                                                                                                                                                       |
| ---------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The system prompt                        | The open, before the start preconditions        | `AgentRefused` with the precondition `secret_free_text` and the reason `secret_free_text: the system prompt contains possible sensitive data: <rule>`                                                         |
| The `text` and the `work` of each `send` | `send`, before the work pin and before `prompt` | `TurnEnd` with the end `refused` and `refusal` `{ rule, reason }`. The reason is `the message contains possible sensitive data: <rule>`. The model gets no request, no turn counts and the session stays open |
| `RunFailure.reason`                      | The end of a failed run                         | `FAILURE_REASON_BLOCKED`. The kind and the class come from the raw text in `state`                                                                                                                            |
| The `AgentOpenError` message             | A failed open                                   | `FAILURE_REASON_BLOCKED`                                                                                                                                                                                      |

- A layer that adds a call for another text calls `findSecret` before pi gets the text, and refuses the same way as `send`. L6 adds `appendCustom` for a custom entry. The Workbench rebase adds the session name, the input entries of a `resume`, the fork opening and its direct completions. The LLM output of a stored entry follows [L1 Secret guard](L1-model.md#secret-guard), rule 8.
- A throw of `findSecret` refuses with `scan_failed` in the place of the rule.
- pi decides its retry from the replaced `errorMessage` (`_isRetryableError`, `dist/core/agent-session.js:1426`). So pi does not retry an error whose text holds a finding. pi also skips its overflow compaction for that error (`isContextOverflow`, `dist/core/agent-session.js:2371`). The class of the contract still comes from the raw text.
- `systemPromptDigest` is the digest of the composed text that pi gets. No text of the open changes it.

### Rotate warning

- At `message_end` of an `assistant` message, `secretGuard` scans each string of `content` with the known-secret matcher: the text, the thinking, the thinking signature and the tool call arguments. It does not scan `errorMessage`.
- One `assistant` message with one or more findings gives one `SecretWarning`. `rule` is `llm_credential`, the rule of each known secret (`SensitiveRule.LlmCredential`, `src/agent/sensitive-text.ts`). `count` is the number of findings in that message.
- The warning refuses nothing and changes no message. It holds no value, no position, no length and no digest of a value.
- A scan of the warning that fails gives no warning. The warning refuses nothing, so a failed scan does not block.
- The contract puts each warning in `TurnEnd.warnings`. `run agent` writes it as the line `cli.run.agent.secret_exposed` with this `rule` and `count` ([L2 stderr](L2-agent-cli.md#stderr), item 2). L6 records it as a telemetry finding.

### Exit redaction

- From LA7, the contract has no exit redaction. `TurnEnd.text` and each event hold the LLM output as the model gave it ([L1 Secret guard](L1-model.md#secret-guard), rule 8). `RunFailure.reason` and the `AgentOpenError` message pass [Texts of the consumer](#texts-of-the-consumer).
- Until LA7, the contract applies `exitText` to `TurnEnd.text`, `RunFailure.reason` and the `AgentOpenError` message ([Interim redaction](#interim-redaction)).
- **Full-entry read of a session file.** The server can ask a worker for one entry of a session file (`SessionRead`). On the contract path, the worker reads the entry from the pi session file ([L6](L6-worker.md#events-and-records)). Until the worker moves to the contract, the read stays as today.

### Interim redaction

- **Contract path until LA7.** LA1 to LA6 build the redaction of R2-H on the contract path: `inputRedaction`, `markerRestore` with the block of a known secret in a tool input, `outputFinding`, `exitText`, the marker table of `redaction.ts`, `RedactionCounts` and `redactionSummary`. LA7 removes each of them from the contract path and puts `secretGuard`, `findSecret` and [Texts of the consumer](#texts-of-the-consumer) in their place. LA7 deletes the code of a part only when no open path of today reads it.
- **Open paths of today until their consumers move.** The worker and the Workbench of `main` keep the redaction of today: `sessionParts` adds `markerRestore`, `inputRedaction` and `assistantRedaction(state)` on `openSessionRuntime` and `openSession` ([Open paths until L6 and the Workbench change](#open-paths-until-l6-and-the-workbench-change)). `assistantRedaction` keeps the three redactions of LLM output of today and the counts `thinking_kept` and `compaction_residual`.
- `assistantRedaction` and `secretGuard` are never in one session.
- **Removal.** LA7 deletes each part that no open path of today reads. The Project Service already opens through the contract (LA4), so it keeps no interim part. LB2 PR 4 deletes `modelOutput`, the only part that the worker alone reads. At its switch to the contract (LB2), the worker stops using `markerRestore`, `inputRedaction` and `assistantRedaction`. LB5 deletes `openSessionRuntime`. After LB5, only the Workbench reads the interim redaction modules. The Workbench rebase deletes them: `redaction.ts`, `input-redaction.ts`, `assistant-redaction.ts`, `marker-restore.ts` and their tests.

## Open paths until L6 and the Workbench change

(G10)

After [LA](LA-agent-build.md), three open paths exist:

| Path                 | Callers                                                                                                                             | Leaves with                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `openAgent`          | `run agent`; the Project Service after its step ([Project Service](#project-service))                                               | Stays                                                                   |
| `openSessionRuntime` | `agentPort` in `src/worker/unit/agent-port.ts` (`src/agent/agent-port.ts:182` today)                                                | L6                                                                      |
| `openSession`        | The Workbench Service (`src/workbench/service.ts:397`); the Project Service (`src/project/environment-agent.ts:283`) until its step | The Workbench branch at its rebase, and the step of the Project Service |

The input of both open paths of today after [LA](LA-agent-build.md), exact:

```ts
export interface OpenSessionInput {
  cwd: string;
  modelRuntime: ModelRuntime;
  model: Model<Api>;
  thinkingLevel: ThinkingLevel;
  systemPrompt: string;
  allowlist: string[];
  customTools: ToolDefinition[];
  hostHome: string;
  hooks: InlineExtension[];
  context: Context;
  sessionManager?: SessionManager;
}

export interface FreshRedaction {
  knownSecrets: KnownSecrets;
}

export interface ReusedRedaction {
  redaction: SessionRedaction;
}

export type SessionRedactionInput = FreshRedaction | ReusedRedaction;
```

- `OpenSessionInput` is unchanged. `SessionRedactionInput` keeps its shape of today, with named members for the lint rule of [L3-D39](#decisions). `SessionRedaction` is the state of `redaction.ts`, in place of `SensitiveTextRedaction`.
- `ReusedRedaction`: at a reopen of one Workbench session, the Workbench passes the state of the earlier open (`src/workbench/service.ts:429-431`). The marker table of the session then stays valid for the session file.
- The outputs stay: `openSession` gives `{ session, redaction, systemPrompt }`, and `openSessionRuntime` gives `{ runtime, redaction, systemPrompt }`.
- **Guards of the open paths of today.** `sessionParts` adds, in this order: `homeRelativeCwd`, `markerRestore`, the `hooks` of the caller, `inputRedaction`, `assistantRedaction`. It adds no `toolAllowlist`, no confinement and no `pinnedLayersHook`, because the callers add them in `hooks`, as today:
  - `agentPort`: `toolAllowlist`, the confinement for `re@1`, `pins.hook`, the capabilities (`guardsOf` and `hooks` in `src/agent/agent-port.ts:182-200`).
  - The Project Service: `checkoutConfinement` (`src/project/environment-agent.ts:306`).
  - The Workbench: `toolApproval` (`src/workbench/service.ts:409-425`).
  - So no guard runs twice in one session.
- **Symbols that stay until L6.**
  - `countTurns` of `pinned-layers.ts`, read by `src/worker/unit/native-agent.ts:23`.
  - `modelOutput` on the redaction state, as an alias of `exitText`, read by `src/worker/unit/native-agent.ts:242`.
  - `ToolProcesses.take` and `takeTimeout`, read by `src/worker/unit/agent-telemetry.ts:351-352`.
  - `sessionTools` of `tool-table.ts`, read by `agentPort`. It reads the tool set with `getProfile`.
  - `isConfinedAgent` stays in `catalog.ts`, read by `agentPort` (`src/agent/agent-port.ts:115`). It reads `Profile.confined`.
  - `redactionSummary`, `redactionObserved` and `REDACTION_LOG_MESSAGE` move to `redaction.ts`. Their readers are `src/worker/unit/native-agent.ts`, `src/project/environment-agent.ts` and `src/workbench/service.ts`. LA7 removes the reader of `src/project/environment-agent.ts` ([L3-D59](#decisions)).

#### Catalog reads at the split

The catalog split changes the field reads of each consumer of `getAgentDeclaration` and `WORKBENCH_AGENT_NAMES` (`src/agent/catalog.ts:144`):

| Reader                                                                                                                        | Read of today                                                                                             | Read after the split                                                     |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `sessionTools` (`src/agent/tool-table.ts:83-88`)                                                                              | `agent.tools`, `agent.host_tools`                                                                         | `getProfile(name).tools.builtin`, `.tools.host`                          |
| `builtinTools` (`src/workbench/tools.ts:126-130`)                                                                             | `agent.tools`                                                                                             | `getProfile(name).tools.builtin`                                         |
| `src/worker/tool-declarations.ts:17-43`                                                                                       | `agent.tools`, `agent.host_tools`                                                                         | `getProfile(name).tools.builtin`, `.tools.host`                          |
| `src/project/environment-agent.ts:213`, `:301`                                                                                | `declaration.tools`                                                                                       | `getProfile("env@1").tools.builtin` and `.tools.environment`             |
| `src/workbench/sessions.ts:10`, `src/workbench/service.ts:37`                                                                 | `WORKBENCH_AGENT_NAMES` of `catalog.ts`                                                                   | `WORKBENCH_AGENT_NAMES` of `declarations.ts`, from the field `workbench` |
| `src/agent/service.ts:148`, `:640`, `:711`, `:1271`, `:1360`; `src/agent/prompt-files.ts:141`; `src/workbench/service.ts:329` | `getAgentDeclaration` of `catalog.ts`: the declaration, `overridable_fields`, `workbench`, `agent_prompt` | `getAgentDeclaration` of `declarations.ts`, with the same fields         |

- **Destinations of the moved files.** `src/worker/unit/agent-port.ts`, `src/worker/unit/session-directory.ts`, `src/worker/unit/review-roots.ts`, `src/worker/unit/capabilities/*.ts`; the parameter schemas in `src/worker/contract.ts`; `src/agent/known-secrets.ts` ([LA1-D8](LA1-run-skeleton.md#decisions)). `hooks/tool-approval.ts` moves to `src/workbench/tool-approval.ts` with the Workbench change.

## Stop, budget and class

(G7)

### Stop and forced stop

- **Graceful stop.** An abort of `input.signal` calls `session.abort()`. pi aborts the in-flight request and stops each tool call (`abort`, `dist/core/agent-session.js:1909-1920`). The `bash` operations send SIGKILL to the process tree of the command (`processBashOperations` in `src/agent/bash-process.ts`). `send` returns after pi persists the aborted entry (`waitForIdle`) and after each child process ends. The end is `stopped`. The wrapped `finishTurn` ends the agent loop after the abort ([Budget](#budget)). The loop thus makes no model call after the abort, also when the abort stops a tool call.
- **Forced stop.** `forceStop()` does these steps:
  1. It kills each live child process at once (`ToolProcesses.killAll`).
  2. It returns a `TurnEnd` with the end `stopped`, the totals so far, the last assistant text so far and the warnings so far. The text is as the model gave it. Interim until LA7: the text passes `exitText`.
  3. The open `send` returns that same `TurnEnd`.
  4. It disposes the session with no wait. The session file can lack the aborted entry ([L2 Shutdown](L2-agent-cli.md#shutdown), rule 2).
- **Close.** `close` after a `send` that returned kills each child process that is still alive. So each child process ends before the contract returns ([L2 requirement 14](L2-agent-cli.md#requirements-on-l3)).
- Change: today `ToolProcesses` records only ended processes (`src/agent/tool-table.ts:37-75`). It gains the set of live processes and `killAll`, which calls `killChildTree` (`src/kernel/process-group.ts:50`).

### Budget

| Limit      | Enforcement                                                                                                                                                                 | `budgetReached` |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `deadline` | A timer at the deadline aborts the session. The wait of each pi retry counts, because the timer runs in wall time ([L2 Budget](L2-agent-cli.md#budget), rule 9)             | `wall`          |
| `usd`      | At each `message_end` of an `assistant` message, the contract adds `usage.cost.total` to the list price. When the sum is equal to or more than `usd`, it aborts the session | `usd`           |

- The contract wraps `finishTurn` of the pi agent. pi calls it after a completed assistant turn and its tool results, before `turn_end` (`@earendil-works/pi-agent-core`, `dist/agent-loop.js:179`; `FinishTurn`, `dist/types.d.ts:125-131`). It returns `{ action: "end" }` after `endAfterTurn`, after a reached limit and after an abort of `input.signal`. Else it calls the `finishTurn` that pi installs at the session creation and returns its result (`_installAgentBoundaryHooks`, `dist/core/agent-session.js:522-534`). The patches of today do the same (`src/project/environment-agent.ts:314-316`; `src/worker/unit/native-agent.ts:194-197`).
- The first limit that the run reaches decides `budgetReached`. A later limit changes nothing.
- **No call after a limit.** A reached limit aborts the session, and the wrapped `finishTurn` ends the agent loop. The loop thus makes no model call after the limit, also when the last `assistant` message holds tool calls.
- **Limit and failure.** The contract reads the last `assistant` message at the instant of the limit. When that message is a provider error of the current `send`, the failure came first, and the end is `failed`. Else the limit came first, and the end is `budget_end`, also when the provider answers the abort with an error. A provider error of an earlier `send` does not count. Exception: at the limit `turns`, the end is `budget_end`, also when that message is a provider error of the current `send` ([L6 Contract additions](L6-worker.md#contract-additions), rule 2).
- **Deadline before a send.** `send` reads the wall timer before `prompt`. When the deadline is past, the `send` ends with `budget_end` and `budgetReached` `wall`, and the model gets no request. At the first `send`, pi then writes no session file. A refused message and a pending failure `internal` come first. The open does not apply `budget.deadline` to its steps ([Open order](#open-order)).
- **Stop and failure.** The contract reads the last `assistant` message at the instant the input signal fires. When that message is a provider error of the current `send`, the failure came first, and the end is `failed`. Else the stop came first, and the end is `stopped`, also when the provider answers the session abort with an error. A provider error of an earlier `send` does not count. A message that pi still streams is not in the message list, so the read does not see it. `failedBeforeStop` and `failedBeforeLimit` use one read, `failedInSend`. The end is `failed` only when the failure came before each interrupt of the `send`. Test file: `src/agent/agent-contract.test.ts`.
- The command limit of `bash` is `min(remaining wall time, COMMAND_LIMIT_MS)`, as today (`src/agent/tool-table.ts:102`). With `deadline` `null`, it is `COMMAND_LIMIT_MS` (600 s).
- One model call can pass the `usd` limit before the abort ([L2 Budget](L2-agent-cli.md#budget), rule 5).
- **Turns.** The L3 contract has no turn limit, because no L3 consumer reads one. L6 adds `RunBudget.turns` with the turn limit of the worker as its first reader.

### End and class

| End          | Condition                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `refused`    | The scan of `send` finds a secret in `text` or `work`, or it throws. The model gets no request ([Texts of the consumer](#texts-of-the-consumer)). LA7 adds this end                                             |
| `stopped`    | The stop signal or `forceStop` ended the run                                                                                                                                                                    |
| `budget_end` | A budget limit ended the run                                                                                                                                                                                    |
| `failed`     | The last `assistant` message has the stop reason `error`, after the retries of pi. Or `session.prompt` threw, or the error listener received an extension error. The last two cases have the failure `internal` |
| `completed`  | Each other end of the agent loop, `endAfterTurn` included                                                                                                                                                       |

- **Class.** For a provider error, the class is `retryable` when `isContextOverflow(last, model.contextWindow)` is `false` and `isRetryableAssistantError(last)` is `true` (`@earendil-works/pi-ai`, `dist/utils/overflow.d.ts:57`, `dist/utils/retry.d.ts:57`). Else it is `terminal`. The failure `internal` is `terminal` ([L2 Classes](L2-agent-cli.md#classes), rule 3).
- **Failure kind.** `providerFailureOf(errorMessage)` of the raw error text (`src/scheduler/contract.ts`). An unknown text gives `unavailable`. The failure kind does not decide the class.
- **Raw text.** When `secretGuard` replaced the `errorMessage`, the failure kind and the class come from the guard state. The guard computes both from the raw text before the replacement ([Guard extension](#guard-extension)).
- **Reason.** `RunFailure.reason` is the `errorMessage` of the last `assistant` message, or the message of the error, after the scan of [Texts of the consumer](#texts-of-the-consumer).
- Interim until LA7: the failure kind comes from the redacted error text, and the reason passes `exitText`.
- The contract retries nothing. The retries of pi stay, with the in-memory settings of `sessionParts`.
- Change: today the worker builds the provider failure from the session messages (`providerFailure`, `src/worker/unit/native-agent.ts:77`), and the Project Service throws `session.state.errorMessage` (`src/project/environment-agent.ts:331`).

### Child processes

- The wrapped `bash` gives each child process only the names of `input.childEnvironment`, less the names that `childEnvironment` removes (`src/agent/environment.ts`), plus the pi `PATH`. This rule holds today: `spawnHook` replaces the environment of each command with `childEnvironment({ ...env, PATH })` (`src/agent/tool-table.ts:95-98`), and `env` is the input of `sessionTools`.
- The fallback `execOptions.env ?? env` of `exec` (`src/agent/tool-table.ts:118`) changes no rule. Its removal is a cleanup only. L3-U11 guards the rule as a regression test.
- The runtime process and pi do not read `input.childEnvironment` ([L2 requirement 15](L2-agent-cli.md#requirements-on-l3)).
- `killGroupAtEnd` stays `true`: the group of each command ends with the command.
- On the contract path, each child runs under the [tool sandbox](#tool-sandbox).

## Other consumers

(G2, G6)

### Worker

The worker side belongs to L6. Until then the worker uses `openSessionRuntime` ([Open paths until L6 and the Workbench change](#open-paths-until-l6-and-the-workbench-change)). On the contract, the worker gives the composed text of the server in `systemPrompt`. It reads `TurnEnd.failure` and `TurnEnd.warnings`. Until then, the worker path keeps the interim redaction and its `redactionSummary(counts)` ([Interim redaction](#interim-redaction)). L6 adds the inputs and outputs that only the worker reads: `extensions`, `RunBudget.turns`, the session kind `directory`, `TurnEnd.complete` and the events ([Events](#events)). [Handoffs](#handoffs-to-later-layers) lists the items.

### Project Service

The Project Service opens each `env@1` session through `openAgent`:

| Input              | Value                                                                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profile`          | `env@1`                                                                                                                                                              |
| `systemPrompt`     | `finalPrompt` of the parts that the server part resolves today, binding parts and framing included                                                                   |
| `workspace`        | `{ cwd: checkout, roots: [checkout] }`; the profile sets the confinement                                                                                             |
| `budget`           | `deadline` `null` and `usd` `null`. The setup run has no deadline today (`src/project/onboarding.ts:1529`). Its context signal carries the stop and goes to `signal` |
| `session`          | `memory`, as today                                                                                                                                                   |
| `knownSecrets`     | `credentialSecrets` of the server agent store (`src/agent/known-secrets.ts`)                                                                                         |
| `childEnvironment` | `{}`: `env@1` declares no `bash`                                                                                                                                     |
| `consumerTools`    | `probe`, `environment_write`                                                                                                                                         |
| `toolSandbox`      | `credentialPlaces` of the server, with no `environments` directory; `addedPlaces` empty ([LA4 Credentials](LA4-consumer-migration.md#credentials), item 10)          |

- **Work pin.** Each `send` passes `work: null`. Today the Project Service sets no work pin (`src/project/environment-agent.ts:306`).
- **End after the tool batch.** Today `end()` of the session handle sets a flag, and the patched `finishTurn` ends the loop after the current tool batch (`src/project/environment-agent.ts:275-316`). Five cases call `end()` (`src/project/onboarding.ts:1555-1640`):
  1. a passed proof;
  2. the last attempt, 5 of 5, with any result;
  3. an attempt over the limit;
  4. a refused write at the last attempt;
  5. a tool call over the limit of 64 (`ENV_AGENT_TOOL_CALL_LIMIT`).
- A mixed batch ends after each result of the batch.
- Change: the `end` callback calls `run.endAfterTurn()`. The contract `finishTurn` gives the same end at the same point, with the end `completed`. `run` returns `Aborted` when the context signal aborts, which gives the end `stopped`. It throws for `failed` and for `refused`. It returns `Ended` for each other end, as today (`src/project/environment-agent.ts:152-185`). A refused open throws. The onboarding reads the proof from its records, not from the session.
- **Reason for `endAfterTurn`.** `finishTurn` is the exported pi mechanism that ends the loop after a batch with no abort ([L3-D20](#decisions)).
- Change: the Project Service reads `TurnEnd.failure.reason` in place of `session.state.errorMessage`. Interim until LA7: it also logs `redactionSummary()` with `REDACTION_LOG_MESSAGE` (`src/project/environment-agent.ts:181-201`). LA7 removes that log line ([L3-D59](#decisions)).
- The Project Service change touches no worker module. [LA4](LA4-consumer-migration.md#pr-1-the-project-service-on-the-contract) places it in PR 1. Until then it uses `openSession`.

### Constraints on the Workbench branch at rebase

Ulrich set the merge order on 2026-11-22. The Agent V2 and Worker V3 work merges into `main` first. After this round, `feature/workbench-v2` rebases onto `main`. The Workbench change is the work of that rebase. Each item of this section is a constraint that the branch meets at its rebase.

- **`main` until the rebase.** The Workbench of `main` keeps `openSession` with [Interim redaction](#interim-redaction). Reason: the branch rewrites the Workbench. The agent build changes three things in Workbench files of `main`:
  - the import paths of moved symbols;
  - the call of `finalPrompt` in place of `systemPrompt`;
  - the catalog reads of [Catalog reads at the split](#catalog-reads-at-the-split).
- **Removal.** The rebase deletes `openSession`, `SessionRedactionInput` and the rest of the interim redaction, when no other consumer reads them ([Interim redaction](#interim-redaction), removal).
- **Open.** The Workbench opens each session through `openAgent`:
  - `systemPrompt` from `finalPrompt` of the Workbench parts and the framing. The server part places the parts `identity` and `variant` of the branch in layer 1.
  - `workspace` `{ cwd: place.cwd, roots: [place.cwd], confine: true }`. This keeps the confinement of every Workbench session of the branch (`checkoutConfinement(session.place.cwd)`, `src/workbench/service.ts:1702` of the branch).
  - `budget` all `null`; `session` `directory` for a new session and `resume` for a resume.
  - `consumerTools`: the operation tools, `offer_action`, `request_owner_act` and `evidence_read`. `extensions`: `[toolApproval]`.
  - Each `send` passes `work: null`. Today the Workbench sets no work pin (`src/workbench/service.ts:435`).
- **Catalog.** The branch adds these profiles and fields:

  | Profile                       | Agent tools | Declared consumer tools                                                                                   | Confined  | Start preconditions   | Profile prompt        |
  | ----------------------------- | ----------- | --------------------------------------------------------------------------------------------------------- | --------- | --------------------- | --------------------- |
  | `swe@1`, `re@1` (added tools) | as `main`   | `operation`: the six node review reads; `workbench`: `evidence_read`, `offer_action`, `request_owner_act` | as `main` | as `main`             | as `main`             |
  | `pe@1` (rename of `env@1`)    | as `env@1`  | as `env@1`                                                                                                | Yes       | `workspace_directory` | as `env@1`            |
  | `ops@1`                       | none        | `operation`: the 36 operations of `OPS_OPERATIONS`; `workbench`: `offer_action`, `request_owner_act`      | No        | `workspace_directory` | Standard, `ops@1.md`  |
  | `plan@1`                      | none        | `operation`: the 8 operations of `PLAN_OPERATIONS`; `workbench`: `offer_action`, `request_owner_act`      | No        | `workspace_directory` | Standard, `plan@1.md` |
  - The six node review reads are `NODE_REVIEW_READS` of the branch: `mission.node.get`, `mission.attempt.list`, `mission.outcome.list`, `mission.assessment.list`, `mission.evidence.list`, `mission.evidence.get` (`git show origin/feature/workbench-v2:src/agent/catalog.ts`).
  - `AgentTools` gains `operation: readonly string[]` and `workbench: readonly WorkbenchTool[]`, with their reader, the Workbench Service.
  - `offer_action` and `request_owner_act` are tools of the Workbench on the branch (`WORKBENCH_ACTION_TOOL_NAME` in `src/workbench/actions.ts:32`, `WORKBENCH_REQUEST_OWNER_ACT_TOOL` in `src/workbench/contract.ts:39`). The `workbench` field of the branch lists only `evidence_read`. The rebase adds the two names, so pi registers them.
  - `guard@1` of the branch is no profile. The Workbench calls `runtime.complete` for it and opens no agent session (`git show origin/feature/workbench-v2:src/workbench/guard-classifier.ts`). It stays a declaration of the server part. The fork summary of the branch is a direct completion too. The rebase owns each direct completion, and each one scans its input with `findSecret` ([L1 Secret guard](L1-model.md#secret-guard), rule 4).
  - `TOOL_CATALOG` gains the entries of `bash` and of each operation and Workbench tool, each with an empty location list. The confinement then passes `bash` with no path check. The confinement does not confine `bash`; the sandbox confines it.

- **Inputs that the rebase adds.**
  - `workspace.confine: boolean`. `true` adds the confinement to a profile that does not set it. A consumer can never remove the confinement of a profile ([L3-D18](#decisions)).
  - The session kind `resume` with `SessionManager.open(path, dirname(path))`. The file exists. A resume checks each start precondition except `git_clean`. Reason: at a resume, the uncommitted change is the work of the same session, and the session file records it ([L3-D23](#decisions)).
  - `bashSandbox: SandboxScope | null` ([`bash`](#workbench-bash)). The open throws `AgentOpenError` with the new code `agent.sandbox_missing` when three conditions hold: the session is confined, the profile declares `bash`, and `bashSandbox` is `null`.
  - `@anthropic-ai/sandbox-runtime` joins the allowed set of [Import rule](#import-rule).
- **Events.** The Workbench is a reader of the events that L6 adds ([Events](#events)). At the open of a `resume`, the contract scans the stored entries with `findSecret` before pi gets them ([Texts of the consumer](#texts-of-the-consumer)). It emits each stored entry of the session file as an `entry` event, before the first `send`. The Workbench views read stored entries only from these events. The streaming view reads `message_update` as pi gives it.
- **Views.** The Workbench reads only the contract events and the `TurnEnd`. It holds no `AgentSession`.
- **Session entries.** The Workbench writes no session entry around the contract. The branch writes these entries on the `SessionManager` or the `AgentSession`. Each one goes through a runtime API that scans each text with `findSecret` before pi gets it. A finding or a throw refuses the entry, as `send` does ([Texts of the consumer](#texts-of-the-consumer)):

  | Entry                                   | Calls on the branch                                                                                                                                                                                                                                                                                     | Path at the rebase                                                                                                                        |
  | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
  | `message`                               | `appendMessage` in `appendOpening` (`src/workbench/sessions.ts:307`, `:312`), in `appendForkOpening` (`:322`, `:332`) and in `runPlanPipeline` (`src/workbench/plan-pipeline.ts:179`). The `user` message of a fork holds the fork summary that the model writes (`src/workbench/service.ts:3344-3347`) | A runtime API that scans each text block and refuses the entry on a finding. The fork summary is a direct completion that the rebase owns |
  | `session_info`                          | `appendSessionInfo(text)` with the user text (`src/workbench/service.ts:1537`)                                                                                                                                                                                                                          | A runtime API that scans the name and refuses it on a finding                                                                             |
  | `custom`                                | `appendCustomEntry` (`src/workbench/service.ts:2296`, `src/workbench/sessions.ts:449`)                                                                                                                                                                                                                  | `appendCustom` of L6 ([L6 Contract additions](L6-worker.md#contract-additions), rule 6)                                                   |
  | `custom_message`                        | `appendCustomMessageEntry` (`src/workbench/service.ts:2261`, `src/workbench/plan-pipeline.ts:138`). This entry kind enters the model context                                                                                                                                                            | A runtime API that scans each text and refuses the entry on a finding. The rebase adds it                                                 |
  | `custom_message` through the agent      | `session.agent.sendCustomMessage` (`src/workbench/service.ts:2247`, `:2804`)                                                                                                                                                                                                                            | A call of `AgentRun` that scans each text, then calls pi `sendCustomMessage`. No consumer holds the `AgentSession`                        |
  | `model_change`, `thinking_level_change` | `appendModelChange` and `appendThinkingLevelChange` (`src/workbench/service.ts:2304`, `:2306`)                                                                                                                                                                                                          | A runtime API that writes both from `ModelSelection`. They hold a provider, a model id and a level, and no free text                      |

- **Writes with no open run.** The branch writes the configuration, model, level and opening entries before `openAgent` (`src/workbench/service.ts:3572-3577`), the fork entries (`:3339-3348`) and the `else` branch entry (`:2257-2261`). The rebase adds a runtime API that writes an entry to a session with no open run. That API scans each text with `findSecret` and the known-secret source of that session, and refuses the entry on a finding.

- **Checks.** L1 [AC19](L1-model.md#checks) runs on the branch after the rebase. The lint glob of [L1-D15](L1-model.md#decisions) covers `src/workbench/tool-approval.ts`.

#### Workbench `bash`

- The Workbench `bash` wrapper leaves. The runtime `bash` is the one `bash` of every consumer ([L1 handoff](L1-model.md#handoffs-to-later-layers)).
- On the branch, `bashSandbox` has two readers:
  - The Workbench wraps each command with `bashSandbox.wrap` and a deny list of server files (`builtinTools` in `src/workbench/tools.ts:318-345` of the branch).
  - The worker wraps each command with the sandbox scope of its slot (`src/worker/unit/tool-table.ts:145` of the branch). The slot gives `deny_read: hostDenyRead(env)` (`src/apps/worker/slot.ts:164` of the branch).
- The input gains `bashSandbox`, and the runtime `bash` wraps each command with it. The Workbench gives `hostDenyRead`. The rebase gives the scope of the worker on the V3 worker port. So the sandbox of the branch keeps its strength.
- The [tool sandbox](#tool-sandbox) of `main` keeps its strength too. One mechanism applies both rule sets to each command, because a nested `sandbox-exec` exits `71` ([Start probe](#start-probe)). That mechanism is the tool sandbox of `main` ([L3-D55](#decisions)). The Workbench and the worker drop `@anthropic-ai/sandbox-runtime` at the rebase.
- The branch sets `killGroupAtEnd: false` (`src/workbench/tools.ts:330` of the branch). [L3-D37](#decisions) holds the ruling.
- **`swe@1` with no worktree.** Today the working directory of a Workbench session is a directory per agent name that is no git worktree (`workbenchDirectory` in `src/workbench/sessions.ts:31`). A Workbench `swe@1` session passes the coding preconditions ([L3-D38](#decisions)). [HANDOFF.md](../HANDOFF.md#workbench-service), Workbench Service, holds the directory rule.

## Extension modules

(G8)

Each module exports one extension factory, with its test file next to it ([L1 Extension rule](L1-model.md#extension-rule)).

| Module                                    | Factory               | Test file                      | Change                                                                                                                                             |
| ----------------------------------------- | --------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/agent/hooks/home-relative-cwd.ts`    | `homeRelativeCwd`     | `home-relative-cwd.test.ts`    | New test. Today no test names it                                                                                                                   |
| `src/agent/hooks/tool-allowlist.ts`       | `toolAllowlist`       | `tool-allowlist.test.ts`       | New test. Today no test names it                                                                                                                   |
| `src/agent/hooks/marker-restore.ts`       | `markerRestore`       | `marker-restore.test.ts`       | New interim module from `restore`, plus the known-secret block. LA7 moves the block into `secretGuard`. It leaves with the last open path of today |
| `src/agent/hooks/checkout-confinement.ts` | `checkoutConfinement` | `checkout-confinement.test.ts` | Unchanged                                                                                                                                          |
| `src/agent/hooks/pinned-layers.ts`        | `pinnedLayersHook`    | `pinned-layers.test.ts`        | New test file. Today `src/worker/unit/pinned-layers.test.ts` runs the hook through `pinnedLayers().hook` (`:54`, `:86`)                            |
| `src/agent/hooks/input-redaction.ts`      | `inputRedaction`      | `input-redaction.test.ts`      | New interim module from `hook`, less the three redactions of LLM output, plus `errorMessage`. It leaves with the last open path of today           |
| `src/agent/hooks/output-finding.ts`       | `outputFinding`       | `output-finding.test.ts`       | New interim module. LA7 moves the rotate warning into `secretGuard` and deletes it                                                                 |
| `src/agent/hooks/secret-guard.ts`         | `secretGuard`         | `secret-guard.test.ts`         | New module of LA7 ([Guard extension](#guard-extension))                                                                                            |
| `src/agent/hooks/assistant-redaction.ts`  | `assistantRedaction`  | `assistant-redaction.test.ts`  | New interim module from `hook`. It leaves with the last open path of today                                                                         |
| `src/agent/hooks/tool-approval.ts`        | `toolApproval`        | `tool-approval.test.ts`        | New test. Today only `sensitive-text-redaction.test.ts` tests it. Both move to `src/workbench/` at the rebase of the Workbench branch              |

- `src/agent/secret-scan.ts` is no extension. It holds `findSecret`, which `secretGuard` and the contract call ([Scan function](#scan-function)). Its test file is `secret-scan.test.ts`.
- Interim: `src/agent/redaction.ts` is no extension. It holds the state that the four interim factories share: the marker table, the matchers and the counts. Its test file is `redaction.test.ts`. It leaves with the last interim module.
- `src/agent/hooks/sensitive-text-redaction.ts` and its test leave. Each of its tests moves to the test file of the module that owns the behavior.
- The capabilities `executionEvidence` and `linkUpdates` move to `src/worker/unit/capabilities/` with their tests (L6).

## Acceptance checks

(G9)

Each check is an end-to-end test ([index](index.md#reading-order)). It runs the built `kanthord run agent` as a process, with a real file system, real git and the real pi runtime. The only stub is the LLM stub. The fixtures are the [L2 fixtures](L2-agent-cli.md#l2-fixtures): Auth, Stub, W, H, X, T, D, S, O, Run and `$TEST`. "Refused" means: exit `1`, no result, and the first stderr line that is no JSON line starts with the code. "A digest listing of W" is `find W -type f | sort` with the SHA-256 digest of each file, the files of `.git` included.

1. **L3-AC1. No entry of a session file holds a known secret, except the LLM output.** Makes the session file part of L1 [AC32](L1-model.md#checks) runnable. LA7 builds it in this form. [L2-AC24](L2-agent-cli.md#checks) covers K in the system prompt and in the message.
   - Fixture: K is the key of Auth, of ASCII letters only, so no JSON escape changes it. The one commit of W holds `secret.txt` with the text `token K`. Run 1 has its own S1 and W1. Run 2 has its own S2 and W2. The scripted answers of run 1: call `read` with the path `secret.txt`; then answer the text `done`. No scripted LLM output holds K. In run 2, Stub answers each request with HTTP 400 and the body `{"error":{"message":"bad key K"}}`.
   - Command: run 1: Run. Run 2: the same, with S2 and W2.
   - Pass:
     - Run 1 exits `0`. Run 2 exits `5`, and its line in O has `end` `failed`, `class` `terminal` and `failure` `bad_request`.
     - No request body to Stub in run 1 holds K. The `read` tool result in the second request of run 1 is `blocked: the tool ran, and its output contains possible sensitive data: llm_credential. Do not read this content again.`
     - Each line of S1 and S2, of each entry kind, holds K zero times.
     - S2 holds one or more `assistant` entries with `stopReason` `error` and the `errorMessage` `blocked: the failure reason contains possible sensitive data: llm_credential.`
     - O and stderr hold K zero times. The failure reason in O of run 2 is the same blocked text.
   - Interim: LA1 builds the input-entry form for the redaction of R2-H. Run 1 adds `--system-prompt "$TEST/context.md" --prompt "use K"`, and `$TEST/context.md` holds `context K`. The system text, the user text and the `read` tool result of the requests hold `<redacted:llm_credential:` in the place of K. The `errorMessage` of an `assistant` entry is the only field of that entry that the check reads, and in S2 it holds `<redacted:llm_credential:`. LA7 replaces that form with this one.

2. **L3-AC2. Each profile composes the prompt chain.**
   - Fixture: `$TEST/context.md` holds `Repository prompt M4`. Each run has its own W and S. Stub answers the text `ok`.
   - Command: for P in `swe@1`, `re@1` and `env@1`: Run with the profile P and `--system-prompt "$TEST/context.md"`.
   - Pass: each run exits `0`. Let C(P) be the join with `"\n\n"` of these texts, in this order, each as the file holds it:
     1. `static/prompt/base.md`;
     2. `static/prompt/coding.md`, for each P except `env@1`;
     3. `static/prompt/role/P.md`, or `static/prompt/env@1.md` for `env@1`;
     4. `Repository prompt M4`.
   - The system text of the first request of each run starts with C(P) byte for byte, and the rest is one `<cwd>` section. `system_prompt_digest` of each line in O is the SHA-256 hex digest of C(P).

3. **L3-AC3. Each profile offers its full tool set, and a declared tool with no implementation is absent.**
   - Fixture: each run has its own W and S. The scripted answers:
     - `swe@1`: call `evidence-upload` with `{"path":"README"}`, then answer `done`.
     - `re@1`: call `bash` with `{"command":"ls"}`, then answer `done`.
     - `env@1`: call `probe` with `{}`, then answer `done`.
   - Command: Run once for each of the three profiles.
   - Pass:
     - Each run exits `0`.
     - For `swe@1`, the first request lists exactly `read`, `edit`, `write`, `grep`, `find`, `ls` and `bash`.
     - For `re@1` and `env@1`, the first request lists exactly `read`, `grep`, `find` and `ls`.
     - The tool result of the scripted call in S is an error result: `Tool evidence-upload not found`, `Tool bash not found` and `Tool probe not found`.
     - For `re@1` and `env@1`, a digest listing of W is equal before and after.

4. **L3-AC4. A known secret in a tool input blocks the call, and the record keeps the model output.**
   - Fixture: K as in L3-AC1. One scripted assistant message with two tool calls: `bash` with `{"command":"printf %s K > $TEST/leak"}`, and `write` with `{"path":"leak.txt","content":"K"}`. Then the answer `done`.
   - Command: Run.
   - Pass: exit `0`. Each of the two tool results in S is the block text `blocked: the input holds a value of a known credential: llm_credential. No tool receives this value.` No file exists at `$TEST/leak` or at `W/leak.txt`. `git -C "$W" status --porcelain` prints nothing. The `assistant` entry of S holds both arguments byte for byte, K included: they are LLM output ([L1 Secret guard](L1-model.md#secret-guard), rule 8). stderr holds exactly one line with `"code":"cli.run.agent.secret_exposed"`, `"rule":"llm_credential"` and `"count":2`. O, stdout and stderr hold K zero times.
   - Interim until LA7: `markerRestore` blocks the calls, and the block text is `The input holds a value of a known credential. No tool receives this value.` ([L3-D11](#decisions)).

5. **L3-AC5. The start preconditions of each profile, with no write, no fsmonitor command and no hook.** Gives the precondition list of L1 [AC10](L1-model.md#checks).
   - Fixture: each variant has its own W and S. The script `$TEST/fsmonitor` writes the marker file `$TEST/M10` and exits `0`. The script `$TEST/hook` writes the marker file `$TEST/M11` and exits `0`.
     1. `swe@1`; W holds an uncommitted change of a tracked file.
     2. `swe@1`; W is an empty directory that is no git worktree.
     3. `swe@1`; W is the subdirectory `src` of a git worktree with no uncommitted change.
     4. `re@1`; W is an empty directory that is no git worktree.
     5. `re@1`; W holds an uncommitted change of a tracked file.
     6. `swe@1`; W has no uncommitted change. Before the run, `git -C "$W" config core.fsmonitor "$TEST/fsmonitor"` and `git -C "$W" config core.hooksPath "$TEST/hooks"` ran, and `$TEST/hooks/post-index-change` is a copy of `$TEST/hook`. After the commit, `touch` gave one tracked file a later modification time.
   - Stub answers the text `ok`.
   - Command: Run with the profile of each variant.
   - Pass:
     - Variant 1 is refused with `cli.run.agent.start_refused`, and the `reason` row starts with `git_clean:`. Variants 2 and 3 are refused, and the `reason` row starts with `git_worktree:`. For each of the three, Stub receives no request, no file exists at S, and a digest listing of W is equal before and after.
     - Variants 4, 5 and 6 exit `0`.
     - For variant 6, no file exists at `$TEST/M10` or at `$TEST/M11`. A digest listing of W is equal before and after the start of the run.

## Unit-level rules

(G9)

Each rule holds in one module, with no process and no LLM stub ([index](index.md#reading-order)). A test with a model uses Faux and the test consumer of the [L1 shared fixtures](L1-model.md#shared-fixtures). Each test file lies next to its module.

1. **L1 U2.** `inputRedaction` redacts a `custom` message and a steering message before pi persists them, and a `custom` message that a `context` handler adds. Test file: `src/agent/hooks/input-redaction.test.ts`. Interim: LA7 keeps it for the open paths of today, and the Workbench rebase deletes it. On the contract path, the layer that adds a custom or a steering call scans that text ([Texts of the consumer](#texts-of-the-consumer)).
2. **L1 U3.** Each text that the contract gives out holds K zero times: `TurnEnd.text`, `RunFailure.reason`, and the `AgentOpenError` message. K is in the model text, in a tool result and in a provider error. When L6 adds the events, the rule covers each event. Faux streams K in two deltas. No event holds K or a prefix of K of 4 or more characters. Test file: `src/agent/agent-contract.test.ts`. Interim: LA7 replaces it with L1 U18.
3. **L1 U6.** The `toolAllowlist` handler blocks an undeclared name with the text `The tool <name> is not declared for this agent.`, and the implementation does not run. A declared name passes. Test file: `src/agent/hooks/tool-allowlist.test.ts`.
4. **L1 U10.** `outputFinding` gives one warning with the rule `llm_credential` and the count of findings for one `assistant` message, and none for a message with no finding. The `assistant` entry stays byte for byte. A known secret in `errorMessage` gives no finding. Test file: `src/agent/hooks/output-finding.test.ts`. From LA7, `secretGuard` gives the warning, and the test file is `src/agent/hooks/secret-guard.test.ts` ([Rotate warning](#rotate-warning)).
5. **L3-U1. Composition function.** The golden case holds an instruction file, a Repository prompt, a Binding prompt and the framing. For it, the output of `finalPrompt` is byte-equal to its output of today. The output for the Workbench parts is byte-equal to `systemPrompt` of today. `finalPrompt` gives `null` for an unresolved part. A heading renders as heading, blank line, text. The digest is the digest of the composed text. Test files: `src/agent/prompt-chain.test.ts`; `src/agent/prompt-render.test.ts` for the cases of `finalPrompt`.
6. **L3-U2. Catalog.** Each profile has the exact tool set, confinement and precondition list of [Coding tools](#coding-tools). Each declared tool has a `TOOL_CATALOG` entry; `bash` has an empty location list. Each profile declares `tool_sandbox` last. `getProfile` of an unknown name gives `undefined`. Test file: `src/agent/catalog.test.ts`.
7. **L3-U3. Prompt files.** `coding.md` equals the three shared sections of `swe@1.md` and of `re@1.md`. `role/swe@1.md` and `role/re@1.md` equal the other sections of `swe@1.md` and `re@1.md` less the protocol text of [Prompt files](#prompt-files). No Role holds the words `worker`, `node branch` or `gate`. Test file: `src/agent/prompt-assets.test.ts`.
8. **L3-U4. Start preconditions.** Each id passes and fails as its row states. A subdirectory of a worktree fails `git_worktree`. The order and the first failure. The reason text. Each `git` command gets `--no-optional-locks` for `git_clean`, the isolated environment and the `PATH` of the input, else of the runtime process. A name of `process.env` that `input.childEnvironment` does not hold is absent from the environment of each `git` command. A timeout fails the precondition. Test file: `src/agent/start-preconditions.test.ts`.
9. **L3-U5. End and class.** Test file: `src/agent/run-outcome.test.ts`.
   - Each end from its condition.
   - The class from `isContextOverflow` and `isRetryableAssistantError`, a context overflow included.
   - The failure kind.
   - The failure `internal` for a thrown error and for an extension error.
   - The totals.
10. **L3-U6. Budget.** The deadline gives `wall`. A list price equal to the limit gives `usd`. The first limit wins. `endAfterTurn` ends the run after the current batch, a mixed batch included. A flag set in one `send` does not end the next `send`. The command limit with a `null` deadline is `COMMAND_LIMIT_MS`. The test uses a model with a catalog price. Test file: `src/agent/run-budget.test.ts`.
11. **L3-U7. Contract.**
    - An undeclared name of `consumerTools` throws `agent.tool_undeclared`. An unsupported `thinkingLevel` throws `agent.level_unsupported`, and no level is clamped.
    - A declared consumer tool with no implementation is absent from the request.
    - A refused open writes no session file and sends no request. The open sends no request.
    - A `systemPrompt` with K refuses the open with `secret_free_text`, before the start preconditions of the profile. An extension that fails to load throws `agent.open_failed`.
    - An abort during the open throws `agent.open_failed` with the message `aborted` and leaves no session file.
    - The guard order is the order of [Guard order](#guard-order).
    - `send` scans `text` and `work` before it sets the work pin ([L1 U17](L1-model.md#unit-level-rules)). `work: null` clears the pin. Interim until LA7: `send` redacts `work` before it sets the work pin.
    - An abort gives `stopped` after pi persists the aborted entry. `forceStop` returns at once with the totals so far and kills each live child process. `close` after `forceStop` does nothing.
    - No runtime module writes to `process.stdout` or `process.stderr`. A handler error of an extension ends the run with the failure `internal`.
    - Test file: `src/agent/agent-contract.test.ts`.
12. **L3-U8. Marker restore.** Interim until LA7. The restore cases of today ([agent.impl.md](../agent.impl.md#the-restore-by-tool)). The block of a known secret as raw text, with the new block text, in the input of `bash`, `write`, `read` and a consumer tool. Test file: `src/agent/hooks/marker-restore.test.ts`. From LA7, L3-U18 holds the block of a known secret in a tool input. The rule leaves with the module.
13. **L3-U9. Hooks of today with no test.** `homeRelativeCwd` writes the `<cwd>` section relative to the host home. `pinnedLayersHook` adds the work pin once, at the head of the `context` list, only when no user message equals it. After `session.compact()`, each request holds the work pin. `toolApproval` blocks with the reason of the decision and passes an allowed call. Test files: `home-relative-cwd.test.ts`, `pinned-layers.test.ts`, `tool-approval.test.ts` in `src/agent/hooks/`. `src/agent/pinned-layers.test.ts` keeps the cases of today: each agent-loop request and each compaction summary request holds the system prompt pin and the work pin.
14. **L3-U10. Redaction state.** Interim. Until LA7 PR 3, with no `assistantRedaction`, `thinking_kept` and `compaction_residual` stay `0`, and `output_found` counts the findings of `outputFinding`. `modelOutput` gives the session marker. Until LA7 PR 3, the member `exitText` gives the same text. `text` refreshes the known secrets. Test file: `src/agent/redaction.test.ts`. The rule leaves with `redaction.ts`.
15. **L3-U11. Child processes, a regression rule.** A child process gets only the names of `childEnvironment`, less the removed names, plus the pi `PATH`. A name of `process.env` that the input does not hold is absent. `killAll` kills each live process tree. Test file: `src/agent/tool-table.test.ts`.
16. **L3-U12. Interim redaction.** `assistantRedaction` keeps the three redactions of LLM output of today and their counts. Test file: `src/agent/hooks/assistant-redaction.test.ts`. The rule leaves with the module.
17. **L3-U13. Open paths of today.** `openSession` and `openSessionRuntime` hold `homeRelativeCwd`, `markerRestore`, the caller `hooks`, `inputRedaction` and `assistantRedaction`, in this order. They hold no `outputFinding`, no `secretGuard` and no guard of their own that a caller also adds. `{ redaction }` reuses the given state. Test file: `src/worker/unit/agent-session.test.ts`. LB5 PR 2 moves it to `src/agent/agent-session.test.ts`.
18. **L1 U15.** The import closure of each runtime module stays in the allowed set of [Import rule](#import-rule), and no runtime module names `setGlobalDispatcher` or `EnvHttpProxyAgent`. Module: the import check of the build ([LA](LA-agent-build.md)). L3 gives the allowed set.
19. **L3-U14. Sandbox arguments.** For a fixed set of places, the macOS profile and the Linux argument list of `descriptorArgs` are byte-equal to a golden text, in the order of [Mechanism](#mechanism). Each place is a real path, an absent place included. An absent place gets a macOS deny and no Linux mount. A `\` and a `"` in a path are escaped in the profile. Each ancestor of each denied place has its literal write deny. An open place inside an added place gets its allow after the deny. The macOS profile ends with the two task-port rules. The `ShellConfig` puts the program first and the pi shell last. On Linux, a child reads no denied place in `/proc/1/cmdline` and no denied place on descriptor 3. Test file: `src/agent/tool-sandbox.test.ts`.
20. **L3-U15. Start probe.** Each step refuses with its reason: an unsupported platform, an absent program, an open place inside or around a credential place, an added place inside an open place, and a probe output that holds D or lacks O. A passing probe leaves no probe file. The probe creates no other file or directory. Test file: `src/agent/tool-sandbox.test.ts`, with a fake program for the failure cases.
21. **L3-U16. Place guard.** It blocks a path inside a credential place, through `~`, `..`, a symbolic link and each candidate form of `checkoutConfinement`. On macOS, it blocks the upper-case form of such a path and its form under `/System/Volumes/Data`. On Linux, it blocks its form under `/proc/self/root`. It blocks a path inside an absent credential place. It blocks a path inside an added place and passes one inside an open place inside it. It blocks `grep` and `find` on an ancestor of a denied place and passes `ls` there. It blocks a tool with no catalog entry and an unresolved path. It gives the fixed block text. Test file: `src/agent/hooks/denied-places.test.ts`.
22. **L3-U17. Execution mode.** The runtime `bash` definition has `executionMode` `sequential`. A Faux batch with `bash` and `read` runs them one after the other. Test file: `src/agent/tool-table.test.ts`.
23. **L1 U17.** `send` refuses a `text` or a `work` that holds K. The end is `refused`, and `refusal` holds the rule `llm_credential` and the reason of [Texts of the consumer](#texts-of-the-consumer). Faux gets no request, `totals` does not change, and a later `send` runs. Test file: `src/agent/agent-contract.test.ts`. LA7 builds it.
24. **L1 U18.** A `RunFailure.reason` and an `AgentOpenError` message that hold K become `FAILURE_REASON_BLOCKED`. The failure kind and the class come from the raw text. Test file: `src/agent/agent-contract.test.ts`. LA7 builds it.
25. **L1 U19.** `secretGuard` blocks a tool result that holds K or a pattern finding, a nested call included, and replaces its `content`, `details` and `structuredContent`. A text above `SENSITIVE_SCAN_MAX_CHARACTERS` and a known-secret source that rejects give the blocked result. A value that the source no longer gives is still found, so its tool result is blocked. A guard factory that throws fails the open. Test files: `src/agent/hooks/secret-guard.test.ts`; `src/agent/agent-contract.test.ts` for the open that fails. LA7 builds it.
26. **L3-U18. Guard extension.** `tool_call` blocks K in the input of `bash`, `write`, `read` and a consumer tool with `TOOL_INPUT_BLOCKED`, and the implementation does not run. At `message_end`, a `toolResult` message with K becomes `TOOL_RESULT_BLOCKED`, an immediate result of pi included. An `errorMessage` with K becomes `FAILURE_REASON_BLOCKED`, and the guard state holds the kind and the class of the raw text. Each handler that throws gives the blocked result with `scan_failed`. Test file: `src/agent/hooks/secret-guard.test.ts`. LA7 builds it.
27. **L3-U19. Scan function.** `findSecret` reads the known-secret source before each scan, so a secret that the source adds later is found. Through `sessionSecrets`, a value that the source no longer gives is still found. It gives the first finding of the known secrets, then of the pattern rules, with the rule only. An exemption of the rule set gives no finding. An `env_assignment` finding of the exact name `PWD` or `OLDPWD` gives no finding, and `DB_PWD` gives one. A text above `SENSITIVE_SCAN_MAX_CHARACTERS` throws, and a source that rejects throws. Test file: `src/agent/secret-scan.test.ts`. LA7 builds it.

### Rules with no check, and the reason

- **The forced stop end to end.** `run agent` reaches it only after a 10-second graceful stop that a test cannot force with no hang of pi. L3-U7 and the signal handler rule of L2 cover it.
- **The Workbench and the Project Service.** L1 [AC19](L1-model.md#checks) runs on the Workbench branch after its rebase. L1 [AC20](L1-model.md#checks) is built in [LA4](LA4-consumer-migration.md).
- **The interim redaction and the open paths of today.** They are temporary paths. L3-U8, L3-U10, L3-U12 and L3-U13 cover them. LA7 removes the interim redaction from the contract path.
- **The filter driver of a repository.** A filter command can run at `git_clean`, by design. No check asserts its absence.
- **The task-port rule of the macOS profile.** A check needs a debugger and the developer mode of the host, and a test host can lack both. L3-U14 holds the text of the rule.

## Handoffs to later layers

### To LA

These are order hints. [LA](LA-agent-build.md) fixes the order.

1. The import moves of [Open paths until L6 and the Workbench change](#open-paths-until-l6-and-the-workbench-change), with their tests. In the same change:
   - Move the lint glob `src/agent/capabilities/**/*.ts` (`eslint.config.js:1007`) to `src/worker/unit/capabilities/**/*.ts` ([L1-D15](L1-model.md#decisions)).
   - Update the list of agent files that `worker-unit` and `apps-worker` can import (`eslint.config.js:518-548`).
2. The split of `sensitive-text-redaction.ts` into `redaction.ts` and the hook modules, with their tests. The build change of [Interim redaction](#interim-redaction), the known-secret block and the interim module on both open paths of today, in one step. The unit-level rules of the interim redaction pass in the same step. L3-AC1 runs in the first step that makes `run agent` write a session file (LA-D3). This step comes before the step that makes `run agent` write a session file ([L1 Session file](L1-model.md#session-file), "Order").
3. The catalog split: `catalog.ts` with the profiles and `AgentTools`, and `declarations.ts`. The prompt files with L3-U3.
4. `prompt-chain.ts`. `finalPrompt` then calls `composeSystemPrompt`, and `systemPrompt` leaves. L3-U1 proves the byte-equal text.
5. `start-preconditions.ts`, `run-budget.ts`, `run-outcome.ts`, the changes of `tool-table.ts`, then `agent-contract.ts`. The import check of [Import rule](#import-rule) passes with `agent-contract.ts`, after the catalog split of item 3 and `setWork(WorkPin)`.
6. `run agent` of L2 on the contract.
7. The Project Service on the contract. It needs no worker change, so LA places it in LA4 PR 1 (LA-D4).
8. The gate check of [L1 U8](L1-model.md#unit-level-rules) after the test files of [Extension modules](#extension-modules) exist.
9. `docs/cli/run.md`: the text of the start preconditions, with the differences from a `git status` of the developer ([Start preconditions](#start-preconditions)).
10. The lint rule `kanthord/no-inline-object-type` of [L3-D39](#decisions) comes in the first step. Each step lists its files in the scope of L3-D39, and the rule applies to them. Sites at `c864130e` in the files that L3 names, as union members, property object types and string literal property types:
    - `src/worker/contract.ts`: 20, 5 and 8. It receives `HOST_TOOL_PARAMETERS` and the two schemas.
    - `src/agent/prompt-render.ts`: 2, 1 and 0. The step of `prompt-chain.ts` edits `finalPrompt`.
    - `src/workbench/service.ts`: 0, 2 and 0. The agent build edits the call of `finalPrompt` and the catalog reads.
    - `src/agent/agent-session.ts`: 2, 0 and 0. L3 names the members of `SessionRedactionInput`.
    - `src/scheduler/contract.ts`: out of scope. `ProviderFailure` stays in it. LA1 PR7 adds only the function `providerFailureOf`, with no object type ([LA1-D13](LA1-run-skeleton.md#decisions)).
11. The [tool sandbox](#tool-sandbox): [LA6](LA6-tool-sandbox.md) builds it, with the `--deny` option of L2 and the change of the evaluation runner of L4.
12. LA7, after LA6: the [secret guard](#secret-guard) on the contract path.
    - Add `secret-scan.ts`, `hooks/secret-guard.ts` and the scans of [Texts of the consumer](#texts-of-the-consumer): the precondition `secret_free_text`, the end `refused` and `TurnEnd.refusal`.
    - Pass L3-AC1 and L3-AC4 in their LA7 form, L1 U17 to U19, L3-U18 and L3-U19.
    - Remove from the contract path `markerRestore`, `inputRedaction`, `outputFinding`, `exitText` and `redactionSummary()`, with the log line of the Project Service ([L3-D59](#decisions)).
    - Delete each part of the interim redaction that no open path of today reads ([Interim redaction](#interim-redaction), removal).

### To L6

1. The port `agent.open` builds `AgentInput` from the execution setup:
   - the profile, the model runtime and the composed text of the server;
   - the workspace roots of each chain, and `session` `directory`;
   - `budget.deadline` from the claim, and `budget.turns` from the remaining turns;
   - L6 adds to the contract the parts that the worker is the first to read:
     - the input `extensions`, at item 6 of [Guard order](#guard-order);
     - `RunBudget.turns`: the contract counts each pi `turn_end`, an error, an aborted response and a failed run included. In its `finishTurn`, it returns `{ action: "end" }` when the count plus the current response reaches the limit. At each reach of the limit, it starts an abort of the session and does not wait for it inside `finishTurn`. At a `turn_end` that reaches the limit with no end decided, it starts an abort of the session. The end is `budget_end` with `budgetReached` `turns` ([L6 Contract additions](L6-worker.md#contract-additions), rule 2);
     - the session kind `directory`, with `SessionManager.create(cwd, directory, { id })`, as `sessionManagerOf` today (`src/worker/unit/agent-port.ts:134`);
     - `TurnEnd.complete`: it reads the last assistant message of the current `send`. It is `true` when that message has the stop reason `stop`, holds text that is not blank and holds no tool call. This is the rule of `isCompleteReply` today (`src/worker/unit/native-agent.ts:94`);
   - `knownSecrets` from `mergedSecrets` of the handover stores;
   - `childEnvironment`, `hostHome`, and the worker capabilities in `extensions`.
2. The roots of each chain pass the coding preconditions: the checkouts of an `implement` node; the trees of `workspace.review` for `examine` with `swe@1`. Each root is the top level of a git worktree with no uncommitted change. L6 confirms it, or states the change.
3. L6 adds the `observe` input and the events `session` and `entry`, under the constraints of [Events](#events). The worker reads `TurnEnd` in place of `completeReply`, `lastText` and `providerFailure`, and the events in place of the `AgentSession` (`src/worker/unit/native-agent.ts`, `agent-telemetry.ts`, `session-entries.ts`). `sessionEntryRecord` keeps its size bound. `countTurns` and the alias `modelOutput` then leave.
4. L6 adds `appendCustom(customType, data)` to `AgentRun`. It scans `customType`, and each key and each string of a JSON copy of `data`, with `findSecret`. It refuses the entry on a finding, a failed scan or a failed copy ([L6 Contract additions](L6-worker.md#contract-additions), rule 6). Else it calls pi `appendCustomEntry`. pi never sends a `custom` entry to the model. The worker writes `kanthord.pinned_context`, and the trace view of `apps` reads it (`apps/src/lib/agent-prompt-parts.ts:174`). Example line: `{"type":"custom","customType":"kanthord.pinned_context","data":{"part":"system_prompt"},"id":"a1b2c3d4","parentId":"9f8e7d6c","timestamp":"2026-11-22T09:15:02.123Z"}`.
5. The bash process facts of the telemetry: `ToolProcesses.take` and `takeTimeout` (`src/worker/unit/agent-telemetry.ts:351-352`). L6 adds them to a contract event, or deletes those span attributes.
6. The worker records each `SecretWarning` of `TurnEnd.warnings` as a telemetry finding. The span attributes of the redaction counts leave with the interim redaction of the worker path ([Interim redaction](#interim-redaction)).
7. The worker gives the turn limit of `NATIVE_RESOURCE_BUDGET` in `budget.turns` and stops the patch of `finishTurn`. Today `ExecutionBudget` counts turns and patches `finishTurn` itself (`src/worker/unit/native-agent.ts:194-197`).
8. The full-entry read of a session file (`readSessionFileEntry`): on the contract path, the worker reads the entry from the pi session file ([Exit redaction](#exit-redaction)).
9. A unit rule that `HostTool` of `src/worker/contract.ts` equals the worker tool names of the catalog.
10. The worker path on the prompt chain ([Prompt files](#prompt-files)):
    - the part `coding` of `PromptPart`;
    - the server Role from `role/<name>.md`;
    - the protocol text in the worker instructions;
    - the deletion of the old `swe@1.md` and `re@1.md`.
11. The [tool sandbox](#tool-sandbox) on the worker path: `agent.open` gives `toolSandbox` with the places of the worker host that hold no workspace of the session: the configuration and the data of the server, and each instance directory other than its own. The Docker worker host gives `bwrap` user namespaces, or the start refuses with `tool_sandbox: the sandbox probe failed`.

### To HANDOFF.md

L3 adds three items: the lint rule of [L3-D39](#decisions) under Architecture, the rebase of the Workbench branch and the Workbench `swe@1` directory under Workbench Service. The contract answers two open items of [HANDOFF.md](../HANDOFF.md#agent-component), Agent component: "Give an agent session a budget input that the consumer supplies" (`RunBudget`) and "split `NativeAgentInput` ... into a session input that names no execution" (`AgentInput`). LA closes them when it builds the contract.

## Changes needed in upper layers

No change is open. L3-D28 to L3-D36 and L3-D42 to L3-D45 record the changes that L3 applied to L1 and L2. The tool sandbox (L3-D50 to L3-D54 and L3-D56) follows [L1 Tool sandbox](L1-model.md#tool-sandbox), and [L2](L2-agent-cli.md#tool-sandbox) gives its CLI inputs.

## Decisions

1. **L3-D1.** The runtime and the server part of `src/agent/` separate by file as [File assignment](#file-assignment) states. Constraint: the import closure of each runtime module stays in the allowed set of [Import rule](#import-rule), and the closure stops at a kernel module. `agent-port.ts`, `session-directory.ts`, `review-roots.ts` and `capabilities/` move unchanged to `src/worker/unit/`.
2. **L3-D2.** `SpanStatus` leaves the runtime with the trace. `credentialSecrets` and `mergedSecrets` move to `src/agent/known-secrets.ts` ([LA1-D8](LA1-run-skeleton.md#decisions)). `ProviderFailure` and `providerFailureOf` stay in `src/scheduler/contract.ts`, and `run-outcome.ts` imports them ([LA1-D13](LA1-run-skeleton.md#decisions)). The code constant of the pi tool install moves to `pi-tools.ts` with its value `worker.start.tool_missing`. Reason: each import serves a consumer concern.
3. **L3-D3.** The agent contract is `openAgent(input)` with the input, the run handle and the output of [Input and output contract](#input-and-output-contract). Constraint: each new consumer opens sessions only through it, and no consumer of it gets the `AgentSession`.
4. **L3-D4.** The runtime catalog in `catalog.ts` lists every profile that opens a session. `declarations.ts` of the server part lists only the configuration owners. Constraint: `guard@1` stays a server declaration, because it opens no session.
5. **L3-D5.** `AgentTools` of the branch is the field shape. `main` holds `builtin`, `host` and `environment`; the Workbench branch adds `operation` and `workbench` at its rebase. Constraint: a field exists only with its reader. `offer_action` and `request_owner_act` join `workbench`.
6. **L3-D6.** The pi option `tools` holds the declared names of the session. An undeclared name in `consumerTools` makes the open throw `agent.tool_undeclared`. An undeclared extension tool gets `Tool <name> not found`. Reason: pi drops an undeclared tool with no signal. Constraint: the allowlist guard blocks only a nested `ctx.executeTool` call, and its block text stays `The tool <name> is not declared for this agent.`.
7. **L3-D7.** The profile prompt of a coding profile is `base.md`, `coding.md` and `role/<name>.md`. `coding.md` holds the three sections that `swe@1.md` and `re@1.md` share today. Constraint: the worker path keeps `swe@1.md` and `re@1.md` until L6 moves the worker path to the chain, and L3-U3 fails on a difference between the two copies; a change of the `swe@1` text edits both copies in one change.
8. **L3-D8.** `composeSystemPrompt` of `prompt-chain.ts` is the one composition function. Its callers are `run agent` and `finalPrompt` of the server part. The input `systemPrompt` is the composed text, whole, for every consumer. `system_prompt_digest` is the digest of its output, the composed text that pi gets. Constraint: `finalPrompt` keeps the unresolved-part rule; `systemPrompt` leaves; the composed text of the Workbench and of `env@1` stays byte-equal. The worker text changes by [L6 Worker instructions](L6-worker.md#worker-instructions), rule 5.
9. **L3-D9.** The start preconditions are `workspace_directory`, `git_worktree` and `git_clean`. `swe@1` declares all three. `re@1` and `env@1` declare `workspace_directory`, and so do `ops@1` and `plan@1` of the Workbench branch. Each root must be the top level of a git worktree. Constraint: `git` runs with `isolatedGitEnvironment(childEnvironment({ ...input.childEnvironment, PATH }))` and `--no-optional-locks`. `PATH` is the `PATH` of the input, else of the runtime process. The check runs no fsmonitor command and no hook, and it keeps the filter drivers. The reason holds no path.
10. **L3-D10.** The guard order of a contract session is `homeRelativeCwd`, `toolAllowlist`, `checkoutConfinement` for a confined profile, `deniedPlaces`, `pinnedLayersHook`, the place of the consumer extensions, `secretGuard`. Constraint: a consumer gives only its extensions; each guard fails closed; `secretGuard` is last. Interim until LA7: the order is `homeRelativeCwd`, `toolAllowlist`, `markerRestore`, `checkoutConfinement`, `deniedPlaces`, `pinnedLayersHook`, the place of the consumer extensions, `inputRedaction`, `outputFinding`.
11. **L3-D11.** `secretGuard` blocks a tool call whose input holds a known secret, in every tool, with the text `TOOL_INPUT_BLOCKED`. Reason: it keeps AH-Q3. Constraint: the block changes no recorded response; the block text names the rule and never the value. Interim until LA7: `markerRestore` holds the block, with the matcher `secretMatcher` of the session and the text `The input holds a value of a known credential. No tool receives this value.`
12. **L3-D12.** On the contract path, LA7 replaces the redaction with the secret guard of [L1-D29](L1-model.md#decisions). The LLM output stays as the model gave it. `secretGuard` gives the rotate warning, with the rule `llm_credential` and one count per `assistant` message. Interim until LA7: the build change of R2-H removes the three redactions of LLM output and keeps the input redaction, the restore and `exitText`; `output_found` is new, and only `outputFinding` writes it.
13. **L3-D13.** `assistantRedaction` keeps the redaction of LLM output on both open paths of today, `openSessionRuntime` and `openSession`, until their consumers move: the worker at [LB](LB-worker-build.md), the Workbench at its rebase. Reason: a consumer changes its secret rules only when it moves to the contract. Constraint: `thinking_kept` and `compaction_residual` stay in `RedactionCounts` until the module leaves. `assistantRedaction` is never in one session with `outputFinding` or with `secretGuard`.
14. **L3-D14.** The contract has no exit redaction. `TurnEnd.text` and each event hold the LLM output as the model gave it. The contract scans `RunFailure.reason` and the `AgentOpenError` message with `findSecret`. The L3 contract emits no event. Constraint: no consumer of the contract reads a text of the session outside the contract output. The reader that adds events forwards each event as pi gives it, and forwards no `tool_execution_update`. Interim until LA7: the contract applies `exitText` to `TurnEnd.text`, `RunFailure.reason` and the `AgentOpenError` message.
15. **L3-D15.** `RunBudget` holds `deadline` and `usd`. The first limit that the run reaches decides `budgetReached`. Constraint: both limits abort. The `bash` command limit is `min(remaining wall time, COMMAND_LIMIT_MS)`.
16. **L3-D16.** An abort of the stop signal is the graceful stop. `forceStop` returns at once and kills each live child process. Constraint: `ToolProcesses` tracks live processes and gains `killAll`. `close` kills each child process that is still alive, waits at most `RUNTIME_SETUP_DEADLINE_MS`, and does nothing after `forceStop`.
17. **L3-D17.** The class of a provider error is `retryable` only when `isContextOverflow` rejects it and `isRetryableAssistantError` accepts it. The failure kind is `providerFailureOf` of the raw error text. Constraint: the contract retries nothing; the retries of pi stay; when `secretGuard` replaced the `errorMessage`, the kind and the class come from the guard state. Interim until LA7: the failure kind is `providerFailureOf` of the redacted error text.
18. **L3-D18.** Confinement is the property `confined` of the profile. Constraint of the Workbench change: the input gains `workspace.confine`. A consumer can add the confinement with it and can never remove it. `TOOL_CATALOG` gains `bash` with an empty location list. The sandbox, not the confinement, confines `bash`.
19. **L3-D19.** A child process gets only the names of `input.childEnvironment`, less the names that `childEnvironment` removes, plus the pi `PATH`. This rule holds today. Constraint: L3-U11 guards it as a regression rule; the runtime process and pi do not read the input.
20. **L3-D20.** The Project Service opens `env@1` through the contract with a `memory` session. Its `end` callback calls `endAfterTurn`, which keeps the end of today after the tool batch of each of the five cases that call `end()`. Reason: `finishTurn` is the exported pi mechanism that gives this end with no abort. Constraint: no consumer patches `finishTurn`; only the contract wraps it. Each `send` clears the flag at its start.
21. **L3-D21.** At the rebase of the Workbench branch, the runtime `bash` is the one `bash` of every consumer, and the input gains `bashSandbox`. The Workbench and the worker are its readers. Constraint: the sandbox of the branch keeps its strength. A confined session of a profile that declares `bash` with no `bashSandbox` makes the open throw `agent.sandbox_missing`. The rebase gives the scope of the worker on the V3 worker port.
22. **L3-D22.** Every contract session holds the pinned layers. `send(text, { work })` scans `text` and `work` and then sets the work pin; `null` clears it. A finding ends the `send` with `refused`, and the pin does not change. `run agent` passes its message as `work`. Reason: a pi compaction replaces the first user message with a model summary. Constraint: `pinnedLayersHook` adds the work pin to each agent-loop request at the event `context`. `pinInference` adds the system prompt pin and the work pin to each stream call that lacks them, the compaction summary request included. Neither mechanism writes the session file. No consumer sets the system prompt pin. Interim until LA7: `send` redacts `work` and sets the work pin.
23. **L3-D23.** The session record has two kinds now: `new_file` and `memory`. L6 adds `directory`. Constraint: `new_file` uses `SessionManager.open` with the explicit path and the workspace as `cwd`, and the contract asserts that no entry exists at the path. The Workbench branch adds `resume` at its rebase. A `resume` skips `git_clean`, scans the stored entries with `findSecret` before pi gets them, and emits them as events.
24. **L3-D24.** The contract never clamps the reasoning effort. An unsupported level throws `agent.level_unsupported` at the open. Constraint: the consumer checks the level first, as `run agent` does ([L2 Model selection](L2-agent-cli.md#model-selection), rule 6).
25. **L3-D25.** Each failure of the open that is no refusal throws `AgentOpenError` with one of the codes `agent.tool_undeclared`, `agent.level_unsupported` and `agent.open_failed`. An abort during the open gives `agent.open_failed` with the message `aborted`. An extension that fails to load gives `agent.open_failed`. Constraint: the contract scans the message, and a finding gives `FAILURE_REASON_BLOCKED`; a failed open leaves no session file. Interim until LA7: the message passes `exitText`.
26. **L3-D26.** Until their consumers move, `openSessionRuntime` and `openSession` keep `OpenSessionInput` and `SessionRedactionInput` of today, with the state of `redaction.ts`. Constraint: `sessionParts` adds `homeRelativeCwd`, `markerRestore`, the caller hooks, `inputRedaction` and `assistantRedaction`, no `secretGuard`, and no guard that a caller adds. `countTurns`, `modelOutput`, `take` and `takeTimeout` stay until L6. LB2 PR 4 deletes `modelOutput`, the only part that the worker alone reads. LB5 deletes `openSessionRuntime`. The Workbench rebase deletes the rest.
27. **L3-D27.** The L3 contract has no `observe` input, no event, no `appendCustom`, no `extensions` input, no `RunBudget.turns`, no session kind `directory` and no `TurnEnd.complete`. Reason: no L3 consumer reads them. Constraint: L6 adds them with the worker as first reader. `appendCustom` scans `customType`, and each key and each string of a JSON copy of `data`, with `findSecret`. It refuses the entry on a finding, a failed scan or a failed copy, before pi writes the entry.
28. **L3-D28. Applied to L1.** AC18, AC19, U6, U13 and the entry "Boundary rule 8" now state the pi behavior. An undeclared `consumerTools` name makes the open throw `agent.tool_undeclared`. An undeclared extension tool, or a model call of an undeclared name, gets `Tool <name> not found`. U6 is a unit test of the handler.
29. **L3-D29. Applied to L1.** The mapping row of `env@1` and E6 note that the rebase of `feature/workbench-v2` renames `env@1` to `pe@1`. The rename lands with the rebase.
30. **L3-D30. Applied to L1.** [Session file](L1-model.md#session-file) holds the block of a known secret in a tool input, in every tool, with the matcher `secretMatcher`. The rules table records that AH-Q3 keeps its strength.
31. **L3-D31. Applied to L1.** [Session file](L1-model.md#session-file) and [Secret guard](L1-model.md#secret-guard), rule 9, hold the interim. Both open paths of today keep the redaction of LLM output until their consumers move. On the contract path, the worker reads an entry of the full-entry read from the pi session file.
32. **L3-D32. Applied to L1.** L1-D9 holds the constraint of the Workbench change: a consumer can add the confinement and can never remove it. The confinement does not confine `bash`; the sandbox confines it.
33. **L3-D33. Applied to L1.** Statelessness check 4 and the boundary row "Consumer records" hold the session kind `memory` of the Project Service now. They hold the kind `resume` with the Workbench change.
34. **L3-D34. Applied to L1.** The L1 handoff to L3 on the start preconditions records the ruling: a resume skips `git_clean`, with the Workbench change.
35. **L3-D35. Applied to L1.** The tool inventory row of `agentPort` states that `agent-contract.ts` is the agent part, and that the rest of `agent-port.ts` becomes the worker port `agent.open`.
36. **L3-D36. Applied to L2.** A failed open gives `cli.run.agent.open_failed` with the `reason` row, class `terminal`, exit `1` and no result. A signal during the open keeps the rule of L2 Shutdown, rule 5: exit `2` and no result.
37. **L3-D37.** At the Workbench change, the runtime `bash` of the Workbench kills the process group at the end of each command, as for every other consumer, with the 600 s command limit (Ulrich, 2026-11-22). Constraint: no process of a Workbench command outlives that command.
38. **L3-D38.** A Workbench `swe@1` session passes the coding preconditions (Ulrich, 2026-11-22). Constraint: the Workbench branch owns the directory rule of that session, and [HANDOFF.md](../HANDOFF.md#workbench-service), Workbench Service, records it.
39. **L3-D39.** A new engine lint rule `kanthord/no-inline-object-type` refuses four forms:
    - an object type literal in a union member (`TSUnionType > TSTypeLiteral`);
    - an object type literal as a property type (`TSPropertySignature > TSTypeAnnotation > TSTypeLiteral`);
    - a string literal type as a property type (`TSPropertySignature > TSTypeAnnotation > TSLiteralType[literal.value=type(string)]`);
    - a string literal type in a union that is a property type (`TSPropertySignature > TSTypeAnnotation > TSUnionType > TSLiteralType[literal.value=type(string)]`).

    A kind of the const-object style has the type `typeof X.Y`, and no selector matches it. The rule applies to these files:
    - each file that the V3 work adds;
    - each file where a V3 step adds or edits a declaration;
    - each file that receives a moved declaration.

    Other files keep their sites: a file that a declaration only leaves, a file that only changes an import path, and a file that moves with no other change. Test files stay outside the rule, as for `kanthord/no-inline-param-type` (`eslint.config.js:1103-1110`). Constraint: the rule adds no entry to `eslint-suppressions.json`. Each type of this page uses named interfaces and a const object for each kind. Each build step of [LA](LA-agent-build.md) lists its files. The other sites of today go to [HANDOFF.md](../HANDOFF.md#architecture), Architecture.

40. **L3-D40.** The contract fixes the input type, the output type and the invariants of [Output](#output). It does not fix the model text, the tool calls or the end that a run reaches. Constraint: an acceptance check asserts an exact model-dependent value only through the LLM stub.
41. **L3-D41.** The Agent V2 and Worker V3 work merges into `main` first, and `feature/workbench-v2` rebases onto it after this round (Ulrich, 2026-11-22). The Workbench of `main` keeps `openSession` with the interim redaction until that rebase, and the rebase moves it to the secret guard. Constraint: each branch-only item lies in [Constraints on the Workbench branch at rebase](#constraints-on-the-workbench-branch-at-rebase), and the rest of this page describes `main`.
42. **L3-D42. Applied to L1.** L1 states the merge order of [L3-D41](#decisions), and the Workbench change owns AC19 on the branch after the rebase.
43. **L3-D43. Applied to L1.** L1 gives the three texts of the contract output to L3 and each event to L6. The agent CLI composes the system prompt with the composition function of the agent runtime.
44. **L3-D44. Applied to L2.** `run agent` composes the system prompt with `profilePrompt` and `composeSystemPrompt` of the agent runtime before the open.
45. **L3-D45. Applied to L1.** `prompt-render.ts` stays in the server part, and its `finalPrompt` calls the composition function of the agent runtime.
46. **L3-D46. Applied to PR 718, B1 and S1.** `cleanupCtx` in `agent-contract.ts` uses the `background` context as parent, with a deadline of `RUNTIME_SETUP_DEADLINE_MS` (30 s). Constraint: `close()` waits for `abort()` and then calls `runtime.dispose()`, also after the wall end and after the stop signal; after 30 s it calls `session.dispose()` and returns. `close()` stores the cleanup context in `activeCleanup` before the await and clears it after. `forceStop()` with `closed` true cancels `activeCleanup` and settles any pending send via `forceResolve`, so a forced stop ends a close in progress.
47. **L3-D47. Applied to PR 718, S3.** The rotate warning does not scan `errorMessage` ([Rotate warning](#rotate-warning)). Constraint: `secretGuard` scans `errorMessage` with `findSecret` and replaces a finding with `FAILURE_REASON_BLOCKED`. So the entry holds no known secret, and the run gives no rotate warning for it. Interim until LA7: `inputRedaction` runs before `outputFinding` and redacts `errorMessage`.
48. **L3-D48. Applied to PR 718, S6.** `forceStop` gives the end `budget_end` with the reached limit when a limit came before the forced stop; else it gives `stopped`. Constraint: an extension error or a thrown `session.prompt` gives the end `failed` with the failure `internal` and `budgetReached` `null`, also when the run reaches a limit in that turn.
49. **L3-D49. Applied to PR 718, S7.** `UsdTracker.check` compares the list price sum and the limit as integers of micro-dollars (`Math.round(x * 1e6)`). Constraint: the sum stays a float and the check rounds it only for the comparison; `0.70 + 0.10` reaches a limit of `0.80`; a sum from half a micro-dollar below the limit reaches the limit.

50. **L3-D50.** The contract path runs each `bash` command under `sandbox-exec` on macOS and `bwrap` on Linux, through a sandboxed `ShellConfig` of `ToolProcesses` ([Tool sandbox](#tool-sandbox)). Constraint: `agentPort` keeps the `ShellConfig` of pi until L6; the program has a fixed absolute path; the profile and the arguments hold each place as a real path; the rename of an ancestor stays denied; on macOS, a child gets no task port of a process outside its sandbox.
51. **L3-D51.** `AgentInput` gains `toolSandbox` with `credentialPlaces` and `addedPlaces`. The runtime adds its own credential places, and none of them holds a workspace of a consumer. Constraint: a consumer can only add places; each consumer gives its data and state places that hold no workspace of its session; the Workbench rebase keeps the strength of `bashSandbox` and of the tool sandbox under one mechanism ([L3-D55](#decisions)).
52. **L3-D52.** Each profile declares the precondition `tool_sandbox`, and it runs the steps of [Start probe](#start-probe). Constraint: it is the last precondition; the program and the probe steps run only for a profile that declares `bash`; it sends no provider request; a refusal names one of three fixed reasons and no path.
53. **L3-D53.** The place guard `deniedPlaces` blocks each file tool call whose path reaches a denied place, for every profile ([Place guard](#place-guard)). Constraint: it comes after the confinement in the guard order; it shares the path resolution of the confinement; a path reaches a place by file identity or by its real path as text, and the text rule keeps an absent place and a place that a rename replaced; `TOOL_CATALOG` holds `bash` with no location.
54. **L3-D54.** The runtime `bash` runs with the execution mode `sequential`. Constraint: a batch with a `bash` call runs one call at a time; the rule keeps the place guard from a link that a parallel command changes.

55. **L3-D55.** KanthorD has one sandbox mechanism: the tool sandbox of `main` (Ulrich, 2026-11-29). Constraint: the Workbench and the worker move onto it at the rebase and drop `@anthropic-ai/sandbox-runtime`; the tool sandbox grows each rule of `bashSandbox` that the rebase needs, at the strength of the branch; the rebase belongs to the Workbench owner.

56. **L3-D56.** On Linux, the tool sandbox passes the `bwrap` arguments on file descriptor 3 (`--args 3`). Constraint: the command line of `bwrap` holds no place; `ShellConfig.descriptorArgs` carries the arguments; the start probe uses the same descriptor; the macOS form keeps the profile on the command line.

57. **L3-D57.** `secretGuard` of `src/agent/hooks/secret-guard.ts` is the one extension of the secret guard on the contract path ([Guard extension](#guard-extension)). It is the last extension of the session. LA7 builds it after LA6. Constraint: each handler fails closed with `scan_failed`; an error of any extension at the load fails the open with `agent.open_failed`; `secretGuard` and `assistantRedaction` are never in one session.

58. **L3-D58.** The contract scans these texts with `findSecret` ([Texts of the consumer](#texts-of-the-consumer)): the system prompt at the open, the `text` and the `work` of each `send`, `RunFailure.reason` and the `AgentOpenError` message. A system prompt with a finding refuses the open with the precondition `secret_free_text`, before the other start preconditions. A message with a finding ends the `send` with the end `refused` and `TurnEnd.refusal`. Constraint: the model gets no request, no turn counts and the session stays open; the reason names the text and the rule, never the value; a throw of the scan counts as a finding with the rule `scan_failed`.

59. **L3-D59.** `AgentRun` has no `redactionSummary()` from LA7. Reason: no reader decides on the counts. Constraint: the log line `REDACTION_LOG_MESSAGE` of the Project Service leaves with it; the open paths of today keep `redactionSummary(counts)` until their consumers move.

## Open questions for Ulrich

None.
