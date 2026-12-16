# Slice 3d: stop, pause, heartbeat and limit of time

Status: built, in issue #98. "What the build found" names where the build differs from this plan. Planned in issue #88, against `main` at `15b0be2`, on 2026-12-11. Every decision is ruled, as recommended: D55 as R100, D56 as R101, D57 as R102, D58 as R103, D59 as R104, D60 as R105, D61 as R106, D62 as R107, D63 as R108, D64 as R109 and D65 as R110, and F80 and F81 are accepted as known limits by R111. The rulings are in `3-worker-and-client.md`. Not started. It needs 3b ("Layers" of `3-worker-and-client.md`). Layer 3a is built (#86). Layer 3b was not built when this plan was written, so what needs the code of 3b is marked **after 3b**; it merged in #90 before this plan did, and step 4 reads its code. The plan of 3c merged in #87; 3c and 3d both change the worker, so the second of the two builds rebases on the first. The trials ran on macOS and on Linux.

`3-worker-and-client.md` holds the rulings of slice 3 that this plan builds on: R3, R23, R35, R36, R70, R73, R76, R79, R81 and R82 first, and its "Notes for layer 3d and slice 7". `Mission`, `FileMission`, the lock of a task and `client run` are in `3b-mission-and-first-task.md`, `ContainerPlatform` and `ContainerAgent` in `3a-platform-and-agent.md`, and `runtime.json`, the moves and the pause in `1-file-based-contract.md`.

## Result

A running execution stops in three ways, and each one goes through the one `stop()` path of R3 and plan ruling 52: the agent first, then the platform, then `execution.close` and `release`.

- **A signal** to `client run`: `SIGTERM`, `SIGINT` or `SIGHUP`. The execution ends with `error.execution.client.stopped`, and the task becomes `blocked`.
- **A pause:** `client pause --config <file> <task>` moves the task to `paused` under the lock of R82, through `moveStatus`. The worker learns it at its next heartbeat, stops, and ends the execution with `error.execution.task.paused`. The task stays `paused` (R64 of slice 1).
- **The limit of time:** `acquire` writes the deadline `visible_at`, `LEASE_LIMIT_SECOND` (3600) after the take, with `worker_id`, into `runtime.json`. A heartbeat after the deadline ends the execution with `error.execution.limit.time`, and the task becomes `blocked`.

The heartbeat, `mission.execution.heartbeat`, writes `heartbeat_at` on the execution every `HEARTBEAT_PERIOD_SECOND` (10), and gives back the execution and the status of the task (R35, R81). An execution with no heartbeat for `HEARTBEAT_GRACE_SECOND` (60) is lost, and ends with `error.execution.heartbeat.lost`. A client that starts again removes the containers that its workers left, by their label, and ends the executions and releases the tasks that they left, by `worker_id`. No container is left after any of these.

## Why

Before 3d, nothing ends a worker that works too long, nothing tells it that a person paused its task, and a client that dies leaves its task `executing` and its container running (`3a-platform-and-agent.md`, "Known limit"; `3b-mission-and-first-task.md`, "Known limits"). Layer 3f, the client that stays, and 3g, the message, both need the heartbeat (R36). Slice 4 needs the limit of time, so that an evaluation never hangs on one task.

## What the DbC run showed

Step 1 of the issue ran the `dbc` skill on the contracts that 3d changes or builds on: `runtime.json` (`readRuntime`, `writeRuntime`), `moveStatus` and the pause of slice 1, the cleanup of a dead worker, `outcomeOf` after a pause, the execution record, and the stop of 2a as layer 3a built it (`agent run` and a signal, `agent stop`, `ContainerPlatform.stop()`). `Mission` of 3b was not built yet, so only the code of `main` at `15b0be2` ran. Run on `main` at `15b0be2`, on 2026-12-11, on macOS. Probes: `.dev/dbc/slice-3d/probe.ts`. Report: `.dev/dbc/slice-3d/report.md`. Probes: 57. Held: 53. Broken: 4. Invalid: 0. Clauses: 18. On Linux, on `homelab` (R45), the same probes (`.dev/dbc/slice-3d/report-linux.md`): Probes: 57. Held: 54. Broken: 3. Invalid: 0. Clauses: 18. The same causes broke, but for F81, whose probe held there: the container existed at 150 ms, so the stop landed, and the run then ended with `error.container.engine.unavailable`. F83 gives `error.container.command.killed` on Linux.

The old probe files ran first: `.dev/dbc/slice-1/probe-3b.ts`, 99 probes, 76 held and 23 broken, the same as in the plan of 3b, because 3b is not built; `.dev/dbc/slice-2a/probe.ts`, 98 probes, all held.

| # | Finding | Severity | Door of the fix | Where 3d settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F80 | A signal in the first 150 ms of `agent run`, while Node loads its modules, ends it by the default action of the signal: no error line, and no container. Both machines. | gap | two-way | Accepted as a known limit by R111; R106 puts the handlers of the client before its first write |
| F81 | `agent stop <name>` before the container exists is refused with `error.container.name.unknown`, and the agent run goes on to its end (macOS). | breach | two-way to accept | Accepted as a known limit by R111: the refusal tells the caller, and the client stops in its own process |
| F82 | After a `SIGKILL` of `agent run`, the agent keeps working and calls the model until it settles: 3 requests of 3 in 8 seconds. The container stays. Both machines. | known gap | two-way | R108, R109 |
| F83 | A `run` that a stop of its platform ended throws `error.container.engine.unavailable` on macOS and `error.container.command.killed` on Linux. | gap | two-way | R104 |

