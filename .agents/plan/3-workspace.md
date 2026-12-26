# Workspace

## Objective

A task is checked in a clean and safe place before a model runs.

## Key Results

- The tasks of epic 4 are claimed and prepared with commands only.
- Two workers that claim the same task at the same time: exactly one gets it.
- The sandbox refuses every escape that we know, each one shown by a test.
- Each kind of wrong task or broken setup ends with its own error code, and no model ran.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `claim` | Claim a task, for one worker at a time | Two workers do the same task |
| `worktree` | Clone the repository and create a worktree | Tasks change each other's files |
| `safe-git` | KanthorD's git ignores hooks and settings the agent can change | The agent can run code outside the sandbox |
| `sandbox` | Run commands in a sandbox on macOS | A task can read logins or change files of the owner |
| `prepare` | Run setup and check every command on the untouched code | A wrong task or broken setup looks like bad work |

## Skill changes

The claim and prepare parts of `task run` become commands. The script keeps only execute.

## Not in this epic

- The sandbox on Linux: epic 8
- Containers during verification

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| macOS refuses a sandbox inside a sandbox, so a task cannot verify code that starts KanthorD's own sandbox | No task starts a sandbox yet |
| Containers during verification, and testing on Linux | No task needs either yet |
| A task that crashed must find where it stopped. Running `prepare` again on half-finished work would block it wrongly. | We removed `phase` from the state, because nothing used it yet |
| `project bind` checks only the form of a model. A claim must refuse a model that the pi of the worker does not know, and a provider without a login, each with its own error code and before anything runs. pi 1.10.0 answers both without a call to the model: `getModel` and `hasConfiguredAuth` of its `ModelRuntime`. It cannot tell whether a stored key is right or has credit. | The models and the logins are facts of the machine of the worker, and no worker claims a task before this epic |
| Nothing separates the branch of a task from a branch of a person since the prefix `kanthord/` is gone. A task builds on a branch that exists under its name, also when a person made it. | It needs a person who names a branch `<type>/<project>/<task>` |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
