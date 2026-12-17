# Slice 4b: measurement

Status: planned, in issue #153. Ruled by the human on 2026-12-14, in a walk of one decision at a time, as R51 to R67: E49 as R51, E50 as R52, E51 as R53, E46 as R54, E47 as R55, R56 on the order of the planning and of the build, E48 as R57, E55 as R58, E56 as R59, E57 as R60, E58 as R61, E60 as R62, E61 as R63, E62 as R64, and the fix of F130 as R65. E59 confirmed R57. E52, E53 and E54 are two-way, and the agent decided them at level 3. In the review of pull request #155, on 2026-12-15: E63 as R66 and E64 as R67. No decision is open. Built in issue #196, after layer 4a (R56) and after the slice of R117 and R118 (#194), which the human ruled first on 2026-12-17. In the review of pull request #195, on 2026-12-17, the human ruled R68: the usage of a compaction is `result.usage` of a `compaction_end` line, and not an `entry_appended` line. Read against `main` at `7ef6f73`. The human approved the ranges on 2026-12-14: E46 to E65, T130 to T139, R51 to R70 and F130 to F139. In the plan of layer 4e, on 2026-12-16, in issue #186: R118 and R124 add two rules to this plan, each marked with its ruling, and the build of this layer builds both: see "The measurement", "The contract changes" and tests 6 and 7.

`4-evaluation.md` holds the rulings of slice 4 that this plan names: R1 to R46, and R51 on of this plan. A ruling of slice 3 is named as "R25 of slice 3".

## Result

Each execution that the worker ends holds a measurement, computed by code from the event lines of its agent: the tokens, the cost and the turns of the model, and the tool calls. An execution with a limit of cost stops at the limit, closes with `error.execution.limit.cost`, and its task becomes `blocked`. A limit of cost for a model with no price is refused before any request.

Each new part has an E2E test with the fake model provider first: a script with a known usage and a known number of tool calls gives a measurement with exactly these numbers.

## Why

- R40 left the place and the columns of the numbers of a measurement to this plan.
- R3 rules a limit of cost, and R4 rules that it needs a price. Layer 4b builds both, and R28 sets no limit for a model until the evaluation is ready.
- The report of layer 4e compares two evaluations by these numbers.

## Read from the code on 2026-12-14

At `7ef6f73`, with pi 1.8.0.

- **The worker writes each event line of its agent into `event.jsonl`** in the directory of its execution, under the client directory (`client/src/worker/coder.ts`). It reads only `agent_settled` from the stream, by `settleWatchOf` (`client/src/worker/settle.ts`).
- **The contract already reads the usage of a turn:** `EventUsage` and `TurnEndLine` of `contracts/src/v1/output.ts` hold `input`, `output`, `cacheRead`, `cacheWrite`, `totalTokens` and `cost.total`. `ToolExecutionEndLine` holds `toolName`, `isError` and an optional `durationMs`.
- **The execution record has no number of a measurement.** It holds `started_at`, `heartbeat_at`, `ended_at`, `evidence` and `error` (`contracts/src/v1/execution.ts`). `CloseInput` takes `executionId` and an optional `error`.
- **pi has `AgentSession.getSessionStats()`,** with the counts of the messages and the tool calls, the tokens and the cost of the session (`dist/core/agent-session.d.ts`). It runs in the session entry, inside the container.
- **The session file of pi holds usage in more places than a message of the agent:** a `usage` entry, for example `cache_warm`, and the `usage` of a `compaction` and of a `branch_summary` entry (`docs/session-format.md` of pi). Compaction is off today (`agent/src/prompt.ts`). R118 of the plan of 4e turns compaction on, and adds the usage of a `compaction` entry to the measurement.
- **A command of the agent can add or break an event line** (R74 of slice 2), and can write the session file (R98 of slice 3).

