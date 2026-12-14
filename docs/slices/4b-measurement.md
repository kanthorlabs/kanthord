# Slice 4b: measurement

Status: planning, in issue #153. Ruled so far by the human on 2026-12-14, in a walk of one decision at a time: E49 as R51, E50 as R52, E51 as R53, E46 as R54, E47 as R55, R56 on the order of the planning and of the build, and E48 as R57. E52, E53 and E54 are two-way, and the agent decided them at level 3. E55 as R58, E56 as R59 and E57 as R60, E58 as R61, and E59 as a confirmation of R57. E60 as R62 and E61 as R63. No decision is open. Not built. Read against `main` at `7ef6f73`. The human approved the ranges on 2026-12-14: E46 to E65, T130 to T139, R51 to R70 and F130 to F139.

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
| E52 | Who computes the measurement. | **Decided by the agent, level 3, changed on 2026-12-14 at the request of the human:** the worker reads `event.jsonl` of the execution once, after the agent ended and the file is closed, adds up its lines, and gives the sums to `close`. No sum of the measurement is held in memory. The limit of cost keeps its running cost in memory while the agent runs, and both read a line with the one function. A client that starts again and closes what it left (R73 of slice 3) computes the measurement of such an execution from its file (R60). The first form added up the lines while they streamed and kept the sums in memory, so a client that died lost them. T135 to T137 measured the size and the read time. | Two-way: an internal of the client. |
| E53 | The duration, the place of an execution among the executions of its task, the outcome and the limit. | **Decided by the agent, level 3:** derived by the reader from the records that hold them already: `started_at` and `ended_at`, the order of the executions of the task, the outcome, and the code of `## Error`. No new key. A group `time` can add a number that no record holds. | Two-way: a key added later breaks no reader. |
| E54 | An event line that breaks its schema. | **Decided by the agent, level 3:** skipped, and not counted. A command of the agent can add or break a line (R74 of slice 2), and the worker already writes each line to `event.jsonl` as it is. | Two-way: an internal of the client. |
| E55 | The name and the form of the limit of cost (R51). | **Ruled as R58, as recommended:** `llm.cost_limit_usd`, optional, a number above 0, in USD. `agent run` gains no option. | One-way: a field of a public configuration file. Level 2. |
| E56 | The error code of R53. | **Ruled as R59, as recommended:** `error.agent.model.unpriced`, with `{model}`, exit 65, and no request. | One-way: a stored error code. Level 2. |
| E57 | The measurement of an execution that a client left when it died. | **Ruled as R60, as recommended:** a client that starts again reads the `event.jsonl` of each execution that it left, and writes its measurement in the close of `endLeft`. The human: a cleanup, as the move to `blocked` is. | One-way: what a stored record holds. |
| E58 | How a refused call is known (R57, T130). The code is in the text of the result only. | **Ruled as R61, in the form that the human asked for:** a call with `isError: true` is refused when its tool is `read` and its first text starts with `error.secret.read.refused `, else failed. A refused call is no failed call. The human keeps the refusal in the hook `tool_call`: a refusal in `tool_result` broke the guard. Refused: a code in `details`, which pi 1.8.0 does not let a blocked call hold; any text that starts with `error.`, which mixes a refusal and an error of a scan; the code with no tool, which a command can print. | One-way: the meaning of a stored number. |
| E59 | The `turn_end` that pi adds after a stop, with `stopReason: aborted` and a usage of 0 (T132). | **Ruled by the human: it counts as a turn,** as R57 says. The recommendation was to skip it. Tokens and cost do not change. | One-way: the meaning of a stored number. |
| E60 | The usage that pi puts on the result of a tool (T131): a call of the global `models` of a `codemode` script. | **Ruled as R62, as recommended:** `result.usage` of each `tool_execution_end` adds to the tokens and the cost of `llm`, and not to `llm.turn`. The limit of cost counts it too. | One-way: the meaning of a stored number. |
| E61 | What a model with no price is (R53, T134). | **Ruled as R63, as recommended:** its price of `input` and its price of `output` are both 0. A price of 0 for the cache alone does not count. | One-way: the condition of an error code. |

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
- **`execution.close` writes it,** so `CloseInput` gains an optional `measurement`. A judged execution has none: the judge does not read the event lines. One exception: a client that starts again writes the measurement of each execution that it left, in the close of `endLeft` (R60).
- **A count is a whole number from 0. `cost` is a number from 0, in USD,** as pi reports it from its own list of prices (T11 of `4-evaluation.md`).
- **In the database,** the column is one JSON column (plan ruling 31).
- **Each example of `contracts/example/`** that ends an execution of the worker shows it, in the contract commit.