What held: `runtime.json` refuses `worker_id`, `visible_at` and `heartbeat_at`, by the reader and by `writeRuntime`, and the execution record refuses `heartbeat_at`, by the reader and by `Execution.parse`, so 3d needs its contract commit; a key that appears twice, also as `st\u0061tus`, is refused; each status survives `writeRuntime` and `readRuntime`; a giver pauses only from `executing` and `available`, and a second pause, `pending`, `blocked`, `completed` and a pause by the worker are refused; a resume and a discard of a paused task are refused while its execution runs; the cleanup of a dead worker keeps the root valid after each of its two writes, for `executing` and for `paused`; an execution that a pause ended with no error, on a task with no command, is `completed`, and `blocked` with an error, so the stop must write one; `validate` does not read the clock; a signal 300 ms or more after the start of `agent run`, and two signals, end it with `error.agent.prompt.stopped`, in 0.2 to 1.2 seconds, with no container; every container of an agent run carries the label `io.kanthord.agent.name`, also with no name; `ContainerPlatform.stop()` during or before `start()` leaves no container.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## Trials

They ran on 2026-12-11. macOS: Podman 5.5.1 (machine 5.5.2), Git 2.50.1, Node 24.15 with SQLite 3.51.3. Linux, on `homelab` (R45): Debian 13, Linux 6.12, rootless Podman 6.1.3, Git 2.47.2, Node 24.17 with SQLite 3.53.0. Both with the image of `main` at `15b0be2`, built on each machine. Each result held on both machines, except where the table says otherwise. The scripts and their output are in `.run/trial-slice-3d/`. Every value of a credential was made up.

| # | Trial | Result |
| - | ----- | ------ |
| T80 | **A stop of the platform during a command of the verification.** A container with `--init` and `sleep infinity`, a `podman exec` of `sleep 600`, of a command that ignores `SIGTERM`, and of a tree of children; then `podman stop --time 10`. | **The stop took 150 to 210 ms, and each exec ended 170 to 230 ms after it, with 125,** the command that ignores `SIGTERM` included: the processes of an exec die with the namespace of the container. No container was left. **Linux: the same times, 133 to 154 ms and 154 to 174 ms, but the exec ended with 137, not 125.** With R85, `Platform.run` then asks Podman, finds no container, and throws `error.container.engine.unavailable` (F83). |
| T81 | **A pause against the release of the worker, 40 rounds each,** two processes with the real `moveStatus`, `readRuntime` and `writeRuntime`: the giver pauses after 0 to 5 ms, and the worker ends the execution and moves the status after 3 ms. | **With no lock:** in 33 rounds the giver was told "paused" and the task ended `completed`, and in 7 rounds the task stayed `paused` after the worker had gone, with an execution that ended as `completed`, which no move leaves: neither a resume nor a discard (R58, R63 of slice 1). **With the lock of R82:** 23 rounds paused first, and the release then moved `paused` to `completed`; 17 rounds released first, and the pause was refused. Every root passed `validate`, and no answer of the giver was false. Linux: 31 and 9 with no lock, 19 and 21 with the lock, the same shape. |
| T82 | **The heartbeat and a synchronous step.** A timer of 1 second against a step of 0.5, 2 and 5 seconds; a `SIGTERM` from another process during a step of 3 seconds; the synchronous steps of the client, measured; one heartbeat of the file-based form. | **The longest gap between two ticks is the step plus the period:** 1.0, 2.5 and 5.5 seconds. **The handler of the signal ran when the step ended,** 3 seconds after its start. `readDirectory` of a root of 100, 1,000 and 5,000 tasks, half of them with an ended execution: 30 ms, 0.26 s and 1.9 s. `redactSecret` of 1 MiB and 4 MiB of a command output: 51 and 174 ms. **One heartbeat** (lock, read `runtime.json` and the execution record, write the record by a rename, unlock): 0.7 ms with no evidence, 1.8 ms with 100 evidence ids, 11.5 ms with 1,000, and 45 ms at worst. **Linux is slower for the root and the redaction:** `readDirectory` 61 ms, 0.47 s and 3.0 s; `redactSecret` 95 and 325 ms; one heartbeat 0.4, 1.9 and 15.6 ms. The gaps and the late handler are the same. |
| T83 | **The cleanup after a `SIGKILL`.** `agent run --name` with a tool call of 4 seconds, then a second one, then a text; a `SIGKILL` at the first tool call; the containers listed by the label and removed by `podman rm --force`, at once and after 15 seconds. | **The `podman exec` process of the host outlived the `SIGKILL`,** because `ContainerAgent` starts it in its own process group. **With no cleanup the agent ran its whole script:** 3 requests to the fake after 15 seconds (F82). **The list by the label took 63 to 93 ms, and `podman rm --force` 87 to 111 ms,** after which no container was left, and the `podman exec` process of the host ended with it (in one run on macOS, more than 1 second later). Linux: the same, with 74 to 95 ms and 147 ms. |
| T84 | **`podman run --timeout 5`** on a container with `--init`, `--rm` and `sleep infinity`, with an exec of `sleep 600`. | **The container ended 6.0 seconds after its start, the exec with 137, and `--rm` removed it.** `podman inspect` shows the timeout next to the stop limit. Linux: ended after 5.4 seconds, the same. A container that no client ends can end by itself. |
| T85 | **The heartbeat and the judge in SQLite,** with `node:sqlite`. | **One statement gives the heartbeat and the status of the task:** `UPDATE execution SET heartbeat_at = … WHERE id = … AND worker_id = … AND ended_at IS NULL AND coalesce(heartbeat_at, started_at) >= … RETURNING …, (SELECT status FROM task WHERE task.id = execution.task_id) AS status` gave the row and the status, `-2` after a pause, and nothing for another worker and after the grace. `UPDATE … FROM task … RETURNING task.status` is refused: `no such column: task.status`, as the notes of slice 3 say, but a subquery in `RETURNING` is not. The judge is two `UPDATE … RETURNING` in one transaction: the execution, then the task. `acquire` is one `UPDATE … WHERE id = (SELECT … LIMIT 1) AND status = 1 RETURNING …`, and a second one gives nothing. Linux, SQLite 3.53.0: the same answers. |
| T86 | **A `SIGINT` to the process group of a client,** as a terminal sends it for Ctrl-C. The client has a handler, and starts a `podman exec` in its group, a `podman exec` in a group of its own, and a host child in its group. | **The `podman exec` in the group of the client and the host child died with `SIGINT`; the command in the container kept running.** The `podman exec` in its own group lived on. Linux: the `podman exec` in the group ended with 1, and its command in the container kept running, the same. So a Ctrl-C makes a command of the verification look as if it failed, unless `Platform.run` starts its exec in a group of its own, as `ContainerAgent` does. |
| T87 | **A fetch into the repository copy that a stop ends.** A copy with `preciousObjects`, a remote with 400 MB of new objects; `SIGTERM` and `SIGKILL` after 0.5 and 3 seconds; then the next fetch. A second script ends the process alone, or its process group. | **The copy stayed valid each time:** `main` unchanged, `git fsck` clean, no temporary file and no lock file left, and the next fetch completed in 32 to 34 seconds. **A kill of the `git fetch` process alone left the two helpers of the remote side running for 3.3 seconds;** a kill of its process group ended them in 0.5 seconds. Linux: the same, with the next fetch in 37 seconds, 3.1 seconds and 0.5 seconds. A `SIGINT` from a non-interactive shell did not reach a job in the background, so that case proved nothing. |
| T88 | **A pause during the agent and during the verification,** with the real `ContainerPlatform`, `ContainerAgent`, the fake model provider, and a loop that reads `runtime.json` every second as the heartbeat would. | **During the agent:** the `run` ended with `error.agent.prompt.stopped` 1.06 seconds after the pause, and the platform was gone after 1.24 seconds. **During a verification command,** `sleep 600` by `podman exec` in its own group: the exec ended with 125 after 0.50 seconds, and the platform was gone after 0.57 seconds. No container was left, and the fake had one request. **Linux: 0.31 and 0.61 seconds during the agent; the exec ended with 137 after 0.64 seconds, and the platform was gone after 0.81 seconds.** |

