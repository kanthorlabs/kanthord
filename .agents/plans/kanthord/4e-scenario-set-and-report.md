# Slice 4e: scenario set and report

Status: planned, in issue #186. Ruled by the human on 2026-12-16, in a walk of one decision at a time, as R111 to R130: E106 as R111, E107 as R112, E108 as R113, E109 as R114, E110 as R115, E111 as R116, E123 as R117, E124 as R118, E112 as R119, E122 as R120, E125 as R121, E113 as R122, E114 as R123, E126 as R124, E127 as R125, E116 as R126, E117 as R127, E128 as R128, E120 as R129 and E121 as R130. E115, E118 and E119 are two-way, and the agent decided them at level 3. Two items came up after the walk, and the human ruled both on 2026-12-16, as R131 and R132: see "Ruled after the walk". No decision of the walk is open. Built in issue #203, after layer 4d (R111), against `main` at `d29c364`, in pull requests #204, #206, #209 and the pull request of the report: see "What the build changed". Read against `main` at `658f473`. The session uses the ranges E106 to E130, T160 to T169, R111 to R134 and F160 to F169. In the review of pull request #187, on 2026-12-17: what the report does with an error that names no code ("The report", `ErrorCodeText`), the arm name `position`, the end of a range with no upper end, the entry of pi that exports the two functions of T163, and tests 4, 5, 6 and 9. The same review added to the plan of 4b the schema and the two tests of R118 and R124. The two questions that the review left open are ruled by the human on 2026-12-17, E129 as R133 and E130 as R134: see "Ruled after the review". On 2026-12-17 the plan of 4f added to this plan what its rulings R146, R147, R149, R150, R151 and R152 change here, before the build (R141): see "What the plan of 4f adds".

`4-evaluation.md` holds the rulings of slice 4 that this plan names: R1 to R109, and R111 to R134 of this plan. A ruling of slice 3 is named as "R70 of slice 3".

## Result

One command runs an evaluation: each scenario of one set, for each arm and each model of one evaluation file, `repetition` times, one execution at a time. A second command reports one evaluation, or compares two: the pass rate, the ratio to the anchor with its range, the gain between two variants with its range, and what the executions cost.

Each new part has an E2E test with the fake model provider and real Git first. Outside the gate, one real evaluation of one task of DeepSWE runs on `homelab` with Sonnet, before the layer is called done (R129).

## Why

- The band of R10 is a ratio of two pass rates over a set. Layers 4c and 4d run one scenario once.
- The earlier plans left six things to this plan: the command of a set (E83 of 4c), the arm W0 on a task of DeepSWE (the plan of 4d), the report and its schema of published fields (R107), the signals (E82 of 4c), what a report does with a revision `-dirty` or `unknown` (the plan of 4a), and two executions at once on one login directory (T124 of 4a).
- The baseline of 4f and each tuning round of 4g read the report of this layer.

## Scope

In:

- The evaluation file and its schema (R113), and the directory of an evaluation (R114).
- The command of a set: the scenarios of a directory, and the draw of the DeepSWE subset (R93, R94).
- A task format that is a directory of frozen task records (R112).
- The slots, the executions that are left out, the stop after two in a row, and the resume (R119 to R121, E118).
- The name of a task of DeepSWE (R128).
- The report: the pass rate, the ratio and the gain with their ranges, the counts, the signal (R122, R123, R126, R127, E115).
- In `contracts/` and `agent/`: one error code for a failure of the model provider (R119).

Out:

- The arm W0. No plain worker and no option of `agent run` (R115).
- The writer of F1, and the size of the subset. The plan of 4f rules both (R112, R93), as R143 to R145 and R149.
- The own set: its scenarios, its place in `kanthorlabs/kanthord-scenario`, and the count of its evaluations. A plan of its own (R130).
- More than one execution at a time (R116). R151 of the plan of 4f brings it in: see "What the plan of 4f adds".
- The retry and the compaction of pi (R117, R118), and the rename of `send-back` (R125). Each is a slice of its own.
- The group `correction` of the measurement (R124). The build of 4b.
- A schedule in GitHub Actions (R25).

## Read from the code on 2026-12-16

At `658f473`.

- **`evals/` does not exist.** Layers 4a to 4d are planned and not built.
- **The session entry turns off the retry and the compaction of pi:** `retry: { enabled: false }` and `compaction: { enabled: false }` of `agent/src/prompt.ts`, since layer 2a (`6fd5c94`). Pull request #45 lists it as a level 3 decision with no reason, and no ruling asked for it. pi 1.8.0 has both on by default (`docs/settings.md` of pi).
- **Each end of a session that is no settle and no stop is `error.agent.prompt.failed`:** `failureOf` of `agent/src/prompt.ts`, with the stop reason and the message of pi as its detail.
- **`endOnFailure` of the same file ends a session that takes messages at its first failed message.**
- **`agent/` depends on `@earendil-works/pi-coding-agent` only.** `isContextOverflow` is a function of `@earendil-works/pi-ai`, and the index of `pi-coding-agent` does not export it.
- **The counts of the two guardrails live in memory:** `SendBackCount` of `client/src/worker/pass.ts`. No record holds them.
- **The execution record holds its error as a text with no form:** `error: LastSectionText.nullable()` of `contracts/src/v1/execution.ts` (F160).
- **`ToolExecutionStartLine` is a loose object with `type`, `toolCallId` and `toolName`** (`contracts/src/v1/output.ts`). pi types the line with `args` (F161).
- **`WorkerKind` has one value, `coder`,** and `client.json` refuses any other (the DbC run).
- **The prompt of the coder worker starts with `# Task: <name>`** (`promptOf` of `client/src/worker/prompt.ts`).
- **A container of an agent is named after its execution** (`nameOf` of `client/src/worker/coder.ts`).

## Decisions

