---
name: kanthord
description: Plan, run and finish work on KanthorD as tasks in KanthorD's own format, which the pi command implements. Use it for every feature, fix or epic of this repository, and when the user says plan an epic, create a task, approve, run a task, submit, merged or blocked.
---

# KanthorD

The steps of KanthorD, before KanthorD can do them itself. Each step has the name of the command that will replace it.

| Step | Done by |
|---|---|
| [Plan](#plan) | You and the owner |
| [`task create`](#task-create) | [scripts/create.ts](scripts/create.ts), then [scripts/check.ts](scripts/check.ts) |
| [`project start`](#project-start) | You |
| [`task run`](#task-run): claim, prepare, execute | [scripts/run.ts](scripts/run.ts) |
| [`task submit`](#task-submit) | You |
| [`task review`](#task-review) | You |
| [`task unblock`](#task-unblock) | You |

**To replace a step:** the task that builds a command says in its Requirement that its section here becomes that command. When the last step is replaced, delete `scripts/`. Only the plan stays, because it needs judgment.

## Formats

The documents are the contract. Read the one you need before you write a record, and write every property it names:
[config](../../../docs/reference/config.md), [repository](../../../docs/reference/entities/repository.md), [project](../../../docs/reference/entities/project.md), [task](../../../docs/reference/entities/task.md), [execution](../../../docs/reference/entities/execution.md), [a good task](../../../docs/explanation/good-task.md).

- The store is `$XDG_DATA_HOME/kanthord/`, by default `~/.local/share/kanthord/`.
- Make an id with `node -p "'task_' + crypto.randomUUIDv7()"`, and a time with `node -p "Date.now()"`.
- Every change of a `state.json` also sets `updated_at`. Read the file again right before you change it.
- Never change a state in a way that [this table](../../../docs/reference/entities/task.md#what-each-change-writes) does not list.

## Plan

The `planning-epic` skill produces the roadmap and the goals of each epic. The `planning-story` skill plans one epic in detail. This section is that work for an epic of KanthorD.

One epic is one project, with one file in [.agents/plan](../../plan/README.md) that has its goals. Do these in order, and write each result into that file:

1. Read [.agents/todo.md](../../todo.md) and settle what belongs to this epic.
2. Find the facts yourself: read the code, run the commands, try the uncertain parts. Then show the owner the whole epic as it looks when it is finished.
3. Settle every one-way decision with the owner, in rounds, with the `grilling` skill. Nothing one-way may be left for the agent to decide.
4. Write the decisions into `docs/`. The agent sees only the repository, so a contract it needs must be on the target branch before its task runs.
5. Check with the owner that the goals of the epic still hold.
6. Split the epic into tasks. Each one serves one supportive goal, is small enough for the agent to finish in one go, leaves the target branch working, and has at least one Criterion that a user could see. Split it when it needs two outputs, or when its Requirement needs "and also".
7. Show the owner the project and every task in full.

### Write a task

- **Requirement:** what exists now, what to build, what must not change. Name the files and the exact commands, inputs, outputs, exit codes and error codes.
- **Check every statement about today** by running it on the target branch. A wrong fact misleads the agent more than a missing one.
- **Say what is not in the task,** and what the program does with it until then: refuse it, never ignore it silently.
- **Say which two-way decisions the agent may take,** and that its last message lists them.
- **One Criterion, one behavior, one command.** The command names the test file that the agent writes.
- **Run every command on the target branch.** Each verification command fails and each regression command passes. Otherwise fix the task.

## `task create`

After the owner has seen the plan, a script writes the records and a second script proves them. No step here needs judgment: a judgment belongs in the plan.

1. **Write the input file.** It holds only what the plan does not: the name of the project, the names of the bindings, and a limit that differs from the default of 60 minutes and 3 retries. Keep it in `.dev/`.

```json
{
	"name": "skeleton",
	"bindings": { "repository": "kanthord", "llm": "sonnet" },
	"task": { "code-shape": { "limits_time": "2h" } }
}
```

2. **Write the records:**

```sh
node .agents/skills/kanthord/scripts/create.ts <plan file> <input file>
```

   - The project is `stopped` and every task is `pending`. A stored record has every property, with its default.
   - The title, the Requirement and each Criterion are copied from the plan, never reworded. The command of a Criterion goes to `verification`.
   - It refuses a story that is not in the [format](../../plan/README.md#format), a dependency that is not an earlier story, and a project name that exists.
   - `--replace` writes the project again. It works only while the project is `stopped` and every task is `pending` without an execution.

3. **Prove them:**

```sh
node .agents/skills/kanthord/scripts/check.ts <plan file> <input file>
```

   - It does not use the code of `create.ts`. It builds the text of each story again from the record and compares it with the lines of the plan.
   - It compares every property of every record and state with the format and its defaults, and reports a missing or unknown one.
   - It reports a dependency that does not exist, a cycle, a supportive goal without a task, a command that two Criteria share, and a Criterion key that the runner reads differently.
   - It clones the target branch, runs the setup, and runs every command there: each Criterion command must fail, each regression command must pass, and none may change a file.
   - It must end with `0 differences`. Fix the plan or the input file, never a record, and run both scripts again.

4. **Show the owner** the last lines of `check.ts`, the table that it prints, and the input file. The owner reviews these, not the records.

Both scripts know the bindings of this repository: `kanthord` with `ref_base: main`, the setup `pnpm install --frozen-lockfile` and the regression `check: node --run check`; `sonnet` with `anthropic/claude-sonnet-5-6:high`. `create.ts` refuses when `repository/<org>/<name>/record.md` of the binding does not exist. Write that record first, as [repository](../../../docs/reference/entities/repository.md) describes.

Run `check.ts` before `project start`. Once a task is merged, its commands pass on the target branch, and the check reports them.

## `project start`

Only the approval of the owner starts a project. Set its `status` to `started`.

When a task changes after the approval, show the change and ask again.

## `task run`

```sh
node .agents/skills/kanthord/scripts/run.ts <project> <task>
```

It claims the task, checks the commands on the untouched code, runs pi in a sandbox, verifies, sends failures back up to the limits, and writes the records. The last line has the result:

- **`verified`:** go to `task submit`. The line has `base`, `tree`, `branch`, `clone` and `log`.
- **`blocked`:** go to `task unblock`.

Run one task at a time. Push nothing to the target branch from the claim to the merge, so the work stays verified on the latest version.

When the runner itself died, the task stays `executing`. Set it to `blocked` with `error.worker.execution.unexpected`.

## `task submit`

1. Read `change.diff` and `message.md` in the log directory. Compare the change with the Requirement and read every test: does it test its Criterion, or does it only pass?
2. Publish exactly the verified tree. Nothing else commits the work:

```sh
parent=$(git -C <clone> rev-parse --verify --quiet refs/remotes/origin/<branch> || echo <base>)
commit=$(git -C <clone> commit-tree <tree> -p $parent -m "<coding.type>: <title>" -m "<task id>")
git -C <clone> push origin $commit:refs/heads/<branch>
GH_TOKEN=$(gh auth token --user kanthorlabs) gh pr create -R <org>/<name> --base <ref_target> --head <branch> --title "<coding.type>: <title>" --body-file <file>
```

3. The body has the shape in section 5 of `AGENTS.md`, with the last message of the agent and what you found in step 1. Never fix a finding yourself: it becomes feedback.
4. Set the `outcome` of the execution to `pr` with the `uri` and `commit: null`, and the task to `reviewing`.
5. Report to the owner: the link, the retries, the time, the cost, what was unclear in the task, and what to improve. Then wait.

## `task review`

- **The owner wants a change:** write the words of the owner into a file and run the command below. Then do `task submit` again. The pull request exists already.

```sh
node .agents/skills/kanthord/scripts/run.ts <project> <task> --feedback <file>
```

- **The owner merged it:** set `commit` of the outcome to the merged commit and the task to `completed`. Remove the worktree with `git -C <clone> worktree remove --force <worktree>`, and delete the remote branch. Then run the next task whose dependencies are `completed`.
- **The owner closed it:** set the task to `blocked` with `error.outcome.pr.closed`.

After each merge, fix what the task taught us: the tasks that wait, this skill, or the documents. What must wait goes into [.agents/todo.md](../../todo.md).

## `task unblock`

1. Find the reason in `error` and `evidence` of the execution, and in the log directory.
2. Review it with the owner. The cause is the task, a document, the machine or the runner. Never repair the code of the agent.
3. Fix the cause. A task record changes only in [the parts that can change](../../../docs/reference/entities/task.md#what-can-change).
4. Close the pull request and delete the remote branch, when they exist.
5. Unblock as `unblock --fresh` does: `pending`, `worker_id: null`, `used_time: 0`, `used_retry: 0` and `available_at` now. Then run it again. The log of the old execution stays.
