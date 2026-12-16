# Slice 2f: message to an agent run

Status: ruled by the human. Built, in issue #64. R83 to R87 rule it. R24 adds this layer. It needs 2a and starts after 2e, in wave 4 (R38). Layer 2g follows it, and slice 3 starts after 2g (R88). The DbC run of step 1 is done: F37 and F38 do not block this layer, and R88 fixes both in 2g.

`2-agent.md` holds the trials and the rulings of slice 2. The design of a message is in `5-dogfooding.md`, under "Message", with plan ruling 55 and R4 of slice 5.

The session entry is `agent/src/session.ts` (R60): it is not a command, and `agent run` starts it. R24, T8 and plan ruling 55 call it `agent prompt`.

## Result

`agent run --message` passes its standard input to the agent. The session entry reads one message from each line, while the agent works or after it settled. The agent run ends when the input is closed and the agent has settled. The worker of slice 3 can then send the errors of an output file back to the agent (R21, R24).

## Why

R21: when the output file breaks its schema, the worker sends the errors back, so that the agent knows what to fix. R24: they go as a message of plan ruling 55. An agent run of 2a reads no input and ends when the agent settles, so no message can reach it. Layer 5a planned this option for the orchestrator. R24 moves the part of the agent here, and 5a keeps the message record and the worker.

## What the trials showed

**T8** of `5-dogfooding.md`, on 2026-12-08, with `podman run -i` and one JSON line on the standard input for each message:

- A message during a tool call waits until the call ends, and enters the next request.
- Two messages during one call enter in order, and the agent settles once after both.
- A message after the settle starts a new turn in the same session. The request holds every earlier message.
- At the end of the input, the process exits with 0, and one session file holds every message.

**T31**, on 2026-12-10, in the session of this plan. See `2-agent.md` for the whole table. What it adds:

- **`agent run` must create the container with `--interactive`.** A container created without it gets no input, even when `podman start --attach --interactive` passes one. With it, the end of the input of `podman start --attach` reaches the container as an end of file.
- **The session entry sends every message with `prompt(text, { streamingBehavior: "steer" })`.** While pi streams, the message waits in the queue of pi (`queue_update`) and enters after the current tool call, or after the current answer when it has no tool call. When pi is idle, the same call starts a new turn. Two lines in the same moment after the settle enter one request together.
- **pi stays open after a turn that failed.** An HTTP error on the turn of a message gives `stopReason: "error"`, and pi takes the next message as if nothing happened. So the session entry decides what a failure ends (R86).
- **An abort of pi does nothing when pi is idle.** A line after it starts a new turn. So a stop while the agent waits for a message must end the wait in the session entry, not in pi.
- **pi gives the events of a message already** (R22): `queue_update` while it waits, then `message_start` and `message_end` with the role `user` when it enters.

## Scope

In scope:

- `contracts/src/v1/agent.ts`: the option `message` of `RunInput`, the schema of a message line, its byte limit and two error codes. Its own commit.
- `agent run --message`: the container is created with `--interactive`, and `podman start --attach` gets the standard input of `agent run`.
- The session entry: it reads the lines, sends each message to pi, and ends when the input is closed and the agent settled.
- `e2e/agent-message.test.ts`, a test file of its own, and helpers in `e2e/support/agent.ts`.
- `docs/vocabulary.md`: the term `message`.

Out of scope:

- **The message in the root, and the orchestrator.** Layer 3g of slice 3 and layer 5a (R36 of slice 3). The worker closes the input at the settle: R34 of slice 3 removes the hold time of R4 of slice 5 and R29.
- **A kind of message.** R4 of slice 5 rules one kind. The form leaves room for a key later (R84).
- **A secret check of a message.** A message comes from the worker, not from a tool, so the secret guard does not see it. It enters the session file and the event lines, which pass the check before a publication of slice 3 (plan ruling 47).
- **A first prompt from the standard input.** The prompt stays the argument of `agent run`.
- **A resume** (layer 5b).
- **F37 and F38.** The DbC run found them in the reader of the output file of 2e. This layer does not change how the file is read.

## The option (R83)

```
agent run [--name <name>] [--mount <source>:<target>[:ro|:rw]]... [--env <name>]... [--network <name>] [--message] --model <provider>/<model> --models <file> --directory <directory> --session <directory> [--] <prompt>
```

This is the form of 2f, before 3a replaced `--models` with `--base-url`. The form of today is in `2a-agent-in-container.md`. Since 3a, `--message` makes `ContainerAgent` start the session entry by `podman exec --interactive` and pass the standard input of `agent run` to it.

