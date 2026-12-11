# Slice 3e: branch and pull request

Status: planned in issue #97, against `main` at `39ab6fd`, on 2026-12-11, after layer 3c merged (#96). D70 to D82 are open: the human rules them. Not started. It needs 3b ("Layers" of `3-worker-and-client.md`), and it is built after 3c in stream 1. 3d is planned and not built: 3d and 3e both change the worker, so the second of the two builds rebases on the first. The trials ran on macOS only: `homelab` did not answer (R45), and "Not tried" names what waits for it.

`3-worker-and-client.md` holds the rulings of slice 3 that this plan builds on: R15, R16, R31, R43, R49, R71, R78, R80, R84 and R107 first, and its "Left to the layer plans". The repository copy, `Mission` and `client run` are in `3b-mission-and-first-task.md`, the state check in `3c-the-guardrails.md` with its "Notes for layer 3e", and `ContainerPlatform` in `3a-platform-and-agent.md`.

## Result

When the verification of a task passes, the worker publishes the commits of the agent:

1. The state check of 3c gives the commit that it found clean (F90).
2. After the verification, the worker makes a bundle of that commit, from the commit of the position, in the check repository of the state check, which reads no setting of the agent (T90).
3. It takes the bundle out of the platform with `Platform.read` (R43, R49), and fetches it into the repository copy under `refs/kanthord/<execution id>`, with `fetch.fsckObjects` (T92).
4. It checks each new object in the copy: no secret (D74), and the identity of `client.json` as the author and the committer of each new commit (D80).
5. It pushes the branch `kanthord/<task id>` from the copy to the bound `file://` remote (R15, R31, T93).
6. It makes the pull request with `gh`, on the repository that the task names, with a body in the shape of `AGENTS.md` rule 8, from the output file (D76 to D78).
7. It adds the evidence "Pull request", and `client run` prints the link in its line (D79).

A failure of any step ends the execution with its error code, and the task becomes `blocked`. A verification that fails pushes nothing.

## Why

Before 3e the work of the agent stays in the working directory of the client, and nobody can review it. Slice 4 (R2 of slice 4) and slice 5 (R5 of slice 5) need the worker to push the branch and make the pull request (plan ruling 57). The way out is a bundle, so that Git on the host never runs in a directory that the agent changed (R15, T33).

## What the DbC run showed

Step 1 of the issue ran the `dbc` skill on the contracts that 3e builds on: the repository copy (`FileRepositoryStore.prepare`), `ContainerPlatform` and its `run`, the state check of 3c as the source of the bundle, the secret scanner as the check before a push, the output file and `decisionListOf` as the source of the body, `EvidenceInput`, and a branch name made from an id. Run on `main` at `39ab6fd`, on 2026-12-11, on macOS. Probes: `.dev/dbc/slice-3e/probe.ts`. Report: `.dev/dbc/slice-3e/report.md`. Probes: 38. Held: 26. Broken: 12. Invalid: 0. Clauses: 15. The old probe file of the build of 3c ran first, on `main`: Probes: 39. Held: 39.

| # | Finding | Severity | Door of the fix | Where 3e settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F90 | The verification can move `HEAD` after the state check found it clean: a commit and a `git reset` each gave another `HEAD`. `State` names no commit. | gap | two-way | D70 |
| F91 | The scanner misses a secret in a file encoded as UTF-16. It finds one after `+` of a patch, in a path name, in a commit message and inside a binary blob. | gap | two-way in 3e | D74 |
| F92 | A section of the output can hide the rest of a body by raw HTML: an unclosed `<details>` or `<div hidden>`, also in a decision. A heading of level 2, in ATX or setext form, an unclosed comment and an unclosed code fence are refused by the reader. | gap | two-way in 3e | D78 |
| F93 | An output that the reader accepts can be longer than the 65536 characters of a body of GitHub. No run asked GitHub. | gap | two-way | D78 |
| F94 | A decision can span several lines and hold block content, a quote with `## Details` included. | gap | two-way in 3e | D78 |
| F95 | Two addresses of one repository, a symbolic link or another case on APFS, give two copies. | gap | two-way | D82 |

What held: the copy is no mirror clone, and a ref under `refs/kanthord/` survives the next fetch; the copy keeps an object that no ref reaches after `git gc --prune=now`; the remote of the copy is the bound address; `ContainerPlatform` has no `read`; `run` decodes UTF-8, so it cannot carry a bundle (byte `0xff` came back as U+FFFD); the door of a decision is refused in another case or in code; `EvidenceInput` refuses a `link`; `kanthord/<task id>` and `kanthord/<execution id>` pass `git check-ref-format`.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## Trials

