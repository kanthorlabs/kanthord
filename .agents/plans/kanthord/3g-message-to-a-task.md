# Slice 3g: message to a task

Status: planned in issue #105, against `main` at `9844cf0`, on 2026-12-12, after layer 3e merged (#103). Every decision is ruled by the human on 2026-12-12, in issue #105: D100 as R149, D102 as R150, D103 as R151, D104 as R152, D105 as R153, D106 as R154, D107 as R155, D108 as R156, D110 as R157 and D111 as R158; D101 by the table of R159, which the human asked for in the place of the recommendation; the terminal state of a pull request as R160, the counts of a round as R161 and the cost of a round as R162. D109 is ruled: F110 is fixed in a pull request of its own, issue #107, which records R148. The review of pull request #109 found F112 to F116: the human approved the fixes of F112, F113 and F116, and ruled D112 as an amendment of R160, as recommended, on 2026-12-12. Built in issue #125, against `main` at `c4fddcd`, with D113 from the build, ruled as R167. It needed 3d and 3e ("Layers" of `3-worker-and-client.md`), which are merged (#100, #103), and the fix of F110, which is merged (#108). The plan of 3f merged in #104, and its build has not started: 3f and 3g both change the client, so the second of the two builds rebases on the first.

`3-worker-and-client.md` holds the rulings of slice 3 that this plan builds on: R33 to R41 first, then R44, R70, R74, R81, R82, R91, R100, R101, R102, R104, R118, R125, R128 and R131. The message line, the stream and the end of the session entry are in `2f-message.md`, the heartbeat, `Giver` and the stop path in `3d-stop-pause-heartbeat.md`, the push and the pull request in `3e-branch-and-pull-request.md`, and `runtime.json` in `1-file-based-contract.md`.

## Result

A person or a skill changes the direction of an execution that runs, with one command, at any step of the execution, and the root shows what the worker did with each message:

1. `client message --config <file> <task> <text>` adds one message to the key `message` of `runtime.json` of an `executing` task, under the lock of R82, with the id of the execution that runs (R35, R37 to R40). It prints the id of the message and exits.
2. The next heartbeat of the worker takes the message out of `runtime.json` in the same write, and gives it to the worker (R38, R101).
3. While the agent works, the worker writes the message as one JSON line into the stream of its `run`, and pi takes it after the current tool call (R33). After the agent settled, the message starts a **round**: one more `run` of the same session with the message as its prompt, then the guardrails, the verification and the publish again (R159). The worker keeps each message that it wrote as the evidence `Message` (R149).
4. Only three points end the handling of a message (R159): a stop of the agent, after which each waiting message is kept as the evidence `Undelivered message` (R150, with the limit of F116); the close of the execution, after which `client message` refuses the task (R35); and a pull request of the execution that is merged or closed, after which the agent can answer and no new commit is published (R160).

## Why

Before 3g, an execution that goes the wrong way can only be paused, which ends it (R105, R107). Slice 5 needs an orchestrator that corrects a running execution with one command (plan ruling 55, R35, R36, `5-dogfooding.md`). The agent side is built since 2f and 3a: `RunInput.message` is a stream, and the session entry takes each line while the agent works. The human asked in the session of this plan that a message is handled until the end of its execution, and that a message that cannot be handled is reported back as a blocker: nothing inside a running execution stops a message, because the container and the pi session live until the worker stops the platform, and a second push of the same branch updates the open pull request (R125, R128).

## What the DbC run showed

Step 1 of the issue ran the `dbc` skill on the contracts that 3g builds on: `ContainerAgent.run` with a message stream, by the door that the worker will use and not the command; `mission.execution.heartbeat`; `runtime.json` by each door; `Giver.pause`; the root between `execution.close` and `release`; `mission.evidence.add` and its redaction; and the arguments of `client pause`. Run on `main` at `9844cf0`, on 2026-12-12, on macOS and on Linux (`homelab`, R45). Probes: `.dev/dbc/slice-3g/probe.ts`. Report: `.dev/dbc/slice-3g/report.md` and `report-linux.md`. Probes: 25. Held: 21. Broken: 4. Invalid: 0. Clauses: 14, the same on both machines. The old probe files ran first, on `main` at `9844cf0`: slice 3d, Probes: 61. Held: 61; slice 3e, Probes: 71. Held: 71; slice 3f, Probes: 16. Held: 6. Broken: 10, the same as in the plan of 3f, because 3f is not built.

