# Slice 3: worker and client

Status: planned. Ruled by the human on 2026-12-10, in the session of issue #66, as R1 to R41, and on 2026-12-11, in issue #74, as R42 to R45. No decision of this file is open. Not started. Layer 2g of slice 2 is built (#73), so layer 3a can start (R88 of slice 2). The plan of layer 3a is `3a-platform-and-agent.md`, in issue #77. D5 to D14 are ruled as R46 to R55, and the review of pull request #78 added R56. The walk started against `main` at `fbee31a`. This plan is read against `main` at `bb29bbb`, on 2026-12-10.

## Result

A client runs from one command on the host. It takes a task from a file-based root through the client SDK, `Mission`. A coder worker runs our agent for that task on a platform, which is a container for now. The worker checks what the agent left, runs the verification in the same container, pushes the branch and makes the pull request. The execution and evidence records come out. Slice 4 (evaluation) runs this client with a real model provider and a real hosted Git remote.

## The parts

| Part | What it is | Where it lives |
| ---- | ---------- | -------------- |
| client | The process that a person starts. It reads `client.json`, and it hosts the workers. | `client/` |
| worker | The workflow of one kind of work. Slice 3 builds the coder worker. It knows interfaces only. | `client/` |
| `Mission` | The client SDK of KanthorD: how a worker takes a task and gives its result back. `FileMission` works on a root now. A second SDK works with the server later. | The interface in `contracts/`, `FileMission` in `client/` |
| `Platform` | Where an agent runs and where its worker runs the verification. `ContainerPlatform` is the first kind. | The interface in `contracts/`, `ContainerPlatform` in `agent/` |
| `Agent<T>` | One pi session on a platform. `ContainerAgent<T>` runs the session entry in the container. | The interface in `contracts/`, `ContainerAgent<T>` in `agent/` |
| repository copy | One bare clone of a repository that the client keeps, shared by its tasks. | The directory of the client |

## The interfaces

Ruled as R3, R12, R13, R22, R23 and R33. The plan of each layer writes the types that a line below only names, for example `Assignment` and `CommandOutput`.

```ts
export interface Runnable<I, O> {
	start(): Promise<void>;
	run(input: I): Promise<O>;
	stop(): Promise<void>;
}

export interface Agent<T> extends Runnable<RunInput, T> {}

export interface Platform extends Runnable<string, CommandOutput> {
	agent<T>(params: AgentParams<T>): Agent<T>;
	read(path: string): Promise<Buffer>;
}

export interface Mission {
	acquire(selector: Selector): Promise<Assignment | undefined>;
	heartbeat(executionId: string): Promise<Heartbeat>;
	readonly evidence: MissionEvidence;
	release(input: ReleaseInput): Promise<Outcome>;
}

export interface MissionEvidence {
	add(input: EvidenceInput): Promise<void>;
}
```

- `start` prepares everything for the instance to run. `run` takes the input and gives the expected output. `stop` shuts down gracefully and then cleans up.
- Four things implement `Runnable`: a platform, an agent, a worker as `Runnable<void, Outcome | undefined>`, and the client as `Runnable<void, void>`. One `stop()` goes down from the client to each worker, its agent and its platform.
- One `run` of a platform runs one command. One `run` of an agent is one prompt and one settle, or, with a stream of messages, one prompt and its messages until the stream ends (R33). One `run` of a worker is one task: it returns nothing when `acquire` gave nothing.
- A worker adds an evidence by `mission.evidence.add(input)` (R44).
- `Heartbeat` holds the status of the task and the messages that waited for the execution (R35, R38).
- A worker gets its platform from a factory. The factory holds the platforms of `client.json` in a fixed order and starts the first one that can start (R27, R28).

### The parameters

Ruled as R4 and R5. A parameter is of one of two kinds. The first kind is given when an instance is created and never changes while the instance lives. The second kind is given to `run`: one execution can override it, or only one execution has it.

| Parameter | Given to | Today |
| --------- | -------- | ----- |
| `name`, made from the execution id | The constructor of `ContainerPlatform` | `RunInput.name` |
| `directory`, the working directory | The constructor of `ContainerPlatform` | `RunInput.directory` |
| The repository copy, read-only | The constructor of `ContainerPlatform` | New |
| The session directory and the output directory | The constructor of `ContainerPlatform` | `RunInput.session`. The output directory is the one of R88 of slice 2. |
| `mounts`, `network` | The constructor of `ContainerPlatform` | `RunInput.mountList`, `RunInput.network` |
| `output`, the form of the output as a `RecordDefinition<T>` | `AgentParams<T>` | New |
| The system prompt of KanthorD | `AgentParams<T>` | Not built. `agent/src/prompt.ts` appends nothing. |
| `prompt` | `RunInput` | `RunInput.prompt` |
| `message`, the optional stream of the messages of this `run` | `RunInput` | `RunInput.message` is a flag, and `agent run` pipes its own standard input |
| `output`, the pathname of the output file of this `run`, below the output directory (R91 of slice 2) | `RunInput` | New |
| `llm`: `model`, `variables` and the optional `base_url` | `RunInput` | `RunInput.model`, `RunInput.variableList` and the models file |
| The thinking level | `RunInput`, in `llm` | Not built. `agent/src/prompt.ts` fixes it to `"off"`. |

- Podman fixes the mounts of a container when it creates it. So every mount is a parameter of the constructor, and `run` cannot add one.
- No interface holds a word of Podman: a mount, a network, a name of a container or a directory of the host.
- The system prompt and the thinking level have their place in the table. Each one enters with the layer that first needs it.

## One shot and with messages

Ruled as R33 and R34. An agent takes its work in one of two ways, and three places start it. The table says what each place does in each way.

- **One shot:** the caller gives one prompt, sends nothing more, and receives the output when the agent settled.
- **With messages:** the caller gives one prompt and a stream. Each line of the stream is one message, in the form of R84 of slice 2. pi takes a message after the current tool call when the agent works, and as a new turn when the agent settled (T31 of slice 2).

| Place | One shot | With messages |
| ----- | -------- | ----------- |
| The command `agent run`, on the host | No `--message`. It is the way of a person. The command does not read its standard input, and the agent has no input. It creates a new platform and a new session each time: it never joins a container or a session that exists, and a name that is taken is refused with `error.container.name.taken`. It ends at the settle. What comes back: each event as one JSON line on the standard output, the exit code, one error line on a failure, the session file, and the output file when the prompt named one. | `--message`. The standard input of the command is the stream. The command ends when the input is closed and the agent has settled (R87 of slice 2). The same things come back. It stays for the E2E tests only (R41): a person sends a message by `client message`. |
| The worker of a client | Every `run` of the layers 3a to 3f. The worker calls `run` with no stream and receives the output `T`. When a guardrail fails, it calls `run` again after the settle, and the agent continues the same session (R19). It keeps the events in a file, and the file becomes an evidence. | From layer 3g on (R36). The worker gives a stream to `run`, and writes each message that its heartbeat took into it while the agent works. It closes the stream when the agent settles, and it waits for no message (R34). |
| A call of `Agent<T>.run`, on any platform | `RunInput.message` is absent. The promise resolves at the settle with `T`, or with nothing when the agent has no definition of an output. It throws an error with its error codes on a failure. One more `run` on the same instance, after the settle, continues the same session file (R2). | `RunInput.message` is a stream. The agent passes each line to its session. The promise resolves when the stream ended and the agent has settled, with the `T` that is read once, at that end. A turn that fails ends the `run` at once (R86 of slice 2). |