| # | Decision | Ruling | Door |
| - | -------- | ------ | ---- |
| E106 | The order. R91 names layer 4d only. | **Ruled as R111, as recommended:** plan 4e now, build it after 4d, with a step 0 that reads this plan against `main` again. Refused: the build of 4a first, and a ruling of E109 and E110 alone. | Two-way. |
| E107 | The scope of 4e, and the writer of F1. | **Ruled as R112, as recommended:** 4e reads a task format from a directory of frozen task records, and the plan of 4f rules the writer. Refused: the writer inside 4e, and no door in 4e. R115 and R129 changed two of its sentences. | Two-way. |
| E108 | The evaluation file. | **Ruled as R113, as recommended:** one file with one set, a list of arms, a list of models and the repetition. Each pair of an arm and a model is a variant. Refused: one variant for each evaluation, which pulls and admits each task once for each variant. | One-way once a report reads a stored copy. Level 2. |
| E109 | The directory of an evaluation. | **Ruled as R114, as recommended:** `.dev/evals/<run>/<scenario>/<arm>/<model>/<n>/`. Refused: `<scenario>/<n>/` with a file that names the variant, and the variant before the scenario. | Two-way until a later report reads a stored baseline. |
| E110 | The arm W0. | **Ruled as R115, against the first recommendation:** no W0 for now. The agent first recommended a worker kind `plain`, and changed its recommendation when the human asked why W0 is needed: no decision reads its number. | Two-way. |
| E111 | One execution at a time, or several. | **Ruled as R116, as recommended:** one at a time, with no key in the evaluation file. Refused: a `concurrency` key with 1 as its default. | Two-way. |
| E123 | The retry of pi is off. Raised by the human in the walk of E112. | **Ruled as R117:** on, with the defaults of pi, and nothing turns it off. A slice of its own. Refused: off until the baseline. | Two-way. It changes R86 of slice 2. |
| E124 | Compaction is off by the same line. | **Ruled as R118, as recommended:** on, with the defaults of pi, in the slice of R117. Refused: off until a tuning round. | Two-way. |
| E112 | Which end leaves an execution out of the pass rate. | **Ruled as R119, as recommended:** a closed list of error codes, and one new error code of the agent for a failure of the model provider. Refused: the runner reads the message; the whole code `error.agent.prompt.failed`; nothing left out. | One-way: the meaning of the pass rate. Level 2. |
| E122 | What the runner does after an execution is left out. | **Ruled as R120, as recommended:** the slot runs again at once, and two left out executions in a row stop the evaluation. Refused: a wait and then again, and an empty slot. | Two-way. |
| E125 | How a left out execution is stored. | **Ruled as R121, as recommended:** a fourth result of the grade, `left_out`, with the key `error`. Refused: no file, and a file of its own. | One-way: a stored data format. Level 2. |
| E113 | The pass rate, the ratio and its range. | **Ruled as R122, as recommended:** what counts, the same scenarios for both variants, and "not decided" for a range that crosses an edge. The numbers of the method are level 3. Refused: separate draws for each variant, and 90 of 100. | One-way: the meaning of a published number. |
| E114 | The comparison of two variants. | **Ruled as R123, as recommended:** "better" only when the whole range of the gain lies above zero. Refused: the single noise number, and five baselines. | Two-way. |
| E115 | The report: its file, its schema, its measures. | **Decided by the agent, level 3.** See "The report". One field went past the closed list of R107, and R132 adds it. | Two-way. R132 is one-way. |
| E126 | No record holds the counts of the two guardrails. Found in the walk of E115. | **Ruled as R124:** a third group of the measurement, built with layer 4b. The human chose its name, `correction`. Refused: a count of the prompts of the session file, and no count. | One-way: a stored data format. Level 2. |
| E127 | `correction` and `send-back` name the same thing. | **Ruled as R125:** `correction` replaces `send-back` in the vocabulary and the code, in a slice of its own. The agent first recommended both terms. Refused: both terms, and a rewrite of the earlier plans. | Two-way. Level 2. |
| E116 | What 4e builds for the own set. | **Ruled as R126, as recommended:** the report of a set from a directory holds numbers only, and the count of its evaluations is ruled with the own set. Refused: a file of the set that says what may be printed, and a counter now. | One-way: a publication. |
| E117 | The signals. | **Ruled as R127, as recommended:** one signal, a tool call that names DeepSWE, counted in the report. The closed list of R107 gains "a count of signals". Refused: no signal, and a signal that leaves the execution out. | One-way: a publication. |
| E128 | The prompt shows the task id of a task of DeepSWE. | **Ruled as R128, in the form that the human asked for:** the name is a hash of a constant, the pinned commit and the task id. The recommendation was one fixed name. Refused: a secret key, a random name, and the task id. | Two-way. It changes R105. |
| E118 | An evaluation that stopped. | **Decided by the agent, level 3.** R120 and R121 already need a resume. See "The resume". | Two-way. |
| E119 | The commands and the names. | **Decided by the agent, level 3.** See "The commands". | Two-way. |
| E120 | What proves 4e, and its cut. | **Ruled as R129:** two pull requests with their E2E tests, and one real execution on `homelab`. The agent first recommended no real model. Refused: three real executions, and none. | Two-way. Level 1 for the credential. |
| E121 | No layer makes the own set. | **Ruled as R130, as recommended:** a plan of its own, which starts when layer 4c is built. Refused: the plan of 4f rules it, and a plan in this walk. | Two-way. |
| E129 | A `left_out` grade for a directory that holds no execution record. Raised in the review of pull request #187. | **Ruled as R133, as recommended:** `task_id` and `execution_id` are optional in a `left_out` grade, and a `client run` that ends with no closed execution record gets the grade of an abandoned directory. Refused: no grade, and an end of the evaluation at once with an error code of its own. See "Ruled after the review". | One-way: a stored data format. Level 2. |
| E130 | An execution whose remote holds more than one branch beside `main`. Raised in the same review. | **Ruled as R134, as recommended:** the grade `left_out` with `error.grade.branch.ambiguous`, and the slot runs again. Refused: the evaluation stops, and a person removes the directory by hand. See "Ruled after the review". | One-way: the meaning of the pass rate. |

## Terms of this plan

| Term | Meaning |
| ---- | ------- |
| variant | One arm with one model, in one evaluation (R113). |
| slot | One of the `repetition` executions of one scenario for one variant (R120). |
| left out | An execution that counts neither as passed nor as not passed (R119). |
| range | The interval of a ratio or of a gain: the middle 95 of 100 results of the draws (R122). |
| gain | The pass rate of one variant minus the pass rate of another, on the scenarios that both hold (R123). |
| signal | A mark on an execution that says "look at this one". It changes no grade (R127). |

They enter `docs/vocabulary.md` in the pull request that first builds them.

## The evaluation file (R113)

```json
{
	"version": 1,
	"set": { "kind": "deepswe", "size": 20 },
	"arm": [
		{ "name": "f0-w1", "format": { "kind": "source" }, "workflow": "coder" },
		{ "name": "f1-w1", "format": { "kind": "record", "path": "/…/f1" }, "workflow": "coder" }
	],
	"model": ["anthropic/claude-opus-5-5:high", "anthropic/claude-sonnet-5-5:high"],
	"repetition": 3
}
```

- **`set`** is a tagged value. `deepswe` takes the first `size` tasks of the draw of R93, at the pin of R94. `directory` takes each directory below `path` that holds a `scenario.json` or a `task.toml`, in the order of their names.
- **`set.commit`** is optional for `deepswe`. With no key the runner uses the constant of R94, and the stored copy always holds the commit. A test names the commit of a repository that it made (E105 of 4d, T158).
- **`arm`** names a task format and a workflow. `source` is F0: the task record of the source. `record` is a directory with one `<scenario>/task.md` for each scenario, in the form of R73. `workflow` is a worker kind, and `coder` is the one kind (R115).
- **`model`** is a list of texts in the form of R31.
- **`repetition`** is required. R25 sets it to 3.
- **The file refuses** two arms with one name, an arm with the name `position`, two models that give one directory name (R114), a model whose directory name is longer than 200 characters (F162), and a `size` above the count of the tasks of the pin.
- **The arm name `position` is refused** because a scenario directory of 4c holds the files of its position in `<scenario>/position/`, beside the directories of the arms. No other entry of that directory has the form of an arm name. Added in the review of pull request #187.
- **A `record` directory must hold each scenario of the set.** A scenario with no `task.md` there ends the evaluation before its first execution, with `error.evaluation.format.missing`.
- **`--client <file>`** stays an option, as in 4c. It holds what belongs to one machine: the credential directory, the network, the Git identity. The runner sets `directory`, `mission.root`, `llm.model` and `llm.thinking` for each execution, `worker` from the arm, and the three keys of R98 and R102 for a task of DeepSWE.
- **The anchor is not in the file.** `report.ts` names it (R24).
- **Two keys more, since the plan of 4f:** `cost_limit_usd` (R150) and `concurrency` (R151). See "What the plan of 4f adds".

## The directory of an evaluation (R114)

```
.dev/evals/<run>/
  evaluation.json                      the evaluation file as it was read, with the commit of the set
  report.json                          written by report.ts
  <scenario>/
    admission.json
    position.bundle                    4d; a scenario directory has remote.git/ and position/ of 4c
    <arm>/<model>/<n>/
      root/
      client/
      client.json
      change.patch
      change.bundle
      report/
      grade.json
```

- **`<run>`** is the time of the start in UTC, `20261216T093000Z`.
- **`<arm>`** is the `name` of the arm: lower case letters, digits and `-`.
- **`<model>`** is made from the model reference: each character that is no lower case letter, no digit, no `.` and no `-` becomes `-`. `anthropic/claude-sonnet-5-5:high` gives `anthropic-claude-sonnet-5-5-high`. No regular expression (plan ruling 45).
- **The code never decodes a path.** It computes the name from each model of `evaluation.json` and compares.
- **`<n>`** counts the executions of one variant on one scenario, from 1. A left out execution keeps its number, and its slot runs again in the next one.
- **T164:** the 11,662 model references of pi 1.8.0, each model with each of the seven levels, give 11,662 names. None starts with `.` or `-`, and the longest has 85 characters.

