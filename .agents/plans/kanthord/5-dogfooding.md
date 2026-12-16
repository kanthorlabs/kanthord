# Slice 5: dogfooding

Status: planned, as an outline. Ruled in part by the human on 2026-12-08: see "Ruled so far". Not started. Read against `main` at `419bbd5` on 2026-12-08. It starts after slice 4 is done. Its session details this plan, and the human rules what is still open, before the build.

## Result

A harness session loads the skill `orchestrate`. With it, the session and the human plan a piece of work, give it to file-based workers as tasks, watch each execution, send a message when the direction must change, and read each outcome. The worker makes the pull request. An execution that stops at its limit leaves a handoff and a checkpoint, and the next execution resumes the work or starts fresh. Each execution leaves a measurement. Milestone 2 is the first pull request of this repository that a worker made.

From slice 6 on, each slice is built this way. Its pull request reports the measurements of its executions, so each slice shows whether the agent and the worker got better.

## Why it is its own slice

Ruled as R1.

- **Its proof differs.** Slice 4 proves a measurement that can be repeated. This slice proves a way of working with a human in it.
- **An evaluation takes no message, and dogfooding needs one.** A message makes two executions impossible to compare. In dogfooding a message is itself a number: the fewer an execution needs, the better the agent and the worker are.
- **The order follows rule 9.** The measurement of slice 4 is the base. Dogfooding without it collects nothing that can be compared.
- **Its life differs.** An evaluation ends in minutes. Dogfooding goes on for as long as KanthorD is built.

## Roles

| Role | Who | What it does |
| ---- | --- | ------------ |
| human | The repository owner | Plans with the orchestrator. Rules each decision. Approves each `one-way` decision and each contract, as today. |
| orchestrator | A harness session with the skill `orchestrate` | Cuts the plan into tasks and gives them. Watches, sends a message, reads the outcome and the pull request, and reports. It is the giver of its tasks, so it answers a handoff: resume or fresh. |
| worker | The file-based worker of slice 3, in its client | Takes one task, runs its agent, runs the verification, and writes the execution, the evidence, the handoff and the status. It pushes the branch and makes the pull request (R5). |
| agent | Our agent of slice 2, in its container | Receives an input and produces an output. |

The orchestrator gives the work away, and it does not do the work of a task that a worker holds. It takes a task back only by the rule under "Rules of dogfooding". It makes no pull request: the worker does (R5).

## The loop: run, measure, improve

```
human + orchestrator ──plan──► task ──► worker ──► agent run
          ▲                               ▲            │
          │                               └── message ─┤ the orchestrator watches
          │                                            ▼
          │                outcome, evidence, handoff, session file
          │                                            │
          │                                       measurement        (code, slice 4)
          │                                            │
          │              a cause, for each execution that needed help
          │                                            │
          │                                        scenario          (evals/scenario/)
          │                                            │
          └── merge ◄── evaluation: the old variant against the new one
```

**Run.** The skill takes the orchestrator through these steps. Each step is a command, so that the same steps later run against the server.

1. **Plan.** The orchestrator and the human write the plan of the slice, as today. The orchestrator cuts it into tasks. A task has a requirement, a criterion and a verification that a program can decide (plan ruling 30). A decision that is `one-way`, or that is at level 1 or 2, is ruled before its task is given.
2. **Give.** The orchestrator writes the task record, and the task becomes `available`.
3. **Start.** The client runs in the background and outlives the command that started it. A harness cannot hold a process open between two of its steps.
4. **Watch.** One command waits until something happens or a time passes: the execution ended, the agent settled, or a limit was reached. It prints what happened since the last call.
5. **Message.** When the direction is wrong, the orchestrator sends a message. Each message is counted.
6. **Collect.** The worker has made the pull request, with the report of rule 7 from the output of its agent. The orchestrator reads the outcome, the evidence and the pull request. For a task that is `blocked`, it reads the handoff and answers: resume or fresh.

**Measure.** The measurement of slice 4, and four more groups:

| Group | Measure | Source |
| ----- | ------- | ------ |
| Message | The messages that the execution received. | The message records |
| Taken back | Whether the orchestrator took the task back. | The record of dogfooding |
| Handoff | The cause of each handoff of the task, and whether the next execution resumed or started fresh. | The handoff records |
| After | The result of the gate on the pull request. The lines that changed between the last commit of the worker and the merge. Whether the pull request merged. | GitHub, an external platform |