They ran on 2026-12-11 on macOS: Podman 5.5.1, Git 2.50.1 on the host, Git 2.39.5 of the image, Node 24, `gh` 2.88.1, and the image of `main` at `39ab6fd`. The scripts and their output are in `.run/trial-slice-3e/`. Every value of a credential was made up.

| # | Trial | Result |
| - | ----- | ------ |
| T90 | **The bundle in the container.** A working directory as 3b makes it; the agent makes two commits, a replace ref of `HEAD` to a forged commit, and sets `core.alternateRefsCommand` to a command that writes a marker. Then a bundle of `HEAD ^<position>` in `/work`, and one in a check repository that fetched `HEAD` of `/work`, with `GIT_NO_REPLACE_OBJECTS=1` and no setting of `/work`. | **An empty range is refused:** `fatal: Refusing to create empty bundle.` **Both bundles held the true `HEAD`,** not the forged commit that `git log` in `/work` showed, and no marker was written. The bundle of the check repository names its ref `refs/kanthord/head`. |
| T91 | **A file out of the container.** `podman exec <name> cat <path>` and `podman cp <name>:<path> -`, for 1 MiB and 64 MiB of random bytes; a symbolic link to `/repository/config`; a FIFO; `head -c` as a cap. | **`exec cat` gave the same bytes:** 100 ms for 1 MiB, 312 ms for 64 MiB. `podman cp` gives a tar stream, 116 and 256 ms. **`cat` follows a link,** and `podman cp` copies the target as a file. **`cat` of a FIFO waits for ever:** after 3 seconds the exec still ran. `test -f <path> && test ! -L <path>` refused the FIFO. `head -c 1048577` of a file of 5 MB gave 1048577 bytes. |
| T92 | **The bundle into the copy, on the host,** with the options of R80. | **`git bundle verify` and `git fetch <bundle> +refs/kanthord/head:refs/kanthord/task/t1` worked,** and the ref equals `HEAD` of the agent: `protocol.allow=never` with `protocol.file.allow=always` lets a bundle file in. A file that is no bundle is refused. **A bundle with a tree entry `.git`,** which `git mktree` in the container wrote, **is refused with `fetch.fsckObjects=true` (`index-pack died`), and taken without it.** |
| T93 | **The push from the copy** to a `file://` remote, with `core.hooksPath=/dev/null`. | **The first push made the branch.** A later fetch of the copy kept `refs/kanthord/task/t1` and gained the pushed branch under `refs/heads/`. **A second history on the same branch:** a plain push is refused as not a fast-forward; `--force-with-lease=<branch>:<the first commit>` replaced it. **A `pre-receive` hook of the remote ran on the host:** the remote belongs to the giver, not to the agent. |
| T94 | **The check before a push.** Commits of the agent: a token added in one commit and removed in the next; a file in UTF-16 with no byte order mark; a binary blob with the token inside; a symbolic link whose target holds it; a file named by it; a commit message with it. Then 20,000 new files of 1 KB and one blob of 100 MiB. | **`git diff <position> HEAD` misses the token that a later commit removed;** `git log -p` finds it. **`git rev-list --objects HEAD ^<position>` and `git cat-file --batch` in the copy** give each new commit, tree and blob, with no filter and no textconv. The scanner found the token in the commit message, the tree (the name), the binary blob, the link and the removed file; **the UTF-16 blob only once its NUL bytes were removed** (F91). **20,003 objects: read 1.9 seconds, scan 1.7 seconds; the blob of 100 MiB took 1.46 seconds in one synchronous step** (R110). |
| T95 | **The identity of a new commit** when the agent commits with `-c user.name=… -c user.email=…`. | `git log --format='%an <%ae> \| %cn <%ce>'` in the copy shows the identity that the agent chose, as T68 of the plan of 3c found. |
| T96 | **`gh pr create --dry-run`** with `--repo file:///…`, `--repo /…` and `--repo owner/name`, and a made-up token. | **`gh` refuses a `file://` and a path:** `expected the "[HOST/]OWNER/REPO" format`. `owner/name` passed the form and failed at GitHub with `HTTP 401: Bad credentials`: one request left the machine, with a made-up token. So no real `gh` can make a pull request on the `file://` remote of slice 3 (D76). |

