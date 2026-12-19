# Slice 4f: baseline

Status: planned, in issue #190. Ruled by the human on 2026-12-17, in a walk of one decision at a time, as R141 to R156: E136 as R141, E137 as R142, E138 as R143, E139 as R144, E140 as R145, E149 as R146, E141 as R147, E142 as R148, E143 as R149, E144 as R150, E145 as R151, E146 as R152, E147 as R153, E148 as R154, E151 as R155 and E150 as R156. One item came up after the walk, from the trials T170 and T171, and the human ruled it on 2026-12-17, as R157: see "Ruled after the walk". No decision of the walk is open. The plan of 4g (issue #205) changes this plan before its build: R164 changes the verification of a record, and R165 adds a slice before step 1. See "What the plan of 4g adds". In its build, issue #218, after layer 4e is built (R141): pull request 1, the writer, is open. See "What the build changed". Read against `main` at `117af9d`: layer 4a is built, and layers 4b to 4e are planned and not built. The session uses the ranges E136 to E155, T170 to T179, R141 to R160 and F170 to F179.

`4-evaluation.md` holds the rulings of slice 4 that this plan names: R1 to R132, R141 to R157 of this plan, and R158, R159 and R174 of its build. A ruling of slice 3 is named as "R70 of slice 3".

## Result

The first real evaluations run: four evaluations of the DeepSWE subset, with Opus and with Sonnet, on the two arms F0 and F1. One command writes the task records of F1. One command says whether the calibration is low, and one command decides the gate of the baseline. The report file of each evaluation is committed, so each later evaluation compares with it on any machine.

The merge of the pull request that holds the four report files and a gate that passed is Milestone 1 (R154, R156).

## Why

- Each number of slice 4 so far comes from a fake model provider, from one small task, or from the table of DeepSWE. No tuning round of 4g can start before real numbers exist: a pass rate of the anchor, and how much a result moves when nothing changed.
- The earlier plans left four things to this plan: the size of the subset (R93), the writer of F1 (R112), more than one execution at a time (R116), and the real range of a gain (R122, R123).
- Layer 4e is not built. A change of its evaluation file or of its report costs one edit of a plan today, and a change of code later (R141).

## Scope

In:

- The writer of F1, and revision 1 of F1 (R143, R144, R145, R147).
- Step 1: one task with each model, and the stop after it (R141, R149).
- The four evaluations of the baseline, A to D (R148).
- The calibration and its command (R152, R157).
- The gate of the baseline and its command (R153).
- The committed report files (R146).
- In the plan of 4e, before its build: the limit of money, the count of executions at once, the growth of a set, the digest of a record, a report file as an input, and the range of a pass rate (R146, R147, R149, R150, R151, R152).

Out:

- A cause for each failed execution, and any change that answers it. Layer 4g. The one exception is a calibration that is low (R152).
- DeepSeek V4 Flash, Luna, Fable and Astra (R7, R23).
- A limit of cost for one execution (R28), and a limit of time above 3600 seconds (R27).
- The arm W0 (R115).
- The own set, and the band (R130, R154).
- The writer for a scenario in the directory form of R73. It is added when the own set needs it (R154).

## Read from the code on 2026-12-17

At `117af9d`.

- **Layer 4a is built.** `evals/` holds one file, `evals/src/hello.ts`. Its real run cost 0.014315 USD for 2 turns with `anthropic/claude-sonnet-5-5:high` (the plan of 4a, "What the build changed").
- **`agent run` takes these options:** `--name`, `--mount`, `--env`, `--network`, `--model`, `--base-url`, `--directory`, `--session`, `--message` and `--credential`, and one prompt (`agent/src/input.ts`). It has no option for the memory or the CPUs of its container. `KANTHORD_AGENT_IMAGE` names its image.
- **The prompt of the coder worker gives the agent the name, the requirement, the criterion and each command of the verification** (`promptOf` of `client/src/worker/prompt.ts`).
- **The worker runs a command of the verification through `sh -c` in the container of the agent** (`#verify` of `client/src/worker/pass.ts`, `agent/src/platform.ts`).
- **The front matter of a record is YAML.** `writeRecord` of `contracts/src/v1/record.ts` puts a text in quotes when YAML would read it as another thing (the DbC run).
- **The retry and the compaction of pi are still off** (`agent/src/prompt.ts`). The slice of R117 and R118 is not built.
- **The prices of pi-ai 1.8.0,** in USD for a million tokens: `claude-opus-5-5` input 4, output 20, cache read 0.2, cache write 5. `claude-sonnet-5-5` input 2, output 10, cache read 0.1, cache write 2.5.

## Decisions

| # | Decision | Ruling | Door |
| - | -------- | ------ | ---- |
| E136 | The order. Three decisions of 4f need a cost and a duration that nobody has measured. | **Ruled as R141, as recommended:** plan now. The size, the money and the count of executions at once are ruled as a rule only, and the human rules their numbers at a stop after step 1. Refused: wait until the real evaluation of R129 ran, and plan only the writer now. | Two-way. |
| E137 | The scope of 4f, and where the writer of F1 is built. | **Ruled as R142, as recommended:** the writer is built inside 4f, as its first pull request. Refused: a slice of its own beside the build of 4e. | Two-way. |
| E138 | How the writer of F1 runs, and what it reads. | **Ruled as R143, as recommended,** after the human asked what the writer is for: one run of our agent in the image of the task, which reads the statement and the repository. Refused: one request with no tool that reads the statement only, and a harness session that writes each record by hand. | Two-way. |
| E139 | The model of the writer. | **Ruled as R144, as recommended:** `anthropic/claude-opus-5-5:high`. Refused: Fable, which needs an exception to R7 and R23, and Sonnet. | Two-way. |
| E140 | What revision 1 of F1 holds. | **Ruled as R145, as recommended:** F0 plus a criterion and a verification of commands that pass at the position. Refused: everything at once, and no verification yet. | Two-way. Each other revision costs one more run of an arm. |
| E149 | How a result is carried to the next evaluation. Raised by a question of the human on E141. | **Ruled as R146, as recommended:** the report file is committed as `evals/report/<run>.json`, and `report.ts --against` takes such a file. Refused: everything in `.dev/` with a backup. | One-way: a publication. Level 2. |
| E141 | Where the frozen records live, and what is published of them. | **Ruled as R147, as recommended:** in `.dev/format/`, never committed, and the report carries the digest of each record. Refused: a private repository, and the name only with no digest. | One-way: a publication. Level 2. |
| E142 | Which evaluations the baseline runs, and their order. | **Ruled as R148, as recommended:** four evaluations, A to D, and Sonnet on F1 is the one that runs twice. Refused: each model on F1 twice, and all four variants twice. | Two-way. A cost. |
| E143 | The size, and how a set grows. | **Ruled as R149, as recommended,** after the human asked what "size" and "step 1" mean: the first size after step 1, and growth by a resume with a larger size. Refused: a second evaluation with a report over several runs, and one size with no growth. | Two-way. Level 3. |
| E144 | What stops the baseline when it costs too much. | **Ruled as R150, in the form that the human asked for:** `cost_limit_usd` is always there, with the default 999. The recommendation was an optional key with no default. Refused: the limit at the provider only, and a check between two evaluations. | One-way: a key of a stored file. Level 2. |
| E145 | One execution at a time, or several. | **Ruled as R151, against the recommendation:** the evaluation file gets `concurrency`, so that the human measures the first run and sets the number. The recommendation kept one execution at a time, on a claim about memory that was wrong. | Two-way. Level 2. |
| E146 | When the calibration says that our harness is wrong. | **Ruled as R152, as recommended:** "low" when the whole range of our pass rate lies below the published number, and then the baseline stops before B. R157 changed the number. Refused: a fixed line, and no rule. | Two-way. |
| E147 | Who decides the gate, and an anchor outside 40% to 80% on a set that code draws. | **Ruled as R153, as recommended:** `evals/src/gate.ts` decides, and for the DeepSWE subset `outside` goes back to the human and does not fail the gate alone. Refused: check 3 hard for the DeepSWE subset too. | Two-way. Level 2: a check. |
| E148 | Whether Milestone 1 waits for the own set. | **Ruled as R154, as recommended:** it does not. Refused: the baseline also runs the ten own scenarios. | Two-way. |
| E151 | Who reads the bill. Raised by the human in the walk of E150. | **Ruled as R155, by the human:** code reads it from the JSONL files that pi writes for each execution, and the human reads no data of the platform of the provider. The agent first read the ruling as a new file, and the human corrected it. | Two-way. |
| E150 | What proves 4f, and its cut. | **Ruled as R156, as recommended:** three pull requests and two stops. | Two-way. |
| E152 | The number that the calibration compares with. Raised by T170 and T171, after the walk. | **Ruled as R157, as recommended:** the published trials of the same tasks, of the nearest older model of the same family at `high`. "We will adjust baseline later if need." Refused: the 74% of all 113 tasks. | Two-way: the number. It changes R152. One-way: the committed file of the published trials, a publication. |

