# Slice 3f: client serve

Status: built, in issue #106. "What the build found" names where the build differs from this plan. Planned in issue #102, against `main` at `789853c`, on 2026-12-12, after layer 3d merged (#100). Every decision is ruled, as recommended: the split of the commands as R132, F101 as R133, F100 as R134, F103 as R135, D85 as R136, D86 as R137, D87 as R138, D88 as R139, D89 as R140 and D90 as R141. The human changed three of them: a visibility window on the lock (R133), an error that shows where a file is broken, also for `client.json` (R134), and the fix of F103 in 3f (R135). It needs 3d ("Layers" of `3-worker-and-client.md`). Layer 3e is in its build in stream 1: 3e and 3f both change the client, so the second of the two builds rebases on the first.

`3-worker-and-client.md` holds the rulings of slice 3 that this plan builds on: R3, R24, R27, R35, R36, R72, R78, R82, R102, R106, R108 and R110 first. `client run`, `worker.json` and the repository copy are in `3b-mission-and-first-task.md`, the stop path and the cleanup in `3d-stop-pause-heartbeat.md`.

## Result

The client has two ways to run its workers, and a person or a harness can stop the one that stays:

1. `client run --config <file>` keeps the behaviour of 3b: each worker takes tasks until none matches, and the client exits (R132). An evaluation of slice 4 runs by it.
2. `client serve --config <file>` stays: each worker takes one task at a time, runs it, and asks again after `ACQUIRE_PERIOD_SECOND` when `acquire` gives nothing (R139). A worker that is not ready waits and tries again (R140).
3. `client serve --config <file> --detach` starts the same command in a session of its own, so that it outlives the step of a harness that started it, and prints its process id (R138).
4. `client stop --config <file>` sends `SIGTERM` to the process that holds the client directory, and waits until it is gone (R137).
5. One process holds one client directory: `run` and `serve` take a lock with a visibility window before they read `worker.json`, and a second process is refused (R133, R136). Several workers of one process share one repository copy under the lock of the copy in memory.

## Why

Before 3f the client exits when the root holds nothing for it, and a second process on its directory ends the work of the first (F101, "Known limits" of 3d). Slice 5 needs a client that runs in the background, outlives the command that started it, and that a second command stops (step 3 of `5-dogfooding.md`, R35, R36).

## What the DbC run showed

Step 1 of the issue ran the `dbc` skill on the contracts that 3f builds on: `client run` and its standard output, `worker.json`, the cleanup of R108, the repository copy and its lock, and `directory` of `client.json`. Run on `main` at `789853c`, on 2026-12-12, on macOS with Podman 5.5.2. Probes: `.dev/dbc/slice-3f/probe.ts`. Report: `.dev/dbc/slice-3f/report.md`. Probes: 16. Held: 6. Broken: 10. Invalid: 0. Clauses: 7. The old probe file of the build of 3d ran first, on `main`: Probes: 61. Held: 61.

| # | Finding | Severity | Door of the fix | Where 3f settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F100 | A broken `worker.json`, as no JSON, with an id in the wrong form or as a directory, crashes `client run` with a stack trace. | breach | one-way | R134 |
| F101 | Nothing keeps a second process off a client directory: two processes wrote different worker ids in 19 rounds of 20; a second `client run` ended the execution of the first as `error.execution.heartbeat.lost` and removed its container; two processes on one copy crashed with `ENOTEMPTY` at the first clone and failed fetches with `cannot lock ref`. | known gap | one-way | R133, R136 |
| F102 | A reader of the standard output that is gone crashes `client run` with `EPIPE` after its first task, and the second task stays `available`. | gap | two-way | R141 |
| F103 | A `directory` that is the root breaks the root after one task, and one inside `task/` breaks it at once. | breach | one-way | R135 |

What held: a restart keeps the worker ids, also after the count of workers shrinks and grows; one process puts in order its prepares of one copy, the first clone and 10 rounds of fetches after a push of 5 branches; a `directory` beside the root leaves a valid root.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## Trials

