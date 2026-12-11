# Slice 4: evaluation

Status: planned, as an outline. Ruled in part by the human on 2026-12-08: see "Ruled so far". Not started. It starts after slice 3 is done. Its session details this plan, and the human rules what is still open, before the build. Read against `main` at `419bbd5` on 2026-12-08.

`5-dogfooding.md` holds the loop that this slice is one half of: run, measure, improve.

## Result

One command runs a set of scenarios with the worker of slice 3, a real model provider and a real hosted Git remote. Code writes one measurement for each execution. A report compares two evaluations, so that a change of the agent or of the worker is judged by numbers. Milestone 1 is the first evaluation that passes.

## What an evaluation is

- **It has a fixed input.** A scenario is a task and a repository at a position. The same scenario gives the same input each time.
- **It has no orchestrator.** Nobody watches an execution, and nobody sends a message. An evaluation that someone steered cannot be compared with another one. The worker refuses a message during an evaluation.
- **Each execution starts fresh.** An evaluation never resumes the work of an earlier execution (plan ruling 58).
- **It asserts on results,** not on model wording: the status of the task, the outcome, the evidence and the state of the repository. The plan already says so.
- **It covers the client only** (plan ruling 8), and it is not an E2E test and not a part of the gate. Its own code has E2E tests with the fake model provider.

## Layers

Each layer is one verifiable result on top of the layer before it (`AGENTS.md` rule 10), with its own plan file, session and pull request, as in slice 2.

| # | Layer | What proves it |
| - | ----- | -------------- |
| 4a | Real resources | The scenario of slice 3 runs once with a real model provider and a real hosted Git remote. The agent takes its credential from the authentication file of pi (R1), and the worker makes the pull request (R2). `.dev/evals/<run>/` holds the task root and the session file, and the verification of the task decides. An execution that reaches its limit of time ends as `blocked` (R3). This is the slice 4 of the plan before this change. |
| 4b | Measurement | E2E with the fake model provider: a script with a known usage and a known number of tool calls gives a measurement with exactly these numbers. An execution that reaches its limit of cost ends as `blocked` (R3). |
| 4c | Scenario set and comparison | E2E with the fake model provider: two evaluations with two scripts, and the report names the scenario that got worse. Then the first baseline with a real model provider. |

## Scenario

A scenario is a task (requirement, criterion, verification, label) and a repository at a position. It lives in `evals/scenario/<name>/`, in the layout of the file-based contract, so that the worker takes it as any other task.

Three sources, in this order:

1. **The scenario of slice 3.** Layer 4a runs it.
2. **A merged pull request of this repository, replayed.** The position is the parent commit of the pull request. The requirement is the text of its issue. The verification is the tests of that pull request and the gate. Each slice writes its E2E test first (rule 12), so a merged pull request carries its own verification, and it has one known good answer.
3. **An execution of dogfooding that went wrong** (slice 5). The task, its position and its verification are frozen as a scenario. The fix is proved on it, and it stays as a guard against the same failure.

A scenario runs several times for one variant, because a model does not give the same output twice. This repository has measured it once: two runs of the `dbc` skill with the same text found 48 items together and shared 34 of them (`.agents/skills/dbc/SKILL.md`, "One run is not the whole answer").

## Variant

A variant is what an evaluation holds fixed and what a comparison changes:

- the model provider, the model and its thinking level,
- the revision of the agent: the commit of `agent/` and the digest of its image,
- the kind of the worker and its revision,
- the version of pi.

Each evaluation names its variant. A comparison is between two evaluations of the same scenario set with two variants.

## Measurement

Code computes one measurement for each execution. No agent writes a number (rule 3).

| Group | Measure | Source |
| ----- | ------- | ------ |
| Result | The outcome. For each command of the verification: passed or not. | The execution record and the evidence records |
| Cost | The duration. The tokens: input, output, cache read, cache write. The cost in USD. | The execution record and the session file |
| Effort | The turns of the agent. The tool calls, and how many failed. The calls that the secret guard refused. | The session file |
| Limit | Whether the execution ended at its limit of time or of cost. | The error of the execution record |
| Retry | Which execution of its task this one is. | The execution records of the task |

