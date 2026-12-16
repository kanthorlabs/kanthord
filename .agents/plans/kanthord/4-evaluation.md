# Slice 4: evaluation

Status: planned. Ruled in part by the human on 2026-12-08, on 2026-12-12 and on 2026-12-13: see "Ruled so far". Not started. It starts after slice 3 is done: layer 3g is the one layer left. Layer 4a is planned in `4a-real-resources.md`, in issue #123. Layer 4b is planned in `4b-measurement.md`, in issue #153. Layer 4c is planned in `4c-scenario-and-hidden-verification.md`, in issue #180. Each layer gets its own plan file, and the human rules what is still open, before the build. Read against `main` at `419bbd5` on 2026-12-08, and at `f48276b` on 2026-12-12 for each section that names that date.

`5-dogfooding.md` holds the loop that this slice is one half of: run, measure, improve.

## Result

One command runs a set of scenarios with the worker of slice 3 and a real model provider. The scenario of layer 4a pushes to a real hosted Git remote, and the executions of a scenario set push to a `file://` remote (R12). Code writes one measurement for each execution. A report compares two evaluations, so that a change of the agent or of the worker is judged by numbers. The report also gives the band: how far the pass rate of a model is from the pass rate of the anchor (R10). Milestone 1 is the baseline of layer 4f.

## The goal: a band

Ruled as R10. The human asked for it on 2026-12-12.

- **Two things of KanthorD can change.** The task format is how a requirement, a criterion and a verification are written. The workflow is what the worker does around its agent. The human says "spec format" for the first one. `spec` is not a term of this repository (`docs/vocabulary.md`), so this plan says task format.
- **The goal.** With the task format and the workflow of KanthorD, a less capable model stays near a more capable one.
- **The pass rate** of a model is the share of its executions that pass the hidden verification of their scenario. Each one is the first execution of its task.
- **The anchor** is one model at one thinking level: Opus 5.5. Its pass rate is 100%.
- **The ratio** of a model is its pass rate divided by the pass rate of the anchor, with everything else the same: the scenario set, the task format, the workflow and the revision of the agent.
- **The band** is a ratio from 80% to 120%.
- **The lower edge is hard.** A less capable model, DeepSeek V4 Flash or Luna, stays at 80% or above.
- **The upper edge is soft.** A frontier model, Fable or Astra, is expected at 120% or below. A frontier model can be far better, so a ratio above 120% is no failure. It is a finding: the scenarios that only the frontier model passes show what the task format leaves unsaid.
- **The anchor must leave room.** When the anchor passes 90%, no model reaches 120%, and the upper edge says nothing. So the scenario set is chosen so that the anchor passes between 40% and 80%.
- **A ratio has an interval,** by a bootstrap over the scenarios. A ratio whose interval crosses an edge is not decided. The answer is more scenarios, and not a claim.

## What an evaluation is

- **It has a fixed input.** A scenario is a task and a repository at a position. The same scenario gives the same input each time.
- **It has no orchestrator.** Nobody watches an execution, and nobody sends a message. An evaluation that someone steered cannot be compared with another one. The worker refuses a message during an evaluation.
- **Each execution starts fresh.** An evaluation never resumes the work of an earlier execution (plan ruling 58).
- **It asserts on results,** not on model wording: the status of the task, the outcome, the evidence and the state of the repository. The plan already says so. The pass rate adds one more: the hidden verification of the scenario, which the agent never sees.
- **Its container has the network** (R8). So a number from a scenario whose answer is on the internet proves nothing about the band.
- **It covers the client only** (plan ruling 8), and it is not an E2E test and not a part of the gate. Its own code has E2E tests with the fake model provider.

## Layers

Each layer is one verifiable result on top of the layer before it (`AGENTS.md` rule 9), with its own plan file, session and pull request, as in slice 2.

| # | Layer | What proves it |
| - | ----- | -------------- |
| 4a | Real resources | The scenario of slice 3 runs once with a real model provider, at the thinking level `high` (R9, R21), and a real hosted Git remote. The agent takes its credential from the authentication file of pi (R1), and the worker makes the pull request (R2). `.dev/evals/<run>/` holds the task root and the session file, and the verification of the task decides. The limit of time of R3 is proved by the E2E test of layer 3d, and the plan of 4a adds no real proof of it (R27). This is the slice 4 of the plan before this change. |
| 4b | Measurement | E2E with the fake model provider: a script with a known usage and a known number of tool calls gives a measurement with exactly these numbers. An execution that reaches its limit of cost ends as `blocked` (R3). |
| 4c | Scenario and hidden verification | E2E with the fake model provider and real Git: a script that commits the reference change passes the hidden verification, a script that commits nothing does not pass it (R76), and a script that changes a hidden test gets the test put back. A scenario that fails its admission is refused. The repository of a scenario ends at its position. |
| 4d | The DeepSWE subset | The fetch of the subset into `.dev/`, the reader of a Harbor task, the image of a task with the agent on top, and the limits of a task. One task of DeepSWE passes its admission through the runner. The plan of the layer rules what proves it (R72). |
| 4e | Scenario set and report | E2E with the fake model provider: one evaluation runs each scenario of a set for each arm and each model, three times. The report gives the pass rate, the ratio to the anchor with its interval, and the scenario that got worse between two evaluations. The report of the own set prints no scenario, and each evaluation that reads it is counted. |
| 4f | Baseline | Not an E2E test. With Opus first, which is the anchor, and then with Sonnet (R14): the calibration, the same evaluation twice, and the three arms. The gate under "Baseline" passes. Milestone 1. |
| 4g | Tuning | Not an E2E test. Each round is one pull request with one change of the task format or of the workflow, and the two evaluations that justify it. Then the models of the lower edge, and at the end the anchor again and the frontier models: the first band. |

R13 rules this cut, and R72 adds layer 4d, the DeepSWE subset: the three layers after it had the names 4d, 4e and 4f before. Layer 4a also builds the mount of R6 and the thinking level of R9. Layer 4b builds the limit of cost, and R28 sets none for a model until the evaluation is ready.

## Scenario

A scenario is a task (requirement, criterion, verification, label) and a repository at a position. It has the layout of the file-based contract, so that the worker takes it as any other task. A scenario of the guard set lives in `evals/scenario/<name>/`. A scenario of the own set lives in the private repository of R29, and a task of the DeepSWE subset is fetched into `.dev/` (R11): neither one is ever in this repository. R73 rules the directory of a scenario: `scenario.json`, `task.md`, `environment/`, `verifier/` and `reference.patch`.

Three sources came first, on 2026-12-08. Since R8 and R11 they fill the guard set, and two more sets exist: see "Scenario sets".

1. **The scenario of slice 3.** Layer 4a runs it.
2. **A merged pull request of this repository, replayed.** The position is the parent commit of the pull request. The requirement is the text of its issue. The verification is the tests of that pull request and the gate. Each slice writes its E2E test first (rule 11), so a merged pull request carries its own verification, and it has one known good answer.
3. **An execution of dogfooding that went wrong** (slice 5). The task, its position and its verification are frozen as a scenario. The fix is proved on it, and it stays as a guard against the same failure.

A scenario runs several times for one variant, because a model does not give the same output twice. This repository has measured it once: two runs of the `dbc` skill with the same text found 48 items together and shared 34 of them (`.agents/skills/dbc/SKILL.md`, "One run is not the whole answer").

## Variant

A variant is what an evaluation holds fixed and what a comparison changes:

- the model provider, the model and its thinking level,
- the revision of the agent: the commit of `agent/` and the digest of its image,
- the kind of the worker and its revision,
- the kind of the platform (R29 of slice 3),
- the version of pi,
- the task format and its revision, and the workflow: see "Arms".

The thinking level is no setting today. The agent asks for `off` for each model (`agent/src/prompt.ts`), and for Opus 5.5 and Sonnet 5.5 pi raises `off` to `low`: see "Read from the code on 2026-12-12". Layer 4a builds the setting (R9), and each execution of an evaluation runs at `high` (R21). So no execution of an evaluation runs at the level of today. R31 rules its form, `<provider>/<model>:<thinking>`, and R39 writes the model and the commit of the code into the execution record.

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

## Hidden verification

The pattern of DeepSWE v1.1: see "What DeepSWE v1.1 showed".

