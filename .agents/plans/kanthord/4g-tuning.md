# Slice 4g: tuning

Status: planned, in issue #205. Ruled by the human on 2026-12-18, in a walk of one decision at a time, as R161 to R172: E156 as R161, E161 as R162, E166 as R163, E167 as R164, E168 as R165, E169 as R166, E170 as R167, E157 as R168, E158 and E164 as R169, E159 and E160 as R170, E162 and E163 as R171, and E165 as R172. No decision of the walk is open. After the merge of the plan, E171 as R173, recorded in issue #210. Not built: the build starts after layer 4f is built and its gate passed (R153). Read against `main` at `d29c364`, and at `0ef753e` after pull request #204 merged: layers 4a to 4d are built, layer 4e is in its build (#203), and layer 4f is planned and not built. The session uses the ranges E156 to E175, T180 to T189, R161 to R180 and F180 to F189.

`4-evaluation.md` holds the rulings of slice 4 that this plan names: R1 to R157, and R161 to R173 of this plan. A ruling of slice 3 is named as "R70 of slice 3".

## Result

Tuning rounds on the DeepSWE subset, each one change of the task format or of the workflow, judged by code. Sonnet runs each round. After a kept change, three weaker models run on the same tasks at `max`, and the human rules: keep this framework, or tune again. Code sorts each execution by two results, the verification of the task and the hidden verification, so a failure is either a fault of the design of the evaluation or a fault of the harness.

## Why

The human, on 2026-12-18: "The goal of framework or harness is that guarantee the output of an execution is deterministics. The LLM read the goals, but they can miss it. Verification guarantee that the output must match the goals."

So two gaps exist (R163):

- **Gap 1:** the goal and the verification of a task are not aligned. The evaluation is wrong, and the fix is in the task record.
- **Gap 2:** an execution misses its verification. The harness is wrong, and a round fixes it.

Before this plan, the 4g row of "Layers" ended with "the first band". The band needs the own set (R18, R23), which has no plan yet, so the band leaves 4g (R161).

## Scope

In:

- The tuning rounds with Sonnet on the tasks of the baseline (R162, R171).
- The weaker models: Haiku 5.5, gpt-6-luna and DeepSeek V4.1 Flash at `max`, once on the framework of the baseline and after each kept change (R162, R169).
- The cell of each execution and the agreement, in the report of 4e (R167).
- The cause of each gap 2 execution (R168).
- `evals/src/keep.ts` and `evals/src/cause.ts` (R172).
- The correction on a failed verification, as the first round when the baseline shows `missed` as the largest group (R166).

In, before the baseline and outside this layer (R163, R172):

- The aligned record of R164, in the writer of 4f.
- The unpublished change of R165, as a slice of its own before step 1 of the baseline.
- The fields of R167, in pull request 3 of 4e, by the comment on #203.

Out:

- The band, and the own set (R130, R161).
- Held-out tasks (R169).
- Opus in a round (R24, R162), Fable and Astra (R23).
- A limit of cost for one execution (R28), and a limit of time above 3600 seconds unless a round changes it (R27).
- The arm W0 (R115).
- A directory of verification files in a task record (R164), until the alignment of inline tests is too low.

## Read from the code on 2026-12-18

At `d29c364`.

- **A verification command is one line** (`Command` of `contracts/src/v1/task.ts`). The worker runs it as `exec 2>&1`, a line break, and the command, through `platform.run` (`#verify` of `client/src/worker/pass.ts`).
- **The worker corrects two things only,** at most twice each: the output file (`OUTPUT_CHECK_LIMIT`) and the Git state (`STATE_CHECK_LIMIT_GIT`), in `#guard`. A failed command ends the pass with no publish.
- **The worker makes a bundle only to publish** (`#publish`). The commits of an execution whose verification failed are lost when its container is removed.
- **A grade with no branch on the remote is `unpublished`** with no run (`grade` of `evals/src/grade.ts`).
- **One verification evidence for one command in one round** (`checkVerification` of `contracts/src/v1/directory-execution.ts`).
- **`CorrectionMeasurement`** holds `output` and `state` (`contracts/src/v1/execution.ts`).
- **pi-ai 1.8.0** lists the three weaker models, each with `max`, in USD for a million tokens: `claude-haiku-5-5` input 0.1 and output 0.5, 0.5 and 2.5 above 100,000 input tokens; `openai/gpt-6-luna` 0.1 and 0.5, 0.2 and 0.75 above 272,000; `deepseek/deepseek-v4.1-flash-1017` 0.02 and 0.2, and 0.001 for a cache read, where OpenRouter charged 0.10, 0.40 and 0.002 on 2026-12-18 (R173). `deepseek/deepseek-v4.1-flash`, which R162 named before R173, is 0.051 and 0.48. Sonnet 5.5 is 2 and 10.