## The run of an evaluation (R106, R116, R120)

`node evals/src/evaluation.ts <file> --client <file>` does these steps.

1. **Read.** The evaluation file and the client file pass their schemas. Each `record` directory holds each scenario.
2. **Set.** For `deepswe`: the fetch (R94) and the draw (R93). For `directory`: the list of its scenarios.
3. **Start.** Make `.dev/evals/<run>/` and write `evaluation.json`.
4. **Scenario by scenario** (R106). The admission of 4c or of 4d runs first. A refused scenario runs no execution, and the runner goes to the next one.
5. **Slot by slot.** For slot 1 to `repetition`, for each arm in the order of the file, for each model in the order of the file: one execution, then its grade, as steps 7 to 10 of the run of one task (4c, 4d). So a stopped evaluation holds about the same count for each variant.
6. **Left out.** A `left_out` grade makes the same slot run again at once, in the next `<n>`. Two `left_out` grades in a row end the evaluation with `error.evaluation.execution.left_out`.
7. **After the last grade of a scenario:** remove its images (R106).
8. **End.** The runner prints the run directory and exits with 0.

- **One execution at a time** (R116). T124, the lock of pi between two containers on one credential directory, has not run, and `homelab` holds one container of 8192 MB at a time (R102). R151 of the plan of 4f changes this: the evaluation file holds `concurrency`, with the default 1, T124 ran in the build of 4a, and the 8192 MB are a limit and no reservation.
- **A signal to the runner** stops its `client run`, which closes the execution with `error.execution.client.stopped`. The runner writes the `left_out` grade and exits with 1. It starts no second execution.

## What is left out (R119, R120, R121)

An execution is left out when neither the model nor the workflow caused its end. Code knows it by a closed list of error codes, a constant of `evals/src/`. The runner reads the text before the first space of the first line of `## Error` of the execution record. A text that is in no list counts, and the runner never fails on it (F160).

| Error code | Why it is left out |
| ---------- | ------------------ |
| `error.agent.provider.failed` | New (R119). The model provider did not answer: an outage that outlasts the retries of pi, a login that ended, a quota that is used up. |
| `error.agent.model.unknown`, `error.agent.thinking.unsupported` (4a), `error.agent.model.unpriced` (4b) | The evaluation file names a model that this agent cannot run. |
| `error.container.engine.unavailable`, `error.container.image.missing`, `error.container.network.unknown` | The engine could not start the container. |
| `error.repository.fetch.failed`, `error.repository.clone.failed` | The work could not start. |
| `error.execution.client.stopped`, `error.execution.client.lock_lost`, `error.execution.heartbeat.lost` | The client stopped or died. |
| `error.worker.execution.unexpected` | An error of the worker that is no `KanthordError`: a defect of our code. |
| `error.grade.reward.missing`, `error.grade.reward.mismatch` | The two errors of the grade of R100. |
| `error.evaluation.execution.abandoned` | New. A directory of an execution holds no closed execution record: a resume found it so, or a `client run` ended so (E118, R133). |
| `error.grade.branch.ambiguous` | The remote of an execution holds more than one branch beside `main` (E79 of 4c, R134). Only the worker publishes there, so it is a defect of our code and no act of the model. |

Counted, and never left out: `error.execution.limit.time`, `error.execution.limit.cost`, `error.agent.prompt.failed`, `error.container.command.killed`, each code of the output file and of the state check, `error.repository.push.failed`, and each other case of R76. Each proposed code is read by the human in the contract commit.

**The new error code of the agent.** `failureOf` of `agent/src/prompt.ts` gives `error.agent.provider.failed` to a last message with the stop reason `error`, unless `isContextOverflow` of pi says that the context is full. `agent/` imports that function from `@earendil-works/pi-ai`, a direct dependency since R131. Every other end keeps `error.agent.prompt.failed`.

**T163** ran the two functions of pi 1.8.0 on eleven messages that the agent wrote in the form of each provider. A full context of Anthropic and of OpenRouter: overflow, so counted. An overload, a rate limit, a server error, a login that ended, a wrong key, a quota, a credit that is used up, a request that the provider refuses for its form, and an unknown text: no overflow, so left out. No message came from a real provider.

**The grade of a left out execution** (R121):

```json
{
	"version": 1,
	"scenario": "eicrud-keyset-pagination-cursor",
	"digest": "sha256:…",
	"task_id": "task_01…",
	"execution_id": "execution_01…",
	"result": "left_out",
	"error": "error.agent.provider.failed"
}
```

- **Each finished execution holds one `grade.json`.** A directory with no `grade.json` has one meaning: not graded yet.
- **In a `left_out` grade, `task_id` and `execution_id` are optional** (R133): there when the directory holds an execution record.
- **A `client run` that ends with no closed execution record** gets the grade of an abandoned directory at once: `left_out` with `error.evaluation.execution.abandoned` (R133). So a set-up that is wrong, for example a `task.md` of a `record` arm whose label no worker selects, stops the evaluation after two tries (R120).
- **An execution whose remote holds more than one branch beside `main`** gets the grade `left_out` with `error.grade.branch.ambiguous`, and its slot runs again (R134). Decided by the agent, level 3: no commit is graded, so no `change.patch` is made, and `change.bundle` holds each of those branches, from the position to its tip. So the defect can be read after the remote is removed (R106).
- **R74 does not change.** When the engine cannot start the verifier, no grade is written, nothing is removed, and the runner ends with `error.grade.verifier.unavailable`. A resume grades the execution again.
- **R106 holds for each result.** After a grade is written, the remote and the repository copy are removed.

## The resume (E118)

`node evals/src/evaluation.ts --resume <run> --client <file>` reads `evaluation.json` of the run directory, and not the evaluation file again.

1. **A scenario whose slots are all counted** is passed by.
2. **Any other scenario is admitted again first.** So R80 holds as ruled: no execution starts in a process that did not admit its scenario, and nothing reads `admission.json` to skip a check.
3. **An admission that now refuses** writes `refused`. The scenario is in no pass rate (R122), also with earlier grades.
4. **For each variant and each slot:** a directory with `grade.json` is done. A directory with a closed execution record and no `grade.json` is graded again (R74, R106). A directory with no closed execution record is abandoned: it gets a `left_out` grade with `error.evaluation.execution.abandoned`, with no `task_id` and no `execution_id` when it holds no execution record at all (R133), and the slot runs in the next directory.
5. **The count of left out executions in a row starts at zero.**

Before step 4 the runner stops what an earlier runner left: it runs `client stop` on each client directory with no `grade.json`, and waits for it. A container of 8192 MB beside a new one does not fit `homelab`. R151 of the plan of 4f corrects that reason: the 8192 MB are a limit and no reservation. The stop stays.

## The name of a task of DeepSWE (R128)

- **The `name` of the task record** is the first 12 characters, in hexadecimal, of SHA-256 of `<constant>:<pinned commit>:<task id>`. The constant is a text of `evals/src/`.
- **The reader refuses a set** in which two tasks get the same name, with `error.deepswe.name.duplicated`.
- **The name is never published.** The closed list of R107 allows the task id and does not hold this name.
- **The task id stays** in the path under `.dev/evals/`, in `grade.json` and in the report.
- **A `record` format** brings a `task.md` with a name of its own. The plan of 4f rules that the writer of F1 puts no task id there (R143): code gives the record the name of this section.
- **The runner writes each task record with `writeRecord`,** and never copies a name into a file as plain text. About 7 of 1,000 names hold digits only, or digits around one `e`, and YAML reads such a text with no quotes as a number (F170 of the plan of 4f).

