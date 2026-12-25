# Daemon

## Objective

The owner approves a project and comes back to pull requests.

## Key Results

- Every task of layer 8 runs without anyone starting it.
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

## Not in this layer

- More than one machine: layer 8

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Tasks

Not planned yet.