They ran on 2026-12-12. macOS: Podman 5.5.2, Git 2.50.1, Node 24.15. Linux, on `homelab` (R45): Debian 13, Linux 6.12, rootless Podman 6.1.3, Git 2.47.2, Node 24.17, 12 cores, under a load average of 14 to 19 from other work. The scripts and their output are in `.run/trial-slice-3f/`.

| # | Trial | Result |
| - | ----- | ------ |
| T100 | **A process that outlives the step of a harness.** In the bash tool of pi 1.8.0: `cmd &`, `nohup cmd &`, a Node child in the same process group, and a Node child with `detached: true`. Then the same four in a group that a script kills with `kill -TERM -<group>`, on both machines. | **After a normal end of the tool call, all four lived on.** **After the tool call was ended by its timeout, and after the kill of the group, only the child with `detached: true` lived,** in a session of its own. `setsid` is no program on macOS, and is one on Linux. |
| T101 | **A lock with a visibility window,** the lock of R82 with `visible_at` that the holder renews: 16 takers at once, 10 rounds of each part, a window of 2 seconds and a renewal every 0.5 seconds. | **A free lock: one winner in every round.** **A holder killed by `SIGKILL`: one winner in every round,** 1.97 to 2.0 seconds after the kill. **A holder that renews: no winner in 5 seconds.** **A holder whose main thread is blocked 3 seconds: one winner, and the holder found the loss at its next renewal, 1.5 seconds after the take.** The same on both machines. |
| T102 | **A container reads the repository copy while the host fetches into it.** The copy mounted read-only at `/repository`, a `git clone --shared` in `/work`; 30 rounds of 20 commits and a branch pushed to the remote and fetched into the copy; in the container, at the same time, `git log --all`, `git status` and `git fsck --connectivity-only` in `/work`, and new shared clones with a checkout. | **No fetch failed, and no read or clone in the container failed:** 147 and 47 on macOS, 651 and 171 on Linux. It closes "a container reads the copy while a fetch writes it". "Two fetches into one copy at the same time" of "Not tried" of 3b closes by the DbC run, where the lock of the copy in memory put in order 10 rounds of fetches of one process, and by R133, which keeps a second process off. |
| T103 | **The cost of asking again:** one `acquire` that matches nothing, on a root of 1, 100, 1,000 and 5,000 tasks, half of them with an ended execution. | macOS: 1, 38, 306 and 2,082 ms. Linux, under load: 10, 241, 1,915 and 11,007 ms. `readDirectory` alone takes the same time: `acquire` is the read of the whole root (T82 measured 3.0 seconds for 5,000 tasks on the same machine with no load). |

### Not tried

- **A process id that another process took** after a `SIGKILL`, within one window (R137, accepted).
- **A client directory on a network file system.**
- **Real GitHub and a remote over a network** (layer 4a).

## Scope

In scope:

- `client serve`, `client serve --detach` and `client stop` (R132, R137, R138).
- The lock of the client directory with its window, in `run` and `serve` (R133, R136).
- The wait of `serve` and of a worker that is not ready (R139, R140).
- The fixes of F100 to F103 (R134, R135, R141).
- `e2e/client-serve.test.ts`, and the cases of R134 and R135 in `e2e/client.test.ts`.

Out of scope:

- A message to a task (3g).
- A rotation of `serve/line.jsonl` and `serve/error.log`.
- A cheaper way to find a new task than the read of the root (R139). The server of slice 7 answers `acquire` with one query.
- A client in a container (R9).

## The commands

| Command | Lock | Output | Exit |
| ------- | ---- | ------ | ---- |
| `client run --config <file>` | Takes it before `worker.json`, renews it, gives it back at its end | The lines of R78 | R78, and 1 for `error.client.directory.busy`, `error.client.directory.invalid` and a lost lock |
| `client serve --config <file>` | The same | The lines of R78 | 0 after a signal or `client stop`; 1 when it cannot start, and after a lost lock |
| `client serve --config <file> --detach` | The new process takes it | `{"pid":<n>}`, or the error lines of the new process | 0 once the new process holds the lock; 1 when it ended first |
| `client stop --config <file>` | Reads it | `{"pid":<n>,"status":"stopped"}` or `{"status":"not_running"}` | 0; 1 for `error.client.stop.timeout` |
| `client pause --config <file> <task>` | Not read | R105 | R105 |