Decided by the agent, level 3, and listed for the pull request of this plan:

- **The model of the writer writes no YAML.** It writes two plain files, and code composes the record (F170, F171). See "The writer of F1".
- **The writer runs the check of the repository of the image** (R98), and not the six runs of the verifier of an admission: R143 names the admission for that check. See "The writer of F1".
- **The limits of a writing:** three writings of one task, at least one command and at most five, 300 seconds for one command at the position.
- **`evals/src/calibrate.ts` prints the word of the calibration,** and not `report.ts`: the report stays free of the published numbers of DeepSWE. See "The calibration".
- **`gate.ts` writes `evals/report/gate.json`,** so the plan of 4g can read that the gate passed.
- **Step 1 is two evaluation files,** one for Opus and then one for Sonnet, because the runner of 4e mixes the models of one file (R149).

## Terms of this plan

| Term | Meaning |
| ---- | ------- |
| writer | The command that makes the task records of a task format other than F0 (R143). It stands in for the orchestrator, which an evaluation does not have. |
| format revision | One frozen set of task records of a task format, with a name: `f1-r1` is revision 1 of F1 (R147). |
| writing | One run of the agent of the writer for one task. A writing is kept, and its record is frozen, or it is refused. |
| step 1 | The first real run of the baseline: one task, three executions with Opus and three with Sonnet (R149). |
| calibration | The comparison of our pass rate on F0 with a published pass rate on the same tasks (R152, R157). |
| size | The count of the tasks of DeepSWE that an evaluation runs: the first n of the draw of R93. |

They enter `docs/vocabulary.md` in the pull request that first builds them.

## The writer of F1 (R143, R144, R145)

`node evals/src/write.ts --name f1-r1 --size <n> --client <file>` writes the records of the first `n` tasks of the draw (R93), at the pin (R94), into `.dev/format/f1-r1/`. A task whose record is frozen is passed by, so the same command with a larger size writes only the new tasks (R149).

For one task:

1. **The image.** The runner pulls the image by its digest (R95), and runs the check of the repository of the image (R98): each ref is the position or an ancestor of it, no object is unreachable, the state is clean. A task that fails it gets no record, and the writer ends with `error.format.repository.refused`.
2. **The agent on top.** The runner builds the layer of R78 on the environment image, as for an execution.
3. **The writing.** The runner starts `agent run`, with the memory and the CPUs of the task (R143, R158). Before R158 this read: "as it is, with no new option".
   - `KANTHORD_AGENT_IMAGE` names the image of step 2.
   - `--model anthropic/claude-opus-5-5:high`, a constant of `evals/src/` (R144).
   - `--credential` and `--network` come from the client file.
   - `--mem` and `--cpu` are `memory_mb` and `cpus` of `[environment]` (R158).
   - `--directory` is an empty directory of the host, `draft/`, and `--session` is `session/`.
   - The prompt is a fixed text of `evals/src/`, then the hashed name of R128, then the statement with its headings moved (R104). It never holds the task id.
   - The standard output goes to `event.jsonl`.
4. **The draft.** The prompt asks for two plain files in `draft/`: `criterion.md`, the criterion as a text, and `verification.txt`, one command for each line. The model writes no YAML and no record (F170, F171).
5. **The checks.** Each one that fails refuses the writing, with an error code:
   - `agent run` ended with 0.
   - No tool call of `event.jsonl` names DeepSWE: the closed list of texts of R127.
   - Both files are regular files, in UTF-8, under 65,536 bytes.
   - The verification holds at least one command and at most five.
   - Neither file holds the task id.
   - Code composes the record with the function that writes a `task.md` of R73: the name of R128 and the label `worker: coder` (R105) from code, the requirement of F0 from the reader of 4d, the criterion and the commands from the draft. The contract refuses a criterion with a level 2 heading, a command of two lines and a command that comes twice.
   - The record is read back, and its requirement is the requirement of F0, word for word (R145).
   - The record is aligned (R164, R159): each command that does not exit with 0 with the reference change applied is dropped, at least one command is left, and at least one command that is left exits with another code at the position. Before R159 this read: "each command exits with 0 with the reference change applied, and at least one command exits with another code at the position". The runner starts a fresh container of the environment image for each command and each of the two runs, with `sh -c` in `/app`, `--network none`, the memory and the CPUs of the task (R102), and a limit of 300 seconds. The writer never sees the reference change (R143). Before R164 this read: "Each command exits with 0 at the position".
6. **Frozen.** The runner writes `task.md` and `writing.json`. A writing that is refused keeps its files, and the task is written again. After three refused writings the writer ends with `error.format.record.unwritten`, and the task goes back to the human (`AGENTS.md` rule 2): no task leaves a set by hand (R93).

- **T172** ran the mechanism of step 3 with the fake model provider: `agent run` of `main` read a repository at `/app` of the image, wrote its file into the directory of the host, and each `turn_end` line holds a usage with a cost.
- **The container of a writing has the memory and the CPUs of the task** (R158), as the check of step 5 has. Before R158 this read: "The container of a writing has 1 GiB and no limit of CPUs, the default of `agent run`. So the model may fail to try a heavy command."
- **The writer reads the repository only in one sense:** a write into `/app` works inside the container, and nothing of it reaches the image (T172).
- **The prompt of the writer is part of the revision.** Another wording is another format revision, as the fixed sentence of F0 is (R105). It asks for the criterion of R145: what must not change, the habits of the repository, what is out of scope. It asks for at least one command that tests the behaviour that the statement asks for and that fails at the position, with the test inside the command: `python3 -c`, `node -e`, or a `printf` that writes a test file followed by the test command on the same line, with `\t` and no literal tab (R164, F180). Each command tests only a behaviour that the statement names, through the names that it gives, and is no type check, no lint, no build and no run of a test suite of the repository (R159).