| # | Finding | Severity | Door of the fix | Where it is settled |
| - | ------- | -------- | --------------- | ------------------- |
| F110 | `evidence.add` redacts a file line by line (R74), so the body lines of a private key block are kept in the store: the begin and end lines become `redacted.secret.private_key`, and the base64 lines between them stay. `redactSecret` of the whole text removes the block. It holds for every evidence file of today: the output of a verification, "Agent output" and the error file. | breach | two-way | Its own pull request, issue #107 (D109), which records R148 |
| F111 | A message stream that its caller destroys, with or without an error, never ends the `run`: it waited 15 seconds until the probe stopped the agent. `pipe` ends the input of the session entry only on `end`. | gap | two-way | Fixed in the build: `ContainerAgent` ends the input when the stream closes in any way |

What held: a line written during a tool call enters the next request, and `run` resolves only when the stream ended and the agent settled; the event `agent_settled` reaches the event stream of the caller before `run` resolves, while the message stream is still open, so the worker can close it at the settle; a line after `agent_settled` and before the end starts a new turn, so only the moment at which the worker ends the stream decides when a message needs a round; `stop()` while the stream is open ends `run` with `error.agent.prompt.stopped` in 0.2 seconds and leaves no container; a text of 200,000 bytes whose JSON line is over 1 MiB ends the `run` with `error.agent.message.too_large`; a heartbeat leaves `runtime.json` as it was, and only the judge writes it; `runtime.json` refuses the key `message` by the reader, the writer and `validate`, so 3g needs its contract commit; a pause keeps every other key; the root is valid between `execution.close` and `release`; two evidences named `Message` of one execution are accepted; `client pause --config <file> -- <task>` takes the argument after `--`.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## What the review of pull request #109 found

The review read the plan against `main` at `9844cf0` and against `gh` 2.88.1.

| # | Finding | Severity | Door of the fix | Where it is settled |
| - | ------- | -------- | --------------- | ------------------- |
| F112 | The prompt of a `run` is one argument of the session entry, `podman exec … node <entry> … -- <prompt>`. Measured with Podman on macOS: `podman exec` refuses one argument of 131,072 bytes with `Argument list too long`, and takes 131,071, as Linux does (T112). A round whose prompt holds every waiting message fails with two texts of 64 KiB. | breach | two-way: an internal of the worker | Fixed in this plan: the prompt of a round holds a short frame and the first waiting message, and the worker writes the others into the stream of that `run` first (step 6). It narrows the words "the waiting messages as its prompt" of R159, approved by the human. |
| F113 | The redaction can make a text longer: `password="abcdefgh"`, 19 bytes, becomes 43. A text of 65,519 bytes became 144,143. A limit checked before the redaction stores a text that `validate` refuses. | gap | one-way, with R152 | Fixed in this plan: `Giver.message.add` checks `MESSAGE_TEXT_LIMIT_BYTE` on the redacted text, the text that it stores, as step 1 orders. `MessageInput.text` is the trimmed text, not empty. R152 says it, approved by the human. |
| F114 | `gh pr view <head>` gives the open pull request of the branch first, else the newest closed or merged one (`findForRefs` of `gh`), and exits with 1 both on a failure and on "no pull requests found". So `view({ repository, head })` cannot tell the pull request of this execution from an earlier one of the same branch, which R160 says must not stop a new execution. | gap | one-way: a contract of `GitHost` | Ruled: D112 amends R160, `view({ link })` |
| F115 | The worker stops the agent and the platform before it calls `close` (`#attempt` of `client/src/worker/coder.ts`). A `close` that refuses with `error.mission.message.waiting` then finds no agent for its round. | gap | two-way: an internal of the worker | Fixed in this plan: the platform stays until a `close` that is not refused ("Settled in this plan") |
| F116 | When the judge ends the execution at a heartbeat, at the deadline or for a lost heartbeat, the worker learns it from the answer, and `evidence.add` refuses an ended execution (R70). A message that the worker took and holds, for example during the verification, then gets neither `Message` nor `Undelivered message`. S9 said that it becomes `Undelivered message`. | gap | two-way: accepting a limit | Fixed in this plan: S9 says it, and "Known limits" lists it, as R149 accepts for a client that dies. R159 says it, approved by the human |

## Trials

They ran on 2026-12-12. macOS: Podman 5.5.1, Node 24.15. Linux, on `homelab`: Debian 13, rootless Podman 6.1.3, Node 24.17, under a load average of 4 to 7 from other work. The scripts and their output are in `.run/trial-slice-3g/`.