- The command and the worker both end in the third row: each one creates a platform and an agent, and calls `run`.
- The last message of the agent is not returned by itself. It is one of the events and it is in the session file. The result that a worker reads is the output file.
- A `run` while a `run` of the same instance is in flight is no way to send a message: it is refused. The plan of layer 3a settles the error code.
- The command has no option that continues a session. Layer 5b adds it (plan ruling 60).
- No place holds a conversation with an agent. An agent that needs an answer writes its question in the section `blocker` of its output file and settles. The execution ends, the task becomes `blocked`, and the answer of the giver goes into the next execution: as a resume from layer 5b on, and before that as a change of the task, with a fresh start (R34).

## One execution

The coder worker, with `FileMission` and `ContainerPlatform`. The number in brackets is the layer that builds the step.

1. **Acquire (3b).** The worker calls `acquire` with its selector. `FileMission` finds an `available` task that matches, takes the lock of the task, moves it to `executing`, and writes the execution record with `worker_id`.
2. **Refuse (3b).** The worker refuses a repository binding whose protocol is not `file://` (R31). It then calls `release` with the error, and the agent never starts.
3. **Fetch (3b).** The worker fetches into the repository copy of the client, under the lock of that copy.
4. **Platform (3b).** The worker asks the factory for a platform. `ContainerPlatform` checks its mounts, its image and its network, and creates and starts the container. The repository copy is mounted read-only, and the working directory is a `git clone --shared` of it.
5. **Agent (3b).** The worker asks the platform for its agent and calls `run` with the prompt, the pathname of the output file and `llm`. `ContainerAgent` starts the session entry in the container by `podman exec`, with the variables of `llm`. `run` reads the output file and resolves with it.
6. **Output file (3c).** When the output file is missing or breaks its form, `run` throws its error codes. The worker sends them back by one more `run` on the same agent, at most twice (R24 and R27 of slice 2), and then ends the execution with `error.output.verdict.incorrect`. The verdicts `blocker` and `remaining` end the execution at once with their error codes (R34).
7. **State check (3c).** The worker checks in the platform that the Git state is clean. When it is not, it calls `run` again with the list of the files, at most `STATE_CHECK_LIMIT_GIT` times, and then ends the execution with `error.execution.directory.uncommitted`.
8. **Verification (3b).** The worker runs each command of the task by `run` of the platform, in the same container. It calls `mission.evidence.add` for each one.
9. **Push (3e).** The worker makes a bundle of the new commits in the platform, takes it out with `read`, fetches it into the repository copy and pushes from there. Then it makes the pull request.
10. **Evidence (3b).** The worker calls `mission.evidence.add` for the session file and for the file of the events. `evidence.add` redacts each text once before it writes it.
11. **Release (3b).** The worker calls `stop` of the platform, and then `release` with the platform and the error, if there is one. `FileMission` sets `ended_at`, computes the outcome, and moves the task to `completed` or `blocked` under the lock. When it finds the task `paused`, it follows R64 of slice 1: it makes no move, but for an execution that ended as `completed`, which wins.

A stop (3d): a signal to the client, a pause of the task and the limit of time all call the one `stop()` path. `ContainerAgent.stop()` sends `SIGTERM` to the session entry from inside the container, so that pi aborts the session (plan ruling 52). `ContainerPlatform.stop()` then stops and removes the container. The worker calls `release` with `error.agent.prompt.stopped`. After a pause the task stays `paused` (R64 of slice 1), and the giver moves it back to `available`.

A message (3g): `client message <task> <text>` adds the message to `runtime.json` of the task. The next heartbeat takes it out and gives it to the worker, which writes it as one line into the stream of the `run` that is in flight, and keeps it as an evidence. The worker closes the stream when the agent settles, and `release` removes a message that is left (R33 to R40). The key `message` is required: when no message waits, it holds an empty list.

```json
{
	"version": 1,
	"status": 2,
	"message": [
		{
			"id": "message_01KC4Z8Q3T7M2N5P6R8S9V0W1X",
			"execution_id": "execution_01KC4Z7A9B2C3D4E5F6G7H8J9K",
			"text": "use the v2 endpoint",
			"created_at": 1765398568
		}
	]
}
```

## The configuration

Ruled as R27, R28 and R30. The client has one command, `client run --config <file>`. The file is JSON, and its schema is a contract in `contracts/`. A first draft:

```json
{
	"version": 1,
	"directory": ".run/client",
	"mission": { "kind": "file", "root": "./root" },
	"llm": {
		"model": "anthropic/model-a",
		"variables": ["ANTHROPIC_API_KEY"]
	},
	"platform": {
		"container": { "network": "kanthord" }
	},
	"worker": [{ "kind": "coder", "selector": { "worker": "coder" } }],
	"git": { "name": "KanthorD", "email": "kanthord@example.com" }
}
```

- `directory` is the directory of the client. It holds the id of each worker, the repository copies, the working directories and the session files. It is never published.
- `llm` holds everything of the model. `variables` holds names only, and no value of a credential is in the file. `base_url` is optional: an E2E test sets it to the address of the fake model provider.
- `platform` is a map with one key for each kind. With one platform, the client uses it. With more, it picks by an order that is fixed in the code: container, then host, then the next ones. Slice 3 accepts the key `container` only.
- `git` holds the name and the email of a commit of the agent.
- The constants of R17 are not in the file.

## Layers

Each layer is one verifiable result on top of the layers that it needs (`AGENTS.md` rule 10).

| # | Layer | What proves it |
| - | ----- | -------------- |
| 3a | Platform and agent as code | The E2E tests of slice 2 pass on `ContainerPlatform` and `ContainerAgent<T>`, with the address of the fake in the place of a models file, the tests of `--message` included. |
| 3b | Mission and the first task | E2E with the fake model provider and real Git: `client run --config` takes one `available` task through `FileMission`. The agent works in a shared clone, the verification runs in the same container, and the task ends `completed` with its execution and evidence records. `contract validate` accepts the root. A failing command gives `blocked`. Two workers never take the same task. |
| 3c | The guardrails | E2E: an output file that breaks its form, and a Git state that is not clean, each send the work back by one more `run`. After the limit, the execution ends with the error code of that guardrail. The send-back leaves one session file, and the second request to the fake holds the messages of the first (R42). |
| 3d | Stop, pause, heartbeat and limit of time | E2E: `client pause <task>`, a signal and the limit of time each stop the agent through the one `stop()` path, and no container is left. After a pause the task stays `paused`. A client that starts again ends the execution that it left. |
| 3e | Branch and pull request | E2E with real Git and the fake of GitHub: the bundle leaves the platform, the worker pushes the branch to a bare remote, and the fake `gh` takes the pull request, with a body in the shape of rule 8. |
| 3f | Client in the background | E2E: the client stays and asks again, `client stop` ends it by a signal to the process id that the client keeps, and several workers share one repository copy. |
| 3g | Message to a task | E2E with the fake model provider: the text of `client message <task> <text>`, sent during a tool call, is in the next request that the fake receives, and the root shows that the worker received it. A message to a task that is not `executing` is refused. A message that comes after the settle reaches no agent, and no later execution receives it. |