## Decisions

| # | Decision | Ruling | Door |
| - | -------- | ------ | ---- |
| E156 | The scope and the end of 4g against the band. | **Ruled as R161, as recommended, and restated after R162:** the rounds on the DeepSWE subset; 4g ends when the human rules "keep" after the weaker models ran. The band goes to the plan of the own set. Refused: 4g up to the first band; the own set first. | Two-way. |
| E161 | Which models run a round, and which run beside it. | **Ruled as R162, in the form of the human:** Sonnet runs each round; Haiku 5.5, gpt-6-luna and DeepSeek V4.1 Flash run at `max` on the same tasks after a kept change. Refused: Haiku in each round; the weaker models out of sample only. | Two-way. Level 1: the key of OpenRouter. |
| E166 | The two gaps, and the order of the work. | **Ruled as R163, as recommended:** gap 1 is measured and fixed before the baseline, the rounds work on gap 2, then the weaker models, then the human rules. Refused, by the human: groups by grade only. | Two-way. |
| E167 | How gap 1 is fixed. | **Ruled as R164, as recommended, option A:** an aligned record, with the test inside its command. Refused: a directory of verification files in a task record; tests that the agent writes. | Two-way. It changes the plan of 4f. |
| E168 | The work that an `unpublished` execution did not publish. | **Ruled as R165, as recommended, option A:** the worker keeps its bundle, and the runner grades it as `unpublished_change`, with the result `passed`, `failed` or `error`. The human renamed the key from `held_back`, which read close to held-out tasks. Refused: a second branch; no diagnosis. | One-way: a key of `grade.json`. Level 2. |
| E169 | A correction on a failed verification. | **Ruled as R166, as recommended:** at most 2 times, counted, with `check` in the evidence; built as the first round only when the baseline shows `missed` first. | One-way: two stored formats in `contracts/`. Level 2. |
| E170 | The measures of determinism. | **Ruled as R167, as recommended:** five cells, `agreement` of a variant and of two variants, no threshold. | One-way: fields of `Report`, a publication. Level 2. |
| E157 | The form of a cause. | **Ruled as R168, as recommended:** code gives gap 1 the cause `task`; a harness session gives each gap 2 execution one of four causes, in `cause.json`, never committed. | Two-way. |
| E158, E164 | A change that fits only these tasks, and a change kept by chance. | **Ruled as R169, in the form of the human, with three additions of the agent:** no held-out tasks; a before run of the weaker models; no weaker model "worse"; a diff that names nothing of the subset. Refused: held-out tasks 21 to 40. | Two-way. |
| E159, E160 | The name of an arm, and the before of a round. | **Ruled as R170, as recommended:** `f<a>-r<b>-w<c>`; the before is the last kept state; a refused round is closed with no merge. | Two-way. |
| E162, E163 | The money of a round, and when 4g stops. | **Ruled as R171, as recommended:** the size of the baseline; one budget for 4g, ruled after the baseline; four stops. | One-way: a recurring cost. |
| E165 | What proves 4g, and its cut. | **Ruled as R172, as recommended:** what comes before the baseline; pull request 1 with `keep.ts` and `cause.ts`; one pull request for each round. | Two-way. |
| E171 | Which snapshot of DeepSeek V4.1 Flash. Raised by the human after the merge of the plan. | **Ruled as R173, by the human:** `openrouter/deepseek/deepseek-v4.1-flash-1017:max`. The human first asked for `-1214`, which pi does not list (T185). | Two-way. |

Decided by the agent, level 3, and listed for the pull request of this plan:

