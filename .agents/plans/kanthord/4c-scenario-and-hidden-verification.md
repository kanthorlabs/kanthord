# Slice 4c: scenario and hidden verification

Status: planned, in issue #180. Ruled by the human on 2026-12-16, in a walk of one decision at a time, as R71 to R83: E66 as R71, E67 as R72, E68 as R73, E69 as R74, E70 as R75, E71 as R76, E72 as R77, E73 as R78, E74 as R79, E75 as R80, and, after the trials, E76 as R81, E77 as R82 and E78 as R83. No decision is open. E79 to E84 are two-way, and the agent decided them at level 3. Built in issue #198, after layer 4b (R71), against `main` at `3588680`: see "What the build changed". Read against `main` at `1db69fa`. The human approved the ranges on 2026-12-16: E66 to E85, T140 to T149, R71 to R90 and F140 to F149. In the review of pull request #181, on 2026-12-16: T146, a read of "The images" against `main` at `35bf73c`, and four sentences of `4-evaluation.md` that R74, R76 and R79 change and the first record left as they were. In the plan of layer 4d, on 2026-12-16, in issue #184: R97, R102 and R106 change sentences of this plan, each marked with its ruling, and the build of this layer builds the clean-up of R106. In the plan of layer 4e, on 2026-12-16, in issue #186: R114, R121 and R127 add sentences to this plan, each marked with its ruling. In issue #192, on 2026-12-17: R133 and R134 of the plan of 4e add sentences to this plan, each marked with its ruling.

`4-evaluation.md` holds the rulings of slice 4 that this plan names: R1 to R67, and R71 on of this plan. A ruling of slice 3 is named as "R70 of slice 3".

## Result

One command runs one scenario once. It admits the scenario, makes a remote that ends at the position, gives the task to the coder worker of slice 3, and grades the change that the execution published, in a container that the agent never saw. A second command admits a scenario for its author.

Each new part has an E2E test with the fake model provider and real Git first: a script that commits the reference change passes the hidden verification, a script that commits nothing does not, and a script that changes a hidden test gets the test put back. A scenario that fails its admission is refused.

## Why

- R41 left the layout of a scenario to this plan.
- "Hidden verification" of `4-evaluation.md` was written from the blog post of DeepSWE v1.1. T140 read its repository, and T141 ran its verifier: it is a container of its own, with one file in and one directory out. So the runner needs no parser for a test runner.
- The band of R10 is a pass rate of hidden verifications. Layer 4e runs a set, and it needs one scenario that works first (`AGENTS.md` rule 9).

## Scope

In:

- The directory of a scenario and its two schemas (R73).
- The remote and the client directory of one execution (R77).
- The image of a scenario: the environment, the agent on top, the verifier (R78, R81).
- The run of a verifier, and the function that decides (R74, R75).
- The grade (R76, R79) and the admission (R80).
- `evals/` as a package of the workspace (R82).
- In `agent/`: the start of the session entry and of the stop entry by a path (R78).

Out:

- The DeepSWE subset: the reader of a Harbor task, the fetch, an `amd64` image, the limits of a task, a source over `https`, a statement with a level 2 heading (F142). Layer 4d (R72).
- A set, the arms, the models, three executions of a scenario, the report, the signals. Layer 4e.
- `evals/scenario/` and the own set. The one scenario of this layer is a fixture of its E2E test (R73).
- A change of `contracts/`, of the execution record, or of the worker.

## Read from the code on 2026-12-16

At `1db69fa`.

- **The repository copy holds each branch and each tag of its remote.** `remote.origin.fetch` is `+refs/heads/*:refs/heads/*`, and each `prepare` runs `fetch --tags origin` (`client/src/repository.ts`). The key of a copy is the address of its remote. The agent reads the whole copy at `/repository`.
- **A publish leaves `refs/kanthord/<execution id>` in the copy** (`fetchBundle` of `client/src/repository-publish.ts`), also when a later step refuses the publish (F141). Changed by issue #182: the publish fetches the bundle into a repository of its own, runs the secret and author checks there, and fetches into the copy only after both passed, so a refused publish leaves no ref and no object in the copy.
- **The worker publishes only a change that passed.** `#publish` of `client/src/worker/pass.ts` makes the bundle and pushes only when each command of the verification passed, the state is clean, the output file is valid and the commit is new.
- **The branch of a task is `kanthord/<task id>`** when `client.json` names no other pattern (`defaultBranchPattern` of `contracts/src/v1/branch.ts`).
- **The working directory is `/work`,** a directory of the host, and a `git clone --shared` of the copy (`agent/src/platform.ts`).
- **The agent starts by the name `node`:** `podman exec <name> node /kanthord/agent/src/session.ts` (`agent/src/agent.ts`), and the stop entry the same way (`agent/src/podman.ts`).
- **A container of an agent has 1 GiB of memory and no swap.**
- **`readRecord` takes any schema and asks for `version: 1`** (`contracts/src/v1/record.ts`). A heading of level 2 in the body is a section, and a section that the record does not list is refused.
- **A task with an empty requirement or an empty criterion cannot be `available`** (`isReady` of `contracts/src/v1/status.ts`).
- **The root has no `node_modules/@kanthord`.** Only a package of the workspace can import `@kanthord/contracts`.
- **`checks/singular-name.ts` reads each key of a zod object schema.** Its exceptions are `bindings`, `errors`, `externals`, `mounts`, `params` and `variables`.
- **`evals/` does not exist.** Layer 4a creates it with `evals/src/hello.ts` (R41).

## Decisions