| Layer | Needs |
| ----- | ----- |
| 3a | Layers 2f and 2g of slice 2, merged |
| 3b | 3a |
| 3c | 3b |
| 3d | 3b |
| 3e | 3b |
| 3f | 3d |
| 3g | 3d |

After 3b, two streams run at the same time (rule 6): 3c and then 3e in one, 3d, then 3f and then 3g in the other. Slice 4 needs neither 3f nor 3g. Both streams change the worker, so the second pull request of a pair is rebased on the first.

### How a layer is worked

As in slice 2: one plan file, one session and one pull request for each layer.

1. A session opens the plan file of its layer, for example `3a-platform-and-agent.md`, and details it: the table of cases, the changed files and the steps.
2. Before a layer changes the contract of an earlier layer, its session runs the `dbc` skill on that contract. Layer 3a is the first one: it changes the contracts of 2a, 2b, 2e and 2f.
3. The human rules the open decisions of that plan file. A ruling of any layer is recorded in the table of this file, so that a ruling number is unique in slice 3.
4. The session builds the layer behind one issue, one branch and one pull request. It commits a test only together with the code that makes it pass.
5. A layer starts when the layers that it needs are merged.

### The planning sessions

Ruled as R42 to R45, in the order of the waves below. Two sessions plan at the same time (rule 6). Each takes its numbers from its own range, so that the two never write the same number. The ranges hold for slice 3 only. A finding is numbered across the repository, in `.dev/findings/`.

| Wave | Stream 1 | Stream 2 |
| ---- | -------- | -------- |
| 1 | Plan 3a: the `dbc` skill on the contracts of 2a, 2b, 2e and 2f, the trials, `3a-platform-and-agent.md` | Plan 3b: the `dbc` skill on the contract of slice 1, the trials, `3b-mission-and-first-task.md` |
| 2 | Build 3a | Plan 3c and 3d. What needs the code of 3a is marked "after 3a". |
| 3 | Build 3b | Plan 3e, 3f and 3g |
| 4 | 3c | 3d |
| 5 | 3e | 3f |
| 6 | | 3g |

| Session | Decisions | Trials | Rulings | Findings |
| ------- | --------- | ------ | ------- | -------- |
| Plan of 3a, and later the layers of stream 1 | D5 to D29 | T39 to T59 | R46 to R69 | F40 to F59 |
| Plan of 3b, and later the layers of stream 2 | D30 to D54 | T60 to T79 | R70 to R99 | F60 to F79 |

A session that runs out of its range asks the human for the next one.

## What changed on `main` during the walk

The walk of this plan read `main` at `fbee31a`. A second stream worked on slice 2 at the same time, and the session did not read `main` again until the end. The table says what each change does to this plan.

| Change | Source | What it does to slice 3 |
| ------ | ------ | ----------------------- |
| The plan of layer 2f is detailed and ruled, as R83 to R87 of slice 2 | #61, merged as `4f88261` | The session told the human that 2f was an outline with three open decisions. That was out of date, and R19 was ruled on it. The human confirmed R19 with the right fact, as R33. |
| Layer 2f is built: `agent run --message` passes the standard input to the session entry, and the session entry sends each line to pi | #65, merged as `d530646` | The option stays. `RunInput.message` becomes the stream itself (R33). The term `message` of the vocabulary means a line of that stream. So this plan does not call the prompt of a later `run` a message. |
| R88 of slice 2: `checkOutputFile(directory, name)`, the output file at the top of a mount of its own, in a new layer 2g. Slice 3 starts after 2g. | #61 | R8 follows it: the output directory is a mount of its own of `ContainerPlatform`, `RunInput.output` is the name of the file, and `ContainerAgent` reads it by the function of 2g. |
| The plan of layer 2g is detailed, with R89 to R93 of slice 2 | #69, merged as `bb29bbb` | The second argument of `checkOutputFile` is a `pathname`, and the function returns the parsed output (R89, R91). So `RunInput.output` is that pathname, and `run` reads the file once. R8 lets the worker give its own definition, and R89 parses with the one of 2e: the plan of layer 3a settles how the two meet, in its contract commit. |
| The plan of 2f holds a trial T31 | #61 | The trials of this plan are T32 to T38. The session called them T31 to T37 during the walk. |

## Trials

They ran on 2026-12-10, on macOS with Podman 5.5.1, Git 2.50.1, Node 24, pi 1.8.0 and the image `kanthord-agent`. Every value of a credential was made up. The scripts of T32 to T35 are in `.run/trial-slice-3/`. T36 to T38 ran as one command each, and the table says what each one did.

| # | Trial | Result |
| - | ----- | ------ |
| T32 | A process that `podman exec` starts in a container whose main process is `sleep infinity`. The process is a Node script with a `SIGTERM` handler that exits with 65. | **`/run/.containerenv` is there inside an exec,** so the check of the session entry passes. **A `SIGTERM` to the `podman exec` process on the host did not reach the process:** the host process ended with 143, and the process in the container stayed alive. **`kill -TERM <pid>` from a second exec reached it:** the handler ran, and the exec ended with 65 after 0.16 seconds. The image has no `kill` program, so the call was `sh -c "kill -TERM <pid>"`. **`podman stop --time 3` killed it with no handler:** exit code 137, after 3.26 seconds with `sleep` as the main process, and after 0.23 seconds with `--init`. **A file that one exec wrote outside `/work` was there for the next exec.** |
| T33 | Git on the host against a working directory that an agent changed. In a container, the agent made one commit, set `core.fsmonitor`, `core.sshCommand` and `core.pager` to a command that writes a marker file, and wrote four hooks that do the same. The host commands ran with no global and no system configuration. | **Git on the host ran the code of the agent.** `git status` in the working directory ran the `core.fsmonitor` command. `git push` from it ran the `pre-push` hook. `git commit` in it ran `core.fsmonitor` and the hooks `pre-commit` and `reference-transaction`. `git log` ran nothing. **A bundle ran nothing.** `git bundle create` in the container wrote the new commit to a file of 388 bytes. On the host, in a clone that the agent never saw, `git bundle verify`, `git fetch <file>` and `git push` left no marker, and the remote held the branch. A file that is no bundle was refused with exit code 128. A fetch from the working directory as a remote ran nothing either. |
| T34 | The cost of the way in, for a repository with a history of 200 MiB that does not compress and a small tip. The remote was a bare repository on the same disk, so no number says what a network costs. | **The whole history as a bundle:** `git bundle create` took 3.56 seconds and wrote 208 MB, and `git clone` of that file in the container took 10.08 seconds and left a working directory of 208 MB. **A copy mounted read-only, and `git clone --shared` in the container:** 0.66 seconds, and a working directory of 112 KB. The agent could not write to the copy: `Read-only file system`. The commit of the agent left as a bundle of 398 bytes, and the fetch of it into the copy, under `refs/kanthord/task`, and the push took 0.16 seconds together. A later fetch from the remote kept that ref. **The shared clone holds every file and reads the whole history:** `git log`, `git blame` and a checkout of another branch worked, and a push to the copy failed. **With no copy mounted, the shared clone failed:** `Failed to traverse parents of commit`. **A copy made with `git clone --mirror` refused the push:** `--mirror can't be combined with refspecs`. A copy made with `git clone --bare` and the fetch refspec `+refs/heads/*:refs/heads/*` pushed. |
| T35 | A lock by `mkdir`, for the move of a status, on APFS. | **One winner each time.** In 30 rounds, 16 processes called `mkdirSync` on one path at the same moment, and exactly one succeeded in each round. **One taker each time.** In 30 rounds, 16 processes took the lock, read `runtime.json`, wrote `executing` by a rename when the status was `available`, and removed the lock: exactly one wrote in each round. |
| T36 | A variable and a file that reach a container after its start. | **`podman exec --env <name>` took the value from the environment of the caller, for that exec only.** A second exec with no `--env` did not have the variable, and the environment of the main process did not hold it. **`podman cp` put a file into the running container.** |
| T37 | What pi knows with no models file: `ModelRuntime.create` with `modelsPath: null` and `allowModelNetwork: false`. | **pi knew 1666 models of 42 providers, with no error.** 16 of them are of `anthropic`, and one of those held the address `https://api.anthropic.com` and a `cost` with `input`, `output`, `cacheRead` and `cacheWrite`. **`getAvailable()` gave the models that have a credential:** 0 with none, and the 16 of `anthropic` with `ANTHROPIC_API_KEY` set. It answers "not tried: a model that pi knows without a models file" of T11 of slice 4, for the lookup and the price. |
| T38 | The address of a provider with no models file, with the fake of `.dev/trial-slice-2/fake.ts` on the loopback, outside a container. | **`modelRuntime.registerProvider("anthropic", { baseUrl })` kept the 16 models of pi and pointed them at the fake.** The prompt completed: the fake received one request at `/v1/messages`, with the model id of pi and the key of the variable. The cost of the turn came from the price of pi, with `totalFromProvider: false`. **The variable `ANTHROPIC_BASE_URL` is no way:** read in the code of pi-ai 1.8.0, `api/anthropic-messages.js` creates its client with `baseURL: model.baseUrl` in each of its four places. The docs of pi say of the first way: "Registering only `baseUrl` or `headers` for an existing provider preserves its built-in models." |