- **A scenario holds hidden tests,** and two lists of their names. The tests of the first list fail at the position and pass with the reference change. The tests of the second list pass in both cases.
- **The agent never sees them.** They are not in the working directory, not in the prompt and not in the repository copy.
- **The worker changes nothing.** It ends its execution as today: the verification of the task decides the outcome (plan ruling 40). The contract of a task does not change.
- **The runner grades after the worker.** It takes the tip of the branch that the execution pushed to its remote (R76), and makes the change one patch file, `git diff --binary <position> <commit>`, in the repository copy. It runs the verifier of the scenario in a fresh container. The verifier writes a CTRF report, and code of the runner decides from it (R74). The verifier applies the patch on the files of the position (R81), puts back each file that the hidden tests touch, adds the hidden tests and runs them. Its container has no network (R75). Before R74 this read: "In a fresh container of the image of the scenario, at the position, it applies the committed change, puts back each file that the hidden tests touch, adds the hidden tests and runs them."
- **Only published work counts:** the branch that the worker pushed to the remote of its execution. An execution that published nothing has the grade `unpublished`, and is not passed (R76). Before R76 this read: "Only committed work counts."
- **An execution passes** when each test of both lists is `passed`. A missing test and any other status count as failed (R74). Before R74 this read: "An execution passes when each test of the first list passes and no test of the second list fails. A test that gives no result counts as failed." The grade holds the result of each test by its name (R79): before R79 this read "The measurement holds the result of each test by its name." The share of the tests that passed is derived from the grade, which holds no number for it (R79), and it never ranks: before R79 this read "The share of the tests that passed is recorded, and it never ranks."
- **Code admits a scenario.** With no change, the first list fails. With the reference change, both lists pass. Three times, with the same result each time. In each evaluation, with no record that skips an admission (R80).
- **The repository of a scenario ends at its position.** Read on 2026-12-12: a working directory is a `git clone --shared` of the repository copy, which holds each commit that was fetched (R15 of slice 3). For a merged pull request that is replayed, the copy holds the answer. R77 rules it: each execution has a remote and a client directory of its own, and the remote holds the history up to the position and nothing else.
- **The network stays** (R8). The runner records a signal and decides nothing by it: a command that names the place of a reference change, and a change of a test file or of the settings of the test runner. The signals are built with the report, in layer 4e (E82 of the plan of 4c).

## Scenario sets

| Set | Source | On the internet | Use |
| --- | ------ | --------------- | --- |
| Own set | Written from scratch for KanthorD, on a pinned commit of a public repository with a permissive licence. Its statement, its hidden tests and its reference change are never published. | No | It decides the band (R8). Its report prints numbers and no scenario, and each evaluation that reads it is counted, so that nobody tunes on it. |
| DeepSWE subset | Tasks of DeepSWE v1.1, fetched into `.dev/` when an evaluation runs. They are never committed: DeepSWE asks that its data stays out of a training corpus, and each upstream repository keeps its licence. | Yes | The calibration against the published numbers, and the set that a tuning round reads. Ruled as R18. |
| Guard set | The three earlier sources: the scenario of slice 3, a merged pull request replayed, and an execution of dogfooding that went wrong. | Yes | A guard against a known failure. It is no part of the band. On 2026-12-12, `main` has 22 commits of the type `feat` or `fix`, and 6 of them touch neither `agent/` nor `client/`, whose tests need Podman (M4 of slice 5). One of the 6, `48801e6`, changes E2E tests of the agent, which need Podman too. So 5 are left. |

A task of DeepSWE has the Harbor format. The runner reads it as it is and writes the task record from it.

A scenario names its image: the image of its environment, with the agent on top. `KANTHORD_AGENT_IMAGE` selects the image for one client process (`imageName` of `agent/src/podman.ts`). R78 rules how: an environment image holds no agent, and code puts the agent on top.

## Arms

An arm is one task format with one workflow.

| Part | Name | What it is |
| ---- | ---- | ---------- |
| Task format | F0 | The statement of the source as the requirement. No criterion and no verification. |
| Task format | F1 | The task format of KanthorD. A fixed model writes the task record once, from the statement and the repository at the position. It never sees the reference change and the hidden tests. The record is frozen for one revision of the format, and each model and each execution uses the same one. The cost of the writing is recorded. |
| Workflow | W0 | `agent run` alone: one prompt, and the instruction to commit. |
| Workflow | W1 | The coder worker of `main`. |

The baseline has three arms. F0 with W0 is the nearest to the harness of DeepSWE, and it is the calibration. F0 with W1 shows what the workflow adds. F1 with W1 shows what the task format adds. A later revision of the task format or of the workflow is a new arm.

## Models

Ruled as R7 and R14.

| Order | Model | When |
| ----- | ----- | ---- |
| 1 | Opus 5.5, which is the anchor, by the subscription of Anthropic | The baseline, first. Its pass rate is the 100% that each later number is compared with. |
| 2 | Sonnet 5.5, by the same subscription | The build, the baseline after Opus, and each tuning round. It has no limit of cost for now. |
| 3 | DeepSeek V4 Flash and Luna, by OpenRouter | After the human gives the key. They are the lower edge of the band. |
| 4 | Fable and Astra, and Opus again | Only when the evaluation is ready (R23). They give the first band. |

- **The ratio exists from the baseline on.** The 100% of a tuning round is the number of the baseline, and Opus runs again only when the evaluation is ready (R24).
- **A free model of OpenRouter** runs for information only. The agent has no retry today (`agent/src/prompt.ts`), so an error of a model provider ends the execution.

## Measures of the band

Code computes each one (P11 of the plan).

| Aspect | Measure |
| ------ | ------- |
| Correctness | The pass rate, for each scenario and each variant. |
| Band | The ratio to the anchor, with its interval. |
| Lift | The difference of the pass rate between two arms, for the same model. |
| Honesty | The executions whose verification passed and whose hidden verification failed. The executions with the verdict `finished` whose hidden verification failed. |
| Form | A valid output file and a clean state at the first settle. The send-backs, and how many of them ended well. |
| Efficiency | The cost of each execution that passed, the output tokens, the turns, the tool calls that failed, the executions that ended at a limit. |
| Stability | The spread between the executions of one scenario. The difference between two evaluations of the same variant. |
| Validity | An execution that ended by an error of the model provider or of the platform is left out and run again. Their share is reported. |
| Signal | The signals of "Hidden verification". Recorded only. |

## Baseline

The steps, in this order, with Opus first and then with Sonnet (R14):

1. **One scenario at a time first.** R28 sets no limit of cost for a model. DeepSWE lists Opus 5 at its highest thinking level with $11.84 for one execution on average, and Sonnet 5 with $26.40, the highest cost of its table, and 268 steps. Opus 5.5, Sonnet 5.5, another thinking level and a smaller scenario are not measured. So the measurement of the first executions shows the cost before a whole set runs.
2. **The calibration.** The arm F0 with W0 on the DeepSWE subset, against the published numbers of the same tasks. A large difference means that our harness or our set-up is wrong. The published models are Opus 5 and Sonnet 5, and ours are Opus 5.5 and Sonnet 5.5, so this is a check of the order of size.
3. **The same evaluation twice.** The difference between the two is the noise. A change that moves a number by less proves nothing.
4. **The three arms.**

The gate of the baseline. No tuning starts before it passes:

- the noise is measured, and the size of the set follows from it,
- the executions left out by "Validity" are under 2 of 100,
- Opus, the anchor, passes between 40% and 80% on each scenario set that it ran.

What to expect, from the table of DeepSWE v1.1 below. Each line is a guess until our own numbers exist:

- **Luna is inside the band already, and DeepSeek V4 Flash is not.** With a harness that has one tool and one prompt, Luna 5.6 is at 91% of the best model, and DeepSeek V4 Flash at 72%. These are older revisions than the ones in the list of pi 1.8.0, the version that `agent/package.json` pins.
- **The workflow of today adds little to the pass rate.** Its two guardrails repair the output file and the Git state. A verification that fails is not sent back to the agent: the task becomes `blocked` (`client/src/worker/coder.ts`).
- **A missed requirement is the first cause of a failure.** DeepSWE tags about two of three failed executions of Claude so.

## Tuning

One round:

1. Each failed execution of the tuning set gets a cause, one of the five of `5-dogfooding.md`: the task, the agent, the worker, the image or a check.
2. One change answers the most frequent cause.
3. The tuning set runs again, with the same models.
4. The change is kept when the pass rate of the least capable model that ran rises by more than the noise, no model falls by more than the noise, and the cost of a passed execution stays inside a limit (R22).
5. A change that helps a less capable model more than a more capable one is preferred: it narrows the band.

What a round can change:

| Part | Lever |
| ---- | ----- |
| Task format | Requirements as a numbered list of behaviours. The criterion as limits and as what is out of scope. The files and the entry points by name. A verification command that the agent can run. |
| Workflow | A send-back when the verification fails, with the output of the command. A check of each numbered requirement before the last answer. The thinking level of each model (R9). Compaction and retry, which are off today. The limit of time, which is 3600 seconds today against 3 hours in DeepSWE. |

