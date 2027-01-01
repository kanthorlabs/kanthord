# Machines

## Objective

A second machine shares the work.

## Key Results

- Two machines work on one project at the same time and never run the same task twice.
- One command installs KanthorD on a machine that never had it.
- The sandbox on Linux passes the same escape tests as on macOS.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `s3` | Use an S3 store with the same rules as files | Machines can't see the same tasks |
| `linux` | Run the sandbox on Linux | The second machine isn't safe |
| `install` | Install and update KanthorD with one command | Each machine is set up by hand |
| `match` | Labels and logins decide which machine takes a task | A machine takes work it can't do |

## Skill changes

Nothing is left to replace. Only the plan remains.

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| The `store` of the config takes only a URL, and epic 1 refuses every scheme except `file://`. The S3 store needs its schemes, such as `s3://` and `r2://`. | Epic 1 has only the file store |
| `project create` reads the records and refuses a name that one of them has. Two creates in the same instant can both pass, and the store then has two projects under one name. A name needs one place where only one writer wins, such as a file under the name that is created if absent. The same holds for the name of a task in `task create`, since epic 2. | The owner decided that uniqueness between writers waits for the store that machines share |
| `delete` of the store removes a task only when its `state.json` has the version that the command read. AWS S3 has `DeleteObject` with `If-Match`. Cloudflare R2 lists no condition for `DeleteObject`, so a store on R2 first writes a marker with `PutObject` and `If-Match`, and then removes the objects. A delete that is interrupted there leaves a task without a state. | Epic 2 has only the file store, which removes `record.md` first under its lock |
| No job of CI runs the tests of `e2e/sandbox/`. The owner starts them by hand on macOS, so a change that breaks the sandbox can be merged while every check passes. | The owner decided that CI runs the sandbox tests only on Linux, and this epic builds the sandbox there |
| A sandboxed command reads the environment of every other process of the owner, such as a `GH_TOKEN` of a shell, and a child that took its own session survives the end of its command. The sandbox on macOS stops neither. A user of its own for the commands of tasks stops both: the kernel refuses the environment of a process of another user, tried against a process of root, and every process of that user can be killed. It needs root on each machine and files that two users share. The risk starts with epic 5, when a task can carry text that we did not write. | The owner decided that epic 3 names both as not refused. The goal `install` sets up a machine with one command and can create the user. |
| No command lists the tasks that the labels of no worker match. `kanthord-2026` had it. | With one machine, the owner knows its labels |
| The sandbox, and a task that runs in it, are tested only on macOS | No task needs Linux before the sandbox on Linux |
| Node refuses to run TypeScript from an installed npm package, so the install needs a build step or a git checkout | One machine with a checkout is enough now |
| Two instances that share a store see each other only in the claim of a task. `worker.name` must be unique among them, and nothing refuses a second instance with a name that is taken: `daemon.lock` of epic 7 knows only its own machine. An instance resumes a task whose `worker_id` is its own name, so with one name on two machines it can take the work that the other machine is doing. A name needs one place where only one writer wins, as the name of a project does. Seen with two sessions of the assistant that shared one config, and so one name: only the rule to run one task at a time kept them apart. | One machine has the store, and `daemon.lock` is enough there |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