## Decisions

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| E46 | Where the numbers of a measurement go, and their columns (R40). | **Ruled as R54, with nested groups, in the form that the human asked for.** The first recommendation was optional columns of the execution record, one for each number. The human proposed one column `stats_llm_usage` with the numbers as JSON: the singular-name check refuses `stats`, and tool calls are no usage of the model. Then `metric_llm` and `metric_tool`, one column for each group. The human asked for one column with groups inside it, so that later numbers of time do not mix with the numbers of the model. Refused: flat keys with a prefix inside one column, whose groups exist by name only. | One-way: a stored data format. Level 2. |
| E47 | The source of the numbers. | **Ruled as R55, as recommended: the event lines only.** The worker reads them while they stream, so the limit of cost and the measurement come from one source and never disagree. E52 changed when they are read: the measurement reads them from `event.jsonl` at the close, and only the limit of cost reads them while they stream. Refused: the session file for the measurement and the event lines for the limit, which reads two formats of pi; `getSessionStats()` printed at the end, which is no help for a limit and has no failed and no refused call. | One-way: the format of pi that the code reads. |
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
| E62 | How the cost is stored. A sum of floats gives `0.9008999999999985` (T137). | **Ruled as R64, as recommended:** `close` rounds `llm.cost` to 6 decimal places. The running cost of the limit is not rounded. | One-way: a stored data format. |
| E63 | The usage of a cache warming request of pi (T138). After 270 seconds with no request, for example during one long command, pi 1.8.0 sends the last request again with a limit of one output token, so that the prompt cache of the model provider does not end. Its usage is on no `turn_end` and on no tool result: it is an `entry_appended` line whose entry has the type `usage` and the kind `cache_warm`. `getSessionStats()` counts it (T131), and R57 and R62 do not. | **Ruled as R66, as recommended, on 2026-12-15, in the review of pull request #155: count it.** An `entry_appended` line whose entry has the type `usage` adds `entry.usage` to the tokens and the cost of `llm`, and not to `llm.turn`, as R62 does for a tool result. The limit of cost counts it too. The contract gains one line schema for it. The measurement then counts what `getSessionStats()` counts while compaction is off. R118 of the plan of 4e turns compaction on, and adds the usage of a `compaction` entry. An E2E test of it needs one command of 285 seconds. Refused: cache warming off in the settings of the session entry, which trades a request of 0.02 USD for 0.48 USD more on the next turn, for 100,000 tokens on Opus 5.5 (T138); no count, which hides a cost that the model provider bills. | One-way: the meaning of a stored number. Level 2. |
| E64 | The measurement of an execution that reaches its limit of time while its worker is alive. The judge closes it inside the heartbeat of the worker (`#heartbeatLocked` and `#judge` of `client/src/mission.ts`) with `error.execution.limit.time`, reads no event line, and the close of the worker is then refused (R70 of slice 3). So such an execution has no measurement, and R27 counts exactly these executions. Raised on 2026-12-15, in the review of pull request #155. | **Ruled as R67, as recommended:** the heartbeat answer gains `visible_at`, the deadline of the task. When a heartbeat finds the deadline less than `HEARTBEAT_GRACE_SECOND` (60) away, the worker stops its agent by the stop path of layer 3d, and closes the execution itself with `error.execution.limit.time` and its measurement. The judge closes only past the deadline, as today, so it closes only an execution whose worker is gone or stuck. A heartbeat comes at most every 20 seconds (R168 of slice 3), so the worker has at least 40 seconds for the stop of at most 10 seconds and the close. Refused: an operation that adds a measurement to an execution that the judge closed, which opens a closed record against R70 of slice 3. | One-way: when R73 of slice 3 stops an execution, the answer of a heartbeat, and what a closed record holds. Level 2. |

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
- **Added by the plan of 4e, and built with this layer (R124):** a third group, `correction`, with two counts from 0: `output`, how often the worker asked its agent to correct the output file, and `state`, how often for a change that is not committed. The worker holds both numbers today, in `SendBackCount` of `client/src/worker/pass.ts`, and gives them to the close of the execution. An execution of a worker that asks for no correction holds no such group. The coder worker writes the group at each close, with 0 too, and also when the event lines give no number: before the agent started, or when the file cannot be read.
- **Added by the plan of 4e, and built with this layer (R118):** compaction is on. An `entry_appended` line whose entry has the type `compaction` adds `entry.usage`, when the entry holds one, to `llm.input`, `output`, `cache_read`, `cache_write` and `cost`, and not to `llm.turn`. **R68 changes the line:** pi 1.8.0 writes no `entry_appended` line for a `compaction` entry, so a `compaction_end` line adds `result.usage`, when it holds one, in the same way. The limit of cost (R52) counts it too, and the contract gains a line schema for it, as `UsageEntryLine` of R66. Not verified: that this usage reaches the event lines; pi marks the field "if available".
- **`execution.close` writes it,** so `CloseInput` gains an optional `measurement`. A judged execution has none: the judge does not read the event lines. Two rules keep that rare: a worker that is alive closes an execution at its limit of time itself, before the deadline (R67), and a client that starts again writes the measurement of each execution that it left, in the close of `endLeft` (R60).
- **A count is a whole number from 0. `cost` is a number from 0, in USD,** as pi reports it from its own list of prices (T11 of `4-evaluation.md`).
- **In the database,** the column is one JSON column (plan ruling 31).
- **Each example of `contracts/example/`** that ends an execution of the worker shows it, in the contract commit.

