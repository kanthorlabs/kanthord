# Slice 2: agent

Status: planned. Layer 2a is ruled and in build (#42). The plans of 2b to 2e are detailed (#43). Open: D31. Read against `main` at `c20db87`, and against pull request #34 at `a8782fd`, on 2026-12-08. The plans of 2b to 2e were detailed against `main` at `b366470`, after #34 merged, on 2026-12-09.

## Result

Our agent runs from one command inside a container. It completes a prompt against a model provider, sees only what is mounted on purpose, and refuses to read a file that holds a secret. A run of the agent stops on demand. The agent receives an input and produces an output, and it writes no record (plan ruling 49). A contract defines that output, so that a worker reads it by a program. Slice 3 (worker and client) starts this agent for a task.

## Layers

The plan says that this slice is cut when it starts. Each layer is one verifiable result on top of the layers that it needs (`AGENTS.md` rule 10). R19 rules which layer needs which, and the order.

| # | Layer | Plan file | What proves it |
| - | ----- | --------- | -------------- |
| 2a | Agent in a container | `2a-agent-in-container.md` | E2E with a fake model provider: the run command starts a container, the agent completes a prompt that calls a tool, a session file comes out, and a stop ends the run. |
| 2b | Mount rules and explicit variables | `2b-mount-rule.md` | E2E: the run command refuses the home directory, the root directory and any directory that contains them (plan ruling 22), and passes a variable of the environment only when the caller names it (R20). |
| 2c | Secret guard on `read` | `2c-secret-guard-on-read.md` | E2E: the agent refuses to read a file that holds a secret, and reads a clean file. |
| 2d | Secret guard on command output | `2d-secret-guard-on-command-output.md` | E2E: the output of a `bash` call that holds a secret reaches neither the model nor the session file. |
| 2e | Output of an agent | `2e-agent-output.md` | E2E: an agent run prints the events of pi as JSON lines, with the usage of each turn, and ends with its exit code and error line. The agent writes an output file, and a program derives its verdict: `finished`, `blocker`, `remaining` or `incorrect`. |
| 2f | Message to an agent run | `2f-message.md` | E2E: a message on the standard input of `agent run` reaches the agent, during a tool call and after the settle. Added by R24, so that the worker can send the errors of an output file back. |

The order, ruled as R19. Two streams run at the same time (rule 6), in three waves:

| Wave | Stream 1 | Stream 2 |
| ---- | -------- | -------- |
| 1 | 2a | The detailed plans of 2b to 2e |
| 2 | 2b | 2c |
| 3 | 2e | 2d |
| 4 | 2f, as D31 proposes | |

| Layer | Needs |
| ----- | ----- |
| 2b | 2a |
| 2c | 2a |
| 2d | 2c |
| 2e | 2a, and it starts after 2b |
| 2f | 2a. D31 proposes that it starts after 2e. |

Each layer has its own E2E test file: `e2e/agent.test.ts` for 2a, `e2e/agent-mount.test.ts` for 2b, `e2e/agent-secret-guard.test.ts` for 2c, `e2e/agent-secret-guard-output.test.ts` for 2d, `e2e/agent-output.test.ts` for 2e and `e2e/agent-message.test.ts` for 2f. So two streams of one wave never change the same test file. Only 2e changes the file of another layer: the expectations of 2a that read the standard output.

## How a layer is worked

The human ruled one plan file, one session and one pull request for each layer (R6), so that each layer gets a careful review.

1. A session opens the plan file of its layer and details it: the table of cases, the changed files, the steps. Every plan but 2f is detailed: 2a first, and 2b to 2e in #43. 2f is an outline (R24). What a plan can only write once 2a has merged is marked "after 2a".
2. Before a layer changes the contract of the layer before it, its session runs the `dbc` skill on that contract. The skill asks for it. Layer 2b is the first one: it adds error codes to the contract of 2a. Layer 2e changes that contract too.
3. The human rules the open decisions of that plan file.
4. The session builds the layer behind one issue, one branch and one pull request.
5. A layer starts when the layers that it needs are merged, in the wave of R19. A stream starts no new layer before its current one is merged (rule 6). A quiz is optional and gates nothing (rule 7).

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

Pull request #34 holds the plan of slice 4 (evaluation) and slice 5 (dogfooding), with plan rulings 53 to 60. The human ruled them on 2026-12-08, and #34 merged as `b366470` on 2026-12-09. It uses the trials T8 to T11. Three comments on issue #21 say what each one does to slice 2.

| Ruling in #34 | What it does to slice 2 |
| ------------- | ----------------------- |
| Plan ruling 59: a contract defines what an agent produces for its worker. The human ruled that a new layer 2e builds it, after 2d and before slice 3. | See R16 and `2e-agent-output.md`. Layer 2a stays as it is planned, with the last text on the standard output. R19 moves 2e next to 2d. The section "Output of an agent" of `5-dogfooding.md` is the source of the form, and its O1, O2 and O3 are the open decisions of 2e. |
| Plan ruling 56: the agent uses the authentication file of pi, by the option `--credential <file>` of `agent prompt` | Layer 4a adds the option, so 2a does not change. It rules the first point of "Open for slice 4". Layer 2b must accept that file as a mount. R20 adds a variable of the environment, for CI. |
| Plan ruling 55: a message to an execution that runs | Layer 5a adds an option to `agent run` that passes the standard input, and `agent prompt` reads a message from it. Layer 2a stays as it is. |
| Plan ruling 58: an execution has a limit of time and of cost | The worker stops its agent by the stop of plan ruling 52, so no command of 2a changes. The limit of cost needs the usage of each turn while the agent runs. That is the event part of 2e. |
| Plan ruling 60: a resume continues the session of an agent run | Layer 5b adds one option to `agent prompt`, which opens a session file that is there. No layer of slice 2 changes. |
| Plan ruling 53: dogfooding is slice 5, and the server moves to slices 6 to 10 | "Open for slice 4" keeps its number. This plan gains "Open for slice 5". |
| The rules of dogfooding: a file passes the scanner of 2c before it is published, and no dogfooding starts before 2d | A second use of the scanner, as the plan of 2c says already. |

## Before the build of 2a starts

Nothing blocks it. Every decision is ruled, no quiz gates the start (rule 7), and the install of pi does not wait (R18).

## Trials

T1 to T7 ran on macOS with Podman 5.5.1, pi 1.8.0 and the image `node:24-bookworm-slim`. T12 to T19 ran on 2026-12-09 on the same Mac, with pi 1.8.0 installed from `.github/dbc/pi/package-lock.json`, Node 24.15.0 and the fake on the loopback, outside a container: they ask what pi does, not what the container does. T15 ran `scan.sh` in the image too. The scripts are in `.dev/trial-slice-2/`.

The numbers T8 to T11 are taken by pull request #34 (`4-evaluation.md` and `5-dogfooding.md`), so the trials of 2026-12-09 start at T12.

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

What T12 to T19 showed. In T12 to T16 the fake scripted the calls, and an inline extension took the part of a guard: in `tool_result` it replaced the content of a result that held a marker text with `REDACTED`. A subscriber to the session and the handlers of the extension wrote every event to a file. The trial then looked for the marker in each event, in the session file and in the requests that the fake received.

| # | Trial | Result |
| - | ----- | ------ |
| T12 | Does `tool_execution_end` hold the output of a tool call before or after a `tool_result` handler changes it? A `bash` call printed a file with the marker twice, 0.5 seconds apart. | **After.** `tool_execution_end` held `REDACTED`, and so did `message_end` of the tool result, `turn_end`, `agent_end`, the session file and the next request. **`tool_execution_update` held the marker**, twice: it streams the output before `tool_result` runs. With no handler, the marker was in each of them. The order was `tool_execution_start`, `tool_call`, `tool_execution_update`, `tool_result`, `tool_execution_end`, `message_end`, `turn_end`, as the documents of pi say. |
| T13 | A handler that throws | **In `tool_call`, pi refuses the call:** the `read` did not run, and the model received the message of the error as a failed tool result. `tool_execution_end` had no `durationMs`. **In `tool_result`, pi keeps the output as it was:** the marker reached the model, the session file and every event. So a guard on `tool_call` fails closed by pi, and a guard on `tool_result` must catch its own error. |
| T14 | A secret in `details`. An `edit` changed the line under a line that held the marker. A `bash` call printed 5000 lines and then the marker. | **The content held no marker, but `details` did.** The `edit` result held a diff and a patch with the lines around the change. The cut `bash` output held its kept part again in `details.truncation.content`. A guard that replaced the content alone left the marker in the session file and in `tool_execution_end`. A guard that also set `details` to an empty object left it nowhere. pi never sent `details` to the model. A cut output is also kept whole in a temporary file that `details.fullOutputPath` names. |
| T15 | A file with a NUL byte and an AWS key on its second line | **`scan.sh` of `dotagents` at `8f4da4e` found nothing and exited with 0**, with GNU grep 3.8 in `node:24-bookworm-slim` and with BSD grep 2.6.0 of macOS: `grep -I` skips a binary file. **The `read` tool of pi sent the text of that file to the model,** the key included. The same file without the NUL byte was found. |
| T16 | The usage in the events | `turn_end` holds the assistant message, and its `usage` holds `input`, `output`, `cacheRead`, `cacheWrite`, `totalTokens` and `cost` with `input`, `output`, `cacheRead`, `cacheWrite`, `total` and `totalFromProvider: false`. The cost came from the prices of the models file, as T11 of #34 found in the session file. `agent_settled` holds `aborted`. One run gave `agent_start`, `turn_start`, `message_start`, `message_update`, `message_end`, `tool_execution_start`, `tool_execution_update`, `tool_execution_end`, `turn_end`, `agent_end` and `agent_settled`. A `message_end` of the role `system` holds the whole system prompt. |
| T17 | A credential from a variable of the environment. The models file pointed the provider `anthropic` at the fake and held no key. The values were made up. | **pi read the variable.** With `ANTHROPIC_API_KEY` set for the agent process and no `auth.json`, the fake received the key in `x-api-key`. **With both, the key of `auth.json` won.** With neither, the prompt failed before any request: `No API key found for anthropic.` **A scripted `bash` call `env` printed the key, and the model received it:** a variable is in the environment of every command, as a mounted file is readable (T5). |
| T18 | Two calls in one answer, on 2026-12-09. The fake scripted one answer with a `bash` call that writes an AWS key into `x.txt` and a `read` of `x.txt`, which held a clean text. An inline guard scanned the file in `tool_call` and refused a read that held the key. Run 8 times. | **pi ran both `tool_call` handlers first, and then both calls at the same time.** The order was `tool_call` of `bash`, `tool_call` of `read`, the end of `read`, the end of `bash`, in 8 of 8 runs. So the guard of the read scanned the file before the `bash` call wrote it. **The key leaked in none of the 8 runs,** only because `read` ended before `bash` had started its command. Nothing in pi orders the two, so a slower read or a faster write can leak. The docs of pi say the same: sibling calls are checked one by one, then run at the same time. |
| T19 | A symbolic link under an exempt directory, on 2026-12-09. `e2e/notes.md` pointed at `.env`, which held an AWS key. | **`scan.sh` at `8f4da4e` exempted the link and exited with 0,** because its exemption reads the path as it is given, and the path holds `/e2e/`. The same `.env` read by its own path was found. **The `read` tool of pi followed the link and sent the key to the model.** The agent can make such a link with one `bash` call. |

What follows for the plans: T12 answers the question of 2e, and R25 accepts what it shows about `tool_execution_update`. T13 and T14 change the plan of 2d: the guard catches its own error and handles `details` too, and R34 makes it cover every tool result and redact `details`. T15 is the base of R33. T17 is the base of R20 and R32.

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
| R19 | all | Ruled by the human on 2026-12-09. The layers of slice 2 run in two streams. 2b and 2c need 2a. 2d needs 2c. 2e needs 2a and starts after 2b. Wave 1: 2a and the detailed plans of 2b to 2e. Wave 2: 2b and 2c. Wave 3: 2e and 2d. This replaces the line "It starts after" of each plan file of a layer, and step 5 of "How a layer is worked". It also changes the order of R16: 2e no longer waits for 2d, and slice 3 still starts after 2e. |
| R20 | 2b | Ruled by the human on 2026-12-09, on D15 and D16. A credential reaches the container of an agent only when the caller names it: a file by its exact path, as a mount of that one file, or a variable of the environment by its name. `agent run` passes nothing by itself. On the machine of a developer the credential is the `auth.json` of pi. In CI it is a secret in a variable, and the agent reuses the variables that pi reads already, for example `ANTHROPIC_API_KEY` (T17). KanthorD adds no credential format of its own. This rules D16: the exact path of `auth.json` is accepted as a mount. D15 keeps what R20 leaves open, and D29 asks for the option of a variable. The human said "bindings" for these. The term `bindings` of KanthorD is the mandatory resources of a task, so this plan says mount and variable. |
| R21 | 2e | Ruled by the human on 2026-12-09, on D22 and D28. The agent writes the output file. The check of the file by its schema is the work of the worker or the client, not of the agent. When the file does not match the schema, the worker sends the errors back to the agent, so that the agent knows what to fix and writes the file again. This rules D28: `agent prompt` checks nothing. D30 asks how the errors reach the agent. |
| R22 | 2e | Ruled by the human on 2026-12-09, on D23. The event lines reuse the events of pi. An event of KanthorD is added only for what pi does not give. Each new event answers a business question and names exactly its reader. No reader, no new event. |
| R23 | 2b | Ruled by the human on 2026-12-09, on D15, as recommended. A directory source is refused when it is, is inside, or contains one of: `~/.ssh`, `~/.gnupg`, `~/.aws`, `~/.azure`, `~/.config/gcloud`, `~/.config/gh`, `~/.kube`, `~/.docker` and `~/.pi`. A file source named by its exact path is accepted wherever it is. Everything that relates to a credential needs an explicit action to pass into the container. |
| R24 | 2e, 2f | Ruled by the human on 2026-12-09, on D30, as recommended. The worker sends the errors of an output file back to the agent as a message of plan ruling 55, during the hold time of R4 of slice 5. It sends them back at most twice, and then reads the file as missing. The option of layer 5a that carries a message, the standard input of `agent run` read by `agent prompt`, moves before slice 3 as layer 2f. The message record and the worker part of 5a stay in slice 5. |
| R25 | 2e | Ruled by the human on 2026-12-09, on D25. The event lines pass every event of pi, `tool_execution_update` included. That event carries the output of a command while it streams, before the secret guard runs (T12). This is accepted as a known limit: the file of the events passes the check before a publication (plan ruling 47) in slice 3, and the guard of 2d still keeps the secret from the model and the session file. So 2e does not wait for 2d. |
| R26 | 2e | Ruled by the human on 2026-12-09, on O1. The output file has no `claim`: it looks like a status. The code computes from the file whether the execution needs a handoff: a `blocker` that is not empty, or a `remaining` that is not empty, needs one. A blocker and remaining work need different flows, which are defined later. Slice 2 prepares the computation: a function of the contract that lists the sections that need a handoff. A status column is added later, if the flows need one. The rest of O1 is ruled as recommended: the table of "Output of an agent" in `5-dogfooding.md`, which this pull request changes to drop `claim`. |
| R27 | 2e | Ruled by the human on 2026-12-09. The worker derives one output verdict from the output file, by a fixed order: `incorrect` when the file is missing or breaks the schema, then `blocker`, then `remaining`, else `finished`. The human chose `finished` over `ready`: the agent finished its work, and the verification judges it, with a review by an agent or a human that a later flow can add. `incorrect` stays between the worker and the agent: the worker asks the agent to fix the file until it is not `incorrect`. After the last try of R24 the worker ends the execution with `error.output.verdict.incorrect`, and the task becomes `blocked`. This replaces "reads the file as missing" in R24. `blocker` and `remaining` end the execution with `error.output.verdict.blocker` and `error.output.verdict.remaining`. So `outcomeOf` sets the task status with no change, and the flows of a handoff tell the two apart by the error code. The verdict replaces the list of sections of R26. |
| R28 | 2e | Ruled by the human on 2026-12-09, on O2, as recommended. The worker says in its prompt that the agent writes the output file: the path, the form and the rule to write it before the last answer. A client tool that takes the parts and writes the file comes only when the numbers show that the agent often ends `incorrect`. `agent prompt` has no option for the path or the form. |
| R29 | 2e, 3 | Ruled by the human on 2026-12-09, on O3, as recommended. After the agent settles, the worker derives the verdict of R27. `finished`: it runs the verification at once, with no hold time. `incorrect`: it sends the errors back as a message at once, with no hold time, and after the second message it ends the execution with `error.output.verdict.incorrect`. `blocker` or `remaining`: it waits for the hold time of R4 of slice 5, so that the giver can answer by a message. When no message comes, it ends the execution with the error code of the verdict, the task becomes `blocked`, and the handoff follows. The flows of a handoff, defined later, can narrow the wait. This narrows R4 of slice 5. Work of slice 3. |
| R30 | 2e | Ruled by the human on 2026-12-09, on D23, as recommended. Layer 2e adds no event of its own. The event lines are the events of pi, unchanged, in the form of `pi --mode json`, with the session header first. The start is that header. The end is the exit code and the error line of 2a, which the worker reads, and the orchestrator reads the error in the execution record. The names of pi stay camelCase: they are names of pi, not of KanthorD, so plan ruling 26 does not apply to them. |
| R31 | 2b | Ruled by the human on 2026-12-09, on D17. `agent run` refuses a mount whose target is, or contains, a system directory of the agent: the directory of the code of the agent in the image, or the state directory of pi. The error code says so: `error.container.mount.system_agent_target`. The paths are read from the image after 2a. A path that the agent also needs outside these two, for example the directory of Node, is raised then. |
| R32 | 2b | Ruled by the human on 2026-12-09, on D29, as recommended. `agent run --env <name>` passes one variable of its environment into the container, under the same name. It can repeat, and it takes the name only: Podman reads the value from its own environment, so the value is in no command line. Nothing is passed without it. Three error codes: `error.container.env.malformed`, `error.container.env.missing` and `error.container.env.duplicate`. |
| R33 | 2c, 2d | Ruled by the human on 2026-12-09, on D18, as recommended. The scanner scans a text with a NUL byte like any other text. `scan.sh` skips it with `grep -I`, and T15 shows that the skip lets a key reach the model. This changes R11 for this one point: the port keeps every other behaviour of `scan.sh`. |
| R34 | 2c, 2d | Ruled by the human on 2026-12-09, on D19. The guard of 2d checks every tool result, `read` included. On a match it replaces the content with the reason, and it redacts `details`: `details` stay, because the self-improvement reads them. The redaction matches the detection of the guard: the scanner of 2c returns each match with its position, and the redaction replaces exactly those spans with a marker that names the kind and never the value. R36 gives the marker its form. When a match is left after the redaction, or the redaction throws, the guard removes `details` entirely. |
| R35 | 2c, 2d | Ruled by the human on 2026-12-09, on D32, as recommended. The exemptions of a path check the real path, with every symbolic link, `.` and `..` resolved, in 2c and in 2d. This changes R11 at a second point, after R33. |
| R36 | 2c, 2d | Ruled by the human on 2026-12-09. The detection of a secret is a contract, shared by every program that asks whether a text holds one: `contracts/src/v1/secret.ts` holds `SecretKind`, the 13 kinds as codes in snake_case, `secretMatchListOf`, `redactSecret`, the error codes of the guard and the regular expressions. Only the pi part is in `agent/src/extension/secret-guard.ts`: the path that pi reads, the exemptions of a path, and the `tool_call` and `tool_result` handlers. The marker of a redaction is a code like an error code: `redacted.secret.<kind>`. The reasons are error codes with a detail: `error.secret.read.refused`, `error.secret.output.redacted` and `error.secret.scan.failed`. This changes R11 at a third point: the text of `pi.ts` and `claude-bash.sh` is no longer printed. |
| R37 | 2d | Ruled by the human on 2026-12-09, on D20, as recommended. One unit test file, `agent/src/extension/secret-guard.test.ts`, for the three failure paths of the guard of 2d: a scanner that throws, a redaction that throws, and a match left after the redaction. Each one expects the reason in the content and no `details`. It has an entry in `checks/e2e-first.json`, because no input of a program reaches these paths. |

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

The open decisions of 2b to 2f, and the new decisions that the detailed plans found. O1, O2 and O3 of `5-dogfooding.md` were the open decisions of 2e, and R26, R28 and R29 rule them. Each one carries a recommendation. The human rules. A layer that finds a new decision adds it here.

| # | Layer | Decision | Recommendation | Door |
| - | ----- | -------- | -------------- | ---- |
| D31 | 2f | New, from R24. Where layer 2f sits in the order of R19. | 2f needs 2a. Both streams are full in waves 2 and 3, so 2f is wave 4, after 2e in its stream. Slice 3 starts after 2f. | Two-way: an order of work. It extends R19, so the human rules it. |

Ruled or gone, with no decision left:

- **D15** is ruled by R23, **D16** by R20, **D25** by R25, **D28** by R21, **D30** by R24, **O1** by R26, **O2** by R28, **O3** by R29 and **D23** by R30 and **D17** by R31 and **D29** by R32 and **D18** by R33, **D19** by R34 and **D32** by R35 and **D20** by R37.
- **D21** and **D22** became O1 and O2.
- **D24** follows from R22: the usage is the `usage` of `turn_end`, with the tokens and the cost (T16).
- **D26** follows from R22: the last text is the content of the last `message_end` with the role `assistant`.
- **D27** falls away with R21 and R28: no option for the path of the output file.

## After 2a

What the detailed plans cannot write before the contract and the code of 2a have merged:

- **2b**: the `dbc` run on the contract of 2a, and its findings. The system directories of the agent in the image, for R31.
- **2c**: where `agent prompt` builds its resource loader, and where the shared test setup of 2a lives.
- **2e**: the `dbc` run on the contracts of 2a and 2b. The exact list of the cases of `e2e/agent.test.ts` whose expectation changes.
- **All**: the method of 2a to assert that no container started, which 2b reuses.

## Open for the pull request of 2a

- **The weekly DbC check and the image.** The weekly check probes the newest slice whose status says that it is built. After 2a merges, that is 2a, and its probes run the commands of the agent. The `dbc` workflow then needs Podman and the image. The pull request of 2a says how, or raises it.

## Open for slice 3

These do not block slice 2.

- **Where a worker runs.** Plan ruling 16 puts a worker in a container, and `agent run` starts a container from the host. Pull request #30 leaves it to slice 3.
- **The name of an agent run.** An execution id holds `_`, which R14 refuses in a name. The worker makes the name from the id, for example with `-` in the place of `_`.
- **The mounts that a worker gives.** `docs/slices/1-file-based-contract.md` says under "The root" that the container of an agent gets its input read-only and one writable place for its output, and no directory of a table. `agent run` accepts any list of mounts.
- **The session file as an evidence.** The worker puts it under `file/` of its execution and writes its link with `fileLinkOf` of `contracts/src/v1/layout.ts`. Under `file/` only a regular file and a directory are accepted, and an evidence links each file once the execution ended (R55 and R73 of slice 1).
- **What the image carries for a task repository.** The image of R4 holds Node, `git` and `ripgrep`. This repository needs `pnpm` and its dependencies too. Pull request #34 lists it as a need from slice 3.
- **The check before a publication** (plan ruling 47), for the session file and for every file that becomes an evidence. The file of the events needs it most: it holds the output of each command before the guard (R25).

## Open for slice 4

These do not block slice 2.

- **The credential of the provider is ruled** in #34, as plan ruling 56: the authentication file of pi, by the option `--credential <file>` of `agent prompt`. Layer 4a adds the option. R20 adds a variable of the environment for CI, which pi reads with no option (T17), and 2b passes it by R32. Trial T9 of #34 adds to T4. The file alone on a read-only mount works for a key that does not change. A login that pi renews needs a read-write mount. The directory on a read-only mount fails, as in T4.
- **The credential is inside the container with the model.** In T5 the `bash` tool read the mounted models file and listed the state directory of pi, as root. A key that the agent process can use, the model can read. A proxy on the host that adds the key is the only form that keeps it out. Pull request #34 records this with plan ruling 56, as a security boundary: the agent can read what it can use.

## Open for slice 5

These do not block slice 2.

- **The gate inside the container of an agent.** R8 makes the gate need a running Podman, and an agent run is inside a container. So a worker that builds this repository cannot pass the gate inside its agent run as it is. Pull request #34 holds it as M4, with a trial first. No trial ran.
- **Two options that later layers add to the commands of 2a:** the standard input for a message (layer 5a), and a session file to continue (layer 5b). R24 moves the first one before slice 3, as layer 2f, so that the worker can send the errors of an output file back to the agent (R21).
