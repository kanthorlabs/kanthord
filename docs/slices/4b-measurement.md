# Slice 4b: measurement

Status: planning, in issue #153. Ruled so far by the human on 2026-12-14, in a walk of one decision at a time: E49 as R51, E50 as R52, E51 as R53, E46 as R54, E47 as R55, R56 on the order of the planning and of the build, and E48 as R57. E52, E53 and E54 are two-way, and the agent decided them at level 3. E55 as R58 and E56 as R59. No decision is open. Not built. Read against `main` at `7ef6f73`. The human approved the ranges on 2026-12-14: E46 to E65, T130 to T139, R51 to R70 and F130 to F139.

`4-evaluation.md` holds the rulings of slice 4 that this plan names: R1 to R46, and R51 on of this plan. A ruling of slice 3 is named as "R25 of slice 3".

## Result

Each execution that the worker ends holds a measurement, computed by code from the event lines of its agent: the tokens, the cost and the turns of the model, and the tool calls. An execution with a limit of cost stops at the limit, closes with `error.execution.limit.cost`, and its task becomes `blocked`. A limit of cost for a model with no price is refused before any request.

Each new part has an E2E test with the fake model provider first: a script with a known usage and a known number of tool calls gives a measurement with exactly these numbers.

## Why

- R40 left the place and the columns of the numbers of a measurement to this plan.
- R3 rules a limit of cost, and R4 rules that it needs a price. Layer 4b builds both, and R28 sets no limit for a model until the evaluation is ready.
- The report of layer 4d compares two evaluations by these numbers.

## Read from the code on 2026-12-14

At `7ef6f73`, with pi 1.8.0.

- **The worker writes each event line of its agent into `event.jsonl`** in the directory of its execution, under the client directory (`client/src/worker/coder.ts`). It reads only `agent_settled` from the stream, by `settleWatchOf` (`client/src/worker/settle.ts`).
- **The contract already reads the usage of a turn:** `EventUsage` and `TurnEndLine` of `contracts/src/v1/output.ts` hold `input`, `output`, `cacheRead`, `cacheWrite`, `totalTokens` and `cost.total`. `ToolExecutionEndLine` holds `toolName`, `isError` and an optional `durationMs`.
- **The execution record has no number of a measurement.** It holds `started_at`, `heartbeat_at`, `ended_at`, `evidence` and `error` (`contracts/src/v1/execution.ts`). `CloseInput` takes `executionId` and an optional `error`.
- **pi has `AgentSession.getSessionStats()`,** with the counts of the messages and the tool calls, the tokens and the cost of the session (`dist/core/agent-session.d.ts`). It runs in the session entry, inside the container.
- **The session file of pi holds usage in more places than a message of the agent:** a `usage` entry, for example `cache_warm`, and the `usage` of a `compaction` and of a `branch_summary` entry (`docs/session-format.md` of pi). Compaction is off today (`agent/src/prompt.ts`).
- **A command of the agent can add or break an event line** (R74 of slice 2), and can write the session file (R98 of slice 3).

## Decisions

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| E46 | Where the numbers of a measurement go, and their columns (R40). | **Ruled as R54, with nested groups, in the form that the human asked for.** The first recommendation was optional columns of the execution record, one for each number. The human proposed one column `stats_llm_usage` with the numbers as JSON: the singular-name check refuses `stats`, and tool calls are no usage of the model. Then `metric_llm` and `metric_tool`, one column for each group. The human asked for one column with groups inside it, so that later numbers of time do not mix with the numbers of the model. Refused: flat keys with a prefix inside one column, whose groups exist by name only. | One-way: a stored data format. Level 2. |
| E47 | The source of the numbers. | **Ruled as R55, as recommended: the event lines only.** The worker reads them while they stream, so the limit of cost and the measurement come from one source and never disagree. Refused: the session file for the measurement and the event lines for the limit, which reads two formats of pi; `getSessionStats()` printed at the end, which is no help for a limit and has no failed and no refused call. | One-way: the format of pi that the code reads. |
| E48 | What counts as a turn, a tool call, a failed call and a refused call. | **Ruled as R57, as recommended.** See "What each number counts". | One-way: the meaning of a stored number. |
| E49 | Where the limit of cost is set. | **Ruled as R51, as recommended:** an optional key of `client.json`, set for no model until the evaluation is ready (R28). Its name and its form are ruled with the contract changes. | One-way: a field of a public configuration file. Level 2. |
| E50 | What happens at the limit of cost (R3). | **Ruled as R52, as recommended:** the stop path of the limit of time, and the execution closes with `error.execution.limit.cost` and the detail `{limit, cost}`. The task becomes `blocked`. | One-way: a stored error code. |
| E51 | A limit of cost for a model with no price (R4). | **Ruled as R53, as recommended:** the session entry reads the price of the model from the list of pi when a limit is given, and refuses a price of 0 with exit 65 and no request, as R32 refuses a thinking level. Its error code is ruled with the contract changes. | One-way: an error code. |
| E52 | Who computes the measurement. | **Decided by the agent, level 3:** the worker, which adds up the event lines while they stream, in the watch of `settle.ts`, and writes the sums at `close`. No command of its own. | Two-way: an internal of the client. |
| E53 | The duration, the place of an execution among the executions of its task, the outcome and the limit. | **Decided by the agent, level 3:** derived by the reader from the records that hold them already: `started_at` and `ended_at`, the order of the executions of the task, the outcome, and the code of `## Error`. No new key. A group `time` can add a number that no record holds. | Two-way: a key added later breaks no reader. |
| E54 | An event line that breaks its schema. | **Decided by the agent, level 3:** skipped, and not counted. A command of the agent can add or break a line (R74 of slice 2), and the worker already writes each line to `event.jsonl` as it is. | Two-way: an internal of the client. |
| E55 | The name and the form of the limit of cost (R51). | **Ruled as R58, as recommended:** `llm.cost_limit_usd`, optional, a number above 0, in USD. `agent run` gains no option. | One-way: a field of a public configuration file. Level 2. |
| E56 | The error code of R53. | **Ruled as R59, as recommended:** `error.agent.model.unpriced`, with `{model}`, exit 65, and no request. | One-way: a stored error code. Level 2. |

