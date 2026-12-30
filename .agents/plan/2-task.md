# Task

## Objective

Every task is complete, correct and in the right status before anything runs.

## Key Results

- A task is created, approved and unblocked with commands only.
- Every task command of this epic is tested with a task in each status that this epic makes: `pending`, `available`, `paused`, `blocked` and `discarded`.
- A task file with a wrong fact that the file, the store or git shows is refused, with the error code that names it.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `create` | Check and create tasks, including criteria and dependencies | A wrong task costs a model run |
| `show` | List and show tasks, also in `project list` and `project get`, and why one is waiting | You must open files to know what happens |
| `status` | One set of status rules: pause, resume, block, unblock, discard | Each command invents its own rules |
| `start` | `project start` and `project stop` make ready tasks `available` | The owner's approval has no effect |
| `update` | Update a record, only in the parts that can change: `task update` and `project update` | Every mistake means creating it again |
| `execution` | Show executions with their errors | A blocked task can't be reviewed |
| `in-use` | Refuse to remove anything in use: `project unbind`, and a task with dependents | A task loses its binding or its dependency |

## Skill changes

`task create`, `project start` and `task unblock` become commands.

## Not in this epic

- Stopping a process that runs, and changing limits while it runs: epic 4
- The test of a task command with a task that is `executing`, `reviewing` or `completed`: the epic that has the first command for that status. Until then a command that changes a task refuses such a task. A command that only reads accepts every status and prints what is stored. The rule for a task that is ready is built whole.
- A wrong fact that only a worktree shows, such as a command that passes before the work: epic 3
- The test of the evidence that `execution get` prints: epic 3
- `repository update`, `repository delete` and `project delete`, which the primary goal does not need: when someone needs one
- Closing the pull request and deleting the remote branch of a task that is unblocked: by hand until epic 6
- `task check`: epic 3, whose prepare step gives its run in a worktree. `task create` does its check of the files.
- `task limit`: epic 4
- `task list --stale`: epic 3, with the window of a claim
- A message for the agent on `task pause`, `task resume` and `task unblock`: epic 4, with the session that reads it

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| `create.ts`, `check.ts` and `store.ts` stand in `scripts/` of the `kanthord` skill, which epic 6 deletes. What each one becomes is open. | `task create` becomes a command in this epic |
| Key Result 2 of epic 1 names this epic: "The project of epic 2 is created with commands only." Its new text is "A project and its bindings are created from a plan file with commands only." The record of the project `project` and the plan file of epic 1 get it. | The project has its record, and only `project update` changes it |

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| The store stays one interface, and its types refuse a wrong call. It gets the kinds `task` and `execution`. `list` takes a collection, which has a `parent` for a task and for an execution and none for a repository and a project. `delete` takes the state file of a task and `ifVersion`, and removes the record with everything below it. `get`, `upsert` and `locate` stay. A repository has no state file. | Tasks and executions stand below a project. The loose types let 12 of 24 calls compile that are wrong. One interface for each entity had the same safety with 17 methods, which the S3 store of epic 8 would implement too, and it changed all 26 calls of epic 1. It can be built on top of this one later. `delete` without a version could remove a task in the instant a worker claims it. | `docs/reference/store.md`, which the story `store-task` changes together with `src/store/store.ts`, because a test compares the two. The Requirement of that story has the whole text. |
| A comment in the frontmatter of a task file stands on a line of its own. One after a value is refused. | YAML ends the value there: `node --test x #12` loses `#12` without a word. `kanthord-2026-12` refused every comment after this happened to a name. | `docs/reference/entities/task.md` |
| The body of a task file has the title, `## Requirement` and `## Criterion`, and nothing else. The Criterion is one list of `**key**: text`, one line each. | The same rule as for a project file. The 34 task records of the store follow it. | `docs/reference/entities/task.md` |
| `task create` takes one or more files, and the shell lists the files of a folder. It checks every file before it stores one, and reports every wrong fact, not only the first. It stores a dependency before the task that names it, and a second run stores the rest. A task that is stored with the same content is skipped, and one with other content is refused. | A command may not read a folder, and a folder form would need a third function beside `open` and `load`. Both earlier versions collected every violation. The file store has no transaction, so the order and the second run stand in for one. "The same content" broke four times in `kanthord-2026`, where it compared ids and versions. | `docs/reference/entities/task.md`, "`task create`" |
| Several errors print one line each on stderr, and with `--json` one JSON object on each line. Only `task create` and `task update` print more than one. Each has `file` in its detail, and the exit code is 1. | A plan of 14 task files otherwise needs one run for each mistake. A script that reads one error reads the same line. | The help text, which the story `task-create` changes |
| The JSON output of a task is its record, the body under `title`, `requirement` and `criterion`, the state under `state`, and `waiting`. `criterion` is a map from key to text. `waiting` has one item for each condition that keeps a `pending` task from `available`, and it is computed, not stored. | Every key has the name that the files have. A map can be compared with `verification` key by key. A `paused` or `blocked` task has its reason in its status and in its execution. | `docs/reference/entities/task.md`, "Output" |
| The JSON output of an execution is its record and its state under `state`. `execution get` and `execution list` both take `--task`. | It adds no key to what is stored. No command reads every project to find one id. | `docs/reference/entities/execution.md`, "Output" |
| The JSON output of a project gets the key `tasks`: the `id`, the `name`, the `status` and the `dependencies` of each task. Every command that prints a project prints it. | `project list` and `project get` keep one shape, as epic 1 settled. Four keys draw the graph, and a script counts the statuses. | `docs/reference/entities/project.md`, "Output" |
| A task is finished when it is `completed` or `discarded`. A stored task whose dependency cannot be found is invalid at `dependencies`. `project update <project> <file>` takes a whole project file, and its `name` must be the stored one. | The documents said "unfinished" without a definition. A dependency that is gone has no status to show in `waiting`, and the rule adds no key and no value to an output. The file is the rule of `task update`, applied to a project. | `docs/reference/entities/task.md` and `project.md` |
| The table of which command is allowed in which status. Every other pair is refused, also a command that is given twice. | It was only in a draft, and the transition function holds it. | `docs/reference/entities/task.md`, "Which command is allowed in which status" |
| `project start` and `project stop` can run again. `project start` on a started project moves the tasks that became ready since. | No worker moves a task before epic 3, and a second run finishes a command that was interrupted in the middle of many records. | `docs/reference/entities/task.md`, "Status" |
| `task update <task> <file>` takes a whole task file and checks it as `task create` does. A part that cannot change must be the stored one. | A person edits the file that the task was created from. In `kanthord-2026` the two paths drifted apart, and an update failed in real use. | `docs/reference/entities/task.md`, "What can change" |
| `--available-at` takes a time with its offset. One without an offset is refused. | The loose reader of Node takes `2026-12-31 08:00` in the time zone of the machine, so one command would mean two times on two machines. | `docs/reference/entities/task.md`, "What each change writes" |
| No command asks a question. `--force` is the only guard of `task discard` and `task delete`. | It forbids the case and needs no mechanism. The draft had `--yes` and a question in a terminal. | The Requirement of `task-discard` |
| `create.ts` only prints: the file of `project create`, and one task file for each story into a folder. `check.ts` reads the records through `task get --json`. `store.ts` is then used only by `run.ts`, and epic 4 deletes both. The two scripts stay in `scripts/` during this epic. | After it, no script writes a task record. Moving them puts 961 lines under the code rules, which no goal of this epic needs. | The Requirement of `skill-task`, and "Open from earlier epics" of epic 6 |