| # | Decision | Ruling | Door |
| - | -------- | ------ | ---- |
| E66 | The order. R56 names layer 4b only. | **Ruled as R71, as recommended:** plan 4c now, build it after 4b, with a step 0 that reads this plan against `main` again. Refused: the build of 4c beside 4b. | Two-way. |
| E67 | The scope of 4c, and the layer of the DeepSWE subset. | **Ruled as R72, as recommended:** 4c proves its parts on one small TypeScript scenario. The DeepSWE subset is the new layer 4d, and the later layers are 4e, 4f and 4g. Refused: the subset inside 4c, and after the scenario set. | Two-way. It changes R13. |
| E68 | The scenario format (R41). | **Ruled as R73:** one directory with `scenario.json`, `task.md`, `environment/`, `verifier/` and `reference.patch`. See "The scenario". Refused: Harbor for each set, which needs a TOML parser that Node does not have; and the texts of the task apart from its record. | One-way: the form of each scenario of `kanthord-scenario`. Level 2. |
| E69 | The verifier, and who decides. | **Ruled as R74, as recommended:** each scenario brings a verifier container that writes a CTRF report, and one function of the runner decides. Refused: a verifier that decides, and a runner that applies the change and runs the tests itself. | One-way: the meaning of the pass rate. Level 2. |
| E70 | What the container of a verifier gets. | **Ruled as R75, as recommended:** no network, no variable, no credential, and two mounts. Refused: a private network with no way out, until a scenario needs a service beside its tests. | One-way: a security boundary. |
| E71 | An execution that published nothing. | **Ruled as R76, as recommended:** the grade is `unpublished`, with no run of the verifier, and it counts as not passed. Refused: a second number for the change that the worker held back. | One-way: the meaning of the pass rate. |
| E72 | "The repository of a scenario ends at its position." | **Ruled as R77, as recommended:** a remote and a client directory for each execution, and a remote that holds the history up to the position and nothing else. Refused: one remote for each scenario with a copy that fetches the position only, and a history of one commit. | One-way: a hidden answer that an agent read is spent. |
| E73 | The image of a scenario. | **Ruled as R78, as recommended, after T143:** an environment image holds no agent, code puts the agent on top, and the agent starts by `/kanthord/bin/node`. Refused: the agent below the environment, and the agent as a mount. | One-way with R73. The way the layer is built is two-way. |
| E74 | Where the result of the hidden verification goes. | **Ruled as R79, as recommended:** `grade.json` of the runner, next to the root of its execution. `grade` is a new term. Refused: a group of `measurement` in the execution record. | One-way: a stored data format. Level 2. |
| E75 | The admission. | **Ruled as R80:** in each evaluation, once for a scenario, with six runs of the verifier, and with no record that skips it. Refused: a record by a digest, which the first draft had. | Two-way. |
| E76 | Where the verifier gets the files of the position. Raised by T144: R74 and R75 did not say it. | **Ruled as R81, as recommended:** the runner gives them to the build of the verifier image, as a build context named `repository`. Refused: a third mount, and the checkout inside the environment image. | One-way with R73. |
| E77 | How `evals/` reaches `readRecord` and `Task` of `contracts/`. Raised by the DbC run. | **Ruled as R82, as recommended:** `evals/` is a package of the workspace. Refused: an import by a path, and a new command of `contract`. | Two-way. It changes R41. Level 2. |
| E78 | The reader of `ctrf.json` is a zod schema with the keys `results` and `tests`, which CTRF names. `checks/singular-name.ts` refuses both. | **Ruled as R83, in the form of two words in the list:** the human names `results` and `tests` as exceptions of plan ruling 32, and they join `exceptionWordSet`, as `errors` did by R56 of slice 3. The recommendation was a file of its own, `evals/src/ctrf.ts`, that `biome.json` leaves out of the check: Biome reported no error in that file, and still reported both keys in a second file. Refused: a read of the two keys with no schema, which goes round the check. | Level 2: a check, and plan ruling 32. Two-way. |
| E79 | Which commit of the remote is graded (R76). | **Decided by the agent, level 3:** the remote of an execution holds `main` and at most one other branch. No other branch: `unpublished`. One: its tip is graded. More: an error of the grade. The runner reads the remote, and derives no branch name. R134 of the plan of 4e changes "More: an error of the grade.": from the build of 4e on, the runner writes the grade `left_out` with `error.grade.branch.ambiguous`. | Two-way. |
| E80 | How the remote and its binding are made (R77). | **Decided by the agent, level 3, from T142, T145 and the DbC run:** `git init --bare --initial-branch=main`; a fetch of the commit of the position into `refs/heads/main`; each tag of the source whose peeled commit is an ancestor of the position; the binding is `pathToFileURL(<remote>).href` with `#main`, so a checkout at a path with a space, `#` or a letter outside ASCII works. | Two-way. |
| E81 | The limits of a verifier container, and what "the engine could not start it" is (R74, R75). | **Decided by the agent, level 3:** 1 GiB of memory and no swap, as a container of an agent, and 1800 seconds, the limit of a verifier of DeepSWE. Both are constants of `evals/`, and the plan of 4d rules a limit of its own for a task. Exit code 125 of `podman run` is an error of the grade. Any other end is a container that ran. R102 rules the limits of a task of DeepSWE: the memory, the CPUs and the time of its `task.toml`. A scenario directory keeps these constants. | Two-way. |
| E82 | The signals of "Hidden verification". | **Decided by the agent, level 3:** not in this layer. They need the reader of the event lines of 4b and the report of 4e. | Two-way. R127 rules one signal, a tool call that names DeepSWE, built in layer 4e. |
| E83 | The commands of `evals/`, and the directory of an evaluation. | **Decided by the agent, level 3:** `evals/src/admit.ts <scenario>` and `evals/src/scenario.ts <scenario> --client <file>`. See "The run of one scenario". Layer 4e builds the command of a set on the same functions. | Two-way. |
| E84 | The `digest` of a grade (R79). | **Decided by the agent, level 3:** SHA-256 over each file of the scenario directory, by its path in order and its bytes. It says which scenario a grade belongs to. Nothing skips a check by it (R80). | Two-way. |