Every command that reads `client.json` refuses a `directory` that is the root, inside it or holds it (R135), and every one gives exit 2 with the usage text for an argument that it does not know.

The client directory gains, beside the layout of 3b:

```
<directory>/
    .lock/owner.json             {"token":…,"pid":…,"visible_at":…}, while a process holds the directory (R136)
    serve/line.jsonl             the lines of R78 of a detached serve, appended (R138)
    serve/error.log              the error lines of a detached serve, appended (R138)
```

## Error codes

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.client.directory.busy` | `run`, `serve` or `serve --detach` finds a lock that is not stale (R136). | `{"pid":<n>,"visible_at":<epoch>}` |
| `error.client.directory.invalid` | `worker.json` or `.lock/owner.json` cannot be read or breaks its form (R134); the review of pull request #110 added the client directory that cannot be made and the `.lock` that cannot be written, each with `reason`. | `{"file":<path>,"reason":<system code>}`, `{"file":<path>,"line":<n>,"column":<n>}` or `{"file":<path>,"path":[…]}` |
| `error.client.stop.timeout` | The process of the lock still runs `CLIENT_STOP_LIMIT_SECOND` after the signal (R137). | `{"pid":<n>}` |
| `error.execution.client.lock_lost` | A renewal found another token in `.lock/owner.json`, or no `.lock`, and the worker stopped the execution (R136). | `{"pid":<n>}`, the `pid` of the new holder; none when `.lock` was gone |
| `error.client.config.invalid` | A `client.json` that is no JSON (R134), or a `directory` that is the root, inside it or holds it (R135). | `{"file":<path>,"line":<n>,"column":<n>}`, or `{"file":<path>,"path":["directory"]}` |

## Decisions, all ruled

| # | Decision | Ruling | Door |
| - | -------- | ------ | ---- |
| — | **What stays: `client run` or a new command.** R27 says that 3f makes `client run` stay; slice 4 runs an evaluation by `client run`, which must end, and about 25 E2E cases of 3b to 3e end the same way. | **Ruled as R132, the proposal of the human.** `client run` keeps the behaviour of 3b; `client serve` is the client that stays. The name `serve` keeps `start` for the method of `Runnable` (R3). Refused: a `client run` that stays; the name `client start`. | one-way: the input of a command |
| — | **F101, one process for one directory.** | **Ruled as R133, as recommended, with a visibility window that the human asked for,** so that a process that died never locks the directory for ever. | one-way |
| — | **F100, a broken `worker.json`.** | **Ruled as R134, as recommended, with the change of the human:** `error.client.directory.invalid`, whose detail names the place: `reason`, `line` and `column`, or `path`. A `client.json` that is no JSON gives `line` and `column` too. | one-way: an error code and its detail |
| — | **F103, a `directory` in the root.** | **Ruled as R135, as recommended, fixed in 3f.** | one-way |
| D85 | **The form of the lock.** | **Ruled as R136, as recommended.** The lock of R82 in the client directory, with `visible_at` in the place of `at`: window 60 seconds, renewal every 10 seconds; `error.client.directory.busy`; a holder that lost the lock stops with `error.execution.client.lock_lost`, whose detail names the `pid` of the new holder, and exits with 1 (T101). Refused: a file created with `O_EXCL`, which needs a second rule of a stale lock beside the one of R82; a check of the `pid` alone, which a reused `pid` fools. | one-way |
| D86 | **`client stop`.** | **Ruled as R137, as recommended.** `SIGTERM` to the `pid` of a lock that is not stale, a wait of at most 60 seconds, one JSON line, `not_running` as exit 0, and no `SIGKILL`. Refused: exit 1 when no client runs, which a script must then tell from a failure; a `SIGKILL` after the wait, which R106 leaves to a person. | one-way |
| D87 | **How `serve` runs in the background.** | **Ruled as R138, as recommended.** `serve` in the foreground, and `--detach` for a session of its own with its output in files (T100). Refused: a `serve` that always detaches, which a test and a service manager cannot hold; `nohup` or `&` from the caller, which die with the step of a harness (T100). | one-way |
| D88 | **How often `serve` asks again.** | **Ruled as R139, as recommended.** `ACQUIRE_PERIOD_SECOND`, 10, for each worker, and at once after an execution (T103). Refused: a check of the time of change of `task/`, which misses a task that a giver moves back to `available` in its `runtime.json`. | two-way |
| D89 | **A worker of `serve` that is not ready, or whose loop throws.** | **Ruled as R140, as recommended.** It waits one period and tries again, with its reason printed when it changed. `serve` ends by a signal, `client stop` or a lost lock. Refused: an end of `serve` when one worker fails, which a fault of Podman for a minute would cause. | one-way: exit codes |
| D90 | **F102, a line that cannot be written.** | **Ruled as R141, as recommended.** It is dropped, and the client goes on. | two-way |

## Settled in this plan

Level 3 or two-way, listed for the report.

- **The lock is one module.** `client/src/lock.ts` gains a lock that its holder keeps and renews, beside `withLock` of R82, and both share the take, the breaker and the check of the token. The lock is taken before `workerIdListOf`, and given back after the last line.
- **The renewal writes `owner.json` whole.** It checks its token, writes the new `owner.json` under a draft name inside `.lock`, renames it into place, and checks its token again, as T101 did. So a reader never sees a part of the file, and a lock that is no JSON is never a race of a renewal. A reader that finds `.lock` gone between two reads, because a breaker or a holder at its end removed it, reads it as no lock.
- **The place of a file that is no JSON** comes from a scan of the text by the client, one function for `client.json`, `worker.json` and `.lock/owner.json`. `JSON.parse` of Node 24.15 names a place only for some errors: none for an unexpected token, as in `{"a":tru}`, or for an empty file (measured), and its message holds a part of the text, which R134 keeps out of the detail. The line and the column count from 1, and an empty file is line 1, column 1.
- **The constants** join `client/src/constant.ts`: `CLIENT_LOCK_WINDOW_SECOND` (60), `CLIENT_LOCK_RENEW_SECOND` (10), `CLIENT_STOP_LIMIT_SECOND` (60) and `ACQUIRE_PERIOD_SECOND` (10). No constant becomes a parameter: an E2E test reaches a stale lock by a write of `visible_at` under the lock, as R102 does.
- **`--detach`** starts `process.execPath` with its own `process.execArgv`, the script of the command, `serve --config <absolute path>` and `detached: true`, the two files of R138 opened for append, and `unref`. It keeps the size of `serve/error.log` before the start, and waits until `.lock/owner.json` names the `pid` of the new process, or until the process ended; then it prints the part of `serve/error.log` after that size.
- **The check of R135** resolves `directory` and `mission.root` with `realpathSync` when they exist, and with `resolve` when they do not.
- **The fake model provider** answers two agents at once by the task id of the prompt, so that the case of two workers on one copy runs: `e2e/fake/model-provider.ts` serves its steps by one global turn today.

## Tests, written first

`e2e/client-serve.test.ts`, a new suite in the setup of `e2e/client.test.ts`, with the fake model provider, real Git and Podman. The happy case comes first (`checks/happy-case-first.ts`).

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case. `client serve` on an empty root; a task written later; then `client stop`. | `serve` stays, takes the task within one period, and prints its line; `stop` prints `{"pid":…,"status":"stopped"}` and exits with 0; `serve` exits with 0, and `.lock` is gone. |
| 2 | Edge case, a second process on the directory: `client run` and `client serve` while a `serve` runs an agent (F101). | Each is refused with `error.client.directory.busy`, exit 1; the first execution, its container and `worker.json` stay as they were. |
| 3 | Edge case, a lock that a dead process left: one whose `visible_at` passed, and one that is not stale. | The stale one is taken, and the cleanup of R108 ends the execution that it left; the other is refused. |
| 4 | Edge case, `client stop` with no client: no lock, a stale lock, a lock whose `pid` does not run. | `{"status":"not_running"}`, exit 0, and no signal. |
| 5 | Edge case, `client serve --detach`, then a kill of the process group of the caller. | It prints `{"pid":…}`; the process lives on, writes its lines to `serve/line.jsonl`, and `client stop` ends it. A second `--detach` gives the error of the busy lock and exit 1. |
| 6 | Edge case, a holder that lost its lock: the test writes another token into `owner.json` while an agent runs. | The execution ends with `error.execution.client.lock_lost` and the `pid` of `owner.json` in its detail, no container is left, and `serve` exits with 1. |
| 7 | Edge case, a worker that is not ready, then ready: the network of the platform is created after the start. | `serve` prints the reason once, then takes the task. |
| 8 | Edge case, a file of the client directory that it cannot use: `worker.json` and `.lock/owner.json` as no JSON, in the wrong form and as a directory (F100). | `error.client.directory.invalid` with `line` and `column`, `path`, or `reason`, exit 1, and no stack trace: for `run` and `serve` with each file, and for `stop` with `.lock/owner.json`, the only file that it reads. |
| 9 | Edge case, a reader of the standard output that is gone (F102). | `client run` ends every task, and exits with 0. |
| 10 | Edge case, two workers of one `serve` and two tasks of one repository. | Both run at once on one copy, and both complete. |
| 11 | Edge case, a client that does not end after `SIGTERM`: the lock names a process that the test starts and that ignores the signal. | `client stop` gives `error.client.stop.timeout` after 60 seconds, exit 1, and sends no `SIGKILL`. |

`e2e/client.test.ts`, the case "a client that cannot run exits with 1 and leaves the root unchanged", gains: a `client.json` that is no JSON, with `line` and `column` (R134); a `directory` that is the root, one inside `task/` and one that holds the root (R135, F103), each `error.client.config.invalid` with the path `["directory"]`.

No integration or unit test: every case is reached by a command.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/client.ts` | `error.client.directory.invalid`, `error.client.directory.busy`, `error.client.stop.timeout` and `error.execution.client.lock_lost`; `line` and `column` in the detail of `error.client.config.invalid` for a file that is no JSON (R134). |
| `.agents/plans/kanthord/3-worker-and-client.md` | The status of 3f; the row 3f of "Layers"; the rulings R132 to R141; the rows of this plan in "What this plan changes in earlier plans"; the repository copy in "Not tried" (T102). |
| `.agents/plans/kanthord.md` | The name of layer 3f in the row of slice 3: client serve. |
| `.agents/plans/kanthord/5-dogfooding.md` | The row "The client runs in the background from a command, and a second command stops it" names `client serve --detach` and `client stop`. |