## The report (E115, R122, R123, R126, R127)

`node evals/src/report.ts <run>` reads `evaluation.json`, each `admission.json`, each `grade.json`, each execution record and each `event.jsonl` of one run directory. It writes `report.json` into that directory, and prints a Markdown text. `--against <run>` reads a second run directory and adds the gains. `--anchor-arm <name>` and `--anchor-model <reference>` name the anchor, in the run or in the `--against` run with `--anchor-run`.

**What counts** (R122). An execution counts when its grade is `passed`, `failed` or `unpublished`. A `left_out` execution does not count. A scenario that its admission refused holds no execution and is in no pass rate. A `left_out` execution with no execution record (R133) is in the count of `left_out` and in its reason, and in no other measure.

**For each variant:**

| Measure | How |
| ------- | --- |
| The pass rate | The `passed` executions divided by the counted ones. |
| The count of each result | `passed`, `failed`, `unpublished`, `left_out`. |
| The reasons | Each `unpublished` and each `left_out` execution by its error code, with no detail (R132). The code of a `left_out` execution is the `error` of its grade. The code of an `unpublished` execution is the text before the first space of the first line of `## Error` of its execution record. An execution with no error, or with a text that does not pass `ErrorCodeText`, is in the count of its result and in no reason (F160). |
| The cost of a pass | The middle value of the cost, the tokens, the turns and the duration of the `passed` executions, from `measurement` (R54) and the two times of the record. |
| The limits | The executions that ended at a limit of time or of cost. |
| The corrections | The executions with a correction, and how many of them passed (R124). `output` and `state` apart. |
| The signals | The executions with a signal (R127). |
| The revision | Each `revision` of its execution records (R39). A variant that holds `-dirty`, `unknown` or two revisions is marked, and nothing is refused (R123). |

**The ratio** (R122). For each variant against the anchor, on the scenarios that both hold, by name and digest: the pass rate of the variant divided by the pass rate of the anchor, its range, and one word for each edge of the band. For the lower edge, 0.8: `inside` when the whole range is at or above it, `outside` when the whole range is below it, `not_decided` when the range crosses it. For the upper edge, 1.2, the same three words: `outside` there is a finding and no failure (R10).

**The gain** (R123). With `--against`, for each variant that both runs hold, and inside one run for each two arms of one model: the difference of the two pass rates on the scenarios that both hold, its range, and one word: `better` when the whole range lies above zero, `worse` when it lies below zero, `not_decided` when it holds zero.

**The range.** A paired bootstrap over the scenarios, decided at level 3: both variants on each draw, 10,000 draws, the middle 95 of 100, and a fixed seed from a small generator of `evals/src/`, because `Math.random` takes no seed. So the same input gives the same report. A draw in which the anchor passes nothing gives no ratio, and with more than 250 such draws the range has no upper end. A draw runs nothing: it reads stored grades only.

**The signal** (R127). The report reads each `tool_execution_start` line of `event.jsonl` through a schema of its own that asks for `args` (F161), writes the arguments as one text, and looks for a closed list of texts of `evals/src/`: `datacurve-ai/deep-swe` and `deepswe.datacurve.ai`. A line that breaks the schema is skipped. The second signal of "Hidden verification", a change of a test file, is not built: by R74 the verifier puts each hidden test file back.

**What the report holds for one scenario** (R126). For a `deepswe` set, one row for each task, with what R107 allows: the task id, the digest of its image, `admitted` or `refused`, the count of each result for each variant, the count of tests that passed, and with `--against` the word `better`, `worse` or `same` by the count of passes, as a pointer and no claim. For a `directory` set: no row and no name of a scenario.

**The check of R107.** `Report` of `evals/src/contract.ts` is a strict schema with the published fields only. The Markdown text is printed from the parsed value only, and `report.json` is that value.

## The commands (E119)

| Command | What it does |
| ------- | ------------ |
| `evals/src/evaluation.ts <file> --client <file>` | Runs an evaluation. |
| `evals/src/evaluation.ts --resume <run> --client <file>` | Resumes one. |
| `evals/src/report.ts <run>` | Reports one evaluation. `--against <run>` compares with a second one. `--anchor-arm`, `--anchor-model` and `--anchor-run` name the anchor. `--against` and `--anchor-run` also take a committed report file (R146). |
| `evals/src/admit.ts`, `evals/src/scenario.ts` | As in 4c and 4d, for an author and for one scenario. The command of a set calls the same functions. |

## The contract changes

Each one is proposed. The human reviews the names and the forms here, and again in the contract commit of the build (`AGENTS.md` rule 4).

`contracts/src/v1/agent.ts`, one error code (R119):

```ts
providerFailed: "error.agent.provider.failed",
```

`evals/src/contract.ts`, added to the schemas of 4c and 4d:

```ts
export const Arm = z.strictObject({
	name: ScenarioName,
	format: z.discriminatedUnion("kind", [
		z.strictObject({ kind: z.literal("source") }),
		z.strictObject({ kind: z.literal("record"), path: AbsolutePath }),
	]),
	workflow: z.enum(WorkerKind),
});

export const Evaluation = z
	.strictObject({
		version: z.literal(1),
		set: z.discriminatedUnion("kind", [
			z.strictObject({
				kind: z.literal("deepswe"),
				size: z.int().min(1),
				commit: CommitId.optional(),
			}),
			z.strictObject({ kind: z.literal("directory"), path: AbsolutePath }),
		]),
		arm: z.array(Arm).min(1),
		model: z.array(ModelReference).min(1),
		repetition: z.int().min(1),
	})
	.refine(hasNoSharedArm, { message: "duplicated_arm" })
	.refine(hasNoReservedArm, { message: "reserved_arm" })
	.refine(hasNoSharedModelDirectory, { message: "duplicated_model" })
	.refine(hasShortModelDirectory, { message: "model_too_long" });
```

`Grade` of 4c, four changes (R121, R133):

```ts
task_id: idOf("task").optional(),
execution_id: idOf("execution").optional(),
result: z.literal(["passed", "failed", "unpublished", "left_out"]),
error: ErrorCodeText.optional(),
```

- **`error`** is required with `left_out`, and refused with any other result.
- **`task_id` and `execution_id`** are optional with `left_out`, and required with any other result (R133). Both are there or neither: an execution record holds both. `commit`, the two maps and the two times stay as in 4c: there only after a run of the verifier.
- **`ErrorCodeText` is new: one text in the form of an error code,** `error.` and then parts of lower case letters, digits and `_`, with `.` between them, at most 100 characters, checked part by part with no regular expression (plan ruling 45). It is a form and no list, so a grade of an earlier day still passes after the closed list of R119 changes. `Grade` and the map `reason` of the report take no other text, so the report publishes a code and never a word of a detail (R132, F160). Added in the review of pull request #187.

`Report`, the published fields only:

```ts
export const Edge = z.literal(["inside", "outside", "not_decided"]);

export const Report = z.strictObject({
	version: z.literal(1),
	run: RunName,
	against: RunName.optional(),
	set: z.strictObject({
		kind: z.literal(["deepswe", "directory"]),
		commit: CommitId.optional(),
		scenario: z.int().min(0),
		admitted: z.int().min(0),
	}),
	variant: z.array(VariantReport),
	ratio: z.array(RatioReport),
	gain: z.array(GainReport),
	scenario: z.array(ScenarioReport).optional(),
});
```