One line for each slice makes the trend. Each number is wanted in one direction:

| Number | Wanted |
| ------ | ------ |
| The share of tasks that completed at the first execution with no message | up |
| The messages for each task | down |
| The tasks that the orchestrator took back | down |
| The cost of each completed task | down |
| The lines that changed after the worker | down |

This is the goal of `AGENTS.md` in numbers: review shrinks over time.

**Improve.** An execution needed help when it received a message, ended as `blocked`, was taken back, or had its change corrected before the merge.

1. The orchestrator writes its cause, with the measurement and the lines of the session file that show it. A cause holds only what the records show, as a finding of the `dbc` skill does.
2. The cause names what to change. It is one of five:
   - the task: the requirement, the criterion or the verification was not enough. The fix is in how the skill writes a task.
   - the agent: its prompt, a client tool or an extension.
   - the worker: its workflow.
   - the image: a program that the work needs is not there.
   - a check: a rule that the agent broke has no check yet (rule 3).
3. The task is frozen as a scenario of slice 4.
4. The change is one pull request. Its evaluation compares the old variant with the new one on the whole scenario set. It merges when the new variant is not worse.

## Message

Ruled as R2 and R4. The human asked for it on 2026-12-08: the run command takes more input while the agent runs, because an orchestrator must be able to change the direction.

**Trial T8**, on 2026-12-08, on macOS with Podman 5.5.1, pi 1.8.0 and the image `node:24-bookworm-slim`. The scripts are in `.dev/trial-slice-4/`. The agent ran in one container and the fake model provider in a second one, on a private network, as in trial T3 of slice 2. The standard input of `podman run -i` carried one JSON line for each message. The fake scripted one `bash` call that sleeps for 4 seconds, and then three texts.

| Moment | Input | Observed |
| ------ | ----- | -------- |
| 2.0 s, during the `bash` call | A first message | pi queued it. The `bash` call ran to its end at 4.1 s. The next request to the fake held the result of the tool and then the message. |
| 2.5 s, during the `bash` call | A second message | pi queued it. It entered after the answer to the first message, in the same run of pi. The agent settled once, after both answers. |
| 9.5 s, the agent had settled | A third message | A new turn started in the same session. The request held every earlier message. |
| 11.5 s | The end of the input | The process exited with 0. One session file held all three messages. |

What T8 showed:

- **A message works through `podman run -i`,** with the SDK calls that pi gives for it. The run command of slice 2a needs one option, and `agent prompt` reads its standard input.
- **A message does not interrupt a tool call.** It enters after the call. To change the direction at once, the orchestrator stops the execution (plan ruling 52) and gives the task again.
- **The process must stay after the agent settled,** or an answer of the orchestrator finds nobody. So the end of an execution needs a rule. It is the hold time of R4.
- **"The last text of the agent" is not enough as an output.** One settle covered two answers. The orchestrator needs each event of the execution. Layer 2a prints the last text only. Layer 2e of slice 2 adds the event stream, as a part of the output of an agent (R7, R8).

The path of a message. Its records are proposed:

```
orchestrator ──command──► message record ──► worker ──standard input──► agent run ──► pi
```

- The orchestrator never talks to an agent. A worker talks to the world (plan ruling 49).
- In the file-based form, a message is a record that the giver writes, and the worker reads it with its heartbeat (plan ruling 51). Later the server holds the message, and the answer to a heartbeat carries it with the status of the task.
- The agent keeps no record of a message. Its session file holds the message as a user message.

## Output of an agent

Ruled as R7 and R8: a contract defines what an agent produces for its worker, and a new layer 2e of slice 2 builds it. Its form below is proposed. The plan file of that layer is `.agents/plans/kanthord/2e-agent-output.md`, which takes this proposal (R16 of slice 2). The form is ruled in slice 2, as R21, R22 and R24 to R30.

Why the worker needs more than slice 2a gives, which is the last text of the agent and an exit code:

- **The limit of cost.** The worker stops an execution at its limit (R6), so it must know the cost while the agent runs.
- **The pull request.** The worker makes it (R5), in the shape of rule 7. It needs what was done, and each decision with its door.
- **The end.** The worker must know whether the agent says that it is done or that it cannot go on. The first leads to the verification. The second leads to a handoff.
- **T8.** One settle covered two answers, so the last text does not show what happened.

The output has three parts:

| Part | Form | What the worker does with it |
| ---- | ---- | ---------------------------- |
| Event | The standard output of `agent run`: one JSON line for each event of pi, unchanged, with the session header first (R30 of slice 2). Among them are the end of a turn with its usage, the start and the end of a tool call, and the settle. Layer 2e adds no event of its own. | It knows that the agent is active, for its heartbeat. It adds up the cost and stops at the limit. It writes the events to a file for the watch of the orchestrator. |
| End | The exit code, and the error line of 2a on the standard error (R30 of slice 2). | It writes the error of the execution. |
| Output file | One Markdown file that the agent writes to its writable place before it settles. It has the form of a record file: `version` in the frontmatter, and the sections `summary`, `decision`, `remaining`, `blocker` and `suggestion`. | See the table below. |

What the worker does with each part of the output file:

| Part | Content | Use |
| ---- | ------- | --- |
| `summary` | What the agent did | The conclusion of the pull request |
| `decision` | Each decision with its door: `one-way` or `two-way` | The decisions of the pull request (rule 1) |
| `remaining` | What is left to do | The handoff |
| `blocker` | What stops the agent, and what it needs | The handoff, as a blocker (plan ruling 10) |
| `suggestion` | What a follow-up task should do | The handoff, as a suggestion (plan ruling 10) |

- **The output file holds no claim** (R26 of slice 2). The worker derives an output verdict from it (R27 of slice 2): `incorrect` when the file is missing or breaks its schema, then `blocker`, then `remaining`, else `finished`. A blocker and remaining work lead to different flows, defined later. `incorrect` stays between the worker and the agent until the agent fixes the file.
- **The output file is not an outcome.** The verification decides (plan ruling 40). An agent that says it is done and fails the verification is `blocked`.
- **The agent still writes no record** (plan ruling 49). The output file is the input of the worker. The worker checks it by its schema and writes each record itself.
- **A missing output file is `incorrect`** (R27 of slice 2): the worker asks the agent to write it. An agent run that was stopped gets no verdict, and the rules of a limit apply.
- **The session file is not part of this contract.** Its format belongs to pi. It stays an evidence, and only the code of the measurement reads it. R84 of slice 3 changes it: the session file is no evidence, and it stays in the directory of the client.
- **The file of the events is published.** The worker writes it under `file/` of its execution, and an evidence links it, as for the session file. Everything under `file/` is published (plan ruling 47, and R55 of slice 1). So it passes the scanner before it leaves the machine. Trial T12 of slice 2 answers the question of the plan of 2e: every event holds the output of a tool call after the secret guard of 2d changed it, but `tool_execution_update`, which holds it before. The human accepts that as a known limit (R25 of slice 2), and the scanner is what keeps such a file from a publication: it finds a secret inside a JSON line (R47 of slice 2). R84 of slice 3 changes it: the file of the events is no evidence, and it is never published.
- **The cost of a turn comes from the prices of the models file.** A model with no price reports a cost of 0, so a limit of cost never stops it (trial T11 in `4-evaluation.md`). The worker refuses to start such an execution (R12).

## Limit and handoff

Ruled as R6: at a limit the task becomes `blocked`, and a handoff says what the execution left. The human asked whether another status fits better. The status stays `blocked` (R8):

- **The contract gives it today, with no change.** An execution with an error has the outcome `blocked` (`contracts/src/v1/outcome.ts`).
- **The move out of it is the place of the decision.** The table of moves of slice 1 holds the move from `blocked` to `available`, by the giver, when the blocker is resolved (`1-file-based-contract.md`, "The status of a task"). Resume or fresh is decided at that move.
- **The cause is an error code, not a status.** `error.execution.limit.time` and `error.execution.limit.cost` say why. A new status is a new integer of plan ruling 37 for what a code says already.

The rest of this section is proposed.

**Two steps at a limit,** so that the agent can say what is left:

1. At the limit, the worker sends a message: the limit is reached, write the output file now. This is the message of R2.
2. After a short time, the worker stops the agent run (plan ruling 52).

The agent run can end between the two steps. `agent stop` then answers `error.container.name.unknown` (R14 of slice 2), and the worker does not take that for a failure.

The worker then keeps the checkpoint and writes the handoff. In slice 4 there is no message yet, so a limit is step 2 alone, and an evaluation never resumes.

**The handoff** is a record that the worker writes: its execution, its worker, its kind (plan ruling 10), its cause as an error code, what was done and what is left from the output file, what names the checkpoint, and a proposal for the next execution: resume or fresh.

**Resume and fresh:**