- `--message` takes no value. With it, `agent run` creates the container with `--interactive` and passes its standard input to `podman start --attach`. The session entry gets the internal flag `--message` and reads its standard input.
- Without it, the standard input of `agent run` is not read, the container has no input, and the agent run ends at the settle, as in 2a. No message can reach it. The DbC run of step 1 proved it on `main`: a line on an open standard input reached no request.
- The name is singular (plan ruling 32), and it is the term of plan ruling 55.

## A message line (R84, R85)

One message is one line of UTF-8 on the standard input, ended by a line feed. The line is one JSON object:

```json
{"text":"error.output.summary.empty\nerror.output.decision.missing_door"}
```

Proposed for `contracts/src/v1/agent.ts`:

```ts
export const ErrorCode = {
	messageMalformed: "error.agent.message.malformed",
	messageTooLarge: "error.agent.message.too_large",
} as const;

export const messageLineByteLimit = 1024 * 1024;

export const MessageLine = z.strictObject(
	{
		text: z
			.string({ error: ErrorCode.messageMalformed })
			.trim()
			.min(1, { error: ErrorCode.messageMalformed }),
	},
	{ error: ErrorCode.messageMalformed },
);
export type MessageLine = z.infer<typeof MessageLine>;
```

- **Every check of the schema carries the error code**, as `Name` and `VariableName` do. The two codes join the existing `ErrorCode` of the file. The code on the object covers a value that is not an object and a key other than `text`. The code on the string covers a missing `text` and a text that is not a string. The code on `min(1)` covers a text that is empty after the trim. Measured with zod 4.6.7: an array, a string, `null`, a number, `{}`, `{"text":1}`, `{"text":""}`, `{"text":"  "}` and `{"text":"a","kind":"b"}` each give only `error.agent.message.malformed`.
- **A line that is not JSON never reaches the schema.** The session entry maps the failure of `JSON.parse` to the same code.

- **JSON, and not the text alone.** The errors of an output file are several lines (R21), and a text alone on one line cannot hold a line feed. A JSON text can.
- **A strict object.** A key other than `text` is refused. A kind added later is a change of the contract, in its own commit.
- **Sanitize first** (plan ruling 48). A carriage return before the line feed, whitespace at both ends of the text, and a line of whitespace only carry no meaning: the first two are removed, and a blank line is skipped.
- **A line that breaks the form ends the agent run** with `error.agent.message.malformed` and the detail `{"line":<n>}`, counted from 1: not JSON, not an object, a key other than `text`, a text that is empty after the trim. The detail holds the place and no text of the line, as R70 rules for `--env`: the line can hold anything, and the error line is published with the execution record.
- **A line over 1 MiB ends the agent run** with `error.agent.message.too_large` and the detail `{"line":<n>,"limit":1048576}`. The session entry stops reading the line at the limit, so a worker that never sends a line feed cannot exhaust the memory of the container. The limit is the one of an output file: the errors of a file are far shorter than the file.
- The last line before the end of the input needs no line feed.
- The session entry aborts the session and ends as the stop does: the line of the error is its last line, and the exit code of `agent run` is 1.

## The end (R86, R87)

The session entry ends when both hold: the standard input is closed, and the agent has settled with nothing in the queue of pi.

| Moment | What the session entry does | Exit code of `agent run` |
| ------ | --------------------------- | ------------------------ |
| The input closes while the agent works | It waits for the settle, and takes the messages that are in the queue | 0 |
| The input closes after the settle | It ends at once | 0 |
| The agent settled and the input stays open | It waits, with no limit of time (R87) | none yet |
| A turn fails, the first one or the turn of a message | It ends at once, with the input still open (R86) | 1, `error.agent.prompt.failed` |
| A line breaks the form | It aborts the session and ends at once | 1, `error.agent.message.malformed` or `too_large` |
| A stop by a signal or by `agent stop`, while the agent works or while it waits for a message | It aborts the session, stops reading, and ends at once (R13) | 1, `error.agent.prompt.stopped` |

- **Exit 0 means the last turn ended normally,** as in 2a: the last message of the assistant has `stopReason: "stop"`.
- **The worker ends the wait.** It closes the input at the settle, or stops the agent run (R34 of slice 3). The end of the input belongs to the worker, so `agent run` has no limit of its own (R87).
- **The events do not change** (R22, R30). The worker reads `message_end` with the role `user` to know that a message entered, and `agent_settled` to know that a turn ended. With messages, the event lines hold one `agent_settled` for each run of pi.

## Tests, written first

