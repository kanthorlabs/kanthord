# Slice 2: agent

Status: planned. Ruled by the human. No layer has started. Read against `main` at `c20db87`, and against pull request #34 at `a8782fd`, on 2026-12-08.

## Result

Our agent runs from one command inside a container. It completes a prompt against a model provider, sees only what is mounted on purpose, and refuses to read a file that holds a secret. A run of the agent stops on demand. The agent receives an input and produces an output, and it writes no record (plan ruling 49). A contract defines that output, so that a worker reads it by a program. Slice 3 (worker and client) starts this agent for a task.

## Layers

The plan says that this slice is cut when it starts. Each layer is one verifiable result on top of the layer before it (`AGENTS.md` rule 10).

| # | Layer | Plan file | What proves it |
| - | ----- | --------- | -------------- |
| 2a | Agent in a container | `2a-agent-in-container.md` | E2E with a fake model provider: the run command starts a container, the agent completes a prompt that calls a tool, a session file comes out, and a stop ends the run. |
| 2b | Mount rules | `2b-mount-rule.md` | E2E: the run command refuses the home directory, the root directory and any directory that contains them (plan ruling 22). |
| 2c | Secret guard on `read` | `2c-secret-guard-on-read.md` | E2E: the agent refuses to read a file that holds a secret, and reads a clean file. |
| 2d | Secret guard on command output | `2d-secret-guard-on-command-output.md` | E2E: the output of a `bash` call that holds a secret reaches neither the model nor the session file. |
| 2e | Output of an agent | `2e-agent-output.md` | E2E: an agent run prints one JSON line for each event, with the usage of each turn, and ends with its reason. The agent writes an output file with its claim, and the file follows its schema. |

## How a layer is worked

The human ruled one plan file, one session and one pull request for each layer (R6), so that each layer gets a careful review.

1. A session opens the plan file of its layer and details it: the table of cases, the changed files, the steps. The plan of 2a is detailed. The plans of 2b, 2c, 2d and 2e are outlines.
2. Before a layer changes the contract of the layer before it, its session runs the `dbc` skill on that contract. The skill asks for it. Layer 2b is the first one: it adds error codes to the contract of 2a. Layer 2e changes that contract too.
3. The human rules the open decisions of that plan file.
4. The session builds the layer behind one issue, one branch and one pull request.
5. The next layer starts after the merge (rule 6). A quiz is optional and gates nothing (rule 7).

This file holds what the layers share: the trials, the rulings and the open decisions. A ruling of any layer is recorded in the table below, so that a ruling number is unique in slice 2.

## What changed on `main`

This plan was written against `main` at `521d4b8`. The table says what each later change on `main` does to slice 2, up to `c20db87`.