- **Resume.** The next execution gets the checkpoint back: the same working directory and the same session. Only the worker that keeps the checkpoint can do it (R9).
- **Fresh.** The next execution starts from the position of the binding, with a new session, and it receives the task alone. Any worker can do it.

**Who decides.** The worker proposes by a program, from the cause. The giver decides when it moves the task from `blocked` or `paused` to `available`. From `paused`, the move function of slice 1 accepts that only after the execution ended, and a worker that stops for a pause ends its execution as `blocked`. The proposal by cause:

| Cause | Proposal | Why |
| ----- | -------- | --- |
| A human paused the task (plan ruling 51) | resume | Nothing was wrong. |
| A limit, for the first time | resume | The work was on its way, and the handoff says what is left. |
| A limit, for the second time | fresh, or the orchestrator takes the task back | One resume did not arrive. |
| The container was killed, or the client process died | resume | The checkpoint is on the machine. The handoff says only what the worker knows itself. |
| The verification failed after the verdict `finished` | resume | The next execution receives the output of each failed command. |
| The output file holds a blocker, and the giver answered it | resume | The answer is the missing part. |
| The task changed: its requirement, its criterion or its verification | fresh | The earlier work answers another task. |
| The giver says that the direction was wrong | fresh | A resume carries the wrong direction on. |
| The worker of the checkpoint does not come back | fresh | Nobody else can resume (R9). |
| An evaluation | fresh, always | Two executions must be comparable. |

## Checkpoint and resume

Ruled as R9. The human asked for a design of how the work of an execution that stopped is kept and given back to the next agent. And the human ruled the limit: for now, only the same worker on the same machine resumes. The human approved the design below as R10. Its numbers and its names are ruled when layer 5b starts: see H1 to H7.

**A checkpoint** is what a worker keeps of an execution that stopped. It has four parts:

| Part | What it holds | After a stop in the limit | After a kill |
| ---- | ------------- | ------------------------- | ------------ |
| The working directory | The clone of the repository: the commits, the changes that are not committed, and the files that Git does not track, for example the installed dependencies | As the agent left it. A command that was running is cut. | The same |
| The session file | Each message up to the stop | It ends with the tool call, its result as aborted, and an aborted message of the agent (T10). | It ends with the tool call, with no result (T10). |
| The output file | What the agent did, what is left and what blocks it | It is there when the agent wrote it. The two steps at a limit ask for it. | It is there only when the agent wrote it before. |
| The events | The usage and each event up to the stop | Whole | Up to the kill |

What a checkpoint does not hold: the container. Plan ruling 52 removes it, and with it each process and each file outside a mount, for example a program that the agent installed. So the image and the mounts carry all that the work needs.

**How a worker keeps it:**

- **It keeps what it has, and it copies nothing.** The directories that the worker mounted into the agent run are the checkpoint. They are in the directory of its client, one place for each task.
- **It changes nothing in the working directory.** No commit and no clean at a stop. The agent finds what it left.
- **A task has one checkpoint,** the one of its last execution. One worker at a time holds a task (plan ruling 18).
- **The handoff names it:** the id of the worker, the commit at the head of the working directory, and the name of the session file.
- **The change leaves the machine as an evidence.** At each stop, the worker writes the change of the working directory against the position of the binding as a patch, and the session file, as evidence of the execution (R84 of slice 3 keeps the session file out of the evidence: the plan of this layer rules it again), under `file/` of its record directory. The giver reads them to decide. They pass the scanner before they are published (plan ruling 47).
- **It is removed when nobody can resume it:** the task is `completed` or `discarded`, or an execution of the task started fresh. Its evidence is written before, so the removal deletes nothing that a reader can ask for.

**How a worker gives it back.** The next agent run gets four things:

1. The same working directory, on the same mount as before.
2. The same session, continued. `agent prompt` opens the session file of the checkpoint and starts no new one. This is one new option, and layer 5b adds it. The plan of 2a says that `--session` names a directory where pi writes one session file for each agent run. After a resume one file holds two agent runs (T10), so the option changes that sentence of the contract of 2a, and the session of 5b runs the `dbc` skill on that contract before the build.
3. One prompt that the worker writes by a program, the resume prompt: the cause of the stop, the answer of the giver, the output of each failed command of the verification, that a command may have been cut, and the limit of this execution.
4. An empty writable place, for a new output file. The earlier output file is in the handoff.

