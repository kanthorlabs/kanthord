# Git

How KanthorD uses git on the machine of a worker: the clone of a [repository](entities/repository.md), the worktree of a [task](entities/task.md), and how a change is seen.

## The clone

A worker has one clone of each repository, in its [state](config.md#directories): `repository/<org>/<name>.git`.

- **It is bare, and it has no local branch.** Each branch of the remote is `refs/remotes/origin/<branch>`. It has no tag.
- **A fetch makes the clone when it is missing.** The steps are the same every time: `git init --bare`, the address of `origin`, and a fetch of every branch. So a fetch that was interrupted is completed by the next one.
- **A fetch removes a branch that the remote no longer has.**
- **A fetch that fails runs again,** up to 3 times in all.

## The worktree

A task has one worktree, `task/<task id>/worktree`.

- **It is at a commit, without a branch.** The [branch of the task](entities/repository.md#template_branch) is made at the remote when the work is published.
- **Each [prepare](entities/task.md#task-prepare) makes it new.** The worktree before it is removed with everything in it, also one whose folder was deleted by hand.
- **Git keeps its own folder for a worktree inside the clone,** and names it itself. KanthorD asks git for that folder and never builds its name.
- **A command of a task reads the git data and cannot write it.** So `git status`, `git diff` and `git log` work in the [sandbox](sandbox.md), and `git add`, `git commit` and `git stash` do not.

## A change

KanthorD sees a change by the hash of a tree: the files of the worktree as git would store them, written with an index that is made new each time. It never reads `git status`.

| Scope | The tree has | Used for |
|---|---|---|
| `tracked` | The files of the commit, as they are now | A [setup](entities/project.md#state.bindings.repository.setup) command must not change one |
| `whole` | These, and every new file that no ignore rule hides | A [verification](entities/task.md#verification) command must not change a file |

A file that an ignore rule hides, such as one in `node_modules/`, is in no tree.

## How git is started

| Rule | Why |
|---|---|
| Git gets `PATH`, `HOME`, `LANG` and `SSH_AUTH_SOCK` of the worker, and no other variable of it | A variable such as `GIT_DIR` changes what git does |
| It never asks: `GIT_TERMINAL_PROMPT=0`, and ssh in batch mode | No person answers |
| A fetch uses the login of the machine: its ssh keys and the credential helper of its git config. Every other call reads no system and no global config. | A setting of the owner, such as an alias or a hook folder, changes local work |
| Only `ssh`, `https` and `file` are allowed as protocols | `ext::` runs a command |
| A name that KanthorD gives to git stands after `--end-of-options` | A name that starts with `-` is read as an option |
| `core.hooksPath=/dev/null` and `core.fsmonitor=false` | A hook or a monitor in the clone would run as the worker, outside the sandbox |
| `gc.auto=0` | The tree of a task is made of objects that no branch names until it is published |
| A git that runs too long is ended with `SIGTERM` first | Git then removes its lock files |

**A lock file that a killed git left** makes every later fetch fail. The [error](entities/execution.md#error) has what git wrote, which names the file. Delete it when no git runs.

## The interface

Prepare uses git through these two interfaces. `Git` is one clone, and `Worktree` is what git does with a worktree of that clone: `git.worktree.add`. They are the whole text of `src/git/git.ts`.

```ts
import { z } from "zod";

export const absent = "absent";
export const fetched = "fetched";
export const treeScopeList = ["tracked", "whole"] as const;

const pathSchema = z.string().startsWith("/");

export const cloneSchema = pathSchema;
export const addressSchema = z.string().min(1);
export const branchSchema = z.string().min(1);
export const commitSchema = z.string().min(40);
export const worktreePathSchema = pathSchema;
export const treeScopeSchema = z.enum(treeScopeList);
export const fetchParamsSchema = z.strictObject({
	timeLimit: z.int().min(1),
});

export type TreeScope = z.infer<typeof treeScopeSchema>;
export type FetchParams = z.infer<typeof fetchParamsSchema>;
export type Unreachable = { output: string };
export type FetchResult = typeof fetched | Unreachable;
export type Commit = { commit: string };
export type CommitSearch = Commit | typeof absent;

export interface Worktree {
	add(path: string, commit: string): Promise<void>;
	writeTree(path: string, scope: TreeScope): Promise<string>;
}

export interface Git {
	readonly worktree: Worktree;
	probe(): Promise<boolean>;
	fetch(address: string, params: FetchParams): Promise<FetchResult>;
	findCommit(branch: string): Promise<CommitSearch>;
}
```

| Name | A value |
|---|---|
| `clone` | `/srv/state/kanthord/homelab/repository/acme/api.git` |
| `address` | `git@github.com:acme/api.git`, the [address](entities/repository.md#address) of the repository |
| `params.timeLimit` | `3540000`: the milliseconds after which the fetch is ended, with all its tries |
| `branch` | `main`, or `feat/account-recovery/password-reset-endpoint` |
| `commit` | `9f2c1e7a5b3d4c6e8f0a1b2c3d4e5f6a7b8c9d0e` |
| `path` | `/srv/state/kanthord/homelab/task/task_01a2a0a9-8db5-7000-8000-000000000002/worktree` |
| `scope` | `"tracked"` or `"whole"`, see [a change](#a-change) |
| A result of `fetch` | `"fetched"`, or `{ output: "ssh: connect to host github.com port 22: Operation timed out" }` with the last 1 KB that git wrote |
| A result of `findCommit` | `{ commit: "9f2c1e7a5b3d4c6e8f0a1b2c3d4e5f6a7b8c9d0e" }`, or `"absent"` |
| A result of `worktree.writeTree` | `4b825dc642cb6eb9a060e54bf8d69288fbee4904`, the hash of the tree |

| Method | Gives | An interrupted call leaves |
|---|---|---|
| `probe` | Whether git starts on this machine | Nothing |
| `fetch` | `"fetched"` when the clone has every branch of the remote as it is now | A part of a clone, which the next fetch completes, and maybe a lock file |
| `findCommit` | The commit of a branch of the remote, as the last fetch found it | Nothing |
| `worktree.add` | Nothing. The worktree is new and at the commit. | A part of a worktree, which the next call removes |
| `worktree.writeTree` | The hash of the tree of a worktree | An index file in the folder that git keeps for the worktree, and objects in the clone |

One function stands beside them: `open(clone: string): Git` gives the git of one clone, with its `worktree`.

- **A method throws** only for what its result does not cover, such as a disk that is full.
- **Only git implements them.** No other system stands behind these interfaces.
- **Two functions ask a remote without a clone,** `reachRepository` and `findBranch` of `src/git/reach.ts`. The commands that store an address or a branch use them.
