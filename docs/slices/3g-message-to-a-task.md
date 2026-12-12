# Slice 3g: message to a task

Status: planned in issue #105, against `main` at `9844cf0`, on 2026-12-12, after layer 3e merged (#103). The decisions D100 to D111 are open. Not started. It needs 3d ("Layers" of `3-worker-and-client.md`), which is merged (#100). The plan of 3f merged in #104, and its build has not started: 3f and 3g both change the client, so the second of the two builds rebases on the first. A point that needs the code of 3f is marked **after 3f**.

`3-worker-and-client.md` holds the rulings of slice 3 that this plan builds on: R33 to R41 first, then R34, R44, R70, R74, R81, R82, R100, R101, R102, R104 and R131. The message line, the stream and the end of the session entry are in `2f-message.md`, the heartbeat, `Giver` and the stop path in `3d-stop-pause-heartbeat.md`, and `runtime.json` in `1-file-based-contract.md`.

## Result

A person or a skill changes the direction of an execution that runs, with one command, and the root shows what the worker did with it:

1. `client message --config <file> <task> <text>` adds one message to the key `message` of `runtime.json` of an `executing` task, under the lock of R82, with the id of the execution that runs (R35, R37 to R40). It prints the id of the message and exits.
2. The next heartbeat of the worker takes the message out of `runtime.json` in the same write, and gives it to the worker (R38, R101).
3. The worker writes it as one JSON line into the stream of the `run` of its agent that is in flight, so pi takes it after the current tool call (R33, R84 of slice 2), and keeps it as an evidence of the execution (R38).
4. A message that no `run` of the agent can take any more reaches no agent, and no later execution receives it (R34, R38).

## Why

Before 3g, an execution that goes the wrong way can only be paused, which ends it (R105, R107). Slice 5 needs an orchestrator that corrects a running execution with one command (plan ruling 55, R35, R36, `5-dogfooding.md`). The agent side is built since 2f and 3a: `RunInput.message` is a stream, and the session entry takes each line while the agent works. 3g builds the root, the worker side and the command.

## What the DbC run showed

Step 1 of the issue ran the `dbc` skill on the contracts that 3g builds on: `ContainerAgent.run` with a message stream, by the door that the worker will use and not the command; `mission.execution.heartbeat`; `runtime.json` by each door; `Giver.pause`; the root between `execution.close` and `release`; `mission.evidence.add` and its redaction; and the arguments of `client pause`. Run on `main` at `9844cf0`, on 2026-12-12, on macOS and on Linux (`homelab`, R45). Probes: `.dev/dbc/slice-3g/probe.ts`. Report: `.dev/dbc/slice-3g/report.md` and `report-linux.md`. Probes: 25. Held: 21. Broken: 4. Invalid: 0. Clauses: 14, the same on both machines. The old probe files ran first, on `main` at `9844cf0`: slice 3d, Probes: 61. Held: 61; slice 3e, Probes: 71. Held: 71; slice 3f, Probes: 16. Held: 6. Broken: 10, the same as in the plan of 3f, because 3f is not built.

| # | Finding | Severity | Door of the fix | Where 3g settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F110 | `evidence.add` redacts a file line by line (R74), so the body lines of a private key block are kept in the store: the begin and end lines become `redacted.secret.private_key`, and the base64 lines between them stay. `redactSecret` of the whole text removes the block. It holds for every evidence file of today: the output of a verification, "Agent output" and the error file. | breach | two-way | D109 |
| F111 | A message stream that its caller destroys, with or without an error, never ends the `run`: it waited 15 seconds until the probe stopped the agent. `pipe` ends the input of the session entry only on `end`. | gap | two-way | Fixed in the build: `ContainerAgent` ends the input when the stream closes in any way |