**Trial T10**, on 2026-12-08, with the machine and the versions of T8. The scripts are in `.dev/trial-slice-4/`. The fake scripted one `bash` call that writes `half` to a file, sleeps for 60 seconds, and then writes `whole`. The first agent run was stopped during the sleep. A second agent run started in a new container with the same two mounts, opened the session file, and sent one prompt.

| The first agent run ended by | What the session file held | What the fake received from the second agent run |
| ---------------------------- | -------------------------- | ------------------------------------------------ |
| `podman stop`, with the signal handler of T7. Exit code 1. | The prompt, the tool call, its result as an error, and an aborted message of the agent | The prompt, the tool call, the result "Command aborted", and then the resume prompt |
| `podman kill`. Exit code 137. | The prompt and the tool call, with no result | The prompt, the tool call, a result "No result provided" that pi added, and then the resume prompt |

What T10 showed:

- **The two mounts are enough.** A new container continued the session. Nothing else of the first container was needed.
- **pi closes the open tool call itself,** also after a kill. The second agent run exited with 0 in both cases.
- **The command was cut in the middle.** The file held `half` in both cases. The resume prompt must say that a command may have been cut.
- **One session file holds both executions.** After the stop it grew from 8 entries to 10, and after the kill from 6 to 8. So a measurement counts the entries from the start of its own execution. Each entry holds a timestamp (T8).
- **Not tried:** a kill at the moment at which pi writes an entry, a session file that an older version of pi wrote, and a real model provider.

**Who may resume.** Ruled as R9: only the worker that keeps the checkpoint, on its machine.

- **An execution names its worker.** The execution record of today has no such column (`contracts/src/v1/execution.ts`). The handoff takes the worker from its execution.
- **A worker keeps its id.** The id is in the directory of its client, so it is the same after a restart of the client process, and it is on one machine.
- **A task that waits for a resume is taken by that worker only.** Every other worker passes over it. In the file-based form the worker checks it. Later the server checks it when it grants the lease, as a part of the eligibility of plan ruling 1.
- **The worker checks two things before it resumes:** the id of the handoff is its own, and its checkpoint is there with the commit and the session file that the handoff names. If one fails, it refuses with an error code, and it starts no agent. The task is `blocked` again, with a handoff that proposes fresh.
- **When that worker does not come back, the task waits.** The giver changes its answer to fresh, and then any worker takes the task. The time that a task waited for a resume is a measure.
- **A checkpoint that travels to another machine is a later ruling.** The patch and the session file are an evidence already, so the parts are there.

## Layers

| # | Layer | What proves it |
| - | ----- | -------------- |
| 5a | A message to an execution that runs | E2E with the fake model provider and a real worker: a message that is written during a scripted tool call is in the next request that the fake receives. A message to an evaluation is refused. The options of `agent run` and `agent prompt` that carry a message move before slice 3, as layer 2f of slice 2 (R24 of slice 2). This layer keeps the message record and the worker. |
| 5b | The handoff and the checkpoint of an execution that stopped | E2E with the fake model provider and real Git: an execution reaches its limit, the task is `blocked`, and a handoff names the worker and the checkpoint. After a resume by the same worker, the working directory holds what the first execution left, and the fake receives the earlier messages and then the resume prompt. A worker with another id passes over the task, and a resume with no checkpoint is refused. After a fresh start, the next execution starts from the position of the binding, and the change of the earlier execution is an evidence. This layer changes the contract. |
| 5c | The skill `orchestrate` | E2E with the fake model provider: the scripts of the skill give a task, start the client, wait, send a message, answer a handoff, and read the outcome and the measurement. `e2e/skills.test.ts` already checks the frontmatter of each skill. |
| 5d | The record of dogfooding | E2E with the fake model provider and a fake of GitHub: the groups of "Measure" are computed, a cause is written in its form, and one command freezes a task as a scenario. |
| 5e | The first real work | Not an E2E test. One task of slice 6 goes through the skill with a real model provider, and the pull request of the worker merges. Milestone 2. |

## Rules of dogfooding

Proposed. Each one becomes a check in the layer that builds it, where code can decide it (rule 3).