Slice 5 adds the messages of the orchestrator and what happened to the pull request.

Read on 2026-12-08 from a session file that pi 1.8.0 wrote in trial T8 (`5-dogfooding.md`): each message of the agent holds `usage` with `input`, `output`, `cacheRead`, `cacheWrite`, `totalTokens` and `cost`, and each entry holds a timestamp. So the cost and the effort need no new output of the agent. The format of the session file belongs to pi, so the code that reads it is the one place that a new version of pi can break.

**Trial T11**, on 2026-12-08, with the machine and the versions of T9. The scripts are in `.dev/trial-slice-4/`. The fake reported a usage of 1,000,000 input tokens and 1,000,000 output tokens for one turn. The models file defined three models:

| The model in the models file | The cost that pi wrote for the turn |
| ---------------------------- | ----------------------------------- |
| With `cost.input` 3 and `cost.output` 15, in USD for a million tokens | 18 |
| With no `cost` | 0, with no error and no warning |
| With each price 0 | 0 |

What T11 showed:

- **The cost in USD comes from the prices of the models file,** and not from the model provider. pi marks it so: `totalFromProvider` is `false`.
- **A model with no price costs 0.** A limit of cost then never stops its execution. R4 rules what the worker does.
- **The tokens are there in each case.** They do not depend on a price.
- **Not tried:** a real model provider, and a model that pi knows without a models file.

## Report

- For each scenario of one evaluation: how many of its executions passed, and the middle value of the cost and of the duration.
- For two evaluations: each scenario as better, the same or worse.
- A good agent and a good worker are defined by these numbers: the task passes its verification, at its first execution, inside its limit, at a lower cost.

## Ruled so far

Ruled by the human on 2026-12-08. A ruling of this slice is recorded here, so that a ruling number is unique in slice 4.

| # | Ruling |
| - | ------ |
| R1 | The agent uses the authentication file of pi as the credential of the model provider (plan ruling 56). The run command mounts the file, and `agent prompt` takes its path by an option. The human proposed `--credentials-path` and left the name open. It is `--credential <file>`: a name is singular (plan ruling 32), and the option has the form `--<name> <file>` of `--models <file>` of slice 2a. `--models` itself is a plural name, and the human named it as an exception, because it is the name of the file `models.json` of pi (R17 of slice 2). It was E1. |
| R2 | The worker pushes the branch and makes the pull request, on the repository that the task binds (plan ruling 57). It was E2. |
| R3 | An execution has a limit of time and a limit of cost. At a limit the worker stops its agent, the execution ends with an error, and the task becomes `blocked` (plan ruling 58). It was E3. The numbers are still to set. |
| R4 | A limit of cost needs a price. The worker refuses to start an execution with a limit of cost when the models file gives its model no price, with an error code. Such a model reports a cost of 0, so the limit would never stop it (T11). It was a part of E9. |
| R5 | The authentication file holds a subscription login or an API key. It depends on the model provider that the human uses. The first one is the subscription of Anthropic, which is a login that pi renews. It was a part of E7. |

## Trial T9: the authentication file of pi on a mount

On 2026-12-08, on macOS with Podman 5.5.1, pi 1.8.0 and the image `node:24-bookworm-slim`. The scripts are in `.dev/trial-slice-4/`. The file was an `auth.json` with a made-up key of the kind `api_key` for the fake model provider. No real credential was read or used. The models file held no key, so the key could come from the mounted file only.

| Mount | A prompt | A write of the credential by pi |
| ----- | -------- | ------------------------------- |
| The file, read-only | It completed. The fake received the key. | Refused with `EROFS`. The file did not change. |
| The file, read-write | It completed. The fake received the key. | Written. The file of the host changed. |
| The directory, read-only | It failed before any request. This is trial T4 of slice 2. | Refused with `EROFS`. |
| The directory, read-write | It completed. The fake received the key. | Written. |