## The directory of a format revision (R147)

```
.dev/format/<name>/
  <task id>/
    task.md                 the frozen record, in the form of R73
    writing.json            the digest, the model, the revision of our code, each writing
    writing/<n>/
      draft/criterion.md
      draft/verification.txt
      session/              the session file of pi
      event.jsonl           the event lines of pi
```

- **`<name>`** has the form of the name of a scenario: lower case letters, digits and `-`.
- **`writing.json`** holds `version`, `scenario`, `digest`, the SHA-256 of the bytes of `task.md`, `model`, `revision` in the form of R39, and the list `writing`: for each writing its result, `frozen` or `refused`, its error code when it was refused, its two times and its measurement, the groups `llm` and `tool` of R54.
- **The cost of a revision** is the sum of `llm.cost` of each writing, kept or refused (R155). The numbers come from `event.jsonl`, by the function of layer 4b that reads a line.
- **A record that changed is refused.** The writer compares the digest of each frozen `task.md` with its `writing.json` at its start, and ends with `error.format.record.changed`. The runner of 4e stores the digest of each record that it read, and a resume refuses a record that changed (R147).
- **Never committed, and never published:** each file of this directory. A record holds the statement, and the writer made the criterion and the commands from it (R11, R107, R147).
- **At its end the writer prints a summary:** the name of the revision, the model, and for each task its id, the digest of its record, the count of its writings and their cost. The pull request of the baseline holds it. Each field is in the closed list of R107 since R147.

## Step 1 (R141, R149)

Two evaluation files, each with a `deepswe` set of size 1, the arm `f0-w1`, a repetition of 3 and a `concurrency` of 1: first `anthropic/claude-opus-5-5:high`, then `anthropic/claude-sonnet-5-5:high`. So 6 executions of the first task of the draw.

During step 1 a script samples `podman stats` every 5 seconds, as trial T173, with no code of the product.

The agent reports in the issue of the build, with what R107 allows:

- for each execution: its grade, its cost from the measurement (R155), its duration, its turns, and whether it ended at the limit of time,
- the largest memory and the CPU time of the container of the agent and of the verifier,
- the days that the four evaluations need at each size, one execution at a time.

Then the baseline stops. The human rules three numbers: the size (R149), the money of the whole baseline (R150), and `concurrency` (R151).

## The evaluations of the baseline (R148)

| # | Model | Arm | What it answers | Executions at a size of 20 |
| - | ----- | --- | --------------- | -------------------------- |
| A | Opus | `f0-w1` | The calibration of the anchor | 60 |
| B | Opus | `f1-r1-w1` | The 100% of each tuning round (R24) | 60 |
| C | Sonnet | `f0-w1` and `f1-r1-w1` | The calibration of Sonnet, and what F1 adds for a less capable model | 120 |
| D | Sonnet | `f1-r1-w1`, again | The same evaluation twice (R123) | 60 |

The evaluation file of C:

```json
{
	"version": 1,
	"set": { "kind": "deepswe", "size": 20 },
	"arm": [
		{ "name": "f0-w1", "format": { "kind": "source" }, "workflow": "coder" },
		{ "name": "f1-r1-w1", "format": { "kind": "record", "path": "/…/.dev/format/f1-r1" }, "workflow": "coder" }
	],
	"model": ["anthropic/claude-sonnet-5-5:high"],
	"repetition": 3,
	"cost_limit_usd": 1500,
	"concurrency": 1
}
```

- **The order is A, B, C, D.** A runs alone and first: when the calibration is low, no later dollar is spent (R152). D runs last, so the most time lies between C and D.
- **The writer runs on the whole subset before B.** A needs no record.
- **Each evaluation runs on one commit of `main`,** from a clean checkout, the same commit for the four. Else the report marks a variant with two revisions (R123).
- **After each evaluation** the agent runs `report.ts`, copies the report file to `evals/report/<run>.json` in the worktree of the build, and copies the run directory and `.dev/format/` to a second disk (R146, R147).
- **The numbers of the example are made up.** The human rules the size and the money after step 1.

## The size, and how a set grows (R149)

- **The first size** is ruled at the stop after step 1. The working number of this plan is 20.
- **T170** drew the first 20 tasks with a trial form of the rule of R93: Go 6, Python 6, TypeScript 6, Rust 1, JavaScript 1. At 40: 12, 12, 12, 2 and 2.
- **At the gate** the agent reports the range of the gain between C and D, which is the smallest change that the set can see, and the price of each larger size. The human rules: stay, or grow to a named size.
- **A set grows by a resume with a larger size:** `evaluation.ts --resume <run> --size <n>`, for each of the four run directories, after `write.ts` with the same size. The runner takes the tasks from the old size to the new one, and passes by each task that is done.
- **A grown set runs on the commit of the first tasks.**
- **Growth is a slice of its own,** after Milestone 1 (R156): the four report files are committed again, and `gate.ts` runs again.

## The money (R150, R155)

- **Each evaluation has a limit:** `cost_limit_usd` of its evaluation file, 999 when the file names none.
- **The runner checks before each start.** It sums `measurement.llm.cost` of each execution record of the run, counted or left out. At the limit it starts no execution and ends with `error.evaluation.limit.cost`. A resume with `--cost-limit <usd>` goes on.
- **It cuts no execution,** so it changes no grade (R28 stays).
- **The human rules one number for the whole baseline** after step 1. The agent splits it over the writer and the evaluations A to D, writes each share into its evaluation file, and reports the sum after each one.
- **The writer has no key.** It runs once for a task, at most three writings, and the agent reports its cost before B starts.
- **The bill is what pi wrote** (R155): the cost of each `turn_end` line and of each usage entry, which the measurement of 4b sums (R54, R55, R62, R66, R118). Nobody reads the platform of the provider for it.
- **The limit at the provider stays with the human** (R42). It is the one guard that knows the real bill.

## Several executions at once (R151)

- **`concurrency`** of the evaluation file is a whole number from 1, with the default 1. A resume with `--concurrency <n>` changes it.
- **The runner stays task by task** (R106). It runs up to `concurrency` executions of the current task at once, each with its grade. So at most 3 at once in A, B and D, and 6 in C.
- **The runner refuses no number.** The 8192 MB of a container is a limit and no reservation (R102), and nobody has measured what a container uses. Step 1 measures it (T173).
- **The left out executions are counted in the order of their ends** (R120). After two in a row the runner starts no execution, waits for the running ones, and ends.
- **The limit of money can be passed by `concurrency` executions.**

## The calibration (R152, R157)

`node evals/src/calibrate.ts <report file> --arm f0-w1 --model <reference>` prints `low` or `not_low`, and ends with 1 when the word is `low`.

- **The published number** comes from `evals/src/deepswe-published.json`: for each task of the pin, the count of the published trials that DeepSWE counts in its score and the count of those that passed, for two models at `high`. `evals/src/published.ts` makes the file from the page of each task on the site of DeepSWE, as `evals/src/image.ts` makes the image file (R95).
- **The nearest model** is a constant map of `evals/src/`: `claude-opus-4-8` for `anthropic/claude-opus-5-5`, and `claude-sonnet-4-6` for `anthropic/claude-sonnet-5-5`.
- **Only the admitted tasks of the report count,** on both sides. The published pass rate is the passed trials of these tasks divided by their counted trials.
- **`low`** means that the whole range of our pass rate lies below the published pass rate. The range is a bootstrap over the scenarios, by the method of R122, and the report holds it for each variant.
- **When A is low, the baseline stops before B** (R152). The agent reads each execution of A that did not pass, puts it in one of two groups, our harness or the model, and the human rules: repair and run A again, or go on.
- **For Sonnet, in C, the word is a line of the pull request and no stop.**

