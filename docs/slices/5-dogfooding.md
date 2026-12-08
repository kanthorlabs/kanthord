# Slice 5: dogfooding

Status: planned, as an outline. Ruled in part by the human on 2026-12-08: see "Ruled so far". Not started. It starts after slice 4 is done. Its session details this plan, and the human rules what is still open, before the build.

## Result

A harness session loads the skill `orchestrate`. With it, the session and the human plan a piece of work, give it to file-based workers as tasks, watch each execution, send a message when the direction must change, and read each outcome. The worker makes the pull request. An execution that stops at its limit leaves a handoff, and the next execution resumes the work or starts fresh. Each execution leaves a measurement. Milestone 2 is the first pull request of this repository that a worker made.

From slice 6 on, each slice is built this way. Its pull request reports the measurements of its executions, so each slice shows whether the agent and the worker got better.

## Why it is its own slice

Ruled as R1.

- **Its proof differs.** Slice 4 proves a measurement that can be repeated. This slice proves a way of working with a human in it.
- **An evaluation takes no message, and dogfooding needs one.** A message makes two executions impossible to compare. In dogfooding a message is itself a number: the fewer an execution needs, the better the agent and the worker are.
- **The order follows rule 10.** The measurement of slice 4 is the base. Dogfooding without it collects nothing that can be compared.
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
6. **Collect.** The worker has made the pull request, with the report of rule 8 from the output of its agent. The orchestrator reads the outcome, the evidence and the pull request. For a task that is `blocked`, it reads the handoff and answers: resume or fresh.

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
- **"The last text of the agent" is not enough as an output.** One settle covered two answers. The orchestrator needs each event of the execution. Slice 2a leaves the event stream to slice 3, and R7 now asks for it as a part of the output of an agent.

The path of a message. Its records are proposed:

```
orchestrator ──command──► message record ──► worker ──standard input──► agent run ──► pi
```

- The orchestrator never talks to an agent. A worker talks to the world (plan ruling 49).
- In the file-based form, a message is a record that the giver writes, and the worker reads it with its heartbeat (plan ruling 51). Later the server holds the message, and the answer to a heartbeat carries it with the status of the task.
- The agent keeps no record of a message. Its session file holds the message as a user message.

## Output of an agent

