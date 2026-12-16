# Slice 3e: branch and pull request

Status: built, in issue #101. "What the build found" names where the build differs from this plan, with R130, R131 and R147 that the human ruled during the build. Changed by issue #182: steps 3 and 4 run in a check repository of their own, and the copy fetches only a commit that passed them. Planned in issue #97, against `main` at `39ab6fd`, on 2026-12-11, after layer 3c merged (#96). Ruled as recommended: D70 as R117, D71 as R118, D73 as R126, D75 as R120, D76 as R121, D80 as R122, D81 as R123 and D82 as R124. Ruled in the form of the human: D72 as R125, D74 as R119, D77 as R128, D78 as R129 and D79 as R127. Every decision is ruled. Not started. It needs 3b ("Layers" of `3-worker-and-client.md`), and it is built after 3c in stream 1. 3d is planned and not built: 3d and 3e both change the worker, so the second of the two builds rebases on the first. The trials ran on macOS only: `homelab` did not answer (R45), and "Not tried" names what waits for it.

`3-worker-and-client.md` holds the rulings of slice 3 that this plan builds on: R15, R16, R31, R43, R49, R71, R78, R80, R84 and R107 first, and its "Left to the layer plans". The repository copy, `Mission` and `client run` are in `3b-mission-and-first-task.md`, the state check in `3c-the-guardrails.md` with its "Notes for layer 3e", and `ContainerPlatform` in `3a-platform-and-agent.md`.

## Result

When the verification of a task passes, the worker publishes the commits of the agent:

1. The state check of 3c gives the commit that it found clean (F90).
2. After the verification, the worker makes a bundle of that commit, from the commit of the position, in the check repository of the state check, which reads no setting of the agent (T90).
3. It takes the bundle out of the platform with `Platform.read` (R43, R49), and fetches it into the repository copy under `refs/kanthord/<execution id>`, with `fetch.fsckObjects` (T92). Changed by issue #182: it fetches the bundle into a check repository of its own, whose objects come from the copy through alternates, and fetches into the copy only after step 4 passed.
4. It checks in the copy each path and each blob that the clean commit adds or changes against the position: no secret (D74); and each new commit: the identity of `client.json` as its author and its committer (D80). Changed by issue #182: it checks in the check repository, so a refused commit leaves no ref and no object in the copy.
5. It pushes the branch whose name the pattern of the repository gives, filled from the annotations of the task before the agent started, from the copy to the bound `file://` remote, with a lease (R15, R31, R125, T93).
6. It makes the pr through `GitHost`, whose first implementation runs `gh`, on the repository that the task names, with a body from a short template, filled from the output file (R121, R128, R129).
7. It adds the evidence "Pull request", whose link is the pr, and `client run` prints the link in its line (R127).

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

- **Linux.** `homelab` did not answer on 2026-12-11. T90 to T95 run there at step 6, before the build changes code (R45).
- **Real GitHub:** `gh pr list`, `gh pr edit`, a body of more than 65536 characters, and the rendering of an unclosed HTML block. Layer 4a.
- **A remote over a network,** and a push that a network ends. Layer 4a.
- **A bundle that the agent changes between its creation and the read.** The check by the commit id (D70) and `fetch.fsckObjects` cover it in the design.

## Scope

In scope:

- `Platform.read` of `ContainerPlatform`, and `PlatformFactory.create` gives a `Platform` (R43, R49, D75).
- The commit of a clean state, the bundle, the fetch into the copy, the check before a push, the push (D70 to D74, D80).
- `annotation` of a task, `repository` of `client.json` with the pattern of a branch, and the lease of the push (R125).
- `GitHost`, `GhGitHost` and `git.host` of `client.json` (R128); the body (R129); the evidence "Pull request" with its link, `EvidenceInput.link`, and the key `pr` of the line of `client run` (R127).
- `e2e/fake/gh.ts` gains `pr create`, `pr list` and `pr edit`.
- `e2e/client-pr.test.ts`.

Out of scope:

- A credential, a remote that is not `file://`, and a real GitHub (R31, layer 4a).
- A push of the work of an execution that stopped, as a patch or a checkpoint (H3 of slice 5, layer 5b).
- A resume that continues the branch of an earlier execution (layer 5b). In 3e a later execution of the task starts fresh and replaces the branch (R125).
- A template of the body for each repository (slice 5, R129), and a `GitHost` other than GitHub.
- A pull request that the giver closes, merges or reviews: the worker reads nothing back from GitHub.