### Not tried

- **D1 and PostgreSQL.** T85 ran on SQLite 3.51.3 only. D1 runs SQLite; PostgreSQL has a subquery in `RETURNING` too. Slice 7.
- **A network file system** for the root (as 3b).
- **A clock that jumps.** The judge compares stored times with the clock of the reader (R73). A change of the clock of the machine by more than the grace can make an execution lost.

## Scope

In scope:

- The contract commit (D58): `runtime.json` gains `worker_id` and `visible_at`; the execution record gains `heartbeat_at`; the rules of `validate` that pair them; `Heartbeat` and `HeartbeatInput` in `contracts/src/v1/mission.ts`; the interface of a giver (D55); `ContainerPlatformParams` gains `worker` and `timeLimitSecond` (D63, D64); the new error codes (D59, D60). Changes R60 of slice 1 and R40.
- `mission.execution.heartbeat` of `FileMission`, with the judge of the file-based form (D56, D57). **After 3b.**
- The stop of the worker and of the client: the one `stop()` path, the reason of a stop, and its code (D59, D61, D62). **After 3b.**
- `client pause --config <file> <task>` (D60). **After 3b.**
- The cleanup of a client that starts again (D63), and the time limit of a container (D64). **After 3b** for the client part.
- `e2e/client-stop.test.ts`, and new cases of `e2e/contracts.test.ts`.

Out of scope:

- A message, and `message` of `runtime.json` and of `Heartbeat` (3g).
- `client stop`, the process id of the client, and a client that stays (3f). In 3d a signal reaches `client run` from a terminal or from a script that knows its process.
- An actor that ends a task whose client never starts again (D57). Slice 7 builds the judge of the server.
- A limit of cost (plan ruling 58) and the handoff of an execution that stopped (slice 5).
- A command that gives a paused task back to `available`: a hand edit until layer 5c ("Left to the layer plans").

## The stop path

R3 and plan ruling 52, as the worker of 3d runs them. **After 3b.**

1. **A reason comes in.** One of five: a signal to the client, a heartbeat whose answer has the status `paused`, a heartbeat whose answer has a status other than `executing` and `paused`, a heartbeat whose answer is an execution that ended (the judge ended it), or no heartbeat answer for `HEARTBEAT_GRACE_SECOND`. The first reason wins; a later one changes nothing.
2. **A call of `Mission` in flight ends first** (R3). After `acquire` gave a task, the worker still opens an execution, so that the task can end `blocked` (R70).
3. **The step in flight ends.** The worker calls `stop()` of the agent and then of the platform (R3, T42, T80). A fetch on the host ends by a signal to its process group (T87). A step that has not started does not start.
4. **The evidence that exists is added:** each command of the verification that ended, and the output file when `run` gave one (3b). Not for a lost execution: its record is closed.
5. **`execution.close`** with the code of the reason, whatever the step threw (D59, F83), and **`release`**. Not for a lost execution: the judge did both (D57).
6. **The client prints the line of the execution** (R78) and, for a signal, ends when every worker ended (D61).

Every child process of the client starts in a process group of its own: `podman exec` of `ContainerAgent` (today), of `Platform.run` (after 3b), and host Git. A Ctrl-C then reaches only the client, whose handler starts the stop path (T86).

## The heartbeat (D56, D57)

**After 3b.** The worker starts a timer after `execution.open`, on the main thread, every `HEARTBEAT_PERIOD_SECOND`, and ends it after `execution.close`. Each tick calls `mission.execution.heartbeat({ executionId })`.

`FileMission` runs one step under the lock of the task (R81, R82), and gives back what it changed:

1. Read `runtime.json` and the execution record. An unknown execution is `error.mission.execution.unknown`, and one that another worker opened `error.mission.task.not_held` (R79).
2. An execution that ended comes back as it is, with no write.
3. **The judge (D57).** Now, by the clock of `FileMission`, at or after `visible_at`: close the execution with `error.execution.limit.time`. Else, later than `HEARTBEAT_GRACE_SECOND` after `heartbeat_at`, or after `started_at` before the first heartbeat: close it with `error.execution.heartbeat.lost`. Then, in the same lock, the moves of `release`: `executing` to `blocked`, `paused` stays, and `worker_id` and `visible_at` leave `runtime.json`. The execution record is written first, so the root is valid between the two writes (the DbC run).
4. Else write `heartbeat_at` = now into the execution record, by a rename.
5. Give back `{ execution, status }`: the record as it is now, and the status of the task.

