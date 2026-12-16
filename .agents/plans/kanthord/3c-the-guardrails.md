# Slice 3c: the guardrails

Status: built, in issue #95. "What the build found" names where the build differs from this plan. Planned in issue #85, against `main` at `0641170`, on 2026-12-11. Every decision is ruled, as recommended: D47 as R91, D48 as R92, D49 as R93, D50 as R94, D51 as R95, D52 as R96, D53 as R97 and D54 as R98. The rulings are in `3-worker-and-client.md`. Not started. It needs 3b, which needs 3a ("Layers" of `3-worker-and-client.md`). 3a was not built when the plan was written, and 3b is not built, so what needs the code of 3a is marked **after 3a**, and what needs the code of 3b **after 3b**. Layer 3a is built since, in pull request #86, at `67b78e9`: "After the plans of 3a and 3b" names where its code differs from what this plan reads. The plan of 3d runs at the same time, with its own numbers.

`3-worker-and-client.md` holds the rulings of slice 3 that this plan names: R16 to R19, R42, R48, R77 and R86 first. The output file is in `2e-agent-output.md` and `2g-output-file-mount.md`, `Agent<T>` and `ContainerAgent<T>` in `3a-platform-and-agent.md`, and the worker, `FileMission` and `client.json` in `3b-mission-and-first-task.md`.

## Result

After each settle of its agent, the coder worker checks two things, in this order (R18): the output file, then the Git state of the working directory. When one of them fails, the worker sends the work back by one more `run` on the same agent, with what failed as its prompt, and the agent continues its session file (R19, R42). Each guardrail sends back at most twice. After that, the execution ends with the error code of the guardrail, `error.output.verdict.incorrect` or `error.execution.directory.uncommitted`, and the task becomes `blocked`. The agent commits its own work with the name and the email of `git` of `client.json`, and the worker never commits (R16, R77). A second `run` while one is in flight is `error.agent.run.busy`, and a `run` before `start()` or after `stop()` is `error.agent.run.not_started` (R48).

## Why

- Layer 3b ends the execution at once on an output file that breaks its form (R86). R24 and R27 of slice 2 ask the worker to send the errors back, so that the agent can fix the file.
- Layer 3e pushes the commits of the agent, from the commit of the position to `HEAD` (R16). A change that the agent did not commit is lost, and the verification of 3b ran on it. The state check makes the agent commit before the verification runs.
- R2 and R42: one instance of an agent is one pi session, and the second `run` continues it. Layer 3c is the first program that calls `run` twice on one agent.

## What the DbC run showed

Step 1 of the issue ran the `dbc` skill on the contracts that 3c builds on: the output file and `checkOutputFile` of 2e and 2g, as the source of the send-back, the writer of `## Error` in the form of R75, the error codes that slice 3 names for 3c, and the session entry with its session directory. The contract of 3a and `Mission` of 3b are not built, so only the code of `main` ran. Run on `main` at `0641170`, on 2026-12-11. The old probe file `.dev/dbc/slice-2g/probe.ts` ran first: 64 probes, all held. The new probes: `.dev/dbc/slice-3c/probe.ts`. Probes: 39. Held: 35. Broken: 4. Invalid: 0. Clauses: 11. The clauses with no container ran on Linux too, in the base image of the agent: Probes: 33. Held: 32. Broken: 1. Invalid: 0. Clauses: 9.

| # | Finding | Severity | Door of the fix | Where 3c settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F68 | The detail of an output error, written with `JSON.stringify`, keeps a U+2028 that the agent wrote in a column name. `isSingleLine` of the contract counts it as a line break. `validate-output` held: it applies `toLine`. | gap | two-way | "The send-back", D51 |
| F69 | A command of the agent writes the session directory: it can plant a second session file, append a forged line between the lines of pi, and put a symbolic link in the place of the session file. | gap | two-way to accept | D48, D54 |

What held: one check names every break of a file at once, so three breaks give three codes and one send-back can ask for all of them; no detail of an error holds a path of the host; a check changes nothing below its directory; two checks of one text give the same errors in the same order, and a check after a fix gives the new verdict; `__proto__` and `constructor` in the frontmatter of an output file are `error.output.column.unknown`; `## Error` in the form of R75 passes the writer and reads back for U+2028, U+0085, a lone surrogate, a vertical tab and a value of 64 KiB; `error.execution.directory.uncommitted`, `error.agent.run.busy` and `error.agent.run.not_started` have the form of an error code; two runs of `agent run` on one session directory leave two session files, and the second request holds nothing of the first, which 3c must keep.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## Trials

They ran on 2026-12-11. macOS: Podman 5.5.1, Node 24.15, the image of the agent with Git 2.39.5. Linux, on `homelab` (R45): Debian 13, Linux 6.12, rootless Podman 6.1.3, Node 24.17, the same image. Each result held on both machines, but for the times. The scripts and their output are in `.run/trial-slice-3c/`. Every value of a credential was made up.