What T9 showed, with what the code of pi 1.8.0 says:

- **A key that does not change works on a read-only mount of the file.** This is the smallest mount, and R1 holds with it as it is.
- **A login that pi renews does not.** pi renews an OAuth credential inside its write call, under a lock, and its code says that the old token is spent by then: "An OAuth refresh may already have spent the single-use refresh token" (`dist/core/runtime-credentials.js`). On a read-only mount the renewal happens and its result cannot be saved. The file of the host then holds a spent token, and the login of the human on the host is broken. Not verified by a run: the trial used no real login.
- **The lock is a directory next to the file.** With a mount of the file alone, the lock is inside the container, so pi on the host and pi in a second container do not see it. Only a read-write mount of the directory shares the lock.
- **The agent can read the file.** Trial T5 of slice 2 still holds: what the agent process can use, the `bash` tool can read. With a read-write mount it can change the file too.
- **A key that is a command does not resolve in the container.** pi accepts `!<command>` as a key, for example a call to the macOS Keychain. The container has no such program. Read from `docs/providers.md` of pi, and not tried.

## The subscription of Anthropic

Ruled as R5. Read from pi 1.8.0 on 2026-12-08. Nothing below was run with a real login.

- **pi has this login.** Its name in pi is "Anthropic (Claude Pro/Max)", by `/login anthropic` (`pi-ai/dist/auth/oauth/anthropic.js`). The list of supported subscriptions in `docs/subscriptions.md` of pi does not name it.
- **pi says that it is billed for each token.** The interactive mode of pi warns: "Anthropic subscription auth is active. Third-party harness usage draws from extra usage and is billed per token, not your Claude plan limits." (`dist/modes/interactive/interactive-mode.js`). So an execution spends money and not the limit of the plan, and the limit of cost of R3 counts money. Whether the prices that pi knows for a model are the prices of that bill is not verified. What an agent run gets when the extra usage is off, or at its own limit, is not known.
- **A renewal replaces the refresh token.** The code keeps the new one from each answer. The changelog of pi 1.5.1 names the failure: a login failed with `invalid_grant` when pi stopped before it saved the new token, because "the token endpoint had already replaced the refresh token". On a read-only mount pi can never save it. So the smallest mount of T9 is not for this login.
- **The mount is read-write, so the agent can read the login and change the file** (T5 of slice 2, T9). An API key can be given to one use and taken back alone. Which rights this login carries is not known.
- **Two executions at the same time share one file.** Only a read-write mount of the directory shares the lock of pi (T9). Whether the lock holds between two containers through a mount was not tried.
- **Not known:** whether a second login of the same account ends the first one.

## Needs from earlier slices

| Slice | Need | State |
| ----- | ---- | ----- |
| 2 | The option `--credential` of `agent prompt` (R1). | Layer 4a adds it, with an E2E test in the form of T9: the fake receives the key of the mounted file. |
| 2 | The agent reports the usage of each turn while it runs. Without it the worker cannot stop an execution at its limit of cost (R3). | Layer 2e of slice 2 builds it, as the event part of the output of an agent (plan ruling 59, and R16 of slice 2). Its plan asks whether the usage holds a cost: see T11. |
| 2b | The mount rule accepts the authentication file of pi as a file, and for a login the directory that holds it (R5, E7). The plan of 2b asks whether `~/.pi` is refused as a directory. | Ruled in the plan of 2b. The file is accepted by its exact path, read-only or read-write (R20 of slice 2). The login directory of E7 is accepted as a directory of its own outside the listed ones, mounted read-write. `~/.pi` and what is inside it are refused as a directory (R23 of slice 2). |
| 3 | An execution names its variant: the model, the image of the agent and the kind of the worker. | Layer 4a adds the variant to the execution record itself, in the form that its measurement needs (R25 of slice 3). The record names its platform already (R29 of slice 3). |
| 3 | An execution has a limit of time, and the worker stops its agent at the limit, by the stop of plan ruling 52. The error of the execution names the limit, for example `error.execution.limit.time`. | Layer 3d of slice 3. The plan of that layer settles the number and the error code. |
| 3 | The session file of an execution is kept with its evidence. | Layer 3b of slice 3: the worker adds it by `mission.evidence.add`, which redacts it once (R26 and R44 of slice 3). The original stays in the directory of the client. R84 of slice 3 changes it: the session file is no evidence. It stays in the directory of the client, where the measurement reads it, and layer 4a rules where its numbers go. |
| 3 | The client holds the credential that pushes and that makes the pull request (R2). | Slice 3 uses no credential and pushes to a `file://` address only (R31 of slice 3). Layer 4a removes that refusal, with the ruling of E8. |

