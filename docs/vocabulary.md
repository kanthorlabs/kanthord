# Vocabulary

The terms of KanthorD. Every document, every name in the code and every name in the data uses a term as this file defines it. A new term enters this file in the pull request that first uses it. This is one file for now and is split by scope when it grows.

## System

| Term | Meaning | Do not say |
| ---- | ------- | ---------- |
| server | The control plane. It owns every task, decides which client gets which task, and receives every result. | backend, daemon |
| client | The program that a person installs. One client process hosts one or more workers and holds the resources that they share. | runner, node |
| worker | A workflow for one kind of work, hosted by a client. It runs agents: it prepares the input of an agent, takes its output and decides what the system does with it. | bot |
| agent | Our customized pi coding agent. A worker starts it to do the work of a task. It receives an input and produces an output. | model, assistant |
| apps | The consumers of the control-plane API: the webapp and the command line. | frontend |
| harness | Another program that drives an agent, for example Claude Code, Pi or OpenCode. | |
| control-plane API | The HTTP surface of the server for the client, the command line and the webapp. | REST API |
| server tool | A tool that the server offers through its MCP endpoint, to an agent or to a worker. | remote tool |
| client tool | A tool that the client adds to an agent as a pi extension. It can depend on the host. | local tool |
| contract | Anything that another party depends on: a schema, a record file, command input and output, an error code. | interface, spec |

## Task

| Term | Meaning | Do not say |
| ---- | ------- | ---------- |
| task | One unit of work that a worker takes. | job, ticket, issue |
| requirement | The text of a task that says what to do. | description, spec |
| criterion | The text of a task that says what the result must respect. | acceptance criteria |
| verification | The list of commands of a task. Each command passes when it exits with 0. | check, test |
| label | A key and a value on a task. It describes the task for the match. | tag |
| annotation | Metadata of a task that no selector matches, for example the number of an issue. It is not a label. | tag, metadata |
| selector | The keys and values that a worker sends. A task matches when it holds every pair. | filter |
| bindings | The mandatory resources of a task, by kind. The first kind is `repository`. | resources |
| externals | The outside objects of a task that are optional or used at run time, for example a Jira link. | links |
| status | The state of a task: `pending`, `available`, `executing`, `blocked`, `paused`, `completed`, `discarded`. | state |
| terminal status | A status that no move leaves: `completed` and `discarded`. | final status, end state |
| move | One change of the status of a task, from one status to another. The table of moves says which ones exist and who makes each one. | transition |
| giver | Whoever gives a task to the system and decides on it: a human, or a program that acts for one. The giver writes the task and makes the moves that a worker does not make. | owner, author |
| mission | The client SDK of KanthorD: the interface `Mission` through which a worker takes a task, opens and closes its execution, adds evidence and gives the task back. `FileMission` works on a root. It is not a unit of work. | job, assignment |
| lock | A directory that one process holds around a write of the status of a task, `task/<id>/.lock` in a root. It is not a lease, which gives a task to a worker for the whole execution. | mutex |
| execution | One attempt of one worker at one task. A task can have several. | run, attempt, job |
| evidence | One piece of proof that an execution produces: a link, a large text, or both. A verification evidence also holds the result of one command. | artifact, log |
| outcome | What an ended execution means for its task: `completed` when it has no error and every command passed, `blocked` otherwise. | result |
| handoff | What a worker passes on when it cannot or need not finish alone: a blocker to fix, or a suggestion for a follow-up task. | escalation |
| position | The branch, the tag or the commit after `#` in a repository binding. | ref, revision |
| lease | The lock that gives a task to one worker at a time. | claim, reservation |
| heartbeat | The call that a worker repeats for its running execution. Its answer carries the status of the task. Its time is stored in its execution, as `heartbeat_at` (R81 of slice 3). | ping, keepalive |
| deadline | The time after which a worker no longer holds its task: `visible_at` of the task. It is not the lease, which no time moves. | |
| liveness | Whether an execution still sends its heartbeat within the grace. | |

## Agent