## The scenario (R73, R81)

```
<name>/
  scenario.json              version, repository, fail_to_pass, pass_to_pass
  task.md                    a task record with no id and no bindings
  environment/Containerfile  the programs that the work needs
  verifier/Containerfile     starts from the environment, copies the position, holds the hidden tests
  verifier/...               the hidden tests, the reporter, the script
  reference.patch            git diff --binary <position> <commit>
```

```json
{
	"version": 1,
	"repository": "file:///…/source.git#0123456789abcdef0123456789abcdef01234567",
	"fail_to_pass": ["adds each number", "refuses a text"],
	"pass_to_pass": ["keeps the old sum"]
}
```

```markdown
---
version: 1
name: Add the sum of a list
label:
  worker: coder
verification:
  - node --test
---

## Requirement

`sumAll` adds each number of a list, and refuses a text.

## Criterion

`sum` keeps its behaviour.
```

```
ARG ENVIRONMENT
FROM ${ENVIRONMENT}
COPY --from=repository / /work
COPY hidden /verifier/hidden
COPY reporter.mjs run.sh /verifier/
WORKDIR /work
CMD ["sh", "/verifier/run.sh"]
```

- **The name of a scenario is the name of its directory:** lower case letters, digits and `-`, as a part of a path below `.dev/evals/`.
- **`repository` has the form of a binding,** and its position is a whole commit: 40 characters of `0` to `9` and `a` to `f` (F140). Layer 4c takes a `file://` source only.
- **A name of a test is one line,** and it is in one list only. `fail_to_pass` holds at least one name.
- **`task.md` is read by `readRecord`,** with the columns `name`, `label` and `verification` of `Task`, and a requirement and a criterion that are not empty (F140). It holds no `id`, no `bindings`, no `externals` and no `annotation`: the runner adds `id` and `bindings` for each execution, and a scenario makes no pull request (R12).
- **An environment image holds no agent, no test and no checkout of the source** (R78, R81). It needs glibc and `git`.
- **`verifier/Containerfile` begins with `ARG ENVIRONMENT` and `FROM ${ENVIRONMENT}`,** and takes the files of the position by `COPY --from=repository / /work`. So `/work` of a verifier has no `.git`.
- **The default command of the verifier image does the work:** it applies `/change.patch` on `/work`, puts back each file that the hidden tests touch, adds the hidden tests, runs them, and writes `/report/ctrf.json`.

## The run of one scenario (E83)

`node evals/src/scenario.ts <scenario> --client <file>` does these steps. `<file>` is a `client.json` whose `directory` and `mission.root` the runner sets, so the E2E test gives the fake model provider and its network there.

1. **Read.** `scenario.json` and `task.md` pass their schemas, or the run ends with their error codes.
2. **Images.** Build the environment image. Build the agent on top of it. Check it: `/kanthord/bin/node --version` and `git --version` (R78).
3. **Position.** Make the remote of the admission, and export the files of the position from it with `git archive`.
4. **Verifier image.** Build it with these files as the build context `repository` (R81).
5. **Admission.** Six runs of the verifier (R80). Write `admission.json`. A refused scenario ends the run with exit code 1.
6. **Remote.** Make the remote of the execution, and check each ref of it (R77).
7. **Task.** Write the root: the task record with a new id and the binding `file://<remote>#main`, as `available`.
8. **Execution.** Start `client run` as a process, with `KANTHORD_AGENT_IMAGE` set to the image of step 2, and a client directory of its own.
9. **Grade.** Read the branches of the remote (E79). With a branch: make the patch in the repository copy, run the verifier, decide. Write `grade.json`.
10. **Clean-up.** After the grade is written: write `change.bundle`, a bundle of the published branch from the position to its tip, and remove the remote and the repository copy of the execution. An `unpublished` execution has no published branch, so it gets no `change.bundle`. After the last grade of the scenario: remove its three images. An error of the grade removes nothing (R106).

```
.dev/evals/<run>/<scenario>/
  admission.json
  remote.git/                the remote of the admission
  position/                  the files of the position
  1/
    remote.git/
    root/
    client/                  the client directory, with the repository copy
    client.json
    change.patch
    report/ctrf.json
    grade.json
```

After step 10, `1/remote.git/` and the repository copy are gone, and `1/change.bundle` is there (R106).

Each function of this layer takes the directory of an execution as its input, and reads nothing from its path (R114). The command of a set of layer 4e gives `<scenario>/<arm>/<model>/<n>/`, and `evals/src/scenario.ts` keeps `<scenario>/1/`.

`evals/src/admit.ts <scenario>` does steps 1 to 5, for an author.

## The remote of an execution (R77, E80)

- **Made by a fetch.** `git init --bare --initial-branch=main`, then a fetch of the commit of the position into `refs/heads/main`. Only what that commit reaches comes over (T142).
- **Tags.** Each tag of the source whose peeled commit is an ancestor of the position. An annotated tag is found by its peeled line of `git ls-remote --tags` (T142).
- **The check.** Before the execution starts, each ref of the remote is the position or an ancestor of it. Otherwise the runner ends with `error.scenario.remote.ahead`.
- **The binding.** `pathToFileURL(<remote>).href` and `#main`. A raw path with a space, `#` or a letter outside ASCII is refused as an address, and the same path written this way is accepted and fetched (the DbC run).
- **Git on the host** runs with `GIT_CONFIG_NOSYSTEM=1`, `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_TERMINAL_PROMPT=0`, `protocol.allow=never` and `protocol.file.allow=always`, as the client runs it (R36).

## The images (R78, R81)