| Change on `main` | Source | What it does to slice 2 |
| ---------------- | ------ | ----------------------- |
| Plan ruling 52: a run of an agent stops by a signal to `agent run`, or by `agent stop <name>` | #32, and the comment of 2026-12-08 on issue #21 | It changes the commands that R2 approved. See R13, R14 and trial T7. Layer 2a gains an option, a command, five error codes, a signal handler and four tests. |
| Plan ruling 51: the heartbeat of a worker | #32 | Nothing in slice 2. It is the reason for ruling 52: the worker of slice 3 stops its agent when the task is paused. |
| Plan ruling 49: an agent receives an input and produces an output, and a worker writes every record | #30 | No layer writes a record, so no layer changes. `agent run` mounts what its caller names. Which mounts a worker gives is for slice 3. |
| Plan ruling 50: an agent gets no server tool for now | #30 | The agent of 2a has the four default tools of pi and no other. The scope of 2a says so. |
| Plan ruling 48: sanitize first, then refuse | #20 | A command of the agent removes whitespace at both ends of an option value before it checks the value. |
| Plan ruling 47: public by default, and code checks what is published | #18 | The session file of a run is published as an evidence in slice 3. This is a second reason for 2d. The check before a publication is for slice 3, and the scanner of 2c can serve it. |
| pnpm refuses a release that is younger than seven days (`minimumReleaseAge: 10080`) | #25 | The eight `@earendil-works` packages of pi 1.8.0 were published on 2026-12-03 between 12:34 and 12:41 UTC. pnpm refuses them until 2026-12-10 12:41 UTC. The human ruled that 2a does not wait: see R18. |
| Every action is pinned to a full commit, and only an action that GitHub owns is allowed | #25 | If the runner needs a set-up step for Podman, it is a `run` step and not an action of another owner. |
| pi 1.8.0 is installed by `npm ci` for the weekly DbC run, from `.github/dbc/pi/` | #18 | The dependency of R1 is in the repository already, as a harness. After 2a, two files hold the version of pi: `.github/dbc/pi/package.json` and `agent/package.json`. |
| The `dbc` skill, and the weekly DbC check of the newest built slice | #18, #27 | Step 2 of "How a layer is worked". See also "Open for the pull request of 2a". |
| The contract of slice 1 changed, and its layout is now a root with one directory for each table | #20, #38, #41 | Nothing in slice 2: no layer reads a record. For slice 3, see "Open for slice 3". |
| An error code has exactly three parts after `error`, each in snake_case, and the constructor of an error refuses another form | R45 of slice 1, `contracts/src/error.ts` | The twelve error codes of 2a have that form. The constructor accepted each one on 2026-12-08. |
| `contracts/src/v1/convention.test.ts` takes in every exported value of `contracts/src/v1/` that holds an `entity` and a `schema` | #41 | `agent.ts` of 2a exports no such value, so that test does not change. The output file of 2e has the form of a record file, so it can enter that test. |
| A quiz is optional and gates nothing. A slice is done when its checks pass and it is merged. | `AGENTS.md` rules 6 and 7, commit `e712946` | No quiz blocks the build of 2a, and no layer waits for one. "How a layer is worked" lost its quiz step. |
| The gate is `node --run check`. pnpm installs and does not run the gate. | #40 | The plan says `node --run check`, and `agent` stands for `node --run agent`. The script of `package.json` is the same, so `pnpm run agent` works too. |
| The vocabulary says `execution`, and `run` is a word not to say for it | `docs/vocabulary.md` | Plan ruling 52 names a second thing "a run of an agent". Layer 2a adds the term `agent run` to the vocabulary, so that the two are not mixed. |

## What pull request #34 changes

Pull request #34 holds the plan of slice 4 (evaluation) and slice 5 (dogfooding), with plan rulings 53 to 60. The human ruled them on 2026-12-08. They are not on `main` until #34 merges, so a number below can still change. Three comments on issue #21 say what each one does to slice 2.

| Ruling in #34 | What it does to slice 2 |
| ------------- | ----------------------- |
| Plan ruling 59: a contract defines what an agent produces for its worker. The human ruled that a new layer 2e builds it, after 2d and before slice 3. | See R16 and `2e-agent-output.md`. Layer 2a stays as it is planned, with the last text on the standard output. |
| Plan ruling 56: the agent uses the authentication file of pi, by the option `--credential <file>` of `agent prompt` | Layer 4a adds the option, so 2a does not change. It rules the first point of "Open for slice 4". Layer 2b must accept that file as a mount. |
| Plan ruling 55: a message to an execution that runs | Layer 5a adds an option to `agent run` that passes the standard input, and `agent prompt` reads a message from it. Layer 2a stays as it is. |
| Plan ruling 58: an execution has a limit of time and of cost | The worker stops its agent by the stop of plan ruling 52, so no command of 2a changes. The limit of cost needs the usage of each turn while the agent runs. That is the event part of 2e. |
| Plan ruling 60: a resume continues the session of an agent run | Layer 5b adds one option to `agent prompt`, which opens a session file that is there. No layer of slice 2 changes. |
| Plan ruling 53: dogfooding is slice 5, and the server moves to slices 6 to 10 | "Open for slice 4" keeps its number. This plan gains "Open for slice 5". |
| The rules of dogfooding: a file passes the scanner of 2c before it is published, and no dogfooding starts before 2d | A second use of the scanner, as the plan of 2c says already. |