## The flow after the verification

R107 holds: a pause and a signal stop every step below, and nothing is pushed after a stop.

| Step | Where | What | Error code |
| ---- | ----- | ---- | ---------- |
| −1 | worker, before the agent | The worker fills the pattern of the branch of R125 from the task. | `error.repository.branch.annotation_missing`, `error.repository.branch.malformed` |
| 0 | worker | Every command of the verification exited with 0, and the state check gave a commit that is not the position. Otherwise: no step below, and no push (D71). The body of the pull request is built here, from the output (D78). | — |
| 1 | platform, `run` | A fixed script checks that `refs/kanthord/head` of the check repository that the state check kept is still the commit of step 0, and runs `git bundle create <file> refs/kanthord/head ^<position>` there, with `GIT_NO_REPLACE_OBJECTS=1` and no setting of `/work`, into a new `mktemp -d` path (T90). | `error.repository.bundle.failed` |
| 2 | platform, `read` | Reads the file: a regular file, no link, at most `READ_LIMIT_BYTE` (D75). | the codes of D75 |
| 3 | host, copy | Under the lock of the copy: `git bundle verify`, then `git fetch --no-tags -c fetch.fsckObjects=true <bundle> +refs/kanthord/head:refs/kanthord/<execution id>`, with the options of R80. The ref must equal the commit of step 0. Changed by issue #182: the fetch goes into `refs/kanthord/head` of a check repository `<copy>.check-<uuid>`, a bare repository with the object format of the copy and the objects of the copy as alternates. After step 4 passed, the copy fetches `refs/kanthord/head` of the check repository into `refs/kanthord/<execution id>`. The check repository is removed at the end of the publish. | `error.repository.bundle.invalid` |
| 4 | host, copy | The check before a push (D74, D80). Changed by issue #182: it runs in the check repository of step 3. | `error.repository.secret.found`, `error.repository.author.unexpected` |
| 5 | host, copy | `git push --force-with-lease=refs/heads/<branch>:<lease> origin refs/kanthord/<execution id>:refs/heads/<branch>`, with `core.hooksPath=/dev/null`, under the lock of the copy. The lease is `refs/kanthord/task/<task id>` of the copy, the commit that the same task pushed last, or empty, so that the branch must not exist (R125). After the push, `refs/kanthord/task/<task id>` takes the pushed commit. | `error.repository.push.failed` |
| 6 | host | `GitHost.pr` makes or updates the pr; `GhGitHost` runs `gh` (R121, R128). | `error.git_host.pr.failed` |
| 7 | worker | The evidence "Pull request", then the steps of 3b: "Agent output", `stop`, `execution.close`, `release`. | — |

Each step runs every child process in a process group of its own (R106 of 3d), and reads no setting of the person who runs the client (R80).

## Decisions, all ruled