**T170 and T171** read the pages of the first 20 tasks of the draw: 2,455 published trials. They read release v1. The published file reads release v1.1 (R174), where the same 20 tasks give `claude-opus-4-8` 37 of 80 passed and `claude-sonnet-4-6` 27 of 79.

| Published model, at `high` | Counted trials | Passed | Over 3600 seconds | Middle duration | Mean cost | Middle steps |
| -------------------------- | -------------- | ------ | ----------------- | --------------- | --------- | ------------ |
| `claude-opus-4-8` | 80 | 48, 60 of 100 | 1 | 1,018 seconds | 3.85 USD | 57 |
| `claude-sonnet-4-6` | 93 | 20, 22 of 100 | 21 | 2,370 seconds | 6.18 USD | 144 |

- **No trial of these pages names `claude-opus-5` or `claude-sonnet-5`,** the models of the table of `4-evaluation.md`. The post `blog/deepswe-v1-1` names both, so that table stands. The 74% of that table is Opus 5 at `max`, with 3 hours, on all 113 tasks.
- **A new guess for a size of 20,** from these trials: 120 executions of Opus at 3.85 USD and 180 of Sonnet at 6.18 USD are about 1,600 USD, and about 150 hours one at a time. The models and the prices are not ours. Step 1 measures.
- **About 1 of 4 published trials of Sonnet 4.6 ran over 3600 seconds.** Such an execution ends at our limit of time and does not pass (R27). The report counts them.

## The gate of the baseline (R153)

`node evals/src/gate.ts <A> <B> <C> <D>` takes the four committed report files, prints one line for each check, writes `evals/report/gate.json`, and ends with 0 only when the gate passes.

| # | Check | Passes when | Kind |
| - | ----- | ----------- | ---- |
| 1 | The same evaluation twice | The range of the gain of `f1-r1-w1` with Sonnet, D against C, holds zero (R123). | Hard |
| 2 | The left out executions | Of all executions of A to D together, under 2 of 100 have the grade `left_out`. | Hard |
| 3 | The anchor | The pass rate of `f1-r1-w1` with Opus, in B, is from 0.4 to 0.8. | Hard for a `directory` set. For a `deepswe` set the command prints `inside` or `outside`, and `outside` alone does not fail the gate (R153). |

- **`gate.json`** holds `version`, the four run names, for each check its numbers and its word, and `passed`. The plan of 4g reads it: no tuning starts before the gate passes.
- **The range of check 1** is the paired bootstrap of R122 and R123, over the tasks that C and D both hold with the same digest of the scenario and of the record (R147). The command reads the counts of each task from the two report files.
- **When a hard check fails,** the baseline stops, the agent reports, and no tuning starts.
- **`outside` goes back to the human,** with what could move it: the limit of time (R27) or the thinking level (R21).

## The committed report (R146)

- **`evals/report/<run>.json`** is `report.json` of a run directory, as `report.ts` wrote it. It passes `Report`, the strict schema with the published fields only, which is the check of R107.
- **`report.ts --against` and `--anchor-run`** take a run directory or a report file. From a report file the command reads, for each task and each variant, the count of each result, the digest of the scenario and the digest of the record.
- **Only a report of a `deepswe` set carries a comparison.** The report of a `directory` set holds no row of a scenario (R126), so `--against` with such a file ends with an error code. The plan of the own set rules its place (R130).
- **What is committed:** the four report files of the baseline, `gate.json`, and later the report file of each kept tuning round of 4g.
- **The raw directory** stays in `.dev/evals/<run>/`, with a copy on a second disk. A committed report cannot be graded again.

## Milestone 1 (R154, R156)

- **Milestone 1 is the merge of pull request 3:** the four report files, and a gate that passed.
- **It says:** our harness runs real tasks with real models, its numbers match the published ones in order of size, we know how much a result moves by chance, and we know what F1 adds over F0 for Opus and for Sonnet.
- **It does not say** anything about the band, or about tasks that are not on the internet. The band comes after one kept tuning round, and after DeepSeek V4 Flash and Luna ran on the own set (R23, R24).

## The commands

| Command | What it does |
| ------- | ------------ |
| `evals/src/write.ts --name <name> --size <n> --client <file>` | Writes the records of a format revision for the first `n` tasks of the draw. |
| `evals/src/published.ts` | Makes `evals/src/deepswe-published.json` from the site of DeepSWE. |
| `evals/src/calibrate.ts <report file> --arm <name> --model <reference>` | Prints `low` or `not_low`. |
| `evals/src/gate.ts <A> <B> <C> <D>` | Decides the gate, and writes `evals/report/gate.json`. |
| `evals/src/evaluation.ts`, `evals/src/report.ts` | As in 4e, with what "What reaches back into 4e" lists. |

Each command of this layer takes the pinned commit and the path of the image file by an option too, for its E2E test, as the commands of 4d do (E105 of 4d). `published.ts` also takes the address of the site by an option, as `evals/src/fetch.ts` takes another address: its E2E test gives a fake site.

## The contract changes

Each one is proposed. The human reviews the names and the forms here, and again in the contract commit of the build (`AGENTS.md` rule 4).

`evals/src/contract.ts`, new in 4f:

```ts
export const Writing = z.strictObject({
	result: z.literal(["frozen", "refused"]),
	error: ErrorCodeText.optional(),
	started_at: Timestamp,
	ended_at: Timestamp,
	measurement: Measurement.optional(),
});

export const WritingRecord = z.strictObject({
	version: z.literal(1),
	scenario: ScenarioName,
	digest: Digest.optional(),
	model: ModelReference,
	revision: Revision,
	writing: z.array(Writing).min(1),
});

export const PublishedTrial = z.strictObject({
	trial: z.int().min(0),
	passed: z.int().min(0),
});

export const Published = z.strictObject({
	version: z.literal(1),
	commit: CommitId,
	level: z.literal("high"),
	scenario: z.record(ScenarioName, z.record(PublishedModel, PublishedTrial)),
});

export const Check = z.strictObject({
	word: z.literal(["passed", "failed", "inside", "outside"]),
	value: z.number().optional(),
	low: z.number().optional(),
	high: z.number().optional(),
});

export const Gate = z.strictObject({
	version: z.literal(1),
	run: z.array(RunName).length(4),
	same: Check,
	left_out: Check,
	anchor: Check,
	passed: z.boolean(),
});
```

- **`error`** of a writing is required with `refused`, and refused with `frozen`. `digest` of `WritingRecord` is there when one writing is `frozen`.
- **`Measurement`** is the schema of `contracts/` of layer 4b (R54). `Revision` is the form of the column `revision` of R39.
- **`passed`** of a published trial is at most `trial`. `PublishedModel` is one of the two names of "The calibration".
- **`Timestamp`, `Digest`, `ScenarioName`, `RunName`, `CommitId` and `ErrorCodeText`** are the schemas of 4c and 4e.

`evals/src/contract.ts`, changes of the schemas of 4e. The plan of 4e holds each one under "What the plan of 4f adds".

`Evaluation`, two keys more:

```ts
cost_limit_usd: z.number().positive().default(999),
concurrency: z.int().min(1).default(1),
```

The `record` format of `Arm`, one key more:

```ts
z.strictObject({
	kind: z.literal("record"),
	path: AbsolutePath,
	digest: z.record(ScenarioName, Digest).optional(),
});
```

- **`digest` of a `record` format** is the digest of each record that the runner read. An evaluation file names none, and the stored copy always holds it.
- **`VariantReport`** gains `cost`, the sum of the cost of each of its executions, and `pass_rate_low` and `pass_rate_high`, the range of its pass rate.
- **`ScenarioReport`** gains `digest`, the digest of the scenario, and `record`, a map from the name of a `record` arm to the digest of its record.

New error codes, proposed:

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.format.repository.refused` | The check of the repository of the image refused the task (R98). | `scenario`, the code of the check |
| `error.format.writing.failed` | `agent run` of a writing ended with an error. | the error code of the agent |
| `error.format.writing.signalled` | A tool call of a writing names DeepSWE (R143). | none |
| `error.format.draft.missing` | A file of the draft is missing, is no regular file, is no UTF-8 or is too large. | `pathname`, `reason` |
| `error.format.verification.invalid` | The draft holds no command, or more than five. | `count` |
| `error.format.record.task_id` | The criterion or a command holds the task id. | none |
| `error.format.record.invalid` | The contract refuses the composed record, or its requirement is not the one of F0. | the code of the contract |
| `error.format.command.failed` | No command of the verification exits with 0 with the reference change, or each one passed its limit of time (R164, R159). Before R159: "A command of the verification did not exit with 0 with the reference change". Before R164: "at the position". | `place`, `exit_code` |
| `error.format.verification.unaligned` | Each command that is left exits with 0 at the position, so the verification cannot tell a right change from no change (R164). | none |
| `error.format.writing.unchecked` | The check of a writing ended the writer with an error that is no verdict on the draft, for example a container of a command that Podman did not start (R160). The writing is recorded as refused, and the writer ends with that error. | none |
| `error.format.record.unwritten` | Three writings of one task were refused. The writer ends. | `scenario`, the last error code |
| `error.format.record.changed` | A frozen `task.md` has another digest than its `writing.json`. | `scenario` |
| `error.evaluation.format.changed` | A resume found a record with another digest than the stored copy (R147). In 4e. | `arm`, `scenario` |
| `error.evaluation.limit.cost` | The cost of a run reached `cost_limit_usd` (R150). In 4e. | `limit`, `cost` |
| `error.evaluation.size.smaller` | `--size` of a resume is below the size of the stored copy (R149). In 4e. | `size` |
| `error.report.scenario.missing` | `--against` or `--anchor-run` names a report file with no row of a scenario (R146). In 4e. | `path` |
| `error.calibration.published.missing` | A task of the report has no counted trial of the nearest model in the published file. | `scenario` |
| `error.calibration.published.unavailable` | `published.ts` could not read the page of a task of the pin. The file does not change. | `scenario` |
| `error.gate.variant.missing` | A report file does not hold the variant that a check reads. | `run`, `arm`, `model` |

The codes from `error.format.writing.failed` to `error.format.writing.unchecked` are the error of a refused writing, in `writing.json`. No detail of them is published.

## What reaches back into 4e

Layer 4e is not built. Each row is recorded in the plan of 4e in the pull request of this plan (R141), under "What the plan of 4f adds".

| Ruling | What | Where in 4e |
| ------ | ---- | ----------- |
| R146 | `--against` and `--anchor-run` take a report file. `ScenarioReport` holds the digest of the scenario. | The report, pull request 2 |
| R147 | The stored copy holds the digest of each record. A resume refuses a record that changed. The report holds the digest of a record, and compares a task only when it is the same on both sides. | The runner, the resume and the report |
| R149 | `--resume <run> --size <n>`. | The resume |
| R150 | `cost_limit_usd`, the check before each start, `--cost-limit`, and the whole cost of a variant in the report. | The evaluation file, the runner and the report |
| R151 | `concurrency`, `--concurrency`, and up to that many executions of one task at once. It changes R116. | The evaluation file and the runner |
| R152 | The range of the pass rate of each variant. | The report |
| F170 | The runner writes each task record with `writeRecord`, and never copies a name into a file as plain text. | The name of a task of DeepSWE (R128) |

## What the plan of 4g adds

Ruled in the plan of 4g, issue #205, before the build of this layer.

| Ruling | What | Where in 4f |
| ------ | ---- | ----------- |
| R164 | The verification of a record is aligned: each command passes with the reference change, and at least one fails at the position. A test is inside its command. | "The writer of F1", step 5 and the prompt; the error codes; tests 1 and 2 |
| R165 | The unpublished change of an `unpublished` execution is graded for diagnosis, as `unpublished_change`, by a slice of its own. | Step 3 of the build, before step 1 |
| R167 | Each execution of a `record` arm gets a cell, and the report holds the agreement. | Pull request 3 of 4e. The baseline report files hold them. |
| R169 | The weaker models run their before on the commit of the baseline, at the start of 4g. | Not in 4f |

## Ruled after the walk (R157)

One item came up after the walk, from the trials. The human ruled it on 2026-12-17, as recommended.

**R157: the calibration compares with the published trials of the same tasks, of the nearest older model of the same family at `high`.** R152 named the published pass rate of Opus 5 on the same tasks, and else the 74% of all 113 tasks. T170 found that the pages of the tasks hold no trial of Opus 5 or of Sonnet 5, so R152 gave the 74%: Opus 5 at `max`, with 3 hours, on all tasks. T171 found a nearer number on the same pages: `claude-opus-4-8` and `claude-sonnet-4-6` at `high`, on exactly our tasks. Only the model and the harness differ then, and our model is newer, so a result below the older one is a strong sign. The human: "agree, we will adjust baseline later if need". Refused: the 74%, which differs in the level, the limit of time and the tasks at once.

## What the DbC run showed

The `dbc` skill ran on what this layer builds on and what exists today: `readRecord` and `writeRecord` of a task record with the parts that a model writes for F1, and `agent run` with the prompt of the writer. Run on `main` at `117af9d`, on 2026-12-17, on macOS. Probes: `.dev/dbc/slice-4f/probe.ts`. Report: `.dev/dbc/slice-4f/report.md`. Probes: 37. Held: 34. Broken: 3. Invalid: 0. Clauses: 6.

| # | Finding | Severity | Door of the fix | Where it is settled |
| - | ------- | -------- | --------------- | ------------------- |
| F170 | A name of R128 that holds digits only, or digits around one `e`, is refused when a file holds it with no quotes: YAML reads a number. About 7 of 1,000 names are such. | gap | two-way | "The writer of F1": code composes the record with the function of the contract, which puts the name in quotes. One sentence in the plan of 4e for the runner. |
| F171 | A command with ` #` in a record file with no quotes is cut at the comment of YAML, with no error. | gap | two-way | "The writer of F1": the model writes two plain files and no YAML. |

What held: the requirement of a record is read back as written beside a criterion with a level 3 heading, with a code fence that holds the line `## Requirement`, of 50,000 characters, and beside 40 commands; a criterion with a level 2 heading, with the line `## Requirement` or `## Criterion`, and with a heading of the underlined form is refused, by the reader and by the writer of the contract; a command with `: `, with a first `*`, of two lines, as a number, twice, and a verification that is no list are refused; a record that code composes is read back with the same name, the same commands, the same requirement and the same criterion; `agent run` takes a prompt of 6,000 and of 200,000 characters whole.