- **`keep.ts` writes no file.** It prints its lines, and the pull request of a round holds them, because a refused round merges nothing.
- **The closed list of the diff check** is made at run time from the fetched tasks: each task id, the name of each upstream repository, and each path that a reference change touches. It is never committed.
- **A weaker model with no before run** ends `keep.ts` with an error code, and is not passed by.
- **The cost condition reads the middle value** of the cost of the passed executions of Sonnet, before and after, as the report gives it.
- **The bundle of an unpublished change is `unpublished-change.bundle`** in the client directory of the execution.

## Terms of this plan

| Term | Meaning |
| ---- | ------- |
| gap | Gap 1: the goal and the verification of a task are not aligned. Gap 2: an execution misses its verification (R163). |
| cell | Where one execution lands by its two results: `aligned`, `weak`, `strict`, `missed` or `unverified` (R167). |
| aligned record | A task record whose commands each pass with the reference change, and at least one fails at the position (R164). |
| unpublished change | The commits of an execution that the worker did not publish (R165). |
| weaker model | Haiku 5.5, gpt-6-luna or DeepSeek V4.1 Flash, at `max`, on the tasks of a round (R162). |
| agreement | The share of tasks whose executions land in one cell, for one variant or between two (R167). |
| round | One change, the evaluation of Sonnet that judges it, and the output of `keep.ts` (R169, R172). |
| before | The last kept state that a round compares with (R170). |

They enter `docs/vocabulary.md` in the pull request that first builds them.

## The two results of an execution (R163, R167)

| Cell | Verification of the task | Hidden verification | Gap | Who fixes |
| ---- | ------------------------ | ------------------- | --- | --------- |
| `aligned` | passed | `passed` | none | none |
| `weak` | passed | `failed` | 1 | the writer, a new format revision |
| `strict` | failed | passed by `unpublished_change` | 1 | the writer, a new format revision |
| `missed` | failed | failed by `unpublished_change` | 2 | a round |
| `unverified` | did not run | none | 2 | a round |

- **The verification of the task passed** when each command exited with 0 at its last check (R166).
- **`unverified`** covers a limit, an output file that stayed invalid, a state that stayed unclean, a verdict other than `finished`, and no commit.
- **A `left_out` execution gets no cell,** and a variant of F0 has no verification and gets none (R105).
- **An `unpublished_change` with the result `error` gets no cell.** The verifier failed on the diagnosis, so neither gap is known. The report counts it by its error code (R132).
- **`weak` and `strict` never reach a round** (R168). They show that the record and the goal differ, and the fix is a new format revision, for example `f1-r2`.

## The aligned record (R164)

The writer of 4f checks each draft before it freezes the record:

1. Each command runs with the reference change applied, in a fresh container of the environment image, `sh -c` in `/app`, `--network none`, the memory and the CPUs of the task, 300 seconds. Each must exit with 0, or the writing is refused with `error.format.command.failed`.
2. Each command runs at the position, the same way. At least one must exit with another code, or the writing is refused with `error.format.verification.unaligned`.

- **The writer never sees the reference change** (R143). Code uses it to accept or refuse a writing.
- **A test reaches the container inside its command.** T180 ran one for each language of the subset: Go and Rust by `printf` of a test file and the test command on the same line, Python by `python3 -c`, Node by `node -e`.
- **A literal tab is refused by the contract** (F180). The prompt of the writer asks for `\t`.
- **When too many tasks end with three refused writings,** the next step is a directory of verification files in a task record: a contract change, and a ruling of its own (R164).

## The unpublished change (R165)

A slice of its own, with its issue and its E2E test first, merged before step 1 of the baseline.