### Not tried

The plan of the layer that depends on a point tries it first.

- **Linux.** Every trial above ran on macOS, where `podman` is a remote client. → Done for T32 and T36 by T39 and T40 of `3a-platform-and-agent.md`, on `homelab` (R45): the same results. GitHub Actions runs them in the gate.
- **The real session entry:** a start by `podman exec`, `SessionManager.open` on its own session file, and `registerProvider` inside the container. → Done by T41 and T45 of `3a-platform-and-agent.md`, on both machines.
- **A stream through `podman exec --interactive`.** T31 of slice 2 tried `podman start --attach` on a container created with `--interactive`. → Done by T43 of `3a-platform-and-agent.md`.
- **The repository copy:** the guard against a deleted object, two fetches into one copy at the same time, and a remote over a network. Layers 3b and 3f.
- **A lock whose holder died,** and a network file system. Layer 3b.
- **A real request with a model that pi knows by itself.** Layer 4a.
- **What Cloudflare offers.** `Platform` assumes only that a remote place can run a command and return a file.

## Ruled so far

Ruled by the human on 2026-12-10, in the session of issue #66. A ruling of any layer of slice 3 is recorded here, so that a ruling number is unique in slice 3.

| # | Layer | Ruling |
| - | ----- | ------ |
| R1 | 3a | The worker starts an agent by its code: it imports it and calls it in the client process. It does not start the command `agent run` as a child process. The command stays (plan ruling 64), and it uses the same code. The recommendation was the command. Two-way: an internal of the client and of the agent. |
| R2 | 3a | The code of an agent is a class, and one instance is one pi session. Every `run` of the same instance after the first one uses the same session file of pi. A new session needs a new instance. The function `runAgent` and the module-level `runState` of `agent/src/container.ts` go: they serve one agent run in one process, and a client hosts several workers. A test proves the rule: two `run` calls on one instance leave one session file. Two-way: an internal of the agent. |
| R3 | 3a, 3b | An interface `Runnable<I, O>` has three async methods. `start`: prepare everything for the instance to run. `run`: run with the input and receive the expected output. `stop`: shut down gracefully, then clean up. A platform, an agent, a worker and the client implement it, with the types under "The interfaces". One `stop()` goes down from the client to each worker, its agent and its platform. A `stop()` during `acquire` or `release` lets that call end first. The human wrote `Runable`, and this plan writes the English spelling. Level 2: a contract. |
| R4 | 3a | A parameter is of one of two kinds. The first kind is given when an instance is created and never changes while the instance lives, for example the working directory, which several executions can share, and the system prompt. The second kind is given to `run`: what one execution can override or what only one execution has, for example the model, the thinking level and the task. |
| R5 | 3a | The table under "The parameters" says which parameter is of which kind. `model` has no default: `run` requires it. The system prompt and the thinking level are not built in 3a. R12 and R30 moved four rows of the table that the human first approved: the mounts and the network went from the agent to the platform, and the model and the variables went into `llm`. Level 2: a contract. |
| R6 | 3a | The human names `mounts` and `variables` as exceptions of plan ruling 32, in the place of `mountList` and `variableList`. `exceptionWordSet` of `checks/singular-name.ts` gains the two words, with a case of `e2e/gate.test.ts` that accepts them. The recommendation was to keep the two `List` names. Accepted: the lint matches by word, so every name that holds one of the two words passes. Level 2: a check and a contract. |
| R7 | 3a | The place where the agent works is named `directory`, as `RunInput.directory` and the option `--directory` say today. Nothing is renamed. The vocabulary gains the term `working directory`. The other choice was `workspace`, which the vocabulary lists as a word not to say for a root. |
| R8 | 3a | The form of the output of an agent is given at creation, as a `RecordDefinition<T>` in `AgentParams<T>`, and it is optional. The name of the output file of one `run` is given in `RunInput`. After the agent settles, `run` reads the file with the definition and resolves with the `T`. A file that is missing or breaks its form makes `run` throw its error codes, and the worker treats them as the verdict `incorrect` (R27 of slice 2). The worker still names the path in its prompt (R28 of slice 2). The read follows R88 of slice 2: the output directory is a mount of its own that holds only the output, and the name is one part. The command `agent run` gives no definition, and its `run` resolves with nothing. The first recommendation was a `read` function of the worker, and the human asked that `run` returns the output itself. Since R91 of slice 2, merged in #69, the name is a relative `pathname` below the output directory, and it can be nested. Level 2: a contract. |
| R9 | all | The client and its workers run on the host, and every agent run is in a container. Plan ruling 16 changes. Old: "Every run of an agent, a worker or a client happens inside a container, to keep the host safe." New: "Every run of an agent happens inside a container, to keep the host safe, and so does every command that a task or an agent controls. The client process and its workers run on the host for now, and run no such command themselves. A client in a container is a later ruling." The container install form of plan ruling 7 waits for that later ruling. It is sound only with R10 and R15. The other choice was Podman inside a client container, after the trial of M4 of slice 5, which did not run. One-way: a security boundary. |
| R10 | 3b | The worker creates the container. The agent does its work in it. When the agent finished, the worker runs the verification in the same container. So the container outlives the session of the agent, and the session entry is no longer the main process of its container. The recommendation was a new container for each command. Accepted: a process that the agent left runs during the verification, and a task can pass because of a program that the agent installed outside `/work`. One-way: a security boundary. |
| R11 | all | A principle. The design between the worker and the agent is adaptable. The agent runs in a container now. Later variants run the agent on the host, on Cloudflare Workers and elsewhere. So the worker and the agent meet at a generic contract, and each variant is one implementation of it. |
| R12 | 3a | `contracts/` holds the interfaces `Runnable<I, O>`, `Agent<T>` and `Platform`. The worker knows these interfaces only. `agent/` holds the implementation for a container: `ContainerPlatform` and `ContainerAgent<T>`. `ContainerAgent` starts the session entry by `podman exec` (T32). `ContainerAgent.stop()` sends `SIGTERM` to the session entry from inside the container, so that pi aborts the session (plan ruling 52). One container serves one execution. The options, the exit codes and the error codes of `agent run` and `agent stop` stay, but for R30. A lint refuses an import of a class of a platform in the files of a worker. The other choice was one interface, an `Agent<T>` that also runs a command. Level 2: a contract. |
| R13 | 3a | The interface for the place where the work runs is named `Platform`. The vocabulary gains the term `platform`, and its entry says how it differs from `external platform`. A platform that we control is real in an E2E test, and a platform that is also an external platform is faked (rule 12). The first recommendation was `Workplace`. |
| R14 | 3a | An implementation is named `<Kind>Platform`, and its agent `<Kind>Agent`. Slice 3 builds `ContainerPlatform` and `ContainerAgent<T>` only. The name says "container" and not "Podman", so the Docker engine of plan ruling 7 fits it later. `HostPlatform` is the name of the host variant when it is built. The Cloudflare variant gets its name when it is built: `Worker` is a term of KanthorD, and its product is not chosen. |
| R15 | 3b, 3e | A task binds one repository. The volume that the design serves: about 15 repositories and 20 to 30 pull requests a day, where a piece of work often touches 5 repositories. The client keeps one bare copy of each repository, shared by every task and every worker of the client. The worker fetches into the copy before a task. `ContainerPlatform` mounts the copy read-only, and the working directory is a `git clone --shared` of it, so it holds every file of the position and reads the whole history from the copy (T34). The commits of the agent leave as a bundle that the worker takes out with `read`, fetches into the copy under a ref of the task, and pushes from the copy. Git on the host runs in the copy only, and no platform can write the copy (T33). How a repository gets into a platform is the matter of each platform. Follows: the copy is no `--mirror` clone; every container that opens a working directory mounts the copy at the same path; the copy never deletes an object; the client has one lock for each copy. The first recommendation was a bundle in both directions and a clone for each task. One-way: a security boundary. |
| R16 | 3c | A guardrail. 1. The agent commits by itself. 2. Once it finished, the worker checks that the Git state is clean. When it is clean, the worker starts the verification. When it is not clean, the worker sends the work back and asks the agent to check the files that are left, and the flow goes back to step 1. 3. The rest of the flow continues. The worker never commits. The check runs inside the platform, with fixed options, so that a setting of the agent cannot hide a file. The bundle of R15 goes from the commit of the position to `HEAD`, so a file that the verification writes is not pushed. The recommendation was that the worker commits what the agent left. |
| R17 | 3c | The loop of R16 ends after at most two rounds. The number is a constant and no parameter: `STATE_CHECK_LIMIT_GIT`, with the value 2. After it, the execution ends with `error.execution.directory.uncommitted`, the error holds the list of the files, and the task becomes `blocked`. The human will define a list of such constants. They stay internal, and one of them can become a parameter later. The vocabulary gains `state check` and `state kind`, with `git` as the first kind. The output file keeps the fixed two rounds of R24 of slice 2 and is no state kind for now. The human refused the names `messageLimit` and `guardrailLimit`, and a parameter of `run`. The constants of today are in camelCase, so this is a second form, which the human named. Level 2: one error code. |
| R18 | 3c | The loop of the guardrails lives in the worker, and not in `Agent<T>`. `Agent<T>.run` stays one prompt and one settle. The order after each settle is the output file, then the state check, then the verification. |
| R19 | 3a, 3c | The worker sends the work back by one more `run` on the same agent. `ContainerAgent` starts the session entry again, and the session entry opens the session file of its instance with `SessionManager.open` of pi, where it calls `SessionManager.create` today. This changes R24 of slice 2 at one point: the errors of an output file go back by one more `run`, and not by the standard input. The option `--message` of layer 2f stays for a message during a turn (plan ruling 55). The part "continue a session file" of layer 5b is built in 3a. Confirmed by R33. Two-way: an internal of `ContainerAgent`. |
| R20 | 3b | A write of the status of a task is made under a lock: a lock directory in the record directory of the task, around the read of the status, `moveStatus` and the write by a rename (T35). It is a step of the client and the worker, and no new command. The recommendation held a command `contract move` for the giver, and the human refused it. A lock whose holder died is taken over when it is older than a constant of the list of R17. Accepted: a giver who edits `runtime.json` by hand goes around the lock, as today. |
| R21 | 3b | A principle. 1. The input is file-based. 2. So an interface says how the client talks to the KanthorD server or to the file-based tasks. 3. When the server serves tasks, the client switches to it easily. The file-based form stays for a test, for an evaluation and for a light run with no server. |
| R22 | 3b | The interface of R21 is named `Mission`. It acts as the client SDK of KanthorD. The contract comes first. The client and the worker build the SDK that works on the file-based tasks now, `FileMission`. When the KanthorD server is built, it gets its server implementation and a second SDK that works with the server. The vocabulary gains the term `mission`, and its entry says that a mission is the SDK and not a task. |
| R23 | 3b, 3d | `Mission` has four operations. `acquire(selector)` gives the next task that matches, with its execution, or nothing. `heartbeat(executionId)` gives the status of the task, and since R35 the new messages with it. `addEvidence(input)` adds one evidence. `release(input)` ends the execution and gives its outcome: it moves the task to `completed` or `blocked`, and it does not give the task back to `available`. A task that it finds `paused` follows R64 of slice 1. `FileMission` is the only code of the client that reads or writes a root. Layer 3b builds `acquire`, `addEvidence` and `release`, and layer 3d adds `heartbeat`. The human chose the names `acquire` and `release` over `take` and `end`. The other choice was operations that mirror the files. Level 2: a contract. |
| R24 | 3b | The execution record gains `worker_id`, in the form `worker_<ulid>` (plan ruling 27), required. `FileMission` is created for one worker, and `acquire` writes the id of that worker. A worker keeps its id in the directory of the client, so a restart does not change it. The root gets no `worker/` table for now, and `validate` checks the form of the id only. It was H5 of slice 5. One-way: a stored data format. |
| R25 | 3b | Slice 3 adds no variant to the execution record. Layer 4a adds it, in the form that its measurement needs. Since R11 the platform kind is one more part of a variant. |
| R26 | 3b | `addEvidence` redacts a text that becomes an evidence, with `redactSecret` of `contracts/src/v1/secret.ts`, before it writes it. The redaction runs once, and no scan runs after it. A secret that the redaction left is a bug: a human finds it and reports it, and the fix goes into `redactSecret`. The rule is part of the contract of `Mission.addEvidence`. It covers the file of an evidence, the `content` of an evidence record and the error text that `release` writes. The original file stays in the directory of the client. The recommendation was one scan after the redaction that keeps the text out on a match, as the guard of 2d does, and the human refused it. Accepted: a bug of the redaction that the tests miss writes a secret into the root with no error. Noted: plan ruling 47 asks that code checks what is published. In slice 3 nothing under `file/` leaves the machine. The layer that first sends a file off the machine rules its own check. One-way: a security boundary. |
| R27 | 3b | The client has one command, `client run --config <file>`. The file is JSON, and its schema is a contract in `contracts/`, with names in snake_case. `platform` is a map with one key for each kind. With one platform in the file, the client uses it. With more, it picks by an order that is fixed in the code: container, then host, then the next ones. Each platform validates when it starts. When a start fails, the client picks the next platform. When the last one fails, it reports the error of each one. The schema of slice 3 accepts the key `container` only. In layer 3b the client exits with 0 when `acquire` gives nothing to any worker, and layer 3f makes it stay. Accepted: when Podman fails and the file lists `host`, the work moves to the host. One-way: a contract. |
| R28 | 3b | The pick of a platform runs for each execution, at the `start()` of its platform. The factory holds the list and makes the pick, so the worker stays generic. Accepted: while Podman is down, each execution pays one failed start, and one evaluation can mix two platforms. The other choice was one pick when the client starts. |
| R29 | 3b | The execution record gains `platform`, a text that holds the kind of the platform that the execution used, for example `container`. It is optional: it is absent while the execution runs, and when no platform started. `release` writes it, with `ended_at`. `validate` refuses an execution that ended with no error and names no platform. Plan ruling 28 does not apply: a platform is a kind and not a state. The column enters with `worker_id`, in one contract commit. One-way: a stored data format. |
| R30 | 3a | Everything of the model is one property, `llm`. It holds `model` and `variables`, and the optional `base_url`. The worker passes it into `run` of the agent, and it initializes the pi session. `ContainerAgent` starts the session entry with the variables by `podman exec --env` (T36), so `ContainerPlatform` gets no variable. The models file is removed: pi uses its own list of models and their prices (T37), and the option `--models` of `agent run` goes. `base_url` is the address of the model provider: the session entry applies it with `registerProvider` of pi (T38), and `agent run` gains the optional `--base-url <url>`. Each E2E test of slice 2 drops its models file, names a model that pi knows, and gives the address of the fake. The vocabulary gains the term `llm`. Accepted: a model that the installed pi does not know cannot run, and a cost that a test expects depends on the prices of the installed pi. The recommendations were `model_provider`, and an optional `model_file`. Level 2: a contract. |
| R31 | 3b, 3e | Slice 3 uses no credential. The worker pushes to a `file://` address only. It refuses a task whose repository binding has another protocol, before the agent starts, with a new error code, proposed as `error.repository.protocol.refused`. `client.json` has no field for a credential. Layer 4a removes the refusal, with the credential that the human rules in E8 of slice 4. The real model provider and the real hosted remote come with layer 4a. The other choice was the environment of the client process. Level 1: a credential. |
| R32 | 3b | `client/` is level 3 in the path table of rule 5 of `AGENTS.md`, as `agent/`. The line enters with the pull request of layer 3b, which creates the directory. The area table still wins: a credential inside `client/` stays level 1. Level 1: `AGENTS.md`. |
| R33 | 3a | Ruled on D1. R19 stays: one more `run` is used only after a settle. A message during a turn is no new `run`. It is input of the `run` that is in flight: `RunInput` gains an optional stream of messages, in the place of the flag `message` of layer 2f. `agent run --message` passes its standard input as that stream, and `ContainerAgent` pipes it into the session entry, whose code of 2f stays. So R83 to R87 of slice 2 hold. The reason: the queue of pi lives in the memory of the one process that holds the session, so a second session entry cannot reach it. The table under "One shot and with messages" says what each place does. The other choice was one session entry that lives as long as its agent, with one line for each `run`: it fixes `llm` at the first `run`, against R5 and R30. The human asked for the table. Level 2: a contract. |
| R34 | 3c, 5a | The hold time is removed. The human needs two things of a running agent: to send one more prompt while it works, which is the message, and to stop it, which is the pause of its task. The human needs no conversation with the pi session. So the worker waits for no message: when the agent settles, the worker closes the stream. `blocker` and `remaining` end the execution at once with the error code of the verdict, the task becomes `blocked`, and the handoff follows. An agent asks by a `blocker`, and the answer of the giver goes into the next execution, as a resume (plan ruling 60). Before layer 5b the giver changes the task and gives it again, and the next execution starts fresh. This changes plan ruling 55, R29 of slice 2 and R4 of slice 5. R87 of slice 2 holds: the worker closes the input at the settle. Accepted: an answer costs one new execution in the place of one more turn, and a message that comes after the settle finds no agent. Two-way: an internal of the worker. |
| R35 | 3d, 3f, 3g | Ruled on the options A to D of the session, as recommended: option A. A command that reaches a running client uses one of two carriers, by what it aims at. `client stop` aims at the client process: it sends a signal to the process id that the client keeps in its directory, and the `stop()` path of R3 handles it. A pause and a message aim at a task: the command writes to the root, and the worker finds it at its heartbeat (plan ruling 51). With the server, the same two carriers stay: the heartbeat for a task, and a signal for the process. The three are commands of `client`: `client stop`, `client pause <task>` and `client message <task> <text>`. The text of a message is one argument, and no person writes the JSON line of R84 of slice 2, which stays the form between two programs. A message is a record in the root, and it gains a mark that is set when the worker received it. `client message` refuses a task that is not `executing`. This narrows R20: one command moves a status, the pause, under the same lock and through `moveStatus`. It changes R23: `heartbeat` gives an object that holds the status and the new messages. Refused: B, one socket of the client process for both, whose message part has no form with the server and leaves no trace; C, one inbox directory of the client. D, a signal that wakes the heartbeat, can join later with no change of a contract. Accepted: a message waits up to one heartbeat interval, and the command gets no answer at once that the agent took it. The human asked for one command with the text as an argument, in the place of a JSON line on a standard input that stays open. One-way: the input of three commands, and a stored data format. |
| R36 | 3d, 3f, 3g | Ruled on D2, as recommended. Layer 3d gains `client pause <task>`, and its `heartbeat` gives an object from the start. Layer 3f says how `client stop` works: the client keeps its process id in its directory, and the command sends the signal and waits until the process is gone. A new layer 3g, "Message to a task", needs 3d and builds the message in the root, the worker side and `client message`. Layer 5a of slice 5 keeps the refusal of a message to an evaluation and the two steps at a limit. Layer 5c keeps the skill, and its scripts call the three commands. Two-way: the order of the layers. |
| R37 | 3g | The human names the place of a message: `runtime.json` of its task, and no record of its own. It changes R35 at that point. The pause is the status in the same file, as since slice 1. So the worker finds everything that the giver sends to a running task in one file: the heartbeat reads that file already ("The root" of slice 1), every write of it is under the lock of R20, and R11 of slice 5 puts the answer of the giver there for the same reason. `client stop` aims at no task, and stays a signal to the client process. It changes R60 of slice 1: `runtime.json` gains a key, in a contract commit of layer 3g. What the key holds is open: see D3. One-way: a stored data format. |
| R38 | 3g | Ruled on D3, as recommended. The key of R37 holds only the messages that wait. `client message` adds one under the lock, with the id of the execution that runs. The heartbeat that gives a message to the worker removes it in the same write. The worker keeps each message that it received as an evidence of its execution, which `addEvidence` redacts (R26): that is the trace. `release` removes each message of its execution that is left, so that a later execution never receives an old one. So the mark of R35 is: the message left the file and is an evidence. This changes one sentence of slice 1: a heartbeat writes `runtime.json` when it takes a message, and only then. Refused: a key that keeps every message with a mark. One-way: a stored data format. |
| R39 | 3g | Ruled on D4, as recommended. The key of R37 is `message`, a list, with a singular name as `verification` has. It is optional, and a writer leaves it out when no message waits, so that a file with no message is the file of today. Each message holds `id` in the form `message_<ulid>`, `execution_id`, `text`, trimmed and not empty, and `created_at`, an epoch integer as `started_at` is. `validate` refuses a message whose `execution_id` names no execution of its task, or one that ended, and an unknown key in a message. A pause adds no key: it is `status` with the value `-2`, as since slice 1. The example is under "One execution". The plan of layer 3g settles the limit of the size of a text. One-way: a stored data format. |
| R40 | 3g | The human asked that the key is required, and ruled the first of two meanings, as recommended. This changes R39 at one point: the key `message` of `runtime.json` is required, and it holds an empty list when no message waits. `new task` writes `"message": []`, and every writer writes the key. A `runtime.json` without the key is refused, as one without `status` is. The reader fills nothing in: no stored column of the contract has a default, and `verification` of a task is a required list in the same way. The version of the contract stays 1, because no root is published yet. The name stays `message`, in the singular (plan ruling 32). Accepted: every `runtime.json` that was written before layer 3g is refused until it gains the key. In the repository those are the fixtures of the tests, which layer 3g changes. Refused: a reader that takes a missing key for an empty list, which gives two valid forms of one file. One-way: a stored data format. |
| R41 | 3a, 3g | The option `--message` of `agent run` stays. The human has no use for it: a person or a skill sends a message by `client message` (R35). It stays as the door of the E2E tests to the stream of an agent: an E2E test may only run a program (`checks/e2e-boundary.ts`), and this option is the only program that feeds the stream before layer 3g, and the only one that can send a broken line after it. So R83 to R87 of slice 2 hold, the seven tests of `e2e/agent-message.test.ts` stay, and layer 3a must keep them passing. The recommendation was to remove the option in layer 3g and to move three of the tests to `client message`. Two-way: only the tests call the option. |
| R42 | 3a, 3c | Ruled on P1, as recommended. The part "continue a session file" moves from layer 3a to layer 3c. In 3c the session entry opens the session file of its instance with `SessionManager.open`, and the E2E test of the send-back proves R2: two `run` calls on one agent leave one session file, and the second request to the fake holds the messages of the first. The reason: an E2E test only runs a program (`checks/e2e-boundary.ts`), and before the worker of 3c no program calls `run` twice on one agent. `agent run` creates a new session each time, and gets no option that continues one before layer 5b. This changes R2 and R19 at one point: the layer that builds them. Refused: an integration test in 3a, with an entry in `checks/e2e-first.json`, and an option of `agent run` that continues a session before 5b. Two-way: the order of the layers. |
| R43 | 3a, 3b, 3e | Ruled on P2, as recommended. A layer builds only what a program of that layer calls (`AGENTS.md` rule 10). Layer 3a writes the interfaces `Runnable<I, O>`, `Agent<T>` and `Platform` whole into the contract, and builds of `ContainerPlatform` only what `agent run` calls: `start`, `stop` and `agent()`. `Platform.run` is built with the verification of layer 3b, the mount of the repository copy with layer 3b, and `Platform.read` with the bundle of layer 3e. The plan of 3a settles what a method that is not built yet does when it is called. Two-way: the order of the layers. |
| R44 | 3b | The human asked for the form `mission.evidence.add(input)` in the place of `mission.addEvidence(input)`. `Mission` gains the read-only property `evidence`, of an interface with the one method `add`, and loses `addEvidence`. Every rule of `addEvidence` holds for `evidence.add`: R23, R26 and R38. The other operations keep their form: `acquire`, `heartbeat` and `release`. The plan of 3b settles the name of the interface, proposed as `MissionEvidence`. Whether the operations of a giver in 3d and 3g take the same form, for example `mission.message.add`, is brought to the human by those plans. Level 2: a contract. |
| R45 | all | A trial or a test on Linux runs on `homelab`, the machine of a teammate, reached by `ssh homelab`: Debian 13, Linux 6.12, rootless Podman 6.1.3 with netavark, Git 2.47.2 and Node 24.17. GitHub Actions stays the gate on Linux. Each point of "Not tried" that names Linux runs on `homelab` first. Two-way: a place for trials. |
| R46 | 3a | Ruled on D5 of `3a-platform-and-agent.md`, as recommended. `RunInput.event` is an optional `Writable`: `run` writes each event line to it, as the session entry printed it. `agent run` passes its standard output, and the worker a file of its execution. Refused: a callback in `AgentParams<T>`, and a list of events in the result. Level 2: a contract. |
| R47 | 3a | Ruled on D6, as recommended. `RunInput.message` is a `Readable` of bytes, passed to the session entry as it is, so the reader of 2f and its error codes stay and a test can still send a broken line (R41). Refused: an `AsyncIterable<string>` of texts. Level 2: a contract. |
| R48 | 3a, 3c | Ruled on D7, as recommended. A `run` while a `run` of the same instance is in flight is `error.agent.run.busy`, and a `run` before `start()` or after `stop()` is `error.agent.run.not_started`, each with no detail. Layer 3c builds both, with the second `run` (R42). Level 2: two error codes. |
| R49 | 3a, 3b, 3e | Ruled on D9, as recommended. A method that is not built yet cannot be called: in 3a `ContainerPlatform` implements `Omit<Platform, "run" \| "read">` and its `agent()` takes no `output`. Layers 3b and 3e widen it. No error code and no stub. Two-way: an internal of `agent/`. |
| R50 | 3a | Ruled on D10, as recommended. Exit status 137 of the session entry is `error.container.command.killed`, whose meaning widens: the session entry was killed by the stop after the limit, by the memory limit of its container, or by a process of its container (T44). Level 2: the meaning of an error code. |
| R51 | 3a | Ruled on D11, as recommended. `--base-url` and `llm.base_url` take the form of `WebUrl` of `contracts/src/v1/url.ts`: `http://` or `https://`, a host, and no credential. A value that breaks it is the usage text, exit 2. The session entry applies it to the provider of the model. Level 2: the input of a command. |
| R52 | 3a, 3b | Ruled on D12, as recommended. One schema `Llm` serves `client.json` and `run`, with the names of the file: `model`, `variables` and `base_url`. Level 2: a contract. |
| R53 | 3a | Ruled on D13, as recommended. The interfaces of R3 and R12, `Llm` and `RunInput` live in a new file `contracts/src/v1/platform.ts`. `contracts/src/v1/agent.ts` keeps what belongs to a container and to the commands, `ContainerPlatformParams` included. Level 2: a contract. |
| R54 | 3a, 3b | Ruled on D14, as recommended. `CommandOutput` is `{ status, stdout, stderr }`. The plan of 3b adds its rules, and a shape that it rules first wins. Level 2: a contract. |
| R55 | 3a, 3b | Ruled on D8 of `3a-platform-and-agent.md`, in the form that the human asked for. `Output` is the base of every kind of output, with `verdict`, which excludes `incorrect`: the schema of a kind computes it once, when it parses the source, so `output.verdict` gives it. `OutputSource<T extends Output>` has `read(location)`, which throws the error codes of a source that is missing or breaks its form, and `check(location)`, which gives the verdict, the errors and the output. The platform binds the form of the worker to its kind of place: `FileOutputSource<T>`, which holds the open of 2g, and later `LinkOutputSource<T>`. `checkOutputFile` becomes `FileOutputSource.check`. The form of 2e is renamed `CoderOutput`, and `outputDefinition` `coderOutputDefinition`. `Agent<T>` gains no property. 3a writes the types, and 3b builds the file source (R43). Refused: `verdictOf(output)` on the source, and a function `readRecordFile<T>` with an exported `verdictOfOutput`. Level 2: a contract, and a rename of a contract type. |
| R56 | 3a | Ruled by the human on 2026-12-11, in the review of pull request #78. `OutputCheck<T>.errorList` is renamed `errors`. The human names `errors` as an exception of plan ruling 32: it joins `exceptionWordSet` of `checks/singular-name.ts`, with a case of `e2e/gate.test.ts`. `checkOutputFile`, `validate-output` and the unit test of `output.ts` follow. Level 2: a contract, and a check. Two-way: no caller outside the contract and its command. |