## What the plan of slice 3 changes

The plan of slice 3 is `3-worker-and-client.md`, in issue #66, ruled by the human on 2026-12-10. A ruling number below is a number of slice 3.

- **No models file exists** (R30). pi brings its own list of models and their prices (T37 of slice 3). Where this plan says "the prices of the models file", read "the prices of the list of pi". So R4 refuses a limit of cost for a model that has no price in that list. The three cases of T11 came from a models file, and layer 4a tries a real request with a model that pi knows by itself.
- **The settings of the model are one property, `llm`** (R30). A key in a variable is named in `llm.variables` (plan ruling 56). The authentication file of R1 and the mount of E7 are still for layer 4a to rule: `ContainerPlatform` gets no variable, and 4a says where the file goes.
- **A variant gains the platform kind** (R11, R29). With more than one platform in `client.json`, one evaluation can mix two platforms (R28). An evaluation lists one platform, so that its executions can be compared.
- **The command of an evaluation is the command of the client:** `client run --config <file>` (R27), with a root that holds the scenarios.

## To rule when this slice starts

Each one carries a recommendation. The human rules.

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| E7 | How the login of R5 is mounted (T9). | A directory of its own that holds `auth.json` and nothing else, mounted read-write, with a login of its own: `pi --agent-dir <directory>`, and then `/login anthropic`. The option `--credential` names the file in it. So no renewal touches the login of the human on the host, and two executions share the lock of pi. The directory `~/.pi/agent` is never mounted: it holds the sessions and the settings of the human. An API key of another provider stays a file of its own on a read-only mount. This changes one sentence of plan ruling 56, where the run command mounts the file: for a login it mounts the directory of the file. The command of the login is read from `docs/cli.md` and `docs/providers.md` of pi, and not run. | One-way: a security boundary. Level 1: a credential. |
| E8 | Which repository a scenario binds, and the credential of the client for it (R2). | A repository of its own under `kanthorlabs`, and a credential that can write to that repository only. A scenario never binds `kanthorlabs/kanthord`, or each evaluation opens pull requests in the public repository. | One-way: a credential. Level 1. |
| E9 | The numbers of R3: the limit of time and of cost for one execution, and the limit of cost for one evaluation. | The human sets them. The runner stops at the limit of the evaluation. The name of the error code of R4 is ruled with them. With the subscription of Anthropic, pi says that each token is billed (R5), so the limit of cost is a limit of money. | One-way: a recurring cost. |
| E4 | How many times a scenario runs for one variant. | Three times to begin with. The first baseline shows whether three is enough. | Two-way |
| E5 | Where an evaluation runs. | By a command on the machine of a contributor first. A schedule in GitHub Actions comes later, as its own decision. | Two-way now. A schedule is one-way: a recurring cost. |
| E6 | What is published (plan ruling 47). `.dev/` is ignored by git, so a result is on one machine only. | The summary of an evaluation that justifies a change of the agent or of the worker goes into the pull request of that change. The raw result stays in `.dev/evals/<run>/`. A session file is published only after the scanner of slice 2c passed it. | Two-way |
