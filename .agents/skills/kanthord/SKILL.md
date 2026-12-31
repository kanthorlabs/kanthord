---
name: kanthord
description: Run one approved task of KanthorD and finish it, as the kanthord command will do by itself - claim, prepare, execute, verify, submit, complete and unblock. Use it when the user says run a task, submit, merged, closed or unblock, and when the `managing-project` skill sends a task here. Not for planning, creating or reviewing, which is `managing-project`.
---

# KanthorD

The steps that KanthorD will do by itself, before it can. Each step has the name of the command that will replace it. No step here needs a judgment: a judgment belongs to the [`managing-project`](../managing-project/SKILL.md) skill.

| Step | Done by |
|---|---|
| [`task run`](#task-run): claim, prepare, execute | [scripts/run.ts](scripts/run.ts) |
| [`task submit`](#task-submit) | [scripts/submit.mjs](scripts/submit.mjs) |
| [`task review`](#task-review) | [scripts/complete.mjs](scripts/complete.mjs), and you |
| [`task unblock`](#task-unblock) | `node src/command.ts task unblock`, and you |

- **This skill gains no new behavior.** A step does only what the documents in `docs/reference/` say. What KanthorD should do differently is planned in its epic and built as a task.
- **To replace a step:** the task that builds a command says in its Requirement that its section here becomes that command. When the last step is replaced, delete this skill.
- **`scripts/` also holds `create.ts` and `check.ts`** of `managing-project`, because the code rules skip only this folder.

## Formats

The documents are the contract. Read the one you need before you write a record, and write every property it names:
[config](../../../docs/reference/config.md), [repository](../../../docs/reference/entities/repository.md), [project](../../../docs/reference/entities/project.md), [task](../../../docs/reference/entities/task.md), [execution](../../../docs/reference/entities/execution.md), [a good task](../../../docs/explanation/good-task.md).

- The store is `$XDG_DATA_HOME/kanthord/`, by default `~/.local/share/kanthord/`.
- Make an id with `node -p "'task_' + crypto.randomUUIDv7()"`, and a time with `node -p "Date.now()"`.
- Every change of a `state.json` also sets `updated_at`. Read the file again right before you change it.
- Never change a state in a way that [this table](../../../docs/reference/entities/task.md#what-each-change-writes) does not list.

## `task run`

```sh
node .agents/skills/kanthord/scripts/run.ts <project> <task> >> .dev/run/<task>.log 2>&1
```

It claims the task, checks the commands on the untouched code, runs pi in a sandbox, verifies, sends failures back up to the limits, and writes the records. The last line of the log has the result, and `task submit` and `task review` read it there:

- **`verified`:** go to [Review](../managing-project/SKILL.md#review). The line has `base`, `tree`, `branch`, `clone` and `log`.
- **`blocked`:** go to [A blocked task](../managing-project/SKILL.md#a-blocked-task).

Run one task at a time. Push nothing to the target branch from the claim to the merge, so the work stays verified on the latest version.

When the runner itself died, the task stays `executing`. Set it to `blocked` with `error.worker.execution.unexpected`.

## `task submit`

```sh
node .agents/skills/kanthord/scripts/submit.mjs <project> <task> <body file>
```

- It publishes exactly the verified tree as one commit on the [branch](../../../docs/reference/entities/repository.md#template) of the task. Nothing else commits the work.
- It opens the pull request with the title from the template of the repository. When the pull request exists, it replaces the body.
- It sets the `outcome` of the execution to `pr` with the `uri` and `commit: null`, and the task to `reviewing`.
- It refuses when the last run is not `verified`, or when the task is not `executing`.

## `task review`

- **The review wants a change:** run the command below with the feedback file. Then do `task submit` again.

```sh
node .agents/skills/kanthord/scripts/run.ts <project> <task> --feedback <file> >> .dev/run/<task>.log 2>&1
```

- **The review found nothing and the job `check` passed, or the owner merged it:**

```sh
node .agents/skills/kanthord/scripts/complete.mjs <project> <task> "<summary>"
```

  - It refuses when the tree of the pull request is not the verified tree, or when the job `check` has not passed.
  - It merges with a squash when the pull request is still open. The summary and the id of the task are the body of the commit.
  - It sets `commit` of the outcome to the merged commit and the task to `completed`, removes the worktree, deletes the remote branch and pulls the target branch.
  - Then run the next task whose dependencies are `completed`.

- **The owner closed it:** set the task to `blocked` with `error.outcome.pr.closed`.

Both scripts take the project by its name, and the store and the worker from the config, as `run.ts` does. They know this repository: `kanthorlabs/kanthord` and the target branch `main`.

## `task unblock`

After the cause is fixed:

1. Close the pull request and delete the remote branch, when they exist.
2. Unblock the task, then run it again. The log of the old execution stays.

```sh
node src/command.ts task unblock <project>/<task> --fresh
```