| # | Decision | Ruling | Door |
| - | -------- | -------------- | ---- |
| D70 | **Which commit is pushed, and where the bundle is made** (F90, the notes of 3c). | **Ruled as R117, as recommended.** **The state check gives the commit that it found clean, and keeps its check repository when it is clean. The bundle is made from that check repository by the commit id, and the copy refuses a bundle whose ref is another commit.** The script of 3c prints `clean <commit>` and removes the check repository only on a result that is not clean; `State` gains `commit`. A commit that the verification adds, or a reset, then changes nothing that is pushed. T90 shows that a bundle made in `/work` holds the true `HEAD` too, but it reads the settings of the agent, which the 3c script avoids. Refused: a bundle of `HEAD` read again after the verification, which pushes a commit that no verification ran on (F90); a second state check after the verification, which costs one more scan and still pushes a commit that the verification made. | two-way: an internal of the worker |
| D71 | **An execution with no new commit:** the state check is clean, and the commit is the position (3c). | **Ruled as R118, as recommended.** **No push and no pull request. The outcome follows the verification, as plan ruling 40 says: `completed` when it passes.** A task can pass with no change, for example when the work was done earlier. The line of `client run` has no key `pr`. Refused: `blocked` with a new code `error.execution.commit.missing`, which makes the outcome depend on something else than the verification. | two-way: an internal of the worker |
| D72 | **The names: the pushed branch and the ref in the copy** ("Left to the layer plans"). The human asked that each repository has its own pattern of a branch name, filled from metadata of the task, for example the issue number of this repository or the ticket of Jira. | **Ruled as R125, the second proposal.** The task gains `annotation`, a map of a key to a one-line text, as the annotations of Kubernetes beside its labels (plan ruling 33): metadata that no selector matches. `client.json` gains `repository`, a map from a repository address to its settings, with `branch`, a pattern of literal text and the placeholders `{task_id}` and `{annotation.<key>}`. A repository with no entry uses `kanthord/{task_id}`. This repository would set `{annotation.type}/#{annotation.issue}-{annotation.alias}`. The worker fills the pattern before the agent starts: a missing annotation is `error.repository.branch.annotation_missing` with `{"key":…}`, and a name that `git check-ref-format --branch` refuses is `error.repository.branch.malformed`. Since two tasks can give one name, the push takes a lease: the branch must not exist on the remote, or must hold the commit that the same task pushed last, which the copy keeps as `refs/kanthord/task/<task id>`. Any other branch, of a person or of another task, is refused with `error.repository.push.failed`. Each execution keeps its own ref `refs/kanthord/<execution id>` in the copy (R15). With the server, the settings of a repository move to its resource of the server. Refused, the first proposal: the fixed `kanthord/<task id>`. Alternatives: the pattern in a file of the repository at the position, which every client and the server share with no setting, but which puts a file of KanthorD into each repository; the giver writes the whole branch name in the task, which needs no pattern but makes each giver know each convention. | one-way: a stored data format of the task, a contract of `client.json`, and a name that people depend on |
| D73 | **The base of the pull request.** A position is a branch, a tag or a commit (R15 of slice 1), and slice 4 replays a pull request from a commit. | **Ruled as R126, as recommended.** **The position when the copy holds `refs/heads/<position>`; else the branch that `HEAD` of the copy names, the default branch of the remote.** The copy holds every branch of the remote (`+refs/heads/*:refs/heads/*`), so the check reads no network. Refused: a refusal before the agent starts for a position that is no branch, which refuses every scenario of slice 4 that replays a commit. | two-way: an internal of the worker |
| D74 | **The check before a push** ("Left to the layer plans", F91). | **Ruled as R119, in the form that the human asked for: the final outcome only.** The scanner runs on what the commit that is pushed changes against the position: each path and each blob of `git diff-tree -r --no-renames <position> <commit>` that is added or modified, read by `git cat-file --batch` in the copy, with no filter and no textconv. A blob that starts with a UTF-16 byte order mark is decoded as UTF-16, and a blob with a NUL byte is scanned with its NUL bytes removed (T94). One match refuses the push with `error.repository.secret.found` and `{"object":<id>,"path":<path>,"kind":<secret kind>}`, never the value. Accepted by the human: a secret in a commit between the position and the pushed commit, which a later commit removed, is not found and is published with the history of the branch (T94); so is a secret in a commit message. The first recommendation scanned every new object of every new commit. | one-way: a security boundary, and an error code |
| D75 | **`Platform.read(path)`** (R43, R49). | **Ruled as R120, as recommended.** **It gives the bytes of a regular file in the platform. `ContainerPlatform` runs `podman exec <name> sh -c 'test -f "$1" && test ! -L "$1" && head -c <limit + 1> "$1"'` in a process group of its own, and refuses: a path that is missing, a link or not a regular file, `error.container.read.not_a_file` with `{"path":…}`; more than `READ_LIMIT_BYTE`, 100 MiB, `error.container.read.too_large`; a container that is gone, `error.container.engine.unavailable` as `run` does (R85).** `cat` follows a link and waits for ever on a FIFO (T91). The path is one that the worker made with `mktemp -d` in the same script, so the agent cannot name it first. 100 MiB is the limit of one file of GitHub, and a blob of 100 MiB scans in 1.5 seconds (T94). Refused: `podman cp`, which gives a tar stream to unpack; no limit, which lets one bundle fill the memory of the client. | one-way: a contract (level 2) and two error codes |
| D76 | **On which repository the pull request is made.** `gh` takes `[HOST/]OWNER/REPO` only, and refuses a `file://` address (T96), and slice 3 pushes to `file://` only (R31). | **Ruled as R121, as recommended.** **The task names it, as the external `github.repository`, an `https://github.com/<owner>/<repo>` URL (R3 of slice 1: externals are "outside objects that are optional or used at run time"). The worker passes `--repo github.com/<owner>/<repo>`. A task with no such external is pushed, and gets no pull request.** So the fake `gh` refuses what the real one refuses, and the E2E test names a made-up repository. Layer 4a decides whether the worker derives it from a binding of GitHub. Refused: `--repo` with the `file://` address, which only the fake accepts; a map in `client.json` from an address to a repository, which a client must keep for each task. Changed by R147, then ruled by R38 of slice 4: the external has the form of a binding, with a required `#<position>`, and with no external the binding gives the repository of the pull request. | one-way: the meaning of a key of a task (a contract) |
| D77 | **How the pull request is made.** The human asked for an abstraction of the service that hosts the repository, so that GitLab, Bitbucket or AWS CodeCommit can follow, and for an implementation that runs `gh` with its own login and no token. Then the human asked for the short name `pr` in every name, and for the name `Git` and the key `git`. | **Ruled as R128, the third proposal, with the name `GitHost`.** An interface in `contracts/src/v1/git-host.ts` with one operation, `pr(input)`: it makes the pr of the head branch, or updates the open one, and gives `{ link }`. Its input is `{ repository, base, head, title, body }`. `GhGitHost` in `client/` implements it with the command `gh`: `gh pr list`, then `gh pr edit` or `gh pr create`, no shell, and the login that `gh` keeps on the machine. The kind of the host comes from the key of the external of R121: `github.repository` gives `github`. The key `git` of `client.json` exists since R96 and holds `name` and `email`, so the host joins it: `"git": { "name": …, "email": …, "host": { "github": { "kind": "gh" } } }`. A failure is `error.git_host.pr.failed` with the last line as `reason`, redacted; the branch stays pushed. The push stays Git in the copy, and is no part of the interface. The name of the interface: `GitHost`, because `Git` names the program that R15, R80 and R93 run in the copy and in the container, and this interface runs no Git. In slice 3 the fake `gh` needs no login (R31). Using the login of `gh` on the machine is the credential of layer 4a, which the human rules (E8 of slice 4, level 1). Alternative: the name `Git`, as the human asked; it reads well as `git.pr(…)`, and costs a second meaning of the word Git. Ruled by R37 of slice 4: `git.host.github.variable` names the variable of the token of `gh`, and with no name `gh` reads `GH_TOKEN` or its own login. | one-way: a contract, an error code, and `client.json` |
| D78 | **The body** (F92 to F94, plan ruling 47). The human asked for a common template of a pr body, short and concise, that the worker fills. | **Ruled as R129, the second proposal.** One template, fixed in the code: `## Summary` with the summary; `## Decisions` with each one-way decision, then each two-way decision, one bullet each with its door, or `None`; `## Testing` with each command of the verification and `passed`; and one last line, `KanthorD task <task id>, execution <execution id>.` Every text from the output is escaped (`&`, `<`, `>` as entities), each decision is made one line by `toLine`, and the whole body passes `redactSecret` (R26). The suggestion stays in the evidence "Agent output". A summary longer than `PR_BODY_LIMIT`, 60,000 characters with the rest, is cut with a line that names the evidence "Agent output"; the decisions are never cut. Rule 7 of `AGENTS.md` governs a pr of this repository: slice 5, which dogfoods this repository, adds a template of each repository to its settings of R125, with the same placeholders. Refused, the first proposal: the three headings of rule 7 for every repository. Alternative: a template of each repository in 3e, which no test of 3e needs (`AGENTS.md` rule 9). | one-way: a text that people and slice 5 read |
| D79 | **Where the link goes.** R78 lets the line gain a key, and R71 forbade a link that the worker chooses. | **Ruled as R127, in the form that the human asked for: a pr is one kind of link of an evidence.** The evidence "Pull request" has the link of the pr as its `link`, an `https` URL in the form of R26 of slice 1. `EvidenceInput` gains an optional `link`, a `WebUrl`, which excludes `file`. This changes R71 at one point: the worker gives a link that is no file of the store, the link of an object of an external platform. The line of `client run` gains `"pr":"<link>"`. | one-way: a contract of `Mission`, and the output of a command |
| D80 | **The identity of a new commit** (the notes of 3c, T95). | **Ruled as R122, as recommended.** **The check before a push refuses a new commit whose author or committer is not `git` of `client.json`, with `error.repository.author.unexpected` and `{"commit":<id>}`.** GitHub links a commit to an account by its email, so an agent could publish a commit in the name of a person. Refused: no check, which leaves that open; a send-back to the agent, which needs a third count of 3c (R91). | one-way: an error code |
| D81 | **The order, and the error codes.** | **Ruled as R123, as recommended.** **The order of "The flow after the verification".** Nothing is published before the check of step 4, and the body is built before the push, so that a broken output stops the execution before the push. The new codes: `error.repository.bundle.failed`, `error.repository.bundle.invalid`, `error.repository.secret.found`, `error.repository.author.unexpected`, `error.repository.push.failed` with the last line of Git as `reason`, the code of a failed pr, `error.git_host.pr.failed` by R128, `error.container.read.not_a_file` and `error.container.read.too_large`. Each is stored in `## Error`, and the task becomes `blocked`. | one-way: error codes |
| D82 | **F95, two addresses of one repository.** | **Ruled as R124, as recommended.** **Accept as a known limit.** Two copies cost disk and one more fetch, and each push still reaches the same remote. A key by device and inode holds only for `file://`, and layer 4a brings a network. | two-way: accepting a limit |

