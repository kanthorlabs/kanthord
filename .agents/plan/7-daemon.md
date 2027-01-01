# Daemon

## Objective

The owner approves a project and comes back to pull requests.

## Key Results

- Every task of a started project runs without anyone starting it.
- Independent tasks run at the same time, and a dependent task waits.
- A daemon that is killed during a task continues that task at the next start.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `lifecycle` | Start and stop the daemon, one for each worker name | Two daemons mix up their work |
| `find` | Find and claim ready tasks, in dependency order | Someone starts each task |
| `parallel` | Run tasks in parallel, up to a limit | A big project takes too long |
| `recover` | Continue after a crash or restart | A crash loses the work |
| `isolate` | Keep running when one task fails | One bad task stops all others |

## Skill changes

Running tasks one by one is replaced by `daemon start`.

## Not in this epic

- More than one machine: epic 8

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| A task that crashed must find where it stopped. Running `prepare` again on half-finished work would block it wrongly. | We removed `phase` from the state, because nothing used it yet |
| The owner changes a started project while its tasks run, and wants neither `project stop` nor a wait for the running task. Three things are missing. An order between two tasks is only a dependency, and `dependencies` cannot change after `task create`: a new task goes before a waiting one only with `task pause`, or when the waiting tasks are deleted and created again. `task update` and a claim of the same task do not exclude each other. A merge to the target branch that is no task moves the base of a running task, and until the goal `up-to-date` of the epic GitHub that task runs again. Seen when a plan said that a new story runs before a waiting one: no record had the order, and the session that ran the tasks did not follow it. | The owner decided that it waits for a later epic. Before the daemon, the assistant runs one task at a time and changes the project between two tasks. |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