## What each number counts (R57, R61, R62, R66)

Each number covers each round and each send-back of one execution.

| Key | Counts | Line |
| --- | ------ | ---- |
| `llm.turn` | One answer of the model, an aborted one included | `turn_end` |
| `llm.input`, `llm.output`, `llm.cache_read`, `llm.cache_write` | The sum of `usage` over each turn, each tool result that holds one (R62), and each entry `usage` of pi, a cache warming request for example (R66) | `turn_end.message.usage`, `tool_execution_end.result.usage`, `entry_appended.entry.usage` |
| `llm.cost` | The sum of `usage.cost.total`, from the same places (R62, R66) | `turn_end.message.usage`, `tool_execution_end.result.usage`, `entry_appended.entry.usage` |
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
- **An entry `usage` of pi adds to the tokens and the cost, and not to `llm.turn`** (R66). pi 1.8.0 writes one for a cache warming request, 270 seconds after the last request, with the kind `cache_warm` (T138). Each entry `usage` counts, whatever its kind, as pi says: "Consumers should treat unknown `kind` values as normal usage" (`docs/session-format.md` of pi). An `entry_appended` line of another entry type counts nothing.

## Reading `event.jsonl` (E52, R60)

- **A stream, line by line.** The worker reads the file with `readline` on `createReadStream`, and holds one line at a time. It never loads the whole file into memory: T136 shows that one command that prints for an hour can add hundreds of MB to the file, and T137 reads 120 MB this way in 132 ms.
- **Only a valid JSON line counts.** An empty line, a line that `JSON.parse` refuses, and a line that breaks the schema of its type (`TurnEndLine`, `ToolExecutionEndLine`) are skipped and not counted. So the last line that a dead worker cut in half, and a line that a command of the agent broke (R74 of slice 2), change no number (E54).
- **A line is parsed only when it can count:** a line that holds none of `turn_end`, `tool_execution_end` and `entry_appended` is skipped before `JSON.parse`, and the type is read from the parsed value, never from the text.
- **Sums that break the schema give no number.** When the lines add up to a count past the largest whole number that the schema holds, or to a cost that is no finite number, the reader gives no measurement, as for a file that cannot be read: the record then holds no `llm` and no `tool`. Decided by the agent, level 3, in the review of pull request #197: two lines that a command of the agent added (R74 of slice 2) made `close` refuse the measurement, the client ended with `error.mission.input.invalid`, and `endLeft` of a client that starts again failed on the same lines.
- **One function reads a line,** for the measurement at the close, for the close of `endLeft` (R60), and for the running cost of the limit (R52), so the three never disagree.
- **The file is read after it is closed:** at the close, after the worker ended the stream of the events; in `endLeft`, after the client that wrote it died.

## The contract changes

Each one is level 2, and each one is one-way: R54, R60 and R64 (a stored data format), R57, R61 and R62 (the meaning of a stored number), R58 (a field of a public configuration file), R52, R59 and R63 (error codes), and R65, the fix of F130 (schemas that refuse what they accepted). R66 adds one line schema, and R67 one key of the answer of a heartbeat. They come on top of the contract of layer 4a.