### Not tried

- **Linux.** `homelab` did not answer on 2026-12-11. T90 to T95 run there before step 6 (R45).
- **Real GitHub:** `gh pr list`, `gh pr edit`, a body of more than 65536 characters, and the rendering of an unclosed HTML block. Layer 4a.
- **A remote over a network,** and a push that a network ends. Layer 4a.
- **A bundle that the agent changes between its creation and the read.** The check by the commit id (D70) and `fetch.fsckObjects` cover it in the design.

## Scope

In scope:

- `Platform.read` of `ContainerPlatform`, and `PlatformFactory.create` gives a `Platform` (R43, R49, D75).
- The commit of a clean state, the bundle, the fetch into the copy, the check before a push, the push (D70 to D74, D80).
- The pull request through `gh`, its body, the evidence and the key of the line of `client run` (D76 to D79).
- `e2e/fake/gh.ts` gains `pr create`, `pr list` and `pr edit`.
- `e2e/client-pull-request.test.ts`.

Out of scope:

- A credential, a remote that is not `file://`, and a real GitHub (R31, layer 4a).
- A push of the work of an execution that stopped, as a patch or a checkpoint (H3 of slice 5, layer 5b).
- A resume that continues the branch of an earlier execution (layer 5b). In 3e a later execution of the task starts fresh and replaces the branch (D72).
- A pull request that the giver closes, merges or reviews: the worker reads nothing back from GitHub.

## The flow after the verification

R107 holds: a pause and a signal stop every step below, and nothing is pushed after a stop.

| Step | Where | What | Error code |
| ---- | ----- | ---- | ---------- |
| 0 | worker | Every command of the verification exited with 0, and the state check gave a commit that is not the position. Otherwise: no step below, and no push (D71). The body of the pull request is built here, from the output (D78). | — |
| 1 | platform, `run` | A fixed script checks that `refs/kanthord/head` of the check repository that the state check kept is still the commit of step 0, and runs `git bundle create <file> refs/kanthord/head ^<position>` there, with `GIT_NO_REPLACE_OBJECTS=1` and no setting of `/work`, into a new `mktemp -d` path (T90). | `error.repository.bundle.failed` |
| 2 | platform, `read` | Reads the file: a regular file, no link, at most `READ_LIMIT_BYTE` (D75). | the codes of D75 |
| 3 | host, copy | Under the lock of the copy: `git bundle verify`, then `git fetch --no-tags -c fetch.fsckObjects=true <bundle> +refs/kanthord/head:refs/kanthord/<execution id>`, with the options of R80. The ref must equal the commit of step 0. | `error.repository.bundle.invalid` |
| 4 | host, copy | The check before a push (D74, D80). | `error.repository.secret.found`, `error.repository.author.unexpected` |
| 5 | host, copy | `git push --force-with-lease=refs/heads/kanthord/<task id>:<the value of the copy> origin refs/kanthord/<execution id>:refs/heads/kanthord/<task id>`, with `core.hooksPath=/dev/null`, under the lock of the copy. | `error.repository.push.failed` |
| 6 | host | `gh` makes or updates the pull request (D76, D77). | `error.pull_request.create.failed` |
| 7 | worker | The evidence "Pull request", then the steps of 3b: "Agent output", `stop`, `execution.close`, `release`. | — |

Each step runs every child process in a process group of its own (R106 of 3d), and reads no setting of the person who runs the client (R80).