- **The worker:** when it does not publish and `HEAD` of the working directory is not the position, it writes the bundle of the commits after the position into the client directory of the execution, as `unpublished-change.bundle`. It is no evidence, and it is never pushed. Work that is not committed is not in it.
- **A stop at a limit** removes the container (plan ruling 52). The build says whether the worker can bundle before the removal; when it cannot, such an execution has no `unpublished_change`, and the report counts it as `unverified`.
- **The runner:** when the grade is `unpublished` and the bundle is there, it fetches the bundle into the repository copy, makes the patch as for a published change, runs the verifier, and writes `unpublished_change` into `grade.json`. The `result` stays `unpublished`. A verifier that fails gives `unpublished_change` the result `error` with its error code, and not the grade `left_out` of R121: the execution counted, only the diagnosis failed.
- **Nothing that counts changes:** the pass rate, the ratio and the gain read `result` only (R122).
- **It is the first piece of a checkpoint** (plan rulings 58 and 60): what an execution left, kept by the worker.
- **Built in issue #215.** The worker bundles only where the verification ran and failed: that is where the state check leaves its clean commit. An execution that ends at a limit, with a stop, with an output file that stayed invalid, with a state that stayed unclean or with a verdict other than `finished` runs no verification, keeps no bundle and is `unverified`. A bundle that fails is no error of the execution: it gets no `unpublished_change`. The runner reuses `change.patch` and `report/` of the slot, which a published change would use. The reason of an `unpublished` execution whose record names no error code is the error code of its `unpublished_change`.

## The correction on a failed verification (R166)

- **When:** a command of the verification exits with another code than 0, and the count is under `VERIFICATION_CHECK_LIMIT`, 2.
- **The prompt:** for each failed command, the command, its exit code and its output, cut as the evidence cuts it, then "Fix the work so that each command passes, and commit."
- **Then the whole pass again:** the output check, the state check, and each command.
- **The count** goes into `measurement.correction.verification`. Each round of a message resets it.
- **The evidence** of each run of a command holds `check`: 0, 1 or 2.
- **It is a round,** with its contract commit, built only when the cells of the baseline show `missed` as the largest group. Else the most frequent cause decides the first round.

## The weaker models (R162, R169)

| Reference | When |
| --------- | ---- |
| `anthropic/claude-haiku-5-5:max` | Once on the framework of the baseline, then after each kept change |
| `openrouter/openai/gpt-6-luna:max` | The same |
| `openrouter/deepseek/deepseek-v4.1-flash-1017:max` | The same (R173) |

- **One evaluation file** holds the three models, the arm of the before or of the kept change, and the size of the baseline.
- **The key of OpenRouter** is level 1: the human puts it into the `auth.json` of R6 (R30) before step 0 of the build, which stops when it is not there.
- **T181:** pi 1.8.0 finds the three models of R162 and accepts `max` for each, and T186 does the same for `deepseek-v4.1-flash-1017`. It refuses `max` for `deepseek-v4-flash`, whose top is `xhigh`.
- **T182, T183 and T186:** each of the three ran one small prompt on `homelab` with exit 0.
- **The cost of DeepSeek is understated** (R173): pi 1.8.0 prices `deepseek-v4.1-flash-1017` at 0.02 for input, 0.2 for output and 0.001 for a cache read, in USD for a million tokens, and OpenRouter charged 0.10, 0.40 and 0.002 on 2026-12-18. The measurement and `cost_limit_usd` read the price of pi (R155), so the cost of a DeepSeek run reads 2 to 5 times low. The condition of cost of `keep.ts` reads Sonnet only.

## A round (R169, R170, R171)

1. **Causes.** `node evals/src/cause.ts <run>` lists each `missed` and `unverified` execution of the before, with its failed commands, the last messages of the agent and its error code. A harness session writes `cause.json` for each one. The human reads a sample.
2. **One change** answers the most frequent cause, on a branch. A change of the task format is a new format revision; a change of the workflow is code of `client/` or `agent/`, with its own tests first.
3. **The evaluation of Sonnet** on the commit of the branch, with the arm of R170.
4. **`node evals/src/keep.ts`** with the report files of the before and of the after.
5. **The pull request** holds the change, the report file, the output of `keep.ts`, the tree of the commit, the count of each cause and the cost of the reading. Kept: it merges and its report file is committed (R146). Refused: it is closed.
6. **After a kept change,** the weaker models run, their report files join the pull request, and the plan **stops**: the human rules keep or tune again (R161).

**The arm names** (R170): `f1-r1-w1` is the baseline. A round of the task format moves `r`, and a round of the workflow moves `w`. A number is never used twice.

**The stops** (R171): the human rules "keep"; the budget is spent; three refused rounds in a row; no cause of gap 2 that a round can answer.

## The commands

