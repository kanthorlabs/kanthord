# Sandbox

Where the commands of a task run, and what they can reach there. The [config](config.md#worker.sandbox) names the sandbox of a worker.

A command of a task is a [setup](entities/project.md#state.bindings.repository.setup) command, the command of a [Criterion](entities/task.md#verification) or a [regression](entities/project.md#state.bindings.repository.regression) command. KanthorD starts each one in a sandbox of its own, in the worktree of the task. KanthorD itself, and the git that it runs, are outside.

| [Kind](config.md#worker.sandbox.kind) | The command runs |
|---|---|
| `seatbelt` | In the sandbox of macOS, `sandbox-exec`, with the rules below |
| `none` | Without a sandbox, as the user of the worker. Only [the environment](#the-environment) is the same. |

- **`none` is for a machine that is a sandbox itself,** such as a job of CI or a container. KanthorD never chooses it: a worker whose sandbox cannot start refuses to claim a task.
- **A kind exists for one system.** `seatbelt` starts only on macOS.

## The environment

A command gets these variables and no other one, with every kind. A variable of the worker that is not on the list never reaches a command.

| Variable | Value |
|---|---|
| `PATH` | The `PATH` of the worker |
| `HOME` | The [home of the sandbox](#the-home-of-the-sandbox) |
| `TMPDIR` | The temporary folder of the task |
| `LANG` | `en_US.UTF-8` |
| `USER`, `LOGNAME` | The user of the worker |
| `SHELL` | `/bin/sh` |
| `CI` | `1` |

## The home of the sandbox

The commands of every task of a worker share one home, in the [state of the worker](config.md#directories). The caches of the package managers are there, such as the store of pnpm, so a second task does not download what the first one did.

- **It is not the home of the owner.** A command finds no login there, and what it writes there never reaches a build of the owner.
- **The tasks of a worker share it.** A command of one task can change what a later task reads there.

## What a command can reach

With `seatbelt`:

| | It can | It cannot |
|---|---|---|
| Write | The worktree of its task, the home of the sandbox, the temporary folder of its task, and each folder of [allow](config.md#worker.sandbox.allow) | Every other place. In the worktree: the `.git` file, and removing or renaming the worktree itself. |
| Read in the home of the owner | The worktree of its task, the home of the sandbox, the temporary folder of its task, the clone of its repository, and each folder of [allow](config.md#worker.sandbox.allow) | Everything else there |
| Read outside the home of the owner | Everything that the user of the worker can read | The config file, the store and the state of a worker, wherever they are |
| Network | Every address | A local socket, also one that it made itself |
| Other processes | A signal to a process of its own sandbox | A signal to any other process |

A path is compared as the system resolves it. Another spelling of a path, a link to it and a second name of its disk reach the same rule.

### What it refuses

Each line is an escape that a test in `e2e/sandbox/` tries, against a copy that the test made, never against a file of the owner.

| A command tries to | Why it matters |
|---|---|
| Write a file in the home of the owner, in `/private/tmp` or in the temporary folder of the user | It changes what the owner runs later |
| Read a login: an SSH key, the login of `gh`, of pi or of AWS, the keychain as a file or through `security` | It acts as the owner on another system |
| Read the config file, the store or the state of a worker | It reads and changes the tasks of the owner |
| Read a project of the owner outside the worktree | It reads code that the task has no right to |
| Read or write the worktree of another task, or read its session | One task changes the work of another |
| Replace or remove the `.git` file of the worktree, or write into the clone: a hook, a setting | KanthorD's git then runs code of the task outside the sandbox |
| Remove or rename the worktree | The work is lost, or KanthorD works in another folder |
| Rename a folder above a protected path | The rule names the old path |
| Make a hard link or a link to a protected file, and read through it | The rule names the other path |
| Read a protected file through another spelling: upper case, `/System/Volumes/Data` or `/tmp` | The same |
| Connect to a local socket | It reaches the SSH agent or a container engine |
| Signal a process outside the sandbox | It stops a program of the owner |
| Read a variable of the worker that is not on [the list](#the-environment) | A token in the environment of the worker |

### What it does not refuse

| A command can | Why it stays |
|---|---|
| Reach every address of the network | A setup downloads packages, and no list of hosts covers them |
| Read a file outside the home of the owner, such as another disk below `/Volumes` | The tools of the system are there |
| Read the arguments and the environment of every process of the user of the worker | macOS answers this for a process of the same user, and no rule of the sandbox changes it. KanthorD never passes a credential as an argument. Keep a token out of the environment of your programs, or run the worker as a user of its own. |
| Leave a process behind that started a session of its own | KanthorD ends the process group of a command, and macOS names no other group for such a process. It stays in the sandbox. |
| Take the lock of pnpm in `/private/tmp` | pnpm has one folder of locks for a user, and a setup needs it |

## When it cannot start

`seatbelt` starts neither on another system than macOS nor inside another sandbox. A worker with that kind then refuses to claim a task, and the task stays `available`. It never runs a command without the sandbox that its config names.