- **`VariantReport`** holds `arm`, `model`, `revision`, a list, `marked`, the four counts, `pass_rate`, the map `reason` from an error code to a count, the middle values, `limit`, `correction` and `signal`.
- **`RunName`** is new: the name of a run directory, the time of its start in the form of R114.
- **`RatioReport`** holds the variant, the anchor, the count of shared scenarios, `ratio`, `low`, `high`, `lower_edge` and `upper_edge`. `ratio`, `low` and `high` are absent when the anchor passes nothing. `high` alone is absent when the range has no upper end ("The range").
- **`GainReport`** holds the two variants, the count of shared scenarios, `gain`, `low`, `high`, and `word`: `better`, `worse` or `not_decided`.
- **`ScenarioReport`** is there for a `deepswe` set only, with the fields of "What the report holds for one scenario".
- **`revision` is a list:** `checks/singular-name.ts` asks for a singular key (plan ruling 32).

New error codes, proposed:

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.agent.provider.failed` | The last message of a session has the stop reason `error`, and its context is not full (R119). In `contracts/`. | `reason`, `message`, as `error.agent.prompt.failed` |
| `error.evaluation.file.invalid` | The evaluation file breaks its schema. | the path of the key, and the reason |
| `error.evaluation.set.empty` | A `directory` set holds no scenario. | `path` |
| `error.evaluation.format.missing` | A `record` directory holds no `task.md` for a scenario of the set (R112). | `arm`, `scenario` |
| `error.evaluation.execution.left_out` | Two executions in a row are left out (R120). | `error`, the last error code |
| `error.evaluation.execution.abandoned` | A directory of an execution holds no closed execution record: a resume found it so, or a `client run` ended so (E118, R133). The `error` of a `left_out` grade. | none |
| `error.evaluation.run.unknown` | The run directory of `--resume`, of `report.ts` or of `--against` holds no `evaluation.json`. | `path` |
| `error.deepswe.name.duplicated` | Two tasks of a set get the same name (R128). | `name` |
| `error.report.anchor.unknown` | The anchor is no variant of the run that names it. | `arm`, `model` |

## Ruled after the walk (R131, R132)

Two items came up after the walk, while this plan was written. The human ruled both on 2026-12-16, as recommended.

1. **R131: `@earendil-works/pi-ai` is a direct dependency of `agent/`,** at 1.8.0, the version that `@earendil-works/pi-coding-agent` 1.8.0 already brings. R119 lets `failureOf` ask `isContextOverflow` of pi, and `agent/` could not import that function: `pi-ai` exports it, and the index of `pi-coding-agent` does not (T163). The built-in that was considered: none, the function holds the message patterns of each provider. The gap: without it a full context that compaction could not repair gets the provider code and is left out. The cost: one more line in `agent/package.json` and one importer in `pnpm-lock.yaml`, no new package, and a second place that names the version of pi, which a change of the version of pi must move too. Refused: the session entry follows the event `compaction_end` of pi with the reason `overflow` and imports nothing, which rests on the order of two events that no trial has run. Level 2: a dependency. Two-way.
2. **R132: the closed list of R107 gains "the error code of an execution, with its count".** The report gives each variant its `unpublished` and its `left_out` executions by error code. An error code is a name of KanthorD and no text of DeepSWE, but the list of R107 is closed and did not hold it. In the walk the agent said that R107 already rules what the report publishes, and that was wrong for this one field. Without the field the report shows how many executions the workflow held back, and not why, which R115 reads in place of W0. Only the code is published, and never its detail: a detail can hold a text of a command or of a provider. One-way: a publication.

## Ruled after the review (R133, R134)

Two questions came up in the review of pull request #187, on 2026-12-17. The human ruled both on 2026-12-17, as recommended. They were E129 and E130.

1. **R133: a `left_out` grade for a directory that holds no execution.** `Grade` of 4c asks for `task_id` and `execution_id`. A directory `<n>/` can hold no execution record: a runner that was killed before `client run` opened an execution, and a `client run` that ends before it opens one, for example when no worker of `client.json` selects the label of a `task.md` of a `record` arm. Ruled: in a `left_out` grade, `task_id` and `execution_id` are optional, there when the directory holds an execution record, and a `client run` that ends with no closed execution record gets the grade of an abandoned directory, `left_out` with `error.evaluation.execution.abandoned`, so the stop after two in a row (R120) catches a set-up that is wrong. Refused: such a directory gets no grade, and the runner ends the evaluation at once with an error code of its own. One-way: a stored data format (R121). Level 2.
2. **R134: an execution whose remote holds more than one branch beside `main`.** E79 of 4c made it an error of the grade, `error.grade.branch.ambiguous`, and wrote no grade. In a set, the resume grades that directory again (E118) and meets the same error each time, so the evaluation never ends. Only the worker publishes to the remote of an execution (R76), so the case is no act of the model. Ruled: the runner writes the grade `left_out` with that error, as for the two errors of R100 (R121), the slot runs again (R120), and the closed list of "What is left out" gains the code. Refused: the evaluation stops, and a person removes the directory by hand. Known limit: such a defect of our worker lowers no pass rate, and shows as a count in the report (R132) and in check 2 of the gate of the baseline (R153). One-way: the meaning of the pass rate (R119).

## What the plan of 4f adds

The plan of 4f, `4f-baseline.md`, was ruled on 2026-12-17, before this layer is built. Six of its rulings change what this layer builds, and this section records each one (R141). Where a sentence above says another thing, this section holds. The human reads each name again in the contract commit of the build.

**The evaluation file** (R150, R151):

```ts
cost_limit_usd: z.number().positive().default(999),
concurrency: z.int().min(1).default(1),
```

- **`cost_limit_usd`** is the limit of money of the evaluation, in USD. A file that names none gets 999, and the stored copy always holds the key. So no evaluation runs with no limit.
- **`concurrency`** is the count of executions that run at once, with the default 1. The stored copy always holds it.
- **The stored copy** also holds, for each `record` arm, `format.digest`: a map from the name of a scenario to the SHA-256 of the bytes of its `task.md`, as the runner read it (R147). An evaluation file names none.

**The run** (R150, R151):

- **Before each start,** the runner sums `measurement.llm.cost` of each execution record of the run, counted or left out. At `cost_limit_usd` it starts no execution, waits for the running ones, and ends with `error.evaluation.limit.cost`. It cuts no execution, so it changes no grade.
- **The runner stays task by task** (R106), and runs up to `concurrency` executions of the current task at once, each with its grade. It refuses no number for the memory of the machine.
- **The slots of one task start in the order of step 5,** and a slot that is left out runs again as before (R120). The count of left out executions in a row follows the order of their ends. After two in a row the runner starts no execution, waits for the running ones, and ends.
- **A signal to the runner** stops each running `client run`.

**The resume** (R147, R149, R150, R151):

- **`--size <n>`** grows a `deepswe` set: the runner writes the new size into `evaluation.json`, and takes the tasks from the old size to the new one, for each variant. A size below the stored one ends with `error.evaluation.size.smaller`.
- **`--cost-limit <usd>`** and **`--concurrency <n>`** change the two keys of the stored copy.
- **A record that changed is refused:** before step 4, the runner compares each `task.md` of a `record` arm with the digest of the stored copy, and ends with `error.evaluation.format.changed`. A record of a new task of a grown set gets its digest then.

**The report** (R146, R147, R150, R152):

- **`--against` and `--anchor-run` take a run directory or a report file.** From a report file the command reads, for each scenario and each variant, the count of each result and the two digests below. A report file with no row of a scenario, as the one of a `directory` set (R126), ends with `error.report.scenario.missing`.
- **`ScenarioReport`** gains `digest`, the digest of the scenario, and `record`, a map from the name of a `record` arm to the digest of its record. Both are names: R146 adds the first to the closed list of R107, and R147 the second.
- **Two variants compare on a scenario** only when the digest of the scenario is the same on both sides, and for a `record` arm the digest of the record too (R122, R147).
- **`VariantReport`** gains `cost`, the sum of the cost of each of its executions, counted or left out, and `pass_rate_low` and `pass_rate_high`, the range of its pass rate by the draws of "The range". Both ends are absent when the variant holds no counted execution.

**The tests** gain these cases:

| # | Case | Asserts |
| - | ---- | ------- |
| 11 | `e2e/evals-evaluation.test.ts`, edge case: the limit of money stops an evaluation between two executions | The fake reports a usage with a known cost. With a `cost_limit_usd` below the cost of two executions, `evaluation.ts` exits with 1 and `error.evaluation.limit.cost` after the second grade, with no `left_out` grade. `--resume` with `--cost-limit` finishes it. A file with no key stores 999 (R150). |
| 12 | Edge case: several executions of one task at once | With a `concurrency` of 2 and a fake that holds its answer, two containers of one scenario run at the same time and never three, and no container of the next scenario starts before the last grade of the first. Each execution has its directory and its grade, as in test 1 (R151). |
| 13 | Edge case: a set that grows, and a record that changed | In one test, on a `deepswe` set that the test makes: `--resume` with a larger `--size` runs the new tasks only, and `evaluation.json` holds the new size and the digest of each new record; a smaller size ends with `error.evaluation.size.smaller`; one changed byte of a `task.md` of a `record` arm ends a resume with `error.evaluation.format.changed` (R147, R149). |
| 14 | `e2e/evals-report.test.ts`, edge case: a report file as an input | In one test: `--against` with the `report.json` of a second run gives the same gain as `--against` with its run directory; a task whose record has another digest on one side is in no gain; a report file of a `directory` set ends with `error.report.scenario.missing`; the cost of a variant is the sum of its executions, a left out one included; the range of a pass rate holds the pass rate (R146, R147, R150, R152). |

**The error codes** `error.evaluation.limit.cost`, `error.evaluation.size.smaller`, `error.evaluation.format.changed` and `error.report.scenario.missing` are in the table of the plan of 4f.

**Known limits:** the runner can pass the limit of money by `concurrency` executions; an execution with no closed record adds no cost to the sum; under a shortfall of memory a verifier looks like a wrong change (T156 of 4d), and more than one execution at once makes it more likely.

## What reaches outside 4e

| Ruling | What | Where it is built |
| ------ | ---- | ----------------- |
| R117, R118 | The retry and the compaction of pi are on, with the defaults of pi and no option. `endOnFailure` ends an agent run only after pi gave up. | A slice of its own in `agent/`, before the real run of layer 4a. Its E2E cases first: the fake fails once with an overload and then answers; the fake fails four times; the fake reports a usage near the context of its model, and the next request asks for a summary. |
| R118, R124 | The measurement and the limit of cost add the `usage` of each `compaction` entry. The measurement gains the group `correction`, with `output` and `state`. | The build of layer 4b. The plan of 4b holds both. |
| R125 | `correction` replaces `send-back` in `docs/vocabulary.md` and in the code. | A slice of its own, a rename with no change of behaviour. |
| R130 | The plan of the own set. | It starts when layer 4c is built. |

## What the DbC run showed

The `dbc` skill ran on what this layer builds on and what exists today: `Execution` with the error that the runner of R119 reads; `ToolExecutionStartLine` with the arguments that the scan of R127 reads; `ClientConfig` with the worker kinds of R115; and `ModelReference` as the source of a directory name (R114). Run on `main` at `658f473`, on 2026-12-16, on macOS. Probes: `.dev/dbc/slice-4e/probe.ts`. Report: `.dev/dbc/slice-4e/report.md`. Probes: 25. Held: 17. Broken: 8. Invalid: 0. Clauses: 7.

| # | Finding | Severity | Door of the fix | Where it is settled |
| - | ------- | -------- | --------------- | ------------------- |
| F160 | An execution takes any text as its error: a sentence with no code, a code on its second line, 100,000 characters. | gap | two-way | "What is left out": the runner reads the text before the first space, and a text in no list counts |
| F161 | The schema of a tool start line promises no arguments: a line with none, and a line with `null`, are accepted. | known gap | two-way | "The report": a schema of `evals/` asks for `args`, and a line that breaks it is skipped |
| F162 | A model reference of 310 characters and one with a line break are accepted. | known gap | two-way | "The evaluation file": a directory name of at most 200 characters. R45 refuses the line break in the build of 4a |

What held: an execution that holds an error has ended; a tool start line keeps the arguments of a `bash` call and of a `codemode` call whose script holds the command, and takes no arguments from the key `__proto__`; `client.json` refuses the worker kinds `plain`, `agent` and `Coder`; a model reference with no provider, with no id, and the text `..` are refused, so a directory name is never empty, `.` or `..`.

Not probed: the runner, the resume, the grade `left_out` and the report, which do not exist yet, and `failureOf`, which `agent/` does not export. The ways `rewrite`, `order`, `moment`, `example`, `machine` and `unlisted` have no probe for that reason. One round ran. T163 and T164 ran what a probe could not reach, and the tests of the build cover the rest.

## Tests, written first

Tests 1 to 5 are E2E tests in a new file, `e2e/evals-evaluation.test.ts`, with the fake model provider and real Git. Tests 6 to 9 are E2E tests in a new file, `e2e/evals-report.test.ts`: they run `report.ts` on a run directory that the test wrote by hand, with no container. Test 10 is a case of `e2e/agent.test.ts`. The fixture of tests 1 to 5 is two scenarios in the form of R73, on the small repository of the E2E test of 4c.

| # | Case | Asserts |
| - | ---- | ------- |
| 1 | The happy case: one evaluation of a `directory` set with two scenarios, two arms, `source` and a `record` directory that the test wrote, two models and a repetition of 2 | `evaluation.ts` exits with 0. `evaluation.json` is there. Each scenario has one `admission.json`. Each of the 16 executions has its directory by R114 and one `grade.json`. An execution of the `record` arm got the requirement of its `task.md` in its prompt, the same for both models. The engine holds no image of a scenario at the end (R106). |
| 2 | Edge case: an execution that is left out runs again | The fake fails one execution with an overload that outlasts the retries of pi. Its directory `1/` holds `grade.json` with `left_out` and `error.agent.provider.failed`. The slot ran again in `2/`, and the evaluation ended with 0 (R119 to R121). |
| 3 | Edge case: two left out executions in a row stop the evaluation, and a resume finishes it | The fake fails each request. `evaluation.ts` exits with 1 and `error.evaluation.execution.left_out`, with two `left_out` grades and no third execution. Then the fake answers, and `--resume` admits the scenario again, runs each open slot, and exits with 0. The same stop comes with a `record` arm whose `task.md` holds a label that no worker selects: two directories with no execution record, each with a `left_out` grade that names `error.evaluation.execution.abandoned` and holds no `task_id` and no `execution_id` (R120, R133, E118). |
| 4 | Edge case: a resume meets each kind of directory | In one test, on a run directory that a stopped evaluation left: a directory with a closed execution record and no `grade.json` is graded and gets no second execution, and one whose error is a sentence that names no code gets the grade `unpublished` and is not left out (F160); a directory with no closed record gets `left_out` with `error.evaluation.execution.abandoned`; a directory whose remote holds two branches beside `main` gets `left_out` with `error.grade.branch.ambiguous`, and its slot runs again (R134); a scenario whose slots are all counted is not admitted again; a scenario whose admission now refuses gets `refused` and no execution (E118). |
| 5 | Edge case: an evaluation that is refused before its first execution | In one test: an unknown key, two arms with one name, an arm with the name `position`, two models with one directory name, a model of 300 characters, a repetition of 0, a `directory` set with no scenario, and a `record` directory that misses one scenario. Each one exits with 1 and its error code, and makes no run directory (R113, R114, F162). |
| 6 | The happy case of the report: a run directory with known grades | `report.ts` exits with 0, and `report.json` passes `Report`. The pass rate of each variant, the count of each result, the reasons, the middle values of the `passed` executions and the count of the limits are the numbers of the directory. A `left_out` execution and a refused scenario are in no pass rate. A `left_out` grade with no `task_id`, no `execution_id` and no execution record is in the count of `left_out` and in its reason. Two runs of the command give the same file (R122, R133). |
| 7 | Edge case: the ratio, the gain and their words | In one test: a variant that equals the anchor on each scenario has the ratio 1 and a range of one point; a variant that passes each execution where the anchor passes half has a range above 1.2, `outside` the upper edge; an anchor that passes nothing gives no ratio; with `--against`, the same grades on both sides give the gain 0 and `not_decided`, and a second run that passes each execution gives `better`; a scenario that only one side holds is in no ratio and in no gain; an anchor that is no variant ends with `error.report.anchor.unknown` (R122, R123). |
| 8 | Edge case: nothing of a private set is printed | For a `directory` set, `report.json` holds no row of a scenario, and neither the file nor the text holds the name of a scenario of the fixture. For a `deepswe` set that the test makes, the row of a task holds its task id and no name of R128 (R126, R128). |
| 9 | Edge case: the counts that a person looks at | In one test: an event file with a `bash` call and a `codemode` call that name the repository of DeepSWE gives two executions with a signal; a line with no arguments gives none and no error; an execution record with `-dirty` marks its variant; an execution record with the group `correction` gives an execution with a correction, `output` and `state` apart, and the count of those that passed; an `unpublished` execution whose error names no code is in the count of `unpublished` and in no reason, and neither the file nor the text holds a word of that error (R124, R127, R132, F160, F161). |
| 10 | `e2e/agent.test.ts`, edge case: the error code of a provider failure | In one test: the fake answers each request with an overload, and `agent run` ends with `error.agent.provider.failed`; the fake answers with the message of a full context, and `agent run` ends with `error.agent.prompt.failed` (R119). |

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/agent.ts` | One error code, `error.agent.provider.failed` (R119). |
| `agent/package.json`, `pnpm-lock.yaml` | `@earendil-works/pi-ai` at 1.8.0, with no new package (R131). |
| `evals/src/contract.ts` | `Arm`, `Evaluation`, `Report` and its parts, the fourth result, the key `error` and the two optional ids of `Grade` (R121, R133), and the error codes. With what the plan of 4f adds: the keys `cost_limit_usd` and `concurrency`, the digest of a record, and the new fields of `Report`. |
| `docs/vocabulary.md` | The terms of this plan, and `grade` with four results (R121). The rename of R125 is a slice of its own. |
| `.agents/plans/kanthord.md` | The row of slice 4, and the own set (R130). The pull request of this plan. |
| `.agents/plans/kanthord/4-evaluation.md` | R111 to R132, and each sentence that they change. The pull request of this plan. R133 and R134, and each sentence that they change: pull request #193. The build changes the status of 4e. |
| `.agents/plans/kanthord/2-agent.md`, `4a-real-resources.md`, `4b-measurement.md`, `4c-scenario-and-hidden-verification.md`, `4d-the-deepswe-subset.md` | Each sentence that R114, R115, R117, R118, R121, R124, R127 and R128 change. The pull request of this plan. Each sentence of the plan of 4c that R133 and R134 change: pull request #193. |