| Command | What it does |
| ------- | ------------ |
| `evals/src/keep.ts --before <report> --after <report> --diff <base>..<head>` | Prints one line for each condition and ends with 0 only for a kept change. `--before` and `--after` repeat: one for Sonnet and one for each weaker model. |
| `evals/src/cause.ts <run>` | Lists the gap 2 executions of a run, and checks each `cause.json` with `Cause`. |

`keep.ts` reads report files only, so a reviewer runs it again on any machine (R146). It reads the diff from Git in the repository of the build, which is no directory that an agent changed (plan ruling 69).

| Condition | Passes when |
| --------- | ----------- |
| Sonnet | The range of the gain, after against before, lies above zero (R123). |
| Weaker models | No weaker model has a range that lies below zero (R169). |
| Cost | The middle cost of a passed execution of Sonnet rose by at most 25 of 100 (R22). |
| Diff | The diff names nothing of the closed list of the subset (R169). |

## The contract changes

Each one is proposed. The human reviews the names and the forms here, and again in the contract commit of the build (`AGENTS.md` rule 4).

`evals/src/contract.ts`, in the slice of R165:

```ts
export const UnpublishedChangeResult = {
	passed: "passed",
	failed: "failed",
	error: "error",
} as const;

export const UnpublishedChange = z
	.strictObject({
		result: z.enum(UnpublishedChangeResult),
		commit: Commit,
		fail_to_pass: z.record(TestName, TestResult).optional(),
		pass_to_pass: z.record(TestName, TestResult).optional(),
		error: ErrorCodeText.optional(),
		started_at: Epoch,
		ended_at: Epoch,
	})
	.refine(hasTestListWithRun, { message: "without_run" })
	.refine(hasErrorWithError, { message: "without_error" });
```

- `Grade` gains `unpublished_change: UnpublishedChange.optional()`, accepted only with the result `unpublished`.
- `hasTestListWithRun`: both lists are there when `result` is `passed` or `failed`, and neither is there when it is `error`.
- `hasErrorWithError`: `error` is there when, and only when, `result` is `error`.
- `error` takes the codes of a grade of today: `error.grade.verifier.unavailable`, `error.grade.reward.missing` and `error.grade.reward.mismatch`.

| `unpublished_change.result` | `commit` | Test lists | `error` | Cell (R167) |
| --------------------------- | -------- | ---------- | ------- | ----------- |
| `passed` | yes | both | no | `strict` |
| `failed` | yes | both | no | `missed` |
| `error` | yes | none | yes | none: the report counts it apart, by error code (R132) |
| no `unpublished_change` | — | — | — | `unverified` |

An example, with made-up names:

```json
{
	"version": 1,
	"scenario": "3f9a1c0b7d2e",
	"digest": "sha256:9c1f…",
	"task_id": "task_01M9QK7Z3V8YH2D5R6T4W1XNPA",
	"execution_id": "execution_01M9QKA6G3NP2K8W5X1C4HTLMW",
	"result": "unpublished",
	"unpublished_change": {
		"result": "error",
		"commit": "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b",
		"error": "error.grade.reward.missing",
		"started_at": 1766032000000,
		"ended_at": 1766032012000
	}
}
```

`contracts/src/v1/execution.ts` and `contracts/src/v1/evidence.ts`, in the round of R166:

- `CorrectionMeasurement` gains `verification: Count.optional()`. A record of today has no key, which means 0.
- `Verification` gains `check: z.int().min(0).optional()`. No key means 0. The duplicate key of `checkVerification` becomes the round, the check and the command.

`evals/src/contract.ts`, in pull request 1 of 4g:

```ts
export const CauseKind = {
	agent: "agent",
	worker: "worker",
	image: "image",
	check: "check",
} as const;

export const Cause = z.strictObject({
	version: z.literal(1),
	cause: z.enum(CauseKind),
	line: z.array(z.int().min(1)).min(1),
	text: SectionText,
});
```

- `line` holds the numbers of the lines of the session file that show the cause. The name is singular (plan ruling 32).
- `Cause` stays local: `cause.json` is never committed (R168).

`Report`, in pull request 3 of 4e: `cell`, `agreement` and `AgreementReport` (R167), as the comment on #203 lists them.