Ruled as R7: a contract defines what an agent produces for its worker. Its form below is proposed. It changes the commands of slice 2a, so the plan of slice 2 takes it (issue #21).

Why the worker needs more than slice 2a gives, which is the last text of the agent and an exit code:

- **The limit of cost.** The worker stops an execution at its limit (R6), so it must know the cost while the agent runs.
- **The pull request.** The worker makes it (R5), in the shape of rule 8. It needs what was done, and each decision with its door.
- **The end.** The worker must know whether the agent says that it is done or that it cannot go on. The first leads to the verification. The second leads to a handoff.
- **T8.** One settle covered two answers, so the last text does not show what happened.

The output has three parts:

| Part | Form | What the worker does with it |
| ---- | ---- | ---------------------------- |
| Event | The standard output of `agent run`: one JSON line for each event. The start. The end of a turn with its usage. The start and the end of a tool call. A message that was taken. The settle. The end with its reason. | It knows that the agent is active, for its heartbeat. It adds up the cost and stops at the limit. It writes the events to a file for the watch of the orchestrator. |
| End | The exit code, and the reason in the last event. | It writes the error of the execution. |
| Output file | One Markdown file that the agent writes to its writable place before it settles. It has the form of a record file: `claim` in the frontmatter, and the sections `summary`, `decision`, `remaining`, `blocker` and `suggestion`. | See the table below. |

What the worker does with each part of the output file:

| Part | Content | Use |
| ---- | ------- | --- |
| `claim` | `completed` or `blocked` | `completed`: the worker runs the verification. `blocked`: the worker holds the execution open for a message (R4), and then ends it. |
| `summary` | What the agent did | The conclusion of the pull request |
| `decision` | Each decision with its door: `one-way` or `two-way` | The decisions of the pull request (rule 1) |
| `remaining` | What is left to do | The handoff |
| `blocker` | What stops the agent, and what it needs | The handoff, as a blocker (plan ruling 10) |
| `suggestion` | What a follow-up task should do | The handoff, as a suggestion (plan ruling 10) |

- **A claim is not an outcome.** The verification decides (plan ruling 40). An agent that claims `completed` and fails the verification is `blocked`.
- **The agent still writes no record** (plan ruling 49). The output file is the input of the worker. The worker checks it by its schema and writes each record itself.
- **No output file is a valid output.** An agent that was stopped wrote none. The worker reads it as `blocked` with empty sections.
- **The session file is not part of this contract.** Its format belongs to pi. It stays an evidence, and only the code of the measurement reads it.

## Limit and handoff

Ruled as R6: at a limit the task becomes `blocked`, and a handoff says what the execution left. The human asked whether another status fits better. The proposal is to keep `blocked`:

- **The contract gives it today, with no change.** An execution with an error has the outcome `blocked` (`contracts/src/v1/outcome.ts`).
- **The move out of it is the place of the decision.** Issue #28 rules the move from `blocked` to `available`, by the giver, when the blocker is resolved. Resume or fresh is decided at that move.
- **The cause is an error code, not a status.** `error.execution.limit.time` and `error.execution.limit.cost` say why. A new status is a new integer of plan ruling 37 for what a code says already.

The rest of this section is proposed.

**What an execution leaves when it stops in the middle:**

| What | Where | After a kill |
| ---- | ----- | ------------ |
| The work: the commits and the changes that are not committed | The mount of the repository | It stays (plan ruling 52). |
| The session file | The mount of the session | It holds what pi had written at that moment (the plan of slice 2a, pull request #22). |
| The output file | The writable place of the agent | It is there only when the agent wrote it before. |

**Two steps at a limit,** so that the agent can say what is left:

1. At the limit, the worker sends a message: the limit is reached, write the output file now. This is the message of R2.
2. After a short time, the worker stops the agent run (plan ruling 52).

The worker then commits what the working directory holds and pushes it to a position of this execution, so that another worker can take the work. It writes the handoff. In slice 4 there is no message yet, so a limit is step 2 alone, and an evaluation never resumes.

**The handoff** is a record that the worker writes: its execution, its kind (plan ruling 10), its cause as an error code, the position where the work is, what was done and what is left from the output file, and a proposal for the next execution: resume or fresh.

**Resume and fresh:**

- **Resume.** The next execution starts from the position that the handoff names, and it receives the handoff as a part of its input.
- **Fresh.** The next execution starts from the position of the binding, and it receives the task alone. The earlier work is never deleted: it stays at its position, as an evidence.

**Who decides.** The worker proposes by a program, from the cause. The giver decides when it moves the task from `blocked` to `available`. The proposal by cause:

| Cause | Proposal | Why |
| ----- | -------- | --- |
| A human paused the task (plan ruling 51) | resume | Nothing was wrong. |
| A limit, for the first time | resume | The work was on its way, and the handoff says what is left. |
| A limit, for the second time | fresh, or the orchestrator takes the task back | One resume did not arrive. |
| The container was killed, or the worker died | resume | The commits are there. The handoff says only what the worker knows itself. |
| The verification failed after the claim `completed` | resume | The next execution receives the output of each failed command. |
| The agent claims `blocked`, and the giver answered the blocker | resume | The answer is the missing part. |
| The task changed: its requirement, its criterion or its verification | fresh | The earlier work answers another task. |
| The giver says that the direction was wrong | fresh | A resume carries the wrong direction on. |
| An evaluation | fresh, always | Two executions must be comparable. |

## Layers

| # | Layer | What proves it |
| - | ----- | -------------- |
| 5a | A message to an execution that runs | E2E with the fake model provider and a real worker: a message that is written during a scripted tool call is in the next request that the fake receives. A message to an evaluation is refused. |
| 5b | The handoff of an execution that stopped | E2E with the fake model provider and real Git: an execution reaches its limit, the task is `blocked`, and a handoff names the position of the work. After a resume, the next execution starts from that position and the fake receives the handoff. After a fresh start, it starts from the position of the binding, and the earlier work is still there. This layer changes the contract. |
| 5c | The skill `orchestrate` | E2E with the fake model provider: the scripts of the skill give a task, start the client, wait, send a message, answer a handoff, and read the outcome and the measurement. `e2e/skills.test.ts` already checks the frontmatter of each skill. |
| 5d | The record of dogfooding | E2E with the fake model provider and a fake of GitHub: the groups of "Measure" are computed, a cause is written in its form, and one command freezes a task as a scenario. |
| 5e | The first real work | Not an E2E test. One task of slice 6 goes through the skill with a real model provider, and the pull request of the worker merges. Milestone 2. |

## Rules of dogfooding

Proposed. Each one becomes a check in the layer that builds it, where code can decide it (rule 3).

- **A slice never waits for a worker.** When a task ended as `blocked` twice, the orchestrator takes it back and does it itself. The record says so, and the task becomes a scenario. This is rule 10: never trade a working product for unfinished complexity.
- **A worker gets no unruled decision.** The orchestrator raises a `one-way` decision and a decision at level 1 or 2 before it gives the task. An agent that finds one claims `blocked` and names it as its blocker, and it does not go past it on a guess (rule 2).
- **The rules of the repository reach the agent.** The agent loads `AGENTS.md` from its working directory (R3 of slice 2, pull request #22). The verification of a task of this repository is the gate.
- **The human still reads only the `one-way` decisions.** The pull request of a worker has the shape of rule 8. The quiz of rule 7 stays, in a session that is not the orchestrator.
- **Nothing is published unchecked** (plan ruling 47). A session file and a record of dogfooding pass the scanner of slice 2c before they leave the machine. The body of a pull request passes it too.
- **No dogfooding before slice 2d and slice 4.** Before 2d, the output of a command can carry a secret into the session file. Before slice 4, nothing is measured.

## Needs from earlier slices

| Slice | Need | State |
| ----- | ---- | ----- |
| 2 | The output of an agent: the events, the end and the output file (R7). | Not in the plan of slice 2. See D4. |
| 2a | `agent run` passes its standard input to the container, behind an option. `agent prompt` reads a message from it. | Layer 5a adds it (R2). The commands that the human approved for 2a stay as they are until then. |
| 3 | The client runs in the background from a command, and a second command stops it. | Slice 3 has no plan yet. |
| 3 | The worker writes each event of its agent run to a file. | Slice 3 has no plan yet. |
| 3 | The worker pushes the branch and makes the pull request (R5). Its body comes from the output file. GitHub is an external platform, and `e2e/fake/gh.ts` is its fake today. | Slice 3 has no plan yet. |
| 3 | The image of an agent can carry what a task repository needs. This repository needs `pnpm` and its dependencies. | Open. See M4. |
| 4 | The measurement, the scenario, the comparison and the limit. | `4-evaluation.md`. |

## Ruled so far

Ruled by the human on 2026-12-08. A ruling of this slice is recorded here, so that a ruling number is unique in slice 5.

| # | Ruling |
| - | ------ |
| R1 | Dogfooding is slice 5, and the slices of the server move from 5 to 9 to 6 to 10 (plan ruling 53). It was D1. |
| R2 | The message is built in layer 5a, through the agent, the worker and the record. Slice 2a stays as the human ruled it (plan ruling 55). It was D2. |
| R3 | The skill is `orchestrate`, and the term is `orchestrator` (plan ruling 54). It was D3. |
| R4 | A message has one kind. It enters at the next moment at which the agent can take it: after the current tool call, or as a new turn when the agent has settled. The worker has a hold time: when the agent settles, the worker waits that long for a message. The orchestrator can end the wait at once. In an evaluation the hold time is 0 (plan ruling 55). It was M1 and M2. |
| R5 | The worker pushes the branch and makes the pull request, on the repository that the task binds (plan ruling 57). The human gave the reason: this is what the bindings are for. It was M3, and it replaces the proposal that the orchestrator opens the pull request. |
| R6 | An execution has a limit of time and a limit of cost. At a limit the task becomes `blocked`, and a handoff says what the execution left. The next execution resumes the work or starts fresh, and the design says which case is which. It changes the contract (plan ruling 58). It was M6. |
| R7 | A contract defines what an agent produces for its worker (plan ruling 59). The human added it to the ruling on M1 and M2, and said that it changes the plan of slice 2 (pull request #22). |

## Decisions to rule now

| # | Decision | Recommendation | Other choice |
| - | -------- | -------------- | ------------ |
| D4 | Where the output of an agent (R7) is built. | A new layer 2e in slice 2, after 2d and before slice 3: the events, the end and the output file. Layer 2a stays as it is planned, with the last text on the standard output. Layer 2e replaces that output before any worker reads it, so no caller breaks. | Layer 2a prints the events from the start. Its plan and its eleven cases change before its build, and its build is not started. |

## To rule when this slice starts

Each one carries a recommendation. The human rules.

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| O1 | The form of the output file (R7). | The table under "Output of an agent". Its schema is a contract in `contracts/src/v1/`. | One-way: a contract. |
| O2 | How the agent comes to write the output file. | The worker says it in the prompt first. A client tool that takes the parts and writes the file comes when the numbers show that the agent forgets the file or breaks its form. | Two-way: an internal of the agent. |
| O3 | The hold time and the claim (R4). | With the claim `completed`, the worker runs the verification at once and does not wait. The hold time is for the claim `blocked` and for no output file. This narrows R4. | One-way: a contract. |
| H1 | Whether a resume continues the session of pi, or starts a new session with the handoff as its input. | A new session. Another worker can then resume, with the repository and the records alone. A continued session sends its whole history again, and it carries on what led to the limit. A continued session for a pause in the same worker can follow when the numbers ask for it. Not verified: no trial continued a session file in a container. | One-way: a contract. |
| H2 | The record of a handoff, and where the giver writes its answer. | Its own table in the layout of issue #28. The worker writes the record. The giver writes its answer to a file of its own in that record, as issue #28 rules for `runtime.json`. | One-way: a contract. |
| H3 | The position to which the worker pushes the work of an execution that stopped. | A position of its own for each execution, so that a fresh start deletes nothing. | One-way: a contract. |
| H4 | The time between the message at the limit and the stop. | The human sets it with the numbers of the limit. | Two-way |
| M4 | Where the verification of this repository runs. The gate needs a running Podman (R8 of slice 2, pull request #22), and an agent run is inside a container (plan ruling 16). So `pnpm run check` cannot pass inside the container of an agent as it is. | A trial first: Podman inside the container, without more rights on the host. If it fails: the verification of a task leaves out the container tests, and the gate on the pull request runs them. The socket of the host engine is never mounted, because it gives the host away. | One-way: a security boundary. Not verified: no trial ran. |
| M5 | Rule 6 allows two agent streams. It does not say whether an execution is a stream. | An execution is a stream, and the orchestrator is not one while it writes no code. So at most two executions run at the same time, until the numbers support more. | Level 1: `AGENTS.md`. |
| M9 | The credential with which the worker pushes and makes the pull request (R5). | A credential of the client that can write to the bound repository only. The human gives it. | One-way: a credential. Level 1. |
| M10 | The numbers of the limit for one execution of dogfooding (R6). | The human sets them, as E9 of slice 4. | One-way: a recurring cost. |
| M7 | Where the record of dogfooding lives (plan ruling 47). | The raw record stays in `.dev/dogfood/`, in the layout of the file-based contract, so that the server of slice 6 can import it. The pull request of each slice holds the table of its executions. A weekly report as an issue follows when there is a week of data, by the mechanism of the weekly DbC report. | Two-way |
| M8 | The form of a cause. `docs/vocabulary.md` defines a finding by a clause. | The term `finding` grows: one cause that breaks a clause, or that made an execution need help. One directory and one table hold both. | Two-way |

## New terms

They enter `docs/vocabulary.md` in the pull request that first builds them.

| Term | Meaning |
| ---- | ------- |
| dogfooding | The use of KanthorD to build KanthorD. |
| orchestrator | A harness session that plans work with the human, gives it to workers as tasks, and reads their outcomes. |
| scenario | A task and a repository at a position, kept so that an evaluation can run it again. |
| variant | What an evaluation holds fixed: the model, the revision of the agent, the kind and the revision of the worker. |
| measurement | The numbers of one execution, computed by code. |
| message | A text that an orchestrator sends to an execution that runs. |
| limit | The most time or the most cost that one execution may take. |
| output | What an agent produces for its worker: the events, the end and the output file. |
| claim | What an agent says about its own work in its output file: `completed` or `blocked`. The verification decides the outcome. |
| resume | To start the next execution of a task from the work that the last one left. |
| fresh | To start the next execution of a task from the position of its binding. |