| Term | Meaning | Do not say |
| ---- | ------- | ---------- |
| container | One isolated process tree that Podman runs from an image. It sees only what is mounted into it. | sandbox, VM |
| image | The file system and the settings that a container starts from. The image of the agent is `kanthord-agent`, built from `agent/Containerfile`. | |
| mount | A file or a directory of the host that a container sees at a path of its own. It is read-only unless it says `rw`. | volume, bind |
| real path | The path of a file after every symbolic link, `.` and `..` are resolved. | canonical path |
| credential directory | A directory of the host that holds credentials, from the list of R23 of slice 2, for example `~/.ssh`. `agent run` refuses it as a source. | |
| agent run | One start of the agent in a container, until it ends. It can have a name, and a signal or `agent stop` ends it. `run` alone is not a term: say `agent run` for this, and `execution` for an attempt at a task. | |
| model provider | The external platform that serves a model through its API, for example Anthropic. | LLM provider, vendor |
| llm | Everything of the model that one run of an agent needs: `model`, `thinking`, `variables`, and the optional `base_url` and `credential`. One schema, `Llm`, checks it in `client.json` and in `RunInput` (R30 and R52 of slice 3, R31 and R33 of slice 4). | model config, model provider |
| thinking level | How much a model thinks before it answers: one of the seven levels of pi, `off`, `minimal`, `low`, `medium`, `high`, `xhigh` and `max`. A model with its level is one text, `<provider>/<model>:<thinking>`, wherever a model is a text (R31 of slice 4). The agent refuses a level that the model does not have. | effort, reasoning level |
| credential file | The authentication file of pi that holds the login or the key of a model provider: `llm.credential`, at `/credential/<name>` in the container. Its directory on the host is `platform.container.credential`, mounted read-write (R33 of slice 4). It is not a credential directory. | auth file, secret file |
| platform | The place that we control where an agent runs and where its worker runs the verification, behind the interface `Platform`. `ContainerPlatform` is the first kind: one container whose main process waits. An external platform is a system that we do not control. A platform is real in an E2E test, unless it is also an external platform (R13 of slice 3). | workplace, environment |
| working directory | The directory where the agent works: `--directory` of `agent run` and `directory` of `ContainerPlatformParams`, at `/work` in its container (R7 of slice 3). | workspace |
| repository copy | The bare clone of one repository that a client keeps under `repository/` of its directory and shares between its tasks. Git on the host fetches into it, and it never deletes an object (R15 of slice 3). A working directory is a `git clone --shared` of it, at `/repository` in its container. | cache, mirror |
| bundle | The file in which the commits of an agent leave its platform. | patch, archive |
| git host | The external platform that hosts a repository and its prs, for example GitHub. It is not Git, the program. | forge, provider |
| pr | A pull request. The short name is the name in code and in data. | merge request, PR |
| fake | A program in `e2e/fake/` that takes the place of an external platform in an E2E test. | mock, stub |
| prompt | The text that the agent receives as the user message of one session. | query, instruction |
| message | A text that a worker sends to an agent run while it runs, one JSON line on the standard input of `agent run --message`. It enters after the current tool call, or as a new turn when the agent settled. Also the record in the key `message` of `runtime.json` that `client message` writes and the heartbeat takes, which the worker then sends. | steering message, follow-up, input |
| round | One more `run` of the same agent session for the messages that came after the settle, followed by the guardrails, the verification and the publish again. The verification evidence of one run of the verification holds its round, 0 for the run before any round. | retry, pass |
| session file | The file in which pi writes each message of one session. One instance of an agent has one session file, `/session/<uuid>.jsonl`, and each later `run` of the same instance continues it. `agent run` creates a new instance, so each agent run has its own (R92 of slice 3). Its format belongs to pi. | transcript, log |
| send-back | One more `run` of the same agent after it settled, whose prompt holds what a guardrail found. | retry, follow-up |
| state check | A check by the worker of what the agent left when it settled, before the verification of the task. A state check that fails sends the work back to the agent. It is not the verification, and its object is not the status of a task. | status check |
| state kind | One kind of state that a state check reads. The first one is `git`: the commits and the working directory of `/work`. | |
| session entry | The program of the image that runs one pi session inside the container. `agent run` starts it and writes its arguments. It is not a command. | agent prompt |
| extension | Code that pi loads into a session to add tools or to act on its events, for example the secret guard. It is the official name in pi. | hook, plugin |
| secret guard | The extension of the agent that keeps a secret from the model and from the session file. It refuses a `read` of a file that holds a secret. | secret hook |
| secret kind | One of the 13 kinds of secret that the scanner finds, named by its code, for example `aws_access_key_id`. | secret type |
| scanner | The function of the contract that finds the secret kinds in a text, `secretMatchListOf`. It reports a match: the kind and the line, never the value. Say `match`, not `finding`, which is a term of DbC. | detector |
| output | What an agent produces for its worker: the event lines, the end and the output file. | result |
| event line | One JSON line on the standard output of an agent run: one event of pi, unchanged, in the form of `pi --mode json`. The session header of pi is the first one. | log line |
| output file | The Markdown file that the agent writes before it settles, below a directory of its own, which the worker mounts for it and names in its prompt (R88, R91). It has the form of a record file: `summary`, `decision`, `remaining`, `blocker` and `suggestion`. It is not a record. | report, claim |
| output verdict | The value that the worker derives from an output file, by a fixed order: `incorrect`, `blocker`, `remaining`, else `finished`. It is computed, never stored. Say `verdict`, not `status`, which is the term of a task. | output status |
| finished | The output verdict of an output file that is valid and has no `blocker` and no `remaining`. The agent says that it ended its work. The verification still decides the outcome. | ready, done |

