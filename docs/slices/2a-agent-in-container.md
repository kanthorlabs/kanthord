# Slice 2a: agent in a container

Status: ruled by the human. Built, in issue #42.

`2-agent.md` holds the trials (T1 to T7), the rulings (R1 to R27) that this plan names.

## Result

The run command starts a container. Inside it the agent completes a prompt that calls a tool, against a fake model provider, and a session file comes out. The container sees only what the run command mounts. A signal or the stop command ends a run within 10 seconds and leaves no container.

## Scope

In scope:

- `agent/`, the second package of the repository: the agent command, the run command, the stop command, the container build file.
- `contracts/src/v1/agent.ts`: the zod schemas of the command input, the mount, the name and the error codes.
- `e2e/fake/model-provider.ts`: the fake of the model provider (R10).
- `e2e/agent.test.ts`.
- New terms in `docs/vocabulary.md`:
  - container, image, mount, model provider, fake, prompt, session file.
  - extension, with `hook` and `plugin` as the words not to say (R5).
  - agent run: one start of the agent in a container, until it ends. Plan ruling 52 uses the term. `run` alone stays a word not to say for an execution.
  - The row `external platform` says `LLM provider` today. It changes to `model provider`, the term of the plan.

Out of scope:

- The refusals of plan ruling 22. Layer 2b adds them. In 2a the run command already mounts nothing by default and mounts read-only unless the mount says `rw`.
- The secret guard. Layers 2c and 2d.
- A real credential. The fake needs none. See "Open for slice 4" in `2-agent.md`.
- A record. The agent writes none (plan ruling 49). The worker of slice 3 writes them.
- A server tool. An agent gets none for now (plan ruling 50).
- The heartbeat of a worker (plan ruling 51). Slice 3 calls the stop of this layer when a heartbeat says that the task is paused.
- An event stream of an agent run, and a machine-readable output form. Layer 2e adds them (R16), and it replaces the output of this layer.
- Three options that pull request #34 plans for later layers: the credential of the model provider (layer 4a), a message to an agent run (layer 5a), and a session file to continue (layer 5b).
- Docker (R9), and the native form with a sandbox.
- The `bootstrap` step (R8).
- A system prompt of our own, and client tools. The agent uses the default prompt, the four default tools of pi, `read`, `bash`, `edit` and `write`, and the tool `codemode` of pi, with its global `models` on (R25, R26).

## Commands

Ruled as R2, R13, R14 and R19 to R27.

`agent` stands for `node --run agent --`, which runs `node agent/src/command.ts`. Node passes the arguments of a script only after `--`.

```
agent image
agent run [--name <name>] [--mount <source>:<target>[:rw]]... [--network <name>] -- <agent command>
agent stop <name>
agent prompt --model <provider>/<model> --models <file> --directory <directory> --session <directory> <prompt>
```

| Command | Where it runs | What it does |
| ------- | ------------- | ------------ |
| `image` | host | Builds the image `kanthord-agent` from `agent/Containerfile`. Podman prints its build output on stderr. |
| `run` | host | Starts one container of the image, runs the agent command after `--` inside it, and removes the container when the command ends. |
| `stop` | host | Stops the agent run of that name, from any process. |
| `prompt` | container | Starts one pi session, sends the prompt, waits until the agent settles, and prints the last text of the agent. |

Every command removes whitespace at both ends of an option value before it checks the value (plan ruling 48).

Rules of `run`:

- It mounts nothing by default. `--mount` can repeat.
- `<source>` is a file or a directory of the host that exists. `<target>` is an absolute path in the container. A mount is read-only unless it ends with `:rw`. The modes are `ro` and `rw`, as in the option `--volume` of Podman, and `ro` is the default, so `:ro` may be written out (R23). Any other mode is an unknown mode.
- `--network` joins a Podman network that exists, and refuses one that does not (R19). Without it the container uses the default network of Podman.
- It passes no environment variable of the host into the container.
- `image` and `run` take the name of the image from `KANTHORD_AGENT_IMAGE`, and use `kanthord-agent` when it is empty or not set (R21).
- `--name` names the agent run. It is optional. An agent run with no name stops only by a signal.
- A name has 1 to 64 characters (R14). Each one is a letter, a digit, `-` or `.`. The first one is a letter or a digit, because Podman refuses any other start. `_` is refused, so an execution id is not a name as it is. Two agent runs that run at the same time never have the same name.
- On `SIGTERM` or `SIGINT` it stops its container with a limit of 10 seconds, kills it when it does not stop in that time, and removes it. It does not leave this to Podman, which sets no limit (T7).

Rules of `stop`:

- It stops the container of that name with a limit of 10 seconds, kills it when it does not stop in that time, and removes it.
- It stops only a container that `agent run` started. Any other name is unknown, also the name of another container of the host.
- It prints nothing and exits with 0 when the container is gone, whether it stopped in the limit or was killed. The `run` process says which one happened.

Rules of `prompt`:

- It refuses to start outside a container, so that code enforces plan ruling 16. The image sets the variable that it checks.
- `--models` is a file in the `models.json` format of pi. The name is plural, as an exception that the human named (R17). It defines the providers, the models and how the key of a provider resolves. The file can be on a read-only mount.
- `--directory` is the working directory of the agent. `--session` is the directory where pi writes the session file, one file for each agent run. The format of that file belongs to pi.
- The state of pi (`auth.json` and its lock) stays in a directory of the container and goes away with it (T4).
- The agent loads what R3 allows and nothing else. It makes no start-up call to `pi.dev`.
- It handles `SIGTERM` and `SIGINT` itself. It is the first process of its container, and Linux ignores a signal there when the program has no handler (T7). It aborts the session, waits until the session is idle, and exits with 1.
- A stop that arrives after the agent settled changes nothing.

What a stop leaves:

- No container.
- Every file that the agent wrote, on its mount. The session file holds each message up to the abort. When the container was killed, the session file holds what pi had written at that moment.

Output and exit codes, the same as `contract`:

| Exit code | Meaning | Output |
| --------- | ------- | ------ |
| 0 | The agent settled, and its last message ended normally | stdout: the last text of the agent |
| 1 | An error | stderr: one line with the error code and its detail |
| 2 | A usage error | stderr: the usage text |

`run` exits with the exit code of the command inside the container. It exits with 1 and a `container` error code when the container did not start or was killed.

| Error code | When | From |
| ---------- | ---- | ---- |
| `error.container.engine.unavailable` | Podman is not installed or does not answer, or it fails to create or start the container for a reason that no other code names | R2, R22 |
| `error.container.image.missing` | The image is not built, or its build failed | R2, R22 |
| `error.container.mount.malformed` | A mount has no target, a target that is not absolute, or an unknown mode | R2 |
| `error.container.mount.source_missing` | The source of a mount does not exist | R2 |
| `error.container.network.unknown` | The network of `--network` does not exist | R19 |
| `error.container.name.malformed` | A name breaks the form of a name | R14 |
| `error.container.name.taken` | An agent run with that name runs already, or another container of the host has that name | R14, R20 |
| `error.container.name.unknown` | `stop` finds no running agent run with that name | R14 |
| `error.container.command.killed` | The container did not stop in the limit and was killed | R14 |
| `error.agent.container.required` | `prompt` runs outside a container | R2 |
| `error.agent.model.unknown` | The models file does not define the model, is missing, or pi cannot parse it | R2, R22 |
| `error.agent.prompt.failed` | The last message of the agent ended with an error or was cut at the token limit, or the session failed for another reason | R2, R22 |
| `error.agent.prompt.stopped` | A signal stopped the prompt before the agent settled | R14 |

R2 listed "was aborted" under `error.agent.prompt.failed`. Only a signal aborts a prompt, so that case is now `error.agent.prompt.stopped`.

Each code has three parts after `error`, as R45 of slice 1 asks. An error of the agent is an instance of the error class of `contracts/src/error.ts`, which refuses another form.