```ts
export const LlmMeasurement = z.strictObject({
	input: TokenCount,
	output: TokenCount,
	cache_read: TokenCount,
	cache_write: TokenCount,
	cost: z.number().min(0),
	turn: TokenCount,
});

export const ToolMeasurement = z
	.strictObject({ call: TokenCount, failed: TokenCount, refused: TokenCount })
	.refine((tool) => tool.failed + tool.refused <= tool.call, {
		message: "more_than_call",
	});

export const Measurement = z.strictObject({
	llm: LlmMeasurement.optional(),
	tool: ToolMeasurement.optional(),
});

export const Execution = z.strictObject({
	measurement: Measurement.optional(),
});

export const CloseInput = z.strictObject({
	executionId: idOf("execution"),
	error: z.instanceof(KanthordError).optional(),
	measurement: Measurement.optional(),
});

export const Llm = z.strictObject({
	cost_limit_usd: z.number().positive().optional(),
});

export const ToolExecutionEndLine = z.looseObject({
	result: z.looseObject({
		content: z.array(z.looseObject({ text: z.string().optional() })),
		usage: EventUsage.optional(),
	}),
});

export const TurnEndLine = z.looseObject({
	type: z.literal(EventType.turnEnd),
	message: z.looseObject({ role: z.literal("assistant"), usage: EventUsage }),
});

export const UsageEntryLine = z.looseObject({
	type: z.literal(EventType.entryAppended),
	entry: z.looseObject({
		type: z.literal("usage"),
		kind: z.string(),
		usage: EventUsage,
	}),
});

export interface Heartbeat {
	execution: Execution;
	status: TaskStatus;
	message: Message[];
	visible_at: number | undefined;
}
```

- **`Execution` gains one refine:** `measurement` only with `ended_at`, `without_ended_at` at `measurement`, the reason that `error` has for the same rule. Only `close` writes it.
- **The cost is stored rounded to 6 decimal places** (R64).
- **`EventType` gains `entryAppended`, `entry_appended`** (R66).
- **The answer of a heartbeat gains `visible_at`,** the deadline of the task from `runtime.json`, so that the worker stops itself before the judge (R67). The server of slice 7 gives the same key.
- **`llm.cost_limit_usd` is in `client.json` and in the input of `run`,** the one schema of R52 of slice 3. `agent run` gains no option (R58).
- **The examples of `contracts/example/`** that end an execution of the worker show `measurement`, in the contract commit.
- **Added by the plan of 4e, in the review of pull request #187:** `Measurement` gains a third optional group, `correction: CorrectionMeasurement.optional()`, a strict object with the two counts `output` and `state` (R124). `contracts/src/v1/output.ts` gains one line schema for an `entry_appended` line whose entry has the type `compaction`, with an optional `usage`, as `UsageEntryLine` (R118). Both are level 2 and one-way, as R54 and R66 are, and the human reads the names in the contract commit.

New error codes, proposed:

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.execution.limit.cost` | The running cost of an execution reached `llm.cost_limit_usd`. Stored in `## Error`, and the task becomes `blocked` (R52). | `limit`, `cost`, in USD |
| `error.agent.model.unpriced` | `llm.cost_limit_usd` is set, and the prices of `input` and of `output` of the model are both 0 in the list of pi (R53, R63). Exit 65, before any request. | `model`, as `<provider>/<model>:<thinking>` |

## What the DbC run showed

The `dbc` skill ran on what this layer builds on: `TurnEndLine` and `EventUsage`, `ToolExecutionEndLine`, and `settleWatchOf` of `client/src/worker/settle.ts`, with the event lines of T130 and T132 as its input. Run on the branch of this plan, on 2026-12-14, on macOS. Probes: `.dev/dbc/slice-4b/probe.ts`. Report: `.dev/dbc/slice-4b/report.md`. Probes: 52. Held: 44. Broken: 8. Invalid: 0. Clauses: 13.

| # | Finding | Severity | Door of the fix | Where 4b settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F130 | `ToolExecutionEndLine` has no `result`, so a line with a usage of a tool result of the wrong form, or with no list of content, passes; `TurnEndLine` takes any role. No program reads the two schemas today. | known gap | one-way | The contract changes above, ruled as R65 |