## Decisions to rule

None of this file is open. D1 is ruled by R33, D2 by R36, D3 by R38 and D4 by R39. R40 changes R39. The plan of each layer holds its own open decisions. The plan of 3a has none open: D5 to D14 are ruled as R46 to R55.

## What this plan changes in earlier plans

| Where | Change |
| ----- | ------ |
| Plan ruling 16 | The new text of R9. |
| Plan ruling 32 | `mounts`, `variables` and `errors` are exceptions (R6, R56). `--models` is an exception only until layer 3a removes the option (R30). |
| R24 of slice 2 | The errors of an output file go back by one more `run` (R19, R33). |
| Plan ruling 55, R29 of slice 2, R4 of slice 5 | The hold time is removed (R34). In the table of verdicts of `2e-agent-output.md`, "It waits for the hold time, and then" falls away for `blocker` and `remaining`. The sentences of `2f-message.md` that name the hold time read "at the settle". |
| R60 of slice 1, and "The root" of slice 1 | `runtime.json` gains the required key `message`, an empty list when no message waits, and `new task` writes it (R37, R39, R40). A heartbeat writes the file when it takes a message, and only then (R38). Layer 3g changes the contract, in its own commit. |
| R89 and R93 of slice 2 | `checkOutputFile` becomes `FileOutputSource.check` in 3b, and is no longer the only door to a verdict: `read` and `check` of one source share one open, one limit and the one verdict that the schema of a kind computes (R55). `OutputCheck` becomes `OutputCheck<T>`, and its field `errorList` becomes `errors` (R56). |
| The contract of 2f | `RunInput.message` changes from a flag to the stream of the messages (R33). The option `--message`, the form of a line and the error codes stay. |
| The contract of 2a | Layer 3a changes it: the session entry is no longer the main process of its container, `--models` goes and `--base-url` comes, and `RunInput` splits into the parameters of a platform, `AgentParams<T>` and a smaller `RunInput`. Layer 3c changes it once more: the session entry continues a session file (R42). |
| Slice 4, "Needs from earlier slices" | Layer 4a adds the variant itself (R25). The price of a model comes from the list of pi (T37), so R4 of slice 4 reads "a model with no price", with no models file. |
| Slice 5, layer 5b | The part "continue a session file" is built in layer 3c (R19, R42). H5 is ruled as R24. A working directory depends on its repository copy (R15), so a resume mounts the copy at the same path. |