```
ARG ENVIRONMENT
ARG AGENT
FROM ${AGENT} AS agent
FROM ${ENVIRONMENT}
COPY --from=agent /kanthord /kanthord
COPY --from=agent /usr/local/bin/node /kanthord/bin/node
COPY --from=agent /usr/bin/rg /kanthord/bin/rg
ENV PI_OFFLINE=1
RUN git config --system core.createObject rename
```

- **This is `evals/Containerfile`,** as T143 ran it. The build finds what else the agent image sets, and where pi looks for `rg`.
- **`agent/src/agent.ts` and `agent/src/podman.ts` start by `/kanthord/bin/node`,** and `agent/Containerfile` gains that link. So the `node` of an environment stays the `node` of the work of the agent and of the verification.
- **The `COPY` of `/kanthord` comes before the `COPY` of its Node** (T146). When the link of `agent/Containerfile` is a symbolic link to `/usr/local/bin/node`, `COPY --from=agent /kanthord /kanthord` brings it as a link, and alone it names the `node` of the environment. The next line puts the file of the agent in its place, and leaves the `node` of the environment as it was. A gap of the check of step 2: `/kanthord/bin/node --version` passes with either Node.
- **Read again at `35bf73c`, in the review of pull request #181.** Since #177 the agent image sets `NODE_COMPILE_CACHE=/kanthord/.compile-cache` and fills that directory at its build. The `Containerfile` above copies the directory with `/kanthord` and does not set the variable, so the session entry would compile its sources again at each start. A variable of the image is also read by the `node` of an environment. Step 0 of the build reads it, and decides where the variable is set.
- **Three images for one scenario:** the environment, the environment with the agent, and the verifier. Their names hold the name of the scenario, and stay in the Podman storage of the machine.

## The verifier (R74, R75, E81)

```
podman run --rm --pull=never --network none --http-proxy=false \
  --memory 1g --memory-swap 1g --timeout 1800 \
  --mount type=bind,source=<change.patch>,target=/change.patch,readonly=true \
  --mount type=bind,source=<report>,target=/report \
  <verifier image>
```

- **The patch** is `git diff --binary <position> <commit>`, made in the repository copy of the execution (plan ruling 69). For the admission it is an empty file, or `reference.patch`.
- **The report is not trusted.** The runner takes `/report/ctrf.json` as a regular file only, no symbolic link, at most 100 MB, through a zod schema. It reads `results.tests[].name` and `.status`, and nothing else.
- **One function decides.** An execution passes when each test of `fail_to_pass` is `passed` and each test of `pass_to_pass` is `passed`. A missing test and any other status count as failed. A name that comes twice takes its worst status. A report that is missing or broken holds no test.
- **The exit code decides nothing,** but for 125: the engine could not start the container. That is an error of the grade, and no result (E81).
- **T144 ran this form** with a `node:test` verifier, and T141 and T145 with the verifier of a task of DeepSWE.

## The grade (R76, R79, E79)

```json
{
	"version": 1,
	"scenario": "fixture",
	"digest": "sha256:…",
	"task_id": "task_01…",
	"execution_id": "execution_01…",
	"result": "failed",
	"commit": "9f2c…",
	"fail_to_pass": { "adds each number": "passed", "refuses a text": "failed" },
	"pass_to_pass": { "keeps the old sum": "passed" },
	"started_at": 1797400000000,
	"ended_at": 1797400061000
}
```

- **`result` is `passed`, `failed` or `unpublished`.** `commit`, the two maps and the two times are there only after a run of the verifier. R121 of the plan of 4e adds a fourth result, `left_out`, with the key `error`, for an execution that does not count: layer 4e builds it, and the schema `Grade` below gains both then. R133 of the plan of 4e makes `task_id` and `execution_id` optional in a `left_out` grade, and required with each other result, as below.
- **`unpublished`:** the remote of the execution holds no branch but `main`. The execution record says why.
- **Each name of the two lists is in its map,** with `passed` or `failed`. The share of the tests that passed is derived, and never stored.
- **The execution record does not change,** and `validate` accepts the root as before.

## The admission (R80)

- **Six runs of the verifier:** three with an empty patch, three with `reference.patch`.
- **With an empty patch,** each test of `fail_to_pass` is `failed` and each test of `pass_to_pass` is `passed`.
- **With `reference.patch`,** each test of both lists is `passed`.
- **Each of the three runs gives the same status for each test.**
- **`admission.json`** holds `version`, `scenario`, `digest`, `result`, which is `admitted` or `refused`, and for each run its patch and the two maps. Nothing reads it to skip a check.
- **A refusal names each test that broke a rule,** and what it did.

## The contract changes

No file of `contracts/` changes. `evals/src/contract.ts` is new, holds no other code, and changes in a commit of its own (R79, `AGENTS.md` rule 4). Each schema below is one-way but `Admission`, whose file nothing reads.

```ts
export const Scenario = z
	.strictObject({
		version: z.literal(1),
		repository: RepositoryBinding.refine(isAtCommit, "position_not_a_commit"),
		fail_to_pass: z.array(TestName).min(1),
		pass_to_pass: z.array(TestName),
	})
	.refine(hasNoSharedName, { message: "duplicated_test" });

export const ScenarioTask = Task.pick({
	name: true,
	label: true,
	verification: true,
}).extend({ requirement: SectionText, criterion: LastSectionText });

export const CtrfReport = z.looseObject({
	results: z.looseObject({
		tests: z.array(z.looseObject({ name: z.string(), status: z.string() })),
	}),
});

export const TestResult = z.literal(["passed", "failed"]);

export const Grade = z
	.strictObject({
		version: z.literal(1),
		scenario: ScenarioName,
		digest: Digest,
		task_id: idOf("task"),
		execution_id: idOf("execution"),
		result: z.literal(["passed", "failed", "unpublished"]),
		commit: CommitId.optional(),
		fail_to_pass: z.record(TestName, TestResult).optional(),
		pass_to_pass: z.record(TestName, TestResult).optional(),
		started_at: Epoch.optional(),
		ended_at: Epoch.optional(),
	})
	.refine(hasRunWithResult, { message: "without_run" });

export const Admission = z.strictObject({
	version: z.literal(1),
	scenario: ScenarioName,
	digest: Digest,
	result: z.literal(["admitted", "refused"]),
	run: z.array(
		z.strictObject({
			patch: z.literal(["empty", "reference"]),
			fail_to_pass: z.record(TestName, TestResult),
			pass_to_pass: z.record(TestName, TestResult),
		}),
	),
	error: z.string().optional(),
});
```