## Two-way decisions

| Decision | Reason |
|---|---|
| A first story `store-task` changes the interface once, with unit tests only, as `store-files` of epic 1 did. `checks/test-place.json` names its tests. | No later story touches the interface. The owner accepted such a story in epic 1. |
| One checker reads and checks a task file, for `task create` and for `task update`. | Two paths drift apart |
| "The same content" compares the record that was read, with its defaults, not the text. | Of the 34 records of the store, each is the same record after it is written and read again, and none is the same text |
| The transition function has the whole table of this epic from the story `task-transition`, keyed by the command. A later story adds no row. | In `kanthord-2026-12`, `retry` passed as another move until the command was part of the key |
| A state is written only when it is still the one that was read. A command that lost does its whole work again, and judges the transition again. One test runs two commands on one task at the same moment. | In a trial of `kanthord-2026-12` without it, 33 of 40 rounds reported "paused" for a task that ended `completed` |
| `task block` writes the execution first and the state of the task second. | An interrupted command never leaves a state that names an execution that does not exist |
| Why a task waits is computed by the function that decides whether it is ready. | Two functions give two answers |
| The pairs of Key Result 2 are one E2E test, in the story `status-pairs`, which comes after every command exists. Its cases run at the same time, each in its own store. | Section 6 of `AGENTS.md` asks for one test that loops. A command takes 0.13 seconds to start, so 50 cases one after the other come close to the limit of 60 seconds for a test. |
| No new dependency. `yaml` and `marked` read a task file. `Temporal.Instant.from` reads a time. Own code reads a limit and walks the graph. `isDeepStrictEqual` of `node:util` compares two records. | Each was tried on the 34 task records of the store |
| Not taken from the earlier versions: a transaction for the files of one command, a command that validates the whole store, a scan for secrets, a size limit for the text of a task, a refusal of a task that no worker can take, a test of the convention of every record schema, a weekly attack on the contracts, the commands of a past execution, a second check at `project start`, a test of the pairs with states that the test writes, a check of a title as a commit subject, and a time that outlives `resume`. | The owner said no to each on 30 December 2026. Nothing in this epic reads or needs one of them. |
| Key Result 1 is decided by hand: after the last story, the assistant creates a project and its tasks from a plan file in a temporary store, starts the project, and blocks and unblocks a task, with commands only. Key Result 2 is decided by `status-pairs`, and Key Result 3 by the tests of `task-create`, `task-graph` and `task-update`. | A Key Result is decided when its epic ends |
| The error codes of this epic and the keys of their detail are a table that comes with the stories. | The owner decided that an error code and the keys of its detail are two-way |