## Settled in this plan

Level 3 or two-way, listed for the report.

- **`RepositoryStore` gains `publish`,** which takes the bundle and runs steps 3 to 5 under the lock of the copy that `prepare` holds. Git on the host runs in the copy only (R15).
- **The constants.** `READ_LIMIT_BYTE` (100 MiB), a part of the contract of `read` (R120), lives in `contracts/src/v1/platform.ts`; `PR_BODY_LIMIT` (60,000) joins `client/src/constant.ts` (R82).
- **The fake of GitHub,** `e2e/fake/gh.ts`, gains `pr create`, `pr list` and `pr edit`: it refuses a `--repo` that is not `[HOST/]OWNER/REPO`, as `gh` does (T96), writes each body to a file that the test names, and prints a made-up link.
- **The vocabulary** gains `bundle` ("The file in which the commits of an agent leave its platform."), `annotation` ("Metadata of a task that no selector matches, for example the number of an issue. It is not a label."), `git host` ("The external platform that hosts a repository and its prs, for example GitHub. It is not Git, the program.") and `pr` ("A pull request. The short name is the name in code and in data.").

## Tests, written first

`e2e/client-pr.test.ts`, a new suite in the setup of `e2e/client.test.ts`, with the fake model provider, real Git, Podman and the fake `gh` first in `PATH`. The happy case comes first (`checks/happy-case-first.ts`).

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case. A task with `github.repository` and the annotations `type`, `issue` and `alias`; `client.json` sets the pattern `{annotation.type}/#{annotation.issue}-{annotation.alias}` for the remote; the agent commits one file and writes an output with a one-way and a two-way decision. | `completed`. The remote holds the branch `feat/#7-add-hello` at the commit of the agent, whose parent is the position. `gh` got `pr list` and `pr create` with `--repo github.com/example/repo`, `--base main` and the branch; the body has `## Summary`, `## Decisions` with the one-way decision first, `## Testing` and the line of the ids. The line holds `pr`. The evidence "Pull request" has the link of the pr as its `link`. |
| 2 | Edge case, nothing to publish. A verification that fails; an agent that commits nothing; a task with no `github.repository`. | No push and no `gh` call for the first two, `blocked` and `completed`; the third is pushed to `kanthord/<task id>`, the default pattern, with no `gh` call, `completed`, and its line has no `pr`. |
| 3 | Edge case, a commit that the verification makes, and a verification that resets `HEAD`, are not pushed (F90). | The branch holds the commit that the state check found clean. |
| 4 | Edge case, a secret in the pushed commit: in a file, in UTF-16, in a binary file, in a path (F91, T94, R119). | `blocked` with `error.repository.secret.found`, the remote unchanged, no `gh` call, and no value of a secret in the root. |
| 5 | Edge case, a commit in another identity, and a tree with an entry `.git`. | `error.repository.author.unexpected` and `error.repository.bundle.invalid`; the remote unchanged. |
| 6 | Edge case, a second execution of the same task, and a second task whose annotations give the same branch. | The second execution replaces the branch; `gh` got `pr list`, which the fake answers with the first link, and `pr edit`, not `pr create`. The second task is refused with `error.repository.push.failed`, and the branch keeps the commit of the first task. |
| 7 | Edge case, a push that the remote refuses, a branch that a person pushed to during the execution, and a `gh` that fails. | `error.repository.push.failed` twice, and `error.git_host.pr.failed`, each `blocked`. |
| 8 | Edge case, a pattern that the task cannot fill: a missing annotation, and an annotation that makes a name that Git refuses. | `error.repository.branch.annotation_missing` and `error.repository.branch.malformed`, before the agent starts: the fake model provider got no request. |
| 9 | Edge case, the body: an unclosed `<details>`, a summary of 70,000 characters, a decision over two lines (F92 to F94). | The body holds `&lt;details&gt;`, is at most 60,000 characters and holds the decisions whole, and each decision is one line. |
| 10 | Edge case, a position that is a commit, and a tag. | `--base` is the default branch of the remote. |