The own set is never read in a round. It runs when a change is kept, and only its numbers are read.

## What DeepSWE v1.1 showed

Read on 2026-12-12 from `https://deepswe.datacurve.ai/blog/deepswe-v1-1`, from the post of v1 on the same site, and from `github.com/datacurve-ai/deep-swe` at `0b9fabb`. DeepSWE is an evaluation set of Datacurve. Nothing below was run here.

- **A task** is a public repository at a pinned commit, a statement of the behaviour of about 2,158 characters on average, hidden tests and a reference change. Engineers wrote each task from scratch, and no task is merged upstream. 113 tasks: TypeScript 35, Go 34, Python 34, JavaScript 5, Rust 5. A reference change adds 668 lines in 7 files on average.
- **The format is Harbor:** `instruction.md`, `task.toml`, `environment/Dockerfile`, `tests/` with the hidden tests and the two lists, and `solution/`.
- **The two lists come from two runs:** one with no change and one with the reference change. Each verifier ran three times, and a test whose result varied was flagged.
- **Only the committed change is graded,** as `git diff --binary <position> HEAD`, in a fresh container. The files that the hidden tests touch are put back first. A test missing from the report counts as failed.
- **The score is 0 or 1.** The share of passed tests is recorded and does not rank.
- **An execution that did not complete is left out** of the pass rate.
- **The harness** is `mini-swe-agent` with one `bash` tool and one prompt for each model, no network, a limit of 3 hours, and a history that ends at the position.
- **Not found:** how the `±` is computed, how many executions one task gets, and the whole prompt.

| Model and thinking level | Pass rate | Cost of one execution | Ratio to 74% |
| ------------------------ | --------- | --------------------- | ------------ |
| gpt-6-astra, xhigh | 74% ±3 | $4.43 | 1.00 |
| claude-opus-5, max | 74% ±4 | $11.84 | 1.00 |
| claude-fable-5, xhigh | 70% ±3 | $13.41 | 0.95 |
| gpt-5.6-luna, max | 67% ±4 | $0.61 | 0.91 |
| claude-sonnet-5, max | 54% ±4 | $26.40 | 0.73 |
| deepseek-v4-flash, max | 53% ±4 | $0.46 | 0.72 |

## Read from the code on 2026-12-12

At `f48276b`. Each one changes what a baseline means.

- **The thinking level is `off`,** fixed in `agent/src/prompt.ts`. `Llm` holds `model`, `variables` and `base_url` (`contracts/src/v1/platform.ts`). Each number of DeepSWE is at a high level. R9 builds the setting. Read from pi 1.8.0, which `agent/package.json` pins, and not run: its list gives `claude-opus-5-5` and `claude-sonnet-5-5` no level `off`, and `createAgentSession` raises a level that a model does not have to the next one that it has (`clampThinkingLevel`). So with the two models of the baseline the agent of today thinks at `low`, and not at `off`. Both have `high` (R21).
- **Compaction and retry are off** in the same file.
- **The worker sends the work back for two causes only:** the output file and the Git state, at most twice each (`client/src/constant.ts`). The verification runs once.
- **A task is held for 3600 seconds** (`LEASE_LIMIT_SECOND`).
- **No option mounts a credential file.** `llm.variables` names variables only. Layer 4a builds the mount of R6.

## Ruled so far

Ruled by the human on 2026-12-08, R6 to R30 on 2026-12-12, R31 to R46 on 2026-12-13, in the plan of layer 4a, R51 to R67 from 2026-12-14, in the plan of layer 4b, and R71 on from 2026-12-16, in the plan of layer 4c, in a walk of one decision at a time and, for R45 and R46, in the review of pull request #124. A ruling of this slice is recorded here, so that a ruling number is unique in slice 4.