| # | Trial | Result |
| - | ----- | ------ |
| T110 | **Messages added and taken under the lock of R82.** 30 rounds; in each, 16 processes add one message each to the key `message` of one `runtime.json` by `withLock` of `client/src/lock.ts`, while a taker removes every message every 20 ms under the same lock. | **No message was lost or taken twice in any round,** on both machines: the taken messages and those left made the 16 each time. |
| T111 | **The cost of a `runtime.json` that holds messages.** `readRuntime`, with its check of a key that appears twice, on a file of 1, 10 and 100 messages of 1 KiB, 16 KiB, 64 KiB and 1 MiB each. | macOS: 10 texts of 64 KiB, 3 to 8 ms; 100 of 64 KiB, 0.17 to 0.21 s; 10 of 1 MiB, 0.23 to 0.32 s; 100 of 1 MiB, 3.6 to 5.1 s. Linux: 5 to 18 ms, 0.34 to 0.60 s and 0.42 to 0.55 s; 100 of 1 MiB did not end. `acquire` reads every `runtime.json` of the root (T103), so the size of the waiting messages adds to every `acquire`. |
| T112 | **The size of one argument of a command.** `node -e` started with one argument of 16 KiB to 1 MiB, then with 81,920 bytes of `é` and with the byte `0xFF`. | **Linux refuses one argument of 131,072 bytes with `E2BIG`, and takes 131,071.** macOS takes 256 KiB and refuses 1 MiB less 4 KiB. A byte that is no UTF-8 reaches Node as U+FFFD. So the text of `client message <task> <text>` is at most 131,071 bytes on Linux. |

### Not tried

- **A message during the real answer of a model,** which streams for seconds. The fake answers at once. T31 of slice 2 showed that a message then enters after the answer, as a new turn.
- **`gh pr view` against GitHub.** The fake `gh` answers the state of a pull request; layer 4a meets the real one.
- **The server.** A message of slice 7 is a row, and the heartbeat takes it in the transaction of R81.

## Scope

In scope:

- The contract commit: the key `message` of `runtime.json`, required (R40), with the form of R39 and the limits of R152; `Message`, `MessageInput`, `Giver.message.add` and `Heartbeat.message` (R154); the two rules of `execution.close` (R150); `GitHost.view` (R160); the error codes; `new task` writes `"message": []`; every example and fixture gains the key.
- The take of a message by the heartbeat of `FileMission`, and the evidence `Undelivered message` of `close`, of the judge and of the cleanup (R150).
- The worker: a stream for each `run`, a message into the stream that is in flight, the round, the evidence, and the state of the pull request before a round and before each publish (R149, R159, R160, R161).
- `client message --config <file> <task> <text>` (R153), with the redaction at the entry (R151).
- The fix of F111 in `ContainerAgent`.
- `e2e/client-message.test.ts`, new cases of `e2e/contracts.test.ts`, the fake `gh` that answers `gh pr view`, and the unit tests of R158.

Out of scope:

- The fix of F110: issue #107, before the build of 3g.
- A message to a task whose execution ended: the resume of layer 5b (S10).
- A message to an evaluation: layer 5a keeps the refusal (R36).
- A kind of message: one kind (R4 of slice 5).
- A limit of cost (plan ruling 58). A round calls the model again with no limit of cost (R162).
- A comment on the pull request with the answer of the agent: `GitHost` has `pr` and `view` only.
- A signal that wakes the heartbeat, option D of R35: it can join later with no change of a contract.

## The scenarios

Ruled as R159, in the form that the human asked for. A **round** is one more `run` of the same agent session, whose prompt holds the waiting messages, after which the guardrails, the verification and the publish run again, each with fresh counts (R161). The rounds of one execution are bounded by its deadline `visible_at` (R73, R81).

| # | When the message arrives | Can it be handled | What the worker does |
| - | ------------------------ | ----------------- | -------------------- |
| S1 | Before the first `run`: the fetch, the start of the platform | yes | It holds the message, and writes it first into the stream of the first `run` |
| S2 | During a `run` | yes | It writes it into the stream; pi takes it after the current tool call |
| S3 | After a settle, during the output check or the state check | yes | When a guardrail sends the work back, the `run` of the send-back takes it; when the guardrails pass, as S4 |
| S4 | During the verification | yes | The command in flight ends, and the rest are skipped. Then a round |
| S5 | During the publish: the bundle, the check, the push and the pull request | yes | The publish ends, because half a push cannot be undone. Then a round; its publish updates the same branch and the open pull request |
| S6 | After the pull request is made, before `close` | yes | A round, as S5. The worker takes the last messages before it closes, and `close` with no error refuses while a message of its execution waits, so the worker takes it and runs one more round (R150) |
| S7 | At a point where the worker would end with an error of the work: the verdict `blocker` or `remaining`, the limit of a guardrail, a verification that failed, a publish that was refused | yes | A round before the end: a waiting message can be the answer to a `blocker`, or the fix of a check. With no message, it ends as today |
| S8 | The pull request of this execution is merged or closed, seen before a round and before each publish | in part | The prompt of the round tells the agent the state. A question is answered in "Agent output". A new commit is never published: the execution ends `blocked` with `error.git_host.pr.terminal`, and the messages of that round are its blockers. To reopen the pull request or to give a follow-up task is a choice of a person (R160) |
| S9 | A stop: a pause, a signal, the limit of time (R73), a lost heartbeat, a lost lock (R136) | no | The stop path of 3d. Each message that waits, in the worker or in `runtime.json`, becomes the evidence `Undelivered message` of the execution (R150). When the judge ended the execution (R102), only the messages in `runtime.json` do: the worker can add no evidence to an ended execution, so a message that it holds loses its trace (F116) |
| S10 | After the execution closed: the task is `completed`, `blocked` or `paused` | not in 3g | `client message` refuses the task (R35). To continue the session is the resume of layer 5b, which keeps S8 |