## Data

| Term | Meaning | Do not say |
| ---- | ------- | ---------- |
| record | One row of a table. | row, entry, document |
| root | The directory that holds a file-based copy of the tables: one directory for each table. A root for one run holds one task, and a full export holds many. | workspace |
| record directory | The directory of one record, under the directory of its table. Its name is the id of the record. | |
| record file | `record.md` in a record directory. One Markdown file that holds the columns of one record: the frontmatter holds the columns, and a section holds a long text column. | |
| runtime file | `runtime.json` in the record directory of a task. It holds the runtime columns of the task, the status first. | state file |
| error | An instance of the `Error` class, or of a class that extends it. | fault, failure |
| error code | The message of an error, in the scoped form `error.<scope>.<name>.<reason>`. A client uses it as the key of its translation. | error message |
| id | The identity of a record, in the form `<entity>_<ulid>`. | key, uuid |
| revision | A version of a resource. A change to a resource in use creates a new revision, and whoever uses the old revision keeps it. | version |
| version | The version of the contract. In a record file, the key `version`. | revision |

## Identity

| Term | Meaning | Do not say |
| ---- | ------- | ---------- |
| person's token | The long-lived token of a human. | user token |
| client token | The long-lived token of one client. Every worker of that client uses it. Another harness follows the same rule. | worker token |

## Process