## Decisions to rule

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| D70 | **Which commit is pushed, and where the bundle is made** (F90, the notes of 3c). | **The state check gives the commit that it found clean, and keeps its check repository when it is clean. The bundle is made from that check repository by the commit id, and the copy refuses a bundle whose ref is another commit.** The script of 3c prints `clean <commit>` and removes the check repository only on a result that is not clean; `State` gains `commit`. A commit that the verification adds, or a reset, then changes nothing that is pushed. T90 shows that a bundle made in `/work` holds the true `HEAD` too, but it reads the settings of the agent, which the 3c script avoids. Refused: a bundle of `HEAD` read again after the verification, which pushes a commit that no verification ran on (F90); a second state check after the verification, which costs one more scan and still pushes a commit that the verification made. | two-way: an internal of the worker |
| D71 | **An execution with no new commit:** the state check is clean, and the commit is the position (3c). | **No push and no pull request. The outcome follows the verification, as plan ruling 40 says: `completed` when it passes.** A task can pass with no change, for example when the work was done earlier. The line of `client run` has no key `pull_request`. Refused: `blocked` with a new code `error.execution.commit.missing`, which makes the outcome depend on something else than the verification. | two-way: an internal of the worker |
| D72 | **The names: the pushed branch and the ref in the copy** ("Left to the layer plans"). | **The branch `kanthord/<task id>`, one for each task; the ref `refs/kanthord/<execution id>` in the copy, one for each execution.** A later execution of the same task replaces the branch with `--force-with-lease`, and the lease is the value that the copy fetched at the start of the execution, so a branch that a person pushed to in between is refused with `error.repository.push.failed` (T93). One branch keeps one pull request for one task, which is what 5b continues. The ref in the copy stays, because the copy never deletes an object (R15). Refused: a branch for each execution, which leaves one open pull request for each failed try; a plain push, which refuses each later execution. | one-way: a name that a person, an orchestrator and layer 5b depend on |
| D73 | **The base of the pull request.** A position is a branch, a tag or a commit (R15 of slice 1), and slice 4 replays a pull request from a commit. | **The position when the copy holds `refs/heads/<position>`; else the branch that `HEAD` of the copy names, the default branch of the remote.** The copy holds every branch of the remote (`+refs/heads/*:refs/heads/*`), so the check reads no network. Refused: a refusal before the agent starts for a position that is no branch, which refuses every scenario of slice 4 that replays a commit. | two-way: an internal of the worker |
| D74 | **The check before a push** ("Left to the layer plans", F91). | **In the copy, after the fetch: every new object of `git rev-list --objects refs/kanthord/<execution id> ^<position>`, read by `git cat-file --batch`, with no filter and no textconv. The scanner runs on each commit (message and identity), each tree (names) and each blob. A blob that starts with a UTF-16 byte order mark is decoded as UTF-16, and a blob with a NUL byte is scanned with its NUL bytes removed (T94). One match refuses the push with `error.repository.secret.found` and `{"object":<id>,"type":"blob","kind":<secret kind>}`, never the value.** It scans every commit, not the diff, because the diff misses a secret that a later commit removed (T94). Accepted: a secret that the agent encodes is not found. Refused: a redaction, because a commit cannot be redacted; the diff of the position and `HEAD`. | one-way: a security boundary, and an error code |
| D75 | **`Platform.read(path)`** (R43, R49). | **It gives the bytes of a regular file in the platform. `ContainerPlatform` runs `podman exec <name> sh -c 'test -f "$1" && test ! -L "$1" && head -c <limit + 1> "$1"'` in a process group of its own, and refuses: a path that is missing, a link or not a regular file, `error.container.read.not_a_file` with `{"path":…}`; more than `READ_LIMIT_BYTE`, 100 MiB, `error.container.read.too_large`; a container that is gone, `error.container.engine.unavailable` as `run` does (R85).** `cat` follows a link and waits for ever on a FIFO (T91). The path is one that the worker made with `mktemp -d` in the same script, so the agent cannot name it first. 100 MiB is the limit of one file of GitHub, and a blob of 100 MiB scans in 1.5 seconds (T94). Refused: `podman cp`, which gives a tar stream to unpack; no limit, which lets one bundle fill the memory of the client. | one-way: a contract (level 2) and two error codes |
| D76 | **On which repository the pull request is made.** `gh` takes `[HOST/]OWNER/REPO` only, and refuses a `file://` address (T96), and slice 3 pushes to `file://` only (R31). | **The task names it, as the external `github.repository`, an `https://github.com/<owner>/<repo>` URL (R34 of slice 1: externals are "outside objects that are optional or used at run time"). The worker passes `--repo github.com/<owner>/<repo>`. A task with no such external is pushed, and gets no pull request.** So the fake `gh` refuses what the real one refuses, and the E2E test names a made-up repository. Layer 4a decides whether the worker derives it from a binding of GitHub. Refused: `--repo` with the `file://` address, which only the fake accepts; a map in `client.json` from an address to a repository, which a client must keep for each task. | one-way: the meaning of a key of a task (a contract) |
| D77 | **How `gh` is called.** | **`gh pr list --repo <r> --head kanthord/<task id> --state open --json url`; then `gh pr edit <url> --title <task name> --body-file <file>` when one is open, else `gh pr create --repo <r> --base <base> --head kanthord/<task id> --title <task name> --body-file <file>`, which prints the link.** No shell, no `GH_TOKEN` in slice 3 (R31): the environment of the client process holds what `gh` reads, and layer 4a rules the credential. A failure is `error.pull_request.create.failed` with the last line of `gh` as `reason`, redacted. The branch stays pushed. Refused: `gh pr create` alone, which fails for the second execution of a task. | one-way: an error code, and the calls that the fake of GitHub must answer |
| D78 | **The body** (F92 to F94, plan ruling 47). | **Rule 8, written by the worker: `## Conclusion` with the summary; `## One-way decisions` with one bullet for each `one-way` decision, or `None`; `## Details` with the two-way decisions, the suggestion, each command of the verification with its exit code, and the ids of the task and the execution. Every text from the output is escaped (`&`, `<`, `>` as entities), each decision is made one line by `toLine`, and the whole body passes `redactSecret`, as the evidence "Agent output" does (R26). The body is cut at `PULL_REQUEST_BODY_LIMIT`, 60,000 characters: `## Details` first, then `## Conclusion`, with a line that names the evidence "Agent output"; the one-way decisions are never cut.** Refused: the output file as the body; a refusal of raw HTML in the reader of 2e, which changes a contract for a matter of the body. | one-way: a text that the human and slice 5 read |
| D79 | **Where the link goes.** R78 lets the line gain a key, and R71 forbids a link that the worker chooses. | **The line of `client run` gains `"pull_request":"<link>"` when a pull request was made or updated. The evidence "Pull request" holds `pull-request.json`: the link, the branch, the base, the commit and the repository.** Refused: an evidence whose `link` is the pull request, against R71. | one-way: the output of a command and an evidence |
| D80 | **The identity of a new commit** (the notes of 3c, T95). | **The check before a push refuses a new commit whose author or committer is not `git` of `client.json`, with `error.repository.author.unexpected` and `{"commit":<id>}`.** GitHub links a commit to an account by its email, so an agent could publish a commit in the name of a person. Refused: no check, which leaves that open; a send-back to the agent, which needs a third count of 3c (R91). | one-way: an error code |
| D81 | **The order, and the error codes.** | **The order of "The flow after the verification".** Nothing is published before the check of step 4, and the body is built before the push, so that a broken output stops the execution before the push. The new codes: `error.repository.bundle.failed`, `error.repository.bundle.invalid`, `error.repository.secret.found`, `error.repository.author.unexpected`, `error.repository.push.failed` with the last line of Git as `reason`, `error.pull_request.create.failed`, `error.container.read.not_a_file` and `error.container.read.too_large`. Each is stored in `## Error`, and the task becomes `blocked`. | one-way: error codes |
| D82 | **F95, two addresses of one repository.** | **Accept as a known limit.** Two copies cost disk and one more fetch, and each push still reaches the same remote. A key by device and inode holds only for `file://`, and layer 4a brings a network. | two-way: accepting a limit |