## What each number counts (R57, R61, R62)

Each number covers each round and each send-back of one execution.

| Key | Counts | Line |
| --- | ------ | ---- |
| `llm.turn` | One answer of the model, an aborted one included | `turn_end` |
| `llm.input`, `llm.output`, `llm.cache_read`, `llm.cache_write` | The sum of `usage` over each turn and each tool result that holds one (R62) | `turn_end.message.usage`, `tool_execution_end.result.usage` |
| `llm.cost` | The sum of `usage.cost.total`, from the same places (R62) | `turn_end.message.usage`, `tool_execution_end.result.usage` |
| `tool.call` | Each tool call that ended | `tool_execution_end` |
| `tool.refused` | A call with `isError: true`, of the tool `read`, whose first text starts with `error.secret.read.refused ` (R61) | `tool_execution_end` |
| `tool.failed` | Each other call with `isError: true` (R61) | `tool_execution_end` |

```
isError: false                                   call +1
isError: true, tool read, first text starts
           with "error.secret.read.refused "      call +1, refused +1
isError: true, any other                          call +1, failed +1
```

- **`failed` plus `refused` is at most `call`.** `validate` checks it.
- **`error.secret.scan.failed` counts as failed:** the guard could not decide, so nothing was refused for a secret.
- **The tool `read` is in the rule** because the guard blocks that tool only, in the hook `tool_call` (`guardRead`). A command that prints the code and fails counts as failed.
- **A failed call is no mistake of the agent:** a command that exits with a code other than 0 counts, a run of tests that fail on purpose included.
- **A call with a start and no end is not counted,** for example at a stop in the middle of a call. T132 shows that pi still ends a call that a stop broke, as failed.
- **T130 read how a refused read shows in `tool_execution_end`:** the code is in the text only, and E58 went back to the human.

## Reading `event.jsonl` (E52, R60)

- **A stream, line by line.** The worker reads the file with `readline` on `createReadStream`, and holds one line at a time. It never loads the whole file into memory: T136 shows that one command that prints for an hour can add hundreds of MB to the file, and T137 reads 120 MB this way in 132 ms.
- **Only a valid JSON line counts.** An empty line, a line that `JSON.parse` refuses, and a line that breaks the schema of its type (`TurnEndLine`, `ToolExecutionEndLine`) are skipped and not counted. So the last line that a dead worker cut in half, and a line that a command of the agent broke (R74 of slice 2), change no number (E54).
- **A line is parsed only when it can count:** a line that holds neither `turn_end` nor `tool_execution_end` is skipped before `JSON.parse`, and the type is read from the parsed value, never from the text.
- **One function reads a line,** for the measurement at the close, for the close of `endLeft` (R60), and for the running cost of the limit (R52), so the three never disagree.
- **The file is read after it is closed:** at the close, after the worker ended the stream of the events; in `endLeft`, after the client that wrote it died.

## Trials