`e2e/agent-message.test.ts` runs `agent run --message` with the shared setup of 2a. The test writes to the standard input of `agent run` when an event line shows the moment, and closes it. It runs one agent run at a time, as `e2e/agent-output.test.ts` does.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the fake scripts a `bash` call that sleeps for 3 seconds and then a text. At `tool_execution_start`, the test sends a message whose text is two error lines of `validate-output`. At the first `agent_settled`, it sends a second message. At the second `agent_settled`, it closes the input. | Exit 0 and an empty standard error. The request after the `bash` call holds its result and then the first message, with its line feed. A later request ends with the answer to it and the second message. The event lines hold `queue_update` with the first message, and `message_end` with the role `user` for each message. One session file holds the prompt and both messages. |
| 2 | Edge case, two messages during one tool call | They enter in order, one in each request after the call, and the agent settles once after both (T8). |
| 3 | Edge case, the end of the input: closed at once, closed during a tool call, and left open after the settle for 3 seconds before it closes | Closed at once and during the call: exit 0 at the settle. Left open: the container still runs after 3 seconds, and the agent run exits with 0 when the input closes. |
| 4 | Edge case, `agent run` without `--message`, with a message line on an open standard input during a tool call | Exit 0 at the settle. No request holds the text of the line. |
| 5 | Edge case, a line that breaks the form, during a tool call: not JSON, a JSON array, a key other than `text`, an empty text, a text of spaces, and a line of 1 MiB and one byte with no line feed, with the input left open. Then a blank line and a line with a carriage return before its line feed, which are accepted. | Exit 1 with `error.agent.message.malformed` and the number of the line, or `error.agent.message.too_large` for the long line. No detail holds the text of the line. The long line ends the agent run while the input is still open: the session entry does not wait for a line feed or the end of the input. The blank line and the carriage return: exit 0, and the text enters with no carriage return. |
| 6 | Edge case, a stop while the agent waits for a message: `agent stop <name>`, and a `SIGTERM` to `agent run`. Then a line on the input. | Exit 1 with `error.agent.prompt.stopped`, as R82 asserts it, and no container left. The line starts no turn. |
| 7 | Edge case, the model provider fails on the turn of a message, and the input stays open | Exit 1 with `error.agent.prompt.failed`. |

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry. No test of another layer changes: without `--message`, `agent run` behaves as before, and the DbC clause of step 1 holds on `main`.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/agent.ts` | `RunInput.message`, `MessageLine`, `messageLineByteLimit`, `error.agent.message.malformed` and `error.agent.message.too_large`. Its own commit. |
| `.agents/plans/kanthord/2a-agent-in-container.md` | The usage line of `agent run`, and the end of the session entry with `--message`. |
| `.agents/plans/kanthord/2-agent.md` | The status of 2f. T31, the DbC run and R83 to R88 are recorded in the pull request of this plan. |
| `.agents/plans/kanthord/2f-message.md` | The status: built, with the issue. |
| `docs/vocabulary.md` | `message`: a text that a worker sends to an agent run while it runs, one JSON line on the standard input of `agent run --message`. It enters after the current tool call, or as a new turn when the agent settled. Do not say: steering message, follow-up, input. |

The internals, level 3: `agent/src/input.ts`, `agent/src/container.ts`, `agent/src/prompt.ts`, a new `agent/src/message.ts` for the reader of the lines, and the usage text in `agent/src/output.ts`.

## Steps

1. Run the `dbc` skill on the contracts of 2a, 2b and 2e, because this layer changes the contract of 2a. → Done on `main` at `fbee31a`, on 2026-12-10: F37 and F38, and a new clause that holds. See "The DbC check before 2f" in `2-agent.md`.
2. The human rules D33 to D37. → Done: R83 to R87.
3. Open the issue and the branch `feat/#<issue>-message` in a worktree under `.dev/`.
4. Write `e2e/agent-message.test.ts`. The tests fail. Commit nothing yet.
5. Change `agent run` and the session entry until every case passes.
6. Commit `contracts/src/v1/agent.ts` on its own, then the tests with the code that makes them pass. No commit holds a test that fails.
7. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved the contract.
- The pull request is merged.

## Known limit

- A message reaches the session file and the event lines as the worker wrote it. The secret guard does not check it. The check before a publication of slice 3 does.
- A command of the agent runs as root next to the session entry (F34). It can read `/proc/1/fd/0`, the input of the session entry, and take a message before the entry reads it. The human accepted the same for the output (R74). A worker that needs to know that a message entered reads `message_end` with the role `user`.
- `agent run` waits with no limit when the input stays open. A worker that dies without closing it leaves the agent run until a signal or `agent stop`.