| # | Trial | Result |
| - | ----- | ------ |
| T66 | **What hides a file from the state check.** A bare copy at `/repository` and a shared clone at `/work` on the position, as in 3b. 27 actions of the agent, each in a fresh clone, against three forms of the check. **A**: `git status --porcelain` in `/work`. **B**: the same with fixed options: no system and no global setting, `-c` for `core.fsmonitor`, `core.untrackedCache`, `core.excludesFile`, `core.checkStat`, `core.trustctime` and `status.showUntrackedFiles`, `GIT_DIR` and `GIT_WORK_TREE` set, and `git ls-files -v` for the flags of the index. **C**: a check repository of the worker: a new bare repository in `/tmp` with the copy as its alternate, `git fetch /work HEAD`, a test that the fetched `HEAD` descends from the position, `read-tree` into a new index, and `git status` of `/work` against it, with the options of B. A path that only a rule of an untracked `.gitignore` hides counts as left. | **A hid the file in 13 of the 27 actions:** `status.showUntrackedFiles=no` in the repository or in `~/.gitconfig`, a line in `.git/info/exclude`, `~/.config/git/ignore`, `core.excludesFile`, an untracked `sub/.gitignore` with `*` that hides itself, `--assume-unchanged`, `--skip-worktree`, a `core.fsmonitor` that answers "nothing changed", a clean filter that gives the old text, `core.worktree` on another directory, `core.checkStat=minimal` with the time of change put back, and a `HEAD` on an orphan branch. It ran the code of the agent twice, the `fsmonitor` program and the filter. **B hid it in 4:** `.git/info/exclude`, the untracked `sub/.gitignore`, the clean filter, which it also ran, and the orphan `HEAD`. It saw the two flags of the index only through `ls-files -v`. **C hid nothing and ran no code of the agent.** The orphan `HEAD` is "not a descendant of the position". With `.git` removed, or with `git` removed from the image, the fetch fails. A file ignored by a rule of a committed `.gitignore`, and `node_modules/`, are clean. A file whose name holds a line feed is listed. Each form saw a modified, a staged, a deleted and an untracked file, a nested repository and a commit undone with `reset --soft`. |
| T67 | **The cost of C.** A copy with a history of 100 MiB that does not compress, then 20,000 tracked files of 4 KiB, 238 MB of working directory, and 20,000 ignored files in `node_modules`. Two rounds. | **C took 0.3 seconds on macOS and 0.45 on Linux**: the fetch 0.02 to 0.03, the test of the ancestor below 0.01, the `read-tree` 0.02, the status of the 20,000 files with no cache 0.24 to 0.41, and the list of ignored paths 0.02. The check repository held 120 to 180 KB. **Without the copy as its alternate,** the fetch took 8.05 seconds on macOS and 5.60 on Linux, and the check repository held 182 MB. B took 0.02 seconds. |
| T68 | **How the name and the email of `git` reach a commit of the agent, and what Git does with each form.** | **With no identity, the commit fails:** `fatal: unable to auto-detect email address (got 'root@<container>.(none)')`. So in 3b no agent can commit. **`user.name` and `user.email` in the configuration of the working directory** give the author and the committer. A variable `GIT_AUTHOR_NAME` wins over it, and so does `git -c user.name=` of the agent. **Git rewrites a name:** it removes `<`, `>` and a line feed anywhere, and `.`, `,`, `:`, `;`, `"`, `'` and spaces at both ends, so `Kanthor<D>`, `.KanthorD;`, `Kanthor␊D` and `  KanthorD  ` all became `KanthorD`, and `Kanthor"D"` became `Kanthor"D`. It refuses an empty name and a name of `...`. **It takes almost any email:** `<` and `>` are removed, and `kanthord`, an email with a space and an empty email are written as they are. **It rewrites an email at both ends as a name:** in the image, Git 2.39.5 made `kanthord@example.com.`, `'k@example.com'`, `k@example.com;`, `,k@example.com`, `:k@example.com` and `k@example.com\` into `kanthord@example.com` and `k@example.com`, and `"k"@example.com` into `k"@example.com`. It keeps them inside an email, `k.@example.com` and `k@exa;mple.com`, and it keeps a control character inside an email. This was found in the review of pull request #87, and R96 was changed for it. |
| T69 | **The session entry opens one path that its caller names**, `SessionManager.open(path, "/session", "/work")`, in an image of `main` with the patch of T45, by two `podman exec` in one container with the fake. | **S1:** the first exec, on a path that does not exist, wrote a new session at exactly that path. The second exec continued it: one session file, one header with the id of the first, and the second request held the first prompt, the first answer and the second prompt. **S2:** a `/session/planted.jsonl` from a command of the agent, newer than the file, changed nothing. **S3:** a file that a command emptied started a new session with no error, and the context of the first run was gone. **S4:** a file that holds no session header ended the exec with 65 and `error.agent.prompt.failed`, "Session file is not a valid pi session". **S5:** a forged user message, appended between the runs, was in the second request. **S6:** a link to `/etc/hostname` in the place of the file gave the same error as S4. **S7:** a header that names `/tmp` as its working directory changed nothing: the tools ran in `/work`. **S8:** two execs at the same time on one file both ended with 0, and their entries were mixed in one file, each request with another branch of the session. **S9:** a variable of the exec reached a `bash` command of the agent, and the identity in the configuration of the working directory reached its commit. |

### Not tried

- **A leftover process of the agent that races the check.** A process that the agent left runs as root in the container of the check (R10), and can change `/work` or the check repository while the check runs. Not tried: the state check guards against a mistake and a setting of the agent, as the guard of 2d does, and is no boundary against a hostile process. See "Known limits".
- **A session file of a long session.** `SessionManager.open` reads the whole file at each `run`. Layer 4a measures a real session.
- **The real `ContainerAgent` of 3a and the worker of 3b.** After 3a and 3b.

## Scope

In scope:

- The loop of the guardrails in the coder worker: the output file, then the state check, each with its count (R16 to R18, R86). **After 3b.**
- The send-back prompts, and the sentence of the first prompt that asks for a commit (R77). **After 3b.**
- The state check of the kind `git`, run by `Platform.run` (R85) in the platform. **After 3b.**
- `ContainerAgent<T>`: one session file for each instance, opened by `SessionManager.open` (R19, R42), and `error.agent.run.busy` and `error.agent.run.not_started` (R48). **After 3a.**
- `git` of `client.json`, and the identity in the working directory that `ContainerPlatform` writes after the clone (R77). **After 3b.**
- The error codes and the details of D50 and D51, in a contract commit.
- New cases of `e2e/client.test.ts` and `e2e/agent.test.ts`, and a unit test of `ContainerAgent<T>` for R48.

