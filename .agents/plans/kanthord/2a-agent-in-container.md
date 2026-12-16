# Slice 2a: agent in a container

Status: ruled by the human. Built, in issue #42. Layer 3a of slice 3 moved the command onto `ContainerPlatform` and `ContainerAgent`, and removed the models file, in issue #84: the text below says so where it changed (R30, R46 to R56 of slice 3).

`2-agent.md` holds the trials (T1 to T7), and the rulings (R1 to R18 and R51 to R61) that this plan names.

## Result

The run command starts a container. Inside it the agent completes a prompt that calls a tool, against a fake model provider, and a session file comes out. The container sees only what the run command mounts. A signal or the stop command ends a run within 10 seconds and leaves no container.

## Scope

In scope:

- `agent/`, the second package of the repository: the run command, the stop command, the session entry, the container build file.
- `contracts/src/v1/agent.ts`: the zod schemas of the command input, the mount, the name and the error codes.
- `e2e/fake/model-provider.ts`: the fake of the model provider (R10).
- `e2e/agent.test.ts`.
- New terms in `docs/vocabulary.md`:
  - container, image, mount, model provider, fake, prompt, session file, session entry.
  - extension, with `hook` and `plugin` as the words not to say (R5).
  - agent run: one start of the agent in a container, until it ends. Plan ruling 52 uses the term. `run` alone stays a word not to say for an execution.
  - The row `external platform` says `LLM provider` today. It changes to `model provider`, the term of the plan.

Out of scope:

- The refusals of plan ruling 22. Layer 2b adds them. In 2a the run command already mounts only what its caller names, and a mount of `--mount` is read-only unless it says `rw`.
- The secret guard. Layers 2c and 2d.
- A real credential. The fake needs none. See "Open for slice 4" in `2-agent.md`.
- A record. The agent writes none (plan ruling 49). The worker of slice 3 writes them.
- A server tool. An agent gets none for now (plan ruling 50).
- The heartbeat of a worker (plan ruling 51). Slice 3 calls the stop of this layer when a heartbeat says that the task is paused.
- An event stream of an agent run, and a machine-readable output form. Layer 2e adds them (R16), and it replaces the output of this layer.
- Three options that pull request #34 plans for later layers: the credential of the model provider (layer 4a), a message to an agent run (layer 5a), and a session file to continue (layer 5b).
- Docker (R9), and the native form with a sandbox.
- The `bootstrap` step (R8).
- A system prompt of our own, and client tools. The agent uses the default prompt, the four default tools of pi, `read`, `bash`, `edit` and `write`, and the tool `codemode` of pi, with its global `models` on (R57, R58).

## Commands

Ruled as R2, R13, R14 and R51 to R61.

`agent` stands for `node --run agent --`, which runs `node agent/src/command.ts`. Node passes the arguments of a script only after `--`.

```
agent image
agent run [--name <name>] [--mount <source>:<target>[:ro|:rw]]... [--env <name>]... [--network <name>] [--message] [--base-url <url>] --model <provider>/<model> --directory <directory> --session <directory> [--] <prompt>
agent stop <name>
```

| Command | Where it runs | What it does |
| ------- | ------------- | ------------ |
| `image` | host | Builds the image `kanthord-agent` from `agent/Containerfile`. Podman prints its build output on stderr. |
| `run` | host | Starts one container of the image with the mounts that its options name, starts the session entry inside it with the prompt, and removes the container when the entry ends. Since 3a it creates a `ContainerPlatform`, asks it for its agent, calls `run` once, and stops both. |
| `stop` | host | Stops the agent run of that name, from any process. |

One public command starts an agent run (R60). The program that runs the pi session inside the container is the session entry, `agent/src/session.ts`, the entry point of the image. It is not a command of `agent` and no part of the contract: `run` writes its arguments. Since 3a the main process of the container is `sleep infinity` under `--init`, and `ContainerAgent` starts the session entry by `podman exec` (R10 and R12 of slice 3). It starts one pi session, sends the prompt, waits until the agent settles, and prints the last text of the agent.

