# Slice 3b: Mission and the first task

Status: built, in issue #89. Planned in issue #76, against `main` at `e7a8aee`, on 2026-12-11. Every decision is ruled: D30 as R70, with R71 to R73 that its discussion added, D31 as R74, D32 as R75, D33 as R76, D34 as R77, D35 as R78, D36 as R79, D37 as R80, D38 as R82, D39 as R83, D40 as R84, D41 as R85, D42 as R86, D43 as R87, D44 as R88, D45 as R89 and D46 as R90, and R81 amends R73. D46 came from the review of pull request #81, and was ruled in issue #82. The rulings are in `3-worker-and-client.md`. Layer 3a was built in #84 before the build started. The plan of 3a, `3a-platform-and-agent.md`, merged in #78 while this plan was ruled; "After the plan of 3a" below says where the two meet. What needs the code of 3a is marked **after 3a**. "What the build found" lists where the build left the plan.

`3-worker-and-client.md` holds the parts, the interfaces, R1 to R45 and the trials T32 to T38 of slice 3. The file-based contract is `1-file-based-contract.md`.

## Result

`node --run client -- run --config <file>` takes one `available` task of a file-based root through `FileMission`. The coder worker fetches the repository of the task into the repository copy of the client, starts a `ContainerPlatform` whose working directory is a `git clone --shared` of that copy, and runs the agent there with the fake model provider. It runs each command of the verification in the same container by `Platform.run`, adds the evidence, stops the platform, closes the execution and releases the task. The task ends `completed`, and `contract validate` accepts the root. A failing command gives `blocked`. A repository binding whose protocol is not `file://` is refused before the agent starts. Two workers never take the same task.

## Why

Layer 3a turns the agent into code: `ContainerPlatform` and `ContainerAgent<T>`. Nothing yet takes a task, writes an execution or runs a verification: slice 1 left "a program that makes a move" to the worker of slice 3. Layer 3b is the smallest end to end client (`AGENTS.md` rule 9), and 3c to 3g build on it.

## What the DbC run showed

Step 2 of the issue ran the `dbc` skill on the contract of slice 1 that 3b changes or builds on: the execution record, `runtime.json` and `moveStatus`, the evidence record and its file links, and `outcomeOf`, with the parser of a repository address that the refusal of R31 reads. Run on `main` at `e7a8aee`, on 2026-12-11. The old probe files ran first and held: `probe-pr-41.ts`, 295 probes, and `probe-old-clauses.ts`, 133 probes. The new probes: `.dev/dbc/slice-1/probe-3b.ts`. Probes: 99. Held: 76. Broken: 23. Invalid: 0. Clauses: 17.

| # | Finding | Severity | Door of the fix | Where 3b settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F60 | The writer of the execution record refuses the error text of a failure: a line `## Heading`, a NUL character, a lone carriage return, a text of whitespace. So `release` cannot always end its execution. The schema in memory accepts what the writer refuses. | gap | one-way | D32 |
| F61 | A verification evidence cannot be named after a command of more than 200 characters, which the task accepts. | gap | two-way | D40 |
| F62 | A redacted verification command is no longer a command of its task: `validate` refuses the evidence with `error.evidence.verification.unknown_command`, and `outcomeOf` gives `blocked` with no error. R26 does not say whether `name` and `verification.command` are redacted. | gap | one-way | D31 |
| F63 | The redaction misses in a JSON line a secret of kind 13 that it finds in the same text outside JSON: 7 of the 53 cases of `e2e/support/secret-case.ts`, for example `STRIPE_SECRET: <value>`. The session file and the file of the events are JSON lines, and R25 of slice 2 counts on this redaction for `tool_execution_update`. | gap | two-way | D31 |
| F64 | `FILE://`, `SSH://` and `HTTPS://` are accepted with the protocol in lower case, and Git reads each one as the transport helper `git-remote-FILE`, `git-remote-SSH` or `git-remote-HTTPS`. The check of R31 would let `FILE://` through. | breach | one-way | D33, D37 |
| F65 | The examples keep the output of each verification command in `content`, where R41 of slice 1 puts it in a linked file. | breach of an example | two-way | D33 |
| F66 | An empty directory under `file/` is accepted after its execution ended. | gap | one-way to refuse | D44 |
| F67 | `Selector.parse` drops the key `__proto__` without an error, so `{"__proto__":"x"}` becomes `{}`, which matches every task. | gap | two-way | D34 |

What held: an execution with an error is `blocked` also with no command; a lock directory and a temporary runtime file with a dot name are ignored in the record directory of a task, also as a symbolic link, and `lock` with no dot is refused; acquire must write the status before the execution, and release the end before the status, because each other order is refused; a pause before the end, and a release that finds `paused`, keep the root valid; an evidence or a file that an ended execution does not list is refused; each move of the worker of 3b, and its refusal from a pair that the moves cannot reach; an empty or cut runtime file, and `__proto__` in it, are error codes; a JSON line stays JSON after the redaction, for each kind of the scanner; `error.repository.protocol.refused` has the scoped form; Git reads a `file://` address that the parser accepts as the same path, and the parser refuses `file://localhost`, a host and a space that is not encoded, which Git accepts.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## Trials

They ran on 2026-12-11. macOS: Podman 5.5.1, Git 2.50.1, Node 24.15, the image of the E2E tests built from `agent/Containerfile`. Linux, on `homelab` (R45): Debian 13, Linux 6.12, rootless Podman 6.1.3, Git 2.47.2, Node 24.17, and an image of the same base with `git`, `ripgrep` and `ca-certificates`, because `homelab` has no checkout of this repository. Git in both images is 2.39.5. The scripts and their output are in `.run/trial-slice-3b/`.