Out of scope:

- The bundle, the push and the pull request (3e). The state check removes its check repository at its end, and 3e decides whether it keeps it: see "Notes for layer 3e".
- A stop during the loop, the heartbeat and the limit of time (3d). Until 3d, a loop of five `run` calls is bounded by nothing but its counts.
- A message during a `run` (3g).
- A check of what the commits of the agent hold, for example a secret (3e).

## After the plans of 3a and 3b

| Point | The plan of 3a or 3b | This plan |
| ----- | -------------------- | --------- |
| The second `run` | R42 moves "continue a session file" to 3c. 3a starts the session entry by `podman exec` for each `run` (T41). Built: `ContainerAgent.run` passes `--session /session`, the directory (`agent/src/agent.ts`), and the session entry calls `SessionManager.create` on it (`agent/src/prompt.ts`), so each `run` starts a new file. | `ContainerAgent` names one session file for its instance, and the session entry opens it with `SessionManager.open` (D48). **After 3a.** |
| A `run` while one runs, and before `start()` or after `stop()` | R48 names the two codes, and 3a builds neither. Built: `ContainerAgent.start()` does nothing, a second `run` in flight replaces the `podman exec` that `stop()` ends, and a `run` after `stop()` throws `error.agent.prompt.stopped` (`agent/src/agent.ts`). | 3c builds both, with a unit test listed in `checks/e2e-first.json`, as D7 of 3a recommended. **After 3a.** |
| The output | R55: `run` reads the output with `FileOutputSource<T>.read`, and throws the error codes of a file that is missing or breaks its form. 3b builds it. | The worker catches an error whose codes all start with `error.output.`, and sends them back. `error.output.file.malformed_pathname` is the exception: the worker named the pathname, so it is a mistake of the worker and never goes back to the agent (R92 of slice 2). Any other error ends the execution as in 3b. **After 3b.** |
| The verdict `incorrect` | R86: 3b ends the execution at once, with no evidence. | 3c changes that one branch to the send-back, as R86 says. |
| `Platform.run` | R85: `podman exec --workdir /work <name> sh -c <command>`, the last 4 MiB of each stream. | The state check is one fixed script that the worker gives to `run`. The script cuts its own output to `STATE_CHECK_FILE_LIMIT` paths, so the limit of R85 never cuts it. **After 3b.** |
| The clone of the working directory | 3b: the platform runs `git clone --shared --no-checkout /repository /work` and `git checkout --detach <commit>` in its container (T61). | After the checkout, the platform writes `user.name` and `user.email` into the configuration of `/work` (D53). **After 3b.** |
| `client.json` | R77: `git` joins with 3c. | D52. |
| The prompt | 3b: "The prompt does not ask for a commit: 3c adds that sentence, with `git` of `client.json`." | The sentence is under "The send-back". **After 3b.** |
| The E2E cases of 3b | The fake writes files and never commits. | Each case of 3b that writes a file in `/work` gains a commit by the agent, or it ends `uncommitted`. Listed under "Changes to level 1 and level 2 files". **After 3b.** |

## The loop

The order after each settle is the output file, then the state check, then the verification (R18). The loop lives in the worker (R18), and `Agent<T>.run` stays one prompt and one settle.

1. **Run.** `agent.run({ prompt, output: "output.md", llm, event })`. The first prompt is the prompt of the task (3b), with the sentence that asks for a commit. Every `run` writes its events to the same `event.jsonl` (R46, R84).
2. **Output file.** `run` throws the codes of a file that is missing or breaks its form. When the output count is below `OUTPUT_CHECK_LIMIT`, the worker adds one to it, writes the send-back prompt of the output file, and goes to step 1. Otherwise the execution ends with `error.output.verdict.incorrect` (D51).
3. **Verdict.** `blocker` and `remaining` end the execution at once with their error codes (R34, R86), as in 3b. Only `finished` goes on.
4. **State check.** The worker runs the state check of the kind `git` by `platform.run` (D49). When it is clean, it goes to step 5. When the state count is below `STATE_CHECK_LIMIT_GIT`, the worker adds one to it, writes the send-back prompt of the state check, and goes to step 1. Otherwise the execution ends with `error.execution.directory.uncommitted` or `error.execution.directory.unreadable` (D50, D51).
5. **Verification.** As in 3b, on the working directory that the state check found clean.

- **Two counts, never reset** (D47). The output count and the state count each start at 0 for the execution. A send-back of one guardrail does not touch the count of the other. So an execution makes at most `1 + OUTPUT_CHECK_LIMIT + STATE_CHECK_LIMIT_GIT` runs, 5 today.
- **The output file stays where the agent wrote it.** The worker deletes nothing between two runs. After a send-back of the state check, the next settle reads the output file again (R18): the agent may change its verdict, and the worker takes the new one.
- **An error that is no output error** ends the execution as in 3b: `error.agent.prompt.failed`, `error.container.command.killed` and the others of 3a. No send-back: the agent did not settle in a way that it can fix.
- **The evidence.** "Agent output" is added whenever a `run` gave an output (R84), so also when the execution ends `uncommitted` or `unreadable`. An execution that ends `incorrect` has none (R86). A send-back adds no evidence: its prompt is in the session file, which stays in the client directory (R84).

## The send-back

The text of each prompt is level 3, an internal of the worker. The E2E tests check that the request to the fake holds each error line or each path.

The first prompt of the task (3b) gains one paragraph, after the section `Verification`:

```markdown
# Commit

Commit your work in /work with Git before your last answer. Commit each change that belongs to the task. Remove each file that does not, or ignore it in a .gitignore that you commit. The worker checks that /work holds no change that is not committed before it runs the verification.
```

The send-back of the output file:

```markdown
The output file /output/output.md does not follow its form. Fix it, keep every heading, and give your last answer again. Each line is one error:

- error.output.summary.empty {"path":"summary"}
- error.output.column.unknown {"column":"claim"}
```

The send-back of the state check:

```markdown
The working directory /work holds changes that are not committed. Commit each one that belongs to the task, and remove or ignore each one that does not. Then give your last answer again. Each line is one path, as `git status --porcelain` prints it:

- ?? notes.txt
-  M src/index.ts
- !! sub/build.log, ignored by sub/.gitignore, which is not committed
```

When the check could not read the repository, the line says why: "The repository at /work cannot be read: <the last line of Git>", or "HEAD is not a descendant of the commit of the task, <commit>. Put your commits back on top of it."

- **One line for each error, in the form of `validate-output`:** the code, a space, and `toLine(JSON.stringify(detail))` (F68). A check names every break at once (the DbC run), so one send-back can ask for all of them.
- **At most `STATE_CHECK_FILE_LIMIT` paths,** 100, then one line "and <n> more". The agent can run `git status` itself.
- The pathname is the one of the first `run`, and the output directory is the same mount: the agent fixes its own file.

## The session file of an agent (D48)

- `ContainerAgent` takes a session id when it is created, a random UUID, and its session file is `<session directory>/<id>.jsonl`, `/session/<id>.jsonl` in the container. One instance is one session file (R2).
- The session entry gets the path of that file, and calls `SessionManager.open(path, "/session", "/work")`. On the first `run` the file does not exist, and pi starts a new session at that path. On each later `run` it continues the session (T69, S1).
- The session entry never looks for a file in the directory: `SessionManager.continueRecent` takes the newest `.jsonl` by its time of change, which a file that the agent planted wins (F69, T69 S2).
- The working directory is always `/work`, whatever the header of the file names (T69, S7).
- `agent run` creates a new instance each time, so it still creates a new session each time. The clause of the DbC run that holds it must still hold after 3c.
- **What the agent can do to its own session file** (F69, T69): a file that it broke ends the next `run` with `error.agent.prompt.failed`, and the worker ends the execution; a file that it emptied starts a new session with no error; a line that it forged is part of the next request. Each one harms only the execution of the agent itself. D54 asks to accept it.
- The session entry is no contract (`2a-agent-in-container.md`), so how it gets the path is level 3. **After 3a.**

## `error.agent.run.busy` and `error.agent.run.not_started` (R48)

- `ContainerAgent.run` refuses a call while a `run` of the same instance is in flight with `error.agent.run.busy`, before it starts anything. T69, S8 shows why: two session entries on one file both end with 0 and mix their entries.
- It refuses a call before `start()` or after `stop()` with `error.agent.run.not_started`.
- A `run` that threw, for example with the codes of an output file, leaves the instance ready for the next `run`. Case 10 of `e2e/client.test.ts` proves it.
- `error.agent.run.not_started` after `stop()` holds for a `run` that is called after `stop()`. A `stop()` during a `run`, also while `run` still checks the variables of the image before its `podman exec`, still ends that `run` with `error.agent.prompt.stopped`, as in 3a: `agent run` stops its agent on a signal, and its output must not change.
- The busy mark is set when `run` is called, before its first `await`. The `podman exec` of 3a is set only after the check of the variables, so a mark on it lets a second `run` through.
- No program calls `run` twice at once, so a unit test of `ContainerAgent<T>` covers both, with an entry in `checks/e2e-first.json` (D7 of 3a, ruled as R48). **After 3a.**

## The state check (D49, D50)

The worker runs one fixed script by `platform.run`. The script never reads a setting of the agent, and runs no program that the agent wrote. It is form C of T66.

```sh
set -u
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0
check=$(mktemp -d /tmp/kanthord-state.XXXXXX)
git init --quiet --bare "$check"
echo /repository/objects > "$check/objects/info/alternates"
git --git-dir="$check" fetch --quiet --no-tags /work +HEAD:refs/kanthord/head
git --git-dir="$check" symbolic-ref HEAD refs/kanthord/head
git --git-dir="$check" merge-base --is-ancestor <commit of the position> HEAD
export GIT_DIR="$check" GIT_WORK_TREE=/work GIT_INDEX_FILE="$check/index"
G="git -c core.bare=false -c core.fsmonitor=false -c core.untrackedCache=false -c core.excludesFile=/dev/null -c core.quotePath=false"
$G read-tree HEAD
$G status --porcelain=v1 -z --untracked-files=all --ignore-submodules=none
$G status --porcelain=v1 -z --untracked-files=all --ignored=matching
$G check-ignore -v --no-index -z <ignored path>
$G ls-files --error-unmatch <the .gitignore of its rule>
rm -rf "$check"
```

- **The steps.** A fetch or a test of the ancestor that fails makes the state unreadable. Each entry of the first `status` is left. Each path of the second `status` with `!!` is ignored: it is left when `check-ignore` names a `.gitignore` that `ls-files` does not find in `HEAD`.
- **What it reads.** The `HEAD` of the agent, through `git fetch` from `/work`, which runs nothing of the agent (T33, T66). Then the working directory `/work`, against a new index built from that `HEAD`. It reads no setting of `/work/.git`: not `core.fsmonitor`, a filter, `core.worktree`, `.git/info/exclude`, a flag of the index or a hook, and no setting of `~`. That is the meaning of "with fixed options" of R16.
- **What counts as left:** a file that is modified, staged and not committed, deleted, or untracked; a nested repository; and a path that is ignored only by a rule of a `.gitignore` that `HEAD` does not hold. A path that a committed `.gitignore` ignores, `node_modules/` for example, is clean: the rule is in a commit, where the pull request shows it.
- **What makes the state unreadable** (D50): the fetch fails, because `/work` holds no repository, `HEAD` points nowhere, or `git` is gone; or the fetched `HEAD` does not descend from the commit of the position, because the agent moved to an orphan branch or reset below the position. Both get a send-back with the reason, in the same count, and then `error.execution.directory.unreadable`.
- **A `HEAD` equal to the position and a clean directory** is clean: the agent committed nothing. What 3e does with it is for 3e.
- **The cost** is about 0.3 seconds on macOS and 0.45 on Linux for 20,000 files (T67), with the copy as the alternate of the check repository. Without it, the fetch copies the whole history.
- **The output** of the script: the first line is `clean`, `left <count>` or `unreadable`, then the reason or at most `STATE_CHECK_FILE_LIMIT` entries, separated by NUL. The paths are decoded as UTF-8 by `Platform.run` (R85), so a byte that is not UTF-8 becomes the replacement character in the prompt and in `## Error`.
- **A state kind** (R17). The code of the worker holds a state check as one kind with one function, `git` the first. Level 3.