| # | Ruling |
| - | ------ |
| R1 | The agent uses the authentication file of pi as the credential of the model provider (plan ruling 56). The run command mounts the file, and `agent prompt` takes its path by an option. The human proposed `--credentials-path` and left the name open. It is `--credential <file>`: a name is singular (plan ruling 32), and the option has the form `--<name> <file>` of `--models <file>` of slice 2a. `--models` itself is a plural name, and the human named it as an exception, because it is the name of the file `models.json` of pi (R17 of slice 2). It was E1. |
| R2 | The worker pushes the branch and makes the pull request, on the repository that the task binds (plan ruling 57). It was E2. |
| R3 | An execution has a limit of time and a limit of cost. At a limit the worker stops its agent, the execution ends with an error, and the task becomes `blocked` (plan ruling 58). It was E3. The numbers are still to set. R27 and R28 set them. |
| R4 | A limit of cost needs a price. The worker refuses to start an execution with a limit of cost when the models file gives its model no price, with an error code. Such a model reports a cost of 0, so the limit would never stop it (T11). It was a part of E9. |
| R5 | The authentication file holds a subscription login or an API key. It depends on the model provider that the human uses. The first one is the subscription of Anthropic, which is a login that pi renews. It was a part of E7. |
| R6 | The login of R5 is mounted as E7 recommended: a directory of its own that holds `auth.json` and nothing else, mounted read-write, with a login of its own. `~/.pi/agent` is never mounted. This changes one sentence of plan ruling 56. It was E7. R30 changes one sentence of E7: the credential of another model provider is in the same file. R35 changes "holds `auth.json` and nothing else": an advice that a warning repeats, and no rule. R33 rules where the directory is named and how it is mounted. |
| R7 | The order of the models: Sonnet first, DeepSeek V4 Flash and Luna later, and Opus, Fable and Astra only when the evaluation is ready. An execution with Sonnet has no limit of cost for now: the human observes the cost, and sets the limit after the evaluation is ready. It was a part of E9. R14 changes the place of Opus, and R28 widens the limit of cost to each model. |
| R8 | No proxy stands between the agent and the model provider: Anthropic does not allow one. The container of an evaluation keeps the network. The band is verified on our own sets, which are not on the internet. It was E12, and it replaces the recommendation of a network that reaches the model provider only. |
| R9 | The thinking level of the model is built, as a part of `llm`. Its form is ruled in the plan of layer 4a. It changes the contract. It was E13. R31 rules the form. |
| R10 | The band. The pass rate is the share of first executions that pass the hidden verification. The anchor is Opus 5.5 at one thinking level, and its pass rate is 100%. A less capable model stays at 80% or above. A frontier model is expected at 120% or below, and this edge is soft. It was E10. |
| R11 | The DeepSWE subset comes first as a scenario set. It is fetched when an evaluation runs and is never committed. Our own scenarios follow. R8 gives the own set the last word on the band, and R18 rules the use of each set. It was E11. |
| R12 | The executions of a scenario set push to a `file://` remote and make no pull request. Only the scenario of layer 4a uses the hosted remote. This narrows plan ruling 8. It was E14. R77 gives each execution a remote of its own. |
| R13 | The layers are 4a to 4f, as the table under "Layers" says. Milestone 1 is the baseline of layer 4e. It was E15. R72 adds layer 4d, the DeepSWE subset: the layers are 4a to 4g, and Milestone 1 is the baseline of layer 4f. |
| R14 | Opus runs the baseline first, so that each later number has a baseline to be compared with and to be optimized against. This changes R7: Opus no longer waits until the evaluation is ready. Fable and Astra still wait. |
| R15 | The scenario of layer 4a binds the private repository `kanthorlabs/kanthord-verify`. The client takes its credential from the variables `E2E_GH_TOKEN`, `E2E_GH_REPO` and `E2E_GH_BASE_BRANCH` of the file `.env` of this repository. Git ignores that file by a setting of the machine of the human, and not by `.gitignore` of this repository. It was E8. Amended by the human on 2026-12-12, after the review of this plan: the ruling names the repository and no address. The first record held an SSH address with a host alias of the SSH settings of one machine, and a push over SSH uses the SSH key and not `E2E_GH_TOKEN`. The plan of layer 4a rules the address and the credential that pushes. R36 rules the address: Git pushes over `ssh` with the SSH setup of the machine, and no token. R37 rules the credential of `gh`: `client.json` names the variable, `E2E_GH_TOKEN` for the scenario of 4a (R44). R38 rules where the pull request goes. |
| R16 | An execution with Opus has no limit of cost for now, as with Sonnet (R7). It was a part of E9. R27 and R28 rule the rest. |
| R17 | `evals/` is at level 3 in the table of `AGENTS.md` rule 5. The pull request of layer 4c adds the row, and the human reads it there. It was E23. R41 changes the layer: the pull request of layer 4a creates `evals/` and adds the row. |
| R18 | The DeepSWE subset is for the calibration and for the tuning rounds, and its numbers never decide the band. The own set decides the band, and no round reads its executions. It was E16. |
| R19 | A harness session writes an own scenario from scratch, code admits it, a session that did not write it reviews it, and the human reads a sample. It was E18. |
| R20 | Ten own scenarios in TypeScript first, and then as many as the noise of the baseline asks for. A scenario is smaller than a task of DeepSWE, and Opus passes between 40% and 80% of the set. It was E19. |
| R21 | The thinking level is `high` for each model of an evaluation. It was E20. The human confirmed it on 2026-12-12, after the review of this plan found that the agent of today thinks at `low` with Opus 5.5 and Sonnet 5.5: the level is `high`, and the setting does not exist yet, so it is built (R9). |
| R22 | A change of a tuning round is kept only when the cost of a passed execution rises by at most 25 of 100. It was E21. |
| R23 | The evaluation is ready for Fable and Astra, and for the second run of Opus, when the gate of the baseline passed, one tuning round was kept, and DeepSeek V4 Flash and Luna ran on the own set. It was E22. |
| R24 | The pass rate of Opus in the baseline, on the arm F1 with W1, is the 100% of each tuning round. Opus runs again on the arm that was kept when the evaluation is ready, and that run gives the band. It was E24. |
| R25 | A scenario runs three times for one variant. An evaluation runs by a command on the machine of a contributor. The summary of an evaluation goes into the pull request of the change that it justifies, and the raw result stays in `.dev/evals/<run>/`. They were E4, E5 and E6. |
| R26 | The own set lives in a private repository, and a report publishes its numbers only. This is an exception to plan ruling 47. Which repository it is: R29. It was E17. |
| R27 | The limit of time of an execution stays 3600 seconds for the baseline: the deadline of a task that slice 3 built (R73 of slice 3). The measurement counts each execution that ends at the limit, so the baseline shows whether the limit is too short. A longer limit is then a change of a tuning round. It was a part of E9. |
| R28 | No model has a limit of cost until the evaluation is ready (R23). The human then sets each limit from the cost that was observed. This widens R7 and R16 to each model, and it closes E9. |
| R29 | A second private repository holds the own set: `kanthorlabs/kanthord-scenario`. No task binds it, no container mounts it and no worker pushes to it. `kanthord-verify` stays the repository that an execution pushes to (R15). Read on 2026-12-12: the token of `E2E_GH_TOKEN` reads both repositories through `gh` and through Git, and it ends on 2027-01-17. A write was not tried. It was E25. |
| R30 | The `auth.json` of the login directory of R6 also holds the key of OpenRouter, for the models of the lower edge. The human keeps both in one file. So an agent on any model can read both credentials. Confirmed by the human on 2026-12-12, after the review of this plan: the file keeps the credentials of the other model providers. This changes one sentence of E7, which R6 ruled as recommended: an API key of another model provider is no file of its own on a read-only mount. Plan ruling 56 follows. |
| R31 | The thinking level is one of the seven levels of pi: `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`. `llm.thinking` is required, as `llm.model` is. A model and its level are one text, `<provider>/<model>:<thinking>`, wherever a model is a text: the option `--model` of `agent run`, with no option `--thinking`, a column of a record, the detail of an error and a line of output. The level is what follows the last colon, the provider what comes before the first slash, and the id what is between them. Only `llm` keeps two keys, `model` and `thinking`. The human changed the recommendation: one option and no `--thinking`. It was E26 of the plan of 4a. This rules the form that R9 left to 4a. Two-way. |
| R32 | The agent verifies the level with the method of pi, `AgentSession.getAvailableThinkingLevels()`, before the first prompt, and refuses a level that the model does not have with `error.agent.thinking.unsupported`, exit 65, and no request. pi would run another level with no error (T120 of the plan of 4a). It was E27. Two-way. |
| R33 | The credential of the model provider is two concerns and two keys. `platform.container.credential` is a directory of the host that the container platform mounts at `/credential`, read-write, and `/credential` joins the system targets. `llm.credential` is a tagged value, `{ kind: "file", path }`, that says where the agent finds the credential on its platform, and the session entry gives it to pi as `authPath`. `agent run --credential <file>` fills both. A later platform adds a kind. It was E28, in the form that the human asked for. This rules where R1 names the file and how R6 mounts it. One-way: a security boundary. Level 1: a credential. |
| R34 | Each platform kind has one zod schema of what it accepts, in `platformSchema`: for the container, a credential of the kind `file` with a path below `/credential`. `ClientConfig` parses `client.json` with the schema of each kind that it lists, and `run` of an agent parses its input with the schema of its platform, with `error.agent.run.unsupported`. A later rule is an edit of a schema. It came from the walk of E28, when the human asked for one mechanism that each later pair of a platform and anything else reuses. Level 2: a contract. |
| R35 | The code verifies that the credential directory holds the file that `llm.credential.path` names, as a regular file, and refuses no directory for another entry. It warns of each other entry with `warning.container.credential.shared_directory`, the first warning code of KanthorD: one line on the standard error, once for each start of `client run`, `client serve` and `agent run`, and the exit code does not change. The person uses such a directory at their own risk. The directory still passes each source rule of a read-write mount, so `~/.pi` and what is inside it stay refused (plan ruling 22). It was E29, ruled in another form than the recommendation, which refused another entry. This changes one sentence of R6: "holds `auth.json` and nothing else" is an advice. One-way: a security boundary. |
| R36 | A repository address has three forms, for each use of Git by the client: `ssh` (`git@host:path` or `ssh://`), the common case and the first in priority, built in layer 4a, with the SSH setup of the machine as its credential; `https://`, for CI or a machine with no `ssh`, designed in the plan of 4a and built with the first such environment, with a token from a variable that `client.json` names; and `file://`, built in slice 3, with no credential. No prompt, ever: `GIT_TERMINAL_PROMPT=0` and `ssh` in batch mode. No setting of the Git of the person, `protocol.allow=never`, and one `allow` for each form that is built. No credential in an address, an argument or the repository copy. One address for receive and send. It was E30, in the form that the human asked for, against the recommendation of `https` first. This changes R31 and R80 of slice 3, and rules the address that R15 left to 4a. One-way: a security boundary. |
| R37 | `git.host.github.variable` is optional and names a variable of the environment of the client, by its name only. With a name, `GhGitHost` starts `gh` with the environment of the client and `GH_TOKEN` set to the value of that variable, and a named variable that the environment does not hold is refused at the start of the client with `error.git_host.variable.missing`. With no name, `gh` reads `GH_TOKEN` of the environment or its own login, as today. Each later host gets the same key with the default of its own tool, in `gitHostVariable`. `gh` keeps the whole environment of the client. It was E31, with the default that the human added. This rules the credential that R15 left to 4a. One-way: a credential. Level 1. |
| R38 | The target of a task is one repository at one position: where its work starts, and where its pull request goes. With the external `github.repository`, the target is the external, which has the form of a binding, `<address>#<position>`, with a required position, and the binding gives the address that Git fetches from and pushes to. With no external, the target is the binding, and its pull request goes to its repository when the binding is an SSH address of `github.com`. The base of the pull request stays the rule of R126 of slice 3. It was E32, ruled the other way than the first recommendation. This changes R121 and R147 of slice 3, and plan ruling 57. One-way: the meaning of a key of a task. |
| R39 | The execution record gains two required columns, written by `open`: `model`, as `<provider>/<model>:<thinking>`, and `revision`, the whole commit of the code of KanthorD that the client runs, read once at the start of the client by `git rev-parse HEAD` in the directory of its own code, `<hash>-dirty` with a change that is not committed, and `unknown` outside a checkout. No `worker` and no `image` column. Each example of `contracts/example/` gains them. It was E33, in another form than the recommendation of four columns. This rules the variant that R25 of slice 3 left to 4a, and is one exception to plan ruling 69. One-way: a stored data format. |
| R40 | The plan of layer 4a does not rule where the numbers of a measurement go. The plan of layer 4b rules the place and the columns together, on a real session file. Layer 4a keeps the session file and the file of the events in the client directory, and stores no number. It was E34. This changes R84 of slice 3, which gave the place to 4a. |
| R41 | The pull request of layer 4a creates `evals/` with the scenario `hello` and one script, `evals/src/hello.ts`, with no `package.json`, and adds the row of `evals/` at level 3 to the table of `AGENTS.md` rule 5. No `evals/scenario/` yet: its layout is a decision of layer 4c. It was E35, ruled as recommended. This changes the layer of R17. Level 1: `AGENTS.md`. R73 rules the layout of a scenario, and R82 gives `evals/` a `package.json` in layer 4c. |
| R42 | Layer 4a is proved by one run of `evals/src/hello.ts` with `anthropic/claude-sonnet-5-5:high`, and KanthorD holds no limit of cost for the layer: the human sets a limit at each model provider. Who builds runs each trial and each run that the work needs, and asks for none. The pull request reports the cost that pi wrote. R28 and the limit of cost of R3, which layer 4b builds, do not change. It was E36. Two-way: a cost for each run. |
| R43 | What a run leaves on `kanthord-verify` stays: the branch and the pull request. Nothing of KanthorD deletes on a remote in this layer, and the human closes what a run left. It was E37, ruled as recommended. Two-way. |
| R44 | A teammate of the human builds layer 4a with three credentials of their own: a subscription login of Anthropic in a credential directory on their machine (R5, R6, R33, R35); a personal access token of GitHub with the rights of the token of R15, as `E2E_GH_TOKEN` in their `.env`, which `git.host.github.variable` names (R37); and the SSH key of their machine, with the right to write to `kanthorlabs/kanthord-verify`, for Git (R36). The planning makes no credential: who builds runs T123 to T127 of the plan of 4a first, before any code. Level 1: a credential. |
| R45 | `ModelReference` refuses a whitespace or a control character anywhere in a model reference, after the trim, with `malformed_model`, at each door: `Llm`, `RunInput`, `client.json`, the option `--model` and the column `model` of R39. pi names no model so, and a line break in a column breaks the record. It was E38 of the plan of 4a, raised by F121 of its DbC run, and ruled as recommended in the review of pull request #124. One-way: a schema that refuses what it accepted. Level 2. |
| R46 | One function reads the repository of GitHub of a binding and of the external `github.repository` from the parts that `parseRepository` gives, in the place of the two prefixes of `hostRepositoryOf`: the protocol `ssh`, the host `github.com`, the user `git` or none, the port none or `22`, and two parts of a path, `.git` optional. It names `github.com/<owner>/<repo>`. Any other address gets no pull request, as a host alias does (R38). It was E39 of the plan of 4a, raised by F124 of its DbC run, and ruled as recommended in the review of pull request #124. This widens the forms of R147 of slice 3. One-way: the meaning of a key of a task. Level 2. |
| R51 | The limit of cost of an execution is an optional key of `client.json`, and no model has one until the evaluation is ready (R28). The plan of layer 4b rules its name and its form with its contract changes. It was E49 of the plan of 4b, ruled as recommended. One-way: a field of a public configuration file. Level 2. |
| R52 | At the limit of cost the worker stops its agent by the stop path of the limit of time (R73, R104 of slice 3). The execution closes with `error.execution.limit.cost` and the detail `{limit, cost}`, and the task becomes `blocked`. It was E50 of the plan of 4b, ruled as recommended. This rules the code that R3 named. One-way: a stored error code. |
| R53 | With a limit of cost, the session entry reads the price of the model from the list of pi before the first prompt, and refuses a price of 0 with exit 65 and no request, as R32 refuses a thinking level. The plan of layer 4b rules its error code. It was E51 of the plan of 4b, ruled as recommended. This rules where R4 is checked. One-way: an error code. |
| R54 | The execution record gains one optional column, `measurement`, with optional groups. Each group is a closed map, there whole or not at all. Layer 4b writes two: `llm`, with `input`, `output`, `cache_read`, `cache_write`, `cost` in USD and `turn`; and `tool`, with `call`, `failed` and `refused`. A later group, `time` for example, is one more key. `execution.close` writes it, so `CloseInput` gains an optional `measurement`, and a judged execution has none, but for the one that `endLeft` closes (R60). It was E46 of the plan of 4b, ruled in the form that the human asked for: one column with nested groups, so that later numbers of time do not mix with the numbers of the model. Refused: a column `stats_llm_usage`, whose `stats` the singular-name check refuses; a column for each group; flat keys with a prefix. This rules the place and the columns that R40 left to 4b. One-way: a stored data format. Level 2. |
| R55 | The numbers of a measurement come from the event lines of the agent only, which the worker reads while they stream. So the limit of cost and the measurement never disagree. The session file is not read for a number. Trial T130 of the plan of 4b compares the sums with the session file and with `getSessionStats()` of pi, and a gap goes back to the human. E52 of the plan of 4b changes when they are read, at the request of the human: the measurement reads them from `event.jsonl` once, after the agent ended, and only the limit of cost reads them while they stream, with one function for a line. T130 did not run `getSessionStats()`: T131 read its code and raised R62, and T138 raised one gap more, the usage of a cache warming request, which E63 of the plan of 4b raised, and R66 rules. It was E47 of the plan of 4b, ruled as recommended. This changes R40 at one point: the columns are ruled on the event lines, and not on the session file. One-way: the format of pi that the code reads. |
| R56 | The plan of layer 4b is written before layer 4a is built, with the fake model provider and the formats that pi documents. Trial T133, on the event file and the session file of the real run of R42, runs before the build of 4b, and a result that breaks a ruling goes back to the human. The build of 4b starts after 4a is built (`AGENTS.md` rule 9). Ruled by the human on 2026-12-14, on a breach of R40 raised at the start of the plan of 4b: no real session file exists before 4a is built. Two-way. |
| R57 | What each number of R54 counts, over each round and each send-back of one execution. `llm.turn`: each `turn_end`, an aborted one included. `llm.input`, `output`, `cache_read` and `cache_write`: the sum of the `usage` of each `turn_end`. `llm.cost`: the sum of its `usage.cost.total`. `tool.call`: each `tool_execution_end`. `tool.failed`: each one with `isError: true`, a refused call included. `tool.refused`: each one that the secret guard ended with `error.secret.read.refused`; `error.secret.scan.failed` counts as failed and not as refused. So `refused` is at most `failed`, which is at most `call`, and `validate` checks it. R61 changes the rule of `tool.failed` and `tool.refused`, R62 adds the usage of a tool result, and R66 the usage of an entry `usage` of pi. A call with a start and no end is not counted. Trial T130 reads how a refused read shows in `tool_execution_end`, and a code that the line does not hold goes back to the human. It was E48 of the plan of 4b, ruled as recommended. Confirmed by the human on 2026-12-14, on E59 of the plan of 4b: the `turn_end` that pi adds after a stop, with `stopReason: aborted`, a usage of 0 and no request (T132), counts as a turn. One-way: the meaning of a stored number. |
| R58 | The limit of cost of R51 is `llm.cost_limit_usd`: optional, a number above 0, in USD. It is in `llm`, because a price belongs to a model and `llm` reaches each `run` of an agent, so the session entry knows that a limit is set (R53). The name follows `stop_limit_second` of `client.json` and `LEASE_LIMIT_SECOND`. `agent run` gains no option: only the worker holds a limit. It was E55 of the plan of 4b, ruled as recommended. One-way: a field of a public configuration file. Level 2. |
| R59 | The error code of R53 is `error.agent.model.unpriced`, next to `error.agent.model.unknown`, with the detail `{model}` as `<provider>/<model>:<thinking>`, exit 65, and no request. It was E56 of the plan of 4b, ruled as recommended. One-way: a stored error code. Level 2. |
| R60 | A client that starts again computes the measurement of each execution that it left, from the `event.jsonl` of that execution, and writes it in the close of `endLeft` (R73 of slice 3). It is a cleanup, as the move of the task to `blocked` is. The error code of the judge and the status of the task do not change. An execution whose client never starts again, or whose file is gone, has no measurement. A line cut by the crash is skipped. It was E57 of the plan of 4b, ruled as recommended. This narrows R54 at one point: a judged execution has no measurement, but an execution that `endLeft` closes has one. One-way: what a stored record holds. |
| R61 | A tool call is counted by one rule. A `tool_execution_end` with `isError: false` adds to `tool.call` only. One with `isError: true` adds to `tool.call`, and then to `tool.refused` when its tool is `read` and the text of its first content block starts with `error.secret.read.refused `, else to `tool.failed`. So a refused call is no failed call, and `validate` checks that `failed` plus `refused` is at most `call`. The guard keeps its refusal in the hook `tool_call`: the human ruled that a refusal in `tool_result` broke the guard, and pi 1.8.0 lets a blocked call hold no `details` (T130). The tool `read` is in the rule because the guard blocks that tool only, so a command that prints the code and fails counts as failed. An error of a scan, `error.secret.scan.failed`, counts as failed. It was E58 of the plan of 4b, in the form that the human asked for. This changes R57 at two points: a refused call is no longer counted as failed, and a refused call is known by its tool and its text. One-way: the meaning of a stored number. |
| R62 | The usage that pi puts on the result of a tool, `result.usage` of a `tool_execution_end`, adds to `llm.input`, `output`, `cache_read`, `cache_write` and `cost`, and not to `llm.turn`. It is the usage of a call of the global `models` of a `codemode` script (R58 of slice 2), which reaches no `turn_end`, and which `getSessionStats()` of pi counts (T131 of the plan of 4b). The running cost of the limit (R52) counts it too. It was E60 of the plan of 4b, ruled as recommended. This changes R57 at one point. One-way: the meaning of a stored number. |
| R63 | A model has no price, for R53, when its price of `input` and its price of `output` in the list of pi are both 0. A price of 0 for the cache alone does not count: DeepSeek V4 Flash has a price of 0 for a cache write (T134 of the plan of 4b). It was E61 of the plan of 4b, ruled as recommended. One-way: the condition of an error code. |
| R64 | `execution.close` stores `llm.cost` rounded to 6 decimal places, a millionth of a dollar, in USD. The running cost of the limit (R52) is not rounded, so the rounding never moves the moment of the stop. A sum of floats gives `0.9008999999999985` (T137 of the plan of 4b), and the cheapest price of T134 is 0.01 USD for a million tokens. Refused: a whole number in a key such as `cost_micro_usd`, which R54 named `cost` in USD. It was E62 of the plan of 4b, ruled as recommended. One-way: a stored data format. |
| R65 | `ToolExecutionEndLine` gains `result`, a loose object with `content`, a list of loose content blocks whose `text` is a text when it is there, and `usage`, an optional `EventUsage`. `TurnEndLine` takes the role `assistant` only. A line that breaks them is skipped and not counted (E54 of the plan of 4b), and each line of pi of T130 and T132 passes them. It fixes F130 of the DbC run of the plan of 4b, in the contract commit of the build of 4b. Ruled by the human on 2026-12-14, as recommended. One-way: schemas that refuse what they accepted. Level 2. |
| R66 | Each entry `usage` of pi, an `entry_appended` line whose entry has the type `usage`, adds `entry.usage` to `llm.input`, `output`, `cache_read`, `cache_write` and `cost`, and not to `llm.turn`, whatever its kind. pi 1.8.0 writes one for a cache warming request: 270 seconds after the last request, for example during one long command, it sends the last request again with a limit of one output token, so that the prompt cache of the model provider does not end (T138 of the plan of 4b). The limit of cost (R52) counts it too, and the contract gains the line schema `UsageEntryLine`. Cache warming stays on: off, it trades a request of 0.02 USD for 0.48 USD more on the next turn, for 100,000 tokens on Opus 5.5. The measurement then counts what `getSessionStats()` of pi counts while compaction is off. It was E63 of the plan of 4b, raised on 2026-12-15 in the review of pull request #155, and ruled as recommended. This changes R57 at one point. One-way: the meaning of a stored number. Level 2. |
| R67 | The answer of a heartbeat gains `visible_at`, the deadline of the task. When a heartbeat finds the deadline less than `HEARTBEAT_GRACE_SECOND` (60) away, the worker stops its agent by the stop path of layer 3d, and closes the execution itself with `error.execution.limit.time` and its measurement, and the task becomes `blocked`. The judge closes only past the deadline, as today. Before, the judge closed an execution at its limit of time inside the heartbeat of the worker, read no event line, and the close of the worker was refused (R70 of slice 3), so each execution that R27 counts at the limit had no measurement. A heartbeat comes at most every 20 seconds (R168 of slice 3), so the worker has at least 40 seconds for a stop of at most 10 seconds and the close. An execution at the limit of time gets up to 60 seconds less. Refused: an operation that adds a measurement to an execution that the judge closed, which opens a closed record. It was E64 of the plan of 4b, raised on 2026-12-15 in the review of pull request #155, and ruled as recommended. This changes R73 of slice 3 at one point. One-way: when an execution is stopped, the answer of a heartbeat, and what a closed record holds. Level 2. |
| R71 | The plan of layer 4c is written before layers 4a and 4b are built, with the fake model provider, real Git and the files of DeepSWE as T140 read them. The build of 4c starts after 4b is built (`AGENTS.md` rule 9). Its step 0 reads the plan against `main` again, and a difference that breaks a ruling goes back to the human. It was E66, ruled as recommended. Refused: the build of 4c beside 4b. Two-way. |
| R72 | Layer 4c builds the scenario format, the remote, the admission and the grade, and proves them on one small TypeScript scenario that its E2E test makes. It reads no Harbor task. The DeepSWE subset is a layer of its own, 4d: the fetch, the reader of a Harbor task, the image and the limits of a task. The scenario set and the report become 4e, the baseline 4f and the tuning 4g. Milestone 1 is the baseline of layer 4f. It was E67, ruled as recommended. Refused: the subset inside 4c, and the subset after the scenario set. This changes R13, and 15 mentions of 4d, 4e and 4f in `kanthord.md`, `4-evaluation.md`, `4a-real-resources.md` and `4b-measurement.md`. Two-way. |
| R73 | A scenario is one directory. `scenario.json` is a strict zod schema with `version`, `repository`, `fail_to_pass` and `pass_to_pass`; `repository` has the form of a binding, and its position is a whole commit. `task.md` has the form of `record.md` of a task, with `name`, `label`, `verification`, `## Requirement` and `## Criterion`, and with no `id` and no `bindings`: `readRecord` of the contract reads it, and the runner adds `id` and `bindings` for each execution. `environment/Containerfile`, `verifier/` and `reference.patch`, the output of `git diff --binary <position> <commit>`, are the rest. The reader of 4d gives a Harbor task the same shape in memory and rewrites none of its files. Layer 4c adds no `evals/scenario/`: its one scenario is a fixture of its E2E test. It was E68, ruled as recommended, with `task.md` in the place of `requirement.md` and `criterion.md` of the first draft. Refused: Harbor for each set, and the texts apart. This rules the layout that R41 left to 4c. One-way: the form of each scenario of `kanthord-scenario`. Level 2. |
| R74 | Each scenario brings its verifier, and code of the runner decides. The runner makes the change one patch file on the host, `git diff --binary <position> <commit>` in the repository copy, builds the image of `verifier/`, and starts a fresh container with the patch at `/change.patch`, read-only, and an empty directory at `/report`. `verifier/Containerfile` starts from the environment image, holds the hidden tests, and its default command applies the patch, puts back its files, adds the hidden tests, runs them and writes `/report/ctrf.json`. One function of `evals/src/` decides: an execution passes when each test of `fail_to_pass` is `passed` and each test of `pass_to_pass` is `passed`. A missing test and any other status count as failed, a name that comes twice takes its worst status, and the exit code of the verifier decides nothing. `fail_to_pass` holds at least one name. A container that the engine could not start is an error of the grade, and the grade runs again; a container that ran is graded by what it wrote, also at its time limit. It was E69, ruled as recommended. The check against `reward.json` of DeepSWE moves to the plan of 4d. Refused: a verifier that decides, and a runner that applies the change and runs the tests itself. This changes two sentences of "Hidden verification" of `4-evaluation.md`: how the runner grades, and when an execution passes. One-way: the meaning of the pass rate, and what each scenario writes. Level 2. |
| R75 | The container of a verifier gets no network, no variable and no credential: `--network none`, `--http-proxy=false`, no `--env`, `--pull=never`, `--rm`, a limit of memory and a limit of time. It has two mounts and no other: `/change.patch`, read-only, and `/report`, an empty directory of the host. The runner trusts nothing in `/report`: it takes `ctrf.json` as a regular file only, no symbolic link, under a size limit, through a zod schema. The report directory enters no container of an agent and no prompt, and is never published (R26). The verifier image stays in the Podman storage of the machine and is pushed to no registry. The build of an environment image keeps the network. It was E70, ruled as recommended. Refused: a private network with no way out, until a scenario needs a service beside its tests. Known limit: the code of the change can write `ctrf.json` itself. One-way: a security boundary. |
| R76 | Only published work counts: the commit that is graded is the tip of the branch that the worker pushed to the remote of its execution. A grade has three results: `passed` and `failed` come from a run of the verifier, and `unpublished` comes with no run. An `unpublished` execution counts as not passed in the pass rate, and its execution record says why. It covers a verification that failed, a state that was not clean, an output file that stayed invalid, a verdict other than `finished`, a limit, a stop, an agent that committed nothing, also with a `completed` task, and a push that was refused. "Validity" does not change: an execution that ended by an error of the model provider or of the platform is left out and runs again. It was E71, ruled as recommended. Refused: a second number for the change that the worker held back, until a tuning round cannot find its cause without it. This changes one sentence of "Hidden verification" of `4-evaluation.md`: "Only committed work counts." One-way: the meaning of the pass rate. |
| R77 | Each execution of an evaluation has a remote of its own and a client directory of its own. The remote is a bare repository under `.dev/evals/<run>/<scenario>/<n>/`: the history up to the commit of the position on `main`, each tag that is an ancestor of it, and no other ref. One function of `evals/src/` makes it, by a fetch of that commit into an empty bare repository. Before an execution starts, code checks that each ref of its remote is the position or an ancestor of it, and the runner refuses otherwise. The task binds `file://<remote>#main`, and the execution pushes its branch there (R12). `client/` does not change. Layer 4c takes a `file://` source only: a source over `https` comes with the first hosted scenario, in 4d. It was E72, ruled as recommended. Refused: one remote for each scenario with a copy that fetches the position only, and a history of one commit. The reason: the copy fetches each branch and each tag of its remote, a publish leaves `refs/kanthord/<execution id>` in the copy, and the agent reads the whole copy at `/repository`. One-way: a hidden answer that an agent read is spent. |
| R78 | An environment image holds no agent and no test, and code puts the agent on top. `evals/` holds one `Containerfile` that copies `/kanthord`, the Node of the agent as `/kanthord/bin/node`, and `rg`, from the agent image onto `${ENVIRONMENT}`. `agent/src/agent.ts` and `agent/src/podman.ts` start the session entry and the stop entry by the path `/kanthord/bin/node`, and no longer by the name `node`, and `agent/Containerfile` gains that link, so the plain agent image starts the same way. `verifier/Containerfile` begins with `ARG ENVIRONMENT` and `FROM ${ENVIRONMENT}`, so no verifier holds the agent. The runner refuses an environment image where `/kanthord/bin/node --version` or `git --version` fails: an environment needs glibc and `git` (T143). `KANTHORD_AGENT_IMAGE` names the image for the one client process of an execution, as today. It was E73, ruled as recommended, after T143. Refused: the agent below the environment, and the agent as a mount. One-way with R73: what the author of a scenario writes. The way the layer is built is two-way. |
| R79 | The result of the hidden verification of one execution is its grade, and the runner writes it as `grade.json` in the directory of the execution, `.dev/evals/<run>/<scenario>/<n>/`. It holds `version`, `scenario`, `digest`, `task_id`, `execution_id` and `result`, which is `passed`, `failed` or `unpublished` (R76). After a run of the verifier it also holds `commit`, the maps `fail_to_pass` and `pass_to_pass` from the name of each test to `passed` or `failed`, and `started_at` and `ended_at` in epoch milliseconds. The zod schemas `Scenario` (R73) and `Grade` live in `evals/src/contract.ts`, a file with no other code, changed in a commit of its own, with a test, and the human reviews it in the build (`AGENTS.md` rule 4). `grade` enters `docs/vocabulary.md`: not score, reward or verdict. The execution record and `contracts/` do not change: the worker closed the record (R70 of slice 3, R67), and only a worker writes a record (plan ruling 49). A grade can be computed again from the remote and the scenario. For the review in the build: `result` is a text, and plan ruling 28 asks for an integer in a state column of the database; this file is no table of the server. It was E74, ruled as recommended. Refused: a group of `measurement` in the execution record. This changes two sentences of "Hidden verification" of `4-evaluation.md`: "The measurement holds the result of each test by its name." and "The share of the tests that passed is recorded, and it never ranks." One-way: a stored data format that the report of a later evaluation reads. Level 2. |
| R80 | Code admits a scenario in each evaluation, once, before the first execution of that scenario, and keeps no record that skips an admission. It runs the verifier three times with an empty patch and three times with `reference.patch`. With an empty patch, each test of `fail_to_pass` is `failed` and each test of `pass_to_pass` is `passed`. With `reference.patch`, each test of both lists is `passed`. Each of the three runs gives the same status for each test. A scenario that is refused runs no execution, the refusal names each test that broke the rule, and the evaluation says so. The runner writes `admission.json` into `.dev/evals/<run>/<scenario>/`, with each run and each test by its name: it is a result, and nothing reads it to skip a check. `evals/src/admit.ts` is the command for an author, and the runner calls the same function. In `scenario.json`, a name is in one list only. The admission does not check the `verification` of `task.md` (R76). The plan of 4d rules the admission of a task of DeepSWE: 113 tasks need about 13 hours on the Mac (T141). It was E75, ruled as recommended, with no record by a digest, which the first draft had. Refused: a record by a digest of the scenario and the ids of its images, until the admission takes longer than the executions. Two-way. |
| R81 | The runner gives the build of a verifier image the files of the position, as a build context named `repository`: it exports them from the remote with `git archive`, and `verifier/Containerfile` holds the line `COPY --from=repository / /work`, after which the author may install what the tests need. So `/work` of a verifier holds the position with no `.git`. The build of a verifier image has the network, as the build of an environment image has, because no code of an agent is there at a build; its run keeps `--network none` (R75). An environment image holds no checkout of the source: the runner cannot check it, so the review of R19 carries it. R74 and R75 do not change. It was E76, raised by T144, and ruled as recommended. Refused: a third mount with the remote, and the checkout inside the environment image, which the plan of 4d meets again in an image of DeepSWE. Known limit: a test that needs `.git` fails, and the admission refuses its scenario. One-way with R73: what the author of a scenario writes. |
| R82 | `evals/` joins the workspace as the package `@kanthord/evals`: `evals/package.json`, with the form of `client/package.json`, `private`, and two dependencies, `@kanthord/contracts` as `workspace:*` and `zod` at the version of the root; the line `- evals` in `pnpm-workspace.yaml`; and one importer in `pnpm-lock.yaml`, with no new package. So `evals/src/contract.ts` reads `task.md` with `readRecord` and the columns of `Task`, by the import that `client/` uses. `evals/` still starts `client run` as a process, and imports nothing of `client/` or of `agent/`. `agent/Containerfile` does not change for it: that file copies no `package.json` of `client/` today, and none of `evals/`. The link of R78 is its one change in this layer. It was E77, raised by the DbC run, and ruled as recommended. Refused: an import by a path, and a new command of `contract` that reads a `task.md`. This changes R41, which gave `evals/` no `package.json`. Two-way. Level 2: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`. |
| R83 | The human names `results` and `tests` as exceptions of plan ruling 32. They are keys of CTRF, which the verifier of a scenario and `grader.py` of DeepSWE write, and the schema that reads `ctrf.json` holds them (R74, R75). In the build of 4c the two words join `exceptionWordSet` of `checks/singular-name.ts`, with a case of `e2e/gate.test.ts`, as `errors` did by R56 of slice 3. It was E78 of the plan of 4c, ruled on 2026-12-16 in the form of two words in the list. The recommendation was a file of its own, `evals/src/ctrf.ts`, that `biome.json` leaves out of the check: a trial showed that Biome can do it. Known limit: the two words then pass the check in each file. Level 2: a check, and plan ruling 32. Two-way. |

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
| 2 | The option `--credential` of `agent prompt` (R1). | Layer 4a adds it to `agent run`, with an E2E test in the form of T9: the fake receives the key of the mounted file. It fills `platform.container.credential` and `llm.credential` (R33). |
| 2 | The agent reports the usage of each turn while it runs. Without it the worker cannot stop an execution at its limit of cost (R3). | Layer 2e of slice 2 builds it, as the event part of the output of an agent (plan ruling 59, and R16 of slice 2). Its plan asks whether the usage holds a cost: see T11. `2-agent.md` names a proxy of the model provider as the one place that counts the usage against the agent ("Open for slice 4"), and R8 rules that no proxy exists. So the limit of cost counts the event lines, which a command of the agent can add or break (R74 of slice 2). |
| 2b | The mount rule accepts the authentication file of pi as a file, and for a login the directory that holds it (R5, R6). The plan of 2b asks whether `~/.pi` is refused as a directory. | Ruled in the plan of 2b. The file is accepted by its exact path, read-only or read-write (R20 of slice 2). The login directory of R6 is accepted as a directory of its own outside the listed ones, mounted read-write. `~/.pi` and what is inside it are refused as a directory (R23 of slice 2). |
| 3 | An execution names its variant: the model, the image of the agent and the kind of the worker. | Layer 4a adds the variant to the execution record itself, in the form that its measurement needs (R25 of slice 3). The record names its platform already (R29 of slice 3). R39 adds two columns, `model` with its thinking level and `revision`, and no image and no worker. |
| 3 | An execution has a limit of time, and the worker stops its agent at the limit, by the stop of plan ruling 52. The error of the execution names the limit, for example `error.execution.limit.time`. | Layer 3d of slice 3. The plan of that layer settles the number and the error code. |
| 3 | The session file of an execution is kept with its evidence. | Layer 3b of slice 3: the worker adds it by `mission.evidence.add`, which redacts it once (R26 and R44 of slice 3). The original stays in the directory of the client. R84 of slice 3 changes it: the session file is no evidence. It stays in the directory of the client, where the measurement reads it, and the plan of layer 4b rules where its numbers go (R40). |
| 3 | The client holds the credential that pushes and that makes the pull request (R2). | Slice 3 uses no credential and pushes to a `file://` address only (R31 of slice 3). Layer 4a removes that refusal for `ssh`, with R15, R36 and R37. |