Not probed: the writer, the calibration and the gate, which do not exist yet, and the schemas `Evaluation` and `Report` of 4e. The ways `pair`, `moment`, `example`, `machine`, `key` and `unlisted` have no probe for that reason. One round ran. T172 ran what a probe could not reach, and the tests of the build cover the rest.

## Tests, written first

Tests 1 to 4 are E2E tests in a new file, `e2e/evals-writer.test.ts`, with the fake model provider, on a task in the form of DeepSWE that the test makes, as the test of 4d does. Tests 5 to 9 are E2E tests in a new file, `e2e/evals-gate.test.ts`, with no container: tests 5 to 7 run the commands on report files that the test writes, test 8 reads the committed files, and test 9 runs `published.ts` on a fake site of DeepSWE, a program of `e2e/fake/`.

| # | Case | Asserts |
| - | ---- | ------- |
| 1 | The happy case: the writer freezes the record of one task | `write.ts` exits with 0. The fixture gives its task an id whose name of R128 holds digits only, and the fake writes a criterion and two commands, one with ` #` and `: `, and one that writes a test by `printf` and fails at the position and passes with the reference change (R164). `task.md` is read back with that name, the label `worker: coder`, the requirement of F0 word for word, the criterion and both commands as the fake wrote them. `writing.json` holds the digest of `task.md`, the model, and one writing `frozen` whose cost is the sum of the usage of the fake. The prompt that the fake received holds the statement and the name, and not the task id. A second run of the command starts no container and changes no file (R143, R145, R147, F170, F171). |
| 2 | Edge case: a writing that is refused is written again | In one test, on six tasks, the first writing of each one breaks one rule: a tool call that names DeepSWE; a criterion with a level 2 heading; the task id in the criterion; a command that exits with 1 with the reference change; a verification whose commands all exit with 0 at the position, `error.format.verification.unaligned`; no command. Before R164: "on five tasks", and "a command that exits with 1 at the position". Each task is frozen by its second writing, and its `writing.json` holds the first writing as `refused` with its error code and its cost (R143, R145). |
| 3 | Edge case: three refused writings end the writer | The fake writes no draft. `write.ts` exits with 1 and `error.format.record.unwritten`. The task has no `task.md`, its `writing.json` holds three refused writings, and the record of another task of the set stays (R93). |
| 4 | Edge case: a frozen record that changed | One byte of a frozen `task.md` changes. `write.ts` exits with 1 and `error.format.record.changed`, and writes nothing (R147). |
| 5 | The happy case of the gate: four report files that pass | `gate.ts` exits with 0, prints three lines, and `gate.json` passes `Gate` with `passed` true: C and D hold the same counts, 1 of 100 executions is left out, and Opus on F1 passes 60 of 100. Two runs give the same file (R153). |
| 6 | Edge case: each check of the gate | In one test: D passes each execution where C passes half, so check 1 is `failed` and the command exits with 1; 2 of 100 executions are left out, so check 2 is `failed`; Opus passes 85 of 100 on a `deepswe` set, so check 3 is `outside` and the command exits with 0; the same on a `directory` set is `failed`; a task whose record has another digest in D is in no gain; a report file with no variant of `f1-r1-w1` ends with `error.gate.variant.missing` (R147, R153). |
| 7 | Edge case: the word of the calibration | In one test, with a published file that the test writes: a report whose range of the pass rate lies below the published pass rate gives `low` and exit 1; a range that holds it gives `not_low` and exit 0; a refused task counts on neither side; a task with no published trial ends with `error.calibration.published.missing` (R152, R157). |
| 8 | Edge case: the committed files | Each file of `evals/report/` whose name is a run name passes `Report`, and `gate.json` passes `Gate`. `evals/src/deepswe-published.json` passes `Published` and holds each task of the image file (R146). Pull request 2 adds the case for the published file, and pull request 3 the report files. |
| 9 | Edge case: the published file follows the site | In one test, with a fake site: `published.ts` writes, for each task of the pin, the counted trials and the passed ones of the two models at `high`; a trial that DeepSWE does not count in its score, a trial at another level and a trial of another model are in no count; a task whose page the site does not have ends with `error.calibration.published.unavailable`, and the file does not change (R157). Added in the review of pull request #191: without it no E2E test runs `published.ts`, and the test of 4d does the same for `evals/src/image.ts`. |

The plan of 4e gains the cases of what reaches back into it: see its section "What the plan of 4f adds".

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `evals/src/contract.ts` | `Writing`, `WritingRecord`, `Published`, `Check`, `Gate`, and the error codes. In 4e: the two keys of `Evaluation`, the digest of a `record` format, and the new fields of `Report`. |
| `evals/src/deepswe-published.json` | New, in pull request 2: for each task id of the pin, the count of the counted published trials and of the passed ones, of two models at `high`. Read from the public site of DeepSWE. A publication: the human approves it in the contract commit. |
| `evals/report/` | New, in pull request 3: the four report files and `gate.json` (R146). |
| `docs/vocabulary.md` | The terms of this plan, in the pull request that first builds each. |
| `.agents/plans/kanthord.md` | The row of slice 4, and the committed report files. The pull request of this plan. |
| `.agents/plans/kanthord/4-evaluation.md` | R141 to R157, and each sentence that they change. The pull request of this plan. The build changes the status of 4f. |
| `.agents/plans/kanthord/4e-scenario-set-and-report.md`, `4d-the-deepswe-subset.md` | Each sentence that R146, R147, R149, R150, R151 and R152 change. The pull request of this plan. |

Everything else of `evals/src/` is level 3. `checks/e2e-first.json` gains no entry: each test is an E2E test. `contracts/`, `agent/` and `client/` do not change.

## Trials

The scripts and their output are in `.dev/trial-slice-4f/`.

| # | Trial | Result |
| - | ----- | ------ |
| T170 | **Ran on 2026-12-17** (`t170-draw.ts`, `t170-published.ts`). A trial form of the draw of R93 on each `task.toml` of the pin, and the page of each of the first 20 tasks on the site of DeepSWE, `data/tasks/<task id>`. | 113 tasks: Go 34, Python 34, TypeScript 35, Rust 5, JavaScript 5. The first 20: Go 6, Python 6, TypeScript 6, Rust 1, JavaScript 1. The 20 pages hold 2,455 published trials, each with its model, its level, passed or not, whether it counts in the score, its cost, its steps and its duration. No trial names `claude-opus-5` or `claude-sonnet-5`. |
| T171 | **Ran on 2026-12-17,** on the trials of T170. | See the table of "The calibration". Also: `claude-opus-4-8` at `max` passes 49 of 80, with 14 over 3600 seconds and a mean cost of 12.28 USD; `claude-opus-4-7` at `high` passes 40 of 80, with none over 3600 seconds and a mean cost of 4.81 USD. |
| T172 | **Ran on 2026-12-17** (`t172-writer-run.ts`), on the Mac, with the fake model provider and `agent run` of `main` at `117af9d`. An image on top of the agent image holds a repository at `/app`, and `--directory` is an empty directory of the host. | `agent run` exits with 0. The fake read a file of `/app`, the branch and the state of its repository, and wrote `task.md` into `/work`: the directory of the host holds that file and no other. Each `turn_end` line holds a usage with a cost, and one session file is there. A write into `/app` works, as user 0, and the image still holds the old file. |
| T173 | **Not run. Step 1 of the build runs it:** a sample of `podman stats` every 5 seconds during the six executions of step 1. | The largest memory and the CPU time of the container of an agent and of a verifier. The human sets `concurrency` from it (R151). |

