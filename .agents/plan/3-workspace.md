# Workspace

## Objective

A task gets a clean and safe place to work, and a wrong task is found before a model runs.

## Key Results

- The tasks of layer 4 are claimed and prepared with commands only.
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

## Not in this layer

- The sandbox on Linux: layer 8
- Containers during verification

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Tasks

Not planned yet.