What held: each `turn_end` and `tool_execution_end` line of pi 1.8.0 from T130 and T132 passes, the aborted `turn_end` of a stop included; a token count refuses -1, 1.5, a text, `null`, 2^53 and `1e400`; a cost refuses a negative number, a text and `1e400`; a `__proto__` key changes no count; `isError` refuses a text, 1 and a missing value; the watch of `settle.ts` passes each byte to the file unchanged and in order, for chunks of 1 and 7 bytes, characters of 2 to 4 bytes, empty lines and CRLF; it settles on a cut `agent_settled` line, and not on the text of one inside another line.

Not probed: the reader of `event.jsonl`, `endLeft` with a measurement and the limit of cost, which do not exist yet, and the stop path of layer 3d, which needs a running client. The ways `order`, `machine` and `unlisted` have no probe for that reason. The tests of the build cover them.

## Tests, written first

Each one is an E2E test, and tests 1 to 4c, 6 and 7 run with the fake model provider. Tests 6 and 7 were added by the plan of 4e, in the review of pull request #187: without them no test of this layer fails for R118 or for R124.

| # | File and case | Asserts |
| - | ------------- | ------- |
| 1 | `client.test.ts`, the happy case | A script of known usage over three turns and four tool calls, one that exits with 3 and one `read` that the guard refuses: the execution record holds `measurement` with exactly these numbers, `tool` `{ call: 4, failed: 1, refused: 1 }`, and `validate` accepts the root. Each event line of the run of these types passes `TurnEndLine`, `ToolExecutionEndLine` or `UsageEntryLine` (F130). |
| 2 | `client.test.ts`, new edge case: the limit of cost | With `llm.cost_limit_usd` below the cost of the first turn, and a second turn whose command sleeps 30 seconds: the execution closes with `error.execution.limit.cost`, its detail holds `limit` and `cost` with `cost` at or above `limit`, the task is `blocked`, the record holds `measurement`, and the fake got no third request. The request of the second turn leaves before the stop lands, so the test does not assert that the fake got none after the turn that crossed the limit (T139). |
| 3 | `client.test.ts`, new edge case: a model with no price | With `llm.cost_limit_usd` and `vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free`, the execution closes with `error.agent.model.unpriced`, and the fake got no request. The same model with no limit gets past the check (R53, R63). |
| 4 | `client-stop.test.ts`, new edge case: the measurement of an execution that a client left | A client killed with `SIGKILL` after the first turn, and started again: the execution that `endLeft` closes holds `measurement` with the numbers of the lines that reached `event.jsonl`. A last line cut in half and an empty line are skipped (R60, E54). |
| 4b | `client-stop.test.ts`, new edge case: the limit of time with a worker that is alive | `visible_at` set to 30 seconds from now, under the lock, while the agent runs: the execution closes with `error.execution.limit.time` before the deadline, by the worker, the record holds `measurement`, and the task is `blocked`. The case of a deadline that passed already stays, and the judge still closes it with no measurement. |
| 4c | `client-stop.test.ts`, new edge case: a cache warming request | A turn of about 100,000 input tokens that asks for one command of 285 seconds: the fake gets 3 requests for 2 turns, and `measurement.llm` holds the usage of the third one, with `turn` 2 (R66, T138). It waits for 285 seconds, so it runs in its own turn of the gate. |
| 5 | `contracts.test.ts` | Each example validates with `measurement`. A `measurement` with no `ended_at`, a `tool` with `failed` plus `refused` above `call`, a negative count, a count of 1.5, a group with a missing key, an unknown group and an unknown key are refused. A `client.json` with `cost_limit_usd` 0, -1 or a text is `error.client.config.invalid`. |
| 6 | `client.test.ts`, new edge case: the corrections of an execution | In one test: an execution in which the worker asks once for a correction of the output file holds `measurement.correction` with `output` 1 and `state` 0; an execution in which it asks once for a change that is not committed holds `output` 0 and `state` 1; `validate` accepts both roots (R124). |
| 7 | `client.test.ts`, new edge case: the usage of a compaction | With the E2E case of R118, a usage near the context of the model and then a request for a summary: `measurement.llm` holds the usage of the summary request in its tokens and its cost, and `turn` does not count it. Not verified: that pi writes this usage on the event line. When it does not, the result goes back to the human (R55). |

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/execution.ts` | `Measurement`, `LlmMeasurement`, `ToolMeasurement`, the column `measurement` and its refine (R54). `CorrectionMeasurement` (R124). |
| `contracts/src/v1/mission.ts` | `CloseInput.measurement`, `error.execution.limit.cost` (R52), `Heartbeat.visible_at` (R67). |
| `contracts/src/v1/platform.ts` | `Llm.cost_limit_usd` (R58). |
| `contracts/src/v1/agent.ts` | `error.agent.model.unpriced` (R59). |
| `contracts/src/v1/output.ts` | `ToolExecutionEndLine.result`, the role of `TurnEndLine` (F130), `UsageEntryLine` and `EventType.entryAppended` (R66). The line schema of a `compaction` entry (R118). |
| `contracts/example/` | Each execution record that the worker ends gains `measurement`. |
| `docs/vocabulary.md` | `measurement`, `limit of cost`. |
| `.agents/plans/kanthord.md` | The row of slice 4 when 4b is done. |
| `.agents/plans/kanthord/4-evaluation.md` | R51 to the last ruling of this plan: the pull request of this plan. The build changes the status of 4b. |
| `.agents/plans/kanthord/3-worker-and-client.md` | R73 names R67 of slice 4: the pull request of this plan. |

No dependency is added.

## Trials

| # | Trial | Needs |
| - | ----- | ----- |
| T130 | **Ran on 2026-12-14** (`t130-sum.ts`), with `agent run`, the fake model provider and pi 1.8.0: two `bash` calls in one turn (one exits with 3), a `read` of a file with a GitHub token, a `cat` of the same file, and a last answer. **The sums of the event lines and of the session file are the same:** 4 turns, 1,000 input and 100 output tokens, a cost of 0.0045. Tool calls 4, failed 2. **The refused `read` is a `tool_execution_end` with `isError: true`, `details: {}`, and the text `error.secret.read.refused {…}` at the start of its first content block:** the code is in the text only, so a command that prints that text and fails would count as refused. The `cat` gave the token redacted, with `isError: false`. `getSessionStats()` was not tried. First form of the trial: the fake model provider with a known usage over two turns and three tool calls, one that fails and one that the secret guard refuses. The sums of the event lines, of the session file and of `getSessionStats()`. A gap between them goes back to the human (R55). | Nothing |
| T131 | **Read on 2026-12-14** from pi 1.8.0, and not run: `anthropic` has no decision model and no image model (R58 of slice 2), so the fake model provider cannot give such a call. **The usage of a call of the global `models` of a `codemode` script does not reach a `turn_end`.** pi puts it on the result of the tool: `result.usage` of `tool_execution_end`, and `usage` of the message `toolResult` (`pi-agent-core/dist/agent-loop.js`). `getSessionStats()` adds the usage of each assistant message, of each `toolResult`, of each entry `usage`, and of each entry `compaction` and `branch_summary`. So R57 misses the cost of such a call: E60 goes back to the human (R55). | Nothing |
| T132 | **Ran on 2026-12-14** (`t130-sum.ts`). A `SIGTERM` to `agent run` during a `bash` call of 60 seconds. **The usage of the turn that asked for the call is there,** in its `turn_end` and in the session file. The stopped call is a `tool_execution_end` with `isError: true` and `error.secret.scan.failed` in `details`, so it counts as failed. **pi then adds a second `turn_end` with `stopReason: aborted`, a usage of 0 and no content,** and the fake model provider got no request for it. By R57 it counts as a turn, and the human confirmed it (E59). | Nothing |
| T133 | The event file and the session file of the real run of R42: each key of R54 is there, and the cost is not 0. | The build of layer 4a (R56) |
| T134 | **Ran on 2026-12-14** (`t134-price.ts`), with `ModelRuntime` of pi 1.8.0 and no network, in USD for a million tokens. `anthropic/claude-opus-5-5`: input 4, output 20, cache read 0.2, cache write 5. `anthropic/claude-sonnet-5-5`: 2, 10, 0.1, 2.5. `anthropic/claude-sonnet-4-6`, the model of the E2E tests: 3, 15, 0.3, 3.75. `openrouter/deepseek/deepseek-v4-flash`: 0.09, 0.18, 0.018, and **a cache write of 0**. `openrouter/openai/gpt-6-luna`: 0.1, 0.5, 0.01, 0.125, and a second tier above 272,000 input tokens. `vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free`: each price 0. 128 of 1,666 models have each price 0. So a model can have one price of 0 and still be priced: E61 goes back to the human (R53). The prices of Opus 5.5 give the cost that pi 1.10.0 wrote for the first turn of the real session of T135, 0.0062. | Nothing |
| T135 | **Ran on 2026-12-14** (`t135-event-size.mjs`). An estimate of the size of `event.jsonl` from the 30 session files of pi 1.10.0 of this checkout, real executions of Opus 5.5 of the harness: a session file has a median of 0.3 MB and at most 1.4 MB, for a median of 42 turns and at most 249. The estimate of `event.jsonl`, from the measure of T136: a median of 1.2 MB to 7.4 MB, and at most 6.2 MB to 124 MB. The low end counts each command as one update, the high end counts a command that prints during its whole duration. The spread is the commands that run long: 164 of 1,434 calls of `bash` ran over 30 seconds, and one ran 3,600 seconds. | Nothing |
| T136 | **Ran on 2026-12-14** (`t136-bash-update.ts`), with `agent run`, the fake model provider and pi 1.8.0. A command that prints one line every 0.1 second for 30 seconds, 21 KB in total, gave 301 lines `tool_execution_update`, 3.25 MB: each one holds the whole output so far, at most every 100 ms (`BASH_UPDATE_THROTTLE_MS`), cut to the last 50 KB. So a command that prints all along costs up to about 500 KB of the file each second. `seq 1 200000`, 1.2 MB of output in under a second, gave 3 updates and 43 KB, and a quiet command of 20 seconds 2 updates. **The `tool_execution_end` of `seq` held 1.2 MB:** `structuredContent.output` holds the whole output, where `content` is cut to 50 KB. The whole file was 4.8 MB for 4 turns. | Nothing |
| T137 | **Ran on 2026-12-14** (`t137-read-time.mjs`). The lines of T136 repeated to 120 MB, read with `readline` on a stream, and only the lines that hold `turn_end` or `tool_execution_end` parsed: 132 ms on macOS, under the 1 second of R110 of slice 3. The sum of `cost.total` gave `0.9008999999999985`, so the stored cost is rounded. | Nothing |
| T138 | **Ran on 2026-12-15** (`t138-cache-warm.ts`, `t138-cache-model.ts`), with `agent run`, the fake model provider and pi 1.8.0, in the review of pull request #155. A turn of 100,000 input tokens that asks for one `bash` call of 285 seconds, then a last answer. **The fake got 3 requests for 2 turns:** 270 seconds after the first request, pi sent it again, to keep the prompt cache warm. The usage of that request, 7,000 input tokens and a cost of 0.021015 from the script of the fake, is in one `entry_appended` line whose entry has the type `usage` and the kind `cache_warm`, and on no `turn_end` and no tool result. The sum of R57 and R62 gave a cost of 0.60075, and 0.621765 with that line. Read from pi 1.8.0: the setting `cacheWarming` is `idle` by default, and the settings of `agent/src/prompt.ts` do not change it. Each of the three models of Anthropic of T134 has a cache lifetime of 300 seconds, and pi sends the request at 270 seconds when it expects to save 0.05 USD or more: from about 11,000 tokens of context on Opus 5.5, and about 22,000 on Sonnet 5.5. For 100,000 tokens on Opus 5.5 the request costs 0.02 USD, and a turn with no warm cache 0.48 USD more. DeepSeek V4 Flash and Luna have no cache lifetime in the list of pi, so pi sends no such request for them. A session entry ends at its settle, so pi sends none between two runs. `getSessionStats()` counts each entry `usage` (T131). So R57 and R62 miss this cost: E63 goes back to the human (R55). | Nothing |
| T139 | **Ran on 2026-12-15** (`t139-stop-at-turn-end.ts`), with `agent run`, the fake model provider and pi 1.8.0, in the review of pull request #155. A `SIGTERM` to `agent run` as soon as the first `turn_end` line reached its standard output, in 5 runs of a script of three turns. **The request of the second turn reached the fake in each run.** With a second turn that runs `sleep 30`, 3 runs: the second `turn_end` came with its whole usage, the stop ended the command, and `agent run` ended with `error.agent.prompt.stopped` 0.9 to 1.6 seconds after the signal, with 2 requests at the fake. With a second turn that runs `true`, 2 runs: the agent ran its three turns to the end, and `agent run` exited with 0, 0.7 and 1.1 seconds after the signal, with 3 requests at the fake. So a stop at a `turn_end` does not hold back the next request, and an execution passes its limit of cost by each turn that ends before the stop lands. Not tried: a stop that lands in the middle of a request, as with a real model that answers in seconds, and whether the `turn_end` of that request holds a usage. | Nothing |

## Steps

Of the planning, before any code:

1. The human rules the ranges and each decision. Done on 2026-12-14.
2. Open the issue and the branch `docs/#153-plan-layer-4b` in a worktree under `.dev/`. Done.
3. Run the DbC check and T130 to T132 and T134 to T137. Done on 2026-12-14. T138 and T139 ran on 2026-12-15, in the review of pull request #155.
4. Change this plan by what the DbC check and the trials showed. A finding or a result that breaks a ruling goes back to the human. Done: E58, E60 and E61 went back to the human. E63 and E64 went back to the human in the review of pull request #155, and were ruled as R66 and R67.
5. Record each ruling in `4-evaluation.md`, with each sentence of an earlier ruling that it changes. Done for R51 to R67.
6. Open the pull request of the plan.