## Settled in this plan

Level 3 or two-way, listed for the report.

- **`RepositoryStore` gains `publish`,** which takes the bundle and runs steps 3 to 5 under the lock of the copy that `prepare` holds. Git on the host runs in the copy only (R15).
- **The constants** `READ_LIMIT_BYTE` (100 MiB) and `PULL_REQUEST_BODY_LIMIT` (60,000) join `client/src/constant.ts` (R82). `READ_LIMIT_BYTE` belongs to `agent/` if the human rules it as a part of the contract of `read`.
- **The fake of GitHub,** `e2e/fake/gh.ts`, gains `pr create`, `pr list` and `pr edit`: it refuses a `--repo` that is not `[HOST/]OWNER/REPO`, as `gh` does (T96), writes each body to a file that the test names, and prints a made-up link.
- **The vocabulary** gains `bundle` ("The file in which the commits of an agent leave its platform.").

## Tests, written first

`e2e/client-pull-request.test.ts`, a new suite in the setup of `e2e/client.test.ts`, with the fake model provider, real Git, Podman and the fake `gh` first in `PATH`. The happy case comes first (`checks/happy-case-first.ts`).

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case. A task with `github.repository`; the agent commits one file and writes an output with a one-way and a two-way decision. | `completed`. The remote holds `kanthord/<task id>` at the commit of the agent, whose parent is the position. `gh` got `pr list` and `pr create` with `--repo github.com/example/repo`, `--base main` and the head; the body has the three headings of rule 8 in order, the one-way decision under `## One-way decisions`. The line holds `pull_request`. The evidence "Pull request" holds the link. |
| 2 | Edge case, nothing to publish. A verification that fails; an agent that commits nothing; a task with no `github.repository`. | No push and no `gh` call for the first two, `blocked` and `completed`; the third is pushed with no `gh` call, `completed`, and its line has no `pull_request`. |
| 3 | Edge case, a commit that the verification makes, and a verification that resets `HEAD`, are not pushed (F90). | The branch holds the commit that the state check found clean. |
| 4 | Edge case, a secret in a commit: added and removed in a later commit, in UTF-16, in a path, in a message (F91, T94). | `blocked` with `error.repository.secret.found`, the remote unchanged, no `gh` call, and no value of a secret in the root. |
| 5 | Edge case, a commit in another identity, and a tree with an entry `.git`. | `error.repository.author.unexpected` and `error.repository.bundle.invalid`; the remote unchanged. |
| 6 | Edge case, a second execution of the same task. The giver moves it back to `available`, and the agent writes another commit. | The branch is replaced; `gh` got `pr list`, which the fake answers with the first link, and `pr edit`, not `pr create`. |
| 7 | Edge case, a push that the remote refuses, a branch that a person pushed to during the execution, and a `gh` that fails. | `error.repository.push.failed` twice, and `error.pull_request.create.failed`, each `blocked`. |
| 8 | Edge case, the body: an unclosed `<details>`, a summary of 70,000 characters, a decision over two lines (F92 to F94). | The body holds `&lt;details&gt;`, is at most 60,000 characters and holds the one-way decisions whole, and each decision is one line. |
| 9 | Edge case, a position that is a commit, and a tag. | `--base` is the default branch of the remote. |