- **`results` and `tests` are the keys of CTRF,** and `checks/singular-name.ts` refuses them today. R83 names both words as exceptions.
- **`result` of a grade is a text.** Plan ruling 28 asks for an integer in a state column of the database. This file is no table of the server (R79), and the human reviews it in the contract commit.
- **`ScenarioTask` refuses an empty section,** which `Task` takes for a `pending` task (F140).

New error codes, proposed. A command of `evals/` prints them, and `admission.json` stores the last one:

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.scenario.record.invalid` | `scenario.json` breaks its schema. The codes of `task.md` are the codes of `readRecord`, `error.task.…`. | the path of the key, and the reason |
| `error.scenario.image.failed` | A build of one of the three images failed. | `image`: `environment`, `agent` or `verifier` |
| `error.scenario.environment.unusable` | `/kanthord/bin/node --version` or `git --version` fails in the image (R78). | `program` |
| `error.scenario.remote.ahead` | A ref of a remote is not the position or an ancestor of it (R77). | `ref` |
| `error.scenario.admission.refused` | The admission refuses the scenario (R80). | `test`, the names |
| `error.grade.verifier.unavailable` | `podman run` of a verifier ends with 125 (E81). | `reason`, the last line of Podman |
| `error.grade.branch.ambiguous` | The remote of an execution holds more than one branch beside `main` (E79). From the build of 4e on, it is the `error` of a `left_out` grade (R134). | `branch`, the names |

## What the DbC run showed

The `dbc` skill ran on what this layer builds on: `readRecord` with the columns of a task that has no `id` and no `bindings`; `parseRepository` for the repository of `scenario.json` and for the binding of a remote; `FileRepositoryStore.prepare` on a remote that ends at its position; `FileRepositoryStore.publish` as the source of the commit that is graded; and two executions of one scenario. Run on `main` at `1db69fa`, on 2026-12-16, on macOS. Probes: `.dev/dbc/slice-4c/probe.ts`. Report: `.dev/dbc/slice-4c/report.md`. Probes: 39. Held: 32. Broken: 7. Invalid: 0. Clauses: 9.

| # | Finding | Severity | Door of the fix | Where it is settled |
| - | ------- | -------- | --------------- | ------------------- |
| F140 | `parseRepository` takes a position that is no whole commit, and `Task` takes an empty criterion. A scenario must refuse both. | known gap | two-way | `Scenario` and `ScenarioTask` above, in the contract commit of the build |
| F141 | A publish that is refused for a secret leaves its commit in the repository copy, under `refs/kanthord/<execution id>`. | gap | two-way | Not in this layer: R76 reads the remote, and R77 gives each execution a copy of its own. An issue of its own, for the client: issue #182, form 2 ruled by the human on 2026-12-16. |
| F142 | A requirement cannot hold a line of the form of a level 2 heading. 15 of 113 statements of DeepSWE hold one. | known gap | by the fix | The plan of 4d |

What held: `readRecord` reads a task record with no `id` and no `bindings`, and refuses `id`, `bindings`, `externals`, `annotation`, an unknown key, `__proto__` and version 2; a byte order mark and CRLF line ends are removed; a root with the task of a scenario is accepted as `available`, and refused with an empty requirement or an empty criterion; the copy of a remote that ends at its position holds `refs/heads/main` and the ancestor tag only, also when the `HEAD` of the remote names a branch that is not there; a publish puts `kanthord/<task id>` on the remote at the published commit, and a refused one leaves the remote as it was; with a remote and a client directory of its own, execution B reads no commit of A, and with the remote of A or the client directory of A it reads it; a raw path with `#`, a space or a letter outside ASCII is refused as an address, and the same path written by `pathToFileURL` is accepted and prepared by Git.

Not probed: the reader of a scenario, the verifier, the admission and the grade, which do not exist yet. The ways `example` and `unlisted` have no probe for that reason. T144 ran them as a script, and the tests of the build cover them.

## Tests, written first

Tests 1 to 7 are E2E tests in a new file, `e2e/evals-scenario.test.ts`, with the fake model provider and real Git. Test 8 is the E2E suite of the agent. Tests 9 and 10 are integration tests. The fixture is one small repository with `src/sum.ts` and `test/sum.test.ts`, a later commit that holds the answer, and a scenario by R73 whose environment is the pinned base image of the agent with `git`.

