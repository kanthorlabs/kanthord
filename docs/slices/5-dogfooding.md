# Slice 5: dogfooding

Status: proposed, as an outline. Not ruled. Not started. It starts after slice 4 is done. Its session details this plan, and the human rules it, before the build.

## Result

A harness session loads the skill `orchestrate`. With it, the session and the human plan a piece of work, give it to file-based workers as tasks, watch each execution, send a message when the direction must change, and collect each outcome. Each execution leaves a measurement. Milestone 2 is the first pull request of this repository whose change a worker made.

From slice 6 on, each slice is built this way. Its pull request reports the measurements of its executions, so each slice shows whether the agent and the worker got better.

## Why it is its own slice

- **Its proof differs.** Slice 4 proves a measurement that can be repeated. This slice proves a way of working with a human in it.
- **An evaluation takes no message, and dogfooding needs one.** A message makes two executions impossible to compare. In dogfooding a message is itself a number: the fewer an execution needs, the better the agent and the worker are.
- **The order follows rule 10.** The measurement of slice 4 is the base. Dogfooding without it collects nothing that can be compared.
- **Its life differs.** An evaluation ends in minutes. Dogfooding goes on for as long as KanthorD is built.

## Roles

| Role | Who | What it does |
| ---- | --- | ------------ |
| human | The repository owner | Plans with the orchestrator. Rules each decision. Approves each `one-way` decision and each contract, as today. |
| orchestrator | A harness session with the skill `orchestrate` | Cuts the plan into tasks and gives them. Watches, sends a message, collects. Opens the pull request and reports. It is the giver of its tasks. |
| worker | The file-based worker of slice 3, in its client | Takes one task, runs its agent, runs the verification, and writes the execution, the evidence and the status. |
| agent | Our agent of slice 2, in its container | Receives an input and produces an output. |

The orchestrator gives the work away, and it does not do the work of a task that a worker holds. It takes a task back only by the rule under "Rules of dogfooding".

## The loop: run, measure, improve