The worker reads the answer:

| Answer | What the worker does |
| ------ | -------------------- |
| `execution.ended_at` is set | It stops, and calls neither `close` nor `release`: the execution is lost (R73). |
| `status` is `paused` | It stops, closes with `error.execution.task.paused`, and releases: no move, and the lease columns leave (R64 of slice 1). |
| `status` is `executing` | It goes on. |
| any other status | A hand edit broke the contract. It stops, closes with `error.mission.task.not_executing` (R79), and releases. |
| the call throws | It tries again every second. After `HEARTBEAT_GRACE_SECOND` with no answer it stops, and tries `close` with `error.execution.heartbeat.lost` and `release` once; a refusal is ignored (R73). |

- Since the judge runs at the heartbeat, the worker has no timer of its own for the deadline, and `acquire` gives the `Task` alone, as R70 rules. A worker stops at most one period after its deadline.
- The timer runs on the main thread, so a tick proves that the loop of the worker runs. Every synchronous step delays it by its own length (T82). The longest steps that 3d knows: `readDirectory` in `acquire`, 1.9 to 3.0 seconds for 5,000 tasks, and the redaction of a command output of 4 MiB, 0.17 to 0.33 seconds. Both stay under half of the grace, 30 seconds (R73).
- For the server of slice 7, one statement does step 1 to 5 with a subquery in `RETURNING`, and the judge is two `UPDATE … RETURNING` in one transaction (T85). The question of the notes of slice 3 needs no batch.

## The columns (D58)

The contract commit of 3d. The version stays 1, because no root is published yet (as R40 argues).

`runtime.json` of a task that a worker holds:

```json
{
	"version": 1,
	"status": 2,
	"worker_id": "worker_01KC4Z6W8X2Y4Z6A8B0C2D4E6F",
	"visible_at": 1765402168000
}
```

| Column | Type in the file | Type in SQLite | Rule |
| ------ | ---------------- | -------------- | ---- |
| `worker_id` | string | `TEXT` | Optional. `worker_<ulid>`. Present with `visible_at`, and absent with it. |
| `visible_at` | integer | `INTEGER` | Optional. Epoch milliseconds, at most 8640000000000000. The deadline of the task. |

The execution record gains one column:

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `heartbeat_at` | frontmatter | integer | `INTEGER` | Optional. Epoch milliseconds. Absent until the first heartbeat. Not before `started_at`, and not after `ended_at`. |

The rules of `validate`, each with its error code:

| Rule | Code |
| ---- | ---- |
| `worker_id` and `visible_at` come together. | `error.task.worker_id.without_visible_at`, `error.task.visible_at.without_worker_id` |
| A task `executing` holds the lease columns. | `error.task.worker_id.missing` |
| A task holds the lease columns only while `executing` or `paused`. | `error.task.worker_id.unexpected` |
| An execution that runs was opened by the worker of the lease: its task holds the lease columns, with its `worker_id`. | `error.execution.worker_id.not_holder` |
| `heartbeat_at` is not before `started_at` and not after `ended_at`. | `error.execution.heartbeat_at.before_started_at`, `error.execution.heartbeat_at.after_ended_at` |

- `validate` never reads the clock: a deadline that passed is valid in a file. Only the judge reads the clock.
- `acquire` writes the lease columns with the move to `executing`, in one write. `release`, the judge, the cleanup and a move to `discarded` remove them. A move of the giver from `executing` to `paused` keeps them, and a hand edit of the giver from `paused` to `available` removes them, or `validate` refuses the file.
- Every writer follows the table, and `validate` checks the result. The move function gives a status, and no new function of the contract gives a whole `runtime.json`.
- **R60 of slice 1** reads: the content of `runtime.json` is `version`, `status`, and `worker_id` and `visible_at` while a worker holds the task. "No file holds the time of a heartbeat" goes: the execution holds `heartbeat_at` (R81). "The root" of slice 1 changes the same way: a heartbeat reads `runtime.json` and writes the execution record, and writes `runtime.json` only when the judge ends the execution.
- **R40** reads, after 3g: `runtime.json` holds `version`, `status` and `message`, which are required, and the two lease columns, which are absent while no worker holds the task. A missing lease column means that no worker holds the task: it is a state, not a default, as `ended_at` of an execution.
- The examples gain `worker_id` and `visible_at` in the `runtime.json` of each task that is `executing`, and `heartbeat_at` in an execution.

## The interfaces (D55, D56)

For `contracts/src/v1/mission.ts`:

```ts
export const HeartbeatInput = z.strictObject({
	executionId: idOf("execution"),
});
export type HeartbeatInput = z.infer<typeof HeartbeatInput>;

export interface Heartbeat {
	execution: Execution;
	status: TaskStatus;
}

export interface MissionExecution {
	open(input: OpenInput): Promise<Execution>;
	close(input: CloseInput): Promise<Execution>;
	heartbeat(input: HeartbeatInput): Promise<Heartbeat>;
}

export const PauseInput = z.strictObject({
	taskId: idOf("task"),
});
export type PauseInput = z.infer<typeof PauseInput>;

export interface Giver {
	pause(input: PauseInput): Promise<TaskRuntime>;
}
```

- `Heartbeat` gains `message` in 3g (R38). `execution` is the record after the step (R81).
- `Giver` is ruled by D55, as R100. Its implementation is `FileGiver`, in `client/`, created from `mission` of `client.json` with no worker. It shares the one step "check and change under the lock" of `FileMission` (R82). `pause` gives back `runtime.json` as it wrote it; a task that is `paused` already comes back with no write. 3g adds `message.add` to it (R44).

## `client pause` (D60)

**After 3b.**

```
node --run client -- pause --config <file> <task>
```

