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
- Submodules and Git LFS: a repository that needs one fails in its setup
- A shallow clone: the clone stays and is fetched, so its history is loaded once
- A limit for the memory and the CPU of a command: with the containers, because Seatbelt has none
- An SSH agent for each call of git, without the ssh config of the machine: `repository.md` gives an address to git as it is stored

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| `upsert` with `"absent"` is not protected against a `delete` of the same task. A call that creates an execution in that instant can throw `ENOENT`, or make the folder of the task again without a `record.md`. The agent of `store-delete` read this in the code and did not reproduce it. | Epic 2 creates an execution only in `task block`, by hand. A worker that claims a task creates one while a person can delete the task. |
| No list says which escapes the sandbox must refuse. Known so far: a write outside the worktree, the temporary folder and the package caches; reading a credential of the owner, such as SSH keys, AWS keys, the login of `gh` and the keychain; reading the config or the store of KanthorD, or another project of the owner; changing the git data of the worktree, or deleting the worktree; running code outside the sandbox through a git hook or a git setting that the agent can change; reaching a local socket; reading the pi sessions of other tasks. | Key Result 3 needs the list, and this epic settles it |
| `execution get` prints the evidence of an execution as it is stored, and no test shows it. Epic 2 tests only an execution that `task block` wrote, which has an error and no evidence. | Prepare is the first command that writes evidence |
| A command of epic 2 that changes a task refuses one that is `executing`, and no pair with that status has a test. This epic gives each pair its result and its test. Epic 4 makes the running work stop. | `task claim` is the first command that makes a task `executing` |
| `project bind` verifies a model and the login of its provider on the machine where it runs. A claim must check both again, each with its own error code and before anything runs. pi 1.10.0 answers both without a call to the model: `getModel` and `hasConfiguredAuth` of its `ModelRuntime`. It cannot tell whether a stored key is right or has credit. | A login can be removed after `project bind`, the worker can be another machine, and no worker claims a task before this epic |
| `task update` checks the status of a task and then writes `record.md` with the version of that file only. A claim between the two is not seen: the task runs while its record is replaced, and the worker has the old text or the new one. The update and the claim of one task need one file where only one of them wins. | Epic 2 has no claim. `task claim` is the first command that takes a task between the check and the write. |

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| The tests that start a sandbox stand in `e2e/sandbox/`. `node --run check` and `node --run test` leave the folder out, and `node --run test:sandbox` runs it. The owner starts the run on macOS by hand, on this machine. CI gets no macOS job: it runs the sandbox tests on Linux, from the epic that builds the sandbox there. | macOS refuses a sandbox inside a sandbox: under `sandbox.sb` of `run.ts`, and under each of 7 profiles with one deny rule, an inner `sandbox-exec` ends with 71. So these tests fail in the regression command of every task, and the Linux jobs have no `sandbox-exec`. A macOS runner of GitHub runs a sandbox, tried on the image `macos-26-arm64`, and the owner decided against that job. | Section 2 of `AGENTS.md` |
| A story that builds or changes the sandbox has Criterion commands that start no sandbox. Its escape tests stand in `e2e/sandbox/`, and the review runs them: the assistant reads every escape test in `change.diff`, then runs `node --run test:sandbox` in the worktree of the task, outside a sandbox, before `task submit`. A failure is feedback. | `run.ts` runs every command of a task inside `sandbox.sb`, where an escape test ends with 71 and the story ends with `error.execution.limit.retry`. Code of an agent runs outside a sandbox only after someone read it, as today. `run.ts` outside its sandbox for these commands gives the agent the result at every stop, and lets unread code run with the logins of the owner in reach. | The Requirement of each such story, and "Review" of the `managing-project` skill |
| The config of a worker names its sandbox, and an explicit value for none runs the commands of a task without one. A worker whose sandbox cannot start refuses the claim, and never runs without it silently. The tests of `task prepare` use the value for none, and the escape tests use the real sandbox. | Every test of `task prepare` starts a sandbox, which can start neither inside `run.ts` nor on Linux. Without the key, three stories and Key Result 4 are shown only by hand. In `kanthord-2026-12`, 33 of 50 E2E files could not pass inside its own task container. | `docs/reference/config.md`, settled with its contract |
| A sandboxed process can signal only a process of its own sandbox. The list of escapes names a child that takes its own session as not refused: it survives when KanthorD kills the process group of a command, and it stays in the sandbox. | Under `sandbox.sb` of `run.ts`, a command killed a process outside the sandbox with exit 0. macOS gives KanthorD no way to find a child that left the group of its command. | The document of the sandbox in `docs/reference/`, settled with its contract |
| A claim sets `available_at` once, to the deadline of the worker: the time of the claim plus `limits_time`. No worker renews it, and the row "every minute" of `task.md` is gone. The worker has that time for all of its work, and every claim gets the whole time. `used_time` gets the name `spent_time` and is the whole time that workers held the task, over all of its claims: a change that takes the task out of `executing` adds the time of the claim, nothing sets it back, and it limits nothing. | The owner ruled both: a task that runs again must get its time again, or it cannot be tried again, and the owner wants to see what a task has cost. The old name read as the partner of `limits_time`, as `used_retry` is of `limits_retry`, and it no longer is. The sum is stored because computing it needs a read of every execution of the task. Both earlier versions dropped the renewal for a fixed deadline, and in `kanthord-2026` a late renewal still moved the claim. No write every minute is left to race a pause. | `docs/reference/entities/task.md`, settled with its contract. The story renames the property in the state, the transition, 4 tests of epic 2 and the scripts of the runner, and `task unblock` no longer sets it to 0. |
| A worktree is detached at the commit of the target branch, and the clone has no local branch. The branch of a task exists only at the remote, from the moment its work is published. Prepare refuses a task, with its own error code, when the remote has a branch with the name of the task and no earlier execution of the task published it. | `actions/checkout`, GitLab Runner, Buildkite and the git plugin of Jenkins all check out a commit without a branch, and `actions/checkout` deletes every local branch of a folder that it uses again. Six detached worktrees of one clone were made at the same moment. Nothing separated the branch of a task from a branch that a person made under its name. | `docs/reference/entities/repository.md` and `docs/reference/entities/task.md`, settled with their contracts |
| `src/sandbox/` may import `node:fs` and `node:fs/promises`. It creates the home of the sandbox and the temporary folder of a task, and it writes the whole output of each command that it runs into the folder of the execution. | Only `src/store/` and `src/config/` could write a file, and prepare needs these three. Git needs none of them. A place of its own for the state directory is one more interface. | Section 7 of `AGENTS.md`. The story that builds the sandbox changes the `boundaries` check. |
| The list of escapes names the environment of the other processes of the owner as not refused. Nothing else is done about it in this epic. | A sandboxed process read a variable of a process outside, and none of 8 rules of Seatbelt hid it. The kernel refuses it only for a process of another user. It takes a deliberate system call, and no text that we did not write reaches a task before epic 5. | The document of the sandbox in `docs/reference/`, settled with its contract |