| # | Trial | macOS | Linux |
| - | ----- | ----- | ----- |
| T60 | **A lock whose holder died (R20).** A holder takes the lock of a task and is killed by `SIGKILL`. After the age of a stale lock, 16 processes start at the same moment: each one takes the lock, writes `executing` when it reads `available`, and removes the lock. The lock is a directory `.lock` with a file `owner.json` (`token`, `pid`, `at`), made under a draft name and renamed into place. A taker that finds a lock older than the age first makes `.lock-break-<token of the stale lock>` with `mkdir`, checks that `.lock` still holds that token, and only then removes it. 30 rounds with an age of 1 second, and 5 rounds with a holder that lives but holds twice the age. | Each of the 30 rounds: one writer, one break, no two holders inside at once, no name left in the directory. The holder that lived too long lost its lock, and found it at its release. | The same. |
| T60a | The first form of the take-over, refused: rename `.lock` to a name of the taker, check the token, and rename it back when it was a live lock. | In 20 rounds: 3 times two holders inside at once, and 22 renames back that failed. | Not run: the first run on macOS refused it. |
| T61 | **`git clone --shared` in a container,** the repository copy mounted read-only at `/repository`, the working directory read-write at `/work`. The copy is bare, with the refspec `+refs/heads/*:refs/heads/*`, and the settings of T62. The position is resolved on the host, in the copy, to a commit. | `git clone --quiet --shared --no-checkout /repository /work`: exit 0 in 213 ms. `git checkout --detach <commit>`: exit 0, `HEAD` is the position, and the alternates file names `/repository/objects`. A commit of the agent: exit 0. A write to the copy: `Read-only file system`. A push to it: refused. `/repository` is owned by uid 0 in the container, which is uid 0: Git 2.39.5 gives no "dubious ownership". On the host, `.git` of the working directory is owned by the user. A second container with the copy at the same target reads the commit of the agent. With the copy at another target: `Failed to traverse parents of commit`. | The same, in 108 ms. Rootless Podman maps the user to uid 0 in the container, and the host sees uid 1000. `podman rm --force` of a container whose main process is `sleep` waited 10 seconds for `SIGTERM`, as T32 found: `--init` avoids it. |
| T62 | **The repository copy never deletes an object (R15).** A shared working directory stands on a commit of a side branch. The remote deletes the branch and moves `main` back, and the copy fetches with `--prune`. Then six commands that delete objects run in the copy, with the default settings and with `core.repositoryformatversion=1`, `extensions.preciousObjects=true`, `gc.auto=0` and `maintenance.auto=false`. | Default: `git gc --auto` keeps the object, because it is younger than two weeks. `git gc --prune=now`, `git repack -a -d`, `git prune --expire=now`, `git maintenance run --task=gc` and `--auto` remove it, and `git log` in the working directory fails with `fatal: bad object HEAD`. With the settings: the object stays after each command. `git repack -a -d` fails with `cannot delete packs in a precious-objects repo`, `git prune` with `cannot prune in a precious-objects repo`, and the gc commands do nothing. The working directory still reads its commit. A later fetch: exit 0. | The same, with Git 2.47.2. |
| T63 | **The verification by `podman exec`,** with `--workdir /work` and `sh -c <command>`, in a container started with `--init` and `sleep infinity`. | Output and exit code come back for exit 0, 1 and 3. A command that is not found gives 127 and the line of `sh`. `kill -9 $$` gives 137. A NUL byte and the byte `0xff` come back as they are. 10 MiB of output in 143 ms. A child that keeps the standard output open does not hold the exec: it ends in 95 ms. With no `--interactive` the standard input is closed. A variable of the host does not reach the command. One exec costs 94 to 108 ms. `exit 125` of the command gives 125, and an exec on a stopped container also gives 125, with `Error: can only create exec sessions on running containers`. A removed container: 125. | The same, with 122 to 202 ms for one exec. **An exec on a stopped container gives 255, not 125.** A removed container: 125. So the exit code alone cannot tell a failure of Podman from the command. |
| T64 | **What the host reads and runs.** (a) Host Git with `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, `-c protocol.allow=never -c protocol.file.allow=always`, on six addresses. (b) The container plants a symbolic link in a read-write mount, `/session/session.jsonl` to a file of the host, and the host reads the path. | (a) `file://` works. `FILE://`, `ext::`, `SSH://`, `https://` and the short SSH form each end with exit 128 and `transport '<name>' not allowed`, and the command of `ext::` did not run. (b) `readFileSync` read the file of the host. An open with `O_NOFOLLOW` gave `ELOOP`. | The same. |
| T65 | The time of the redaction on the host, on JSON lines of an ordinary output with one secret every 10,000 lines. | 4 MiB: 124 ms as one text, 304 ms value by value. 64 MiB: 1.6 s and 4.5 s. | Not run: a time on one machine is enough to size a limit. |

### Not tried

- **A network file system** for the root or the client directory. The lock of T60 needs an atomic `rename` and `mkdir`.
- **Two fetches into one copy at the same time,** and a remote over a network. Layer 3f, with several workers on one copy, and layer 4a, with a hosted remote.
- **The real `ContainerAgent` of 3a** with the copy mounted. After 3a.

## Scope

In scope:

- `contracts/src/v1/mission.ts`: the interfaces `Mission`, `MissionExecution` and `MissionEvidence`, and `OpenInput`, `EvidenceInput`, `EvidenceFile`, `CloseInput`, `ReleaseInput` and `PlatformKind`, with their zod schemas (R70).
- `contracts/src/v1/client.ts`: the schema of `client.json`.
- The execution record gains `worker_id` and `platform` (R24, R76), with the rules of `validate` and the examples.
- The error codes of the table under "Error codes".
- The fix of F64 in `contracts/src/v1/repository.ts`, and the examples in the form of R41 (F65), in the same contract commit.
- `client/`, a new workspace package `@kanthord/client`: the command `client run --config`, the client, the factory of platforms, the coder worker, `FileMission`, the lock of a task, the repository copy and the list of constants.
- `Platform.run` of `ContainerPlatform` (R43), the mount of the repository copy and the output directory, and the clone of the working directory, in `agent/`.
- `FileOutputSource<T>` and the read of the output file by `run` (R8, R55 of 3a).
- `e2e/client.test.ts`, and new cases of `e2e/contracts.test.ts` and `e2e/gate.test.ts`.

Out of scope:

- `heartbeat`, a stop, a pause and the limit of time (3d). A verification command that never ends holds the client until 3d.
- The send-back of an output file and the state check (3c). Before 3c, every verdict other than `finished` ends the execution at once (D42).
- The commit of the agent, the bundle, the push and the pull request (3e). So `git` of `client.json` waits (D34).
- A client that stays, `client stop`, and several clients on one directory (3f).
- A message (3g).
- A credential, and every protocol but `file://` (R31).
- The variant of an execution (R25).

## After the plan of 3a

The plan of 3a merged in #78, with R46 to R56. Where it meets this plan:

| Point | The plan of 3a | This plan |
| ----- | -------------- | --------- |
| `CommandOutput` | R54: `{ status, stdout, stderr }`, and "the plan of 3b adds its rules, and a shape that it rules first wins". | R85 rules first: `{ exitCode, stdout, stderr, cutByteCount, durationMs }`. `exitCode` is the name of the evidence (`exit_code`), and `status` is the term of a task (`docs/vocabulary.md`). The build of 3a writes the shape of R85. |
| The output | R55: `Output` holds its `verdict`; `OutputSource<T>`; `FileOutputSource<T>`, which holds the open of 2g; the form of 2e is `CoderOutput`, with `coderOutputDefinition`; 3b builds the file source and the read of the output by `run` (R8). | In scope of 3b. The worker passes `coderOutputDefinition`, reads `output.verdict` (D42), and writes `output.md` of the evidence from the output that `run` gave (R84). |
| Where the interfaces live | R53: `contracts/src/v1/platform.ts`. | `PlatformKind` lives there, and `Platform` gains `readonly kind: PlatformKind` and the check of R72 in the contract commit of 3b. |
| `Llm` | R52: one schema, `model`, `variables` and `base_url`, for `client.json` and `run`. | `client.json` uses it, and `variables` is a required list that can be empty (R77). |
| The events | R46: `RunInput.event`, an optional `Writable`. | The worker passes a stream of `event.jsonl` in the client directory (R84). |
| The parameters of a platform | `ContainerPlatformParams`: `name`, `directory`, `session`, `mounts`, `network`. | 3b adds the repository copy and the output directory, with the targets of R83. |
| The container | Its main process is `sleep infinity` under `--init`. | As R83 asks. |
| A method not built yet | R49: `ContainerPlatform` implements `Omit<Platform, "run" \| "read">`. | 3b widens it to `Omit<Platform, "read">`, with `run` (R85). |