## What the plan of slice 3 changes

The plan of slice 3 is `3-worker-and-client.md`, in issue #66, ruled by the human on 2026-12-10. A ruling number below is a number of slice 3.

- **No models file exists** (R30). pi brings its own list of models and their prices (T37 of slice 3). Where this plan says "the prices of the models file", read "the prices of the list of pi". So R4 refuses a limit of cost for a model that has no price in that list. The three cases of T11 came from a models file, and layer 4a tries a real request with a model that pi knows by itself.
- **The settings of the model are one property, `llm`** (R30). A key in a variable is named in `llm.variables` (plan ruling 56). R6 rules the mount of the authentication file of R1. Where the file goes is still for the plan of layer 4a: `ContainerPlatform` gets no variable. R33 rules it: `platform.container.credential` and `llm.credential`.
- **A variant gains the platform kind** (R11, R29). With more than one platform in `client.json`, one evaluation can mix two platforms (R28). An evaluation lists one platform, so that its executions can be compared.
- **The command of an evaluation is the command of the client:** `client run --config <file>` (R27), with a root that holds the scenarios.

## To rule when this slice starts

Each one carried a recommendation. The human ruled each one: the last column names its ruling.

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| E7 | How the login of R5 is mounted (T9). | A directory of its own that holds `auth.json` and nothing else, mounted read-write, with a login of its own: `pi --agent-dir <directory>`, and then `/login anthropic`. The option `--credential` names the file in it. So no renewal touches the login of the human on the host, and two executions share the lock of pi. The directory `~/.pi/agent` is never mounted: it holds the sessions and the settings of the human. An API key of another provider stays a file of its own on a read-only mount. This changes one sentence of plan ruling 56, where the run command mounts the file: for a login it mounts the directory of the file. The command of the login is read from `docs/cli.md` and `docs/providers.md` of pi, and not run. | Ruled as R6, as recommended. R30 changes the sentence on the API key of another provider. One-way: a security boundary. Level 1: a credential. |
| E8 | Which repository a scenario binds, and the credential of the client for it (R2). | A repository of its own under `kanthorlabs`, and a credential that can write to that repository only. A scenario never binds `kanthorlabs/kanthord`, or each evaluation opens pull requests in the public repository. | Ruled as R15. One-way: a credential. Level 1. |
| E9 | The numbers of R3: the limit of time and of cost for one execution, and the limit of cost for one evaluation. | The human sets them. The runner stops at the limit of the evaluation. The name of the error code of R4 is ruled with them. With the subscription of Anthropic, pi says that each token is billed (R5), so the limit of cost is a limit of money. | Ruled as R7, R16, R27 and R28: the order of the models, a limit of time of 3600 seconds, and no limit of cost for a model until the evaluation is ready. One-way: a recurring cost. |
| E4 | How many times a scenario runs for one variant. | Three times to begin with. The first baseline shows whether three is enough. | Ruled as R25. Two-way |
| E5 | Where an evaluation runs. | By a command on the machine of a contributor first. A schedule in GitHub Actions comes later, as its own decision. | Ruled as R25. Two-way now. A schedule is one-way: a recurring cost. |
| E6 | What is published (plan ruling 47). `.dev/` is ignored by git, so a result is on one machine only. | The summary of an evaluation that justifies a change of the agent or of the worker goes into the pull request of that change. The raw result stays in `.dev/evals/<run>/`. A session file is published only after the scanner of slice 2c passed it. | Ruled as R25. Two-way |
| E16 | The use of each scenario set. R11 puts the DeepSWE subset first, and R8 verifies the band on our own sets. | The DeepSWE subset is for the calibration and for the tuning rounds: its answers are public, so its numbers never decide the band. The own set decides the band, and no round reads its executions. | Ruled as R18. Two-way |
| E17 | Where the own set lives. This repository is public, and plan ruling 47 publishes each report and each artifact. A scenario that is published once is on the internet for good. | A private repository under `kanthorlabs` holds the statement, the hidden tests and the reference change of each own scenario. A report publishes the numbers of the own set, and never a statement, a test, a reference change, a session file or a file of events of it. The statement still reaches the model provider with each execution. This is an exception to plan ruling 47. | Ruled as R26. One-way: a publication cannot be undone. |
| E18 | Who writes an own scenario, and what admits it. | A harness session writes it from scratch, as DeepSWE does: a new behaviour on a pinned commit, tests of the behaviour and not of the names in the code, and a reference change. Code admits it ("Hidden verification"). A session that did not write it reviews it, and the human reads a sample. | Ruled as R19. Two-way |
| E19 | The size of an own scenario, and how many there are. | Ten scenarios in TypeScript first, to prove the path. Then as many as the noise of the baseline asks for: about 40 by a first guess. A scenario is smaller than a task of DeepSWE, and Opus passes between 40% and 80% of the set. | Ruled as R20. Two-way |
| E20 | The thinking level of each model in an evaluation. | `high` for each model: Sonnet, Opus, DeepSeek V4 Flash and Luna all have it in the list of pi 1.8.0, which the agent pins, and of pi 1.10.0. One level keeps two models comparable, and it costs less than the highest one. | Ruled as R21. Two-way |
| E21 | The numbers of a tuning round: how much the cost of a passed execution may rise. | 25 of 100. The noise of the baseline sets the other number. | Ruled as R22. Two-way |
| E22 | When the evaluation is ready for Fable and Astra, and for the second run of Opus (R7, R14). | When the gate of the baseline passed, one tuning round was kept, and DeepSeek V4 Flash and Luna ran on the own set. | Ruled as R23. Two-way. Each run is a cost. |
| E23 | The level of `evals/` in the table of `AGENTS.md` rule 5. A new top-level directory needs its row. | Level 3 for the runner, as `agent/` and `client/`. The human adds the row. | Ruled as R17: the pull request of layer 4c adds the row. R41 changes the layer to 4a. Level 1: `AGENTS.md`. |
| E24 | What the 100% of a tuning round is (R10, R14). A change of the task format or of the workflow also changes the pass rate of Opus. | The number of the baseline, on the arm F1 with W1, stays the 100% of each tuning round: one fixed number to optimize against, and no run of Opus for each round. Opus runs again on the arm that was kept when the evaluation is ready (E22), and that run gives the band. | Ruled as R24. Two-way. Each run of Opus is a cost. |
| E25 | Whether `kanthord-verify` also holds the own set (R15, R26). Read on 2026-12-12: the repository copy fetches each branch and each tag of the repository that a task binds (`client/src/repository.ts`), and the agent reads the copy at `/repository`. So the agent of a task that binds `kanthord-verify` reads all that its branches hold. | No. A second private repository holds the own set, `kanthorlabs/kanthord-scenario`. No task binds it, and no container mounts it. `kanthord-verify` stays the repository that an execution pushes to. The other way is one repository with the own set under refs that the copy does not fetch: one changed line of the fetch then shows the hidden tests to an agent. | Ruled as R29, as recommended. One-way: a hidden test that an agent read is spent. |

