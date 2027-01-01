# Harness

## Objective

A task goes from `pending` to `completed` in a local repository, without a person.

## Key Results

- One command takes a task in a local repository from `pending` to `completed`.
- `run.ts` is deleted.
- The published commit has exactly the files that were verified.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `session` | Run a pi session that sees only the task and the repository | The result depends on the machine |
| `login` | Keep pi's login out of the agent's reach | The agent can read it |
| `verify` | Verify read-only, and publish only the verified work | Unchecked work gets published |
| `repair` | Send failures back, within the time and retry limits | One small mistake ends the task, or it never ends |
| `control` | Stop the running work when a task is paused or blocked, and change limits while it runs | The owner can't stop a running task |
| `local` | Submit and merge in a local repository, then clean up | No task reaches `completed` |
| `scripted-model` | Test all of this with a scripted model | Every test costs money and can change its result |

## Skill changes

The execute part of `task run` becomes a command, and `run.ts` is deleted with its `sandbox.sb`. `submit.mjs` and `complete.mjs` stay until epic 6, because this repository is on GitHub.

## Not in this epic

- Pull requests and feedback: epic 6
- Continuing after a crash: epic 7

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| The agent can read the login of pi, because the whole pi process runs in the sandbox | The runner is temporary. The harness can run only `bash` in the sandbox. |
| An agent that lacks information cannot ask. Its task ends with a limit error, which hides the real reason. | pi has no built-in way to ask |
| A task whose dependencies are all `completed` becomes `available`. Epic 2 builds the rule, and tests only a task without a dependency and a task with an unfinished dependency. | No command makes a task `completed` before this epic |
| Three tests of epic 2 wrote the status `completed` into a state by hand, and a review removed them: that a `completed` dependency leaves `waiting`, and that `project unbind` removes a binding that only a `completed` task names. The plan forbade such a test, and no Requirement said so. | The first epic that completes a task with a command brings these tests back. A rule of a plan that every story must follow belongs in the sentence that ends every story. |
| A command that changes a task refuses one that is `reviewing` or `completed`, and no pair with these statuses has a test. This epic gives each pair its result and its test. | This epic has the first commands that make these statuses |
| A command of a task can leave a child that took its own session, and the kill of the process group does not reach it. A process of KanthorD inside the sandbox can remove it: with the rule that a sandboxed process signals only its own sandbox, it tries signal 0 on every process id, and the kernel allows only the members of its sandbox. Tried on macOS 26.3.1: it killed a child with its own session and a double-forked child in 39 ms, and a second `sandbox-exec` with the same profile could not. A command that kills that process is only detected. | The owner decided that epic 3 names the child as not refused: no model runs there, and the commands come from files that were reviewed. This epic runs the commands of the agent and has the goal `control`. |
| A commit needs an identity. `kanthord-2026-12` set `user.name` and `user.email`, because no commit worked without them. | No command commits before this epic |
| KanthorD must not follow a link when it reads a file that the agent wrote. In `kanthord-2026-12`, a planted link made the host read its own file. | Epic 3 reads only the output of a command |
| A file that `.gitignore` hides is there while the commands verify the work, and it is not in the published tree. The agent can write `.gitignore`. | Epic 3 publishes nothing |
| `submit.mjs` and `complete.mjs` read the last line of the log that `run.ts` writes, and feedback reaches a task only through `run.ts --feedback`. Without `run.ts`, neither works. | The two scripts stay until epic 6, and this epic deletes `run.ts` |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