## Before the build of 2a starts

Nothing blocks it. Every decision is ruled, no quiz gates the start (rule 7), and the install of pi does not wait (R18).

## Trials

All trials ran on macOS with Podman 5.5.1, pi 1.8.0 and the image `node:24-bookworm-slim`. The scripts are in `.dev/trial-slice-2/`.

| # | Trial | Result |
| - | ----- | ------ |
| T1 | A pi SDK session with a provider from a `models.json` file that points at a fake of 36 lines, which speaks the Anthropic Messages API | The prompt completed. The fake scripted two `read` calls and one final text. A session file was written to the directory that we chose. |
| T2 | An inline extension blocks a `read` call in `tool_call` | The tool did not run. The model received the reason as a failed tool result. |
| T3 | The agent in one container and the fake in a second container, both on a private Podman network | The agent reached the fake by its container name. No port was opened on the host. The run took 1 second. |
| T4 | The configuration directory mounted read-only | **It failed.** Pi creates `auth.json` and a lock directory next to it. With the state of pi in a directory of the container and only `models.json` mounted read-only, the run passed. |
| T5 | In the run of T3, a scripted `bash` call printed the file that `read` had refused, printed the mounted `models.json` and listed the state directory of pi | **The secret reached the model.** A guard on `read` alone does not hold. This is why 2d exists. |
| T6 | `tsc` with our `tsconfig.json` on a file that imports the pi SDK | **43 errors, all TS1543, all inside the declaration files of `@earendil-works/pi-ai`.** None in our file. With `skipLibCheck` the check passes. |
| T7 | A stop of a run (plan ruling 52). The fake scripts a `bash` call that sleeps for 60 seconds. Then `podman stop` with a limit of 10 seconds sends `SIGTERM` to the container. Run on 2026-12-08. | See the list below. |

What T7 showed:

- **With no signal handler in the agent process, the stop took 10 seconds.** The process ignored `SIGTERM`, and Podman killed the container. The exit code was 137.
- **With a handler that calls `abort()` of the pi session, the stop took under 1 second.** The abort took 4 ms. The process exited with 1. The session file held the tool call and the aborted message.
- **A command that ignores `SIGTERM` stopped in the same way.** The abort took 5 ms.
- **A frozen container was killed after 10 seconds, with exit code 137.** The trial froze it with `podman kill --signal STOP`. This is how a test reaches the kill.
- **A `SIGTERM` to the `podman run` process on the host reached the container too.** Podman sets no limit on that path, so a container that does not answer would stay. `agent run` therefore stops its container itself.

Not proven yet: T3 on GitHub Actions. The runner `ubuntu-latest` should carry Podman, and I did not verify its version or its container name lookup. Step 1 of 2a proves it before anything else is built.

## Ruled so far