- **A slice never waits for a worker.** When a task ended as `blocked` twice, the orchestrator takes it back and does it itself. The record says so, and the task becomes a scenario. This is rule 9: never trade a working product for unfinished complexity.
- **A worker gets no unruled decision.** The orchestrator raises a `one-way` decision and a decision at level 1 or 2 before it gives the task. An agent that finds one names it as its blocker, and it does not go past it on a guess (rule 2).
- **The rules of the repository reach the agent.** The agent loads `AGENTS.md` from its working directory (R3 of slice 2). The verification of a task of this repository is the gate.
- **The human still reads only the `one-way` decisions.** The pull request of a worker has the shape of rule 7. A quiz is optional and gates nothing (the `quiz` skill). When the human asks for one, a session that is not the orchestrator gives it.
- **Nothing is published unchecked** (plan ruling 47). A session file, a file of events, the patch of a checkpoint and a record of dogfooding pass the scanner of slice 2c before they leave the machine. The body of a pull request passes it too.
- **No dogfooding before slice 2d and slice 4.** Before 2d, the output of a command can carry a secret into the session file. Before slice 4, nothing is measured.

## Needs from earlier slices

| Slice | Need | State |
| ----- | ---- | ----- |
| 2 | The output of an agent: the events, the end and the output file (R7). | Layer 2e of slice 2 (R8, and R16 of slice 2). Its plan file is `.agents/plans/kanthord/2e-agent-output.md`. |
| 2 | `agent prompt` opens a session file that is there and continues it. | Layer 5b adds the option. It changes the contract of 2a: one session file then holds more than one agent run. |
| 2a | `agent run` passes its standard input to the container, behind an option. `agent prompt` reads a message from it. | Layer 2f of slice 2 adds it, before slice 3 (R24 of slice 2). The message record and the worker part stay in layer 5a (R2). |
| 3 | The client runs in the background from a command, and a second command stops it. | Layer 3f of slice 3: `client serve --detach` and `client stop` (R137, R138 of slice 3). |
| 3 | A worker has an id that stays the same after a restart of its client, and an execution names its worker (R9). | Ruled as R24 of slice 3: `worker_<ulid>`, kept in the directory of the client, and `worker_id` on the execution record. Layer 3b builds it. |
| 3 | The worker writes each event of its agent run to a file under `file/` of its execution, and an evidence links it. | Layer 3b of slice 3, by `mission.evidence.add` (R23, R26 and R44 of slice 3). |
| 3 | The worker pushes the branch and makes the pull request (R5). Its body comes from the output file. GitHub is an external platform, and `e2e/fake/gh.ts` is its fake today. | Layer 3e of slice 3, to a `file://` remote and the fake (R15 and R31 of slice 3). |
| 3 | The image of an agent can carry what a task repository needs. This repository needs `pnpm` and its dependencies. | Open. See M4. The verification runs in the container of the agent (R10 of slice 3), so what the agent installs is there for it. |
| 4 | The measurement, the scenario, the comparison and the limit. | `4-evaluation.md`. |

## What the plan of slice 3 changes

The plan of slice 3 is `3-worker-and-client.md`, in issue #66, ruled by the human on 2026-12-10. A ruling number below is a number of slice 3.

- **The message moves to slice 3.** Layer 3g of slice 3 builds it: the message in `runtime.json` of its task, the worker side, and the command `client message <task> <text>` (R33, R35 to R40). The message record that this plan proposes is not built. Layer 5a keeps the refusal of a message to an evaluation and the two steps at a limit. The guardrails of slice 3 use no message: the worker sends the work back by one more `run` of the agent (R19).
- **The scripts of layer 5c call commands that exist:** `client stop`, `client pause <task>` and `client message <task> <text>` (R35). Layer 5c keeps the rest of the skill.
- **The hold time is removed** (R34). It changes R4 and O3, and the sentence "The process must stay after the agent settled" under the message: the worker closes the stream when the agent settles, and a message that comes later, while the execution runs, starts a round (R159 of slice 3). The human needs to send one more prompt while the agent works and to stop it by a pause, and no conversation. An answer to a `blocker` is the row "The output file holds a blocker, and the giver answered it" of the table of handoffs: a resume of layer 5b. So layer 5a builds no wait and no way to end a wait.
- **A part of layer 5b is built in layer 3c.** One instance of an agent is one pi session, and each later `run` continues its session file (R2, R19, R42 of slice 3). A resume needs a new instance on the session file of the checkpoint, and layer 5b rules how the instance gets that file.
- **A checkpoint depends on a repository copy.** The working directory borrows its history from the copy of the client (R15). So a resume mounts the copy at the same path, and the copy never deletes an object. The worker still keeps what it has and copies nothing.
- **H5 is ruled** as R24: `worker_<ulid>`, and `worker_id` on the execution record.
- **The orchestrator has two commands for a task that runs:** a pause and a message (R35). For every other move a giver still edits `runtime.json` by hand, around the lock of the worker (R20), until layer 5c adds its commands.
- **The client talks to a root through `Mission`** (R21 to R23). The server of slice 6 gets a second SDK with the same four operations.