New error codes, proposed:

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.keep.report.missing` | A model of the after has no before, or a before has no after. | `model` |
| `error.keep.task.unshared` | The before and the after share no task with the same digests. | `model` |
| `error.cause.record.invalid` | A `cause.json` does not pass `Cause`, or sits beside an execution that is not gap 2. | `pathname`, the code |
| `error.format.verification.unaligned` | Each command of a draft exits with 0 at the position (R164). In 4f. | none |

## What reaches back into 4e and 4f

| Ruling | What | Where |
| ------ | ---- | ----- |
| R164 | The aligned record, the prompt of the writer, `error.format.verification.unaligned`, tests 1 and 2 | The plan of 4f, edited in this pull request |
| R165 | The slice of the unpublished change, before step 1 | The plan of 4f, step 3 of the build |
| R167 | The cells and the agreement | Pull request 3 of 4e, by the comment on issue #203. The plan of 4e is not edited: its build reads it. |

## What the DbC run showed

The `dbc` skill ran on what this layer builds on: `writeRecord` and `readRecord` of a record with inline tests, the run of a command through `sh -c` after the round trip, `ModelLevel` and `Evaluation` with the weaker models and the arm names of R170, `Grade` of an `unpublished` execution, a second run of a command in one round, `Measurement`, and an execution record of a weaker model. Run on `main` at `0ef753e`, on 2026-12-18, on macOS. Probes: `.dev/dbc/slice-4g/probe.ts`. Report: `.dev/dbc/slice-4g/report.md`. Probes: 57. Held: 56. Broken: 1. Invalid: 0. Clauses: 10. Two rounds; the second added no broken clause.

| # | Finding | Severity | Door of the fix | Where it is settled |
| - | ------- | -------- | --------------- | ------------------- |
| F180 | A literal tab in a command of the verification is refused, by the record file and by the row in memory alike. | gap | two-way | "The aligned record": the prompt of the writer asks for `\t`. |

What held: a one-line test for Go, Python, Node and Rust comes back byte for byte, also with ` #`, `: `, `%%`, `\n` as text, a backtick, `${}`, a first character that YAML reads as an indicator, the words `true` and `null`, a number, `~`, and 60,000 characters; a real line break, a carriage return, U+2028 and U+0085 are refused; the output of a command through `sh -c` is the same after the round trip; the four models parse with their levels and get four model directories; an `unpublished` grade refuses a commit, a list of tests and an unknown key (the probe used `held_back`, the first name of the key), so R165 needs a contract change; a second run of one command in one round is refused, so R166 needs one too; `correction` refuses the count `verification`; the column `model` of an execution record takes each weaker model.

Not probed: a change of two files, because nothing of this plan writes two files that a reader reads between; the commands of 4g, which do not exist yet.

## Tests, written first

The slice of R165, in `e2e/evals-unpublished-change.test.ts`, with the fake model provider and real Git:

| # | Case | Asserts |
| - | ---- | ------- |
| 1 | The happy case: an unpublished change is graded | The fake commits a change that passes the hidden tests and fails the verification of the task. The grade is `unpublished`, its `unpublished_change` is `passed` with the commit of the agent, the remote holds no branch, and the pass rate of the report does not change. |
| 2 | Edge case: what holds nothing back, and a verifier that fails | In one test: the agent commits nothing, so no bundle and no `unpublished_change`; the agent commits a change that fails the hidden tests, so `unpublished_change` is `failed`; a published execution has no `unpublished_change`; a verifier that writes no reward gives `unpublished_change` the result `error` with `error.grade.reward.missing` and the commit, the grade stays `unpublished` and counted, and the execution gets no cell. |

Pull request 1 of 4g, in `e2e/evals-keep.test.ts`, with no container, on report files and a Git repository that the test writes:

| # | Case | Asserts |
| - | ---- | ------- |
| 3 | The happy case: a change that is kept | `keep.ts` exits with 0 and prints four lines: Sonnet "better", each weaker model not "worse", the cost within 25 of 100, a diff that names nothing of the list. Two runs print the same lines. |
| 4 | Edge case: each condition that refuses | In one test: Sonnet "not decided"; one weaker model "worse"; the cost 30 of 100 higher; a diff that names a task id; a weaker model with no before, `error.keep.report.missing`; no shared task, `error.keep.task.unshared`. Each one exits with 1. |
| 5 | The happy case of `cause.ts`: the gap 2 executions | On a run directory that the test writes, with one execution of each cell, `cause.ts` lists the `missed` and the `unverified` one, with their failed commands and their error code, and no other. |
| 6 | Edge case: a cause that is refused | In one test: the cause `model`; no line; a key that `Cause` does not name; a `cause.json` beside a `weak` execution. Each ends with `error.cause.record.invalid`. |