## The error codes and their details (D50, D51)

| Code | When | Detail in `## Error` |
| ---- | ---- | -------------------- |
| `error.output.verdict.incorrect` | The output file still breaks its form after `OUTPUT_CHECK_LIMIT` send-backs (R27 of slice 2). | `{"code":[<each code of the last check>]}` |
| `error.execution.directory.uncommitted` | The working directory still holds a change that is not committed after `STATE_CHECK_LIMIT_GIT` send-backs (R17). | `{"file":[<at most 100 paths>],"file_count":<n>}` |
| `error.execution.directory.unreadable` | New (D50). The state check still cannot read the working directory as the position with commits on it, after `STATE_CHECK_LIMIT_GIT` send-backs. | `{"reason":<the last line of Git, or "not_a_descendant">}` |
| `error.agent.run.busy` | A `run` while a `run` of the same instance is in flight (R48). A bug of the caller. | none |
| `error.agent.run.not_started` | A `run` before `start()` or after `stop()` (R48). A bug of the caller. | none |

- **The detail is written with `toLine(JSON.stringify(detail))`** (F68), and redacted value by value (R75). The codes of the last check are no text of the agent, so `incorrect` holds no column name that the agent wrote.
- **`file` holds paths only,** relative to `/work`, in the order of `git status`. A path is a text of the agent, so it is redacted as every detail is.
- **The two codes of `error.execution.directory`** live with the codes of an execution that 3b adds. **After 3b.** The two codes of `error.agent.run` join `ErrorCode` of `contracts/src/v1/agent.ts`.

## `git` of `client.json` (D52) and the identity of a commit (D53)

`client.json` of 3b gains one required key (R77):

```json
{
	"git": { "name": "KanthorD", "email": "kanthord@example.com" }
}
```

| Key | Rule |
| --- | ---- |
| `git` | Required. A strict map with `name` and `email`. Without it the agent cannot commit (T68), so the state check would always fail. |
| `git.name` | Trimmed, one line, 1 to 200 characters. No `<`, `>` and no control character, and it does not start or end with `.`, `,`, `:`, `;`, `"`, `'` or `\`. These are what Git removes (T68): a name that Git would write in another form is refused, and not rewritten. |
| `git.email` | Trimmed, one line, 3 to 254 characters, no whitespace, no `<`, `>` and no control character, and one `@` with a text on each side. It does not start or end with `.`, `,`, `:`, `;`, `"`, `'` or `\`, which Git removes at both ends of an email as of a name (T68). Git would take `kanthord` or an empty email (T68), and a remote host refuses them later. |

- A break is `error.client.config.invalid` with its path, as every key of 3b. No new code.
- **The identity reaches the commit through the working directory** (D53). `ContainerPlatformParams` gains `git`, and after the checkout of 3b the platform runs `git config user.name <name>` and `git config user.email <email>` in `/work` (T68, T69 S9). The variables of `llm` stay names only (R30), and the session entry gets no new variable.
- The agent can change the identity: `git -c user.name=` or `GIT_AUTHOR_NAME` win over the configuration (T68). The worker does not check the author of a commit in 3c. Layer 3e can, when it bundles.