No integration or unit test: every case is reached by `client run`. `read` of a FIFO, a link and a file over the limit is reached when the agent replaces the bundle in the container, case 5 if the human wants it.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/platform.ts` | `PlatformFactory.create` gives a `Platform`. |
| `contracts/src/v1/agent.ts` | `error.container.read.not_a_file` and `error.container.read.too_large` (D75). |
| `contracts/src/v1/repository.ts` | The five codes of `error.repository.*` of D81. |
| A new place for `error.pull_request.create.failed` | `contracts/src/v1/pull-request.ts`, or `client.ts`, by the ruling of D81. |
| `docs/slices/1-file-based-contract.md` | The key `github.repository` of `externals` (D76). |
| `docs/slices/3-worker-and-client.md` | The status of 3e; step 9 of "One execution"; the names of "Left to the layer plans"; the rulings of this plan. |
| `docs/vocabulary.md` | `bundle`. |

`AGENTS.md`, `package.json` and the workflows do not change. No dependency is added: Git, `gh` and the scanner of 2c are there.

## Steps

1. Run the `dbc` skill on the contracts that 3e builds on. → Done: F90 to F95.
2. Run the trials. → Done on macOS: T90 to T96.
3. The human rules D70 to D82.
4. Open the issue, and the branch `feat/#<issue>-branch-and-pull-request` in a worktree under `.dev/`, on `main` after 3d if 3d merged first.
5. Write `e2e/client-pull-request.test.ts` and the commands of the fake `gh`. They fail. Commit nothing yet.
6. Run T90 to T95 on `homelab`. A result that differs from this plan goes to the human before step 7.
7. Change the contract: the error codes, `PlatformFactory`, and the docs of slice 1. Commit it on its own, so that it is green.
8. Build `read`, the commit of the state check, the bundle, `publish`, the check, the push and the pull request, until every case passes. Commit the tests with the code that makes them pass.
9. Run `.dev/dbc/slice-3e/probe.ts` again: the probes of F90 to F94 turn round to the rulings.
10. Report in the shape of rule 8, and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases of `e2e/client-pull-request.test.ts` pass on macOS and on Linux.
- The human approved the contract.
- The pull request is merged.

## Known limits

- **A secret that the agent encodes** is not found by the check before a push (D74).
- **The branch stays pushed when `gh` fails** (D77). The next execution of the task replaces it.
- **No real `gh` runs in slice 3:** the remote is `file://`, and the pull request goes to the fake (D76, T96). Layer 4a runs the real one.
- **A hook of the remote runs on the host** at each push (T93). The remote belongs to the giver.
- **Two addresses of one repository give two copies** (F95, D82).
- **A synchronous scan of one blob of 100 MiB takes 1.5 seconds** (T94), under half of the grace of 3d.