| # | Layer | Ruling |
| - | ----- | ------ |
| R1 | 2a | The dependency `@earendil-works/pi-coding-agent` 1.8.0 is approved, at the exact version. It was D2. |
| R2 | 2a | The commands of the agent are approved as the plan of 2a defined them: three subcommands, the mount syntax, the exit codes and the error codes. It was D7. R13 changes it. |
| R3 | 2a | The agent loads context files only from the working directory (`AGENTS.md`, `CLAUDE.md`). No `.pi/` resource of the working directory loads: no extension, skill, prompt template, setting or MCP server. An extension is code, and a task repository is not trusted. It was D8. |
| R4 | 2a | The image has the base `node:24-bookworm-slim`, pinned by digest, plus `git`, `ripgrep` and `ca-certificates`. The agent runs as root inside the container, under rootless Podman, so a file that it writes to a mount belongs to the host user. The container and the mount list are the boundary, not the user. It was D9. |
| R5 | all | The term is `extension`, the official name in pi. The secret guard is an extension of the agent. `hook` is the convention of the dotagents repository and is not a term of KanthorD. It names only the path `dotagents/hooks/secret-guard` and a Git hook. |
| R6 | all | Slice 2 is cut into the four layers 2a to 2d. Each layer has its own plan file, its own session and its own pull request, so that the human reviews each one with care. It was D1. R16 adds a fifth layer. |
| R7 | 2a | `tsconfig.json` gains `skipLibCheck: true` (T6). Our code is still checked against the types of every library. The declaration files of a library are no longer checked themselves. It was D3. |
| R8 | 2a | The gate needs a running Podman: `node --run check` runs the container tests, also in the pre-commit hook. With no Podman the gate fails with a message that says so. It never skips. Later a step named `bootstrap` runs the prerequisites, and Podman is one of them. That step is not part of slice 2. It was D4. |
| R9 | all | The container engine is Podman for now. Docker (plan ruling 7) comes later. It was D5. |
| R10 | 2a | The fake model provider speaks the Anthropic Messages API and runs in its own container on a private network (T1, T3). It was D6. |
| R11 | 2c | The scanner of `dotagents/hooks/secret-guard` (commit `8f4da4e`) is ported to TypeScript, with the same behaviour. The human grants the use of regular expressions for this port, because it is the easiest way to get it done. They sit under the marker comment of plan ruling 45. It was D11. |
| R12 | 2d | Layer 2d is built (T5). It was D12. |
| R13 | 2a | Ruled by the human on 2026-12-08 as plan ruling 52. A run of an agent stops in two ways, with the same result: a `SIGTERM` or a `SIGINT` to `agent run`, and the command `agent stop <name>` for a run that `agent run --name <name>` started. Both stop the container with a limit of 10 seconds, kill it after that, and remove it. `agent prompt` aborts the session and exits with an error code. The files that the agent wrote stay on the mounts. This changes R2. R14 rules what the ruling leaves open. |
| R14 | 2a | Ruled by the human on 2026-12-08. It was D13, what plan ruling 52 leaves open in the commands. The four points are below the table. |
| R15 | 2a | Ruled by the human on 2026-12-08. The path table of `AGENTS.md` rule 5 gains the row `agent/` at level 3: an agent decides a change of its internals and lists the decision in its report. The contract of the agent is in `contracts/src/v1/agent.ts`, so it stays at level 2 by its path. A one-way decision in `agent/` stays at level 2 too, for example a change of a security boundary. The pull request of 2a adds the row, because it creates the directory. It was D10. |
| R16 | 2e | Ruled by the human on 2026-12-08, as plan ruling 59 and as R8 of slice 5, both in pull request #34. A contract defines what an agent produces for its worker, and a new layer 2e builds it, after 2d and before slice 3. Layer 2a stays as it is planned. The form of the output is ruled when 2e starts. |
| R17 | 2a | Ruled by the human on 2026-12-08. The option of `agent prompt` for the models file stays `--models`, as R2 approved it. It is a plural name that the human names as an exception of plan ruling 32, with `bindings` and `externals`. It is the name of the file `models.json` of pi. The lint of singular names reads a name in the code and not the text of an option, so the check does not change: the code names the value in the singular. It was D14. |
| R18 | 2a | Ruled by the human on 2026-12-08. pi 1.8.0 is installed at its exact version, and the install does not wait for the seven days of `minimumReleaseAge`. The pull request of 2a adds the eight `@earendil-works` packages at `1.8.0` to `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`, as #25 did for Biome 2.6.10. The ruling covers these eight exact versions and no other package. An install after 2026-12-10 12:41 UTC needs no line. |

