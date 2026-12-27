# Task

## Objective

Every task is complete, correct and in the right status before anything runs.

## Key Results

- A task is created, approved and unblocked with commands only.
- Every pair of task command and status is tested.
- A task file with a wrong fact that a program can find is refused, with the error code that names it.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `create` | Check and create tasks, including criteria and dependencies | A wrong task costs a model run |
| `show` | List and show tasks, also in `project list` and `project get`, and why one is waiting | You must open files to know what happens |
| `status` | One set of status rules: pause, resume, block, unblock, discard | Each command invents its own rules |
| `start` | `project start` and `project stop` make ready tasks `available` | The owner's approval has no effect |
| `update` | Update a record, only in the parts that can change: `task update`, `project update` and `repository update` | Every mistake means creating it again |
| `execution` | Show executions with errors and evidence | A blocked task can't be reviewed |
| `in-use` | Refuse to remove anything in use: `project delete`, `project unbind`, `repository delete`, and a task with dependents | A task loses its project, binding or dependency, and a binding its repository |

## Skill changes

`task create`, `project start` and `task unblock` become commands.

## Not in this epic

- Stopping a process that runs, and changing limits while it runs: epic 4

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| Key Result 2 of epic 1 names this epic: "The project of epic 2 is created with commands only." Its new text is "A project and its bindings are created from a plan file with commands only." The record of the project `project` and the plan file of epic 1 get it. | The project has its record, and only `project update` changes it |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
