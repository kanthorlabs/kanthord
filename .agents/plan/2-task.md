# Task

## Objective

A task is complete and correct before anything runs, and its status is always right.

## Key Results

- The tasks of layer 3 are created, approved and unblocked with commands only.
- Every pair of task command and status is tested.
- A task file with a wrong fact that a program can find is refused, with the error code that names it.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `create` | Check and create tasks, including criteria and dependencies | A wrong task costs a model run |
| `show` | List and show tasks, and why one is waiting | You must open files to know what happens |
| `status` | One set of status rules: pause, resume, block, unblock, discard | Each command invents its own rules |
| `start` | `project start` and `project stop` make ready tasks `available` | The owner's approval has no effect |
| `update` | Update a task, only in the parts that can change | Every mistake means creating it again |
| `execution` | Show executions with errors and evidence | A blocked task can't be reviewed |
| `in-use` | Refuse to remove anything in use | A task loses its project, binding or dependency |

## Skill changes

`task create`, `project start` and `task unblock` become commands.

## Not in this layer

- Stopping a process that runs, and changing limits while it runs: layer 4

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Tasks

Not planned yet.