`AGENTS.md`, `package.json` and the workflows do not change. No dependency is added: the lock, the session of `--detach` and the signal are built into Node (`AGENTS.md` rule 8).

## Steps

1. Run the `dbc` skill on the contracts that 3f builds on. → Done: F100 to F103.
2. Run the trials. → Done on macOS and Linux: T100 to T103.
3. The human rules the decisions. → Done: R132 to R141.
4. Open the issue, and the branch `feat/#<issue>-client-serve` in a worktree under `.dev/`, on `main` after 3e if 3e merged first.
5. Write `e2e/client-serve.test.ts`, the new cases of `e2e/client.test.ts`, and the change of the fake model provider. They fail. Commit nothing yet.
6. Change the contract: the error codes and the detail of R134. Commit it on its own, so that it is green.
7. Build the lock, `serve`, `--detach`, `stop`, and the fixes of F100 to F103, until every case passes. Commit the tests with the code that makes them pass.
8. Run `.dev/dbc/slice-3f/probe.ts` again: the probes of F100 to F103 turn round to the rulings. Run `node --run check` on `homelab`.
9. Report in the shape of rule 7, and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases of `e2e/client-serve.test.ts` pass on macOS and on Linux.
- The human approved the contract.
- The pull request is merged.

## What the build found