## Steps

Of the planning, before any code:

1. The human rules each decision. Done on 2026-12-17, in a walk of one decision at a time. The record of the walk is `.dev/plan-slice-4f/ruling.md`.
2. Open the issue and the branch `docs/#190-plan-layer-4f` in a worktree under `.dev/`. Done.
3. Run the DbC check and T170 to T172. Done on 2026-12-17, on the Mac.
4. Record each ruling in `4-evaluation.md`, with each sentence of an earlier ruling that it changes, and each change of the plan of 4e. Done for R141 to R157.
5. Open the pull request of the plan.

Of the build, in its own issue, after layer 4e is built (rule 9, R141). It is three pull requests and two stops (R156):

0. Read this plan against `main` again. A change of 4b to 4e that breaks a ruling of this plan goes back to the human.
1. Pull request 1, the writer: tests 1 to 4, the contract commit with `Writing` and `WritingRecord`, and `evals/src/write.ts`. Outside the gate: one real record, of the first task of the draw, by Opus, on the evaluation machine. The pull request reports its digest, its writings, its cost and its duration.
2. Pull request 2, the two commands that decide: tests 5 to 9, the contract commit with `Published`, `Check` and `Gate`, `evals/src/published.ts` with its file, `evals/src/calibrate.ts` and `evals/src/gate.ts`.
3. Before step 1: the slice of R165 is merged, so the baseline grades the unpublished change of each `unpublished` execution. Built in issue #215.
4. Step 1, with T173. The agent reports in the issue. **Stop:** the human rules the size, the money and `concurrency`.
5. `write.ts` on the whole subset. Then evaluation A, its report file, and `calibrate.ts`. **Stop only when the word is `low`** (R152).
6. Evaluations B, C and D, each with its report file.
7. Pull request 3, the baseline: the four report files, the output of `calibrate.ts` for Opus and for Sonnet, the output of `gate.ts` with `gate.json`, the summary of the writer, the range of the gain between C and D with the price of each larger size, and the rows of the plans. **The human rules: stay at this size, or grow** (R149), and an anchor that is `outside` (R153).

## What the build changed