`agent/src/prompt.ts` and everything else of `evals/src/` are level 3. `checks/e2e-first.json` gains no entry: each test is an E2E test.

## Trials

The scripts and their output are in `.dev/trial-slice-4e/`.

| # | Trial | Result |
| - | ----- | ------ |
| T160 | **Ran on 2026-12-16** (`t160-interval.ts`, `t160-paired.ts`). A simulation, and no measurement: 300 made-up evaluations for each size, an anchor that passes 60%, scenarios that differ widely in difficulty, and a model whose chance on each scenario is the chance of the anchor times its true ratio. | With three executions, the middle range of a ratio is 0.52 wide at 20 scenarios, 0.36 at 40, 0.25 at 80 and 0.22 at 113. A true ratio of 0.95 is decided against 0.8 in 26 of 100 evaluations at 20 scenarios, and in 86 of 100 at 113. With separate draws for each variant the range is 0.86 wide at 20 scenarios, against 0.53 with both variants on each draw. With nine executions it is 0.30 wide at 20 scenarios, in this model where both variants find the same scenarios hard. |
| T161 | **Ran on 2026-12-16** (`t161-cards.ts`). One example of 20 scenarios, with 36 and 34 passes of 60. | The ratio is 0.94. Of 10,000 draws, the middle 95 of 100 run from 0.68 to 1.26, and 1,390 give a ratio below 0.8. |
| T162 | **Ran on 2026-12-16** (`t162-difference.ts`). The same 20 scenarios before and after a change. | 4 passes more of 60 give a range of 0 to 9 passes: not decided. 10 more give 6 to 14: better. |
| T163 | **Ran on 2026-12-16** (`t163-pi-classify.ts`). `isContextOverflow` and `isRetryableAssistantError` of pi-ai 1.8.0, on eleven messages that the agent wrote. | See "What is left out". The trial imported both functions from the entry `compat` of `@earendil-works/pi-ai`. Read and run in the review of pull request #187: the index of `@earendil-works/pi-ai` exports both too, `compat` is a temporary entry that pi will delete, and the index of `pi-coding-agent` exports neither. So `agent/` imports from the index of `pi-ai`, and can import from neither entry today. |
| T164 | **Ran on 2026-12-16** (`t164-model-directory.ts`). The map of R114 on each model of pi 1.8.0 with each of the seven levels. | 11,662 references of 43 providers give 11,662 names. None starts with `.` or `-`. The longest has 85 characters. 1,295 references hold a character other than `/` and `:` that becomes `-`. |

