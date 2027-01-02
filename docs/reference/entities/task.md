# Task

One unit of work. What makes a good one is in [a good task](../../explanation/good-task.md).

A task is a folder:

```
project/<id>/task/<id>/
  record.md        what to do
  state.json       where it is now
  execution/       what each claim produced
```

| Part | Changes |
|---|---|
| [`record.md`](#recordmd) | With [`update` and `limit`](#what-can-change) |
| [`state.json`](#statejson) | On every command, claim and phase |
| [`execution/`](#execution) | One new record for each claim |

## `record.md`

The file you write has every property except `id` and `project_id`, which `task create` sets. No property is left out: a map or a list without an entry is written as `{}` or `[]`, and a `ref_target` without a branch of its own is written as `null`. The stored file has `id`, `project_id` and the branch of `ref_target`.

```markdown
---
# ── Information: what this task is ──────────────
version: 1
id: task_01a2a0a9-8db5-7000-8000-000000000002
project_id: project_01a2a0a9-8db5-7000-8000-000000000001
name: password-reset-endpoint
kind: coding
labels: { os: linux }

# ── Scheduling: what must finish first ──────────
dependencies: [password-reset-table]

# ── Bindings: project resources it uses ─────────
bindings:
  repository:
    name: api
    ref_target: main
  llm:
    name: luna

# ── Configuration: how it runs ──────────────────
limits_time: 60m
limits_retry: 3

# ── Coding: only for `kind: coding` ─────────────
coding:
  type: feat

# ── Verification: one command per Criterion ─────
verification:
  fresh-link: node --test e2e/reset-fresh.test.ts
  used-link: node --test e2e/reset-used.test.ts
---

# Add the password reset endpoint

## Requirement

What exists now, what to build, and what must not change.

## Criterion

- **fresh-link**: A fresh link changes the password.
- **used-link**: A used link is refused with 410.
```

| Property | Type | In your file | Meaning | Used by |
|---|---|---|---|---|
| <a id="version"></a>`version` | `1` | required | The version of the task's format: `record.md`, `state.json` and every [execution](execution.md). A change to any of them raises it. | Reading |
| <a id="id"></a>`id` | `task_<uuidv7>` | set by KanthorD | The identity of the task | Every record of the task |
| <a id="project_id"></a>`project_id` | `project_<uuidv7>` | set by KanthorD | The [project](project.md#id) it belongs to, from `--project` | Bindings, dependencies |
| <a id="name"></a>`name` | key | required | Unique in the project | Dependencies, commands, [branch name](repository.md#template) |
| <a id="kind"></a>`kind` | `coding` | required | The kind of work | Phases, output, `dispose` |
| <a id="labels"></a>`labels` | map of text to text | required, `{}` when it has none | Where the task can run. The worker must have each one in its [labels](../config.md#worker.labels), with the same value. | Claiming |
| <a id="dependencies"></a>`dependencies` | list of [task names](#name), each once | required, `[]` when it has none | Tasks of the same project that must be `completed` first | Claiming |
| <a id="bindings.repository.name"></a>`bindings.repository.name` | key | required for `coding` | A [repository binding](project.md#state.bindings.repository.name) of the project | Prepare, submit, review |
| <a id="bindings.repository.ref_target"></a>`bindings.repository.ref_target` | branch name | required, a branch or `null` | The branch the work starts from and merges into. `null` in your file means the [ref_base](project.md#state.bindings.repository.ref_base) of the binding when the task is created, and the stored branch afterwards. | Prepare, submit, review |
| <a id="bindings.llm.name"></a>`bindings.llm.name` | key | required for `coding` | An [LLM binding](project.md#state.bindings.llm.name) of the project | Claiming, execute |
| <a id="limits_time"></a>`limits_time` | minutes or hours, `60m` or `2h` | required, usually `60m` | The time that a worker has for the task after a [claim](#deadline) | Every phase |
| <a id="limits_retry"></a>`limits_retry` | number, 0 or more | required, usually `3` | How often the work goes back to the agent after the first try, because verification, a platform check or a merge failed | Execute, review |
| <a id="coding.type"></a>`coding.type` | `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore` | required for `coding` | The type of the change | Branch, commit and pull request title, through the [templates](repository.md#template) of the repository |
| <a id="verification"></a>`verification` | map of [Criterion](#criterion) key to command | required, 1 or more | One command for each Criterion | Prepare, execute |
| <a id="title"></a>`title` | text, the H1 | required | What the task does, in one line | Commit and pull request title, through the [template](repository.md#template_title) of the repository |
| <a id="requirement"></a>`requirement` | Markdown | required | What exists now, what to build, and what must not change | The prompt |
| <a id="criterion"></a>`criterion` | list, each `**key**: text` | required, 1 or more | What is true when the task is done | The prompt, [verification](#verification) |

- **A key** has lowercase letters and digits, with single hyphens between them, for example `used-link`. It never starts or ends with a hyphen, and `a--b` is not one.
- **A command** is one line that is not empty. It runs in a shell at the root of the repository and passes when it exits with 0.
- **A task names every binding it uses.** There is no project default.
- **An unknown property is refused.**
- **A stored task whose dependency cannot be found is invalid** at `dependencies`: the dependency was removed by hand, or its record cannot be read.
- **A comment stands on a line of its own.** A `#` after a value on the same line is refused, because YAML ends the value there: `fresh-link: node --test x #12` would lose `#12`. A stored file has no comment.
- **The body** has the title, `## Requirement` and `## Criterion`, in this order, and nothing else. Another heading of level 1 or 2 is refused, and a heading of level 3 or deeper can stand in the Requirement. The Criterion is one list, and each item is one line, `**key**: text`. The text of an item is not empty. A key comes once.

### `task create`

`task create <file>... --project <project>` reads one or more files. The shell lists the files of a folder: `task create plan/*.md --project <project>`.

- **It checks every file before it stores one.**
- **The project** has each binding that the task names.
- **A dependency** is a task of the same command or of the project. `task create` refuses one that does not exist, is `discarded`, creates a cycle, or uses the same repository with another [ref_target](#bindings.repository.ref_target). The work of such a dependency would not be in the branch the task starts from.
- **The branch of `ref_target`** exists: `git ls-remote` finds it at the [address](repository.md#address) of the repository.
- **A name that the project has** is skipped when the stored task has the same content, and refused when it has another: change that task with `task update`. The content is what the file says. `--worker` and `--available-at` are not content.
- **Two files of one command with the same name** are refused: the second one gets the error of a name that is taken.
- **A file whose task is stored with the same content is not new.** `task create` prints the stored task and does nothing else with the file: it checks and stores only the new files. No status decides this.
- **`ref_target: null`** is compared as the stored branch for a task that exists, in `task create` and in `task update`. So a later change of `ref_base` does not make the file another one.
- **A dependency is stored before the task that names it.** A command that was interrupted leaves no task without its dependency, and a second run stores the rest.

### What can change

| Part | Can it change |
|---|---|
| Configuration: `limits_time`, `limits_retry` | Yes |
| The properties of the kind: `coding` | Yes. `coding.type` only until the task has an execution. |
| `verification` | Yes |
| Title, Requirement, Criterion | Yes |
| Everything else | No. Delete the task and create it again. |

- **`task update`** replaces these parts while the task is `paused` or `blocked`, or `pending` in a project that is `stopped`. A `pending` task of a `started` project can become `available` and be claimed between the check of the command and its write, so it is refused: pause the task first. It refuses a new `coding.type` once the task has an execution, because the [branch](repository.md#template_branch) of the task can contain the type, and the task finds its pull request by its branch.
- **`task update <task> <file>`** takes a whole task file and checks it as `task create` does. A part that cannot change must be the one that is stored.
- **`task limit`** raises or lowers a limit by an amount, for example `--time +30m` or `--retry -1`. It also works while the task runs, and the worker uses the new limit within a minute. A limit below what is already used ends the work with the [error](execution.md#error) `error.execution.limit.time` or `error.execution.limit.retry`.

### Checks

- **`task create` and `task update`** refuse a task unless every Criterion has one command and every command has one Criterion, under the same key.
- **Prepare** checks that every command fails before the work, and **execute** that it passes after it.
- **Prepare and execute** check that every [regression](project.md#state.bindings.repository.regression) command of the repository passes, before and after the work.

## `state.json`

Every property is present. One that has no value yet is `null`. A missing property means the file is invalid.

A task that was just created:

```json
{
  "status": "pending",
  "worker_id": null,
  "execution_id": null,
  "spent_time": 0,
  "used_retry": 0,
  "available_at": 1798000000000,
  "updated_at": 1798000000000
}
```

| Property | Type | `null` when | Meaning |
|---|---|---|---|
| <a id="state.status"></a>`state.status` | one of the [statuses](#status) | never | Where the task is |
| <a id="state.worker_id"></a>`state.worker_id` | key | no worker has claimed it, or after `unblock --fresh` | The [name](../config.md#worker.name) of the worker that owns the task |
| <a id="state.execution_id"></a>`state.execution_id` | `execution_<uuidv7>` | it has no execution yet | The latest [execution](execution.md#id). A write from an older one is refused. |
| <a id="state.spent_time"></a>`state.spent_time` | milliseconds | never, starts at 0 | The whole time that workers held the task, the sum over all of its [claims](#deadline). Nothing sets it back, and it limits nothing: it shows you what the task has cost. |
| <a id="state.used_retry"></a>`state.used_retry` | number | never, starts at 0 | How often the work went back to the agent in this round, against [limits_retry](#limits_retry) |
| <a id="state.available_at"></a>`state.available_at` | milliseconds since 1970 | never, starts at the creation time | The task cannot be claimed before this time. While a worker holds the task, it is the [deadline](#deadline) of the worker. |
| <a id="state.updated_at"></a>`state.updated_at` | milliseconds since 1970 | never | When this file last changed |

### Status

| Status | Meaning |
|---|---|
| `pending` | It cannot run yet |
| `available` | A worker can take it |
| `executing` | A worker is doing the work |
| `reviewing` | The work is published and waits for a decision. It uses no parallel slot. |
| `paused` | You hold the task |
| `blocked` | It cannot continue without you |
| `completed` | Verified and finalized. Terminal. |
| `discarded` | Given up. Terminal. |

A task is finished when it is `completed` or `discarded`. Every other task is unfinished.

The result of a `completed` or `blocked` task is in its latest [execution](execution.md#statejson), named by [execution_id](#state.execution_id).

A `pending` task becomes `available` when all of these hold:

1. Its [project](project.md#state.status) is `started`.
2. Every [dependency](#dependencies) is `completed`.
3. [available_at](#state.available_at) has passed.

`project start` moves every task that is ready. After that, a worker that looks for work moves each task that becomes ready, also one that was created after the start. `project stop` moves every `available` task back to `pending`.

Both can run again. `project start` on a project that is `started` moves the tasks that became ready since, and a second run finishes a command that was interrupted.

### What each change writes

Every row also sets `updated_at`. A property that is not named keeps its value.

| Change | `status` | Other properties |
|---|---|---|
| `create` | `pending` | The start values. `--worker` sets `worker_id`, and `--available-at` sets `available_at`. |
| It is ready | `available` | none |
| `project stop` | `pending`, when it was `available` | none |
| `claim` | `executing`, or `reviewing` when it was | `worker_id`, a new `execution_id`, `available_at` at the [deadline](#deadline) |
| It leaves `executing`, by one of the rows below | as that row says | `spent_time` plus the time of the [claim](#deadline) |
| A failed verification goes back to the agent | same | `used_retry` + 1 |
| `submit` passes | `reviewing` | none |
| `review` finds feedback from a reviewer | `executing` | `used_retry: 0` |
| `review` finds a failed platform check or a merge conflict | `executing` | `used_retry` + 1 |
| The work is merged, by KanthorD or by a person | `completed` | none |
| It cannot continue | `blocked` | none |
| `block` | `blocked` | A new `execution_id` when the task was not running, see [block](execution.md#block) |
| `pause` | `paused` | none |
| `resume` | `pending` | `available_at` now |
| `unblock` | `pending` | `used_retry: 0`, `available_at` now |
| `unblock --fresh` | `pending` | As `unblock`, and `worker_id: null` |
| `discard` | `discarded` | none |
| `update --worker`, `--available-at` | same | `worker_id`, `available_at` |

`--available-at` takes a time with its offset, such as `2026-12-31T08:00:00Z` or `2026-12-31T15:00:00+07:00`. A time without an offset, such as `2026-12-31`, is refused. `--worker` takes a key.

<a id="deadline"></a>**A claim sets the deadline once.** `available_at` becomes the time of the claim plus [limits_time](#limits_time). Nothing moves it while the worker holds the task, and no worker renews it. The worker has this time for all of its work: every try of the agent, every command, and the time in which nothing runs. At the deadline the worker ends what runs and blocks the task with `error.execution.limit.time`.

**Every claim gets the whole time.** A task that you resume or unblock is claimed again with a new deadline, and the time of an earlier claim is not taken from it.

**A change that takes the task out of `executing` adds the time of the claim to `spent_time`:** the time from the claim until now, and at most `limits_time`, when the deadline has passed. The claim was at `available_at` minus `limits_time`, so its time is not stored.

**A round** starts with the first claim, with feedback from a reviewer and with `unblock`. Only these set `used_retry` back to 0.

**A claim starts fresh when `worker_id` is `null`.** The worker then ignores work it still has from before. When `worker_id` is its own, it resumes that work if it can.

A task that continues finds its pull request by its branch. When the pull request is still open and verification passes, `submit` moves it to `reviewing` again.

#### Discard and delete with dependents

The dependents of a task are the tasks that name it in [dependencies](#dependencies), their dependents, and so on.

- **Without `--force`,** `discard` is refused while the task has an unfinished dependent, and `delete` while it has any dependent. The refusal lists all of them.
- **With `--force`,** the command does the same to every task in that list. It starts with the tasks that nothing depends on and ends with the named task, so an interrupted command leaves a valid graph and can run again.
- **`delete` is refused, also with `--force`,** while one of the tasks is `executing` or `reviewing`.

### Which command is allowed in which status

| Command | From | To | Condition |
|---|---|---|---|
| `task create` | (new) | `pending` | |
| `project start` | `pending` | `available` | The task is [ready](#status) |
| `project stop` | `available` | `pending` | |
| `task pause` | `pending`, `available`, `executing`, `reviewing` | `paused` | |
| `task resume` | `paused` | `pending` | |
| `task block` | `pending`, `available`, `executing`, `reviewing` | `blocked` | |
| `task unblock` | `blocked` | `pending` | |
| `task discard` | Every status except `completed` and `discarded` | `discarded` | No unfinished dependent, or `--force` |
| `task update` | `paused`, `blocked`, and `pending` while the project is `stopped` | no change | |
| `task claim` | `available` | `executing` | The [worker](#task-claim) can take the task |
| `task prepare` | `executing` | no change, or `blocked` | The worker [holds](#task-prepare) the task |
| `task delete` | Every status except `executing` and `reviewing` | (removed) | No dependent, or `--force` |
| `task list`, `task get` | Every status | no change | |

Every other pair is refused, and nothing is written. So a command that is given twice is refused the second time.

### `task claim`

`task claim <task>` gives an `available` task to the [worker](../config.md#worker) of the config. Nothing of the task runs yet.

It refuses, and writes nothing, when it finds:

| What | Error |
|---|---|
| A config without a worker | `error.config.worker.missing` |
| A task that is not `available` | `error.task.status.not_allowed` |
| A [label](#labels) of the task that the worker lacks, or has with another value | `error.task.label.unmatched` |
| A [worker_id](#state.worker_id) that names another worker | `error.task.worker.other` |
| A model of the [LLM binding](project.md#state.bindings.llm.model) that pi does not know on this machine | `error.agent.model.unknown` |
| No login of pi for the provider of that model | `error.agent.login.missing` |
| A [sandbox](../sandbox.md#when-it-cannot-start) of the config that does not start | `error.worker.sandbox.unavailable` |
| No git on this machine | `error.worker.git.missing` |

- **It writes the [execution](execution.md) first and the state second.** A claim that is interrupted between the two leaves an execution that no state names.
- **Of two claims at the same moment, one wins.** The other one reads the task again, finds it `executing` and is refused.

### `task prepare`

`task prepare <task>` makes the place of the work and checks the task there, before a model runs. The worker of the config must hold the task.

It refuses, and writes nothing, when it finds:

| What | Error |
|---|---|
| A config without a worker | `error.config.worker.missing` |
| A task that is not `executing` | `error.task.status.not_allowed` |
| A `worker_id` that names another worker | `error.task.worker.other` |
| An execution that has evidence | `error.execution.prepare.done` |
| A [sandbox](../sandbox.md#when-it-cannot-start) of the config that does not start | `error.worker.sandbox.unavailable` |
| No git on this machine | `error.worker.git.missing` |

1. It clones the repository into the [state of the worker](../config.md#directories), or fetches it.
2. It makes a fresh worktree at the commit of [ref_target](#bindings.repository.ref_target), without a branch. A worktree that an earlier prepare left is removed.
3. It runs each [setup](project.md#state.bindings.repository.setup) command.
4. It runs the command of each Criterion, which must fail, and each [regression](project.md#state.bindings.repository.regression) command, which must pass. None of them may change a file.

Each command runs in the [sandbox](../sandbox.md), and its result is [evidence](execution.md#state.evidence) of the execution.

- **When every step passes,** the task stays `executing`, and the command ends with 0.
- **A step that fails ends the command with 1.** The [error](execution.md#error) is stored in the execution and printed, the task is `blocked`, and no later step runs.
- **It runs once for an execution,** because a second run would remove the work in the worktree. A prepare that was interrupted left no evidence and runs again.
- **The [deadline](#deadline) of the claim holds.** Each command gets the time that is left until `available_at`. At the deadline, prepare ends the command that runs and blocks the task with `error.execution.limit.time`. A prepare that starts after the deadline blocks the task at once.
- **Before every command and before every write it reads the state again.** When the task is no longer `executing` with this execution, because you paused, blocked or discarded it, the worker lost the task: prepare starts no further command, writes nothing more and ends with `error.task.claim.lost`. A command that runs at that moment runs to its end first.
- **An interrupt ends the command that runs** and stores no result for it. The task stays `executing`.
- **The branch of the task is not made here.** Its work is [published](repository.md#template_branch) under that name later.

## `execution/`

One record for each claim, with its outcome, its error and the result of each verification command. See [execution](execution.md).

## Output

With `--json`, a command prints a task as one JSON object on one line.

```json
{"version":1,"id":"task_01a2a0a9-8db5-7000-8000-000000000002","project_id":"project_01a2a0a9-8db5-7000-8000-000000000001","name":"password-reset-endpoint","kind":"coding","labels":{"os":"linux"},"dependencies":["password-reset-table"],"bindings":{"repository":{"name":"api","ref_target":"main"},"llm":{"name":"luna"}},"limits_time":"60m","limits_retry":3,"coding":{"type":"feat"},"verification":{"fresh-link":"node --test e2e/reset-fresh.test.ts","used-link":"node --test e2e/reset-used.test.ts"},"title":"Add the password reset endpoint","requirement":"What exists now, what to build, and what must not change.","criterion":{"fresh-link":"A fresh link changes the password.","used-link":"A used link is refused with 410."},"state":{"status":"pending","worker_id":null,"execution_id":null,"spent_time":0,"used_retry":0,"available_at":1798000000000,"updated_at":1798000000000},"waiting":[{"reason":"dependency_unfinished","dependency":"password-reset-table","status":"pending"}]}
```

| Key | Holds |
|---|---|
| `version` to `verification` | The properties of [`record.md`](#recordmd), under their names |
| `title`, `requirement`, `criterion` | The body. `requirement` is the Markdown text below its heading, and `criterion` has the text of each item under its key. |
| `state` | [`state.json`](#statejson), as it is stored |
| `waiting` | Why a `pending` task is not `available`: one item for each [condition](#status) that does not hold. It is empty for a task that is ready, and for every other status. |

| `reason` | Other keys | The condition that does not hold |
|---|---|---|
| `project_stopped` | none | Its project is `started` |
| `dependency_unfinished` | `dependency`: the name of the task, and `status`: its status | Every dependency is `completed`. One item for each dependency that is not. |
| `available_at_ahead` | `available_at` | `available_at` has passed |

- **Every command that reads or changes one task** prints this object: the task as it is stored now.
- **`task create`** prints one object on each line, for each file, in the order in which it went through them: the order of the command line, with a new dependency before the task that names it.
- **`task discard` and `task delete`** print one object for each task that they changed or removed, in their order.
- **`task list`** prints one object on each line, sorted by project and then by id, and nothing when there is no task. A task that cannot be read is a line with [`error`](../store.md#a-broken-record).
- **Nothing is stored for `waiting`.** It is computed from the project and the dependencies when the task is printed.
- **Without `--json`** the output is text for a person. Its words and its layout can change.