- It reads `client.json` as `client run` does, and calls `pause` of the giver on the root of `mission`.
- `executing` or `available` becomes `paused`, under the lock, through `moveStatus` with the mover `giver`. `paused` stays, with no write. Every other status is refused by the move function, with its code.
- The standard output holds one line of JSON: `{"task_id":"task_<ulid>","status":"paused"}`.
- Exit 0 when the task is `paused`. Exit 1 with one error line in the form of `validate`: the codes of `client.json` (R79), the code of the move function, or `error.mission.task.unknown` with `{"task":<id>}` for a task that the root does not hold. Exit 2 with the usage text.
- It does not wait for the worker: the worker learns the pause at its next heartbeat, within `HEARTBEAT_PERIOD_SECOND`, and stops in about one second (T88). The command gets no answer that the agent stopped (R35).

## The cleanup of a client that starts again (D63, D64)

**After 3b.** `client run` does it after it reads `worker.json`, and before the first `acquire`, for each worker id of `worker.json`:

1. **The containers.** `ContainerPlatform` labels its container `io.kanthord.worker.id=<worker id>`, from `ContainerPlatformParams.worker`. The factory lists the containers with that label and removes them with `podman rm --force` (T83: 0.2 seconds). The containers go first, because the agent of a dead client goes on calling the model (F82).
2. **The executions.** For each task whose `runtime.json` names the worker, under its lock: an execution of that worker that runs is closed by the rule of the judge, with `error.execution.limit.time` after the deadline, and `error.execution.heartbeat.lost` before it. A task `executing` with no execution of that worker, left between `acquire` and `execution.open`, gets one execution that is opened and closed with `error.execution.heartbeat.lost`, as R70 does for a refusal before the agent starts. Then the moves of `release`.
3. **The line.** The client prints the line of R78 for each execution that it ended.

- The session file, the events and the working directory of a left execution stay in the directory of the client, never published (R84). A later resume needs them (plan ruling 60).
- **The time limit of a container (D64).** `ContainerPlatformParams` gains the optional `timeLimitSecond`, and `ContainerPlatform` passes it as `podman run --timeout` (T84). The factory gives `LEASE_LIMIT_SECOND + HEARTBEAT_GRACE_SECOND`, 3660 seconds, so that the worker and the judge always act first, and a container that no client ends dies after it. `agent run` gives none.