What R14 rules:

1. **The form of a name.** At most 64 characters. Each one is a letter, a digit, `-` or `.`. The human took `_` out of the proposal and set the length to 64.
2. **Five error codes.** `error.agent.prompt.stopped`, `error.container.command.killed`, `error.container.name.malformed`, `error.container.name.taken` and `error.container.name.unknown`.
3. **`agent stop` stops only a run of `agent run`.** Another container of the host with that name is an unknown name.
4. **`agent stop` exits with 0 when the container is gone,** whether it stopped in the limit or was killed. The `agent run` process reports which one happened. A stop of a run that already ended is `error.container.name.unknown`.

What follows from the form of a name, read from Podman 5.5.1 on 2026-12-08:

- **The first character is a letter or a digit.** Podman refuses a name that starts with `-` or `.`: `names must match [a-zA-Z0-9][a-zA-Z0-9_.-]*`. A name has at least one character.
- **An execution id is not a name as it is,** because `execution_<ulid>` holds `_`. The worker of slice 3 makes the name of its agent run from the id. See "Open for slice 3".
- **A name of 64 characters cannot be looked up on a Podman network.** A name of 63 characters can. No layer of slice 2 looks up an agent run by its name: the agent looks up the fake, and the name of the fake is the choice of the test.

## Decisions to rule

None is open. A layer that finds a new decision adds it here.

## Open for the pull request of 2a

- **The weekly DbC check and the image.** The weekly check probes the newest slice whose status says that it is built. After 2a merges, that is 2a, and its probes run the commands of the agent. The `dbc` workflow then needs Podman and the image. The pull request of 2a says how, or raises it.

## Open for slice 3

These do not block slice 2.

- **Where a worker runs.** Plan ruling 16 puts a worker in a container, and `agent run` starts a container from the host. Pull request #30 leaves it to slice 3.
- **The name of an agent run.** An execution id holds `_`, which R14 refuses in a name. The worker makes the name from the id, for example with `-` in the place of `_`.
- **The mounts that a worker gives.** `docs/slices/1-file-based-contract.md` says under "The root" that the container of an agent gets its input read-only and one writable place for its output, and no directory of a table. `agent run` accepts any list of mounts.
- **The session file as an evidence.** The worker puts it under `file/` of its execution and writes its link with `fileLinkOf` of `contracts/src/v1/layout.ts`. Under `file/` only a regular file and a directory are accepted, and an evidence links each file once the execution ended (R55 and R73 of slice 1).
- **What the image carries for a task repository.** The image of R4 holds Node, `git` and `ripgrep`. This repository needs `pnpm` and its dependencies too. Pull request #34 lists it as a need from slice 3.
- **The check before a publication** (plan ruling 47), for the session file and for every file that becomes an evidence.

## Open for slice 4

These do not block slice 2.

- **The credential of the provider is ruled** in #34, as plan ruling 56: the authentication file of pi, by the option `--credential <file>` of `agent prompt`. Layer 4a adds the option. Trial T9 of #34 adds to T4. The file alone on a read-only mount works for a key that does not change. A login that pi renews needs a read-write mount. The directory on a read-only mount fails, as in T4.
- **The credential is inside the container with the model.** In T5 the `bash` tool read the mounted models file and listed the state directory of pi, as root. A key that the agent process can use, the model can read. A proxy on the host that adds the key is the only form that keeps it out. Pull request #34 records this with plan ruling 56, as a security boundary: the agent can read what it can use.

## Open for slice 5

These do not block slice 2.

- **The gate inside the container of an agent.** R8 makes the gate need a running Podman, and an agent run is inside a container. So a worker that builds this repository cannot pass the gate inside its agent run as it is. Pull request #34 holds it as M4, with a trial first. No trial ran.
- **Two options that later layers add to the commands of 2a:** the standard input for a message (layer 5a), and a session file to continue (layer 5b).