Every command removes whitespace at both ends of an option value before it checks the value (plan ruling 48).

Rules of `run`:

- `--model` names a model that the installed pi knows, with its provider (R30 of slice 3). `--models` and the models file went with layer 3a: pi knows its models and their prices.
- `--base-url` is optional, a web URL with no credential (R51 of slice 3). The session entry applies it to the provider of `--model`. A value that breaks the form is the usage text, exit 2.
- `--directory` is a directory of the host, the working directory of the agent. `run` mounts it read-write at `/work`.
- `--session` is a directory of the host where pi writes the session file, one file for each agent run. `run` mounts it read-write at `/session`. The format of that file belongs to pi.
- The two targets are part of the contract, because a prompt names a path as the agent sees it.
- A working directory or a session directory that does not exist is `error.container.mount.source_missing`.
- Beyond these two it mounts nothing by default. `--mount` can repeat.
- Since 3a the rules of form are the schemas `ContainerPlatformParams` and `RunInput` of the contract, which a caller of the code meets too (F40 of slice 3): a mount target, a name of a variable and a name of a network. They run before a container is created. The rules that read the machine run in `ContainerPlatform.start()`, and the rules of a variable that read the environment or the image run in `ContainerAgent.run()`, after the container is created and before the session entry starts. A call that breaks a rule of form and a rule of the machine gets the code of the rule of form.
- `<source>` is a file or a directory of the host that exists. `<target>` is an absolute path in the container. A mount is read-only unless it ends with `:rw`. The modes are `ro` and `rw`, as in the option `--volume` of Podman, and `ro` is the default, so `:ro` may be written out (R55). Any other mode is an unknown mode.
- A `--mount` on one of the three targets is refused by Podman, as a failure of R54. A rule of its own is for layer 2b.
- `--network` joins a Podman network that exists, and refuses one that does not (R51). A name that breaks the form of a name of Podman, a letter or a digit first and then letters, digits, `-`, `_` and `.`, is refused the same way, `error.container.network.unknown` (F40 of slice 3). Without it the container uses the default network of Podman.
- It passes no environment variable of the host into the container, also no proxy variable. Podman passes the proxy variables of its own environment by default, and `run` turns that off (R61).
- `image` and `run` take the name of the image from `KANTHORD_AGENT_IMAGE`, and use `kanthord-agent` when it is empty or not set (R53).
- The prompt is the one argument after the options. A prompt that starts with `-` follows `--` (R61). It is one argument of a command, so the system limits its size: 128 KB on Linux.
- `--name` names the agent run. It is optional. An agent run with no name stops only by a signal.
- `--message` passes the standard input of `run` to the session entry, one message on each line (R83 to R87, layer 2f). With it, the session entry ends when the input is closed and the agent has settled. Without it, the container has no input, and the session entry ends when the agent settles.
- A name has 1 to 64 characters (R14). Each one is a letter, a digit, `-` or `.`. The first one is a letter or a digit, because Podman refuses any other start. `_` is refused, so an execution id is not a name as it is. Two agent runs that run at the same time never have the same name.
- On `SIGTERM`, `SIGINT` or `SIGHUP` it stops its container with a limit of 10 seconds, kills it when it does not stop in that time, and removes it (R61 adds `SIGHUP`). It does not leave this to Podman, which sets no limit (T7). A `SIGKILL` of `run` leaves the container, and `agent stop` removes it when the agent run has a name. Since 3a, `run` calls `stop()` of the agent and then of the platform: the agent runs a small program of the image by `podman exec`, which sends `SIGTERM` to the session entry, waits up to the limit, and then sends `SIGKILL` (T42 of slice 3). `podman stop` alone never runs the handler of the session entry (T39 of slice 3). Since the main process waits forever, a container that a `SIGKILL` of `run` leaves stays until `agent stop` or `podman rm`.

Rules of `stop`:

- It stops the container of that name with a limit of 10 seconds, kills it when it does not stop in that time, and removes it. Since 3a it first ends the session entry by the program of the image that `ContainerAgent.stop()` runs, and then stops and removes the container.
- It stops only a container that `agent run` started. Any other name is unknown, also the name of another container of the host.
- It finds the container of an agent run in any state, also one that is created and not started yet (R61).
- It prints nothing and exits with 0 when the container is gone, whether it stopped in the limit or was killed. The `run` process says which one happened.

Rules of the session entry:

- It refuses to start outside a container, so that code enforces plan ruling 16. It checks the file `/run/.containerenv`, which Podman creates in every container. A variable does not open it (R61).
- It takes the paths of the two targets from `run`. Since 3a it opens the models of pi with no models file, and applies `--base-url` to the provider of the model with `registerProvider` of pi (T41 of slice 3).
- The state of pi (`auth.json` and its lock) stays in a directory of the container and goes away with it (T4).
- The agent loads what R3 allows and nothing else. It makes no start-up call to `pi.dev`.
- It handles `SIGTERM` and `SIGINT` itself. Before 3a it was the first process of its container, where Linux ignores a signal when the program has no handler (T7). It aborts the session, waits until the session is idle, and ends with an error line.
- Before 3a, as the first process, it killed every other process of its container before its error line (R74). Since 3a it ends no process: a process that the agent left runs during the verification (R10 of slice 3), and a process that outlives its command can write a line after the error line (R57 of slice 3).
- A stop that arrives after the agent settled changes nothing.
- It ends with a status of its own: 0 when the agent settled, and 65 after one error line. `run` turns them into the exit codes below. Any other status of the container means that the entry did not run to its end, and `run` exits with `error.container.engine.unavailable` and the last line that Podman printed (R61). Since 3a it is the status of the exec: 137 is `error.container.command.killed`, and any other status after a stop that `run` asked for is `error.agent.prompt.stopped`.

What a stop leaves:

- No container.
- Every file that the agent wrote, on its mount. The session file holds each message up to the abort. When the container was killed, the session file holds what pi had written at that moment.

Output and exit codes, the same as `contract`:

| Exit code | Meaning | Output |
| --------- | ------- | ------ |
| 0 | The agent settled, and its last message ended normally | stdout: the last text of the agent. Since layer 2e, the event lines of pi (`2e-agent-output.md`) |
| 1 | An error | stderr: one line with the error code and its detail. Since R74 it is the only line, and exit code 0 prints nothing on stderr. Since R57 of slice 3 a process that the agent left can forge it, by a write after the true line |
| 2 | A usage error | stderr: the usage text |

`run` exits with 1 and a `container` error code when the container did not start or was killed.

| Error code | When | From |
| ---------- | ---- | ---- |
| `error.container.engine.unavailable` | Podman is not installed or does not answer, or it fails to create or start the container for a reason that no other code names, or the container ends with a status that the session entry does not give | R2, R54, R61 |
| `error.container.image.missing` | The image is not built, or its build failed | R2, R54 |
| `error.container.mount.malformed` | A mount has no target, a target that is not absolute, or an unknown mode | R2 |
| `error.container.mount.source_missing` | The source of a mount does not exist, also the directory of `--directory` or of `--session` | R2, R60 |
| `error.container.network.unknown` | The network of `--network` does not exist, or its name breaks the form of a name of Podman | R51, F40 of slice 3 |
| `error.container.name.malformed` | A name breaks the form of a name | R14 |
| `error.container.name.taken` | An agent run with that name runs already, or another container of the host has that name | R14, R52 |
| `error.container.name.unknown` | `stop` finds no running agent run with that name | R14 |
| `error.container.command.killed` | The session entry was killed: by the stop after the limit of 10 seconds, by the memory limit of its container, or by a process of its container | R14, R50 of slice 3 |
| `error.agent.container.required` | The session entry runs outside a container | R2, R61 |
| `error.agent.model.unknown` | The installed pi does not know the model. Before 3a: the models file does not define the model, is missing, or pi cannot parse it | R2, R54, R30 of slice 3 |
| `error.agent.prompt.failed` | The last message of the agent ended with an error or was cut at the token limit, or the session failed for another reason | R2, R54 |
| `error.agent.prompt.stopped` | A signal stopped the prompt before the agent settled | R14 |