| Term | Meaning | Do not say |
| ---- | ------- | ---------- |
| plan | The rulings and the slices of one goal, for agents only. A plan is `.agents/plans/<plan-name>.md`, and each of its slices is `.agents/plans/<plan-name>/<slice-name>.md`. | roadmap |
| slice | One layer of the product, delivered by one pull request with one verifiable result. | milestone, sprint |
| gate | The command `node --run check` and the same checks in GitHub Actions. | CI |
| E2E test | A test that runs our own programs end to end. It fakes only an external platform. | integration test |
| integration test | A test that runs several of our components together inside the test process. It is allowed only for what no E2E test can cover. | |
| unit test | A test that calls one function or one class directly. It is allowed only for what no E2E test and no integration test can cover. | |
| happy case | The main path of a capability: a valid input and the expected result. The first test of a suite. | happy path, golden path |
| edge case | A case off the main path that the product must handle: a limit, an invalid input, a failure. | corner case |
| evaluation | A run of the client against real resources: a real model, a real Git remote. | benchmark |
| scenario | The fixed input of an evaluation: a task and a repository at a position. | test case, benchmark task |
| variant | One arm with one model, in one evaluation: what an evaluation holds fixed and a comparison changes. An execution names its model with its thinking level and the revision of the code of KanthorD, as the columns `model` and `revision` (R39 and R113 of slice 4). | configuration, setup |
| measurement | The numbers of one execution, which code computes from the event lines of its agent: the tokens, the cost and the turns of the model (`llm`), the tool calls (`tool`), and the corrections of the worker (`correction`). The column `measurement` of the execution record (R54 of slice 4). | stats, metrics |
| hidden verification | The tests of a scenario that the agent never sees, run by its verifier on the change that an execution published. Its result is the grade. | hidden test suite |
| reference change | The change that solves a scenario: `reference.patch`, the output of `git diff --binary <position> <commit>` (R73 of slice 4). | solution, gold patch |
| environment image | The image of a scenario with the programs that its work needs, and no agent, no test and no checkout of its repository. Code puts the agent on top (R78 of slice 4). | base image |
| verifier | The image and the container of a scenario that apply a change at its position, put back and run the hidden tests, and write `ctrf.json`. It decides nothing: one function of the runner decides (R74 of slice 4). | grader |
| admission | The check of a scenario before its executions, in each evaluation: six runs of its verifier, three with no change and three with the reference change. The file `admission.json` (R80 of slice 4). | validation |
| grade | The result of the hidden verification of one execution: `passed`, `failed` or `unpublished`, with the result of each test by its name, or `left_out` with one error code for an execution that does not count. The file `grade.json` next to the root of the execution (R79 and R121 of slice 4). | score, reward, verdict |
| slot | One of the `repetition` executions of one scenario for one variant. A left out execution runs its slot again (R120 of slice 4). | attempt, try |
| left out | An execution that counts neither as passed nor as not passed, because neither the model nor the workflow caused its end. A closed list of error codes decides it (R119 of slice 4). | skipped, ignored |
| range | The interval of a pass rate, a ratio, a gain or an agreement: the middle 95 of 100 results of 10,000 draws of the scenarios, with a fixed seed (R122 of slice 4). | confidence interval, error bar |
| gain | The pass rate of one variant minus the pass rate of another, on the scenarios that both hold, with its range and one word: `better`, `worse` or `not_decided` (R123 of slice 4). | improvement, delta, lift |
| signal | A mark on an execution in which a tool call names DeepSWE. It changes no grade (R127 of slice 4). | flag, alert |
| cell | The place of one counted execution of an arm with a verification, by its verification and its grade: `aligned`, `weak`, `strict`, `missed` or `unverified` (R167 of slice 4). | quadrant, bucket |
| unpublished change | The commits that an execution made and the worker did not publish, because a command of the verification failed. The worker keeps them as `unpublished-change.bundle`, and the runner grades them for diagnosis only, as `unpublished_change` of an `unpublished` grade (R165 of slice 4). | held back, held-back change |
| report | `report.json` of a run directory, and the text that `evals/src/report.ts` prints from it. It holds the published fields of `Report` only (R107, R146 of slice 4). | summary, scorecard |
| writer | The command `evals/src/write.ts` that makes the task records of a task format other than F0, one agent run in the image of each task. It stands in for the orchestrator, which an evaluation does not have (R143 of slice 4). | generator, converter |
| format revision | One frozen set of task records of a task format, with a name: `f1-r1` is revision 1 of F1. Its records are in `.dev/format/<name>/` and are never published (R147 of slice 4). | version, dataset |
| calibration | The word `low` or `not_low` of `evals/src/calibrate.ts`: `low` when the whole range of our pass rate of a variant lies below the published pass rate of the nearest older model at `high`, on the admitted tasks of its report (R152, R157 of slice 4). | sanity check |
| published file | `evals/src/deepswe-published.json`: for each task of the pin, the count of the published trials of DeepSWE v1.1 that its score counts, and of those that passed, of `claude-opus-4-8` and `claude-sonnet-4-6` at `high`. `evals/src/published.ts` makes it (R157 of slice 4). | leaderboard |
| gate of the baseline | The three checks of `evals/src/gate.ts` on the four report files of the baseline, and their file `evals/report/gate.json`: the same evaluation twice, the left out executions, and the anchor. No tuning starts before it passes (R153 of slice 4). Not the gate of `node --run check`. | baseline check |
| writing | One run of the agent of the writer for one task. A writing is `frozen`, and its record is the record of the task, or `refused` with one error code. The list `writing` of `writing.json` (R143 of slice 4). | attempt |
| limit of cost | The cost in USD at which a worker stops an execution: `llm.cost_limit_usd` of `client.json`. The execution ends with `error.execution.limit.cost`, and its task becomes `blocked` (R52 of slice 4). | budget, cap |
| external platform | A system that we do not control, for example a model provider or GitHub. | third party |
| quiz | The questions that an agent asks the human about a merged pull request. | review |
| ruling | A decision of the human, recorded in a plan or in a slice plan. | |
| clause | One sentence about an operation of a contract that a run can decide: a precondition, a postcondition or an invariant. | assertion, rule |
| precondition | What must be true before an operation runs. The operation refuses the rest. | |
| postcondition | What must be true after an operation ran. | |
| invariant | What must stay true at every moment: across records, across operations and across time. | |
| probe | One input that tries to break a clause, with the result that the clause expects. It runs the real code. | attack, test case |
| finding | One cause that breaks one or more clauses. One file under `.dev/findings/` holds it until it is fixed. | bug, issue |