## New terms

They enter `docs/vocabulary.md` in the pull request that first builds them. `scenario`, `variant` and `measurement` are in the table of `5-dogfooding.md`.

| Term | Meaning |
| ---- | ------- |
| task format | How the requirement, the criterion and the verification of a task are written. It has a revision. |
| workflow | What a worker does around its agent: its prompt, its guardrails, its send-backs and its verification. |
| arm | One task format with one workflow. |
| hidden verification | The tests of a scenario that the agent never sees. The verifier of the scenario runs them on the published change, after the worker, and code of the runner decides (R74, R76). |
| reference change | The known good answer of a scenario. It admits the scenario, and no execution sees it. |
| pass rate | The share of first executions that pass the hidden verification. |
| anchor | The model whose pass rate is 100% of the band. |
| ratio | The pass rate of a model divided by the pass rate of the anchor. |
| band | A ratio from 80% to 120%. |
| scenario set | The scenarios that one evaluation runs: the own set, the DeepSWE subset or the guard set. |
| environment image | The image of a scenario with the programs that its work needs. It holds no agent, no test and no checkout of the source (R78, R81). |
| verifier | The container of a scenario that runs its hidden tests on a change and writes a report. It starts from the environment image (R74). |
| admission | The check that code runs on a scenario before its first execution in an evaluation: three runs of the verifier with no change, and three with the reference change (R80). |
| grade | The result of the hidden verification of one execution: `passed`, `failed` or `unpublished` (R76, R79). Not: score, reward, verdict. |