No integration or unit test: every case is reached by `client run`. `read` of a FIFO, a link and a file over the limit is reached when the agent replaces the bundle in the container, case 5 if the human wants it.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/platform.ts` | `PlatformFactory.create` gives a `Platform`, and `READ_LIMIT_BYTE` (R120). |
| `contracts/src/v1/agent.ts` | `error.container.read.not_a_file` and `error.container.read.too_large` (D75). |
| `contracts/src/v1/repository.ts` | The five codes of `error.repository.*` of R123 and the two of the branch (R125). |
| `contracts/src/v1/git-host.ts` | New: `GitHost`, `PrInput`, `Pr`, `GitHostKind` and `error.git_host.pr.failed` (R128). |
| `contracts/src/v1/task.ts` | `annotation` (R125). |
| `contracts/src/v1/client.ts` | `repository` with `branch` (R125), and `host` of `git` (R128): `git` of `client.json` becomes `GitIdentity` with `host`. `GitIdentity` of `agent.ts`, which `ContainerPlatformParams` takes, does not change, so the platform gets the name and the email only. |
| `contracts/src/v1/mission.ts` | `EvidenceInput.link` (R127). |
| `contracts/example/*` | `annotation` in one task. |
| `.agents/plans/kanthord/1-file-based-contract.md` | `annotation` of a task; the key `github.repository` of `externals` (R121); an evidence link of an external platform (R127). |
| `.agents/plans/kanthord/3-worker-and-client.md` | The status of 3e; step 9 of "One execution"; the names of "Left to the layer plans"; the rulings of this plan. |
| `docs/vocabulary.md` | `bundle`, `annotation`, `git host` and `pr`. |

`AGENTS.md`, `package.json` and the workflows do not change. No dependency is added: Git, `gh` and the scanner of 2c are there. `gh` is a program on the machine, as Podman is, and no package.

## Steps

1. Run the `dbc` skill on the contracts that 3e builds on. → Done: F90 to F95.
2. Run the trials. → Done on macOS: T90 to T96.
3. The human rules D70 to D82. → Done: R117 to R129.
4. Open the issue, and the branch `feat/#<issue>-branch-and-pull-request` in a worktree under `.dev/`, on `main` after 3d if 3d merged first. → Done: issue #101, on `main` at `789853c`, after 3d.
5. Write `e2e/client-pr.test.ts` and the commands of the fake `gh`. They fail. Commit nothing yet. → Done: the 10 cases fail on the contract commit alone.
6. Run T90 to T95 on `homelab`. A result that differs from this plan goes to the human before step 7. → Done: each result matches.
7. Change the contract: `annotation`, `repository` and `git.host` of `client.json`, `GitHost`, `EvidenceInput.link`, `READ_LIMIT_BYTE`, `PlatformFactory`, the error codes, the examples and the docs of slice 1. Commit it on its own, so that it is green. → Done.
8. Build `read`, the commit of the state check, the pattern of the branch, the bundle, `publish`, the check, the push, `GhGitHost` and the body, until every case passes. Commit the tests with the code that makes them pass. → Done.
9. Run `.dev/dbc/slice-3e/probe.ts` again: the probes of F90 to F94 turn round to the rulings. → Done: 71 of 71 held on macOS.
10. Report in the shape of rule 7, and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases of `e2e/client-pr.test.ts` pass on macOS and on Linux.
- The human approved the contract.
- The pull request is merged.

## What the build found

- **Three rulings of the human during the build, in issue #101.** R130: `git.host` stays optional, and `github` with no entry uses `gh`. R131: the title of a pr is `name` of the task, not redacted again, since whatever enters the system is redacted at its entry or kept in a secure storage behind a reference. R147: `github.repository` takes the SSH form only, `git@github.com:<owner>/<repo>.git` or `ssh://git@github.com/<owner>/<repo>.git`, so that no token can sit in it, and changes R121. The task contract refuses another form with `error.task.externals.malformed_github_repository`. A personal access token comes later, with a git platform that needs one. R147 is the first number after every approved range, since R132 to R146 belong to 3f.
- **The contract commit holds `ContainerPlatform.read`,** since `PlatformFactory.create` now gives a `Platform` and the commit must pass `tsc` on its own.
- **A tree entry `.git` never reaches the bundle:** `read-tree` of the state check refuses it, and the agent gets the send-back of `error.execution.directory.unreadable`. Case 5 uses the entry `.g\u200cit`, which Git on Linux in the container accepts and `fetch.fsckObjects` on the host refuses as `hasDotgit`, so it reaches `error.repository.bundle.invalid`.
- **A second execution of a task follows a `blocked` one only:** a `completed` task cannot move back to `available` (R30 of slice 1). Case 6 makes the first execution `blocked` by a `gh pr create` that fails, which also covers `error.git_host.pr.failed` of case 7; the giver then opens the pr, and the second execution finds it with `pr list` and runs `pr edit`.
- **The detail of `error.repository.secret.found`** holds the path. A path that holds the secret is stored redacted, as every detail of `## Error` is (R75).
- **`error.repository.branch.malformed`** has the detail `{"branch":…}`. `RepositoryStore.requireBranch` runs `git check-ref-format --branch` in the repository directory of the client, before the copy is fetched.
- **The bundle** is written to `<directory>/execution/<execution id>/bundle` on the host, which is never mounted.
- **A stop can kill a push after the remote took the branch.** So before each push the copy records the commit in `refs/kanthord/pushing/<task id>`. At the next push of the task, when the branch that `prepare` fetched holds that commit, `refs/kanthord/task/<task id>` takes it as the lease. A branch that a person or another task pushed never equals it, so the lease of R125 holds.
- **`GitHost.pr` takes no signal.** A pause or a signal stops the worker before and after the call to `gh`, and `gh` runs to its end.
- **`GhGitHost`** runs `gh` with the environment of the client, so that `gh` finds its login, and passes the body on the standard input with `--body-file -`.
- **The pr body** is `## Summary`, `## Decisions` and `## Testing`, each line of a command as `- <command>: passed`, and `None` for an empty list. A summary that is cut ends with the line `The summary is cut here. The whole output is in the evidence "Agent output".`
- **Step 6, the trials on `homelab`** (Debian 13, Podman 6.1.3, Git 2.47.2): T90 to T95 gave the answers of the plan (`.run/trial-slice-3e/*-linux.txt`).
- **DbC.** `.dev/dbc/slice-3e/probe.ts` ran again on the build: 71 of 71 held, in 21 clauses. The probes of F90 to F94 moved to the operation of each fix: the state check names its clean commit, the check before a push of `publish` finds the token in UTF-16 with and without a byte order mark, in a binary blob, in a path and in the target of a link, and `prBodyOf` escapes raw HTML, cuts a long summary and keeps each decision on one line. New clauses cover `read`, the identity of a new commit, a bundle of another commit, `EvidenceInput.link`, `BranchPattern` and `github.repository`. On `homelab` 70 of 71 held: the probe of F95 with the path in upper case needs a file system that ignores case, and on Linux the path is missing.
- **Linux.** `node --run check` passes on `homelab`, 243 tests, the 10 cases of `e2e/client-pr.test.ts` included.

## Known limits

- **A secret that the agent encodes** is not found by the check before a push (R119).
- **A secret in a commit before the pushed one, which a later commit removed, and a secret in a commit message,** are not scanned and are published with the branch (R119, accepted by the human).
- **The branch stays pushed when `gh` fails** (R128). The next execution of the task replaces it.
- **No real `gh` runs in slice 3:** the remote is `file://`, and the pull request goes to the fake (D76, T96). Layer 4a runs the real one.
- **A hook of the remote runs on the host** at each push (T93). The remote belongs to the giver.
- **Two addresses of one repository give two copies** (F95, D82).
- **A synchronous scan of one blob of 100 MiB takes 1.5 seconds** (T94), under half of the grace of 3d.
- **The check before a push holds every changed blob in memory at once,** from one `git cat-file --batch`.