## Ruled so far

Ruled by the human on 2026-12-08. A ruling of this slice is recorded here, so that a ruling number is unique in slice 5.

| # | Ruling |
| - | ------ |
| R1 | Dogfooding is slice 5, and the slices of the server move from 5 to 9 to 6 to 10 (plan ruling 53). It was D1. |
| R2 | The message is built in layer 5a, through the agent, the worker and the record. Slice 2a stays as the human ruled it (plan ruling 55). It was D2. R24 of slice 2 moves one part before slice 3, as layer 2f: the standard input of `agent run`. |
| R3 | The skill is `orchestrate`, and the term is `orchestrator` (plan ruling 54). It was D3. |
| R4 | A message has one kind. It enters at the next moment at which the agent can take it: after the current tool call, or as a new turn when the agent has settled. The worker has a hold time: when the agent settles, the worker waits that long for a message. The orchestrator can end the wait at once. In an evaluation the hold time is 0 (plan ruling 55). It was M1 and M2. |
| R5 | The worker pushes the branch and makes the pull request, on the repository that the task binds (plan ruling 57). The human gave the reason: this is what the bindings are for. It was M3, and it replaces the proposal that the orchestrator opens the pull request. |
| R6 | An execution has a limit of time and a limit of cost. At a limit the task becomes `blocked`, and a handoff says what the execution left. The next execution resumes the work or starts fresh, and the design says which case is which. It changes the contract (plan ruling 58). It was M6. |
| R7 | A contract defines what an agent produces for its worker (plan ruling 59). The human added it to the ruling on M1 and M2, and said that it changes the plan of slice 2. That plan is on `main` since pull request #22, and its R16 records the ruling. |
| R8 | The output of an agent is built in a new layer 2e of slice 2, after 2d and before slice 3. Layer 2a stays as it is planned. And the status at a limit stays `blocked`: the human asked for a better one, and approved the proposal to keep it. It was D4. R19 and R25 of slice 2 change the order: 2e no longer waits for 2d, and slice 3 starts after 2f (R38 of slice 2), and after 2g since R88 of slice 2. |
| R9 | A resume needs a design of how the work of an execution that stopped is kept and given back to the next agent. For now, only the same worker on the same machine resumes: workers on several machines register to KanthorD, and what one of them keeps does not travel to another (plan ruling 60). |
| R10 | The design under "Checkpoint and resume" is approved. The worker keeps the mounted directories as they are and copies nothing. The handoff names the worker, the commit and the session file. The next agent run gets the same working directory, the same session continued, and a resume prompt that the worker writes by a program. Only the worker of the checkpoint resumes, and it checks its id and its checkpoint first. The other choice was a resume with a new session that receives the handoff as a text. H1 to H7 are the parts of the design, and each one is ruled with its numbers and its names when layer 5b starts. It was D5. |
| R11 | A handoff has its own table under the root, `handoff/` (R59 of slice 1), and the worker writes its record. The giver writes its answer, resume or fresh, as a runtime column of the task in `runtime.json`, in the same write as its move to `available`. With two files, a worker could take the task between the move and the answer. It changes the contract: `runtime.json` refuses an unknown key today (R60 of slice 1). It was a part of H2. |
| R12 | A limit of cost needs a price: the worker refuses to start an execution with a limit of cost for a model with no price (R4 of slice 4). |

## Decisions to rule now

None is open. D1 to D5 are ruled: see R1, R2, R3, R8 and R10. R11 and R12 rule two recommendations ahead of their layers.

## To rule when this slice starts