```
human + orchestrator ──plan──► task ──► worker ──► agent run
          ▲                               ▲            │
          │                               └── message ─┤ the orchestrator watches
          │                                            ▼
          │                     outcome, evidence, session file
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
6. **Collect.** The orchestrator reads the outcome and the evidence, reads the change, and opens the pull request with the report of rule 8. The decisions of the worker enter the report with their door.

**Measure.** The measurement of slice 4, and three more groups:

| Group | Measure | Source |
| ----- | ------- | ------ |
| Message | The messages that the execution received. | The message records |
| Taken back | Whether the orchestrator took the task back. | The record of dogfooding |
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

The human asked for it on 2026-12-08: the run command takes more input while the agent runs, because an orchestrator must be able to change the direction.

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
- **The process must stay after the agent settled,** or an answer of the orchestrator finds nobody. So the end of an execution needs a rule. See M2.
- **"The last text of the agent" is not enough as an output.** One settle covered two answers. The orchestrator needs each event of the execution. Slice 2a leaves the event stream to slice 3.

The path of a message, proposed:

```
orchestrator ──command──► message record ──► worker ──standard input──► agent run ──► pi
```

- The orchestrator never talks to an agent. A worker talks to the world (plan ruling 49).
- In the file-based form, a message is a record that the giver writes, and the worker reads it with its heartbeat (plan ruling 51). Later the server holds the message, and the answer to a heartbeat carries it with the status of the task.
- The agent keeps no record of a message. Its session file holds the message as a user message.

## Layers

| # | Layer | What proves it |
| - | ----- | -------------- |
| 5a | A message to an execution that runs | E2E with the fake model provider and a real worker: a message that is written during a scripted tool call is in the next request that the fake receives. A message to an evaluation is refused. |
| 5b | The skill `orchestrate` | E2E with the fake model provider: the scripts of the skill give a task, start the client, wait, send a message and collect the outcome and the measurement. `e2e/skills.test.ts` already checks the frontmatter of each skill. |
| 5c | The record of dogfooding | E2E with the fake model provider and a fake of GitHub: the three groups of "Measure" are computed, a cause is written in its form, and one command freezes a task as a scenario. |
| 5d | The first real work | Not an E2E test. One task of slice 6 goes through the skill with a real model provider, and its pull request merges. Milestone 2. |

## Rules of dogfooding

Proposed. Each one becomes a check in the layer that builds it, where code can decide it (rule 3).

- **A slice never waits for a worker.** When a task ended as `blocked` twice, the orchestrator takes it back and does it itself. The record says so, and the task becomes a scenario. This is rule 10: never trade a working product for unfinished complexity.
- **A worker gets no unruled decision.** The orchestrator raises a `one-way` decision and a decision at level 1 or 2 before it gives the task. A worker that finds one stops and says so in its output, and it does not go past it on a guess (rule 2).
- **The rules of the repository reach the agent.** The agent loads `AGENTS.md` from its working directory (R3 of slice 2, pull request #22). The verification of a task of this repository is the gate.
- **The human still reads only the `one-way` decisions.** The pull request of a worker has the shape of rule 8. The quiz of rule 7 stays, in a session that is not the orchestrator.
- **Nothing is published unchecked** (plan ruling 47). A session file and a record of dogfooding pass the scanner of slice 2c before they leave the machine.
- **No dogfooding before slice 2d and slice 4.** Before 2d, the output of a command can carry a secret into the session file. Before slice 4, nothing is measured.

## Needs from earlier slices

| Slice | Need | State |
| ----- | ---- | ----- |
| 2a | `agent run` passes its standard input to the container, behind an option. `agent prompt` reads a message from it. | Not in the plan of 2a. Layer 5a adds it, and the commands that R2 approved stay as they are until then. See D2. |
| 3 | The client runs in the background from a command, and a second command stops it. | Slice 3 has no plan yet. |
| 3 | The worker writes each event of its agent run to a file, in a form that a program reads. | Slice 2a leaves it to slice 3. |
| 3 | The worker holds the standard input of its agent run. | Layer 5a adds it, if slice 3 does not. |
| 3 | The image of an agent can carry what a task repository needs. This repository needs `pnpm` and its dependencies. | Open. See M4. |
| 4 | The measurement, the scenario and the comparison. | `4-evaluation.md`. |

## Decisions to rule now

The pull request of this plan needs these three. Each one is `two-way`: a document changes, and nothing is built.

| # | Decision | Recommendation | Other choice |
| - | -------- | -------------- | ------------ |
| D1 | Dogfooding is slice 5, and the slices of the server move from 5 to 9 to 6 to 10. | Yes, for the reasons under "Why it is its own slice". Issue #28 says "the server of slice 5" once, and that becomes slice 6. | Layers 4d to 4g of slice 4. Milestone 1 then waits for the skill. |
| D2 | The message is built in layer 5a, through the agent, the worker and the record. Slice 2a stays as the human ruled it. | Yes. The build of 2a has not started, and a new option does not change what R2 approved. An evaluation and slice 3 need no message. | A layer 2e now, in slice 2. The message then exists before any worker uses it. |
| D3 | The skill is `orchestrate`, and the term is `orchestrator`. | Yes. `delegate` is taken: rule 5 of `AGENTS.md` uses delegation for the levels of the human. `dogfood` names our use and not what the skill does, and a user of KanthorD later drives workers with the same skill. | Another name. |

## To rule when this slice starts

Each one carries a recommendation. The human rules.

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| M1 | The kinds of a message. | One kind. It enters at the next moment at which the agent can take it: after the current tool call, or as a new turn when the agent has settled. T8 shows that one call of pi does both. | One-way: the contract of the agent and a record. |
| M2 | The end of an execution that can receive a message. | The worker has a hold time. When the agent settles, the worker waits that long for a message and then runs the verification. The orchestrator can end the wait at once. In an evaluation the hold time is 0. | One-way: a contract. |
| M3 | Who pushes the branch, and who opens the pull request. | The container of an agent holds no Git credential. The worker pushes the branch with a credential that can write to this repository only. The orchestrator opens the pull request with the account that the sessions use today. | One-way: a credential. Level 1. |
| M4 | Where the verification of this repository runs. The gate needs a running Podman (R8 of slice 2, pull request #22), and an agent run is inside a container (plan ruling 16). So `pnpm run check` cannot pass inside the container of an agent as it is. | A trial first: Podman inside the container, without more rights on the host. If it fails: the verification of a task leaves out the container tests, and the gate on the pull request runs them. The socket of the host engine is never mounted, because it gives the host away. | One-way: a security boundary. Not verified: no trial ran. |
| M5 | Rule 6 allows two agent streams. It does not say whether an execution is a stream. | An execution is a stream, and the orchestrator is not one while it writes no code. So at most two executions run at the same time, until the numbers support more. | Level 1: `AGENTS.md`. |
| M6 | The limit of cost and of time for one execution of dogfooding. | The same mechanism as E3 of slice 4, with numbers that the human sets. | One-way: a recurring cost. |
| M7 | Where the record of dogfooding lives (plan ruling 47). | The raw record stays in `.dev/dogfood/`, in the layout of the file-based contract, so that the server of slice 6 can import it. The pull request of each slice holds the table of its executions. A weekly report as an issue follows when there is a week of data, by the mechanism of the weekly DbC report. | Two-way |
| M8 | The form of a cause. `docs/vocabulary.md` defines a finding by a clause. | The term `finding` grows: one cause that breaks a clause, or that made an execution need help. One directory and one table hold both. | Two-way |

## New terms

They enter `docs/vocabulary.md` in the pull request that first builds them.

| Term | Meaning |
| ---- | ------- |
| dogfooding | The use of KanthorD to build KanthorD. |
| orchestrator | A harness session that plans work with the human, gives it to workers as tasks, and collects their outcomes. |
| scenario | A task and a repository at a position, kept so that an evaluation can run it again. |
| variant | What an evaluation holds fixed: the model, the revision of the agent, the kind and the revision of the worker. |
| measurement | The numbers of one execution, computed by code. |
| message | A text that an orchestrator sends to an execution that runs. |