## The measurement (R54)

```yaml
measurement:
  llm:
    input: 120345
    output: 8812
    cache_read: 950210
    cache_write: 40112
    cost: 1.2483
    turn: 37
  tool:
    call: 52
    failed: 4
    refused: 0
```

- **One optional column, `measurement`, of the execution record,** with optional groups. Each group is a closed map, there whole or not at all.
- **This layer writes two groups:** `llm`, the numbers of the model, and `tool`, the tool calls. A later group, `time` for example, is one more optional key, and it changes no other group.
- **`execution.close` writes it,** so `CloseInput` gains an optional `measurement`. A judged execution has none: the judge does not read the event lines.
- **A count is a whole number from 0. `cost` is a number from 0, in USD,** as pi reports it from its own list of prices (T11 of `4-evaluation.md`).
- **In the database,** the column is one JSON column (plan ruling 31).
- **Each example of `contracts/example/`** that ends an execution of the worker shows it, in the contract commit.

## What each number counts (R57)

Each number covers each round and each send-back of one execution.

| Key | Counts | Line |
| --- | ------ | ---- |
| `llm.turn` | One answer of the model, an aborted one included | `turn_end` |
| `llm.input`, `llm.output`, `llm.cache_read`, `llm.cache_write` | The sum of `usage` over each turn | `turn_end.message.usage` |
| `llm.cost` | The sum of `usage.cost.total` | `turn_end.message.usage` |
| `tool.call` | Each tool call that ended | `tool_execution_end` |
| `tool.failed` | A call with `isError: true`, a refused call included | `tool_execution_end` |
| `tool.refused` | A call that the secret guard ended with `error.secret.read.refused` | `tool_execution_end` |

- **`refused` is at most `failed`, which is at most `call`.** `validate` checks it.
- **`error.secret.scan.failed` counts as failed, and not as refused:** the guard could not decide, so nothing was refused for a secret.
- **A call with a start and no end is not counted,** for example at a stop in the middle of a call.
- **Not verified yet:** how a refused read shows in `tool_execution_end`. T130 reads it, and a code that the line does not hold goes back to the human.

## Trials

| # | Trial | Needs |
| - | ----- | ----- |
| T130 | The fake model provider with a known usage over two turns and three tool calls, one that fails and one that the secret guard refuses. The sums of the event lines, of the session file and of `getSessionStats()`. A gap between them goes back to the human (R55). | Nothing |
| T131 | Whether the cost of a call of the global `models` of a `codemode` script reaches a `turn_end` (R58 of slice 2). | Nothing |
| T132 | The usage that a turn stopped in the middle leaves in the event lines and in the session file. | Nothing |
| T133 | The event file and the session file of the real run of R42: each key of R54 is there, and the cost is not 0. | The build of layer 4a (R56) |
| T134 | The price of each model of R7 and R14 in the list of pi 1.8.0, and of a free model of OpenRouter, with no network (R53). | Nothing |

## Steps

Of the planning, before any code:

1. The human rules the ranges and each decision. In progress.
2. Open the issue and the branch `docs/#153-plan-layer-4b` in a worktree under `.dev/`. Done.
3. Run the DbC check and T130, T131, T132 and T134.
4. Change this plan by what the DbC check and the trials showed. A finding or a result that breaks a ruling goes back to the human.
5. Record each ruling in `4-evaluation.md`, with each sentence of an earlier ruling that it changes.
6. Open the pull request of the plan.

Of the build, in its own issue, after layer 4a is built (rule 9, R56):

0. Run T133 on the real run of layer 4a. A result that breaks a ruling goes back to the human.
1. The tests. They fail.
2. The contract commit.
3. The build.