What held: a line written during a tool call enters the next request, and `run` resolves only when the stream ended and the agent settled; the event `agent_settled` reaches the event stream of the caller before `run` resolves, while the message stream is still open, so the worker can close it at the settle; a line after `agent_settled` and before the end starts a new turn, so only the moment at which the worker ends the stream decides that a message comes too late; `stop()` while the stream is open ends `run` with `error.agent.prompt.stopped` in 0.2 seconds and leaves no container; a text of 200,000 bytes whose JSON line is over 1 MiB ends the `run` with `error.agent.message.too_large`; a heartbeat leaves `runtime.json` as it was, and only the judge writes it; `runtime.json` refuses the key `message` by the reader, the writer and `validate`, so 3g needs its contract commit; a pause keeps every other key; the root is valid between `execution.close` and `release`; two evidences named `Message` of one execution are accepted; `client pause --config <file> -- <task>` takes the argument after `--`.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## Trials

They ran on 2026-12-12. macOS: Podman 5.5.1, Node 24.15. Linux, on `homelab`: Debian 13, rootless Podman 6.1.3, Node 24.17, under a load average of 4 to 7 from other work. The scripts and their output are in `.run/trial-slice-3g/`.

| # | Trial | Result |
| - | ----- | ------ |
| T110 | **Messages added and taken under the lock of R82.** 30 rounds; in each, 16 processes add one message each to the key `message` of one `runtime.json` by `withLock` of `client/src/lock.ts`, while a taker removes every message every 20 ms under the same lock. | **No message was lost or taken twice in any round,** on both machines: the taken messages and those left made the 16 each time. |
| T111 | **The cost of a `runtime.json` that holds messages.** `readRuntime`, with its check of a key that appears twice, on a file of 1, 10 and 100 messages of 1 KiB, 16 KiB, 64 KiB and 1 MiB each. | macOS: 10 texts of 64 KiB, 3 to 8 ms; 100 of 64 KiB, 0.17 to 0.21 s; 10 of 1 MiB, 0.23 to 0.32 s; 100 of 1 MiB, 3.6 to 5.1 s. Linux: 5 to 18 ms, 0.34 to 0.60 s and 0.42 to 0.55 s; 100 of 1 MiB did not end. `acquire` reads every `runtime.json` of the root (T103), so the size of the waiting messages adds to every `acquire`. |
| T112 | **The size of one argument of a command.** `node -e` started with one argument of 16 KiB to 1 MiB, then with 81,920 bytes of `é` and with the byte `0xFF`. | **Linux refuses one argument of 131,072 bytes with `E2BIG`, and takes 131,071.** macOS takes 256 KiB and refuses 1 MiB less 4 KiB. A byte that is no UTF-8 reaches Node as U+FFFD. So the text of `client message <task> <text>` is at most 131,071 bytes on Linux. |

### Not tried

- **A message during the real answer of a model,** which streams for seconds. The fake answers at once. T31 of slice 2 showed that a message then enters after the answer, as a new turn.
- **The server.** A message of slice 7 is a row, and the heartbeat takes it in the transaction of R81.

## Scope

In scope:

- The contract commit: the key `message` of `runtime.json`, required (R40), with the form of R39 and the limits of D104; `Message`, `MessageInput`, `Giver.message.add` and `Heartbeat.message` in `contracts/src/v1/mission.ts` (D106); the error codes of D105 and D110; `new task` writes `"message": []`; every example and fixture gains the key.
- The take of a message by the heartbeat of `FileMission`, and the removal of each message that is left (D102).
- The worker: a stream for each `run` of its agent, a message into the stream that is in flight, the evidence, and a message that waits for the next `run` (D100, D101, D107).
- `client message --config <file> <task> <text>` (D105), with the redaction at the entry (D103).
- The fix of F111 in `ContainerAgent`. F110 by D109.
- `e2e/client-message.test.ts`, and new cases of `e2e/contracts.test.ts`.

Out of scope:

- A message to an evaluation: layer 5a keeps the refusal (R36).
- An answer to an agent that stopped with a question: a resume of layer 5b (R34).
- A kind of message: one kind (R4 of slice 5).
- A command that shows the messages of a task: the evidence holds them.
- A signal that wakes the heartbeat, option D of R35: it can join later with no change of a contract.

## One message

```
client message ──lock──▶ runtime.json  "message": [{ id, execution_id, text, created_at }]
                                          │
heartbeat (every 10 s) ──lock──▶ takes every message of its execution, in the same write (R38)
                                          │
worker ──▶ the stream of the run in flight ──▶ session entry ──▶ pi, after the current tool call
   └──▶ evidence "Message", file message/<message id>.txt (D100, D107)
```

1. **Add (D103, D105).** `client message` reads `client.json`, trims the text, redacts it with `redactSecret` of the whole text (R131), and checks the limits of D104. Under the lock of the task it refuses a task that is not `executing`, or whose last execution does not run, and appends `{ id, execution_id, text, created_at }`.
2. **Take (R38).** The heartbeat of `FileMission`, under the same lock, after the judge: when `message` holds messages of its execution, it writes `runtime.json` without them and gives them in `Heartbeat.message`, in the order of the list. With none, it writes `runtime.json` no more than in 3d.
3. **Deliver (D101).** The worker writes each message as one line `{"text":…}` into the stream of the `run` that is in flight, in order. When no stream is open, the message waits in the worker for the next `run` of the same agent, the first one and a send-back of a guardrail included. A `run` that starts writes the waiting messages first.
4. **Keep (D100, D107).** After it wrote a line, the worker adds the evidence `Message` with the file `message/<message id>.txt`, which `evidence.add` redacts (R26).
5. **Close the stream (R34).** At the first `agent_settled` after the start of the `run`, the worker ends the stream. A message that the session entry already read starts one more turn, and `run` resolves after it (the DbC run).
6. **Drop.** When the agent will run no more, because the guardrails passed or the execution ends, the worker drops each message that waits, with no evidence.
7. **Remove (D102).** `execution.close` removes from `runtime.json` each message of its execution that is left, before it ends the execution; so do the judge of R102 and the cleanup of R108. `release` finds none.

A message that has an evidence was written into a stream of its execution. A message that has none reached no agent.

## The contract

The contract commit of 3g. The version stays 1, because no root is published yet (as R40 argues).

`runtime.json`:

```json
{
	"version": 1,
	"status": 2,
	"worker_id": "worker_01KC4Z6W8X2Y4Z6A8B0C2D4E6F",
	"visible_at": 1765402168000,
	"message": [
		{
			"id": "message_01KC4Z8Q3T7M2N5P6R8S9V0W1X",
			"execution_id": "execution_01KC4Z7A9B2C3D4E5F6G7H8J9K",
			"text": "use the v2 endpoint",
			"created_at": 1765398568000
		}
	]
}
```

| Column | Type in the file | Type in SQLite | Rule |
| ------ | ---------------- | -------------- | ---- |
| `message` | list of maps | `TEXT` with JSON, as `externals`; slice 7 rules a table | Required, an empty list when no message waits (R40). At most `MESSAGE_WAIT_LIMIT` items (D104). Allowed to be not empty only while the task is `executing` or `paused` |
| `message[].id` | string | `TEXT` | `message_<ulid>`. Unique in the list |
| `message[].execution_id` | string | `TEXT` | An execution of the task that has not ended (R39) |
| `message[].text` | string | `TEXT` | Trimmed, not empty, at most `MESSAGE_TEXT_LIMIT_BYTE` bytes of UTF-8 (D104) |
| `message[].created_at` | integer | `INTEGER` | Epoch milliseconds, not before `started_at` of its execution |

An unknown key in a message is refused (R39). `contracts/src/v1/mission.ts`:

```ts
export const Message = z.strictObject({
	id: idOf("message"),
	execution_id: idOf("execution"),
	text: MessageText,
	created_at: Epoch,
});
export type Message = z.infer<typeof Message>;

export interface Heartbeat {
	execution: Execution;
	status: TaskStatus;
	message: Message[];
}

export const MessageInput = z.strictObject({
	taskId: idOf("task"),
	text: MessageText,
});
export type MessageInput = z.infer<typeof MessageInput>;

export interface GiverMessage {
	add(input: MessageInput): Promise<Message>;
}

export interface Giver {
	pause(input: PauseInput): Promise<TaskRuntime>;
	readonly message: GiverMessage;
}
```

`MessageText` is the trimmed text of D104, and `Message` lives with `TaskRuntime` in `contracts/src/v1/task.ts`, which `mission.ts` imports. `HeartbeatInput` does not change (D101).

## The command

```
client message --config <file> <task> <text>
client message --config <file> <task> -- <text>
```

| Case | Output | Exit |
| ---- | ------ | ---- |
| The message waits | `{"task_id":…,"execution_id":…,"message_id":…}` | 0 |
| `client.json` missing or broken | its code, as `client run` (R78, R134) | 1 |
| No such task | `error.mission.task.unknown`, `{"task"}` (R105) | 1 |
| The task is not `executing` | `error.mission.task.not_executing`, `{"task","status"}` (R35, R79) | 1 |
| The task is `executing` and no execution runs: between `acquire` and `execution.open`, or after `execution.close` | `error.mission.execution.missing`, `{"task"}` (D105) | 1 |
| The text is empty after the trim | `error.mission.input.invalid`, `{"path":["text"]}` (R79) | 1 |
| The text is over the limit | `error.mission.message.too_large`, `{"limit":65536}` (D104) | 1 |
| `MESSAGE_WAIT_LIMIT` messages wait already | `error.mission.message.too_many`, `{"limit":100}` (D104) | 1 |
| An argument it does not know, a missing text, a text that starts with `-` with no `--` before it | the usage text | 2 |

The command does not wait for the worker, and gets no answer that the agent took the message (R35). The detail of an error never holds the text.

## Error codes

| Code | Where | When | Detail |
| ---- | ----- | ---- | ------ |
| `error.mission.execution.missing` | `client message` | The task is `executing`, and its last execution does not run. | `{"task"}` |
| `error.mission.message.too_large` | `client message`, `MessageInput` | The text is over `MESSAGE_TEXT_LIMIT_BYTE`. | `{"limit"}` |
| `error.mission.message.too_many` | `client message` | `MESSAGE_WAIT_LIMIT` messages wait. | `{"limit"}` |
| `error.task.message.execution_unknown` | `validate` | A message names no execution of its task. | `{"message"}` |
| `error.task.message.execution_ended` | `validate` | A message names an execution that ended. | `{"message"}` |
| `error.task.message.unexpected` | `validate` | A message in a task that is not `executing` or `paused`. | `{"message"}` |
| `error.task.message.duplicated_id` | `validate` | Two messages with one id. | `{"message"}` |
| `error.task.message.before_started_at` | `validate` | `created_at` before `started_at` of its execution. | `{"message"}` |

The form of a column, a missing key and an unknown key keep the codes of the reader of slice 1. `validate` never reads the clock.