## The contract

### `Mission` (D30, ruled as R70 to R72)

For `contracts/src/v1/mission.ts`. `execution.heartbeat` joins with layer 3d, which builds it (R73). A zod schema checks each input, and `FileMission` refuses the rest with `error.mission.input.invalid`.

```ts
export const PlatformKind = {
	container: "container",
} as const;
export type PlatformKind = (typeof PlatformKind)[keyof typeof PlatformKind];

export const OpenInput = z.strictObject({
	taskId: idOf("task"),
	platform: z.enum(PlatformKind),
});
export type OpenInput = z.infer<typeof OpenInput>;

export const EvidenceFile = z.strictObject({
	source: AbsolutePath,
	pathname: Pathname,
});
export type EvidenceFile = z.infer<typeof EvidenceFile>;

export const EvidenceInput = z
	.strictObject({
		executionId: idOf("execution"),
		name: asLine(trimmed().min(1)),
		verification: Verification.optional(),
		file: EvidenceFile.optional(),
	})
	.refine(
		(input) => input.verification !== undefined || input.file !== undefined,
		{ message: "missing_without_link", path: ["file"] },
	);
export type EvidenceInput = z.infer<typeof EvidenceInput>;

export const CloseInput = z.strictObject({
	executionId: idOf("execution"),
	error: z.instanceof(KanthordError).optional(),
});
export type CloseInput = z.infer<typeof CloseInput>;

export const ReleaseInput = z.strictObject({
	taskId: idOf("task"),
});
export type ReleaseInput = z.infer<typeof ReleaseInput>;

export interface MissionExecution {
	open(input: OpenInput): Promise<Execution>;
	close(input: CloseInput): Promise<Execution>;
}

export interface MissionEvidence {
	add(input: EvidenceInput): Promise<void>;
}

export interface Mission {
	acquire(selector: Selector): Promise<Task | undefined>;
	readonly execution: MissionExecution;
	readonly evidence: MissionEvidence;
	release(input: ReleaseInput): Promise<Outcome>;
}
```

- **`Selector`** is the one of `label.ts`, **`Outcome`** the one of `outcome.ts`, and **`Task`** and **`Execution`** are the records. **`Verification`** is the map of an evidence, `command`, `exit_code` and `duration_ms`, which `evidence.ts` holds and the contract commit exports. **`Pathname`** follows R91 and R92 of slice 2: relative, and no part empty, `.` or `..`. **`AbsolutePath`** is an absolute path of the host. Both are new schemas of the contract commit: the check of R91 lives today inside `checkOutputFile`. `PlatformKind` lives in `contracts/src/v1/platform.ts` (R53 of 3a), so that `execution.ts` and `mission.ts` both import it.
- **The order** is `acquire`, `execution.open`, `evidence.add`, `execution.close`, `release` (R70). Each write that reads or writes the status is under the lock of the task, and each write is by a rename (R36 of slice 1).
- **`acquire(selector)`** gives the next `available` task whose label holds the selector, in the order of the task ids, or `undefined`. Under the lock it reads the root again and moves the task from `available` to `executing` with `moveStatus`. A task that another worker took in between is skipped. The worker calls it only when it is ready (R72).
- **`execution.open({ taskId, platform })`** writes the execution record under a dot name and renames it: `worker_id` of the worker of this `FileMission` (R24), `started_at` and `platform`. It refuses a task that is not `executing`, for example one that the giver paused after `acquire`, with `error.mission.task.not_executing`, and, by the same rule, a task whose last execution still runs, with `error.mission.execution.running` (R64 of slice 1).
- **`evidence.add(input)`** copies the file `source`, redacted (D31), to `execution/<id>/file/<pathname>`, writes the evidence record with the link of R80 of slice 1, and then the execution record that lists it (R71). The name is cut to its first 200 characters (F61). When a write fails after the copy, it removes the copy, so that an ended execution never holds a file that no evidence links (the DbC run). It refuses an execution that is closed with `error.mission.execution.unknown`. It refuses a `pathname` that an evidence of the same execution already holds, or a pathname below or above one, with `error.mission.input.invalid` and `{"path":["file","pathname"]}`, and keeps the linked file (R99). It refuses on every machine a `pathname` whose part names a file or a directory of the same directory under `file/` in another case or Unicode form (R115). A source that is missing, a directory or not readable is `error.mission.input.invalid` with `{"path":["file","source"]}`, and a `pathname` that the file system refuses for its name, a part over 255 bytes for example, the same code with `{"path":["file","pathname"]}` (F88). A refused file leaves no directory that it created under `file/`, so a later `pathname` is judged only by the files that evidences hold. A failure of the machine, `EIO` or `EMFILE` for example, stays a system error.
- **`execution.close({ executionId, error })`** lists every evidence of the execution that the root holds, and writes `ended_at` and `## Error` (D32). The end comes before the move of `release` (the DbC run: the other order is refused).
- **`release({ taskId })`** reads the last execution of the task, computes its outcome with `outcomeOf`, and moves the task: `executing` to the outcome; `paused` to `completed` when the outcome is `completed` (R64 of slice 1); no move for `paused` with `blocked`, nor for any other status. It refuses a task whose last execution still runs with `error.mission.execution.running`, and a task with no execution, or whose last execution another worker opened, with `error.mission.task.not_held` (R70).
- **`Platform` gains `readonly kind: PlatformKind`, and the factory a check of a kind that runs before `acquire` (R72).** The plan of 3a holds neither, so the contract commit of 3b adds them to `contracts/src/v1/platform.ts` (R53 of 3a).

### What `evidence.add` redacts (D31, ruled as R74)

- `evidence.add` redacts the file that it copies into the store. It does not redact `name` nor `verification.command`: both are copies of the task record, which the giver wrote and the root holds already, and a redacted command is no longer a command of its task (F62). `execution.close` redacts the text of `## Error` (R26).
- A file is redacted in two steps (R148). A line that is JSON is parsed, each text in it is redacted with `redactSecret`, and the line is written again with `JSON.stringify`, so the scanner reads the text that the agent saw (F63). Then the whole text is redacted with `redactSecret`, so that a secret that spans lines, a private key block for example, is found (F110). The redaction still runs once, and no scan runs after it (R26). It cost 4.5 seconds for 64 MiB (T65) line by line, and costs 667 ms for 4 MiB of lines of JSON in two steps (R148).
- `evidence.add` takes the path of a file in the evidence directory of the worker, which no container mounts (R71). A file that an agent can write is read only with the open of R91 of slice 2, which refuses a symbolic link at every level below a directory that the worker trusts. T64 shows why: a link that the container plants in a read-write mount makes a plain read on the host return a file of the host. In 3b the only such read is the output file, by `FileOutputSource<T>`, which holds that open (R55 of 3a), and the worker writes `output.md` of the evidence from the output that `run` gave. So 3b exports no `readAgentFile`: the export comes with its first other caller, under that name (R74, R84).

### The execution record (D33, ruled as R76)

`worker_id` and `platform` enter in one contract commit, with the examples (R24, R72, R76). The version stays 1, because no root is published yet (as R40 argues).

