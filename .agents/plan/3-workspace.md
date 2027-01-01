# Workspace

## Objective

A task is checked in a clean and safe place before a model runs.

## Key Results

- A task is claimed and prepared with commands only.
- Two workers that claim the same task at the same time: exactly one gets it.
- The sandbox refuses each escape on the list that this epic settles, each one shown by a test.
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

The claim and prepare parts of `task run` become commands. `run.ts` keeps only execute.

## Not in this epic

- The sandbox on Linux: epic 8
- Containers during verification: when a task needs one

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| `upsert` with `"absent"` is not protected against a `delete` of the same task. A call that creates an execution in that instant can throw `ENOENT`, or make the folder of the task again without a `record.md`. The agent of `store-delete` read this in the code and did not reproduce it. | Epic 2 creates an execution only in `task block`, by hand. A worker that claims a task creates one while a person can delete the task. |
| Three tests of epic 2 wrote the status `completed` into a state by hand, and a review removed them: that a `completed` dependency leaves `waiting`, and that `project unbind` removes a binding that only a `completed` task names. The plan forbade such a test, and no Requirement said so. | The first epic that completes a task with a command brings these tests back. A rule of a plan that every story must follow belongs in the sentence that ends every story. |
| macOS refuses a sandbox inside a sandbox, so a task cannot verify code that starts KanthorD's own sandbox | No task starts a sandbox yet |
| No list says which escapes the sandbox must refuse. Known so far: a write outside the worktree, the temporary folder and the package caches; reading a credential of the owner, such as SSH keys, AWS keys, the login of `gh` and the keychain; reading the config or the store of KanthorD, or another project of the owner; changing the git data of the worktree, or deleting the worktree; running code outside the sandbox through a git hook or a git setting that the agent can change; reaching a local socket; reading the pi sessions of other tasks. | Key Result 3 needs the list, and this epic settles it |
| The tests of the sandbox have no place to run in CI: every job runs on Linux, and this epic builds the sandbox for macOS. The ways out are a macOS job in CI, or the sandbox on Linux in this epic. The owner provides `homelab`, a machine with Debian, when this epic is reached. | No test starts a sandbox before this epic |
| `execution get` prints the evidence of an execution as it is stored, and no test shows it. Epic 2 tests only an execution that `task block` wrote, which has an error and no evidence. | Prepare is the first command that writes evidence |
| A command of epic 2 that changes a task refuses one that is `executing`, and no pair with that status has a test. This epic gives each pair its result and its test. Epic 4 makes the running work stop. | `task claim` is the first command that makes a task `executing` |
| `project bind` verifies a model and the login of its provider on the machine where it runs. A claim must check both again, each with its own error code and before anything runs. pi 1.10.0 answers both without a call to the model: `getModel` and `hasConfiguredAuth` of its `ModelRuntime`. It cannot tell whether a stored key is right or has credit. | A login can be removed after `project bind`, the worker can be another machine, and no worker claims a task before this epic |
| Nothing separates the branch of a task from a branch of a person since the prefix `kanthord/` is gone. A task builds on a branch that exists under its name, also when a person made it. | It needs a person who names a branch `<type>/<project>/<task>` |
| `task update` checks the status of a task and then writes `record.md` with the version of that file only. A claim between the two is not seen: the task runs while its record is replaced, and the worker has the old text or the new one. The update and the claim of one task need one file where only one of them wins. | Epic 2 has no claim. `task claim` is the first command that takes a task between the check and the write. |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