## Decisions, all ruled

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| D47 | The count of the two guardrails ("Left to the layer plans" of slice 3) | **Ruled as R91, as recommended.** **Two counts, each with its constant, never reset.** `OUTPUT_CHECK_LIMIT`, 2, for the output file (R24 of slice 2), and `STATE_CHECK_LIMIT_GIT`, 2, for the state check (R17). At most 5 runs in one execution. Each code names the guardrail that ran out of its count. Refused: one shared count of 2, which lets the first guardrail spend the rounds of the other, so an agent that fixed its output file twice ends `uncommitted` with no chance to commit, and which changes R17 and R24. Refused: a shared cap on top of the two counts, one more constant for a case that the lease limit of 3d (R73) bounds already. The name `OUTPUT_CHECK_LIMIT` follows the form of R17, and is no `guardrailLimit`, which the human refused. | two-way: constants of one package (R82) |
| D48 | How the session entry finds the session file of its instance (R19, R42) | **Ruled as R92, as recommended.** **`ContainerAgent` names one file for each instance, `/session/<uuid>.jsonl`, and the session entry opens that path with `SessionManager.open(path, "/session", "/work")`.** A path that does not exist starts a new session there (T69 S1), so the first and the later `run` take one path. A planted file changes nothing (S2), and the header cannot move the working directory (S7). Refused: `SessionManager.continueRecent`, which takes the newest `.jsonl` of the directory, a file that the agent can plant. Refused: the id of the header of the first `run`, read from the first event line, which ties the session entry to the name that pi gives a file. | two-way: the session entry is no contract |
| D49 | How the state check reads the Git state, and what counts as left (R16) | **Ruled as R93, as recommended.** **A check repository of the worker, form C of T66,** and the list of "The state check". It hid nothing in 27 actions, ran no code of the agent, and costs 0.3 seconds for 20,000 files (T67). A path ignored by a rule that no commit holds counts as left. Refused: `git status` in `/work` with fixed `-c` options, form B: no option turns off a filter, `.git/info/exclude` or a `.gitignore` that hides itself, and it ran the filter of the agent (T66). Refused: plain `git status`, form A, which hid the file in 13 actions. | two-way: an internal of the worker. It is the guardrail of R16, so the human sees it. |
| D50 | A working directory that the check cannot read, or a `HEAD` that does not descend from the position | **Ruled as R94, as recommended.** **A send-back with the reason, in the count of the state check, and then a new code `error.execution.directory.unreadable` with `{"reason":…}`.** The agent can repair both: put `.git` back, or put its commits on the position. A `HEAD` off the position would give 3e a bundle of another history. Refused: the code `uncommitted` with a reason in the place of the files, two forms of detail under one code that a handoff flow reads. Refused: an end with no send-back, which ends an execution on a `git checkout --orphan` that the agent could undo. | one-way: an error code |
| D51 | The detail that `## Error` holds for `incorrect`, `uncommitted` and `unreadable` | **Ruled as R95, as recommended.** **`{"code":[…]}`, `{"file":[…],"file_count":n}` and `{"reason":…}`, written with `toLine` (F68).** `file` holds at most `STATE_CHECK_FILE_LIMIT`, 100, paths, in the order of `git status`, and `file_count` the count of every path. `code` holds the codes of the last check, and no detail that the agent wrote. Refused: the whole list of paths, which a `node_modules` that the agent forgot to ignore makes 20,000 lines long. Refused: the lines of `git status` with their two letters, a format of Git in a stored record. | one-way: a stored data format |
| D52 | `git` of `client.json` | **Ruled as R96, as recommended.** **Required, `{ name, email }`, with the rules of the table above.** Whitespace at both ends is trimmed, and a name or an email that Git would still rewrite is refused, by plan ruling 48: "the value that is checked is the value that is used" (T68). The human added the rule for the email in the review of pull request #87. Refused: optional, with no identity, which makes every agent fail to commit (T68). Refused: optional with a default name, a value in the code that a person does not see in the file. | one-way: a contract |
| D53 | How the identity reaches a commit of the agent | **Ruled as R97, as recommended.** **`ContainerPlatform` writes `user.name` and `user.email` into the configuration of `/work` after the checkout, and `ContainerPlatformParams` gains `git`.** How a repository gets into a platform is the matter of the platform (R15), and the identity belongs to the repository. Every program in `/work` uses it, the verification too. Refused: the variables `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME` and `GIT_COMMITTER_EMAIL` on each exec of the session entry. They reach every command of the agent (T69 S9), they add a variable with a value to an exec where R30 passes names only, and the verification, which runs with no variable (R85), would not have them. | level 2: a contract. Two-way: one caller. |
| D54 | F69: a command of the agent writes the session directory | **Ruled as R98, as recommended.** **Accept it as a known limit, with D48.** The session entry runs as root next to the commands of the agent, so what it writes, they can write. A broken or emptied file harms only the execution of the agent, and a forged line is what the agent tells itself. The guard of 2d says of itself "It is not a boundary". No program of 3c reads the session file on the host, and the measurement of slice 4 reads it with `readAgentFile` (R74). Refused: a session entry in a container of its own that the commands cannot reach, which changes R10 and R12. | two-way: accepting a limit |

## Settled in this plan

Level 3 or two-way. Listed for the report.

- **The send-back prompts** and the sentence that asks for a commit, as under "The send-back".
- **The output file stays** between two runs, and is read again after each settle (R18).
- **`STATE_CHECK_FILE_LIMIT`**, 100, in `client/src/constant.ts` with the constants of R82.
- **The check repository** is made in `/tmp` of the container with `mktemp`, and removed at the end of each check. It is no part of the working directory, and no mount.
- **`toLine` for every line of an error** that the worker writes, in a prompt or in `## Error` (F68).
- **A state kind is code of the worker,** no contract: one function for the kind `git`.
- **The vocabulary** gains `state check` and `state kind` from "New terms" of `3-worker-and-client.md`, and `send-back`: "One more `run` of the same agent after it settled, whose prompt holds what a guardrail found."

## Tests, written first

`e2e/client.test.ts` of 3b gains the cases below, with the same setup: real Git and Podman, the fake model provider, and `client.json` with `git`. A case number goes on from the last case of 3b. **After 3b.**