- **A root with no task breaks the contract of slice 1** (`error.directory.task.missing`), so `client serve` cannot start on an empty root: the cleanup of R108 reads the root at the start, and exits with 1. Case 1 and case 5 start on a root that holds one `pending` task, which no worker takes, and write the task to take later. A root that a giver creates holds its first task.
- **An empty `.lock` of the client directory is taken:** the rename of the draft replaces an empty directory. A `.lock` that holds no `owner.json` for three rounds of a take is `error.client.directory.invalid` with `reason` `ENOENT`, and a `.lock` that is a file is the same code with `ENOTDIR`.
- **The column of R134 counts UTF-16 code units,** as `JSON.parse` of Node names it, and an editor such as VS Code shows it. The scan of `contracts/src/json.ts` agreed with `JSON.parse` on 320,000 random texts, and holds no recursion, so a deep nesting gives a place too.
- **The check of R135** resolves the nearest part of each path that exists with `realpath` of `node:fs/promises`, the native one, which also gives the case of the disk on macOS, and joins the rest. So a `directory` written `ROOT` on a file system that ignores case is refused.

## What the review found

The review of pull request #110 ran on macOS only, as `homelab` did not answer. The human approved the pull request and ruled, on 2026-12-12, that it merges without the run on `homelab`: Linux is covered by GitHub Actions, and step 8 and the Linux part of "Done when" are waived for 3f. The human also approved the contract commits `81677eb` and `b3c4324`, and F106.

