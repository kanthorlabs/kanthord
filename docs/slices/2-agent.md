# Slice 2: agent

Status: ruled, except D10. Nothing is built.

## Result

Our agent runs from one command inside a container. It completes a prompt against a model provider, sees only what is mounted on purpose, and refuses to read a file that holds a secret. Slice 3 (worker and client) starts this agent for a task.

## Layers

The plan says that this slice is cut when it starts. Each layer is one verifiable result on top of the layer before it (`AGENTS.md` rule 10).

| # | Layer | Plan file | What proves it |
| - | ----- | --------- | -------------- |
| 2a | Agent in a container | `2a-agent-in-container.md` | E2E with a fake model provider: the run command starts a container, the agent completes a prompt that calls a tool, and a session file comes out. |
| 2b | Mount rules | `2b-mount-rule.md` | E2E: the run command refuses the home directory, the root directory and any directory that contains them (plan ruling 22). |
| 2c | Secret guard on `read` | `2c-secret-guard-on-read.md` | E2E: the agent refuses to read a file that holds a secret, and reads a clean file. |
| 2d | Secret guard on command output | `2d-secret-guard-on-command-output.md` | E2E: the output of a `bash` call that holds a secret reaches neither the model nor the session file. |

## How a layer is worked

The human ruled one plan file, one session and one pull request for each layer (R6), so that each layer gets a careful review.

1. A session opens the plan file of its layer and details it: the table of cases, the changed files, the steps. The plan of 2a is detailed. The plans of 2b, 2c and 2d are outlines.
2. The human rules the open decisions of that plan file.
3. The session builds the layer behind one issue, one branch and one pull request.
4. After the merge, another session runs the quiz of that pull request (rule 7).
5. The next layer starts only then (rule 6).

This file holds what the layers share: the trials, the rulings and the open decisions. A ruling of any layer is recorded in the table below, so that a ruling number is unique in slice 2.

## Before the build of 2a starts

- **Rule 6 blocks the start.** A stream does not start a slice until the last one is done, and done includes the quiz. Only pull request #2 holds the comment `Quiz: passed`. Pull request #8 (slice 1) has none. Neither have #4, #7, #10, #12, #14 and #16. The human takes the quiz of #8 at least, in another session.
- The human rules D10.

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

Not proven yet: T3 on GitHub Actions. The runner `ubuntu-latest` should carry Podman, and I did not verify its version or its container name lookup. Step 2 of 2a proves it before anything else is built.

## Ruled so far

| # | Layer | Ruling |
| - | ----- | ------ |
| R1 | 2a | The dependency `@earendil-works/pi-coding-agent` 1.8.0 is approved, at the exact version. It was D2. |
| R2 | 2a | The commands of the agent are approved as the plan of 2a defines them: three subcommands, the mount syntax, the exit codes and the error codes. It was D7. |
| R3 | 2a | The agent loads context files only from the working directory (`AGENTS.md`, `CLAUDE.md`). No `.pi/` resource of the working directory loads: no extension, skill, prompt template, setting or MCP server. An extension is code, and a task repository is not trusted. It was D8. |
| R4 | 2a | The image has the base `node:24-bookworm-slim`, pinned by digest, plus `git`, `ripgrep` and `ca-certificates`. The agent runs as root inside the container, under rootless Podman, so a file that it writes to a mount belongs to the host user. The container and the mount list are the boundary, not the user. It was D9. |
| R5 | all | The term is `extension`, the official name in pi. The secret guard is an extension of the agent. `hook` is the convention of the dotagents repository and is not a term of KanthorD. It names only the path `dotagents/hooks/secret-guard` and a Git hook. |
| R6 | all | Slice 2 is cut into the four layers 2a to 2d. Each layer has its own plan file, its own session and its own pull request, so that the human reviews each one with care. It was D1. |
| R7 | 2a | `tsconfig.json` gains `skipLibCheck: true` (T6). Our code is still checked against the types of every library. The declaration files of a library are no longer checked themselves. It was D3. |
| R8 | 2a | The gate needs a running Podman: `pnpm run check` runs the container tests, also in the pre-commit hook. With no Podman the gate fails with a message that says so. It never skips. Later a step named `bootstrap` runs the prerequisites, and Podman is one of them. That step is not part of slice 2. It was D4. |
| R9 | all | The container engine is Podman for now. Docker (plan ruling 7) comes later. It was D5. |
| R10 | 2a | The fake model provider speaks the Anthropic Messages API and runs in its own container on a private network (T1, T3). It was D6. |
| R11 | 2c | The scanner of `dotagents/hooks/secret-guard` (commit `8f4da4e`) is ported to TypeScript, with the same behaviour. The human grants the use of regular expressions for this port, because it is the easiest way to get it done. They sit under the marker comment of plan ruling 45. It was D11. |
| R12 | 2d | Layer 2d is built (T5). It was D12. |

## Decisions to rule

| # | Decision | Recommendation | Door | Blocks |
| - | -------- | -------------- | ---- | ------ |
| D10 | The delegation row of `agent/` in `AGENTS.md` | `agent/` at level 3. The contract of the agent is in `contracts/src/v1/agent.ts`, so it stays at level 2 by its path. The alternative is `agent/` at level 2: the human approves every change in it. | level 1 | 2a |

## Open for slice 4

These do not block slice 2. They need a ruling before the evaluation uses a real provider.

- **The credential of the provider.** Plan ruling 16 names the pi `auth.json` as a mount. T4 shows that pi cannot use it on a read-only mount, because pi creates a lock directory next to the file. The choices are a key in an environment variable, or a read-write mount of a directory that holds `auth.json`.
- **The credential is inside the container with the model.** In T5 the `bash` tool read the mounted models file and listed the state directory of pi, as root. A key that the agent process can use, the model can read. A proxy on the host that adds the key is the only form that keeps it out.