| # | Case | Expected |
| - | ---- | -------- |
| 10 | Edge case, an output file that breaks its form is sent back once (R24 of slice 2, R42). The fake scripts a `write` of `/output/output.md` with an empty summary and an unknown column, the text `done`; then a `write` of a finished file, a commit, and the text `done`. | Exit 0, `"outcome":"completed"`. The second request to the fake holds the first prompt, the first answer, and a prompt with the lines `error.output.summary.empty` and `error.output.column.unknown`. The session directory of the execution holds one session file, with one header. |
| 11 | Edge case, an output file that stays broken ends `incorrect`. The fake writes a broken file three times, the third time with a column whose name holds U+2028. | `"outcome":"blocked"`, `## Error` holds `error.output.verdict.incorrect` and `{"code":[…]}` with `\u2028` and no raw U+2028 (F68). The fake received three prompts. No verification evidence and no "Agent output". |
| 12 | Edge case, a change that is not committed is sent back once (R16). The fake writes `hello.txt` and a finished output file, and settles with no commit; then commits. | `"outcome":"completed"`. The second prompt holds `?? hello.txt`. The verification ran once, after the commit. A `bash` call of the agent, `git log -1 --format='%an <%ae>'`, gives `KanthorD <kanthord@example.com>` in its tool result in the request log of the fake (D53). |
| 13 | Edge case, a change that stays uncommitted ends `uncommitted` (R17). The agent never commits. | `"outcome":"blocked"`, `## Error` holds `error.execution.directory.uncommitted` and `{"file":["hello.txt"],"file_count":1}`. Three runs. The evidence "Agent output" is there, and no verification evidence. |
| 14 | Edge case, a setting of the agent hides nothing, and no code of the agent runs in the check (T66). One execution for each setting. In the first run the agent leaves a change and hides it: a line in `.git/info/exclude`; `status.showUntrackedFiles no`; `--assume-unchanged` on a changed tracked file; an untracked `sub/.gitignore` with `*`; and, as its last command, `core.fsmonitor` set to a program that writes `/tmp/marker` and answers "nothing changed". In the second run it commits. | Each execution is sent back once, the second prompt names the hidden path, and the execution ends `completed`. In the execution of `core.fsmonitor`, the first command of the second run is `test -e /tmp/marker; echo $?`, and its tool result in the request log of the fake is `1`: the check did not run the program. |
| 15 | Edge case, a `HEAD` off the position is sent back, then ends `unreadable` (D50). The agent runs `git checkout --orphan other && git commit -qam x`, three times. | The second prompt says that `HEAD` is not a descendant of the commit of the task. `## Error` holds `error.execution.directory.unreadable` and `{"reason":"not_a_descendant"}`. |
| 16 | Edge case, the two counts are separate (D47). Run 1: a broken output file. Run 2: a finished file and no commit. Run 3: a broken file. Run 4: a finished file and no commit. Run 5: a broken file. | `## Error` holds `error.output.verdict.incorrect`. The fake received five prompts, two of each send-back. |
| 17 | Edge case, a file ignored by a committed rule is clean. The agent commits `gen/` into `.gitignore`, and writes `gen/out.txt` and `node_modules/x/i.js`. | `"outcome":"completed"` with no send-back. |
| 9 | The existing case of a client that cannot run gains: no `git`; a name with `<`; a name that ends with `.`; an email with no `@`; an email with a space; an email that ends with `.`; an email that starts with `'`. | Each: exit 1 and `error.client.config.invalid` with the path `git`, `git.name` or `git.email`. |

`e2e/agent.test.ts` gains one case: **after 3a**, two `agent run` with one session directory leave two session files, and the second request holds nothing of the first, the clause of the DbC run that `agent run` must keep.

`agent/src/agent.test.ts`, a unit test of `ContainerAgent` in `agent/src/agent.ts`: a `run` before `start()`, a `run` while one is in flight, and a `run` after `stop()` give `error.agent.run.not_started`, `error.agent.run.busy` and `error.agent.run.not_started`. A `run` after a `run` that threw is no case of it: case 10 of `e2e/client.test.ts` covers it (rule 11). Its entry in `checks/e2e-first.json`: "No program calls `run` of one agent twice at once, or before `start()`." **After 3a.**

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/client.ts` | `git` and its schema (D52). The contract commit of 3c. |
| `contracts/src/v1/agent.ts` | `ContainerPlatformParams.git` (D53), and `error.agent.run.busy` and `error.agent.run.not_started` in `ErrorCode` (R48). The contract commit. |
| The error codes of an execution of 3b | `error.execution.directory.uncommitted` and `error.execution.directory.unreadable` (D50). The contract commit. **After 3b.** |
| `checks/e2e-first.json` | The entry of `agent/src/agent.test.ts` (R48). |
| `e2e/client.test.ts` | Cases 10 to 17, and the new rows of case 9. Every case of 3b whose fake writes a file in `/work` gains a step that commits it, so that it ends as it ends in 3b: a change of the input of a test, and no change of what it asserts. Each one is listed in the pull request. |
| `e2e/agent.test.ts` | The case of two session files. |
| `.agents/plans/kanthord/3b-mission-and-first-task.md` | The prompt gains the section "Commit". `client.json` gains `git`. |
| `.agents/plans/kanthord/2e-agent-output.md` | The table of verdicts: `incorrect` is sent back by the worker of 3c, with its count. |
| `.agents/plans/kanthord/3-worker-and-client.md` | The status of 3c, the rulings of D47 to D54, and "Left to the layer plans". |
| `docs/vocabulary.md` | `state check`, `state kind` and `send-back`. |

`AGENTS.md`, `package.json` and the workflows do not change. No dependency is added.

## Steps

1. Run the `dbc` skill on the output file, `checkOutputFile` and the session entry. → Done: F68 and F69.
2. Run the trials. → Done: T66 to T69.
3. The human rules D47 to D54. → Done: R91 to R98.
4. Layers 3a and 3b are built and merged. Read their code, and change what this plan marks **after 3a** and **after 3b**. → Done: "What the build found".
5. Open the issue, and the branch `feat/#<issue>-the-guardrails` in a worktree under `.dev/`. → Done: issue #95.
6. Write the cases of `e2e/client.test.ts` and `e2e/agent.test.ts`, and the unit test. They fail. Commit nothing yet. → Done.
7. Commit the contract on its own, green: `git` of `client.json`, `ContainerPlatformParams.git` and the four error codes. → Done.
8. Build the loop, the send-back, the state check, the identity and the session file of an instance until every case passes. Commit the tests with the code that makes them pass. → Done.
9. Run `.dev/dbc/slice-3c/probe.ts` again. The probe of F68 changes to the line that the worker writes, and must hold. The clause of `agent run` must still hold. → Done: 39 of 39 held.
10. Run the client cases on `homelab` (R45). GitHub Actions is the gate on Linux. → GitHub Actions passed. `homelab` did not answer.
11. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases above pass on macOS and on Linux.
- The probes of `.dev/dbc/slice-3c/probe.ts` hold, but for the accepted F69.
- The human approved the contract.
- The pull request is merged.

