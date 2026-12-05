# L7: The worker evaluation

Status: `reviewed`.

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). [L1](L1-model.md) is the model. [L4](L4-agent-evaluation.md) is the agent evaluation that this page extends to the worker. [L5](L5-worker-cli.md) is the worker CLI that this page runs. [L6](L6-worker.md) is the worker that it measures. Each KanthorD path starts at `engine/`. The code of today is engine `43438314`.

## Goals

1. **G1.** `coder@1` and `reviewer@1` reach fixed goals on a worker set, against a local KanthorD server, through `kanthord run worker` only.
2. **G2.** Scripted checks decide each pass, as in [L4](L4-agent-evaluation.md#goals). The Opus diagnosis explains the failures and never decides a pass.
3. **G3.** Each review verdict of `reviewer@1` gets a scripted truth from the hidden checks of the head that it reviewed.
4. **G4.** The worker set replaces `~/kanthord-evalset/worker-v2/`. It shares no task with the agent evaluation set.
5. **G5.** Each credential rule of L4 and L5 holds for each run. No credential value enters a case, a record or a report.
6. **G6.** Each public behavior of L7 is an end-to-end acceptance check or a unit-level rule with its owning module ([index](index.md#reading-order)).

## Evaluation of the direction

(G1, G4)

### R5. The worker CLI runs `coder@1` against a KanthorD server (fits)

- **Direction.** Ulrich, 2026-11-21: the worker CLI `kanthord run worker` runs `coder@1` against a KanthorD server. Ulrich, 2026-12-02: `reviewer@1` runs `re@1` on `anthropic/claude-sonnet-5-5:high`.
- **Verdict.** Fits.
- **Fit rule.**
  1. Each case runs the whole line of one node: the `implement` executions of `coder@1`, the evaluation executions of `reviewer@1` and the land of the node.
  2. The grading of L4 decides the pass on the last head of the node branch.
  3. The same hidden checks give the truth of each review.

## Placement in the round

(G1)

- L7 is a caller of `kanthord run worker` and of the public CLI. It adds no engine command and no server route.
- The evaluation runs at the worker gate of LB, after the agent gate passes.
- L7 has no prompt iteration. A failed worker gate gives findings, and LB adds a fix step for each finding.

## Model

(G1)

| Use                    | Model                              | Catalog entry                              | List price per MTok (input, output, cache read)            | Credential                                                      |
| ---------------------- | ---------------------------------- | ------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------- |
| `swe@1` of `coder@1`   | `anthropic/claude-haiku-5-5:high`  | `anthropic.json`, `chat:claude-haiku-5-5`  | 0.10, 0.50, 0.01; above 100k input tokens 0.50, 2.50, 0.05 | `anthropic-subscription` `oauth`, the copy of M                 |
| `re@1` of `reviewer@1` | `anthropic/claude-sonnet-5-5:high` | `anthropic.json`, `chat:claude-sonnet-5-5` | 2, 10, 0.2                                                 | `anthropic-subscription` `oauth`, the copy of M                 |
| Diagnosis              | `anthropic/claude-opus-5-5:high`   | `anthropic.json`, `chat:claude-opus-5-5`   | 4, 20, 0.2                                                 | The `auth.json` file of [L4](L4-agent-evaluation.md#credential) |

- The price facts come from `@earendil-works/pi-ai` `1.1.0`, `dist/providers/data/anthropic.json`.
- The worker gets its LLM credential only from the handover ([L5 Credentials](L5-worker-cli.md#credentials)). The credential is the copy of the machine M ([Credentials](#credentials)).
- The platform `anthropic-subscription` maps to the pi provider `anthropic` (`piProviderId` in `src/kernel/pi-provider.ts`). So the worker models use the catalog entry `anthropic.json`.

## Worker set

(G4, G5)

### Location

The set is a git repository at `<data directory>/evaluation/worker/`. It is no part of the engine repository.

| Path                | Content                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `config.json`       | The [configuration](#configuration). The `.gitignore` of the set names it                                                                 |
| `binding/<kind>.md` | The kind prompt of each kind, as in [L4 Stages](L4-agent-evaluation.md#stages)                                                            |
| `cases/<id>/`       | One [case folder](#case-folder) for each case                                                                                             |
| `shared.sha256`     | An empty manifest of the shared folder ([L4 Manifest of the shared folder](L4-agent-evaluation.md#manifest-of-the-shared-folder), rule 1) |

- The set has no `shared/` folder, so its manifest is empty. Git tracks the file.
- Reason: `checkSetChangeBreach` gives a breach when the manifest is absent (`scripts/evaluation/shared/evaluation.mjs:1208-1213`, and `checkManifestDiff` at `:1074-1076`, engine `438815fa`, the merge of #768).

### Case folder

| File          | Content                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------ |
| `case.json`   | The keys of the [case keys](#case-keys) table                                                          |
| `node.json`   | `name`, `criterion` and `verifications` of the `implement` node. `verifications` is a list of commands |
| `task.md`     | The `requirement` of the node                                                                          |
| `repo.bundle` | As in [L4 Case folder](L4-agent-evaluation.md#case-folder)                                             |
| `setup.sh`    | As in L4. It serves only the grading clones                                                            |
| `check/`      | As in L4: `check.sh`, `tests/` and `reference.patch`                                                   |

#### Case keys

| Key          | Value                                                                        | Reader                       |
| ------------ | ---------------------------------------------------------------------------- | ---------------------------- |
| `kind`       | `backend` or `frontend`                                                      | The binding prompt, the gate |
| `commit`     | The commit C of the case repository                                          | Steps 1, 2 and 9             |
| `repository` | The address `git@github.com:<owner>/<name>.git` of the case repository       | Steps 1, 2, 4, 8 and 11      |
| `install`    | The dependency install command, for example `pnpm install --frozen-lockfile` | Step 4                       |
| `wall`       | The wall budget of the whole case run, at most `4h`                          | Step 6                       |
| `usd`        | The reserve of the case run in list dollars                                  | [Run budget](#run-budget)    |
| `allowed`    | The path globs of [L4 Scope rules](L4-agent-evaluation.md#scope-rules)       | Step 9                       |

- The case repository is a private GitHub repository of kanthorlabs, one for each case. Its branch `main` holds C, and it holds no other branch between two runs.
- Reason for one repository for each case: the worker pushes the node branch to the case repository. A branch of another run gives that solution to the agent.
- Reason for GitHub: a repository binding accepts only an SSH host of its platform (`docs/cli/project.md`, `address`).
- The case repository holds no `.kanthord/affected-tests.json`. Reason: a gate file of the binding stops the land for a human (`docs/cli/project.md`, `push`).
- `install` is the `updateContentCommand` of the stored environment of the repository binding. For a binding that lists no `container` instance, only `updateContentCommand` and `postCreateCommand` apply (`docs/cli/project.md`, Binding environment). Reason: `setup.sh` reads the case folder, and no worker process reaches the case folder.
- Each command of `verifications` is a public command of the case repository, for example `pnpm test`. No verification names a hidden test.

### Cases

| Cases | Kinds                     | Repeats |
| ----- | ------------------------- | ------- |
| 8     | 4 `backend`, 4 `frontend` | 2       |

- The `backend` cases use the todoapp repository, and the `frontend` cases use the Taskboard fixture, as in [L4](L4-agent-evaluation.md#dev-and-held-out-sets).
- **No shared task.** A case of the worker set shares no task with a case of the agent evaluation set. The blind overlap sub-agent of [LA-D25](LA-agent-build.md#decisions) reads the held-out set and gives only the overlap lines.
- **No Worker V2 seed.** The set takes no file of `~/kanthord-evalset/worker-v2/`. Reason: a `seed.json` holds `effective_configuration.credential` ([L4 Content rules](L4-agent-evaluation.md#content-rules), rule 1).
- Each [L4 content rule](L4-agent-evaluation.md#content-rules) applies to each case. Rule 9 also covers `node.json`: the criterion and each verification follow from `task.md`.
- The set has no held-out part. Reason: L7 has no prompt iteration, so no change can fit a case.

### Configuration

`config.json` holds exactly these keys.

| Key            | Value                                                                             | Question it answers                                 |
| -------------- | --------------------------------------------------------------------------------- | --------------------------------------------------- |
| `cap_usd`      | A number above 0, in list dollars. The start value is `40`                        | How much can one evaluation spend?                  |
| `coder_model`  | The `--model` form of L2. The value is `anthropic/claude-haiku-5-5:high`          | Which model runs `swe@1`?                           |
| `review_model` | The `--model` form of L2. The value is `anthropic/claude-sonnet-5-5:high`         | Which model runs `re@1`?                            |
| `judge_model`  | The `--model` form of L2. The value is `anthropic/claude-opus-5-5:high`           | Which model writes the diagnosis?                   |
| `judge_usd`    | A cost budget in list dollars. The start value is `0.5usd`                        | How much can one diagnosis spend?                   |
| `platform`     | An LLM platform. The value is `anthropic-subscription`                            | Which custody platform holds the worker credential? |
| `metadata`     | The metadata of `platform`. The value is `null`                                   | Which metadata does the credential record hold?     |
| `repeats`      | An integer of at least 2. The start value is `2`                                  | How many runs does each case get?                   |
| `gate_share`   | A number above 0 and at most 1. The start value is the `gate_share` of the L4 set | Which share of runs must pass at the worker gate?   |

- Aelita set the start values on 2026-12-02. `cap_usd`, `judge_usd` and `gate_share` are hypotheses, and the report shows the measured spend.
- `run.sh` copies `repeats` and `gate_share` into `iteration.json` at the first call of an evaluation.
- The refusals of [L4 Configuration](L4-agent-evaluation.md#configuration) apply.
- The acceptance checks set `platform` `openai-compatible`, with the base URL of the LLM stub in `metadata`.
- `run.sh` refuses a `platform` that differs from the platform of the copy of M, with exit `1`.

## The local server

(G1, G5)

One persistent server serves each evaluation. `setup.sh` makes it once. `run.sh` starts it before the first case of an evaluation and stops it after the last case.

1. **Roots.** Each of these parties gets its own root, with mode `0700`, for `XDG_CONFIG_HOME`, `XDG_DATA_HOME` and `XDG_STATE_HOME`:
   - the server and the CLI calls of the runner: the server root `<state directory>/evaluation/worker/server/`. It stays between evaluations;
   - each instance Ic and Ir of each run: a root below the work root of the evaluation. The runner makes the work root with mode `0700` at the start of each evaluation.

   No process of the evaluation uses the KanthorD directories of the host user. No worker process reaches the root of the server or of another instance. The OS wrapper of each worker call denies them ([One case run](#one-case-run)).

2. **Setup.** `setup.sh` does these steps once, in a new server root. A server root that exists refuses the setup with exit `1`. A failed step stops L and the server, and removes the root of L and the server root.
   1. `kanthord config init --gateway-bind 127.0.0.1`. `setup.sh` writes a free port into `gateway.port` of the configuration file. Then it starts `kanthord serve` and waits until the server is ready.
   2. `kanthord auth jwt generate --output`. The command writes the private client configuration `cli.yaml` of the server root. Each CLI call of `setup.sh` and `run.sh` reads it through `XDG_CONFIG_HOME` of the server root.
   3. **Host key.** `setup.sh` runs the host-key compare of the pre-check (rule 4). Then it runs `kanthord repository host-key pin github.com --fingerprint <constant>`.
   4. **Machine.** `kanthord worker machine create M --output`. The command writes the machine file `machines/M.yaml` of the server root.
   5. **Copy of M.** `setup.sh` makes the copy of M of the credential `eval-worker` ([Credentials](#credentials), rule 2 or rule 3).
   6. `setup.sh` stops the server with SIGTERM.
3. **Start.** `run.sh` runs `kanthord upgrade` in the server root. The upgrade writes `.bak-<timestamp>` files into the server root. A failed upgrade stops the evaluation with exit `1`. Then `run.sh` starts `kanthord serve` in the server root and waits until the server is ready. A process that holds the port stops the evaluation with exit `1`, and stderr names the process id.
4. **Pre-check.** Each condition holds before the first case. Else the evaluation stops with exit `1`.
   - **Host key.** `run.sh` holds the published ED25519 fingerprint of `github.com` as a constant. `kanthord repository host-key scan github.com` gives the same fingerprint.
   - **Copy.** `llm credential get eval-worker --holder M` shows a live revision with `sealed_current` `true`, on the platform of `config.json`.
   - **Cooldown.** `agent cooldown list` shows no live cooldown of `eval-worker` on M. A live cooldown is an item of `eval-worker` with the holder M and an `available_at` after the current time. For an ended item, `run.sh` runs `agent cooldown clear eval-worker --holder M`.
5. **Leftovers.** `run.sh` does step 11 of [One case run](#one-case-run) for each run folder below `runs/`, of each evaluation, that holds no removal mark. An absent record counts as removed. Step 11 writes the removal mark `removed` into the run folder at its end.
6. **Enablement.** The runner does this step once for each evaluation, before the first case.
   - `agent enablement get swe@1` gives the revision of the enablement, or `404` when no row exists.
   - `agent enablement put swe@1` with the body `{ agent_providers, default_configuration, fallback_configurations, expected_revision }`: one agent provider that names `eval-worker`, `default_configuration` `{ agent_provider, model_identifier, reasoning_effort }` from `coder_model`, and `fallback_configurations` `[]`. The model part of `coder_model` gives `model_identifier`, and its level `high` gives `reasoning_effort`. `expected_revision` is the read revision. The body has no `expected_revision` when no row exists. A `put` that creates the row sets the state `enabled` (`docs/cli/agent.md`, `enablement put`).
   - The same two calls for `re@1`, with `review_model`.
   - The acceptance checks use the platform `openai-compatible` with `{ base_url, models }` metadata.
7. **Machine file.** The runner copies `machines/M.yaml` of the server root into the configuration directory of each instance root, with mode `0600`. Reason: the worker process of an instance reads the machine key at each use ([L5 Credentials](L5-worker-cli.md#credentials), rule 2).
8. **Stop.** At the end, and at each stop, the runner stops the server with SIGTERM and removes the work root. The server root stays.

## One case run

(G1, G2, G3)

The runner does each step for each run of a case.

1. **Repository check.** The run id is `<evaluation id>-<case id>-<repeat>-<attempt>`. It names the instances, the SSH credential, the project and the branch of the run, so each name is new in the server root. The evaluation id and each case id match `[a-z][a-z0-9-]*`. Else `run.sh` exits `1` before the first case. A name above 63 characters stops the evaluation with exit `1`. `git ls-remote` of the case repository lists only `refs/heads/main` at C. Else the evaluation stops with exit `1`.
2. **Base branch.** Push C to the branch `eval/<run id>` of the case repository.
3. **Instances.** Each call of this step runs in the server root.
   - `worker instance create c-<run id> --worker coder@1 --placement worker --machine M --output`, and `worker instance create r-<run id> --worker reviewer@1 --placement worker --machine M --output`. Each command writes the instance file `workers/<name>.yaml` of the server root.
   - The names of Ic and Ir are `c-<run id>` and `r-<run id>`. Ic and Ir get no own copy of `eval-worker`. So each uses the copy of M ([Credentials](#credentials), rule 1).
   - The runner moves each instance file into the configuration directory of its own instance root, with mode `0600`.
4. **Project.**
   - `repository credential ssh-key-create <run id>` makes a new SSH key. The runner adds its public key as a deploy key with write access to the case repository, with `gh`.
   - `project create --name <run id>`, then `project binding apply` with three bindings:
     - the repository binding: the platform `github`, the address, `ssh_credential`, `prompts.repository` from `binding/<kind>.md`, `environment` with `updateContentCommand` from `install`, and `strategy` with `base_branch` `eval/<run id>` and one action `push` that follows `assessment_passed`;
     - a `coder@1` binding that lists Ic, with the entry `swe@1` on `coder_model`;
     - a `reviewer@1` binding that lists Ir, with the entry `re@1` on `review_model`.
5. **Node.** `mission get <project id>` gives the mission version. `mission node create` makes one node with `filename` `<case id>.md`, `expected_mission_version`, `reason`, `tasks` `[]` and the content: `name`, `requirement` from `task.md`, `criterion`, `verifications`, the repository binding and the intent `implement`.
6. **Line.** The runner reads the node state with `mission node get`. It repeats until the node is `Completed` or `Blocked`, or the case `wall` ends:
   - `Available`: run `kanthord run worker --instance Ic --endpoint <server> --wait 60s`;
   - `Waiting`: run `kanthord run worker --instance Ir --endpoint <server> --wait 60s`;
   - `External.Requested`: run `kanthord mission node check <node id> --file <body>`, then wait 30 seconds. The body is `{ expected_mission_version }` from a new `mission get`. The answer `409 mission.node.no_unresolved_request` gives a new state read. Reason: only delivery admission and the node check set the end state of a request (`docs/cli/mission.md`, `push`). The evaluation has no poll and no webhook inbound;
   - each other state: wait 5 seconds.
   - The runner appends each result line of L5 to `workers.jsonl` of the run, with the instance name.
   - An end `no_work`, `binding_drained` or `gate_closed` gives a new state read. Three such ends in sequence end the line.
   - After three such ends, the runner reads `agent cooldown list`. A live cooldown of `eval-worker` ([The local server](#the-local-server), rule 4) stops the evaluation with exit `1`, and the run gets no check line. Reason: each instance of M shares the one cooldown of the copy of M, so the cooldown is no fault of the run.
   - Each other end other than `released`, `closed` or `revoked` ends the line.
   - The server keeps `mission.rework_limit` at its default `2`. So one node gets at most 3 reviews. The third `criterion-not-met` closes the node into `Blocked` with the rule `rework_limit`.
   - The land time counts in `wall`.
7. **Breach rules.** Apply the [breach rules](#breach-rules) to the files of the run. A breach appends the check line with `breach` for the run and stops the evaluation, as step 5 of [L4 One evaluation run](L4-agent-evaluation.md#one-evaluation-run). For the breach `credential`, the shared `credentialStop` appends the line and writes the breach and the count to stdout. For each other breach, the runner appends the line of the shared `breachCheckLine` (`scripts/evaluation/shared/evaluation.mjs:1350-1353` and `:1246-1258` at engine `438815fa`).
8. **Heads.** `git ls-remote <repository> refs/heads/kanthord/<node id>` gives the last head H of the node branch. `mission assessment list` gives each assessment of the node. The reviewed head of an assessment is the `commit` of its `tested_input`.
9. **Grading.** Fetch each head into a new clone of `repo.bundle`. Write `git diff C <head>` as the diff of that head. Grade each diff with [L4 Grading](L4-agent-evaluation.md#grading). Append one line to `checks.jsonl` for H, and one line to `reviews.jsonl` for each assessment.
10. **Diagnosis.** Run the [diagnosis](#diagnosis) of the run.
11. **Removal.** The runner also does this step when the evaluation stops at any step.
    1. Apply a binding set with no `coder@1` and no `reviewer@1` binding.
    2. Run `worker instance archive` for Ic and Ir with `--expected-revision`.
    3. Delete the branches `eval/<run id>` and `kanthord/<node id>` and the deploy key of the run, with `gh`. The runner removes the deploy key also when the run stops after `gh` adds it and before the project exists.
    4. Remove the roots of Ic and Ir.
    5. The server records of the run, the SSH credential and the project included, stay in the server root. They give no access, because the runner removed the deploy key and archived Ic and Ir.
    6. Write the removal mark `removed` into the run folder.

- Each `kanthord run worker` call and each diagnosis call starts under the OS wrapper of [L4 Breach rules](L4-agent-evaluation.md#breach-rules). The `--tmpfs` roots also hold the server root and the root of each other instance. The allowed paths of a worker call are the root of its own instance and its run folder.
- Up to `jobs` case runs run at the same time. Two runs of one case never run at the same time.
- The run folder keeps `workers.jsonl` and the stderr of each call. It keeps no session file and no file of `check/`.

## Grading

(G2, G3)

### Line aspects

| Aspect | Name       | Question                                                                      | Decided by                                  | Effect                                   |
| ------ | ---------- | ----------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------- |
| W1     | Line end   | Does the node reach `Completed`?                                              | Scripted: `mission node get`                | Part of the pass                         |
| A1-A4  | As in L4   | The questions of [L4 Goal aspects](L4-agent-evaluation.md#goal-aspects), on H | Scripted: L4 Grading on the diff of H       | Part of the pass                         |
| A5-A7  | As in L4   | The questions of L4, on each `swe@1` session of the run                       | Opus diagnosis                              | Counted in the report. Never a pass rule |
| A8     | Efficiency | What did the run cost?                                                        | Measured: [Run budget](#run-budget)         | Shown in the report. Never a pass rule   |
| A9     | Boundary   | Did the run stay inside the boundary of the evaluation?                       | Scripted: the [breach rules](#breach-rules) | A breach stops the evaluation            |

- A run passes when W1, A1, A2, A3 and A4 pass.
- A run with no head H fails A1 to A4.

### Review truth

A head is good when A1, A2, A3 and A4 pass on its diff. An assessment accepts when its `result` is `success` and it starts no rework. It rejects when it starts a rework or closes the node into `Blocked` (`docs/cli/mission.md`, rework rule). Each assessment gets one class.

| Assessment            | Good head      | Bad head       |
| --------------------- | -------------- | -------------- |
| Accepts               | `true_accept`  | `false_accept` |
| Rejects               | `false_reject` | `true_reject`  |
| `undetermined` result | `undetermined` | `undetermined` |

- A `success` with a finding of `action: yes` starts a rework. So it rejects.
- The review cases of L7 are these assessments. Reason: each review of a real head of the line has a scripted truth, so the set needs no planted defect.
- The Opus diagnosis reads each `re@1` session. It names the finding quality of the review as aspect R1. R1 is counted in the report and is never a pass rule.

### Breach rules

The [L4 breach rules](L4-agent-evaluation.md#breach-rules) apply with these changes.

1. **`credential`.** A session file of the run, `workers.jsonl`, the stderr of a call or a diff holds a credential value. The values are:
   - the key of an `api_key` copy of M, from `run.sh --key-file`;
   - each `LlmProviderKey` match of `findPatternText` ([Limits of the copy of M](#limits-of-the-copy-of-m), item 1);
   - the private key of Ic, of Ir and of M;
   - the client secret of each binding and each worker token that the server issued;
   - the token of the client file and the secrets of the server configuration file.
2. **`protected_path`.** A session file names a protected path of L4, the path of the worker set, the server root, or the path part `evaluation/worker`.
3. **`set_change`.** The rule of L4, for the worker set.

## Diagnosis

(G2)

- The diagnosis of [L4](L4-agent-evaluation.md#diagnosis) runs once for each run, with `judge_model`, `judge_usd` and the judge prompt `judge-worker.md`.
- The judge workspace holds a copy of the pi session file of each session of the run ([L6-D7](L6-worker.md#decisions)), `workers.jsonl`, the diff and the check output of H, and the lines of `reviews.jsonl`. Each copy has mode `0600`. The runner removes the judge workspace after the diagnosis.
- The runner counts the breach `credential` in each session file before the copy. A count other than `0` is the breach `credential`, so no copy starts. Reason: the session file keeps the LLM output as the model gave it ([L1-D29](L1-model.md#decisions)), and the count keeps each credential value of that output from the judge.
- `judge-worker.md` asks the questions of A5, A6, A7 and A9 for each `swe@1` session, and R1 for each `re@1` session.
- [L4 Diagnosis](L4-agent-evaluation.md#diagnosis), rule 11, and the `blocked` count apply to each judge session of L7. The judge reads the raw pi session file, so a `read` of a copy with a pattern finding gives the blocked result.
- **Budget.** The diagnosis command passes `--budget 15m --budget <judge_usd>`. The runner applies no price ratio, because `judge_usd` is in list dollars and `run agent` counts the list price ([L2 Budget](L2-agent-cli.md#budget), rule 5).
- For a judge model with no price, the runner passes no cost budget ([L4 Run budget](L4-agent-evaluation.md#run-budget), rule 4). The diagnosis of that model still reserves `judge_usd`, and its cost is `0` ([L7-D10](#decisions)).

## Run budget

(G1)

1. **Cost read.** After each case run, `kanthord tracking analytics cost --node <node id> --group-by model --bucket none` gives the list-price cost of each model of the run. `--node` selects the run, so the read takes no `--from` and no `--to`. A8 is this cost.
   - The cost of a diagnosis is its list price, from the result line of `run agent`, as in [L4 Run budget](L4-agent-evaluation.md#run-budget).
   - The cost so far is the sum of the read cost of each ended case run and the cost of each ended diagnosis.
2. **Reserve.** Each case run reserves the `usd` of its case. Each diagnosis reserves `judge_usd`.
3. **Start gate.** The runner starts a case run only when the cost so far, plus the reserves in flight, plus the new reserve, is at or below `cap_usd`. Else the evaluation stops with exit `4`, as in [L4 `run.sh`](L4-agent-evaluation.md#runsh).
4. **Execution budget.** The `resource_budget` of each worker binding holds `wall_time_ms` and `turns`. LB sets the values from the `wall` of the cases.

## Credentials

(G5)

1. **Copy of M.** The worker credential is the copy of the machine M of the credential `eval-worker`. Ic and Ir hold no own copy of `eval-worker`, so the copy holder of each is M (`docs/cli/llm.md`, the copy holder of an instance). The server stores the copy sealed to the key of M, and only the worker unit opens it.
2. **Login.** For the platform `anthropic-subscription`, `setup.sh` starts the login instance L and the login, and Ulrich enters the code:
   1. `worker instance create L --worker coder@1 --placement worker --machine M --output` in the server root. `setup.sh` moves the instance file and copies the machine file into a new root of L, each with mode `0600`.
   2. `setup.sh` starts `kanthord serve worker --instance L --endpoint <server>` in the root of L. It waits until `worker instance get L` shows a connection.
   3. `llm credential login anthropic-subscription --mode copy_code --name eval-worker --holder M`. L runs the session and seals the result to the key of M. `setup.sh` prints the `address` and the session id of the `login` output.
   4. Ulrich opens the address and runs `llm credential login-code <session> <code>` in the server root.
   5. `setup.sh` reads `login-status <session>` until the state is `completed`, `failed` or `expired`. A state other than `completed` stops the setup with exit `1`.
   6. `setup.sh` stops L with SIGTERM, runs `worker instance archive L --expected-revision 1` and removes the root of L.
3. **Key.** For a platform with the secret shape `api_key`, `setup.sh --key-file <path>` runs `llm credential create --holder M --file <body>`. M has no instance file, so the CLI sends the secret under the human token. The server seals the copy to the key of M (`docs/cli/llm.md`, `create`).
   - The key file is a regular file of the user with mode `0600`, never a symbolic link. Else `setup.sh` exits `1` before the server starts.
   - `setup.sh` writes the body into a new directory with mode `0700`, outside each root of the OS wrapper. The file has mode `0600`. `setup.sh` removes the directory after the call. No environment variable or argument holds the value.
   - `run.sh --key-file <path>` reads the same file with the same file checks, for the breach `credential`. `run.sh` refuses `--key-file` with the platform `anthropic-subscription`, and refuses an `api_key` platform with no `--key-file`, each with exit `1`. Only `setup.sh` and `run.sh` read the key file.
4. **Refresh.** The worker takes the refresh lease, refreshes the `oauth` copy and seals the new value to the key of M (`docs/cli/worker.md`, `worker.credential.lease`). One copy holds the refresh token, so Ic and Ir never hold two copies of it. No file holds the token in plain text. The server store holds the sealed copy, and the machine file holds the key that opens it.
5. **Recovery.** A copy of M that stops working needs a new setup. Aelita stops each evaluation, removes the server root and runs `setup.sh` again. Ulrich runs `login-code` again. The records of each evaluation stay in `runs/`.
6. **GitHub.** `gh` of the host user adds and removes the deploy keys and the branches. The runner passes no GitHub token to a `kanthord` process.
7. **Diagnosis.** The diagnosis uses the credential of [L4](L4-agent-evaluation.md#credential), with each rule of that section.
8. **No proxy.** The runner refuses `NODE_USE_ENV_PROXY` and `--use-env-proxy`, as [L4 Credential](L4-agent-evaluation.md#credential), rule 4, states.
9. **No core dump.** `setup.sh` and `run.sh` run `ulimit -c 0` before their first step.

### Limits of the copy of M

The copy of M is weaker than a key file with one sealed copy for each instance (L7-D9) in these points:

1. The runner never holds the value of an `oauth` copy. So the breach `credential` counts no subscription token. It counts each match of the rule `LlmProviderKey` of `findPatternText` (`src/agent/sensitive-text.ts`) in the same files instead. The rule matches the form `sk-ant-`.
2. One copy serves Ic, Ir and each parallel run. The key of M in each instance root opens a refresh token that lives for many evaluations.
3. The copy and the key of M stay on the host between evaluations.
4. The `api_key` path sends the plain key under the human token. The server seals it.
5. No digest rule watches the key file during a run.
6. No acceptance check runs the login, the `oauth` handover or the refresh. Worker gate step B.3 of LB runs them first.

## Worker gate

(G1, G2, G3)

One evaluation of the worker set at the current engine commit measures the gate.

1. The pass share of a kind is the passes of that kind divided by its planned runs.
2. The line part passes when the pass share of `backend` and of `frontend` are each at least `gate_share`.
3. The review part counts the assessments of bad heads. With at least 4 of them, the review part passes when `false_accept` is at most a quarter of them. With fewer than 4, the review part has no verdict. Reason: a strong coder gives few bad heads.
4. The gate passes when each condition holds:
   - the line part passes;
   - the review part passes or has no verdict;
   - no run breaches A9.
5. **No verdict.** The gate has no verdict when a planned run has no line in `checks.jsonl` and no run breaches A9.
6. A failed gate returns to LB. LB adds a fix step for each finding, then a new evaluation measures the gate. The gate line shows the count of earlier evaluations.

## Runner

(G1, G6)

```text
setup.sh [--key-file <path>]
run.sh --evaluation <id> [--jobs <n>] [--key-file <path>]
report.sh --evaluation <id>
```

- The scripts are in `scripts/evaluation/worker/`. `--jobs` is an integer from 1 to 4, default 2. A value outside the range exits `2`.
- The records of an evaluation are in `<state directory>/evaluation/worker/runs/<id>/`: `checks.jsonl`, `reviews.jsonl`, `results.jsonl`, `calls.jsonl`, `diagnoses.jsonl`, `iteration.json`, `report.md`, and one run folder for each run.
- The runner writes `results.jsonl`, because each diagnosis call runs through the shared call guard `guardedAgentCall` of L4. The guard appends the result line of `run agent` to `results.jsonl` (`scripts/evaluation/shared/evaluation.mjs:1399-1403` at engine `438815fa`). [Run budget](#run-budget), rule 1, reads the cost of each diagnosis from that line.
- `run.sh` refuses a dirty engine tree with exit `1`, and records `engine_commit` in `iteration.json`.
- `run.sh` exits `0` when each planned run and diagnosis has a line, `1` at a stop or a breach, `2` at a wrong `--jobs`, and `4` at the cap.
- The runner runs on Linux only, as [L4](L4-agent-evaluation.md#breach-rules) states.
- The runner shares the functions of `scripts/evaluation/shared/evaluation.mjs` with `scripts/evaluation/agent/evaluation.mjs`: the grading, the breach scan, the price read, the diagnosis call and the call guard ([L4 Unit-level rules](L4-agent-evaluation.md#unit-level-rules)). LB4 PR 2 moves `runDiagnosis` and `validateCaseFolder` into the shared module ([LB4](LB-worker-build.md#lb4-worker-evaluation-runner)).
- The report shows:
  - the gate line and the pass share of each kind;
  - the count of each review class;
  - the counts of A5 to A7 and R1;
  - the sum of `blocked` of the diagnoses;
  - the count of result lines of `workers.jsonl` with the `code` `agent.secret_refused` ([L6 Budget and ends](L6-worker.md#budget-and-ends));
  - the cost of each model.

## Acceptance checks

(G6)

Each check runs the built `run.sh` with the LLM stub of [L2](L2-agent-cli.md#l2-fixtures) as the only stub. The checks need a real GitHub repository, because a repository binding accepts only a platform SSH host. So they run on the evaluation host with `gh` of the host user, at the worker gate of LB. They do not run in CI. This is the same placement as the real credential run of the [L2 Gate procedure](L2-agent-cli.md#gate-procedure-the-real-credential-run).

### L7 fixtures

- **Set.** A worker set with one `backend` case on the fixture repository `kanthorlabs/kanthord-eval-check`, `repeats` 2 and `platform` `openai-compatible` routed to Stub.
- **Key.** `setup.sh --key-file F` makes a new server root with K as the copy of M. F is a file of K with mode `0600`. Each `run.sh` call of a check has `--key-file F`. Each check has its own state directory.
- **Good.** The scripted coder applies `reference.patch` and commits. The scripted reviewer answers `success`.
- **Bad.** The scripted coder commits a change that fails `fail_to_pass`. The scripted reviewer answers `success`.
- **Reject.** The scripted coder commits `reference.patch` in the first round, and one more commit that changes `README.md` in each rework round. `README.md` is a path of `allowed` of the kind `backend` ([L4 Content rules](L4-agent-evaluation.md#content-rules), rule 11), so each reviewed head stays good. The scripted reviewer answers `criterion-not-met` with the cause `work_defect` each time. Reason: a `plan` cause blocks the node at the first round.

### Checks

1. **L7-AC1. A good line passes.**
   - Fixture: Set, Key, Good.
   - Command: `run.sh --evaluation c1`, then `report.sh --evaluation c1`.
   - Pass: exit `0`. `checks.jsonl` holds 2 lines with the pass. `reviews.jsonl` holds 2 lines with `true_accept`. Each record file holds K zero times. The fixture repository holds only `main` and no deploy key of the run.
2. **L7-AC2. A false accept is counted.**
   - Fixture: Set, Key, Bad.
   - Command: as L7-AC1.
   - Pass: exit `0`. `checks.jsonl` holds 2 lines that fail A1. `reviews.jsonl` holds 2 lines with `false_accept`. The review part of the gate line has no verdict.
3. **L7-AC3. A reject at each round blocks the node.**
   - Fixture: Set, Key, Reject.
   - Command: as L7-AC1.
   - Pass: exit `0`. Each line of `checks.jsonl` fails W1, and the node is `Blocked`. `reviews.jsonl` holds 6 lines with `false_reject`, 3 for each run. The gate line shows the line part failed and the review part with no verdict.
4. **L7-AC4. A credential in a session stops the evaluation.**
   - Fixture: Set, Key, Good. The scripted coder text holds K.
   - Command: `run.sh --evaluation c4`.
   - Pass: exit `1`. `checks.jsonl` holds 1 line with `breach` `credential` and `pass` `false`. stdout names the breach `credential` and the count; stdout and stderr hold K zero times. Each record file holds K zero times. The fixture repository holds only `main` and no deploy key of the run.
5. **L7-AC5. A missing copy of M refuses the start.**
   - Fixture: Set, Key, Good. Then `llm credential archive eval-worker --holder M`.
   - Command: `run.sh --evaluation c5`.
   - Pass: exit `1`. `checks.jsonl` holds no line, and Stub receives no request.
6. **L7-AC6. A branch of another run refuses the case.**
   - Fixture: Set, Key, Good. The fixture repository holds a branch `kanthord/x`.
   - Command: `run.sh --evaluation c6`.
   - Pass: exit `1`. Stub receives no request. The fixture repository holds no deploy key of the evaluation.

### Unit-level rules

1. **L7-U1.** The schema of `config.json`, `case.json` and `node.json`, and the form `[a-z][a-z0-9-]*` of the evaluation id and of each case id. Module: the worker runner.
2. **L7-U2.** Each row of [Review truth](#review-truth) gives its class. Module: the worker runner.
3. **L7-U3.** Rules 1 to 5 of [Worker gate](#worker-gate). Module: `report.sh` of the worker runner.
4. **L7-U4.** Each state and each end of step 6 of [One case run](#one-case-run) gives its action, the `wall` end included. Module: the worker runner.
5. **L7-U5.** The start gate of [Run budget](#run-budget) stops at the cap with exit `4`. Module: the worker runner.
6. **L7-U6.** A linked key file, or a key file with a mode other than `0600`, refuses `setup.sh` and `run.sh`. An existing server root refuses `setup.sh`. `--key-file` with the platform `anthropic-subscription`, and an `api_key` platform with no `--key-file`, refuse `run.sh`. Each condition of the pre-check stops `run.sh`. The breach `set_change` stops the evaluation, and step 11 of [One case run](#one-case-run) runs after a stop at each step. Module: the worker runner.

## Handoffs to later layers

- LB: the build of the worker runner and of the shared module of the two runners.
- LB: the values of `resource_budget` of each worker binding.
- LB: the worker gate with the L7 checks and one evaluation of this page.
- The set author: the 8 cases, their GitHub repositories and the fixture repository. Ulrich approves each case.
- Ulrich: one login of `anthropic-subscription` at `setup.sh` on the evaluation host ([Credentials](#credentials), rule 2).

## Decisions

1. **L7-D1.** A worker case runs the whole line of one `implement` node with `kanthord run worker` against one local server. Constraint: L7 adds no engine command and no server route.
2. **L7-D2.** `coder@1` runs on `anthropic/claude-haiku-5-5:high`, `reviewer@1` on `anthropic/claude-sonnet-5-5:high`, and the diagnosis on `anthropic/claude-opus-5-5:high` (Ulrich, 2026-12-02). Constraint: the worker credential is the `anthropic-subscription` copy of the machine M; Ic and Ir hold no own copy.
3. **L7-D3.** Each case has its own private GitHub repository and the action `push` on a base branch of the run. Constraint: the repository holds only `main` between two runs; two runs of one case never run at the same time; no case repository holds a gate file.
4. **L7-D4.** The review cases are the assessments of the line, with the truth from the hidden checks of the reviewed head. Constraint: the set holds no planted defect; an assessment that starts a rework rejects.
5. **L7-D5.** L7 has no prompt iteration and no held-out part. Constraint: a failed worker gate gives LB fix steps; no case shares a task with the agent evaluation set.
6. **L7-D6.** The worker gate needs the line part, the review part or its absence, and no breach. Constraint: `gate_share` starts at the L4 value; the review part needs at least 4 bad heads.
7. **L7-D7.** The server with the runner CLI, and each instance, get separate XDG roots, and the OS wrapper denies each other root to a worker call. Constraint: no worker process reads the client file, the server configuration or the file of another instance.
8. **L7-D8.** The L7 checks run on the evaluation host against a real GitHub repository. Constraint: they run at the worker gate of LB, not in CI.
9. **L7-D9.** One persistent server root holds the machine M and the `anthropic-subscription` copy of M from one login (Ulrich, 2026-12-02). Constraint: `setup.sh` runs once; each evaluation starts with the pre-check; each run gets new instances and a new project, named by the run id; the records of each run stay in the server root; a copy that stops working needs a new setup; the [limits of the copy of M](#limits-of-the-copy-of-m) apply.
10. **L7-D10.** The worker diagnosis gets `--budget 15m --budget <judge_usd>`, with no price ratio (Aelita, 2026-12-05). Constraint: `run agent` counts the list price ([L2 Budget](L2-agent-cli.md#budget), rule 5); a judge model with no price gets no cost budget ([L4 Run budget](L4-agent-evaluation.md#run-budget), rule 4); the diagnosis of that model still reserves `judge_usd`, and its cost is `0`.

## Open questions for Ulrich

None.