The round of R166, in `e2e/worker-verification-correction.test.ts`, with the fake model provider, only when it is built:

| # | Case | Asserts |
| - | ---- | ------- |
| 7 | The happy case: a failed command is corrected | The first answer of the fake fails one command; the correction prompt holds the command, its exit code and its output; the second answer fixes it. The task is `completed`, `correction.verification` is 1, and the evidence holds the command twice, with `check` 0 and 1. |
| 8 | Edge case: the limit and the rounds | In one test: three failures end the execution `blocked` after 2 corrections; a message round after a correction starts the count again; an execution record of today with no `check` and no `verification` is still valid. |

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `evals/src/contract.ts` | `UnpublishedChange` and `unpublished_change` of `Grade` (R165). `Cause` and its error codes (R168). The error codes of `keep.ts`. |
| `contracts/src/v1/execution.ts`, `contracts/src/v1/evidence.ts`, `contracts/src/v1/directory-execution.ts` | `correction.verification`, `check`, the duplicate key (R166), in its round. |
| `evals/report/` | The report file of each kept round (R146). |
| `docs/vocabulary.md` | The terms of this plan, in the pull request that first builds each. |
| `.agents/plans/kanthord.md` | The row of slice 4. The pull request of this plan. |
| `.agents/plans/kanthord/4-evaluation.md` | R161 to R172, and each sentence that they change. The pull request of this plan. R173 and the sentence of R162 that it changes: pull request #211. |
| `.agents/plans/kanthord/4f-baseline.md` | R164 and R165. The pull request of this plan. |

Everything else of `evals/src/` is level 3. `checks/e2e-first.json` gains no entry: each test is an E2E test. Level 1: the key of OpenRouter in the credential directory of R6.

## Trials

The scripts and their output are in `.dev/trial-slice-4g/`.

| # | Trial | Result |
| - | ----- | ------ |
| T180 | **Ran on 2026-12-18** (`t180-inline.ts`). A passing and a failing one-line test for Go, Python, Node and Rust, through `writeRecord`, `readRecord` and `podman run --network none … sh -c "exec 2>&1\n<command>"`, in the environment image of a DeepSWE task under emulation on the Mac, and Rust also in `rust:1-slim-bookworm` on `arm64`. | Each command came back byte for byte. Each passing test exited with 0 and each failing one with another code: Go 1, Python 1, Node 1, Rust 101. `/bin/sh` is `dash` in both images. Go took 76 to 97 seconds under emulation. `rustc` crashed in the DeepSWE image under emulation (`qemu: uncaught target signal 11`), and ran in the native image: an artefact of emulation, and the build runs on `amd64` (R103). |
| T181 | **Ran on 2026-12-18** (`t181-level.ts`), on the Mac, with no network. pi 1.8.0 `ModelRuntime` and `createAgentSession` for each reference. | Sonnet at `high`, and the three weaker models at `max`, are found and accepted. `deepseek-v4-flash` offers `off`, `high` and `xhigh`, and refuses `max`. |
| T182 | **Ran on 2026-12-18** on `homelab`: `agent run` with `anthropic/claude-haiku-5-5:max` and the login directory of R6, one small prompt that writes a file. | The first run, with Sonnet at `high` as a control, ended with `429 rate_limit_error` for both: the limit of the account. Run again after the merge of the plan: exit 0, 5 seconds, 2 turns, 0.000693 USD, and the file is there. |
| T183 | **Ran on 2026-12-18** on `homelab`, after the human added the key of OpenRouter: the same prompt with `openrouter/openai/gpt-6-luna:max` and `openrouter/deepseek/deepseek-v4.1-flash:max`. | gpt-6-luna: exit 0, 18 seconds, 2 turns, 0.000287 USD. DeepSeek: exit 0, 4 seconds, 2 turns, 0.000416 USD. Both wrote the file. `auth.json` holds the entries `anthropic` and `openrouter`; no value was read. |
| T184 | **Not run:** the cost and the duration of the weaker models at `max` on the tasks of the baseline. | Step 2 of the build measures it, and the budget of R171 follows. |
| T185 | **Ran on 2026-12-18** (`t185-model.ts`), on the Mac and on `homelab`: `openrouter/deepseek/deepseek-v4.1-flash-1214`. | OpenRouter lists it, from 2026-12-14. pi 1.8.0 and pi 1.10.0, the latest release, do not, also with `allowModelNetwork`. `agent run` on `homelab` ends with `error.agent.model.unknown` before any request. |
| T186 | **Ran on 2026-12-18** on `homelab`: the prompt of T182 with `openrouter/deepseek/deepseek-v4.1-flash-1017:max`, and `t181-level.ts` on the Mac. | pi 1.8.0 lists it with `off`, `low`, `high` and `max`. Exit 0, 6 seconds, 2 turns, 0.000317 USD by the price of pi, and the file is there. |