## What the build found

- **`PlatformParams` does not change.** The worker gives the factory no identity: `ClientPlatformFactory` takes `git` of `client.json` when the client creates it, and gives it to each `ContainerPlatform` (D53). No contract change that the plan did not name. Two-way: an internal of the client.
- **`GitIdentity` lives in `contracts/src/v1/agent.ts`,** next to `RepositoryCopy`, because `client.ts` imports `agent.ts` and the platform needs it too. `client.ts` uses it for `git`.
- **The two codes of `error.execution.directory` join `ClientErrorCode`** in `client.ts`, with `error.worker.execution.unexpected`: 3b gave the codes of an execution no group of their own.
- **The reason of `unreadable` is the first line of Git that starts with `fatal: `,** and the last line only when no line does. After a failed fetch the last line is "and the repository exists.", which says nothing. Two-way: an internal of the worker.
- **The script of the state check adds four guards to the form of the plan:** `git init --template=`, so that no template or hook of the image enters the check repository; `status.renames=false`; `--literal-pathspecs` on `ls-files`, so that a `.gitignore` whose path holds a glob character names one file; and `check-ignore --stdin`, one call for every ignored path. `check-ignore` refuses `GIT_LITERAL_PATHSPECS`, so the guard is on `ls-files` only. It reads the NUL-separated lists with `xargs -0`, `head -z`, `grep -z` and `cut -z` of the image.
- **The state check reads no rule when no `.gitignore` can be uncommitted.** It runs one `ls-files` for each ignored path, so 20,000 files that `*.o` ignores took 9.3 seconds on macOS, where T67 measured a directory rule. Every `.gitignore` that Git reads is in `HEAD` and unchanged, or it is an entry of the second `status`. So when no entry of that `status` names a `.gitignore`, no ignored path is left, and the check skips `check-ignore` and `ls-files`: 0.02 seconds for the same 20,000 files. Found in the review of pull request #96. Two-way: an internal of the worker.
- **An execution that ends `incorrect` has no "Agent output"**, also when an earlier `run` gave an output: the worker keeps the output of the last settle only. Found in the review of pull request #96, by case 16.
- **The output of the script** is `clean`, `unreadable` and the reason on the next line, or `left <count>` and at most `STATE_CHECK_FILE_LIMIT` entries of two NUL-ended fields: the line of `git status`, and the `.gitignore` of its rule, empty when no rule ignores it. An output of another form, or an exit code that is not 0, is no `KanthordError`, so the execution ends with `error.worker.execution.unexpected` and its stack in an evidence.
- **The send-back of an unreadable state** starts with "The working directory /work cannot be checked. Repair it, and give your last answer again:", then the one line of the reason that "The send-back" gives.
- **`start()` after `stop()` leaves an agent not started.** `agent run` checks for a stop after `start()` and throws `error.agent.prompt.stopped`, as in 3a, so a signal while the platform starts still gives that code, and its output does not change.
- **The error codes of an output file** in the example of "The send-back" are of the reader of today: an unknown heading is `error.output.section.unknown {"heading":"Claim"}`, and an unknown key of the frontmatter is `error.output.column.unknown`.
- **Case 11** puts the column whose name holds U+2028 in the second and the third file. `{"code":[…]}` holds codes only (R95), so `## Error` never holds the name. The prompt of the third run holds `\u2028` and no raw U+2028, and `## Error` holds no raw U+2028.
- **Case 17** commits a `.gitignore` with `gen/` and `node_modules/`: a path that no rule ignores is left.
- **Case 14** runs the five settings in five tasks of one client run, and finds the send-back of each by the heading of its task in the request log of the fake.
- **DbC.** `.dev/dbc/slice-3c/probe.ts` ran again on the build, 39 of 39 held. The probe of F68 takes the line that the worker writes, `errorLineOf` of `client/src/worker/prompt.ts`, so F68 is fixed. The control probe of R98 expected the name that pi gives a session file, and now expects `<uuid>.jsonl`, by R92.
- **Linux.** The cases of `e2e/client.test.ts` pass in GitHub Actions on `ubuntu-latest`, in the run of pull request #96. `homelab` answered once on 2026-12-11 and then stopped answering, so they did not run on its rootless Podman.

## Notes for layer 3e

- **Bundle from the check repository.** The state check fetches the `HEAD` of the agent into a check repository that reads no setting of the agent, and compares the working directory with that commit. The script of 3c removes the check repository at its end. When 3e keeps the check repository of the last clean check and bundles its `refs/kanthord/head`, the pushed commit is the commit that the state check found clean and the verification ran on. A bundle made in `/work` reads its settings again.
- **No commit.** A clean directory with `HEAD` on the position passes the state check. 3e decides what an execution with no commit gives.
- **The author.** The agent can commit with another identity (T68). 3e can compare the author and the committer of each new commit with `git` of `client.json`.

## Known limits

- **A process that the agent left can race the check.** It runs as root in the same container (R10), and can change `/work` or the check repository while the check runs. The state check guards against a mistake and a setting of the agent, not against a hostile process.
- **The verification runs on the working directory, ignored files included.** A file that a committed `.gitignore` ignores, a build output or `node_modules`, takes part in the verification and is not pushed. The checks of the pull request on the remote run on what was pushed.
- **The agent writes its session file** (F69, D54). A broken file ends the next `run` with `error.agent.prompt.failed`, an emptied one starts a new session with no error, and a forged line reaches the next request.
- **The agent can commit as another author** (T68).
- **A path that is not UTF-8** becomes the replacement character in a prompt and in `## Error` (R85).
- **Five runs** in one execution at most, and nothing but their counts bounds them until the limit of time of 3d.
