# Slice 4: evaluation

Status: proposed, as an outline. Not ruled. Not started. It starts after slice 3 is done. Its session details this plan, and the human rules it, before the build.

`5-dogfooding.md` holds the loop that this slice is one half of: run, measure, improve.

## Result

One command runs a set of scenarios with the worker of slice 3, a real model provider and a real hosted Git remote. Code writes one measurement for each execution. A report compares two evaluations, so that a change of the agent or of the worker is judged by numbers. Milestone 1 is the first evaluation that passes.

## What an evaluation is

- **It has a fixed input.** A scenario is a task and a repository at a position. The same scenario gives the same input each time.
- **It has no orchestrator.** Nobody watches an execution, and nobody sends a message. An evaluation that someone steered cannot be compared with another one. The worker refuses a message during an evaluation.
- **It asserts on results,** not on model wording: the status of the task, the outcome, the evidence and the state of the repository. The plan already says so.
- **It covers the client only** (plan ruling 8), and it is not an E2E test and not a part of the gate. Its own code has E2E tests with the fake model provider.

## Layers

Each layer is one verifiable result on top of the layer before it (`AGENTS.md` rule 10), with its own plan file, session and pull request, as in slice 2.

| # | Layer | What proves it |
| - | ----- | -------------- |
| 4a | Real resources | The scenario of slice 3 runs once with a real model provider and a real hosted Git remote. `.dev/evals/<run>/` holds the task root and the session file, and the verification of the task decides. This is the slice 4 of the plan before this change. |
| 4b | Measurement | E2E with the fake model provider: a script with a known usage and a known number of tool calls gives a measurement with exactly these numbers. |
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

## Report

- For each scenario of one evaluation: how many of its executions passed, and the middle value of the cost and of the duration.
- For two evaluations: each scenario as better, the same or worse.
- A good agent and a good worker are defined by these numbers: the task passes its verification, at its first execution, inside its limit, at a lower cost.

## Needs from slice 3

Slice 3 has no plan yet. Its plan takes these needs, or says why not.

- An execution names its variant: the model, the image of the agent and the kind of the worker.
- An execution has a limit of time. The worker stops its agent at the limit, by the stop of plan ruling 52.
- The session file of an execution is kept with its evidence.

## To rule when this slice starts

Each one carries a recommendation. The human rules.

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| E1 | The credential of the model provider. The plan of slice 2 (pull request #22, "Open for slice 4") found that pi cannot use `auth.json` on a read-only mount, and that a key inside the container can be read by the model. | A key in an environment variable for layer 4a, as the weekly DbC check does today (`.github/workflows/dbc.yml`). The proxy on the host comes when an agent works on a repository that we do not trust. | One-way: a security boundary. Level 1: a credential. |
| E2 | The hosted Git remote of an evaluation, and its credential. | A repository of its own under `kanthorlabs`, and a credential that can write to that repository only. An evaluation never pushes to `kanthorlabs/kanthord`. | One-way: a credential. Level 1. |
| E3 | The limit of cost and of time: for one execution, and for one evaluation. | The human sets both numbers. The worker stops an execution at its limit, and the runner stops at the limit of the evaluation. | One-way: a recurring cost. |
| E4 | How many times a scenario runs for one variant. | Three times to begin with. The first baseline shows whether three is enough. | Two-way |
| E5 | Where an evaluation runs. | By a command on the machine of a contributor first. A schedule in GitHub Actions comes later, as its own decision. | Two-way now. A schedule is one-way: a recurring cost. |
| E6 | What is published (plan ruling 47). `.dev/` is ignored by git, so a result is on one machine only. | The summary of an evaluation that justifies a change of the agent or of the worker goes into the pull request of that change. The raw result stays in `.dev/evals/<run>/`. A session file is published only after the scanner of slice 2c passed it. | Two-way |