| # | Trial | Needs |
| - | ----- | ----- |
| T130 | **Ran on 2026-12-14** (`t130-sum.ts`), with `agent run`, the fake model provider and pi 1.8.0: two `bash` calls in one turn (one exits with 3), a `read` of a file with a GitHub token, a `cat` of the same file, and a last answer. **The sums of the event lines and of the session file are the same:** 4 turns, 1,000 input and 100 output tokens, a cost of 0.0045. Tool calls 4, failed 2. **The refused `read` is a `tool_execution_end` with `isError: true`, `details: {}`, and the text `error.secret.read.refused {…}` at the start of its first content block:** the code is in the text only, so a command that prints that text and fails would count as refused. The `cat` gave the token redacted, with `isError: false`. `getSessionStats()` was not tried. First form of the trial: the fake model provider with a known usage over two turns and three tool calls, one that fails and one that the secret guard refuses. The sums of the event lines, of the session file and of `getSessionStats()`. A gap between them goes back to the human (R55). | Nothing |
| T131 | **Read on 2026-12-14** from pi 1.8.0, and not run: `anthropic` has no decision model and no image model (R58 of slice 2), so the fake model provider cannot give such a call. **The usage of a call of the global `models` of a `codemode` script does not reach a `turn_end`.** pi puts it on the result of the tool: `result.usage` of `tool_execution_end`, and `usage` of the message `toolResult` (`pi-agent-core/dist/agent-loop.js`). `getSessionStats()` adds the usage of each assistant message, of each `toolResult`, of each entry `usage`, and of each entry `compaction` and `branch_summary`. So R57 misses the cost of such a call: E60 goes back to the human (R55). | Nothing |
| T132 | **Ran on 2026-12-14** (`t130-sum.ts`). A `SIGTERM` to `agent run` during a `bash` call of 60 seconds. **The usage of the turn that asked for the call is there,** in its `turn_end` and in the session file. The stopped call is a `tool_execution_end` with `isError: true` and `error.secret.scan.failed` in `details`, so it counts as failed. **pi then adds a second `turn_end` with `stopReason: aborted`, a usage of 0 and no content,** and the fake model provider got no request for it. By R57 it counts as a turn, and the human confirmed it (E59). | Nothing |
| T133 | The event file and the session file of the real run of R42: each key of R54 is there, and the cost is not 0. | The build of layer 4a (R56) |
| T135 | **Ran on 2026-12-14** (`t135-event-size.mjs`). An estimate of the size of `event.jsonl` from the 30 session files of pi 1.10.0 of this checkout, real executions of Opus 5.5 of the harness: a session file has a median of 0.3 MB and at most 1.4 MB, for a median of 42 turns and at most 249. The estimate of `event.jsonl`, from the measure of T136: a median of 1.2 MB to 7.4 MB, and at most 6.2 MB to 124 MB. The low end counts each command as one update, the high end counts a command that prints during its whole duration. The spread is the commands that run long: 164 of 1,434 calls of `bash` ran over 30 seconds, and one ran 3,600 seconds. | Nothing |
| T136 | **Ran on 2026-12-14** (`t136-bash-update.ts`), with `agent run`, the fake model provider and pi 1.8.0. A command that prints one line every 0.1 second for 30 seconds, 21 KB in total, gave 301 lines `tool_execution_update`, 3.25 MB: each one holds the whole output so far, at most every 100 ms (`BASH_UPDATE_THROTTLE_MS`), cut to the last 50 KB. So a command that prints all along costs up to about 500 KB of the file each second. `seq 1 200000`, 1.2 MB of output in under a second, gave 3 updates and 43 KB, and a quiet command of 20 seconds 2 updates. **The `tool_execution_end` of `seq` held 1.2 MB:** `structuredContent.output` holds the whole output, where `content` is cut to 50 KB. The whole file was 4.8 MB for 4 turns. | Nothing |
| T137 | **Ran on 2026-12-14** (`t137-read-time.mjs`). The lines of T136 repeated to 120 MB, read with `readline` on a stream, and only the lines that hold `turn_end` or `tool_execution_end` parsed: 132 ms on macOS, under the 1 second of R110. The sum of `cost.total` gave `0.9008999999999985`, so the stored cost is rounded. | Nothing |
| T134 | **Ran on 2026-12-14** (`t134-price.ts`), with `ModelRuntime` of pi 1.8.0 and no network, in USD for a million tokens. `anthropic/claude-opus-5-5`: input 4, output 20, cache read 0.2, cache write 5. `anthropic/claude-sonnet-5-5`: 2, 10, 0.1, 2.5. `anthropic/claude-sonnet-4-6`, the model of the E2E tests: 3, 15, 0.3, 3.75. `openrouter/deepseek/deepseek-v4-flash`: 0.09, 0.18, 0.018, and **a cache write of 0**. `openrouter/openai/gpt-6-luna`: 0.1, 0.5, 0.01, 0.125, and a second tier above 272,000 input tokens. `vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free`: each price 0. 128 of 1,666 models have each price 0. So a model can have one price of 0 and still be priced: E61 goes back to the human (R53). The prices of Opus 5.5 give the cost that pi 1.10.0 wrote for the first turn of the real session of T135, 0.0062. | Nothing |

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