## The image

Ruled as R4.

- The base is `node:24-bookworm-slim`, pinned by digest, plus `git`, `ripgrep` and `ca-certificates`.
- The build installs the dependencies of the package `agent` from the lock file, without install scripts, then runs the one script that R27 allows, `protobufjs` 7.6.6, and then copies the sources. A change of a source file therefore does not install again.
- Node runs the TypeScript files directly, as everywhere in the repository.
- The agent runs as root inside the container, under rootless Podman.

## The fake model provider

Ruled as R10.

- One file in `e2e/fake/`, with built-in modules only, next to `e2e/fake/gh.ts`. It is an HTTP server for `POST /v1/messages` that streams events as the Anthropic Messages API does.
- It follows a script: a JSON file with one step for each request. A step is a text, a tool call with its input, or an HTTP error.
- It writes every request that it receives to a file. A test asserts on that file: the prompt, the system prompt, each tool result.
- The test starts it in its own container, from the same base image, on a private network that the test creates and removes. The models file of the test points the provider at the name of that container.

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
| 2 | Edge case, the container sees only its mounts: a scripted `read` of a host path that is not mounted, a scripted `write` to a mount with no mode, and a scripted `write` to a mount that ends with `:ro` (R23) | Each tool call fails. The host file is unchanged. |
| 3 | Edge case, the working directory is not trusted: it holds `.pi/extensions/` with an extension that writes a marker file, and an `AGENTS.md` | No marker file. The system prompt that the fake received holds the text of `AGENTS.md`. |
| 4 | Edge case, a failed agent run: the fake answers with an HTTP error, the model is unknown, the models file is missing | Exit 1 with the error code of each. |
| 5 | Edge case, a usage error: an unknown subcommand, no prompt, no model, `stop` with no name | Exit 2 with the usage text. |
| 6 | Edge case, a refused mount or network: no target, a target that is not absolute, an unknown mode, a source that does not exist, a network that does not exist (R19) | Exit 1 with the error code of each. No container starts. |
| 7 | Edge case, a missing part: the image is not built (by `KANTHORD_AGENT_IMAGE`, R21), Podman is not on the path, `prompt` runs outside a container | Exit 1 with the error code of each. |
| 8 | Edge case, a stop by a signal: the fake scripts a `bash` call that writes a marker file and sleeps for 60 seconds. When the marker file is there, the test sends `SIGTERM` to `agent run`. A second agent run gets `SIGINT`. | For each: `run` exits with 1 and `error.agent.prompt.stopped`, in less than 10 seconds. No container is left. The marker file and the session file are on their mounts. |
| 9 | Edge case, a stop by the command: the same script, with `--name`. When the marker file is there, the test runs `agent stop` with that name. | `stop` exits with 0. `run` exits with 1 and `error.agent.prompt.stopped`. No container is left. The session file is on its mount. |
| 10 | Edge case, an agent run that does not stop in the limit: the same script, with `--name`. The test freezes the container with `podman kill --signal STOP`, and then runs `agent stop`. | `stop` exits with 0 after 10 seconds. `run` exits with 1 and `error.container.command.killed`. No container is left. The session file is on its mount. |
| 11 | Edge case, a refused name: a name of 65 characters, a name with `_`, a name that starts with `-`, a name that starts with `.`, a name that a running agent run has, `stop` with a name that no agent run has, `stop` with the name of the container of the fake | Exit 1 with the error code of each. The first agent run and the fake still run. |
| 12 | Edge case, `codemode` (R25, R26): the fake scripts a `codemode` call whose script writes `code.txt` with `tools.write`, reads it back with `tools.read`, and asks `models` for the decision models that the session can run | Exit 0. `code.txt` is in the working directory. The fake was offered exactly `read`, `bash`, `edit`, `write` and `codemode`. The result of the script holds the text of the file, `models` is an object, and the list of decision models is empty, because the fake defines none. |