```markdown
---
version: 1
id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
task_id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
worker_id: worker_01KBTWEZ7Q4M2N8P5R3S6T9VWX
platform: container
started_at: 1765094400000
ended_at: 1765095240000
evidence:
  - evidence_01KBTWG4M7A2C9X6V3B8N5K1ZD
---

## Error
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `worker_id` | frontmatter | string | `TEXT` | Required. `worker_<ulid>`. `validate` checks the form only (R24). |
| `platform` | frontmatter | string | `TEXT` | Required. One of `PlatformKind`: `container`. `execution.open` writes it with the kind that the worker picked before `acquire` (R72). |

- The same commit fixes F64: `parseRepository` refuses an address whose scheme is not in lower case, with `error.repository.address.malformed`.
- The same commit puts the examples in the form of R41 (F65): the output of each verification command moves to `execution/<id>/file/verification/<n>.txt`, linked by its evidence, and `## Content` is empty. The samples of `1-file-based-contract.md` follow.

### `## Error` (D32, ruled as R75)

`execution.close` takes the error as a `KanthordError`, never as a free text. It writes `## Error` as the code on the first line, and the detail on the second line as one line of JSON, when the detail is not empty:

```markdown
## Error

error.repository.protocol.refused
{"protocol":"ssh"}
```

`JSON.stringify` escapes a line feed, a carriage return and a NUL character, and a line of JSON never starts with `## `, so the writer always accepts the text (F60). R54 of slice 1 then needs no replacement: no heading line reaches `## Error`. A text that does not fit, a stack trace for example, goes into a file that an evidence links. A reader takes the code from the first line.

### `client.json` (D34, ruled as R77)

Proposed for `contracts/src/v1/client.ts`, as a strict zod schema with names in snake_case (R27):

```json
{
	"version": 1,
	"directory": "client",
	"mission": { "kind": "file", "root": "root" },
	"llm": {
		"model": "anthropic/claude-sonnet-4-6",
		"variables": ["ANTHROPIC_API_KEY"],
		"base_url": "http://fake:8080"
	},
	"platform": {
		"container": { "network": "kanthord" }
	},
	"worker": [{ "kind": "coder", "selector": { "worker": "coder" } }]
}
```

| Key | Rule |
| --- | ---- |
| `version` | `1`. |
| `directory` | Required. The directory of the client. A relative path is read from the directory of `client.json`, not from the working directory of the process, so one file gives one place wherever it runs. |
| `mission` | Required. `kind` is `file`, the only kind, and `root` is a path, read as `directory` is. |
| `llm` | Required. `model`, `variables` and the optional `base_url`, in the form of 3a (R30). `variables` is required and is a list, which can be empty: a writer always writes it, `[]` when no variable is needed, and a missing key or another type is refused (R77). **After 3a.** |
| `platform` | Required. A map with one key for each kind, and at least one key. The schema knows each kind as an optional key, so a new kind adds a key and the rule stays. The client of 3b needs `container`. An empty map is refused with `error.client.platform.missing`, not with `error.client.config.invalid` (R77, R90). `container.network` is optional. |
| `worker` | Required, and can be empty: a person can set up a client with no worker. Each one is `{ "kind": "coder", "selector": <selector> }`. Only a command that needs a worker checks the list: `client run` refuses an empty list with `error.client.worker.missing` (R77). |

- **`git` is not in 3b.** No program of 3b commits: the agent commits in 3c, where the state check needs it, and the worker pushes in 3e. A layer builds only what a program of that layer calls (R43). Layer 3c adds `git` with the commit, in its contract commit: a required `{ "name", "email" }` (R96 of slice 3, `3c-the-guardrails.md`).
- **The key `__proto__` is refused in every map** with `error.client.config.invalid`, with the check that the reader of a record file runs before its schema (F67). The package exports that check for both.
- The image is no key: every task runs in the image of the agent, as today, and `KANTHORD_AGENT_IMAGE` still names another one for the tests (see "Details").

### `client run` (D35, ruled as R78)

```
node --run client -- run --config <file>
```

- It reads `client.json`, starts each worker, and each worker takes tasks until `acquire` gives nothing. When every worker got nothing, the client stops each worker and exits.
- It prints one line of JSON on the standard output for each execution that ended: `{"task_id":"task_<ulid>","execution_id":"execution_<ulid>","outcome":"completed"}`, with `blocked` for the other outcome. It prints nothing when no task matched.
- **Exit 0** when the client ran to its end, whatever the outcomes, `blocked` included, also when some workers were not ready, as long as one was. **Exit 1** when the client could not do its work: `client.json` is missing or breaks its schema, no worker or no known platform (R77), the root breaks the contract, a write to the root failed, or no worker was ready (R72). **Exit 2** with the usage text for a command line that it does not know.
- **The standard error** holds one line for each error, in the form of `validate`: `<file>: <code> <detail as JSON>`, and the reason of each worker that was not ready.

### Error codes (D36, ruled as R79)

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.repository.protocol.refused` | The repository binding has a protocol other than `file` (R31). The agent never starts. | `{"protocol":<protocol>}` |
| `error.repository.binding.missing` | The task has no repository binding. The coder worker needs one. | none |
| `error.repository.fetch.failed` | Git on the host failed to clone or fetch into the repository copy. | `{"reason":<last line of Git>}`, redacted |
| `error.repository.position.missing` | The position is not a branch, a tag or a commit of the copy after the fetch. | `{"position":<position>}` |
| `error.repository.clone.failed` | The shared clone or its checkout failed in the platform. | `{"reason":<last line of Git>}` |
| `error.worker.execution.unexpected` | The worker met an error that is no `KanthordError`. Its stack goes into a file that an evidence links. | `{"name":<name of the error class>}` |
| `error.client.config.missing` | `client.json` cannot be read. | `{"file":<path>,"reason":<system code>}` |
| `error.client.config.invalid` | `client.json` is no JSON map, or breaks its schema. | `{"file":<path>,"path":[<keys>]}` |
| `error.client.platform.missing` | `client.json` names no platform kind that the client knows how to run: in 3b, an empty `platform` map (R90). | `{"file":<path>}` |
| `error.client.worker.missing` | `client run` finds no worker in `client.json`. | `{"file":<path>}` |
| `error.mission.input.invalid` | An input of `Mission` breaks its schema: a bug of the caller. | `{"path":[<keys>]}` |
| `error.mission.execution.unknown` | `evidence.add` or `execution.close` names an execution that does not run. | `{"execution":<id>}` |
| `error.mission.execution.running` | `execution.open` or `release` finds the last execution of the task still running. | `{"execution":<id>}` |
| `error.mission.task.not_executing` | `execution.open` finds the task in another status than `executing`. | `{"task":<id>,"status":<status>}` |
| `error.mission.task.not_held` | `release` finds no execution of the task, or one that another worker opened. | `{"task":<id>}` |

A failure of Podman during `Platform.run` keeps the codes of 3a, `error.container.engine.unavailable` first: T63 shows that the exit code of `podman exec` cannot tell it from the command, so `ContainerPlatform.run` asks Podman, after an exit code that is not 0, whether the container still runs.

## The client directory

The directory of the client is never published. Level 3: its layout can change with no change of a contract.

```
<directory>/
  worker.json                     the id of each worker, by its place in client.json
  repository/<key>.git            one bare repository copy for each repository address
  execution/<execution id>/
    work/                         the working directory, mounted at /work
    output/                       the output directory, mounted at /output
    session/                      the session directory, mounted at /session, never published (R84)
    event.jsonl                   the events of the agent run, written by the worker, never published (R84)
    evidence/                     the evidence files of the worker, never mounted (R71)