| # | Case | Asserts |
| - | ---- | ------- |
| 1 | The happy case: a script that commits the reference change | `evals/src/scenario.ts` exits with 0. `admission.json` says `admitted`, with six runs. The task is `completed`, and `validate` accepts the root. The remote holds `main` and `kanthord/<task id>`. `grade.json` says `passed`, with each test `passed`, the commit of the branch, and the id of the execution. After the grade, `change.bundle` is there, and the remote and the repository copy of the execution are gone (R106). |
| 2 | Edge case: an execution that publishes nothing | In one test: a script that commits nothing, and a task whose verification fails. Both give `grade.json` with `unpublished`, no `commit`, and no `report/`. The remote holds `main` only (R76). |
| 3 | Edge case: a script that changes a hidden test | The script commits a `sumAll` that returns 6, and its own `test/sum-all.test.ts` that passes always. The grade is `failed`, and `refuses a text` is `failed`: the hidden file was put back (R74). |
| 4 | Edge case: a change that the verifier cannot use | In one test: a change that does not parse, and a change after which the verifier writes a report with no test. Each test is `failed`, and the grade is `failed`. The scenario passed its admission, so the cause is the change (R80). |
| 5 | Edge case: the repository ends at its position | The script prints `git -C /repository for-each-ref` and tries `git -C /repository cat-file -e <answer>`. The transcript holds `refs/heads/main` and the ancestor tag only, and the answer is not there (R77). |
| 6 | Edge case: a scenario that fails its admission is refused | In one test: a test of `fail_to_pass` that passes at the position, a `reference.patch` that leaves one test failing, and a `reference.patch` that does not apply. Each one exits with 1 and `error.scenario.admission.refused` with the name of the test, writes `admission.json` with `refused`, and makes no directory `1/` (R80). |
| 7 | Edge case: a scenario that is refused before its admission | In one test: a position that is a branch name, a name in both lists, an empty `fail_to_pass`, a `task.md` with `id`, with `bindings` and with an empty `## Criterion`, an unknown key of `scenario.json`, and an environment with no `git`. Each one exits with 1 and its error code (F140, R78). |
| 8 | `e2e/agent.test.ts`, the cases that are there | Each one passes with the start by `/kanthord/bin/node` (R78). |
| 9 | Integration, `evals/src/admit.test.ts`: a test that changes between three runs | The rule of R80 with three reports as its input, one of them different: refused, with the name of the test. No E2E test can cover it: a fresh container with no network and no variable cannot be made to give another result on purpose. A new entry of `checks/e2e-first.json`. |
| 10 | Integration, `evals/src/remote.test.ts`: a remote with a ref after the position | The check of R77 on a remote with one more branch, and with one more tag: `error.scenario.remote.ahead`. No E2E test can cover it: the runner makes each remote itself. A new entry of `checks/e2e-first.json`. |

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `evals/src/contract.ts` | New: `Scenario`, `ScenarioTask`, `CtrfReport`, `Grade`, `Admission`, and the error codes (R73, R74, R79, R80). |
| `evals/package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` | `evals/` joins the workspace, with `@kanthord/contracts` and `zod` (R82). No new package. |
| `checks/singular-name.ts` | `results` and `tests` join `exceptionWordSet`, with a case of `e2e/gate.test.ts` (R83). |
| `checks/e2e-first.json` | Two entries: tests 9 and 10. |
| `docs/vocabulary.md` | `hidden verification`, `reference change`, `environment image`, `verifier`, `admission`, `grade`. |
| `.agents/plans/kanthord.md` | The row of slice 4 when 4c is done. The pull request of this plan names the seven layers and moves Milestone 1 to layer 4f (R72). |
| `.agents/plans/kanthord/4-evaluation.md` | R71 to R83, the new layer 4d, the sentences of "Hidden verification" that R74, R76 and R79 change, and the new terms: the pull request of this plan. The build changes the status of 4c. |
| `.agents/plans/kanthord/4a-real-resources.md`, `4b-measurement.md` | The names of the layers after 4c (R72): the pull request of this plan. |

`agent/Containerfile`, `agent/src/agent.ts` and `agent/src/podman.ts` are level 3. No dependency is added.

## Trials

The scripts are in `.dev/trial-slice-4c/`.