The evidence `Undelivered message` is how 3g reports a blocker: the handoff of slice 5 lists them as blockers (plan ruling 10).

## One message

```
client message ──lock──▶ runtime.json  "message": [{ id, execution_id, text, created_at }]
                                          │
heartbeat (every 10 s) ──lock──▶ takes every message of its execution, in the same write (R38)
                                          │
worker ──▶ a run in flight: the stream ──▶ session entry ──▶ pi, after the current tool call
       ──▶ no run in flight: held for the next run, or a round (R159)
       ──▶ evidence "Message", file message/<message id>.txt (R149, R155)
       ──▶ a stop: evidence "Undelivered message" (R150)
```

1. **Add (R151, R153).** `client message` reads `client.json` and calls `Giver.message.add`, which trims the text, redacts it with `redactSecret` of the whole text (R131), and checks the limits of R152 on the redacted text, because the redaction can make a text longer (F113). Under the lock of the task it refuses a task that is not `executing`, or whose last execution does not run, and appends `{ id, execution_id, text, created_at }`.
2. **Take (R38).** The heartbeat of `FileMission`, under the same lock, after the judge: when `message` holds messages of its execution, it writes `runtime.json` without them, then the execution record with `heartbeat_at`, and gives them in `Heartbeat.message`, in the order of the list.
3. **Deliver (R159).** In a `run`, the worker writes each message as one line `{"text":…}` into the stream, in order. With no stream open, the message waits in the worker for the next `run` of the same agent, the first one and a send-back included; a `run` that starts writes the waiting messages first.
4. **Keep (R149, R155).** After it wrote a line, or gave a message as the prompt of a round, the worker adds the evidence `Message` with the file `message/<message id>.txt`, which `evidence.add` redacts (R26).
5. **Close the stream (R34).** At the first `agent_settled` after the start of the `run`, the worker ends the stream. A message that the session entry already read starts one more turn, and `run` resolves after it.
6. **A round (R159, R161).** When the guardrails passed, or the work ended with an error of S7, and a message waits, the worker checks the state of its pull request (R160), then calls `run` with the prompt of a round: why it runs, the state of the work (the exit code of each verification command, the link and the state of the pull request), and the first waiting message. It writes the other waiting messages into the stream of that `run` first, in order (step 3). The prompt is one argument of the session entry, at most 131,071 bytes (T112, F112): the frame holds no output of a command, and one text of R152 fits. Then the guardrails, the verification and the publish run again, with fresh counts.
7. **Close (R150).** Before `close`, the worker takes the last messages with one heartbeat; any message gives a round. `close` with no error refuses with `error.mission.message.waiting` while a message of its execution waits in `runtime.json`. `close` with an error moves each waiting message of its execution to the evidence `Undelivered message`, then ends the execution, in one lock; the worker first adds the same evidence for each message that it holds. The judge of R102 and the cleanup of R108 do as `close` with an error. `release` finds no message.

A message with the evidence `Message` was given to an agent of its execution. A message with the evidence `Undelivered message` reached no agent.

## The pull request in a terminal state (R160)

S8 holds for the pull request that this execution made or updated: the worker reads it by its link (D112), and before its first pull request the state is "no pull request yet". An earlier pull request of the same branch in a terminal state does not stop a new execution, which makes a new pull request as 3e does.