## Two-way decisions

| Decision | Reason |
|---|---|
| Every escape test attacks a decoy: a temporary home with a false key, and never a file of the owner. | A test of a broken sandbox does what it tries |
| The profile of the sandbox is tried by hand on this machine in the planning, one rule for each escape of the list, and the Requirement of its story has the text that worked. | The agent cannot see its escape tests run, and a review stops after 2 rounds of feedback |
| Every write of `task prepare` first proves that the worker still holds the task: the `worker_id` and the `execution_id` of the state are its own, and the status is `executing`. A pause or a block of a person during prepare stays, and prepare never writes `blocked` over it. | Both earlier versions refused the write of a worker that lost its task. In `kanthord-2026-12`, a pause against a release gave a wrong answer in 33 of 40 rounds before that. |
| `task claim` refuses, with its own error code, when the machine cannot run a task: the sandbox of the config does not start, or git is missing. The task stays `available`. | Both earlier versions checked the machine before the claim, so a broken machine blocks no task |
| An interrupt during `task prepare` ends the commands and records no failed command. | In `kanthord-2026-12`, Ctrl-C made a verification look failed |
| KanthorD runs git with the variables of a list of names only, without a prompt, with the protocols that a repository can have, and with `--end-of-options` before a name. Local work reads no system and no global config. Clone and fetch use the login of the machine. Tried in the planning. | Both earlier versions. `FILE://` selected a remote helper in `kanthord-2026-12`. |
| A clone and a fetch are one sequence that can run again: `git init --bare`, the address of `origin` set with `git config`, and a fetch of every branch. No step asks whether the clone exists, and nothing is renamed. Tried twice in a row on one folder, and git made the missing folders above the clone and above the worktree. | An interrupted clone is completed by the next prepare. A rename needs `node:fs`, which `src/git/` may not import, and `kanthord-2026-12` renamed only because it asked whether the clone existed. |
| A change of files is found with a fresh index and a tree hash, as `run.ts` does, and never with `git status`. Tried in the planning against the tricks of `kanthord-2026-12`. | `git status` hid a change in 13 of 27 tricks there |
| A sandboxed command gets only the environment variables of a list of names. | In `kanthord-2026-12`, 9 of 26 variables changed a run without a word. `run.ts` removes variables by a pattern, and a deny list of `kanthord-2026` let tokens pass. |
| The list of escapes also has: the rename of a folder above a protected path, a hard link to a protected file, the task port of another process, and the removal of a worktree through a link. | `kanthord-2026` closed each one after it was found |
| A Criterion command that cannot start before the work, with the exit code 126 or 127, is a wrong task with its own error code. | It fails before and after the work, so a wrong task looks like bad work |
| A setup command that changes a tracked file fails, with its own error code. | `kanthord-2026` added this after a setup changed the work |
| The sandboxed commands get a home and package caches of their own in the state directory of the worker. The home of the owner is not readable, except the tools that a list names. Tried in the planning. | Both earlier versions found that a writable cache of the owner lets a task change what the builds of the owner use |
| A claim writes the execution first and the state second. A claim that is interrupted between the two leaves an execution that no state names, as `task block` does. | The store has no write over two records |
| Each prepare makes a fresh worktree. No checkout is used again. | The guards for a used checkout were 1,600 lines in `kanthord-2026` |
| A failed command blocks the task. Nothing runs it again to find a flaky test, and nothing counts failures of a setup or waits between them. | The owner decides about a blocked task |
| The state of a worker has one folder for each task, `task/<task id>/`, with its worktree, its temporary folder, its sessions and a folder for each execution with the output of its commands. A task is not below its project, and the output is in no folder `log/`. | The owner ruled that an entity keeps what it makes in its own folder. The id of a task is unique, and a project above it adds 53 characters to every path of a worktree. From `task/` on, the path of an execution is its path in the store. |
| Every worktree has the folder name `worktree`, so git names its own folder for it in the clone `worktree`, `worktree1` and so on. Prepare asks git for that folder, with `git rev-parse --absolute-git-dir` in the worktree, and never builds its name. Tried with 6 worktrees made at the same moment. | The runner built the name from the id of the task, which the new layout ends |
| Every call of git has `gc.auto=0`. | The verified tree is made of objects that no branch names until it is published. `actions/checkout` and GitLab Runner turn the automatic gc off too. |
| KanthorD ends a git that runs too long with `SIGTERM` first, so that git removes its lock files. A lock file that stays makes the fetch fail, and the error names the file for the owner to delete, as the store does with its lock. | One lock file of a killed git made every later fetch fail. CI deletes such a file because one job owns its folder, and our clone is shared. |
| A fetch that fails runs again before prepare gives up. | When a branch moved, 7 of 8 fetches of one clone at the same moment failed, and a second try passes. `execution.md` says "after retries". Buildkite locks its mirror. |
| A story that changes the state of a task, the config or the state directory also changes the scripts of the temporary runner, in the same pull request. | The runner runs every task of this epic and reads the same store. A story that left it behind would stop the next task. |
| Git and the sandbox have no test of their own: a story builds each part together with the step of `task prepare` that uses it, and tests it through that command. The sandbox stories come after prepare for the same reason. | A test in `e2e/` imports no source, a test in `src/git/` may not read a file, and no command ran git or a sandbox before `task prepare` |
| The escape tests give an escape to `task prepare` as a setup command, and read the result in the evidence. The home of the owner is the home of the test. | It is the real command, and a test attacks only a decoy |
| `error.worker.sandbox.unavailable` is tested only in `e2e/sandbox/`, by a command that is started inside a sandbox. `error.worker.git.missing` is tested everywhere, with a `PATH` that has no git. | `seatbelt` starts on macOS outside a sandbox and starts neither inside one nor on Linux, so no test of `e2e/` gets the same answer in all three places |
| KanthorD never passes a credential as an argument of a process. | A sandboxed process reads the arguments of other processes, tried with `sysctl` under `sandbox.sb` |
| The evidence is not redacted, and it keeps 4 KB of each command. The whole output goes to the folder of the execution in the state of the worker. | The list of variables keeps a secret out of a command, and `execution.md` has the size |