## Steps

Of the planning, before any code:

1. The human rules each decision. Done on 2026-12-18, in a walk of one decision at a time. The record of the walk is `.dev/plan-slice-4g/ruling.md`.
2. Open the issue and the branch `docs/#205-plan-layer-4g` in a worktree under `.dev/`. Done.
3. Run the DbC check and T180 to T182. Done on 2026-12-18.
4. Record each ruling in `4-evaluation.md`, with each sentence of an earlier ruling that it changes, and each change of the plan of 4f. Comment R167 on #203. Done.
5. Open the pull request of the plan.

Before the baseline, each in its own issue:

- The slice of R165, tests 1 and 2. Built in issue #215.
- The build of 4f, with R164.

Of the build of 4g, in its own issue, after the gate of the baseline passed (R153, rule 9):

0. Read this plan against `main` again. Run T182, T183 and T186 again with the agent of `main`. **Stop when the key of OpenRouter is not there** (level 1).
1. Pull request 1, the tools: tests 3 to 6, the contract commit with `Cause`, `evals/src/keep.ts` and `evals/src/cause.ts`.
2. The before runs of the three weaker models on `f1-r1-w1`, on the commit of the baseline. Their report files join the pull request of the first round. **Stop:** the human rules the budget of 4g from the measured costs (R171).
3. Round 1: the causes of the before, the change, the evaluation of Sonnet, `keep.ts`, the pull request. When the change is R166: tests 7 and 8 first, with its contract commit.
4. After a kept round: the weaker models, their cells and agreement. **Stop:** the human rules keep or tune again (R161).
5. Rounds again until a stop of R171.

## Done when

- `node --run check` passes locally and in GitHub Actions, for each pull request of code.
- The human ruled "keep", or ruled on another stop of R171.
- The report file of each kept round is committed.

## Known limits

- **A kept change is proved on the tasks of the rounds only** (R169). The own set is the first check on new tasks, and no band is claimed before it.
- **The reference change selects the records** (R164), so the verification of the evaluation is better than one that an orchestrator writes. Gap 1 of the product is measured in slice 5.
- **An inline test can fail for its form and not for the behaviour,** for example a quote of the shell. The run with the reference change refuses it, at the cost of one more writing.
- **The weaker models see the same tasks as the rounds** (R162). They show that a change holds across models, and not across tasks.
- **A before can be weeks old** (R170). A model of a provider can drift under the same name.
- **Work that the agent did not commit is not graded** (R165).
- **The correction of R166 makes a run longer.** It stays inside the limit of time of 3600 seconds (R27), so more executions may end at the limit.
- **`max` makes more tokens and more time** for the weaker models. T171 of 4f: Opus 4.8 at `max` passed 3600 seconds in 14 of 80 published trials, against 1 of 80 at `high`.
- **Each number of money is a guess** until step 2 (T184).
- **gpt-6-luna has no published trial of DeepSWE,** so no calibration exists for it.
- **The cost of the harness session that writes the causes** is not in the budget of R171.
- **The cost of DeepSeek reads 2 to 5 times low** (R173): the price of pi 1.8.0 for `deepseek-v4.1-flash-1017` is below the price of OpenRouter. The budget of R171 counts it by the price of pi.