## Decisions to rule

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| D100 | **Who writes the evidence of a message, and when.** R38: "The worker keeps each message that it received as an evidence of its execution". The heartbeat removes the message from `runtime.json`, and the worker adds the evidence after it, so a crash between the two leaves no trace of the message. | **The worker, with `evidence.add`, right after it wrote the line into a stream, as R38 says.** The evidence then means "written into a stream of the execution", and a message with no evidence reached no agent. Accepted: a client that dies between the take and the evidence, a few milliseconds, loses the trace of the message (T82: one heartbeat took 0.4 to 45 ms). Refused: the heartbeat of `FileMission` writes the evidence in the same lock as the take, which makes the trace atomic, but gives the evidence the meaning "taken" also for a message that no agent took, and puts a write of an evidence into the heartbeat of the server of slice 7. | two-way |
| D101 | **A message that the heartbeat takes while no `run` is in flight:** before the first `run`, between a settle and the send-back of a guardrail, during the state check, the verification or the push. | **The heartbeat always takes, and the worker holds the message for the next `run` of the same agent, the first one included. When the agent will run no more, the worker drops what waits, with no evidence.** No change of `HeartbeatInput`, and a message sent during the fetch or the start of the platform still reaches the agent. Refused: `HeartbeatInput` gains `message: "take" \| "leave"`, so that a message waits in `runtime.json` until a stream is open: the end in the root is the same, and the contract grows. | two-way |
| D102 | **Where a message that is left is removed.** R38 says `release`. `validate` refuses a message whose execution ended (R39), and `execution.close` ends the execution before `release`, so the root would be invalid between the two calls, and after a client that dies between them until R108 cleans it. | **`execution.close` removes each message of its execution from `runtime.json`, then ends the execution, in one lock;** the judge of R102 and the cleanup of R108 do the same. `release` finds none. The root is valid after each write. This changes R38 at one point. Refused: `release`, as R38 says. | one-way: what `close` writes, which slice 7 matches |
| D103 | **The redaction of the text.** R26 redacts the evidence. R131: "whatever enters the system is redacted at its entry". | **`Giver.message.add` redacts the text with `redactSecret` of the whole text, before the lock, so `runtime.json`, the request to the model, the session file and the evidence hold the redacted text.** The agent gets `redacted.secret.<kind>` in the place of a secret that a person pasted. Refused: the text as written in `runtime.json` and to the agent, and redacted only in the evidence. | one-way: a text that people write is changed before the agent reads it |
| D104 | **The limits** that R39 leaves to this plan. | **`MESSAGE_TEXT_LIMIT_BYTE`, 65,536 bytes of UTF-8 after the trim, and `MESSAGE_WAIT_LIMIT`, 100 messages that wait in one task,** both in `contracts/`, because `validate` checks them. Linux takes one argument of at most 131,071 bytes (T112); a text of 64 KiB is at most 384 KiB as a JSON line, under the line limit of 1 MiB (R84 and R85 of slice 2); 100 texts of 64 KiB make one `runtime.json` of 6.4 MB that `readRuntime` reads in 0.17 to 0.60 s (T111), under half of the grace (R110). A text over the limit is refused, never cut. Refused: no count limit, which lets one task slow every `acquire` of the root; 1 MiB, which no argument on Linux can carry. | one-way: a stored data format, and a refusal |
| D105 | **The command `client message`.** | **As under "The command":** `--config` as `client pause`; the text as one argument, after `--` when it starts with `-`; one JSON line with the three ids; exit 0, 1 with one error line, 2 for the usage text; the new code `error.mission.execution.missing` for an `executing` task with no execution that runs. Refused: a text from the standard input, which R35 refused; `--root <dir>`, as R105 refused it. | one-way: the input and the output of a command, and an error code |
| D106 | **The form of the contract.** R44 and R100 leave it to this plan. | **`giver.message.add({ taskId, text })` gives the `Message` that it wrote, and `Heartbeat` gains `message: Message[]`, empty when none,** as under "The contract". `Message` has the names of the file, as `Execution` does. Refused: `Giver.addMessage`, against the form of R44. | one-way: a contract between the client and the server |
| D107 | **The evidence of a message.** | **Name `Message`, the file `message/<message id>.txt` with the text, no verification.** The id in the pathname keeps two messages apart (R99). Refused: one evidence for every message of the execution, which a crash leaves half written. | two-way: a layer can add or drop an evidence (R84) |
| D108 | **The rules of `validate` for `message`.** | **The five codes of "Error codes".** A message is allowed while the task is `executing` or `paused`, as the lease (R103): a pause comes before the worker closes, and `close` removes the message (D102). | one-way: a stored data format |
| D109 | **F110, the redaction of a file line by line.** | **`redactText` runs `redactSecret` over the whole text first, then the rule of R74 over each line that is still JSON. Fixed in its own pull request in stream 1 now, before the build of 3g,** as F87 and F88 were in issue #93: it holds for every evidence of today, and 3g adds the first text that a person writes by hand. This changes R74 at one point. Refused: the fix in the build of 3g, which leaves the breach on `main` until then. | two-way: the store keeps less, and no reader refuses what it accepted |
| D110 | **The detail of a message in the error codes of the worker.** A stream that the session entry refuses, a line over 1 MiB, ends the `run` with `error.agent.message.too_large` (R85 of slice 2), which D104 makes impossible by the limit. | **No new code.** The worker writes only a message that the contract accepted, so the codes of 2f stay the codes of a bug, and end the execution as any error of `run`. | two-way |
| D111 | **The test of a message that waits for the next `run`** (D101). An E2E test cannot put a heartbeat between two `run` calls of the agent. | **A unit test, `client/src/worker/inbox.test.ts`, of a small module of the worker that holds the waiting messages and writes them into the stream of each `run`, with an entry in `checks/e2e-first.json` that names the reason.** Refused: no test, which leaves the send-back case unchecked; a parameter for the period of the heartbeat, against R102. | two-way. Level 2: a new entry of `checks/e2e-first.json` |