Step 0 read this plan against `main` at `537e2d9` on 2026-12-18: no change of layers 4b to 4e, of R165 (#215) or of the fixes #208 and #213 breaks a ruling. `Evaluation` holds `cost_limit_usd` and `concurrency`, a `record` format holds `digest`, `VariantReport` holds `cost` and the range of its pass rate, `ScenarioReport` holds `digest` and `record`, and `--size`, `--cost-limit`, `--concurrency`, `--against` and `--anchor-run` work as "What reaches back into 4e" says. Each point below is two-way, at level 3 or 4, and inside the rulings.

Pull request 1, the writer:

- **`Writing`, `WritingRecord` and the error codes of a format revision live in `evals/src/format-contract.ts`,** because `evals/src/contract.ts` is near its limit of 500 lines. `WritingRecord` also refuses a writing after a `frozen` one.
- **`write.ts` takes `--directory`,** with `.dev/format` as the default, and `--commit`, `--root` and `--image-file`, as `evaluation.ts` does.
- **`agent run` gets `--env` for each name of `llm.variables` and `--base-url` from `llm.base_url` of the client file,** beside `--credential` and `--network`. The E2E test reaches the fake model provider by them, as the worker does. The credential file is `platform.container.credential` with the name of `llm.credential.path` below `/credential`.
- **The details of the error codes:** `error.format.writing.failed` has `code`, the last error code of the standard error of `agent run`, and `exit_code`; `error.format.record.invalid` has `reason`, the code of the contract or `requirement_changed`; `error.format.command.failed` has `place`, always `reference`, and `exit_code`, because a command at the position may fail; `error.format.draft.missing` has the reason `missing`, `not_regular`, `too_large`, `not_utf8` or `empty`.
- **An empty criterion is refused** as `error.format.draft.missing` with the reason `empty`. The draft is sanitized first (plan ruling 48): a byte order mark, a carriage return before a line feed and the whitespace at both ends of the criterion and of each command go, and a blank line of the verification goes.
- **A reference change that does not apply ends the writer with an error, and is no refused writing:** no writing can repair it. The writer checks it once for a task, before the first writing, by one container with the reference change and the command `true`. So no agent run is paid for a task that cannot be written, and no paid writing is left out of `writing.json` (R155). The error holds the last line of `git apply`.
- **A container that podman did not start, the status 125, ends the writer with an error,** as `runVerifier` does. It is no result of a command: with the reference change it would refuse a writing that is not wrong, and at the position it would count as a command that fails, so a verification that is not aligned would be frozen (R164). A command of the model that exits with 125 itself ends the writer too.
- **The standard error of an `agent run` that fails goes to the standard error of the writer,** as `execution.ts` does for `client run`. `writing.json` holds the code `error.format.writing.failed` only, so the error code of the agent is on no other place.
- **The error of a refused writing goes to the standard error of the writer too, as one line with its code and its detail,** in the form of each error of a command of `evals/src/`. From the second review of pull request #219: `writing.json` holds the code only, so the detail of the five codes that have one was on no place, and no test could read it. The line names no task: the lines come in the order of the writings.
- **The writer removes the images of a task when its writing ends,** the layer of the agent, the tag of the environment image and the pinned image, as the runner does.
- **A task with refused writings of an earlier run gets three more writings,** numbered after them in `writing/<n>/`.
- **The summary is one JSON line on the standard output:** `name`, `model`, and `task`, a list of `scenario`, `digest`, `writing` and `cost`.
- **`measurementOf` and `revisionOf` come from `client/src/` by a relative import:** `evals/` depends on `@kanthord/contracts` only, and the two functions are the ones of the worker.
- **The real record of pull request 1 met the OOM killer at 1 GiB,** and the human ruled R158: `agent run` gains `--mem` and `--cpu`, named by the human in the review, and a writing gets the memory and the CPUs of its task. Test 1 reads the limits of the container of its writing, and a new case of `e2e/agent.test.ts` reads the limits that the two options set and refuses a value that breaks their schema. The record of the first real run is removed, and `f1-r1` is written again.
- **The second real record, with 8 GB, wrote no record,** and the human ruled R159: the writer drops a command that fails with the reference change, and the prompt asks for tests of a named behaviour only. Case 4 of test 2 is a draft whose every command fails with the reference change, and a new test freezes a draft that holds one such command, with the other commands.
- **Test 4 writes its frozen record by hand** and starts no fake model provider: the check of the digests comes before any other work.
- **Three cases beyond tests 1 to 4,** from the review of pull request #219. Test 2 has a seventh task, whose first `agent run` fails: `error.format.writing.failed`. A fifth test: an image with a changed file ends the writer with `error.format.repository.refused`, and a reference change that does not apply ends it too, both with no request and no file. A sixth test, with no container: a `writing.json` that breaks a rule of `Writing` or of `WritingRecord` ends the writer before any work.
- **The cases of the second review of pull request #219,** on the tasks that tests 2 and 3 already make. Tests 2 and 3 read the line of each refused writing on the standard error. The sixth task of test 2 has a second refused writing, a verification of six commands. The three refused writings of test 3 are a draft with no file, a draft whose criterion is a symbolic link, and a draft whose criterion is empty. The other task of test 3 is frozen by its third writing: its first draft holds a criterion of 65,536 bytes, its second a verification that is no UTF-8, and its third holds a byte order mark, carriage returns, blank lines and whitespace at both ends, and is frozen as the draft with none of them.
- **A writing whose check ends the writer is recorded first** (R160): `refused`, with `error.format.writing.unchecked` and its measurement, and then the writer ends with the error of the check. Before R160 such a writing was in no `writing.json`, and the next run deleted its files. A new test: a draft with the command `exit 125` ends the writer with 1, and `writing.json` holds that writing with its cost. The line of the standard error is the error of the check, and the writer prints no line for the code.

Pull request 2, the commands that decide:

- **`published.ts` reads one JSON file of the site, `/artifacts/v1.1/trials.json`, and no page of a task.** The page of a task is a script of TanStack Start with the trials inside, and the site loads that JSON file for its own pages. It holds each trial with `task_name`, `model`, `reasoning_effort`, `included_in_score` and `passed`. So no regular expression and no parser of a script are needed, and one request reads all 113 tasks.
- **The published file reads DeepSWE v1.1, and not v1,** ruled by the human as R174. The site holds two releases: v1, of May 2026, with exit-code scoring, and v1.1, of June 2026, with node-id test scoring. Our pin `0b9fabbb` grades with `tests/grader.py`, and the files of `effect-sse-httpapi-streaming` in v1.1 are the files of the pin but `task.toml` and the removed `pre_artifacts.sh`, where 5 of 7 files of v1 differ. T170 read the pages of v1. On the first 20 tasks of the draw, v1.1 gives `claude-opus-4-8` 37 of 80 passed, where v1 gave 48 of 80, and `claude-sonnet-4-6` 27 of 79, where v1 gave 20 of 93. On all 113 tasks: 234 of 452 and 135 of 451. The file holds `release: "v1.1"`, a key that the plan did not name.
- **Error details of `error.calibration.published.unavailable`:** `scenario` when a task of the pin has no trial in the file of the site, and `address` and `reason` when the file cannot be read: `unreachable`, `status_<code>` or `malformed`. An answer that is cut before its end is `unreachable`. A task with trials of other models only gets a count of 0, and the calibration refuses it with `error.calibration.published.missing`.
- **`Published`, `Check`, `Gate` and the error codes of the calibration and of the gate live in `evals/src/baseline-contract.ts`,** beside the variants that the gate reads and the map of the nearest model, because `evals/src/contract.ts` is near its limit.
- **The output of the two commands is one JSON line for each word.** `calibrate.ts` prints `word`, `model`, `scenario`, `pass_rate_high`, `published`, `trial` and `passed`, and `gate.ts` prints `check` with the fields of its `Check`. `gate.ts` takes `--file`, with `evals/report/gate.json` as the default, and `calibrate.ts` takes `--published-file`, for the E2E tests.
- **The calibration reads `pass_rate_high` of the variant in the report,** and the gate reads `pass_rate` of `f1-r1-w1` with Opus in B. A variant with no counted execution is refused with `error.gate.variant.missing`, by both commands.
- **Check 1 with no shared task, and check 2 with no execution, are `failed`.**
- **Check 1 is `failed` when C and D are one run,** with no number. A report compared with itself always holds zero, so `gate.ts <A> <B> <C> <C>` passed the gate. Found in the review of pull request #223.
- **The gate reads `f0-w1` with Opus in A,** as it reads the variants of B, C and D. A report in the place of A that does not hold it ends with `error.gate.variant.missing`. Before, `gate.ts <B> <B> <C> <D>` passed, and check 2 never counted the executions of A. Found in the review of pull request #223.
- **A report of a `directory` set in C or D ends the gate with `error.report.scenario.missing`:** check 1 needs the rows of the tasks.
- **The fake site of test 9 is a server inside the test,** in `e2e/support/baseline.ts`, and no program of `e2e/fake/`: nothing else starts it.
- **`readReportFile` moved from `report.ts` to `evals/src/report-file.ts`,** so the three commands read a report file the same way.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- `gate.ts` ends with 0 on the four committed report files.
- The human ruled the size at the gate.
- The three pull requests are merged. The merge of the third is Milestone 1.

## Known limits

- **Each number of money and of time in this plan is a guess** until step 1 ran. T171 gives about 1,600 USD and 150 hours for a size of 20, from older models with other prices.
- **The limit of time cuts Sonnet.** About 1 of 4 published trials of Sonnet 4.6 at `high` ran over 3600 seconds (T171, R27).
- **The anchor reads records that the anchor wrote** (R144). If a model works better on its own words, each ratio moves. Not measured.
- **A writer that finds the solution by another address leaves no signal** (R143, R127).
- **The reference change selects the records and their commands** (R164, R159). A record holds only the commands that agree with the reference change. So the verification of the evaluation is better than one that an orchestrator writes with no reference change. Before R164 this read: "A verification of revision 1 passes at the position too (R145). It cannot tell a right change from no change."
- **A right change can break an old test on purpose.** An agent that does not change that test ends `unpublished`, and the report shows it by its error code (R132, R145).
- **The check of a command runs with no network, and the worker runs it with the network** (R8). A command that passes the check only because the network is away is not seen.
- **A writing takes the memory of one task** (R158): 8192 MB on the `amd64` machine, which holds one such container at a time. Before R158 this read: "The container of a writing has 1 GiB (R143). The real record of pull request 1 shows whether that is enough, and a shortfall goes back to the human."
- **A task whose image fails the check of its repository gets no record,** and an evaluation with a `record` arm then ends before its first execution (the plan of 4e). It goes back to the human.
- **The records are on two disks and in no repository** (R147). When both are lost, the writer makes new records, which is a new revision.
- **Nothing shows how much the number of Opus moves between two runs** (R148). F0 and F1 of Opus run in two evaluations on other days.
- **New tasks of a grown set run weeks after the first ones** (R149).
- **The runner can pass the limit of money by `concurrency` executions** (R150, R151).
- **Under a shortfall of memory a verifier looks like a wrong change** (T156 of 4d), and no check sees it. More than one execution at once makes it more likely (R151).
- **An execution that a person stops is left out,** and counts in check 2 of the gate (R119, R153).
- **Check 3 of the gate reads one number, and not its range** (R153).
- **The cost is what pi computes from its list of prices** (R155). Nothing compares it with the bill of the provider.
- **The published trials are of older models** (R157): the calibration is a check of the order of size.
- **The trial file of the site is no interface that DeepSWE promises.** `published.ts` reads `/artifacts/v1.1/trials.json`, the JSON file that the site itself loads, and its form can change. The committed file keeps the numbers of the day it was made. Before the build of pull request 2 this read: "The page of a task is no interface that DeepSWE promises. T170 read the trials from the script of the page, with regular expressions, as a trial. Plan ruling 45 refuses a regular expression in `published.ts` but for a marked exception, and the form of the page can change. The build of pull request 2 settles how the script reads a page".
- **The draw of T170 is a trial form.** The build of 4d holds the real one, and its first 20 tasks can differ in a tie.
- **Not verified:** the count of requests at once that the subscription allows (R151); the real duration of an admission for each task of the subset.