## Not verified by a task

- Whether a test proves its task. The assistant reads the tests in each pull request.
- The text that a command prints without `--json`. Only the JSON output is a contract.
- A command with `--force` that is interrupted in the middle. No test can stop a command there.
- A command that loses 10 rounds against other writers, and a lock that a killed command left. The store tests of epic 1 cover the lock.
- The 34 task records and the 34 executions that the scripts wrote. The assistant runs `task list` and `execution list` on the store of the owner once, after the stories `task-read` and `execution-read`.

## By hand

| Who | What | When |
|---|---|---|
| Assistant | The records of this project, with the scripts of today | After the approval |
| Assistant | `task list` on the store of the owner, and `execution list` for one task of each project | After `task-read` and `execution-read` |
| Assistant | `project update` on the project `project`, with the new text of its Key Result 2, and the same text in `.agents/plan/1-project.md` | After `project-update` |
| Assistant | Key Result 1 in a temporary store | After the last story |

## Contracts

- `docs/reference/entities/execution.md`: `3c0b8c944b9d2538e810eafae0ea82f212fd9887967a6e3b105006c7bc2defcd`
- `docs/reference/entities/project.md`: `a9cd55f4351bf8443c46d241f7930489a5abd92ab1dbff5a994bd1f1848d2bd1`
- `docs/reference/entities/task.md`: `9acfb4a3fc063636d811fd440cd7034ed418f86c42ce252c3bff1399c526c8ed`

## Stories

Not planned yet.