Of the build, in its own issue, after layer 4a is built (rule 9, R56):

0. Run T133 on the real run of layer 4a. A result that breaks a ruling goes back to the human.
1. The tests of the table. They fail.
2. The contract commit, on its own and green, with the fix of F130.
3. The agent: the price check of R53.
4. The client: the reader of `event.jsonl`, the measurement at the close and in `endLeft`, the running cost and the stop at the limit of cost, and the stop of the worker before its deadline (R67).
5. The gate on the Mac, and the agent tests on `homelab` (R45 of slice 3).

## Done when

- `node --run check` passes locally and in GitHub Actions.
- T133 ran on the real run of layer 4a, and each key of R54 holds a number that is not 0 where the run used it.
- The human approved the contract changes.
- The pull request is merged.

## Known limits

- **An execution passes its limit of cost by the turn that crosses it, and by each turn that ends before the stop lands** (R52, T139). The worker learns the cost of a turn at its end, and by then pi sends the next request: a stop at a `turn_end` took 0.7 to 1.6 seconds, and the next request reached the fake in 5 of 5 runs. The turn that crosses the limit is the most expensive one so far, because a turn costs more as the context grows (T135). The detail `{limit, cost}` holds the running cost that reached the limit, and `measurement.llm.cost` holds each turn after it too, so it can be higher.
- **An execution that the judge ends has no measurement** (R54). With R67 the judge ends only an execution whose worker is gone or stuck past the deadline, or a heartbeat that the worker could not send for the grace: then the worker stops itself (R110 of slice 3), and only a client that starts again writes a measurement, for an execution that it left (R60).
- **An execution at its limit of time gets up to 60 seconds less** than its deadline (R67): the worker stops it when a heartbeat finds the deadline less than `HEARTBEAT_GRACE_SECOND` away.
- **A cache warming request costs money while a long command runs** (T138), and the measurement counts it (R66). Cache warming stays on: off, a turn after a long command costs more (T138).
- **A command of the agent can add or break an event line** (R74 of slice 2), and so change a number or reach the limit early. A broken line is skipped (E54). Lines whose sums break the schema leave the execution with no `llm` and no `tool`.
- **The cost comes from the list of prices of pi,** and not from the bill of the model provider (R5, T11). A model that pi lists at a price of 0 reports a cost of 0.
- **The summed `cache_read` counts the same part of the context once for each turn** (T135). It is the number that the model provider bills, and not the size of the context.
- **A client that never starts again leaves its executions with no measurement,** and the judge of slice 7 measures nothing: the file of the events is on that machine only (R60).
- **`event.jsonl` stays in the client directory** and is never removed by KanthorD. One command that prints for an hour can add hundreds of MB to it (T136).