| State seen by `GitHost.view` | Before a round | At the publish of a round |
| ---------------------------- | -------------- | ------------------------- |
| `open`, or no pull request yet | The round runs | The publish of 3e: push, then `pr` updates the open one |
| `merged` or `closed` | The round runs, and its prompt says the state and that no new commit will be published | `HEAD` is the commit that the execution pushed last: nothing to publish, and the outcome follows the verification (as R118). A new commit: no push, and the execution ends `blocked` with `error.git_host.pr.terminal`, `{"link","state"}` |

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
| `message` | list of maps | `TEXT` with JSON, as `externals`; slice 7 rules a table | Required, an empty list when no message waits (R40). At most `MESSAGE_WAIT_LIMIT` items (R152). Not empty only while the task is `executing` or `paused` |
| `message[].id` | string | `TEXT` | `message_<ulid>`. Unique in the list |
| `message[].execution_id` | string | `TEXT` | An execution of the task that has not ended (R39) |
| `message[].text` | string | `TEXT` | Trimmed, not empty, at most `MESSAGE_TEXT_LIMIT_BYTE` bytes of UTF-8 (R152) |
| `message[].created_at` | integer | `INTEGER` | Epoch milliseconds, not before `started_at` of its execution |

An unknown key in a message is refused (R39). `contracts/src/v1/mission.ts`:

```ts
export interface Heartbeat {
	execution: Execution;
	status: TaskStatus;
	message: Message[];
}

export const MessageInput = z.strictObject({
	taskId: idOf("task"),
	text: trimmed().min(1),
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

`Message`, `{ id, execution_id, text, created_at }`, and `MessageText`, the trimmed text of R152, live with `TaskRuntime` in `contracts/src/v1/task.ts`. `Giver.message.add` parses the redacted text with `MessageText`, so the limit holds for the text that it stores (F113). `HeartbeatInput` and `CloseInput` do not change: `close` keeps its input, and its two rules depend on `error` (R150).

`contracts/src/v1/git-host.ts`:

```ts
export const PrState = {
	open: "open",
	closed: "closed",
	merged: "merged",
} as const;
export type PrState = (typeof PrState)[keyof typeof PrState];

export interface PrView {
	link: string;
	state: PrState;
}

export interface GitHost {
	readonly kind: GitHostKind;
	pr(input: PrInput): Promise<Pr>;
	view(input: PrViewInput): Promise<PrView>;
}

export const PrViewInput = z.strictObject({
	link: WebUrl,
});
export type PrViewInput = z.infer<typeof PrViewInput>;
```

`PrViewInput` is `{ link }`, the link that `pr` gave in this execution (D112). `GhGitHost.view` runs `gh pr view <link> --json state,url`, with no shell. The worker calls it only when its execution has a link, so it never asks for a pull request that does not exist. A failure is `error.git_host.pr.failed`, as `pr` (R128).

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
| The task is `executing` and no execution runs: between `acquire` and `execution.open`, or after `execution.close` | `error.mission.execution.missing`, `{"task"}` | 1 |
| The text is empty after the trim | `error.mission.input.invalid`, `{"path":["text"]}` (R79) | 1 |
| The text is over the limit after the redaction | `error.mission.message.too_large`, `{"limit":65536}` | 1 |
| `MESSAGE_WAIT_LIMIT` messages wait already | `error.mission.message.too_many`, `{"limit":100}` | 1 |
| An argument it does not know, a missing text, a text that starts with `-` with no `--` before it | the usage text | 2 |

The command does not wait for the worker, and gets no answer that the agent took the message (R35). The detail of an error never holds the text.

## Error codes

| Code | Where | When | Detail |
| ---- | ----- | ---- | ------ |
| `error.mission.execution.missing` | `client message` | The task is `executing`, and its last execution does not run. | `{"task"}` |
| `error.mission.message.too_large` | `client message`, `Giver.message.add` | The redacted text is over `MESSAGE_TEXT_LIMIT_BYTE`. | `{"limit"}` |
| `error.mission.message.too_many` | `client message` | `MESSAGE_WAIT_LIMIT` messages wait. | `{"limit"}` |
| `error.mission.message.waiting` | `execution.close` with no error | A message of the execution waits in `runtime.json` (R150). A refusal of `Mission`, never stored. | `{"execution"}` |
| `error.git_host.pr.terminal` | stored in `## Error` | A round left a new commit, and the pull request of the execution is merged or closed (R160). | `{"link","state"}` |
| `error.task.message.execution_unknown` | `validate` | A message names no execution of its task. | `{"message"}` |
| `error.task.message.execution_ended` | `validate` | A message names an execution that ended. | `{"message"}` |
| `error.task.message.unexpected` | `validate` | A message in a task that is not `executing` or `paused`. | `{"message"}` |
| `error.task.message.duplicated_id` | `validate` | Two messages with one id. | `{"message"}` |
| `error.task.message.before_started_at` | `validate` | `created_at` before `started_at` of its execution. | `{"message"}` |

The form of a column, a missing key and an unknown key keep the codes of the reader of slice 1. `validate` never reads the clock.

