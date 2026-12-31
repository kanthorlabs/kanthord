---
name: managing-project
description: Plan, create, approve and review the work on KanthorD as a project with tasks, in KanthorD's own format. Use it for every feature, fix or epic of this repository, and when the user says plan an epic, create a task, add a story, approve, start or stop a project, review a change, give feedback, or decides about a blocked task. Not for running, submitting or completing a task, which is `kanthord`.
---

# Managing a project

Every step that needs a judgment or the yes of the owner. The [`kanthord`](../kanthord/SKILL.md) skill has the steps that need neither: it runs a task, publishes it and completes it.

| Step | Done by | Then |
|---|---|---|
| [Plan](#plan) | You and the owner | |
| [`task create`](#task-create) | [create.ts](../kanthord/scripts/create.ts) `--task` and `node src/command.ts task create`, then [check.ts](../kanthord/scripts/check.ts) | |
| [`project start`](#project-start) | You, on the word of the owner | `task run` of `kanthord` |
| [Review](#review) | You | `task submit` and `task review` of `kanthord` |
| [A blocked task](#a-blocked-task) | You and the owner | `task unblock` of `kanthord` |

**To replace a step:** the task that builds a command says in its Requirement that its section here becomes that command. The plan, the review and the decision about a blocked task stay, because they need judgment.

The documents are the contract: [repository](../../../docs/reference/entities/repository.md), [project](../../../docs/reference/entities/project.md), [task](../../../docs/reference/entities/task.md), [execution](../../../docs/reference/entities/execution.md), [a good task](../../../docs/explanation/good-task.md).

## Plan

The `planning-epic` skill produces the roadmap and the goals of each epic. The `planning-story` skill plans one epic in detail. This section is that work for an epic of KanthorD.

One epic is one project, with one file in [.agents/plan](../../plan/README.md) that has its goals. Do these in order, and write each result into that file:

1. Read the part "Open from earlier epics" of the plan file and [.agents/todo.md](../../todo.md), and settle each entry.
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

After the owner has seen the plan, a script writes the task files, a command stores them, and a second script proves the stored tasks. No step here needs judgment: a judgment belongs in the plan.

1. **Write the input file.** It holds only what the plan does not: the name of the project, the names of the bindings, and a limit that differs from the default of 60 minutes and 3 retries. Keep it in `.dev/`.

```json
{
	"name": "skeleton",
	"bindings": { "repository": "kanthord", "llm": "sonnet" },
	"task": { "code-shape": { "limits_time": "2h" } }
}
```

2. **Create the project and its bindings.** `<project>` is the name in the input file.

```sh
node .agents/skills/kanthord/scripts/create.ts --project <plan file> <input file> > .dev/<project>.md
node src/command.ts project create .dev/<project>.md
node src/command.ts project bind <project> repository kanthord kanthorlabs/kanthord --ref-base main --setup "pnpm install --frozen-lockfile" --regression "check=node --run check"
node src/command.ts project bind <project> llm sonnet anthropic/claude-sonnet-5-6:high
```

3. **Write the task files and store them.** `.dev/<project>` is a folder that is new or empty.

```sh
node .agents/skills/kanthord/scripts/create.ts --task <plan file> <input file> .dev/<project>
node src/command.ts task create .dev/<project>/*.md --project <project>
```

   - The project is `stopped` and every task is `pending`. A task file has every property, with its default.
   - The title, the Requirement and each Criterion are copied from the plan, never reworded. The command of a Criterion goes to `verification`.
   - `create.ts` refuses a story that is not in the [format](../../plan/README.md#format), a dependency that is not an earlier story, a folder that has an entry, and a contract that is not settled: it runs `contracts.ts check` of `planning-story` first.
   - `task create` refuses a project that does not exist or lacks a binding.
   - **A story that is added later:** append it to the plan file first, after the owner approved it: a task in a `started` project can run as soon as it exists. `create.ts --task` writes the files into a new folder, and only the files of the new stories are given to `task create`.
   - **A task whose story changed** is given to `node src/command.ts task update <project>/<name> <file>`, with its new file.

4. **Prove them:**

```sh
node .agents/skills/kanthord/scripts/check.ts <plan file> <input file>
```

   - It reads the project, the tasks and the repository with `project get`, `task get` and `repository get`.
   - It does not use the code of `create.ts`. It builds the text of each story again from the stored task and compares it with the lines of the plan.
   - It compares every property of every record and state with the format and its defaults, and reports a missing or unknown one. A task without an execution is `pending` or `available`.
   - A task that has an execution is compared with the plan only: its state is not read, and its commands do not run.
   - It reports a dependency that does not exist, a cycle, a supportive goal without a task, a command that two Criteria share, and a Criterion key that the runner reads differently.
   - It clones the target branch, runs the setup, and runs every command there: each Criterion command of a task without an execution must fail, each regression command must pass, and none may change a file.
   - It must end with `0 differences`. Fix the plan or the input file, never a record. Then write the task files again into a new folder, give each task whose story changed to `task update`, and run `check.ts` again.

5. **Show the owner** the last lines of `check.ts`, the table that it prints, and the input file. The owner reviews these, not the records.

`check.ts` knows the bindings of this repository: `kanthord` with `ref_base: main`, the setup `pnpm install --frozen-lockfile` and the regression `check: node --run check`; `sonnet` with `anthropic/claude-sonnet-5-6:high`.

## `project start`

Only the approval of the owner starts a project. On the word of the owner, run:

```sh
node src/command.ts project start <project>
```

Run it again after a task was created, resumed or unblocked, and after a dependency was completed.

- **A project stays `started`,** also when every task is finished. Stop it only on the word of the owner.
- **A story that is added to a started project** needs the approval of the owner before its record is written.
- **When a task changes after the approval,** show the change and ask again.

## Review

When `task run` ends with `verified`:

1. Read `change.diff` and `message.md` in the log directory. Compare the change with the Requirement and read every test: does it test its Criterion, or does it only pass?
2. Write the body of the pull request into a file. It has the shape in section 5 of `AGENTS.md`, with the last message of the agent and what you found in step 1. Never fix a finding yourself: it becomes feedback.
3. Do `task submit` of `kanthord` with that file.

You decide, and `task review` of `kanthord` does the rest:

- **You found something:** write it into a file. It is the feedback. After 2 rounds that still leave a finding, stop and ask the owner.
- **The agent took a one-way decision that the plan does not cover:** stop and ask the owner, with the data structure that it changes.
- **You found nothing, and the job `check` passed:** merge it. Write one or two sentences that say what the change does. They are the body of the merged commit.

Then report to the owner: the link, the retries, the time, the cost, the two-way decisions of the agent, what was unclear in the task, and what to improve. The owner reviews after the merge. What the owner wants changed then is a new story.

When the owner closed a pull request, the task becomes `blocked`.

After each merge, fix what the task taught us: the tasks that wait, the skills, or the documents. What only a later epic can solve goes into the plan file of that epic, under "Open from earlier epics".

## A blocked task

1. Find the reason in `error` and `evidence` of the execution, and in the log directory.
2. Review it with the owner. The cause is the task, a document, the machine or the runner. Never repair the code of the agent.
3. Fix the cause. A task record changes only in [the parts that can change](../../../docs/reference/entities/task.md#what-can-change).
4. Do `task unblock` of `kanthord`.