## Error codes (D59, D60)

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.execution.client.stopped` | A signal to the client stopped the execution. | `{"signal":"SIGTERM"}` |
| `error.execution.task.paused` | A pause stopped the execution. | none |
| `error.execution.limit.time` | The judge found the deadline passed (R73). | `{"visible_at":<epoch>}` |
| `error.execution.heartbeat.lost` | The judge found no heartbeat for the grace, the cleanup of a client that starts again, or a worker that could not reach `Mission` for the grace (R73). | `{"heartbeat_at":<epoch>}` or `{"started_at":<epoch>}` |
| `error.mission.task.unknown` | `pause` names a task that the root does not hold. | `{"task":<id>}` |
| the seven codes of "The columns" | `validate`. | the file |

`error.execution.limit.time` and `error.execution.heartbeat.lost` are the codes of R73. The text "The worker calls `execution.close` with `error.agent.prompt.stopped`" of "One execution" of `3-worker-and-client.md` changes to the code of the reason.

## Decisions, all ruled

The human approved every recommendation on 2026-12-11, in issue #88. The column "Ruling" holds the recommendation as it was approved.

| # | Decision | Ruling | Door |
| - | -------- | -------------- | ---- |
| D55 | **Who writes for the giver** ("Left to the layer plans" of slice 3, R44). `client pause` writes to a root, and so will `client message` in 3g. Two forms: A, a second interface `Giver`, with `pause`, and `message.add` in 3g, implemented by `FileGiver`; B, `Mission` gains `task.pause` and, in 3g, `message.add`. | **Ruled as R100, as recommended.** **A, `Giver`.** `Mission` is the SDK of one worker: `FileMission` is created for one `worker_id`, and its operations refuse a task that another worker holds (R70). A giver holds no worker id and acts on any task. With the server, a giver acts with the token of a person and a worker with the token of a client (plan rulings 15 and 18), so two SDK objects match two tokens. Both share the one step "check and change under the lock", so R23 reads: "`FileMission` and `FileGiver` are the only code of the client that reads or writes a root." Refused: B, which gives a worker an operation that no worker calls, and a server that must refuse it by the token. The name `MissionGiver` is the other choice, in the form of `MissionExecution`. | one-way: a contract between the client and the server (level 2) |
| D56 | **The form of the heartbeat.** R73 proposes `mission.execution.heartbeat`, and slice 3 drafts `heartbeat(executionId: string)`. | **Ruled as R101, as recommended.** **`mission.execution.heartbeat({ executionId })` gives `{ execution, status }`,** as under "The interfaces". An input object with a zod schema, as every other operation of R70. The answer gives back the changed record (R81), so a lost execution is an execution with `ended_at`, and no new error code is needed: the worker sees the end and the code that the judge wrote. Refused: a string argument; a thrown `error.mission.execution.lost`, which hides the code of the end; `{ status, lost }`, a boolean against plan ruling 28. | one-way: a contract (level 2) |
| D57 | **The judge of the file-based form, and what `acquire` gives** (the notes of slice 3). | **Ruled as R102, as recommended.** **`FileMission` judges at each heartbeat, under the lock, by the stored times and its own clock:** the deadline first, then the grace, and it ends the execution and releases the task in the same step. A client that starts again judges what its workers left (D63). No other actor in 3d: a task whose client never starts again stays `executing` until slice 7 or a later layer. The worker has no timer of the deadline, so `acquire` gives the `Task` alone (R70) and a worker stops at most one period after its deadline. An E2E test reaches the judge by a write of `visible_at` or `heartbeat_at` under the lock, as case 5 of 3b writes a stale lock, and no constant becomes a parameter. Refused: a timer of the worker at `visible_at`, which needs `acquire` to give the deadline, and which a server clock skews; `acquire` as the judge of every task of the root, which writes the execution of another worker and every client then judges all. | one-way: what the store writes and who writes it, which slice 7 must match |
| D58 | **The columns and their rules** (R76, R81). | **Ruled as R103, as recommended.** **As under "The columns":** `worker_id` and `visible_at` in `runtime.json`, optional and together, present only while `executing` or `paused`, and required while `executing`; `heartbeat_at` in the execution, optional, between `started_at` and `ended_at`; a running execution belongs to the worker of the lease; seven codes of `validate`; `validate` never reads the clock. The writers follow the rule, and no new function of the contract builds a `runtime.json`. This changes R60 of slice 1 and R40 as written there, in one contract commit. Refused: the lease columns as required keys with `null`, which no column of the contract uses (`ended_at` is absent while an execution runs); a function `moveRuntime` next to `moveStatus`, which only the file-based form would call. | one-way: a stored data format |
| D59 | **The code of a stop.** | **Ruled as R104, as recommended.** **The worker writes the code of the reason, whatever the step threw:** `error.execution.client.stopped` for a signal, `error.execution.task.paused` for a pause, and the codes of R73 for the deadline and the liveness. A code that a step threw after a stop is not stored, so a stop during the verification never reads as `error.container.engine.unavailable` (F83, T80). Refused: `error.agent.prompt.stopped` for every stop, as slice 3 drafts it: a reader cannot tell a pause from a signal, and it names the agent for a stop during the verification. | one-way: two new stored error codes |
| D60 | **`client pause`.** | **Ruled as R105, as recommended.** **`client pause --config <file> <task>`,** as under "`client pause`": the root of `client.json`; one JSON line; exit 0, 1 and 2 as `client run`; a task that is `paused` already is exit 0 with no write, so a script can repeat it; a new code `error.mission.task.unknown`. Refused: `--root <dir>`, which gives a second way to name a root, and no way to a server later; exit 1 for a second pause. | one-way: the input and the output of a command |
| D61 | **`client run` after a signal.** | **Ruled as R106, as recommended.** **It installs its handlers of `SIGTERM`, `SIGINT` and `SIGHUP` before its first write to the root (F80). The first signal starts the stop path of each worker; a call of `Mission` in flight ends first (R3). It prints the line of each execution that ended, `blocked`, and exits with 0. A second signal changes nothing; `SIGKILL` is the way to force, and D63 cleans after it.** Exit 0 follows R78: the client ran to its end, and the line says what happened to each task. Layer 3f ends a client that stays by the same signal, as its normal end. Refused: exit 1 with a code `error.client.run.stopped`, which calls the normal end of 3f a failure; 128 plus the number of the signal. | one-way: the output of a command (R78) |
| D62 | **Which steps a pause stops.** | **Ruled as R107, as recommended.** **Every step before `execution.close`, as a signal does:** the agent, the state check of 3c, the verification, and the push of 3e. After `execution.close`, R64 of slice 1 holds: a release that finds `paused` moves it to `completed` when the execution ended as `completed`. A person who pauses wants nothing more to happen, a push included. Refused: to let an execution whose verification passed run to its end, which keeps a second rule for one reason. | two-way: an internal of the worker |
| D63 | **The cleanup of a client that starts again** (a known limit of 3a, F82). | **Ruled as R108, as recommended.** **As under "The cleanup":** the containers first, by the new label `io.kanthord.worker.id` from `ContainerPlatformParams.worker`, then the executions and the tasks, by `worker_id`, with the codes of the judge, and a task left between `acquire` and `execution.open` ends through one execution, as R70 does. The function that removes the containers belongs to `agent/` and only the factory calls it (R89). Refused: a label of the client directory, which needs a new id, where the worker ids of `worker.json` exist; to end the executions first, which lets the agent run on. | Level 2: a parameter of `ContainerPlatformParams`. Two-way: a label |
| D64 | **A time limit of the container** (F82, T84). | **Ruled as R109, as recommended.** **`ContainerPlatformParams.timeLimitSecond`, passed as `podman run --timeout`; the factory gives `LEASE_LIMIT_SECOND + HEARTBEAT_GRACE_SECOND`.** It bounds a container that no client ends, with a built-in of Podman (`AGENTS.md` rule 8). Refused: a watchdog inside the container, which changes the image and its main process. | Level 2: a parameter of a contract. Two-way |
| D65 | **Where the heartbeat runs, and the rule "no synchronous step lasts half of the grace"** (R73). | **Ruled as R110, as recommended.** **On the main thread of the client, with no check of the rule.** A tick on the main thread proves that the worker loop runs; a worker thread would answer "alive" for a worker that is stuck. The steps of 3d are measured (T82): the inputs of each one have a limit, but for `readDirectory` of the root in `acquire`, 1.9 seconds on macOS and 3.0 seconds on Linux for 5,000 tasks. The rule stays a gap of `AGENTS.md` rule 3: no test can bound a step that a later layer adds. A layer that adds a step over 1 second measures it in its plan. | two-way: an internal of the client, and a named gap |

## Settled in this plan

Level 3 or two-way, listed for the report.

- **Every child process of the client starts in a process group of its own,** and a stop ends the group (T86, T87). `ContainerAgent` does it today; `Platform.run` of 3b and host Git follow. **After 3b.**
- **A stop of a fetch** kills the group of `git fetch`. The copy stays valid, and the next fetch completes (T87).
- **The constants** `LEASE_LIMIT_SECOND` (3600), `HEARTBEAT_PERIOD_SECOND` (10) and `HEARTBEAT_GRACE_SECOND` (60) join `client/src/constant.ts` (R82). They move to `contracts/` when slice 7 shares them.
- **A failed heartbeat is tried again every second,** within the period (R73).
- **The E2E tests write `visible_at`, or `started_at` and `heartbeat_at`, under the lock of R82,** with a copy of the lock in `e2e/support/`, because an E2E test imports nothing from outside `e2e/` (`checks/e2e-boundary.ts`).
- **The vocabulary** gains `deadline` ("The time after which a worker no longer holds its task: `visible_at` of the task. It is not the lease, which no time moves.") and `liveness` ("Whether an execution still sends its heartbeat within the grace."). `judge` stays a word of this plan, until slice 7 names its actor.

## Tests, written first

**After 3b.** `e2e/client-stop.test.ts`, a new suite, with the fake model provider, real Git and Podman, in the setup of `e2e/client.test.ts`. A tool call of the agent is `touch /work/marker && sleep 60`, so that each test acts while the agent works. The happy case comes first (`checks/happy-case-first.ts`).

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case. One task whose agent works 12 seconds and finishes. | `completed`. The execution holds `heartbeat_at`, between `started_at` and `ended_at`. While the agent works, `runtime.json` holds `worker_id`, the worker of the execution, and `visible_at`, 3600 seconds after the start within a second; after the end it holds neither. `validate` exits 0. |
| 2 | Edge case, a signal during the agent. `SIGTERM`, `SIGINT` and `SIGHUP`, one run each, at the marker. | For each: exit 0, one line with `"outcome":"blocked"`, `## Error` holds `error.execution.client.stopped` and the signal, the task `blocked` with no lease column, no container, and the session file in the client directory. |
| 3 | Edge case, a signal during the start, before the agent. The signal 0, 0.3, 1 and 2 seconds after the start. | No container is left, `validate` exits 0, and the task is `available` or `blocked` with no lease column. |
| 4 | Edge case, a signal during the verification. The command `sleep 600`. | `error.execution.client.stopped`, not `error.container.engine.unavailable` (F83). No container. |
| 5 | Edge case, a pause during the agent and during the verification. `client pause --config <file> <task>` at the marker, and in a second run during `sleep 600` of the verification. | `client pause` exits 0 and prints `{"task_id":…,"status":"paused"}`. `client run` ends within one heartbeat period and 15 seconds, 25 seconds in all, because the client sees the pause at its next heartbeat. Then `## Error` holds `error.execution.task.paused`, the task stays `paused` with no lease column, no container, and `client run` prints `blocked` and exits 0. |
| 6 | Edge case, `client pause` on each other state. An `available` task; a `paused` task, twice; a `pending`, a `blocked` and a `completed` task; an unknown task; no task argument. | `available` becomes `paused`, exit 0. `paused` stays, exit 0, and the file is not written again. The others: exit 1 with the code of the move function, `error.mission.task.unknown`, or exit 2 with the usage text. |
| 7 | Edge case, the limit of time. At the marker the test writes `visible_at` one second in the past, under the lock. | `client run` ends within one heartbeat period and 15 seconds, 25 seconds in all, because the judge runs at the next heartbeat. Then `## Error` holds `error.execution.limit.time`, the task `blocked` with no lease column, and no container. |
| 8 | Edge case, a lost execution. At the marker the test writes `started_at` and `heartbeat_at` 61 seconds in the past, under the lock: `heartbeat_at` alone would be before `started_at`, which `validate` refuses. | `client run` ends within one heartbeat period and 15 seconds, 25 seconds in all, because the judge runs at the next heartbeat. Then `error.execution.heartbeat.lost`, the task `blocked`, and no container. |
| 9 | Edge case, a client that starts again. `SIGKILL` of `client run` at the marker, then `client run` again with the same `client.json`. | The container of the first run stays until the second run starts, and none is left after it. The second run prints one line with `"outcome":"blocked"`, the execution holds `error.execution.heartbeat.lost`, the task `blocked` with no lease column, and `validate` exits 0. A second task, `available`, is then taken and completed. |

