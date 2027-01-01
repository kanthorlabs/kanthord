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
| No list says which escapes the sandbox must refuse. Known so far: a write outside the worktree, the temporary folder and the package caches; reading a credential of the owner, such as SSH keys, AWS keys, the login of `gh` and the keychain; reading the config or the store of KanthorD, or another project of the owner; changing the git data of the worktree, or deleting the worktree; running code outside the sandbox through a git hook or a git setting that the agent can change; reaching a local socket; reading the pi sessions of other tasks. | Key Result 3 needs the list, and this epic settles it |
| `execution get` prints the evidence of an execution as it is stored, and no test shows it. Epic 2 tests only an execution that `task block` wrote, which has an error and no evidence. | Prepare is the first command that writes evidence |
| A command of epic 2 that changes a task refuses one that is `executing`, and no pair with that status has a test. This epic gives each pair its result and its test. Epic 4 makes the running work stop. | `task claim` is the first command that makes a task `executing` |
| `project bind` verifies a model and the login of its provider on the machine where it runs. A claim must check both again, each with its own error code and before anything runs. pi 1.10.0 answers both without a call to the model: `getModel` and `hasConfiguredAuth` of its `ModelRuntime`. It cannot tell whether a stored key is right or has credit. | A login can be removed after `project bind`, the worker can be another machine, and no worker claims a task before this epic |
| Nothing separates the branch of a task from a branch of a person since the prefix `kanthord/` is gone. A task builds on a branch that exists under its name, also when a person made it. | It needs a person who names a branch `<type>/<project>/<task>` |
| `task update` checks the status of a task and then writes `record.md` with the version of that file only. A claim between the two is not seen: the task runs while its record is replaced, and the worker has the old text or the new one. The update and the claim of one task need one file where only one of them wins. | Epic 2 has no claim. `task claim` is the first command that takes a task between the check and the write. |

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| The tests that start a sandbox stand in `e2e/sandbox/`. `node --run check` and `node --run test` leave the folder out, and `node --run test:sandbox` runs it. The owner starts the run on macOS by hand, on this machine. CI gets no macOS job: it runs the sandbox tests on Linux, from the epic that builds the sandbox there. | macOS refuses a sandbox inside a sandbox: under `sandbox.sb` of `run.ts`, and under each of 7 profiles with one deny rule, an inner `sandbox-exec` ends with 71. So these tests fail in the regression command of every task, and the Linux jobs have no `sandbox-exec`. A macOS runner of GitHub runs a sandbox, tried on the image `macos-26-arm64`, and the owner decided against that job. | Section 2 of `AGENTS.md` |
| A story that builds or changes the sandbox has Criterion commands that start no sandbox. Its escape tests stand in `e2e/sandbox/`, and the review runs them: the assistant reads every escape test in `change.diff`, then runs `node --run test:sandbox` in the worktree of the task, outside a sandbox, before `task submit`. A failure is feedback. | `run.ts` runs every command of a task inside `sandbox.sb`, where an escape test ends with 71 and the story ends with `error.execution.limit.retry`. Code of an agent runs outside a sandbox only after someone read it, as today. `run.ts` outside its sandbox for these commands gives the agent the result at every stop, and lets unread code run with the logins of the owner in reach. | The Requirement of each such story, and "Review" of the `managing-project` skill |

## Two-way decisions

| Decision | Reason |
|---|---|
| Every escape test attacks a decoy: a temporary home with a false key, and never a file of the owner. | A test of a broken sandbox does what it tries |
| The profile of the sandbox is tried by hand on this machine in the planning, one rule for each escape of the list, and the Requirement of its story has the text that worked. | The agent cannot see its escape tests run, and a review stops after 2 rounds of feedback |

## By hand

| Who | What | When |
|---|---|---|
| Owner and assistant | The config file of this machine, `$XDG_CONFIG_HOME/kanthord/config.json`, with its worker, and the record of the repository `kanthorlabs/kanthord` with `repository create`. This machine has neither. The project of this epic is created and run here, with this config. | Before `task create` |
| Assistant | `node --run test:sandbox` in the worktree of the task, after reading its escape tests in `change.diff` | In the review of each story that changes `src/sandbox/` or `e2e/sandbox/`, before `task submit` |
| Owner | `node --run test:sandbox` on macOS. No program starts the tests of `e2e/sandbox/`. | At any time |

## Stories

Not planned yet.