- **F104, a carriage return.** `jsonPlaceOf` counted only `\n` as a line break, but `JSON.parse` of Node counts `\r\n`, `\r` and `\n`. A `client.json` with `\r` line breaks got a `line` and a `column` that differ from the place that Node names: 9,145 of 115,420 random texts with `\r` disagreed. Fixed in `contracts/src/json.ts`: 0 of 115,540 disagree.
- **F105, a link that dangles into the root.** The check of R135 walked up to the nearest part that exists, and a link whose target does not exist yet does not exist for `existsSync`. So a `directory` that is a link to `root/task/client` passed the check: `client stop` printed `not_running`, and `client run` crashed with a stack trace. The check now follows a link that dangles, through `readlink`, to at most 40 links.
- **F106, a client directory that cannot be used.** A `directory` that is a file, a link to a place that does not exist or a loop of links crashed `run`, `serve` and `serve --detach` with a stack trace at `mkdirSync`, and a client directory that cannot be written crashed them at the take of the lock. Each now gives `error.client.directory.invalid` with the path and the `reason` of the system, and exit 1.
- **The human ruled, in the review: use the async methods, never a method that blocks the main thread.** The code of 3f reads and writes `client.json`, the client directory, `worker.json` and the lock with `node:fs/promises`. The renewal of the lock is a loop that awaits a timer that does not keep the process alive, and `give` awaits a renewal in flight before it removes the lock. The rest of the code of the repository still has calls that block: see the pull request.
- **An error that a loop of `serve` throws and that has no code** is printed as `error.worker.execution.unexpected` with the name of its class, so that `serve` stays (R140).
- **A lost lock prints its line on the standard error,** `error.execution.client.lock_lost {"pid":<n>}`, as well as in each execution that it stopped, so that the exit 1 names its reason.
- **`e2e/client-stop.test.ts`**, case "a client that starts again after a SIGKILL", writes `visible_at` of the lock into the past before the second start, since R133 refuses a start within the window.
- **The fake model provider** takes a map of a key to its steps, and answers each request by the key that the first user message holds; case 10 names each task by its id. A list of steps is served by one global turn, as before.
- **DbC.** `.dev/dbc/slice-3f/probe.ts` ran again on the build: Probes: 46. Held: 46. Clauses: 11. The probes of F100 to F103 turned round to R133 to R135 and R141, and new clauses cover the lock of the client directory, `client stop`, the place of a file that is no JSON, and `directory` against the root through `..`, a link, the case of a letter and the commands `stop` and `pause`.

## Known limits

- **A `pid` that another process took** within one window after a `SIGKILL` gets the signal of `client stop` (R137).
- **A holder whose main thread is blocked longer than the window** shares the directory with the next holder until its next renewal (T101); 60 seconds is five times the longest step measured.
- **An idle worker of `serve` reads the whole root every 10 seconds:** 2.1 seconds on macOS and up to 11 seconds on a loaded Linux machine for 5,000 tasks (T103).
- **A line with no reader is dropped** (R141); the root holds the outcome.
- **The files of a detached `serve` grow** with no rotation.
- **A task whose client never starts again** stays `executing` until slice 7, as in 3d.