## Decisions

| # | Decision | Ruling | Door |
| - | -------- | ------ | ---- |
| D100 | **Who writes the evidence of a message, and when.** | **Ruled as R149, as recommended.** The worker, with `evidence.add`, right after it wrote the line into a stream or gave the message as the prompt of a round, as R38 says. Accepted: a client that dies between the take and the evidence loses the trace of the message (one heartbeat took 0.4 to 45 ms, T82). Refused: the heartbeat writes the evidence in its lock. | two-way |
| D101 | **A message that the heartbeat takes while no `run` is in flight.** | **Ruled by the table of R159, in the place of the recommendation**, which dropped a message that waits when the agent runs no more. The heartbeat always takes; the worker holds the message for the next `run` or starts a round; only a stop leaves it undelivered. `HeartbeatInput` does not change. | one-way, with R159 |
| D102 | **Where a message that is left is removed.** | **Ruled as R150, in the form that the human asked for:** the messages that are still in `runtime.json` at the close. `close` with no error refuses with `error.mission.message.waiting`; `close` with an error, the judge and the cleanup move them to the evidence `Undelivered message`, before they end the execution. This changes R38: `release` no longer removes a message. | one-way |
| D103 | **The redaction of the text.** | **Ruled as R151, as recommended.** `Giver.message.add` redacts the text with `redactSecret` of the whole text, at the entry (R131). | one-way |
| D104 | **The limits.** | **Ruled as R152, as recommended.** `MESSAGE_TEXT_LIMIT_BYTE`, 65,536 bytes, and `MESSAGE_WAIT_LIMIT`, 100, in `contracts/` (T111, T112). A text over the limit is refused, never cut. | one-way |
| D105 | **The command `client message`.** | **Ruled as R153, as recommended,** as under "The command". | one-way |
| D106 | **The form of the contract.** | **Ruled as R154, as recommended.** `giver.message.add({ taskId, text })` gives the `Message`; `Heartbeat` gains `message: Message[]`. | one-way |
| D107 | **The evidence of a message.** | **Ruled as R155, as recommended.** `Message`, with the file `message/<message id>.txt`. `Undelivered message` takes the same file (R150). | two-way |
| D108 | **The rules of `validate` for `message`.** | **Ruled as R156, as recommended:** the five codes of `validate` under "Error codes". | one-way |
| D109 | **F110.** | **Ruled: a pull request of its own, issue #107, before the build of 3g.** It records its change of R74 as R148. | two-way |
| D110 | **A new code for a message that the session entry refuses.** | **Ruled as R157, as recommended:** none. The limits of R152 keep every line under 1 MiB. | two-way |
| D111 | **The tests of what an E2E test cannot reach.** | **Ruled as R158, as recommended, with the case of S6 that the human approved:** `client/src/worker/inbox.test.ts`, of the module that holds the waiting messages and writes them into each `run`, with a new entry in `checks/e2e-first.json`; and a case of `client/src/mission.test.ts` for the refusal of `close` while a message waits, with one more sentence in its reason. | two-way. Level 2: `checks/e2e-first.json` |
| — | **The scenarios of a message.** | **Ruled as R159:** the table under "The scenarios". It changes R34 and plan ruling 55: a message after the settle reaches the agent by a round. | one-way |
| — | **The pull request in a terminal state.** | **Ruled as R160:** S8 holds for the pull request of this execution; `GitHost.view` and `error.git_host.pr.terminal`. | one-way |
| — | **The counts of the guardrails in a round.** | **Ruled as R161:** each round starts with fresh counts. This changes R91. | two-way |
| — | **The cost of a round.** | **Ruled as R162:** a known limit until the limit of cost of plan ruling 58. | two-way: accepting a limit |
| D112 | **Which pull request `GitHost.view` reads (F114).** | **Ruled as an amendment of R160, as recommended.** `view({ link })`, with the link that `pr` gave in this execution; `GhGitHost.view` runs `gh pr view <link> --json state,url`, and gives `{ link, state }`. The worker calls it only when its execution has a link, so "no pull request yet" needs no call, and the result is never nothing. Refused: `{ repository, head }` as R160 rules it, with a worker that compares the link, because `gh` picks the pull request of a branch by its own order and reads "none" from the standard error. | one-way: a contract of `GitHost` |
| D113 | **The verification of a round (found in the build, issue #125).** A round runs the verification again in the same execution, and R26 of slice 1 allowed one verification evidence for each command. | **Ruled as R167, option A with the change of the human:** the verification evidence holds `round`, 0 for the run before any round, and the outcome reads the last round only (R83 of slice 1). The output of a command of round `r` is `round/<r>/verification/<n>.txt`. Chosen in the build, for the approval of the human with the pull request: the file of "Agent output" that a close after round `r` adds follows the same rule, `round/<r>/output.md`. | one-way |

## Settled in this plan

Level 3 or two-way, listed for the report.

- **Every `run` of the worker gets a stream** (R36): the worker makes one `PassThrough` for each `run`, ends it at the first `agent_settled` that the event stream shows after the start of that `run`, and listens to its error. It reads the events from a `Writable` that writes each line to `event.jsonl`, as today, and watches the type of each line.
- **The inbox.** One module of the worker, `client/src/worker/inbox.ts`, holds the waiting messages, writes them into the stream of a `run`, gives them to a round, and gives the undelivered ones to the stop path.
- **The prompt of a round** is fixed in `client/src/worker/prompt.ts`, beside the prompts of a send-back.
- **A step in flight ends first.** A message never aborts a verification command or a publish: the worker checks for waiting messages between two steps.
- **The platform stays until `close` is accepted** (F115). Today `#attempt` stops the agent and the platform before `close`. In 3g the worker stops them after a `close` that is not refused, so that a refusal with `error.mission.message.waiting` still finds the session for its round. A stop still stops them at once.
- **F111.** `ContainerAgent` ends the input of the exec when the message stream closes in any way, and treats an error of the stream as its end. The probe of F111 is its check.
- **Every writer of `runtime.json` writes `message`:** `acquire`, the move of `release`, the judge, the cleanup, `pause` and `new task`. A writer that does not own the key keeps it as it read it. The moves of `FileMission` today build `{ status, ...lease }`, so they change.
- **The order of the writes:** the take writes `runtime.json` without the messages, then the execution record; `close` with an error writes each evidence `Undelivered message`, then `runtime.json` without the messages, then the ended execution. A reader between two writes sees a valid root.
- **The constants** `MESSAGE_TEXT_LIMIT_BYTE` and `MESSAGE_WAIT_LIMIT` live in `contracts/`. No constant becomes a parameter: an E2E test waits for a heartbeat of 10 seconds.
- **The redaction at the entry** uses `redactSecret` of the whole text.

## Tests, written first

`e2e/client-message.test.ts`, a new suite in the setup of `e2e/client.test.ts`, with the fake model provider, the fake `gh`, real Git and Podman. The happy case comes first (`checks/happy-case-first.ts`). A step that waits for a message lasts 25 seconds, so that one heartbeat of 10 seconds falls inside it.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case (S2). `client run` on one task; at the start of a tool call of `sleep 25`, `client message <task> "use the v2 endpoint"`. | The command prints the three ids, exit 0. The request after the tool call holds the text. After the heartbeat, `runtime.json` holds `"message": []`. The execution has the evidence `Message` whose file holds the text. The task ends `completed`, and `validate` accepts the root. |
| 2 | Edge case, a task that cannot take a message: unknown, `available`, `paused`, `completed`, an `executing` task whose last execution ended, written as the root is between `close` and `release`, and a text empty after the trim, over 64 KiB, under 64 KiB but over it after the redaction, and the 101st message that waits. | Exit 1 with the code of "The command", one line, no text in the detail; `runtime.json` unchanged. |
| 3 | Edge case, a message during the verification (S4): a verification command of `sleep 25`, and two messages of 64 KiB each sent during it. | A round runs: one more request holds both texts, in order, the verification runs again, and one pull request is made, after the round. Each message has the evidence `Message`, and the task ends `completed`. |
| 4 | Edge case, a message during the publish (S5): the fake `gh` takes 25 seconds to make the pull request. | The pull request is made, then a round, then its publish updates the same pull request. |
| 5 | Edge case, a pull request in a terminal state (S8), on two tasks: on each, a message is sent while the fake `gh` takes 25 seconds to make the pull request, and the fake then answers `merged` to `gh pr view`. On one task the message asks a question, on the other it asks for a change. | The question: the round runs, nothing is pushed, and the task ends `completed`. The change: the agent commits, nothing is pushed, and the execution ends `blocked` with `error.git_host.pr.terminal`. |
| 6 | Edge case, a message that waits when the task is paused (S9). | The execution has the evidence `Undelivered message` with the text, and no `Message`; `runtime.json` holds `"message": []`; `validate` accepts the root after each write. |
| 7 | Edge case, an error of the work with a message (S7): a verification that fails, and a message sent during it. | A round runs before the end; the agent fixes the file, and the task ends `completed`. |
| 8 | Edge case, a text that holds a private key block of several lines, and one that starts with `-`, sent after `--`, then with no `--`. | No line of the block is in `runtime.json`, in a request to the fake, in the session file or in the evidence; the text with `-` after `--` arrives as written; with no `--` the command prints the usage text and exits with 2. |
| 9 | Edge case, two messages in one heartbeat period. | Both enter, in the order of the commands, and each has its evidence. |

`e2e/contracts.test.ts` gains: `new task` writes `"message": []`; `validate` refuses a `runtime.json` with no `message`, and each break of "Error codes" and of the form; `validate` accepts the example with a message.

Unit tests of R158: `client/src/worker/inbox.test.ts` holds S1 and S3, a message held for the next `run`, because a test cannot put a heartbeat between two `run` calls (R102); `client/src/mission.test.ts` holds S6, the refusal of `close` while a message waits, because a test cannot put `client message` between the last take and `close`. F111 has no test: no program destroys the stream, and its probe is its check.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/task.ts`, `contracts/src/v1/mission.ts`, `contracts/src/v1/runtime.ts`, `contracts/src/v1/directory.ts`, `contracts/src/v1/git-host.ts`, `contracts/src/command.ts` | The contract of "The contract", the rules of `validate`, `new task`, the constants and the error codes. Its own commit. |
| `contracts/example/*/task/*/runtime.json` | `"message": []`, and one example with a message that waits. |
| `checks/e2e-first.json` | The entry of `client/src/worker/inbox.test.ts`, and one more sentence in the reason of `client/src/mission.test.ts` (R158). |
| `.agents/plans/kanthord/1-file-based-contract.md` | R60, "The runtime file" and "The root": the key `message`, and the heartbeat that writes `runtime.json` when it takes a message. |
| `.agents/plans/kanthord/3-worker-and-client.md` | The status of 3g. |
| `docs/vocabulary.md` | `message`: also the record in `runtime.json` that `client message` writes and the heartbeat takes; `round`: one more `run` of the same session for the messages that came after the settle. |

The pull request of this plan changes `.agents/plans/kanthord.md` (plan ruling 55), `.agents/plans/kanthord/3-worker-and-client.md` (R149 to R162, the layer 3g, "One shot and with messages", "One execution") and `.agents/plans/kanthord/5-dogfooding.md` (the hold time). `AGENTS.md`, `package.json` and the workflows do not change. No dependency is added (`AGENTS.md` rule 8).

## Steps

1. Run the `dbc` skill on the contracts that 3g builds on. → Done: F110 and F111.
2. Run the trials. → Done on macOS and Linux: T110 to T112.
3. The human rules the decisions. → Done: R149 to R162, and D109. D112, from the review of pull request #109, amends R160.
4. Wait for the fix of F110 (issue #107). → Done: merged in #108. Open the issue, and the branch `feat/#<issue>-message-to-a-task` in a worktree under `.dev/`, on `main` after 3f if 3f merged first.
5. Write `e2e/client-message.test.ts`, the new cases of `e2e/contracts.test.ts`, the change of the fake `gh`, and the unit tests of R158. They fail. Commit nothing yet.
6. Change the contract and every `runtime.json` of the examples and the tests. Commit it on its own, so that it is green.
7. Build the take, the two rules of `close`, the worker side with the round, `GitHost.view`, `client message` and the fix of F111, until every case passes. Commit the tests with the code that makes them pass.
8. Run `.dev/dbc/slice-3g/probe.ts` again: the probes of F111 turn round to held, and the probe of the key `message` turns round to the contract of 3g. Run `node --run check` on `homelab`.
9. Report in the shape of rule 7, and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases of `e2e/client-message.test.ts` pass on macOS and on Linux.
- The human approved the contract.
- The pull request is merged.

## Known limits

- **A message waits up to one heartbeat period,** 10 seconds, and the command gets no answer that the agent took it (R35).
- **A round has no limit of cost** (R162): only the deadline of the task, 3600 seconds after `acquire`, bounds the rounds, and each round needs a message of a person.
- **A client that dies between the take and the evidence** loses the trace of the message (R149). The cleanup of R108 finds no message: the take removed it.
- **A message that the worker holds when the judge ends the execution** loses its trace in the same way (F116): at the deadline or for a lost heartbeat, `evidence.add` refuses the ended execution.
- **The evidence `Message` says that the worker gave the message, not that pi took it.** A turn that fails, or a stop, after the write ends the session before pi takes the line. The session file holds what pi took.
- **A command of the agent can read the input of the session entry** and take a message before it (F34, the known limit of 2f).
- **An agent gets `redacted.secret.<kind>` in the place of a secret that a person pasted** (R151).
- **The state of a pull request is read before a round and before a publish.** A pull request merged during the push of a round is updated by that push, and the next round sees the state.