`e2e/contracts.test.ts` gains: each rule of "The columns" with its code, a root with a lease that passed its deadline accepted, and each example root accepted.

No unit test: every case above is reached by a program.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/task.ts`, `runtime.ts` | `worker_id` and `visible_at` of `TaskRuntime` (D58). In the one contract commit, as every change of `contracts/` below. |
| `contracts/src/v1/execution.ts`, `directory.ts` | `heartbeat_at`, and the seven rules of `validate` (D58). |
| `contracts/src/v1/mission.ts` | `HeartbeatInput`, `Heartbeat`, `MissionExecution.heartbeat`, `PauseInput` and `Giver` (D55, D56). |
| `contracts/src/v1/agent.ts` | `worker` and `timeLimitSecond` of `ContainerPlatformParams` (D63, D64). |
| The error codes | The five codes of "Error codes" and the seven of "The columns" (D58 to D60), each with its contract, as 3b placed its codes: `error.mission.task.unknown` in `MissionErrorCode` of `mission.ts`. |
| `contracts/example/*` | The lease columns in each `runtime.json` of a task that is `executing`, and `heartbeat_at` in an execution. |
| `.agents/plans/kanthord/1-file-based-contract.md` | R60, "The runtime file" and "The root": the lease columns and `heartbeat_at`; a heartbeat writes the execution record. |
| `.agents/plans/kanthord/3-worker-and-client.md` | The status of 3d; "The interfaces" with `heartbeat` and `Giver`; the code of a stop in "One execution"; R23 by D55; the rulings of this plan. |
| `docs/vocabulary.md` | `deadline` and `liveness`. |

`AGENTS.md`, `package.json` and the workflows do not change. No dependency is added: the lock, the timer, `podman run --timeout` and the signals are built in.

## Steps

1. Run the `dbc` skill on the contracts that 3d changes or builds on. → Done: F80 to F83.
2. Run the trials. → Done: T80 to T88, on macOS and on Linux.
3. The human rules D55 to D65. → Done: R100 to R111.
4. Layer 3b is built and merged (#90). Read its code and its "What the build found", and change what this plan marks **after 3b**.
5. Open the issue, and the branch `feat/#<issue>-stop-pause-heartbeat` in a worktree under `.dev/`.
6. Write `e2e/client-stop.test.ts` and the new cases of `e2e/contracts.test.ts`. They fail. Commit nothing yet.
7. Run T80, T83, T84, T86 and T88 again on `homelab` with the code of 3b. A result that differs from this plan goes to the human before step 8.
8. Change the contract until the cases of `e2e/contracts.test.ts` pass. Commit it on its own, with the examples and the docs of slice 1, so that it is green.
9. Build the heartbeat, the judge, the stop path, `client pause`, the cleanup and the time limit of the container, until every case passes. Commit the tests with the code that makes them pass.
10. Run `.dev/dbc/slice-3d/probe.ts` again: the probes of the lease columns and of `heartbeat_at` turn round to the rules of D58, F82 and F83 must hold, and F80 and F81 stay as ruled.
11. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases of `e2e/client-stop.test.ts` pass on macOS and on Linux.
- The human approved the contract.
- The pull request is merged.

## What the build found

- **Where the new codes live.** `error.execution.limit.time` and `error.execution.heartbeat.lost` join `MissionErrorCode` of `mission.ts`, with `error.mission.task.unknown`: the store writes them, and the server of slice 7 will. `error.execution.client.stopped` and `error.execution.task.paused` join `ClientErrorCode` of `client.ts`, with the other codes that the worker stores. The code strings are those of the plan.
- **`error.execution.worker_id.not_holder` is reported only for a task that is `executing` or `paused`.** A running execution on a task in another status is already `error.task.status.unreachable`, which names the cause; reporting both hid it, and the case "refuses each status that the executions of the task cannot give" of `e2e/contracts.test.ts` keeps its one line. The set of roots that `validate` refuses is the one of D58.
- **`TaskResult` of `readDirectory` gains `runtime`,** so `FileMission` and `FileGiver` read the lease with the status. `Epoch` is exported from `execution.ts`, and the list of the lease statuses from `task.ts`.
- **A heartbeat at `-1`** is refused with `error.execution.heartbeat_at.too_small` and `before_started_at` together: zod runs the rules of the record after a value that is too small.
- **`PlatformParams` and `PlatformFactory` do not change.** The client creates one `ClientPlatformFactory` for each worker id of `worker.json`; it gives `worker` and `timeLimitSecond` to each `ContainerPlatform`, and its `removeLeft()` calls `removeWorkerContainer` of `agent/` (R108, R89). The cleanup of the executions is `endLeft()` of `FileMission`, not an operation of `Mission`: the server judges in slice 7.
- **`open` and `release` refuse a task whose lease names another worker** with `error.mission.task.not_held`, as R70 says. So the late `release` of a worker whose execution the judge ended is refused, as R73 asks.
- **The execution that the cleanup writes for a task left between `acquire` and `execution.open`** is written once, opened and ended in one record, with `platform: container` and the detail `{"started_at":…}`. A `paused` task that holds the lease of a dead worker and no running execution (a pause between `acquire` and `execution.open`) loses its lease at the cleanup, with no execution. A task whose last execution of the dead worker ended `completed` (a death between `execution.close` and `release`) gets the moves of `release`, to `completed`, with no new execution and no line: an execution after a `completed` one is `error.directory.execution.after_completed`, which made every later read of the root fail.
- **`execFile` does not pass `detached` to `spawn`.** `podman()` of `agent/` and `git` of the repository copy use `spawn` with `detached: true`, as `Platform.run` and `ContainerAgent` do. A stop of a fetch sends `SIGTERM` to the process group of `git` (T87).
- **The heartbeat** is `client/src/worker/pulse.ts`, one timer of the main thread that schedules the next tick after each answer. `HEARTBEAT_RETRY_SECOND`, 1, joins `client/src/constant.ts`.
- **A worker that cannot reach `Mission` for the grace** has no E2E case: no program of the client makes a root unreachable while the worker runs. The path tries `close` and `release` once and ignores a refusal.
- **Step 7, the trials again** with the code of 3b and 3c, on macOS and on `homelab` (`.run/trial-slice-3d/rerun/`). T83, T86 and T88 gave the answers of the plan on both machines; T88 needed `agent.start()` before `run`, by R48 of 3c. The exit code of a stopped exec changed. macOS: T80 gave 125, 137 and 255 for the three commands, T84 125, and T88 137 during the verification, where the plan holds 125 and 137. Linux: T80 gave 255 for the three, T84 137, and T88 255. The worker never stores that code (R104), and `Platform.run` asks Podman after any code that is not 0, so the build does not depend on it. The human accepted the changed codes on 2026-12-11, in issue #98.
- **The one step "check and change under the lock"** of `FileMission` and `FileGiver` is the class `FileRoot` of `client/src/mission.ts`, with `root.read()`. The human approved the name on 2026-12-11, in issue #98: `Repository` was the other choice, and it is refused because "repository" names a Git repository in the vocabulary (`repository copy`, `bindings.repository`, `/repository`).
- **DbC.** `.dev/dbc/slice-3d/probe.ts` ran again on the build: 61 of 61 held, in 18 clauses. The clauses of `runtime.json`, of a key twice, of the cleanup, of `writeRuntime`, of `validate` and of the execution record turned round to the rules of D58, with a lease on each `executing` task. F82 is probed on `client run`: after a `SIGKILL` and a second start, one request reached the model, no container was left, and the execution ended `error.execution.heartbeat.lost`. F83 is probed on the worker: a `SIGTERM` during `sleep 600` of the verification stored `error.execution.client.stopped`. The probes of `agent run` and `ContainerPlatform` of F82 and F83 are replaced, since R108 and R104 place the fix in the client. On `homelab` the same probes held, 61 of 61.
- **Linux.** `node --run check` passes on `homelab` (Debian 13, rootless Podman 6.1.3, Node 24.17), 232 tests, the 9 cases of `e2e/client-stop.test.ts` included.

## Known limits

- **A task whose client never starts again** stays `executing`, or `paused` with its lease, until slice 7 or a later actor. Its container ends after `timeLimitSecond` (D64).
- **Between the death of a client and its cleanup or the time limit,** the agent can run on to its settle and call the model (F82).
- **A worker stops at most one heartbeat period after its deadline,** because the judge runs at the heartbeat (D57).
- **A synchronous step delays the heartbeat and the handler of a signal by its own length** (T82). The rule of half the grace has no check (D65).
- **A clock that jumps** by more than the grace can make an execution lost.
- **One client process for one directory,** until 3f: a second process on the same directory would clean up the work of the first.
- **A signal in the first moment of `agent run` or `client run`** ends it by the default action of the signal (F80), before it wrote anything.
- **`agent stop` before the container exists** is refused, and the agent run goes on (F81).
- **A giver who edits `runtime.json` by hand** goes around the lock, as R20 accepts, and must remove the lease columns when it resumes a paused task, or `validate` refuses the file.