## Settled in this plan

Level 3 or two-way, listed for the report.

- **Every `run` of the worker gets a stream** from 3g on (R36): the worker makes one `PassThrough` for each `run`, ends it at the first `agent_settled` that the event stream shows after the start of that `run`, and listens to its error. The worker reads the events from a `Writable` that writes each line to `event.jsonl`, as today, and watches the type of each line.
- **F111.** `ContainerAgent` ends the input of the exec when the message stream closes in any way, and treats an error of the stream as its end. The probe of F111 is its check.
- **Every writer of `runtime.json` writes `message`:** `acquire`, the move of `release`, the judge, the cleanup, `pause` and `new task`. A writer that does not own the key keeps it as it read it. The moves of `FileMission` today build `{ status, ...lease }`, so they change.
- **The order of the writes of the take:** `runtime.json` without the messages, then the execution record with `heartbeat_at`, in one lock. A reader between the two sees a valid root.
- **The constants** `MESSAGE_TEXT_LIMIT_BYTE` and `MESSAGE_WAIT_LIMIT` live in `contracts/`, as a limit that `validate` checks. No constant becomes a parameter: an E2E test waits for a heartbeat of 10 seconds.
- **The redaction at the entry** uses `redactSecret` of the whole text, not `redactText`, which redacts line by line (F110).

## Tests, written first

`e2e/client-message.test.ts`, a new suite in the setup of `e2e/client.test.ts`, with the fake model provider, real Git and Podman. The happy case comes first (`checks/happy-case-first.ts`). The agent of a case that waits for a message runs a tool call of `sleep 25`, so that one heartbeat of 10 seconds falls inside it.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case. `client run` on one task; at the start of the tool call, `client message <task> "use the v2 endpoint"`. | The command prints the three ids, exit 0. The request after the tool call holds the text. After the heartbeat, `runtime.json` holds `"message": []`. The execution has the evidence `Message` whose file holds the text. The task ends `completed`, and `validate` accepts the root. |
| 2 | Edge case, a task that cannot take a message: unknown, `available`, `paused`, `completed`, and a text empty after the trim, over 64 KiB, and the 101st message that waits. | Exit 1 with the code of "The command", one line, no text in the detail; `runtime.json` unchanged. |
| 3 | Edge case, a message after the last settle: during a verification command of `sleep 25`. | No request holds the text, the execution has no evidence `Message`, `runtime.json` holds `"message": []` after `release`, and a second execution of the same task, after the giver moves it back to `available`, gets no request with the text. |
| 4 | Edge case, a text that holds a private key block of several lines, and one that starts with `-`, sent after `--`. | No line of the block is in `runtime.json`, in a request to the fake, in the session file or in the evidence; the text with `-` arrives as written. |
| 5 | Edge case, two messages in one heartbeat period. | Both enter, in the order of the commands, and each has its evidence. |
| 6 | Edge case, a message that waits when the task is paused. | `close` removes it, the execution has no evidence `Message`, and `validate` accepts the root after each write. |