Each one carries a recommendation. The human rules.

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| O1 | The form of the output file (R7). | The table under "Output of an agent". Its schema is a contract in `contracts/src/v1/`. | Ruled as R26 of slice 2: the file has no `claim`, and the rest is as recommended. One-way: a contract. |
| O2 | How the agent comes to write the output file. | The worker says it in the prompt first. A client tool that takes the parts and writes the file comes when the numbers show that the agent forgets the file or breaks its form. | Ruled as R28 of slice 2, as recommended. Two-way: an internal of the agent. |
| O3 | The hold time and the output file (R4). | With the verdict `finished` (R27 of slice 2), the worker runs the verification at once and does not wait. The hold time is for `blocker` and `remaining`. `incorrect` gets no hold time: the worker sends the errors back at once. The flows of a handoff, defined later, can narrow it. This narrows R4. | Ruled as R29 of slice 2, as recommended. One-way: a contract. |
| H1 | What a resume does when the session file cannot be opened. R10 rules that a resume continues the session of pi. | When the session file cannot be opened, the worker starts a new session in the same working directory, with the handoff as its input, and the execution record says so. | One-way: a contract. |
| H2 | The columns of a handoff record, and the name and the values of the runtime column that holds the answer of the giver. R11 rules where each one lives. | The columns that "Limit and handoff" lists for a handoff. The runtime column is an integer enum (plan ruling 28), and its name is singular (plan ruling 32). | One-way: a contract. |
| H3 | Whether the worker pushes the work of an execution that stopped. | No. Nothing is pushed before the task passes its verification. The change is an evidence, as a patch. This changes the first proposal, which pushed the work so that another worker could take it. | Two-way |
| H5 | The id of a worker, and the column of the execution that names it (R9). | `worker_<ulid>`, kept in the directory of the client. The execution record gains `worker_id`. | One-way: a contract. |
| H6 | When a checkpoint is removed. | When the task is `completed` or `discarded`, or when an execution of the task started fresh, and only after its evidence is written. | One-way: a deletion of data. |
| H7 | What the worker does to the working directory at a stop. | Nothing: no commit and no clean. | Two-way |
| H4 | The time between the message at the limit and the stop. | The human sets it with the numbers of the limit. | Two-way |
| M4 | Where the verification of this repository runs. The gate needs a running Podman (R8 of slice 2), and an agent run is inside a container (plan ruling 16). So `node --run check` cannot pass inside the container of an agent as it is. | A trial first: Podman inside the container, without more rights on the host. If it fails: the verification of a task leaves out the container tests, and the gate on the pull request runs them. The socket of the host engine is never mounted, because it gives the host away. | One-way: a security boundary. Not verified: no trial ran. |
| M5 | Rule 6 allows two agent streams. It does not say whether an execution is a stream. | An execution is a stream, and the orchestrator is not one while it writes no code. So at most two executions run at the same time, until the numbers support more. | Level 1: `AGENTS.md`. |
| M9 | The credential with which the worker pushes and makes the pull request (R5). | A credential of the client that can write to the bound repository only. The human gives it. | One-way: a credential. Level 1. |
| M10 | The numbers of the limit for one execution of dogfooding (R6). | The human sets them, as E9 of slice 4. With the subscription of Anthropic, pi says that each token is billed (R5 of slice 4). | One-way: a recurring cost. |
| M7 | Where the record of dogfooding lives (plan ruling 47). | The raw record stays in `.dev/dogfood/`, in the layout of the file-based contract, so that the server of slice 6 can import it. The pull request of each slice holds the table of its executions. A weekly report as an issue follows when there is a week of data, by the mechanism of the weekly DbC report. | Two-way |
| M8 | The form of a cause. `docs/vocabulary.md` defines a finding by a clause. | The term `finding` grows: one cause that breaks a clause, or that made an execution need help. One directory and one table hold both. | Two-way |

## New terms

They enter `docs/vocabulary.md` in the pull request that first builds them.

| Term | Meaning |
| ---- | ------- |
| dogfooding | The use of KanthorD to build KanthorD. |
| orchestrator | A harness session that plans work with the human, gives it to workers as tasks, and reads their outcomes. |
| scenario | A task and a repository at a position, kept so that an evaluation can run it again. |
| variant | What an evaluation holds fixed and what a comparison changes: the model provider, the model and its thinking level, the revision of the agent, the kind and the revision of the worker, the kind of the platform, the version of pi, the task format and the workflow (`4-evaluation.md`, "Variant"). |
| measurement | The numbers of one execution, computed by code. |
| message | A text that an orchestrator sends to an execution that runs. |
| limit | The most time or the most cost that one execution may take. |
| output | What an agent produces for its worker: the events, the end and the output file. |
| checkpoint | What a worker keeps of an execution that stopped, on its own machine: the working directory, the session file, the output file and the events. |
| resume | To start the next execution of a task from its checkpoint. Only the worker that keeps the checkpoint can do it. |
| fresh | To start the next execution of a task from the position of its binding, with a new session. |