Pull request #32 asked for one test for each way of the stop: cases 8 and 9. Case 12 was added with R25. Cases 10 and 11 are there because every error code of a contract needs a test that fails when the code diverges (rule 4).

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Dependencies

Ruled as R1.

| Package | Version | Built-in considered | Gap | Cost |
| ------- | ------- | ------------------- | --- | ---- |
| `@earendil-works/pi-coding-agent` | 1.8.0 | None exists | The agent itself: the model loop, the four tools, the session file and the extension interface. The plan defines the agent as built on it. | MIT. In the tree that the installer of pi builds: 122 packages, 162 MB, every licence permissive. One package of the tree, `protobufjs`, has an install script, `postinstall`, which prints a warning about version prefixes and builds nothing. pnpm runs it for version 7.6.6 only (R27). The package is released often, so the exact version is raised on purpose. Lock-in: the session file format and the extension interface of pi. |

- `zod` 4.6.7 and `@kanthord/contracts` are already in the repository.
- **The waiting period.** `pnpm-workspace.yaml` refuses a release that is younger than seven days, and pi 1.8.0 is younger until 2026-12-10 at 12:41 UTC. The human ruled that the install does not wait (R18). Step 4 adds eight lines to `minimumReleaseAgeExclude`, each at the exact version `1.8.0`: `pi-coding-agent`, `pi-agent-core`, `pi-ai`, `pi-codemode`, `pi-mcp`, `pi-schema`, `pi-telemetry` and `pi-tui` of `@earendil-works`. An install after that moment adds none.
- **The other packages of the tree.** R18 covers pi only. Read on 2026-12-08 from the tree that npm built for the weekly DbC run: 22 more packages are younger than seven days, 16 of `@aws-sdk`, 4 of `@smithy`, `standardwebhooks` and `@babel/runtime`. The newest is from 2026-12-04 at 19:48 UTC. In that tree, no package that is old enough asks for one of them at an exact version, so pnpm can take an older release of each. Not verified: no pnpm install ran. If pnpm refuses one, the session raises it (rule 2) and adds no line for it.
- **Two places for one version.** The weekly DbC run installs pi 1.8.0 from `.github/dbc/pi/package.json`, by npm, as a harness. `agent/package.json` holds the version of our agent. The two can differ. A pull request that raises one says why it leaves the other.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `AGENTS.md` | The row `agent/` at level 3 in the path table of rule 5 (R15). |
| `contracts/src/v1/agent.ts` | New: the contract of R2 and R13, with R14 and R17. Its own commit. It exports no value that holds both an `entity` and a `schema`, so `convention.test.ts` does not take it for a record. |
| `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` | The script `agent`, the package `agent`, the dependency of R1. Eight lines in `minimumReleaseAgeExclude` when the install runs before 2026-12-10 at 12:41 UTC (R18). |
| `tsconfig.json` | R7. |
| `.github/workflows/check.yml` | Only when step 1 shows that the runner needs a set-up step for Podman. |
| `.github/workflows/dbc.yml` | Only when the weekly DbC check must probe the commands of the agent. See "Open for the pull request of 2a" in `2-agent.md`. |
| `docs/vocabulary.md` | The new terms. |
| `docs/plan.md` | The slice table shows 2a to 2e. The rulings of `2-agent.md` that hold beyond slice 2 join the plan: R5, R8 and R9. Plan ruling 32 names `--models` as an exception (R17). |

## Steps

1. Open the issue and the branch. Prove T3 and T7 on GitHub Actions with the fake alone: two containers, one private network, one stop. Measure what the gate costs in time, cold and warm. If the runner cannot do it, stop and raise it (rule 2).
2. Write `e2e/fake/model-provider.ts` and `e2e/agent.test.ts`. The tests fail.
3. Commit the contract in `contracts/src/v1/agent.ts` on its own.
4. Add the package, the container build file and the commands until all cases pass.
5. Report in the shape of rule 8 and open the pull request.

## Done when

- `node --run check` passes locally and in GitHub Actions, with the container tests inside it.
- The human approved the contract.
- The pull request is merged.