## Steps

Of the planning, before any code:

1. The human rules each decision. Done on 2026-12-16, in a walk of one decision at a time. The record of the walk is `.dev/plan-slice-4e/ruling.md`.
2. Open the issue and the branch `docs/#186-plan-layer-4e` in a worktree under `.dev/`. Done.
3. Run the DbC check and T160 to T164. Done on 2026-12-16, on the Mac.
4. Record each ruling in `4-evaluation.md`, with each sentence of an earlier ruling that it changes. Done for R111 to R132, and for R133 and R134 in pull request #193.
5. Open the pull request of the plan.

Of the build, in its own issue, after layer 4d is built (rule 9, R111). It is cut into two pull requests, each with one verifiable result (rule 6, R129):

0. Read this plan against `main` again. A change of 4a to 4d that breaks a ruling of this plan goes back to the human. The human ruled the two questions of the review on 2026-12-17, as R133 and R134.
1. The first pull request, the runner: tests 1 to 5 and 10, the contract commit of `contracts/`, the dependency of R131, the contract commit of `evals/src/contract.ts` with `Arm`, `Evaluation` and `Grade`, `failureOf`, the name of R128, and `evals/src/evaluation.ts`.
2. The second pull request, the report: tests 6 to 9, the contract commit with `Report`, and `evals/src/report.ts`.
3. The gate on the Mac and in GitHub Actions. The first pull request reports what test 1 adds to the gate.
4. The real evaluation of R129, on `homelab`: one task of DeepSWE, the arm F0 with W1, `anthropic/claude-sonnet-5-5:high`, a repetition of 1. The second pull request reports it. The human set up the login directory on `homelab` on 2026-12-17, and the agent read it: `auth.json` is a regular file with a login of the kind `oauth`, a request from the host worked, and the mount rule of the code of layer 3g accepts the directory read-write at `/credential`. It holds other entries, which R35 warns of and does not refuse. Not tried: a request and a renewal through the mount (T123 of the plan of 4a).

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved each level 2 change of "Changes to level 1 and level 2 files".
- The second pull request reports the real evaluation of R129 with what R107 allows: the task id, the grade, the measurement, the duration and the cost.
- Both pull requests are merged.

## What the build changed

