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

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| `create.ts`, `check.ts` and `store.ts` stand in `scripts/` of the `kanthord` skill, which epic 6 deletes. What each one becomes is open. | `task create` becomes a command in this epic |
| Key Result 2 of epic 1 names this epic: "The project of epic 2 is created with commands only." Its new text is "A project and its bindings are created from a plan file with commands only." The record of the project `project` and the plan file of epic 1 get it. | The project has its record, and only `project update` changes it |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Contracts

- `docs/reference/entities/execution.md`: `3c0b8c944b9d2538e810eafae0ea82f212fd9887967a6e3b105006c7bc2defcd`
- `docs/reference/entities/project.md`: `a39155279e7c83e0f6324f5904cfb133a837b25cb4eee9f87eaa3ccd14eff60a`
- `docs/reference/entities/task.md`: `c405a0f848757be87d1d3a0a1a6674160f1adf5e51428f60e30401787fb36796`

## Stories

Not planned yet.
