# Execution

One claim of a [task](task.md) by a worker, and what it produced. A new claim makes a new execution, also when the same worker continues after a crash.

```
project/<id>/task/<id>/execution/<id>/
  record.md        who works on what
  state.json       what it produced
```

## `record.md`

Written once. It has no version of its own: it follows the [version](task.md#version) of its task.

```markdown
---
id: execution_01a2a0a9-8db5-7000-8000-000000000003
task_id: task_01a2a0a9-8db5-7000-8000-000000000002
worker_id: homelab
---
```

| Property | Type | Meaning |
|---|---|---|
| <a id="id"></a>`id` | `execution_<uuidv7>` | Set by KanthorD. It holds the time it was created. |
| <a id="task_id"></a>`task_id` | `task_<uuidv7>` | The [task](task.md#id) |
| <a id="worker_id"></a>`worker_id` | key | The [worker](../config.md#worker.name) that claimed it. Its machine has the session and the logs. `null` when `task block` created the execution. |

## `state.json`

```json
{
  "outcome": {
    "kind": "pr",
    "uri": "https://github.com/acme/api/pull/42",
    "commit": null
  },
  "error": null,
  "evidence": {
    "fresh-link": { "exit_code": 0, "output": "..." },
    "used-link": { "exit_code": 0, "output": "..." }
  },
  "updated_at": 1798000900000
}
```

| Property | Type | `null` when | Meaning |
|---|---|---|---|
| <a id="state.outcome"></a>`state.outcome` | [outcome](#outcome) | nothing is published | What the execution delivered |
| <a id="state.error"></a>`state.error` | [error](#error) | nothing stopped it | Why it cannot continue without you |
| <a id="state.evidence"></a>`state.evidence` | map of key to result | never, starts at `{}` | The latest result of each [verification](task.md#verification) command: its exit code and the last 4 KB of its output. The key is the [Criterion](task.md#criterion) key, or `regression.<key>` for a [regression](project.md#state.bindings.repository.regression) command, or `setup` for a [setup](project.md#state.bindings.repository.setup) command that failed or that changed a tracked file. |
| <a id="state.updated_at"></a>`state.updated_at` | milliseconds since 1970 | never | When this file last changed |

- **The exit code of a command that a signal ended** is 128 plus the number of the signal, as a shell reports it.
- **The whole output of a command** stays on the machine of the worker, in `task/<task id>/execution/<execution id>/<key>.log` below its [state](../config.md#directories). The setup commands share `setup.log`.
- **[`task prepare`](task.md#task-prepare) writes the evidence once,** when it ends. A prepare that was interrupted leaves `{}`.

## Block

`task block` always writes its error to an execution:

- **The task is `executing` or `reviewing`:** the error goes to the current execution.
- **The task is `pending` or `available`:** `task block` creates an execution without a worker, and the error goes there. An earlier execution keeps its own result.

## Outcome

Each kind has its own properties and its own code that shows it.

```json
{
  "kind": "pr",
  "uri": "https://github.com/acme/api/pull/42",
  "commit": "9f2c1e7a5b3d4c6e8f0a1b2c3d4e5f6a7b8c9d0e"
}
```

| Kind | Property | Meaning |
|---|---|---|
| `pr` | `uri` | The pull request |
| | `commit` | The merged commit on the [target branch](task.md#bindings.repository.ref_target), or `null` until it is merged |
| `branch` | `uri` | The repository on the disk |
| | `ref` | The branch with the work |
| | `commit` | The same as for `pr` |

A repository on a platform such as GitHub gives `pr`. A `local` repository gives `branch`.

## Error

```json
{
  "code": "error.execution.limit.retry",
  "message": "1 of 2 criteria still fails after 3 retries.",
  "detail": { "evidence": ["used-link"] }
}
```

| Property | Meaning |
|---|---|
| `code` | `error.<scope>.<subject>.<reason>`, each part in snake_case. It never changes its meaning. |
| `message` | One line for people |
| `detail` | The properties of the code, `{}` when it has none |

| Code | When | `detail` | What you do |
|---|---|---|---|
| `error.repository.setup.failed` | A setup command failed | `command`, `exit_code` | Fix the binding or the machine |
| `error.repository.setup.changed_files` | A setup command changed a tracked file | `command` | Fix the binding. The worktree stays until the next prepare. |
| `error.repository.fetch.failed` | Git could not [fetch](../git.md#the-clone) after retries, also into a new clone | `output`: the last 1 KB that git wrote | Fix the login or the network, or delete the lock file that git names |
| `error.repository.branch.unknown` | The remote no longer has the [target branch](task.md#bindings.repository.ref_target) | `branch` | Fix the task or the repository |
| `error.task.branch.taken` | The remote has the [branch of the task](repository.md#template_branch), and no execution of the task published it | `branch` | Delete the branch, or give the task another name |
| `error.repository.push.failed` | Git could not push after retries | none | Fix the login or the network |
| `error.platform.request.failed` | The platform refused or did not answer after retries | none | Fix the login or the network |
| `error.agent.provider.failed` | The model provider failed after retries | none | Fix the login, the credit or the network |
| `error.task.verification.not_runnable` | The command of a Criterion could not start before the work: it ended with 126 or 127 | `evidence` | Fix the task |
| `error.task.verification.already_passed` | The command of a Criterion passed before the work | `evidence` | Fix the task |
| `error.repository.regression.already_failed` | A [regression](project.md#state.bindings.repository.regression) command failed before the work | `evidence` | Fix the repository |
| `error.execution.verification.changed_files` | A verification command changed a file, before or after the work | `evidence` | Fix the command |
| `error.execution.limit.time` | The [deadline](task.md#deadline) of the claim passed | `evidence`: the command that was ended, or none | Improve the task, raise the limit, or change the model in the [LLM binding](project.md#state.bindings.llm.model) |
| `error.execution.limit.retry` | [limits_retry](task.md#limits_retry) ran out | `evidence` | The same |
| `error.outcome.pr.closed` | The pull request was closed without a merge | `uri` | Say what to change, or discard |
| `error.execution.block.requested` | You ran `block` | `note`: your words | Unblock when ready |
| `error.worker.execution.unexpected` | A fault in KanthorD | none | Report it |

`evidence` in `detail` is a list of keys of [state.evidence](#state.evidence), where the output of each command is. It names the commands that failed or that broke the rule.

**Before the work, every verification command runs, and one error is stored.** When the commands break more than one rule, it is the first of `error.execution.verification.changed_files`, `error.repository.regression.already_failed`, `error.task.verification.not_runnable` and `error.task.verification.already_passed`. The evidence has the result of every command.

## Output

With `--json`, a command prints an execution as one JSON object on one line. This is the execution that `task block` creates for a task that no worker has claimed:

```json
{"id":"execution_01a2a0a9-8db5-7000-8000-000000000005","task_id":"task_01a2a0a9-8db5-7000-8000-000000000002","worker_id":null,"state":{"outcome":null,"error":{"code":"error.execution.block.requested","message":"The task was blocked by hand.","detail":{"note":"The Requirement names a file that is gone."}},"evidence":{},"updated_at":1798000300000}}
```

| Key | Holds |
|---|---|
| `id`, `task_id`, `worker_id` | The properties of [`record.md`](#recordmd) |
| `state` | [`state.json`](#statejson), as it is stored |

- **`execution get <execution> --task <task>`** prints one object.
- **`execution list --task <task>`** prints one object on each line, sorted by id, which is the order in which they were created, and nothing when the task has none. An execution that cannot be read is a line with [`error`](../store.md#a-broken-record).
- **Both commands name the task.** No command searches the store for the id of an execution.
- **Without `--json`** the output is text for a person. Its words and its layout can change.