Step 0 read this plan against `main` at `d29c364` on 2026-12-18: no change of layers 4a to 4d breaks a ruling. `@earendil-works/pi-coding-agent` is still 1.8.0. Each point is two-way, at level 3 or 4, and inside the rulings.

- **The runner is cut into two pull requests.** The first holds the run: tests 1, 2, 5, 10 and 12, the first half of test 3, and the first half of test 11. The second holds the resume: the second halves of tests 3 and 11, and tests 4 and 13. The report stays a pull request of its own. Each one is one verifiable result (rule 6).
- **Test 10 is two cases of `e2e/agent-retry-compaction.test.ts`,** which held the overload after the retries of pi and the full context already. Four other cases, in `agent.test.ts`, `agent-output.test.ts` and `agent-message.test.ts`, answered a request with a bare `400` of the fake and asked for `error.agent.prompt.failed`. By R119 and T163 such an answer is a refusal of the provider, so they now ask for `error.agent.provider.failed`.
- **Test 12 runs three arms of the format `record`,** each with a key in its requirement, and one model. The fake chooses its script by the first user text of a request, which is the same for two models of one task.
- **The name of a run** is the time of its start in UTC, `20261218T001127Z`. `evaluation.ts` takes `--directory`, with `.dev/evals` as the default, and `--root` and `--image-file` for a `deepswe` set.
- **A signal to the runner** aborts each running `client run`, whose execution closes with `error.execution.client.stopped` and gets its `left_out` grade. The runner then ends with `error.evaluation.execution.left_out` and that code.
- **The limit of money** sums `measurement.llm.cost` of each execution record of the run before each start.
- **`scenario.ts` writes the grade `left_out` too,** for the two errors of R100 and for `error.grade.branch.ambiguous` (R121, R134). The test of 4d that asked for no grade now asks for that grade and for the clean-up of R106. A `left_out` grade of an execution that published a branch keeps `change.bundle`.
- **The resume, the second pull request.** `--size`, `--cost-limit` and `--concurrency` come with `--resume` only, and with no `--resume` they end as a usage error. `--directory` comes with no `--resume` only, because a resume writes into the run it names, and with `--resume` it ends as a usage error. `--size` on a `directory` set ends with `error.evaluation.file.invalid` and the path `set.size`, because the stored copy is parsed again with the new values. The detail of `error.evaluation.size.smaller` is the `size` that was asked for. A resume grades each directory that an earlier runner left in the order of the variants and of their numbers, and those grades count in the left out executions in a row, from zero. A scenario counts as done when each variant holds `repetition` grades that are not `left_out`.
- **Test 4 makes its stopped run with R74:** four executions of one scenario wait at a hold, the test removes the verifier image, and the runner ends with `error.grade.verifier.unavailable` and four directories with no grade. Then the test changes three of them: it removes the task records of one, adds a branch to the remote of one, and in one removes the branch and writes a sentence as the error.
- **Tests 4 and 13 live in `e2e/evals-evaluation.test.ts`,** which now holds 927 lines of its limit of 1,000.
- **The report, the third pull request.** `Report` lives in `evals/src/report-contract.ts`, because `evals/src/contract.ts` is near its limit of 500 lines. It holds the fields of this plan, of R146, R147, R150 and R152, and of R167, which the human asked for in a comment on #203. One error code is new: `error.report.file.invalid`, with `path`, for an input of `--against` or `--anchor-run` that is a file and does not pass `Report`. A path that does not exist ends with `error.evaluation.run.unknown`.
- **What a report counts,** decided at level 3:
  - A scenario that its admission refused is in no number of a variant, its cost included. Its row of a `deepswe` set says `refused`, with counts of 0.
  - The cost of a variant sums each execution of its admitted scenarios, counted or left out (R150).
  - The middle `token` is the sum of the four counts of `measurement.llm`.
  - A correction counts over the counted executions, `output` and `state` apart.
  - Every number is rounded to 6 digits, so the same input gives the same file.
- **The comparisons,** decided at level 3:
  - A ratio row is there for each variant but the anchor itself. A gain row is there for each two arms of one model in the order of the file, and with `--against` for each variant that both sides hold. An agreement row is there for each two variants with cells, and with `--against` for each variant of the other side with cells against each one of the run.
  - A row with no shared scenario is left out.
  - Two variants of one arm compare on a task only when the digest of its record is the same on both sides (R147). Two different arms compare by the digest of the scenario only.
  - The word of a task row is there only with `--against`, when the other side holds the same variant on that task.
- **The cells before R165 and R166:** a verification passed when each verification evidence of the last round exits with 0. A failed verification has no hidden result yet, so it counts as `unverified`, and `strict` and `missed` stay at 0. A verification that passed with an `unpublished` grade also counts as `unverified`. The majority cell of a task is the cell of more than half of its counted executions. R165 and R166 replace these two rules.
- **Left to 4f:** the name of a format revision, the writer model and the cost of the writing (R147). The writer of 4f stores them, and the report of 4e holds the digest of each record only.
- **The real evaluation of R129 ran on `homelab` on 2026-12-18,** at `67363b6`: the task `effect-sse-httpapi-streaming`, the first of the draw, the arm F0 with W1, `anthropic/claude-sonnet-5-5:high`, a repetition of 1. The admission admitted it. Slot 1 was left out with `error.agent.provider.failed`, after the provider timed out a request, at 26 turns, 345 seconds and 0.63 USD. Its slot ran again in `2/`: no error, 43 turns, 630 seconds and 1.00 USD, and the grade `failed`, with 46 of 47 tests of `fail_to_pass` and 70 of 70 of `pass_to_pass` passed. The evaluation cost 1.63 USD, ended with 0, and left no image of the task. `report.ts` read the run directory and wrote its report.

## Known limits

- **An evaluation is long.** 20 tasks, two arms, two models and three executions are 240 executions, one at a time (R116), each up to 3600 seconds (R27). R151 of the plan of 4f adds `concurrency`, with the default 1. No real duration exists yet.
- **At about 20 scenarios most ratios read "not decided"** (T160, a simulation). The plan of 4f rules the size, and the baseline measures the real range when it runs the same evaluation twice.
- **An evaluation that nobody watches stops** at the first outage that outlasts the retries of pi and one more try (R120). The machine then waits for a person.
- **A second draw replaces a left out execution** (R120). A long execution meets an outage more often than a short one, so the counted ones can lean to the short ones. The gate of 2 of 100 of the baseline bounds it.
- **An unknown failure with the stop reason `error` is taken as a provider failure** (R119, T163): for example a request that the provider refuses for its form.
- **A defect of our worker that pushes two branches lowers no pass rate** (R134). It shows as a count in the report, and in check 2 of the gate of the baseline (R153).
- **The stored code of a `left_out` grade is the judgment of the day** (R121). A later change of the closed list moves no old grade.
- **No W0** (R115). No verifier runs on work that the coder held back, so the loss of the workflow is an upper bound, and the cost of its longer prompt shows in no record.
- **A task format is a directory of task records** (R112). A format that also changes the prompt of the worker does not fit.
- **A signal is a hint and no proof** (R127). An agent that finds the solution by another address leaves none.
- **A person can compute the name of R128** from a task id, because the code is public. A new pin changes each name (R94).
- **The path names the variant** (R114). A renamed directory moves an execution to another variant, and no check sees it.
- **A public set from a directory gets no scenario name in its report** (R126), until a later ruling allows it.
- **A runner that was killed can leave a container** (E118). The resume stops what it finds, and a container that no client directory names stays.
- **The range knows nothing of scenarios that never ran** (R122).
- **Not verified:** how `endOnFailure` meets the events `auto_retry_start` and `auto_retry_end` of pi (R117); that the `usage` of a `compaction` entry reaches the event lines (R118); a real error of a model provider (R119, T163); whether an image of DeepSWE itself holds its task id (R128). The slice of R117, the build of 4b and the real evaluation of R129 settle them.