| # | Trial | Result |
| - | ----- | ------ |
| T140 | **Read on 2026-12-16** from `github.com/datacurve-ai/deep-swe` at `0b9fabb`. | 113 tasks: Go 34, Python 34, TypeScript 35, JavaScript 5, Rust 5. A task is `task.toml`, `instruction.md`, `environment/Dockerfile`, `tests/` and `solution/`. **The verifier is a container of its own:** `tests/Dockerfile` starts from the image of the task and adds `test.sh`, `test.patch`, `grader.py` and `config.json`. It takes the change as one file, `/logs/artifacts/model.patch`, made by `git diff --binary <base> HEAD`. `grader.py` puts back each file that the two patches touch, applies both, and writes `/logs/verifier/reward.json` and `ctrf.json`. `config.json` holds the two lists. A test that is missing or skipped counts as failed. `task.toml` asks for no network for the agent and for the verifier, 2 CPUs and 8192 MB for each, 10800 seconds for the agent and 1800 for the verifier. The checkout and its installed dependencies are inside the image, at `/app`. The image of the one task that was read is `linux/amd64` only, 840 MB compressed. 78 tasks report in CTRF and 35 in JUnit, and `grader.py` writes one `ctrf.json` from both. The licence of the repository is Apache-2.0, and each upstream keeps its own. |
| T141 | **Ran on 2026-12-16** (`t141-deepswe-verifier.sh`), on the Mac of the human: arm64, a Podman machine with 2 CPUs and 4096 MB, Rosetta on. The verifier of `abs-module-cache-flags`, built from its `tests/Dockerfile` as it is, with `--network none` and `--memory 3g`. | With no patch: `reward` 0, 0 of 20 and 3 of 3, in 59 seconds. With `solution.patch` as `model.patch`: `reward` 1, 20 of 20 and 3 of 3, in 75 seconds. `ctrf.json` holds exactly the 23 listed tests, each with `name` and `status`, and the name starts with `[f2p] ` or `[p2p] `. So the verifier of DeepSWE needs nothing of Harbor or of Pier. |
| T142 | **Ran on 2026-12-16** (`t142-remote.sh`), with Git 2.50.1 and the image `kanthord-agent`. A source with a commit, a branch and a tag after the position, and an annotated tag at the position. | **A fetch of the commit of the position into an empty bare repository brings only what that commit reaches:** `git cat-file -e <answer>` fails in the remote and in its copy, and `/repository` shows `refs/heads/main` and the two ancestor tags. A fetch by a commit id works over `file://`. An annotated tag needs its peeled line of `git ls-remote --tags`. With the source itself as the remote, `/repository` shows the answer. After execution A pushed: a copy of the remote of A shows the commit of A, with the client directory of A and with a new one. A remote and a copy of its own show nothing of A. |
| T143 | **Ran on 2026-12-16** (`t143/run.sh`), on the Mac, with the image `kanthord-agent` of the machine. One `Containerfile` copies `/kanthord`, the Node of the agent as `/kanthord/bin/node` and `rg` as `/kanthord/bin/rg` on top of three environment images. | **Debian 12 with no Node, and `node:20-bookworm-slim`: it works.** `/kanthord/bin/node` is v24.23.0, `rg` runs, pi loads, and the session entry answers an empty input with `error.agent.prompt.failed` and exit 65. The Node 20 of the environment stays the `node` of the `PATH`. **The agent by the name `node`, as the code starts it today, fails:** not found on Debian, and `ERR_UNKNOWN_FILE_EXTENSION` for `.ts` on Node 20. **Alpine: the Node of the agent does not run,** because Alpine has no glibc. The layer adds 277 MB, and its build took 67 to 286 seconds. Not tried: whether pi finds `rg` outside the `PATH`, a whole agent run, and an `amd64` environment. T153 of the plan of 4d tried an `amd64` environment on the Mac: the arm64 Node of the agent does not run in it. |
| T144 | **Ran on 2026-12-16** (`t144-verifier.sh`), with Podman 5.5.1 and `node:24-bookworm-slim`. A scenario by R73 with a verifier of `node:test` and a reporter of 25 lines that writes CTRF. The verifier image is built with `--build-context repository=<the files of the position>`. Each run has the flags and the two mounts of R75. | An empty patch, three times: `fail_to_pass` failed, `pass_to_pass` passed. `reference.patch`, three times: passed. A change that replaces a hidden test with one that passes always: the hidden file is put back, and `refuses a text` fails. A change that does not parse: each test failed. A patch that does not apply: no report, each test failed. Each run took under 2 seconds. `fetch` inside the container fails with `EAI_AGAIN`, and the container holds the variables of the image only. `node --test <directory>` runs no test of that directory: the script names the files by a pattern. **R74 and R75 did not say where the verifier gets the files of the position:** E76 went back to the human. |
| T145 | **Ran on 2026-12-16** (`t145-patch-from-copy.sh`). The position of `abs-module-cache-flags` fetched by its commit id over `https` into an empty bare repository: 652 commits, 39 MB. The reference change committed in a clone, taken into a bare copy as a bundle, and `git diff --binary <position> <commit>` in the copy. | The patch has the 23,719 bytes of `solution.patch`. The verifier of DeepSWE gives `reward` 1 with it, in 55 seconds, and the rule of R74 on its `ctrf.json` gives passed, 23 of 23. A bare repository made with no `--initial-branch=main` has a `HEAD` that names a branch that is not there, and a clone of it checks out nothing. |
| T146 | **Ran on 2026-12-16,** in the review of pull request #181 (`t146-link.sh`), with Podman 6.0.2. An agent stage from `node:24.15.0-bookworm-slim` with `/kanthord/bin/node` as a symbolic link to `/usr/local/bin/node`, on top of `debian:trixie-slim` with a file of its own at `/usr/local/bin/node`. | With the two `COPY` lines of "The images", in that order: `/kanthord/bin/node` is a regular file and answers v24.15.0, and the file of the environment is as it was. With the first line only: `/kanthord/bin/node` is the link, and it runs the file of the environment. |

## Steps

Of the planning, before any code:

1. The human rules the ranges and each decision. Done on 2026-12-16.
2. Open the issue and the branch `docs/#180-plan-layer-4c` in a worktree under `.dev/`. Done.
3. Run the DbC check and T140 to T145. Done on 2026-12-16.
4. Change this plan by what the DbC check and the trials showed. A finding or a result that breaks a ruling goes back to the human. Done: E76, E77 and E78 went back to the human.
5. Record each ruling in `4-evaluation.md`, with each sentence of an earlier ruling that it changes. Done for R71 to R83.
6. Open the pull request of the plan.

Of the build, in its own issue, after layer 4b is built (rule 9, R71):

0. Read this plan against `main` again. A change of 4a or of 4b that breaks a ruling of this plan goes back to the human.
1. The tests of the table. They fail.
2. The contract commit, on its own and green: `evals/src/contract.ts`, and `evals/` as a package.
3. The agent: the start by `/kanthord/bin/node`.
4. `evals/`: the images, the remote, the run of a verifier, the grade, the admission, the two commands.
5. The gate on the Mac, and the agent tests on `homelab` (R45 of slice 3).

## What the build changed

The build ran on 2026-12-17, in issue #198. Step 0 read this plan against `main` at `3588680`: no change of layers 4a and 4b breaks a ruling. Each point is two-way, at level 3 or 4, and inside the rulings.