`e2e/contracts.test.ts` gains: `new task` writes `"message": []`; `validate` refuses a `runtime.json` with no `message`, and each break of "Error codes" and of the form; `validate` accepts the example with a message.

A message that waits for the next `run` of the same agent (D101) has no E2E case: the heartbeat must fall between two `run` calls, or before the first one, and a test cannot choose that moment, because no constant becomes a parameter (R102). D111 rules its test. F111 has no test: no program destroys the stream, and its probe is its check.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/task.ts`, `contracts/src/v1/mission.ts`, `contracts/src/v1/runtime.ts`, `contracts/src/v1/directory.ts`, `contracts/src/command.ts` | The contract of "The contract", the rules of `validate`, `new task`, the constants and the error codes. Its own commit. |
| `contracts/example/*/task/*/runtime.json` | `"message": []`, and one example with a message that waits. |
| `docs/slices/1-file-based-contract.md` | R60, "The runtime file" and "The root": the key `message`, and the heartbeat that writes `runtime.json` when it takes a message. |
| `docs/slices/3-worker-and-client.md` | The status of 3g; the rulings of this plan; R38 at the point of D102; the rows of this plan in "What this plan changes in earlier plans". |
| `docs/vocabulary.md` | `message`: also the record in `runtime.json` that `client message` writes and the heartbeat takes. |
| `checks/e2e-first.json` | The entry of `client/src/worker/inbox.test.ts` (D111). |

`AGENTS.md`, `package.json` and the workflows do not change. No dependency is added (`AGENTS.md` rule 9).

## Steps

1. Run the `dbc` skill on the contracts that 3g builds on. → Done: F110 and F111.
2. Run the trials. → Done on macOS and Linux: T110 to T112.
3. The human rules the decisions.
4. Open the issue, and the branch `feat/#<issue>-message-to-a-task` in a worktree under `.dev/`, on `main` after 3f if 3f merged first, and after the fix of F110 (D109).
5. Write `e2e/client-message.test.ts`, the new cases of `e2e/contracts.test.ts` and `client/src/worker/inbox.test.ts`. They fail. Commit nothing yet.
6. Change the contract and every `runtime.json` of the examples and the tests. Commit it on its own, so that it is green.
7. Build the take, the removal, the worker side, `client message` and the fix of F111, until every case passes. Commit the tests with the code that makes them pass.
8. Run `.dev/dbc/slice-3g/probe.ts` again: the probes of F111 turn round to held, and the probe of the key `message` turns round to the contract of 3g. Run `node --run check` on `homelab`.
9. Report in the shape of rule 8, and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases of `e2e/client-message.test.ts` pass on macOS and on Linux.
- The human approved the contract.
- The pull request is merged.

## Known limits

- **A message waits up to one heartbeat period,** 10 seconds, and the command gets no answer that the agent took it (R35).
- **A message after the last settle reaches no agent** (R34), and the command still exits with 0: the missing evidence says it.
- **A client that dies between the take and the evidence** loses the trace of the message (D100).
- **The evidence says that the worker wrote the line, not that pi took it.** A turn that fails, or a stop, after the write ends the session before pi takes the line. The session file holds what pi took.
- **A command of the agent can read the input of the session entry** and take a message before it (F34, the known limit of 2f).
- **An agent gets `redacted.secret.<kind>` in the place of a secret that a person pasted** (D103).