## By hand

| Who | What | When |
|---|---|---|
| Owner and assistant | The config file of this machine, `$XDG_CONFIG_HOME/kanthord/config.json`, with its worker, and the record of the repository `kanthorlabs/kanthord` with `repository create`. This machine has neither. The project of this epic is created and run here, with this config. The login of pi for the model of the project, which the claim checks. | Before `task create` |
| Assistant | `used_time` becomes `spent_time` in every `state.json` of a task in the store of the owner. The tasks of this epic were created before the story, and KanthorD keeps no old format. | Right after the story `task-spent-time` is merged |
| Owner and assistant | `worker.sandbox` in the config file of this machine. Before the story `config-sandbox` is merged, the config refuses the key, and after it the config needs it. The place of Node decides what `allow` gets: Node is below the home of the owner today. | Right after the story `config-sandbox` is merged |
| Assistant | The folders `worktree/`, `session/` and `log/` of the state of the worker are removed. The runner used them, and nothing reads them after the story. | Right after the story `skill-workspace` is merged |
| Assistant | `node --run test:sandbox` in the worktree of the task, after reading its escape tests in `change.diff` | In the review of each story that changes `src/sandbox/` or `e2e/sandbox/`, before `task submit` |
| Owner | `node --run test:sandbox` on macOS. No program starts the tests of `e2e/sandbox/`. | At any time |

## Contracts

- `docs/reference/config.md`: `af439df09e68b0a515ea65e2fd934024e5dfd0bd4cc457b177a23a09671d3a4a`
- `docs/reference/entities/execution.md`: `bec0fc7c26ee18e37af0f41861555da29a2d66956db187b744ec011a96e0d602`
- `docs/reference/entities/repository.md`: `720dab4c4f5ae049d0aba30218b9acb614d215bde5345bb648f18a67b06bf582`
- `docs/reference/entities/task.md`: `7837e93a01cc4a29c663d1342e31f7e16658a929eacb7d0e480a6286916a6473`
- `docs/reference/git.md`: `2b276b0cfdfd3081d4f1e64187d70dd6022f2bf31bfd880468073a93387fe00c`
- `docs/reference/sandbox.md`: `27b5fe0e970a98757c428d89000aa1302d8d94b7cbd5bf894e3cd8d29ceb682b`
- `docs/reference/store.md`: `81eb352c33792eb2508be453d8cd336216911178036959c359c2d430f0bdd12c`

## Stories

Not planned yet.