R2 listed "was aborted" under `error.agent.prompt.failed`. Only a signal aborts a prompt, so that case is now `error.agent.prompt.stopped`.

Each code has three parts after `error`, as R45 of slice 1 asks. An error of the agent is an instance of the error class of `contracts/src/error.ts`, which refuses another form.

## The image

Ruled as R4.

- The base is `node:24-bookworm-slim`, pinned by digest, plus `git`, `ripgrep` and `ca-certificates`.
- Git in the image makes an object file by a rename, not by a link: the system setting `core.createObject` is `rename`. On macOS, a mount of the container is a directory that the host shares with the Podman machine. On that share, a file made by a link and the removal of its first name can fail to open for about a second, and a `git commit` then fails with `loose object … is corrupt` or `… is not a valid object` (#157, R94).
- The build installs the dependencies of the package `agent` from the lock file, without install scripts, then runs the one script that R59 allows, `protobufjs` 7.6.6, and then copies the sources. A change of a source file therefore does not install again.
- Node runs the TypeScript files directly, as everywhere in the repository. The entry point of the image is the session entry. `ContainerPlatform` overrides it with `sleep infinity` under `--init` (3a).
- The agent runs as root inside the container, under rootless Podman.

## The fake model provider

Ruled as R10.

- One file in `e2e/fake/`, with built-in modules only, next to `e2e/fake/gh.ts`. It is an HTTP server for `POST /v1/messages` that streams events as the Anthropic Messages API does.
- It follows a script: a JSON file with one step for each request. A step is a text, a tool call with its input, or an HTTP error.
- It writes every request that it receives to a file. A test asserts on that file: the prompt, the system prompt, each tool result.
- The test starts it in its own container, from the same base image, on a private network that the test creates and removes. Since 3a the test points the provider of a model that pi knows at the name of that container with `--base-url`, and passes a made-up key by `--env` (R30 of slice 3).

## The gate

Ruled as R7 and R8.

- `tsconfig.json` gains `skipLibCheck: true`.
- `node --run check` runs `e2e/agent.test.ts` with the other tests, so the gate needs a running Podman, also in the pre-commit hook.
- With no Podman the tests fail, and the message names Podman as the missing part. No test is skipped.
- Case 10 waits for the limit of 10 seconds. The tests run side by side, so the gate grows by about that time. Step 1 measures it.
- If the runner of GitHub Actions needs a set-up step for Podman, it is a `run` step. The repository allows only an action that GitHub owns, pinned to a full commit.

## Tests, written first

`e2e/agent.test.ts` runs the real commands. Every test uses its own network, containers and temporary directories, so the tests can run side by side.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the fake scripts a `write` of `hello.txt` and a final text | Exit 0. stdout holds the text. `hello.txt` is in the mounted working directory. One session file is in the session directory. The fake received the prompt and the result of the tool. |
| 2 | Edge case, the container sees only its mounts and no variable of the host: a scripted `read` of a host path that is not mounted, a scripted `write` to a mount with no mode, to a mount that ends with `:ro` (R55) and to the models file, and a scripted `env`, with a plain variable and two proxy variables set for `agent run` (R61) | Each `read` and `write` fails. The host file is unchanged. The output of `env` holds no value of the host. A file that the script made in `/session` is in the session directory. |
| 3 | Edge case, the working directory is not trusted: it holds `.pi/` with an extension that writes a marker file, a skill, a prompt template, `SYSTEM.md`, `APPEND_SYSTEM.md` and a `settings.json` that writes a marker file, a skill under `.agents/`, and an `AGENTS.md`. A second context file is mounted at `/AGENTS.md`, the parent directory. The prompt is the name of the prompt template. | No marker file. The fake received the prompt as it is. The system prompt that the fake received holds the text of the own `AGENTS.md`, and nothing of the parent file, the system files or the skills. |
| 4 | Edge case, a failed agent run: the fake answers with an HTTP error, the model is unknown, the models file is missing | Exit 1 with the error code of each. |
| 5 | Edge case, a usage error: an unknown subcommand, `prompt` as a subcommand (R60), no prompt, two prompts, a prompt that starts with `-` and does not follow `--`, no model, `stop` with no name | Exit 2 with the usage text. |
| 6 | Edge case, a refused mount or network, or a container that does not start: no target, a target that is not absolute, an unknown mode, a source that does not exist, a working directory or a session directory that does not exist (R60), a network that does not exist (R51), and a directory mounted on a file of the image, which Podman cannot start (R61) | Exit 1 with the error code of each. No container is left. |
| 7 | Edge case, a missing part: the image is not built (by `KANTHORD_AGENT_IMAGE`, R53), Podman is not on the path, the session entry runs outside a container with `KANTHORD_AGENT_CONTAINER=1` set (R61) | Exit 1 with the error code of each. The session entry ends with its error line and a status that is not 0. |
| 8 | Edge case, a stop by a signal: the fake scripts a `bash` call that writes a marker file and sleeps for 60 seconds. When the marker file is there, the test sends `SIGTERM` to `agent run`. A second agent run gets `SIGINT`, and a third gets `SIGHUP` (R61). | For each: `run` exits with 1 and `error.agent.prompt.stopped`, in less than 10 seconds. No container is left. The marker file and the session file are on their mounts. |
| 9 | Edge case, a stop by the command: the same script, with `--name`. When the marker file is there, the test runs `agent stop` with that name. Then it creates a container with the label of an agent run, does not start it, and runs `agent stop` with its name (R61). | `stop` exits with 0. `run` exits with 1 and `error.agent.prompt.stopped`. No container is left. The session file is on its mount. The second `stop` exits with 0 and leaves no container. |
| 10 | Edge case, an agent run that does not stop in the limit: the same script, with `--name`. The test freezes the container with `podman kill --signal STOP`, and then runs `agent stop`. | `stop` exits with 0 after 10 seconds. `run` exits with 1 and `error.container.command.killed`. No container is left. The session file is on its mount. |
| 11 | Edge case, a refused name: a name of 65 characters, a name with `_`, a name that starts with `-`, a name that starts with `.`, a name that a running agent run has, `stop` with a name that no agent run has, `stop` with the name of the container of the fake | Exit 1 with the error code of each. The first agent run and the fake still run. |
| 12 | Edge case, `codemode` (R57, R58): the fake scripts a `codemode` call whose script writes `code.txt` with `tools.write`, reads it back with `tools.read`, and asks `models` for the decision models that the session can run | Exit 0. `code.txt` is in the working directory. The fake was offered exactly `read`, `bash`, `edit`, `write` and `codemode`. The result of the script holds the text of the file, `models` is an object, and the list of decision models is empty, because the fake defines none. |
| 13 | Edge case, a prompt that starts with `-` (R61): the prompt follows `--` | Exit 0. The fake received the prompt. |

Layer 3a changed cases 2, 4, 5, 6, 10 and 12, and added a case: `3a-platform-and-agent.md`, "Tests, written first".

Pull request #32 asked for one test for each way of the stop: cases 8 and 9. Case 12 was added with R57. Cases 10 and 11 are there because every error code of a contract needs a test that fails when the code diverges (rule 4). Case 13 and the additions to cases 2, 3, 5, 6, 7, 8 and 9 came with the review of pull request #45 (R60, R61).

No case covers an MCP server of the working directory. In a trial of that review, pi 1.8.0 started no server from `.pi/mcp.json` or `.mcp.json`, also with extensions on and the project trusted, so a case would prove nothing. pi loads its MCP support as a built-in extension, and the session loads no extension but `codemode` (R3, R57).

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Dependencies

Ruled as R1.

| Package | Version | Built-in considered | Gap | Cost |
| ------- | ------- | ------------------- | --- | ---- |
| `@earendil-works/pi-coding-agent` | 1.8.0 | None exists | The agent itself: the model loop, the default tools, the session file and the extension interface. The plan defines the agent as built on it. | MIT. In the tree that the installer of pi builds: 122 packages, 162 MB, every licence permissive. One package of the tree, `protobufjs`, has an install script, `postinstall`, which prints a warning about version prefixes and builds nothing. pnpm runs it for version 7.6.6 only (R59). The package is released often, so the exact version is raised on purpose. Lock-in: the session file format and the extension interface of pi. |

- `zod` 4.6.7 and `@kanthord/contracts` are already in the repository.
- **The waiting period.** `pnpm-workspace.yaml` refuses a release that is younger than seven days, and pi 1.8.0 is younger until 2026-12-10 at 12:41 UTC. The human ruled that the install does not wait (R18). Step 4 adds eight lines to `minimumReleaseAgeExclude`, each at the exact version `1.8.0`: `pi-coding-agent`, `pi-agent-core`, `pi-ai`, `pi-codemode`, `pi-mcp`, `pi-schema`, `pi-telemetry` and `pi-tui` of `@earendil-works`. An install after that moment adds none.
- **The other packages of the tree.** R18 covers pi only. Read on 2026-12-08 from the tree that npm built for the weekly DbC run: 22 more packages are younger than seven days, 16 of `@aws-sdk`, 4 of `@smithy`, `standardwebhooks` and `@babel/runtime`. The newest is from 2026-12-04 at 19:48 UTC. In that tree, no package that is old enough asks for one of them at an exact version, so pnpm can take an older release of each. Not verified: no pnpm install ran. If pnpm refuses one, the session raises it (rule 2) and adds no line for it.
- **Two places for one version.** The weekly DbC run installs pi 1.8.0 from `.github/dbc/pi/package.json`, by npm, as a harness. `agent/package.json` holds the version of our agent. The two can differ. A pull request that raises one says why it leaves the other.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `AGENTS.md` | The row `agent/` at level 3 in the path table of rule 5 (R15). |
| `contracts/src/v1/agent.ts` | New: the contract of R2 and R13, with R14, R17 and R60. Its own commit. It exports no value that holds both an `entity` and a `schema`, so `convention.test.ts` does not take it for a record. |
| `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` | The script `agent`, the package `agent`, the dependency of R1. Eight lines in `minimumReleaseAgeExclude` when the install runs before 2026-12-10 at 12:41 UTC (R18). |
| `tsconfig.json` | R7. |
| `.github/workflows/check.yml` | Only when step 1 shows that the runner needs a set-up step for Podman. |
| `.github/workflows/dbc.yml` | Only when the weekly DbC check must probe the commands of the agent. See "Open for the pull request of 2a" in `2-agent.md`. |
| `docs/vocabulary.md` | The new terms. |
| `.agents/plans/kanthord.md` | The slice table shows 2a to 2e. The rulings of `2-agent.md` that hold beyond slice 2 join the plan: R5, R8 and R9. Plan ruling 32 names `--models` as an exception (R17). |

## Steps

1. Open the issue and the branch. Prove T3 and T7 on GitHub Actions with the fake alone: two containers, one private network, one stop. Measure what the gate costs in time, cold and warm. If the runner cannot do it, stop and raise it (rule 2).
2. Write `e2e/fake/model-provider.ts` and `e2e/agent.test.ts`. The tests fail. Commit nothing yet.
3. Add the package, the container build file and the commands until all cases pass.
4. Commit the contract in `contracts/src/v1/agent.ts` on its own, then the tests with the code that makes them pass. No commit holds a test that fails.
5. Report in the shape of rule 7 and open the pull request.

## Done when

- `node --run check` passes locally and in GitHub Actions, with the container tests inside it.
- The human approved the contract.
- The pull request is merged.