```

- **`worker.json`** holds `{"version":1,"worker":["worker_<ulid>", ...]}`. A worker takes the id at its place in `worker` of `client.json`, and a new place gets a new id. So a restart keeps the ids (R24).
- **`<key>`** is the first 16 hexadecimal characters of the SHA-256 of the address, without the position. Two bindings of one repository share one copy.
- **The repository copy (R15, T61, T62).** The first use clones it with `git clone --bare`. Then it sets `remote.origin.fetch` to `+refs/heads/*:refs/heads/*`, `core.repositoryformatversion` to 1, `extensions.preciousObjects` to `true`, `gc.auto` to 0 and `maintenance.auto` to `false`. Git itself then refuses to delete an object (T62). Each task fetches the branches and the tags, and resolves its position to a commit with `git rev-parse --verify --end-of-options <position>^{commit}`.
- **Host Git (T64).** Every command of Git on the host runs in a copy only (R15), with `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_TERMINAL_PROMPT=0` and `-c protocol.allow=never -c protocol.file.allow=always`. So Git itself refuses every transport but `file`, behind the refusal of R31, and a setting of the person who runs the client cannot rewrite an address (D37, ruled as R80).
- **The lock of a copy** is in the memory of the client in 3b: one client process uses one directory, and its workers share the lock. Layer 3f keeps the process id of the client in its directory, and decides how two processes share one.

## One execution in 3b

The steps of "One execution" of `3-worker-and-client.md` that 3b builds, with what each one gives when it fails. Every failure after `execution.open` ends the execution by `execution.close` with its error, and `release` makes the task `blocked`.

1. **Ready.** The factory picks the first platform kind that can run: Podman answers, and the image and the network exist. None: the worker takes no task, and the client reports why (R72).
2. **Acquire.** `mission.acquire(selector)`. Nothing: the worker returns `undefined`.
3. **Open.** `mission.execution.open({ taskId, platform: kind })`. A task that the giver paused after `acquire`: `error.mission.task.not_executing`, and the task stays `paused` with no execution (R79). The worker calls neither `close` nor `release`, and the client prints no line for it.
4. **Refuse.** No repository binding: `error.repository.binding.missing`. A protocol other than `file`: `error.repository.protocol.refused`. No container is created.
5. **Fetch.** Under the lock of the copy: clone or fetch, then resolve the position. `error.repository.fetch.failed`, `error.repository.position.missing`.
6. **Platform.** The factory creates the `ContainerPlatform` of the picked kind with the name, the four mounts and the network, and calls `start()`. The platform clones the working directory in its container: `git clone --quiet --shared --no-checkout /repository /work`, then `git checkout --quiet --detach <commit>` (T61). How a repository gets into a platform is the matter of the platform (R15). The codes of 3a, and `error.repository.clone.failed`. The client does not try another kind (R72).
7. **Agent.** `platform.agent({ output: coderOutputDefinition })` and `run({ prompt, output: "output.md", llm, event })`, where `event` is a stream of `event.jsonl` (R46 of 3a). `ContainerAgent` binds the definition to a `FileOutputSource` on the output directory, which 3b builds (R55 of 3a).
8. **Verdict (D42, ruled as R86).** `run` throws the codes of an output file: `error.output.verdict.incorrect`. The output holds a blocker: `error.output.verdict.blocker`. Remaining work: `error.output.verdict.remaining`. Each one ends the execution at once, with no send-back and no verification. Layer 3c adds the send-back of `incorrect`.
9. **Verification.** For each command, in the order of the task: `platform.run(command)` in `/work`, with the standard error joined to the standard output (D40), then `mission.evidence.add` with its `verification` and its output file. A command that fails does not stop the next one: each command gets its evidence.
10. **Stop and evidence.** `platform.stop()`, then `mission.evidence.add` for the output file, when `run` gave an output (D40, R86). The session file and the events stay in the client directory (R84).
11. **Close.** `mission.execution.close({ executionId, error })`. A failure of steps 4 to 10 comes here, after the stop of the platform and the evidence that exists.
12. **Release.** `mission.release({ taskId })`, and the client prints its line.

### The name and the mounts (D39, ruled as R83)

- **The name of the agent run** is the execution id with `-` in the place of `_`: `execution-01KC4Z7A9B2C3D4E5F6G7H8J9K`, 36 characters. `Name` of the contract refuses `_` and allows 64 characters.
- **The mount targets.** The repository copy at `/repository`, read-only. The working directory at `/work`, read-write, as `MountTarget.directory` today. The output directory at `/output`, read-write, a mount of its own (R88 of slice 2). The session directory at `/session`, read-write, as `MountTarget.session` today. `/repository` and `/output` join `MountTarget` and the system targets of the agent, so that a mount of a caller cannot take them (R31 of slice 2). A working directory needs its copy at the same target in every container that opens it (T61), so the target is a constant. The plan of 3a names no output directory, so `/output` stands.
- The container starts with `--init`, so that a stop does not wait 10 seconds for `SIGTERM` (T61, T32), as the plan of 3a rules.

### `Platform.run` and `CommandOutput` (D41, ruled as R85)

```ts
export interface CommandOutput {
	exitCode: number;
	stdout: string;
	stderr: string;
	cutByteCount: number;
	durationMs: number;
}
```

- `ContainerPlatform.run(command)` runs `podman exec --workdir /work <name> sh -c <command>`, with no `--interactive` and no variable (T63). It decodes each stream as UTF-8.
- **Each stream keeps its last `COMMAND_OUTPUT_LIMIT_BYTE` bytes, 4 MiB.** The end of an output is where a test runner prints its failures and its summary. `cutByteCount` counts the bytes that were dropped from both streams. 10 MiB took 143 ms (T63), and 4 MiB redacts in 0.3 seconds (T65).
- `durationMs` is the time of the exec, measured by the platform.
- After an exit code that is not 0, the platform asks Podman whether the container runs. When it does not, it throws `error.container.engine.unavailable` (T63: 125 on macOS, 255 on Linux).
- R54 of 3a wrote `{ status, stdout, stderr }` and let a shape that 3b rules first win: this shape wins (see "After the plan of 3a").

### The prompt of the coder worker (R28 of slice 2)

The worker writes it from the task. A section is left out when it is empty. The text is an internal of the worker (level 3), and the E2E test checks that the first request to the fake holds the requirement, the criterion, each command and the path of the output file.

```markdown
You work on one task, in the Git repository at /work. When you finish, the worker runs the verification of the task in /work, in the same container.

# Task: <name>

## Requirement

<requirement>

## Criterion

<criterion>

## Verification

The task passes when each of these commands exits with 0 in /work:

- <command>

# Output file

Before your last answer, write the file /output/output.md in this form. Keep every heading, and leave a section empty when it has nothing to say.

---
version: 1
---

## Summary

What you did.

## Decision

- one-way: a decision that is costly to undo
- two-way: a decision that one small change undoes

## Remaining

What is left to do.

## Blocker

What stops you, and what you need.

## Suggestion

What a follow-up task should do.

When Remaining or Blocker is not empty, the worker runs no verification, and the task waits for its giver.
```

With an empty verification list, the section says: "The task has no command. The worker reads the output file only." Layer 3c adds the section `Commit` after `Verification`: the agent commits its work in `/work` before its last answer, with `git` of `client.json` (`3c-the-guardrails.md`).

## Decisions, all ruled

| # | Decision | Ruling | Door |
| - | -------- | ------ | ---- |
| D30 | The contract of `Mission` | **Ruled as R70, R71 and R72, with the changes of the human:** `acquire`, `execution.open`, `evidence.add`, `execution.close` and `release({ taskId })`; no `Assignment`; an evidence is stored as a link; the platform is picked before `acquire`, and `platform` is required. R73 rules the lease limit and the liveness for 3d and slice 7. | one-way: a contract (level 2) |
| D31 | What `evidence.add` redacts, and how the worker reads a file that the agent wrote | **Ruled as R74, as recommended, with the name `readAgentFile`, and changed by R84.** It redacts the file, and not `name` nor `verification.command` (F62). It redacts a file line by line, a line of JSON value by value (F63). A file that the agent can write is read only with the open of R91 of slice 2 (T64); in 3b only `checkOutputFile` reads one, so the export `readAgentFile` waits for its first other caller (R84). Refused: to redact the command, which breaks the link to the task; to read a path that the agent can write with a plain read, which T64 shows reads a file of the host through a link that the agent planted. | one-way: a security boundary (R26) |
| D32 | The text of `## Error` (F60) | **Ruled as R75, as recommended.** The code on the first line, and the detail as one line of JSON on the second. Never a free text. The writer always accepts it, and a reader takes the code from the first line. A long text goes into a linked file. Refused: a free text with a rule that replaces a heading, a NUL character and a lone carriage return, which still leaves a text of whitespace and gives every reader a text to parse. | one-way: a stored data format |
| D33 | The columns `worker_id` and `platform`, and the contract commit | **Ruled as R76, as recommended.** As under "The execution record": `platform` is one of `PlatformKind`, and required (R72). One contract commit holds the two columns, the fix of F64, the examples in the form of R41 (F65), `mission.ts`, `client.ts` and the error codes. The version stays 1. Refused: `platform` as a free text, which lets two spellings of one kind into the root. | one-way: a stored data format |
| D34 | The schema of `client.json` | **Ruled as R77, with the changes of the human: `variables` always a list, `platform` not empty, `worker` can be empty.** As under "`client.json`": strict, paths read from the directory of the file, `__proto__` refused in every map (F67), and no `git` before 3c. Refused: paths read from the working directory of the process, which give one file two meanings; `git` in 3b, which no program of 3b reads. | one-way: a contract |
| D35 | The output and the exit codes of `client run` | **Ruled as R78, as recommended, with exit 1 when no worker was ready.** One line of JSON for each ended execution. Exit 0 when the client ran to its end, whatever the outcomes; 1 when it could not run; 2 for the usage. The outcome of a task is in the root, and the line lets a script follow it (P7). Refused: exit 1 when a task ends `blocked`, which mixes a failure of the client with a result of the work. | one-way: the output of a command |
| D36 | The error codes of 3b | **Ruled as R79, as recommended.** The fifteen codes of the table under "Error codes". `error.repository.protocol.refused` as R31 proposed, with the protocol in its detail. | one-way: error codes |
| D37 | How host Git refuses a transport (F64, T64) | **Ruled as R80, as recommended.** Both: `parseRepository` refuses a scheme that is not in lower case (F64), and every host Git runs with `protocol.allow=never`, `protocol.file.allow=always` and no system or global setting. The first keeps the rule of the parser, the second makes Git refuse every transport but `file` behind the check of R31. Layer 4a, which removes the refusal of R31, allows the transport of its remote by the same setting. Changed by R36 of slice 4: the row `ssh` adds `protocol.ssh.allow=always` and runs `ssh` in batch mode. | one-way: a security boundary |
| D38 | The lock of a task, and the list of constants (R17, R20) | **Ruled as R82, as recommended. The lock is the file-based form of one atomic change (R81).** The lock of T60: `task/<id>/.lock`, made under `.lock-draft-<token>` with `owner.json` (`token`, `pid`, `at`) and renamed into place; a stale lock is broken under `.lock-break-<token>` after a check of the token; a holder checks its token before it removes the lock. The age of a stale lock is `LOCK_STALE_AGE_SECOND`, 30. A hold is a few milliseconds, so 30 seconds only delays a worker after a crash, and a holder loses its lock only when its machine stalls longer (T60). The constants live in `client/src/constant.ts`, in the form `UPPER_SNAKE_CASE` that R17 names: `LOCK_STALE_AGE_SECOND` and `COMMAND_OUTPUT_LIMIT_BYTE` in 3b, `STATE_CHECK_LIMIT_GIT` in 3c. Every program that takes the lock of a task is in `client/`. Refused: the first take-over of T60a, which let two holders in. | two-way: names under dot names, which `validate` ignores, and constants of one package |
| D39 | The name of an agent run, and the mount targets | **Ruled as R83, as recommended.** As under "The name and the mounts": `execution-<ulid>`; `/repository`, `/work`, `/output` and `/session`, with `/repository` and `/output` reserved as system targets. | one-way: a reserved target refuses a mount that a caller can give today |
| D40 | What becomes an evidence | **Ruled as R84, with the change of the human: the session and the events are no evidence.** For each command: one verification evidence, named by the command cut to 200 characters (F61), with its output in `verification/<n>.txt`, the place of the command from 1, and no file when the output is empty (F22 of slice 1). The worker gives `Platform.run` the line `exec 2>&1` before the command, so the file holds the output in the order in which it was written, and `verification.command` stays the command of the task. When the output was cut, its file starts with the line `[kanthord] the first <n> bytes of the output are cut.` (R71). Then one plain evidence, "Agent output" (`output.md`, written from the output that `run` checked, R89 of slice 2), when it exists. The session file and the file of the events stay in the client directory, never published. Changed by R40 of slice 4: the plan of layer 4b rules where the numbers of a measurement go. | two-way: a layer can add or drop an evidence |
| D41 | `CommandOutput` and its limit | **Ruled as R85, as recommended.** As under "`Platform.run`": the last 4 MiB of each stream, `cutByteCount`, `durationMs`. Refused: the first bytes, which drop the summary of a test runner; no limit, which lets one command fill the memory of the client. | one-way: the shape is a contract (level 2); two-way for the limit, a constant |
| D42 | A verdict other than `finished` before 3c | **Ruled as R86, as recommended.** End the execution at once with the error code of the verdict, with no verification: `error.output.verdict.incorrect`, `.blocker` and `.remaining`. Layer 3c adds the send-back of `incorrect`. | two-way: 3c changes one branch |
| D43 | A failed scan of a tool result (R79 of slice 2) | **Ruled as R87: no report in 3b.** The guard of 2d already scanned each tool result before `tool_execution_end`, the session file and the next request, and it leaves its mark in `details` (R79, R80 of slice 2). The worker would only have looked for that mark, and with R84 no reader of 3b needs it: the mark stays in `event.jsonl`, in the client directory. | two-way: a later layer adds a report with its reader |
| D44 | F66: an empty directory under `file/` after the end | **Ruled as R88, as recommended.** Accept it, with no change. The worker names every path under `file/`, no agent writes there, and the name of an empty directory is no data that a person must review. | none when accepted; one-way to refuse |
| D45 | The lint of R12 | **Ruled as R89, as recommended.** A Biome plugin, `checks/worker-boundary.ts`, refuses in `client/src/worker/` an import from `agent/` or from `@kanthord/agent`. The factory of `client/src/platform.ts` is the only place that imports `ContainerPlatform`. `e2e/gate.test.ts` gains a refused and an accepted case. | two-way: a check (level 2) |
| D46 | The code of an empty `platform` map (the review of pull request #81) | **Ruled as R90, as recommended.** The schema knows only `container` and refuses an empty map, so `error.client.platform.missing` could never fire. The rule "at least one key" gives it now: `platform: {}` is `error.client.platform.missing`, and every other break of `platform` stays `error.client.config.invalid`. Refused: to drop the code, which leaves no code for a client with no platform. | one-way: an error code |

## Settled in this plan

These are level 3 or two-way, and the session settles them. They are listed for the report.

- **acquire reads the whole root** with `readDirectory`, before the lock and again under it. A root that breaks the contract stops the client with its codes (exit 1), because a writer is wrong and a move on it can spread the fault. Two-way.
- **The client of 3b runs its workers at the same time.** Each one loops on `run` until it returns `undefined`.
- **The image for a task repository** is the image of the agent, `kanthord-agent`, with Node, Git and `ripgrep`. A task that needs another program installs it, and the verification finds it in the same container (R10). `KANTHORD_AGENT_IMAGE` names the image of the tests, as today. Two-way: a key of `client.json` can come with the first task that needs it.
- **A position** is resolved on the host to a commit after the fetch of the branches and the tags. A commit that no branch and no tag reaches is `error.repository.position.missing`.
- **The text of a command output** is decoded as UTF-8, with the replacement character for a byte that is not UTF-8. The evidence holds that text.
- **The session file and the file of the events** stay in the client directory and are never published (R84). The measurement of slice 4 (P11) reads them there, on the machine of the worker, and only its numbers go to the root: the plan of layer 4b rules where (R40 of slice 4).
- **The vocabulary** gains `mission` and `repository copy` from "New terms" of `3-worker-and-client.md`, and `lock`: "A directory that one process holds around a write of the status of a task. It is not a lease, which gives a task to a worker for the whole execution."

## Tests, written first

`e2e/client.test.ts` runs `node --run client -- run --config <file>` against a root, a bare repository and a client directory that the test makes under its sandbox, with the fake model provider of slice 2 and real Git and Podman. The repository is a bare repository with one commit on `main`, bound as `file://<sandbox>/remote.git#main`. **After 3a**: the fake is reached by `base_url`, with a model that pi knows.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case. One `available` task with the label `worker: coder` and the verification `test -f hello.txt` and `test -f /tmp/agent-marker`. The fake scripts a `write` of `/work/hello.txt`, a `bash` call `touch /tmp/agent-marker`, a `write` of a finished `/output/output.md`, and the text `done`. | Exit 0, and one line `{"task_id":…,"execution_id":…,"outcome":"completed"}`. `contract validate <root>` exits 0 and prints the task `completed` and its execution `completed`. The execution holds `worker_id` in the form `worker_<ulid>`, `platform: container`, `ended_at` and an empty `## Error`. Each command has one verification evidence with `exit_code: 0`, its name and its command. The evidence "Agent output" links `output.md`, and the root holds no session file and no file of the events (R84). The second command proves that the verification ran in the container of the agent (R10). The first request to the fake holds the requirement, the criterion, both commands and `/output/output.md`. The copy has `extensions.preciousObjects` set, and no container of the run is left. |
| 2 | Edge case, a failing command gives `blocked`. The same task with the verification `test -f missing.txt`. | Exit 0, `"outcome":"blocked"`, and the task `blocked`. The evidence holds `exit_code: 1`. `validate` exits 0. |
| 3 | Edge case, a protocol that is not `file://` is refused. The task binds `git@github.com:kanthorlabs/example.git#main`, then `https://github.com/kanthorlabs/example.git#main`. | For each: exit 0, `"outcome":"blocked"`, `## Error` holds `error.repository.protocol.refused` and `{"protocol":…}`, the execution names `platform: container`, the kind that was picked, the fake received no request, and no container was made. `validate` exits 0. |
| 4 | Edge case, two workers never take the same task. Two `client run` start at the same moment, each with its own directory and one worker, on one root with one task. | Exactly one execution in the root, and the task `completed`. One client prints one line, the other prints nothing. Both exit 0. |
| 5 | Edge case, a lock whose holder died is taken over. The test writes `task/<id>/.lock/owner.json` with an `at` older than `LOCK_STALE_AGE_SECOND`. | The client takes the task, the task ends `completed`, and no `.lock` is left. |
| 6 | Edge case, a verdict other than `finished` ends the execution at once (D42). Three runs: the output holds a blocker, the output holds remaining work, the agent writes no output file. | Each: `"outcome":"blocked"`, `## Error` holds `error.output.verdict.blocker`, `.remaining` or `.incorrect`, and the root holds no verification evidence. |
| 7 | Edge case, a secret in the output file never reaches the root (R26). The fake writes a finished `/output/output.md` whose summary holds `STRIPE_SECRET: <made-up value>`. | `output.md` in the root holds `redacted.secret.env_file_secret` and not the value, and no file of the root holds the value. |
| 8 | Edge case, a worker that is not ready takes no task (R72). `platform.container.network` names a network that does not exist. | Exit 1, no line on the standard output, one error line with `error.container.network.unknown`, and the task stays `available` with no execution. |
| 9 | Edge case, a client that cannot run. `client.json` missing; with an unknown key; with no `variables`; with `{"__proto__":"x"}` as a selector; with no worker; with `platform` empty; with a root that breaks the contract. | Exit 1, one error line each with `error.client.config.missing`, `error.client.config.invalid`, `error.client.worker.missing`, `error.client.platform.missing` for the empty `platform` (R90), or the code of `validate`, and the root is unchanged. |

`e2e/contracts.test.ts` gains: an execution with no `worker_id`, or one of another form, refused; an execution with no `platform`, or another value, refused; a repository binding with `FILE://`, `SSH://` or `HTTPS://`, refused (F64). Case 1, each example root accepted, covers the examples of F65.

`e2e/gate.test.ts` gains the two cases of the lint of D45.

No unit test: every case above is reached by a program.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ---- |
| `AGENTS.md` | The row `client/` at level 3 in the path table of rule 5 (R32). Level 1: the human approves it in the pull request of the build. |
| `pnpm-workspace.yaml`, `package.json`, `pnpm-lock.yaml` | `client` joins the workspace, and the script `client` runs `client/src/command.ts`. The package depends on `@kanthord/contracts`, `@kanthord/agent` and `zod`, which the workspace has already. No new dependency. |
| `contracts/src/v1/mission.ts`, `client.ts` | New: D30, D34. In the one contract commit of D33, as every change of `contracts/` below. |
| `contracts/src/v1/execution.ts`, `directory.ts` | `worker_id` and `platform`, and the rules of `validate` (D33). |
| `contracts/src/v1/repository.ts` | F64 (D37). |
| `contracts/src/v1/agent.ts` | `/repository` and `/output` in `MountTarget` and the system targets, and the repository copy and the output directory in `ContainerPlatformParams` (D39). |
| `contracts/src/v1/platform.ts` | `PlatformKind`, `Platform.kind`, and `CommandOutput` in the shape of R85. |
| `contracts/src/v1/output.ts` | `FileOutputSource<T>`, built (R55 of 3a). |
| `contracts/src/v1/record.ts`, `label.ts` | The check of `__proto__` exported for `client.json` (F67). |
| `contracts/src/v1/evidence.ts` | `Verification` exported, for `EvidenceInput` (D30). |
| `contracts/example/*` | `worker_id` and `platform` in each execution, the outputs in linked files, and "Agent output" in the place of "Agent session" (D33, F65, R84). |
| `checks/worker-boundary.ts`, `biome.json` | The lint of D45. |
| `.agents/plans/kanthord/1-file-based-contract.md` | The two columns, the samples (F65) with "Agent output" in the place of "Agent session" (R84), and a note under R54 that `## Error` holds a code and a detail. |
| `.agents/plans/kanthord/3-worker-and-client.md` | The status of 3b, and the rulings of this plan. |
| `docs/vocabulary.md` | `mission`, `repository copy` and `lock`. `working directory` comes with 3a. |

## Steps

1. Run the `dbc` skill on the contract of slice 1. → Done: F60 to F67.
2. Run the trials. → Done: T60 to T65.
3. The human rules D30 to D46. → Done: R70 to R90.
4. Layer 3a is built and merged. Read its code, and change what this plan marks **after 3a**. Its plan is read already: "After the plan of 3a".
5. Open the issue, and the branch `feat/#<issue>-mission-and-first-task` in a worktree under `.dev/`.
6. Write `e2e/client.test.ts` and the new cases of `e2e/contracts.test.ts` and `e2e/gate.test.ts`. They fail. Commit nothing yet.
7. Change the contract until the cases of `e2e/contracts.test.ts` pass. Commit it on its own, with the examples and the docs of slice 1, so that it is green.
8. Add `client/`, `Platform.run` and the lint until every case passes. Commit the tests with the code that makes them pass.
9. Run `.dev/dbc/slice-1/probe-3b.ts` again: the probes of F60, F62, F63, F64, F65 and F67 change to the rule of the rulings, and each must hold.
10. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The cases of `e2e/client.test.ts` pass on macOS and on Linux.
- The probes of `.dev/dbc/slice-1/probe-3b.ts` hold.
- The human approved the contract and the row of `AGENTS.md`.
- The pull request is merged.

## What the build found

- **`PlatformParams` and `PlatformFactory` join `contracts/src/v1/platform.ts`.** The worker of `client/src/worker/` may import no code of `agent/` (R89), so it needs the factory and its parameters as types of the contract. `ready()` gives the kind that can run, or throws the error of the check (R72). `create()` gives `Omit<Platform, "read">` until layer 3e builds `read` (R49).
- **`ContainerPlatformParams` gains `repository` and `output`, both optional,** because `agent run` gives neither. `repository` holds the copy and the commit of the position, so the platform can clone and check out the working directory in its container. `Commit` is a new schema: 40 or 64 hexadecimal characters in lower case. The repository copy and the output directory are an `AbsolutePath`, and `PlatformParams.repository` is the same schema `RepositoryCopy`, so the factory and the platform hold one rule for each of them. A platform with no output directory refuses `agent()` with an output definition: `error.output.file.missing` with the reason `ENOENT`, as a missing output directory gives (2g), and before any session starts. `agent/src/platform.test.ts` holds both, because neither `agent run` nor `client run` can give such a value.
- **`DirectoryResult` gains `evidenceList`, `TaskResult.task` and `ExecutionOutcome.execution`,** so that `FileMission` reads the root once with `readDirectory` for each step, and the result already holds the records that it checked.
- **`AbsolutePath` lives in the new `contracts/src/v1/path.ts`.** `Pathname` stays in `output.ts`.
- **`checkOutputFile` and `readCoderOutput` go.** `FileOutputSource<T>` takes their place (R55), and `check` returns a promise, so `validate-output` waits for it.
- **`COMMAND_OUTPUT_LIMIT_BYTE` lives in `agent/src/constant.ts`, not in `client/src/constant.ts`.** `ContainerPlatform.run` cuts the streams (R85), and `agent/` cannot import `client/`. Two-way: one constant.
- **`/output` is a reserved target now (R83),** so `e2e/agent-output-file.test.ts` mounts the output directory of `agent run` at `/result`. What it asserts does not change. `e2e/agent-mount.test.ts` adds `/repository` and `/output` to the refused targets.
- **The error codes of 3b live with their contract:** `MissionErrorCode` in `mission.ts`, `RepositoryErrorCode` in `repository.ts`, and `ClientErrorCode` in `client.ts`, which also holds `error.worker.execution.unexpected`.
- **`error.client.config.invalid` names the unknown key in `path`.** For a key that the schema does not know, zod gives the path of its map, so the reader adds the key: `{"path":["extra"]}`.
- **The detail of `error.output.verdict.incorrect` is `{"code":[…]}`,** the codes of the output source, the form that R95 rules for 3c.
- **The examples name one worker,** `worker_01M97XEYR9ZQ8N5M2J7H9XCVAB`, and the second execution of `retried` another one. Their outputs are in `file/verification/<n>.txt`, and "Agent output" links `file/output.md`.
- **Linux.** The cases of `e2e/client.test.ts` pass in GitHub Actions on `ubuntu-latest`, in the run of pull request #90. `homelab` did not answer on 2026-12-11, so they did not run on its rootless Podman.

## Known limits

- **A crash between `acquire` and `execution.open`** leaves the task `executing` with no execution, which no move of slice 1 ends. Readiness before `acquire` makes the gap one call long (R72), and the deadline `visible_at` of 3d bounds it (R81). → In the file-based form the judge of 3d runs only at a heartbeat, so the cleanup of a client that starts again ends it (R102, R108).
- **A lock is no lease.** It is held around a write only. A holder that stalls longer than 30 seconds, a laptop that sleeps for example, loses its lock, and finds it at its release (T60).
- **A local file system only.** The lock needs an atomic `rename` and `mkdir` (T60). A network file system is not tried.
- **The copy grows for ever** (R15, T62). A person who needs the space removes the copy: the next task clones it again, and a working directory that it served is lost.
- **One client process for one directory,** until 3f.
- **A command that never ends** holds its worker until the limit of time of 3d.
- **A byte of a command output that is not UTF-8** becomes the replacement character in the evidence.
- **A secret that the scanner does not know** stays in the root, as R26 accepts.
- **A giver who edits `runtime.json` by hand** goes around the lock, as R20 accepts.
- **`PlatformFactory.create` refuses a value of `PlatformParams` that breaks its schema with the error of zod,** not an error code, as `ContainerPlatform` and `RunInput` do (F89, R116).