## Left to the layer plans

Each one is two-way, and the session of its layer settles it.

- **Who writes for the giver.** `client pause` and `client message` write to a root, and `FileMission` is the only code of the client that does (R23). So the two go through it. Whether the interface `Mission` gains the two operations of a giver, or a second interface holds them, is part of the contract: the plans of the layers 3d and 3g bring it to the human.
- **A command that gives a paused task back,** from `paused` to `available`. It is a hand edit of `runtime.json` until layer 5c, or until the human asks for it.
- **How `run` gives the events of its agent to its caller.** The command prints each one, and the worker keeps them in a file. It is part of the contract of `Agent<T>`, so the plan of layer 3a brings it to the human. → D5 of `3a-platform-and-agent.md`.
- **The list of constants** (R17), with `STATE_CHECK_LIMIT_GIT` and the age of a stale lock.
- **Names:** the agent run, made from the execution id with `-` in the place of `_`, the pushed branch, the ref of a task in the repository copy, and the targets of the mounts.
- **The limit of time,** its number and its error code, proposed as `error.execution.limit.time`. Layer 3d.
- **The check before a push.** A commit cannot be redacted, so a secret in a commit refuses the push. Layer 3e.
- **The pull request command:** `gh`, because its fake exists. Layer 3e.
- **A failed scan of a tool result** (R79 of slice 2). The worker reads `result.details` of each `tool_execution_end` in the events, and reports each one that `ScanFailedDetail` accepts. Layer 3b.
- **The image for a task repository.** The image holds Node, `git` and `ripgrep`. The agent can install what a task needs, and the verification finds it in the same container (R10).

A known limit, from slice 1: the outcome of an execution is computed from the task record of today. A giver who changes the verification list after an execution ended can turn `completed` into `blocked`. Slice 3 does not handle it.

## New terms

They enter `docs/vocabulary.md` in the pull request that first builds them.

| Term | Meaning |
| ---- | ------- |
| platform | Where an agent runs and where its worker runs the verification. A container is the first kind. It is not an external platform, which is a system that we do not control. |
| mission | The client SDK of KanthorD: the interface through which a worker takes a task and gives its result back. It is not a unit of work. |
| llm | The settings of the model that initialize one pi session: the model, the names of the variables and, when needed, the address of the model provider. The model provider itself is the external platform. |
| working directory | The directory in which an agent works on the repository of its task. |
| repository copy | The bare clone of one repository that a client keeps and shares between its tasks. |
| state check | A check by the worker of what the agent left when it settled, before the verification of the task. A state check that fails sends the work back to the agent. It is not the verification, and its object is not the status of a task. |
| state kind | One kind of state that a state check reads. The first one is `git`. |