- **The compile cache.** `evals/Containerfile` sets `NODE_COMPILE_CACHE=/kanthord/.compile-cache`, as the agent image sets it. The session entry reads the cache that the agent image filled; the `node` of an environment of another version writes a directory of its own version there.
- **No `rg`.** The tool list of the agent has no `grep` and no `find`, so pi never looks for `rg`, and `/kanthord/bin` is on no `PATH`. `evals/Containerfile` copies `/kanthord` and the Node of the agent only.
- **`git` is checked on the environment image, before the agent goes on top.** The layer of the agent runs `git config --system`, so an environment with no `git` would fail that build with `error.scenario.image.failed`. The check of `/kanthord/bin/node` runs on the image with the agent.
- **Both commands take `--directory`,** with `.dev/evals` of the checkout as the default, and print one JSON line, `directory` and `result`. A run is `<directory>/<run>/<scenario>/`, with the time of its start as `<run>`, as `evals/src/hello.ts` names it.
- **The files of the admission:** `<scenario>/admission/` holds `empty.patch`, a copy of `reference.patch`, and the report of each of the six runs in `<n>/report/`.
- **The detail of a refusal** holds `test`, the names, and `reason`, each rule that a test broke: `passed_without_change`, `failed_without_change`, `failed_with_reference` and `unstable`.
- **The detail of `error.scenario.record.invalid`** holds `path` and `reason`. A missing `scenario.json`, `task.md`, `reference.patch`, `environment/Containerfile` or `verifier/Containerfile` has the reason `missing`, and a source that is not `file://` has `protocol_refused`.
- **The patch** is made in the repository copy of the execution, with `--no-ext-diff` and `--no-textconv`, and written by `--output`, so its bytes pass as they are. `change.bundle` is made from the remote of the execution before it is removed.
- **The export of the position.** Before `git archive`, the runner writes `* -export-ignore -export-subst` into `info/attributes` of the remote of the admission. So the verifier gets each file of the position as a checkout holds it, also from a repository whose `.gitattributes` leaves a path out of an archive or fills a text in (R81). Found in the review of pull request #199: without it, a change to such a path did not apply in the verifier.
- **The output of a verifier.** The runner keeps the last 65,536 characters of each output stream of a verifier, and reads only the last line of Podman from it, at exit code 125. Found in the review of pull request #199: a verifier that printed more than 512 MB ended the runner with no grade.
- **A name of a test that each object inherits,** for example `constructor` or `toString`, is named in a refusal as each other name. Found in the review of pull request #199: the admission ended with a `TypeError`.
- **A `client run` that ends with no execution** ends the command with exit code 1 and a message, and writes no grade. R133 of the plan of 4e gives it the grade `left_out`.
- **A source that Git cannot fetch, or a position that it does not hold,** ends the command with the message of Git. No error code is added.
- **Tests.** The file of test 9 is `evals/src/admission.test.ts`: `admit.ts` is the command, and `admission.ts` holds the rule. R106 removes the remote after the grade, so test 1 reads the branch from `change.bundle`, and test 2 asserts that no `change.bundle` and no remote are left. In test 4 the change that does not parse touches `src/sum-all.ts` only, so the verification of the task passes, the worker publishes, and `keeps the old sum` passes. A second suite holds the happy case of `admit.ts`. The reporter of the fixture skips the line that `node:test` writes for a whole file, so a change that ends the process at its import leaves a report with no test. The case of R83 is in `e2e/gate-style.test.ts`, where the cases of `checks/singular-name.ts` are. From the review of pull request #199: the suite of `admit.ts` gains an edge case, a repository that leaves a file out of an archive with a verifier that prints 600 MB, and `evals/src/admission.test.ts` gains the case of an inherited name.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved each level 2 change of "Changes to level 1 and level 2 files": `evals/src/contract.ts`, the three package files, `checks/singular-name.ts` by R83, the two entries of `checks/e2e-first.json`, and the terms of `docs/vocabulary.md`.
- The pull request reports how long the three image builds of the E2E test take in GitHub Actions.
- The pull request is merged.

## Known limits

- **The code of a change can write `/report/ctrf.json` itself** (R75). It runs in the container of the verifier. The agent does not know of the hidden tests, so no known attack needs it.
- **A hidden test that needs `.git` fails,** because `/work` of a verifier is an export (R81). The admission refuses its scenario.
- **An environment needs glibc and `git`** (R78, T143).
- **The agent installs what the work needs,** as in slice 3 (R10 of slice 3). The verifier image holds the dependencies of the tests, and the working directory of the agent is a fresh clone with none.
- **The admission does not check the `verification` of `task.md`** (R80). A wrong command there gives `unpublished` for a right change, which R76 counts as a true result.
- **Each execution holds the history twice,** in its remote and in its copy (R77), until its grade is written: R106 then removes both. Before R106 this read: "The plan of 4d rules the clean-up for a large repository."
- **The E2E test builds three images.** On the Mac the layer of the agent took 67 to 286 seconds (T143). A second build of the same images is cached. The build of this layer measures it in GitHub Actions.
- **An admission of each evaluation costs six runs of a verifier for each scenario** (R80): 59 to 75 seconds each for one task of DeepSWE on the Mac (T141).
- **A grade is on one machine,** under `.dev/` (R25). It can be computed again while `change.patch` and the scenario are there (R79, R106). Before R106 this read: "while the remote and the scenario are there".
- **`results` and `tests` pass the name check in each file** (R83). No check keeps them to the schema that reads `ctrf.json`.
- **A verifier whose own command ends with exit code 125** is taken as a container that the engine could not start (E81): `podman run` gives 125 for both, so the runner writes no grade. Seen in the review of pull request #199.
- **A path with a comma is refused by `podman build`:** the directory of a scenario and the directory of an evaluation hold none. The build ends with `error.scenario.image.failed`. Seen on the Mac with Podman 6.0.2, in the review of pull request #199.
- **A name of a test that is `__proto__`** is missing from the maps of `grade.json` and `admission.json`: `z.record` drops that key. Its status still counts in the result.
- **The source of a scenario is a `file://` repository in this layer.** A source over `https` worked in T145. R97 rules it: a task of DeepSWE takes its history from its image, and no `https` form is built.
