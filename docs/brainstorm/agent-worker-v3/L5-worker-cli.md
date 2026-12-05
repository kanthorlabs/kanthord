# L5: The worker CLI

Status: `reviewed`.

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). [L1](L1-model.md) is the model that this page satisfies. [L2](L2-agent-cli.md) is the sibling command `run agent`. Each KanthorD path starts at `engine/`. The code of today is engine `43438314`.

## Goals

1. **G1.** `kanthord run worker` claims one execution of one worker instance, hosts it and exits. The page states the full CLI contract: the command, each input, the output, the exit codes and each diagnostic code.
2. **G2.** `run worker` keeps each rule of `serve worker` for the instance key, the machine key, the handover, the claim gate and the supersede. Each other difference from `serve worker` is a decision of this page.
3. **G3.** Each credential rule of L1 for `run worker` maps to one CLI rule and one diagnostic code. No rule becomes weaker.
4. **G4.** Each public behavior of L5 is an end-to-end acceptance check or a unit-level rule with its owning module ([index](index.md#reading-order)).
5. **G5.** Each need of L5 from the worker is a requirement on [L6](index.md#layer-files), not an L6 design.

## Evaluation of the direction

(G1)

### R5. The worker CLI runs `coder@1` against a KanthorD server (fits)

- **Evidence.** `serve worker` hosts each binding of one instance and pulls work until it stops (`docs/cli/other.md`, section `serve worker`; `pullLoop` in `src/apps/worker/pull-loop.ts`). `coder@1` is a released worker of the catalog (`WORKER_CATALOG` and `RELEASED_WORKER_NAMES` in `src/worker/catalog.ts`).
- **Fit.** `run worker` hosts the one binding of one instance and claims at most one execution. The binding names the worker: `coder@1`, `reviewer@1` or another worker of the catalog. The command holds no worker name.

## Command

(G1, G2)

```text
kanthord run worker
  [--instance <name>]
  [--endpoint <url>]
  [--wait <duration>]
```

- `run worker` is the second leaf under the root `run` ([L1-D17](L1-model.md#decisions)). `kanthord run --help` lists `agent` and `worker`.
- `docs/cli/run.md` owns `run worker`. Its leaf count changes from 1 to 2.
- `run worker` calls public API operations over HTTP only. It opens no database, reads no server configuration and reads no `cli.yaml`.
- `serve worker` stays the long-running process. L5 changes no rule of `serve worker`.

## Options

(G1, G2)

| Option              | Question                                    | Rule                                                                                                                                            |
| ------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `--instance <name>` | Which worker instance runs?                 | The rule of `serve worker`: the name selects the instance file, or it equals the `name` of `KANTHORD_WORKER_CONFIG`                             |
| `--endpoint <url>`  | Which server?                               | The rule of `serve worker`: the option, then `KANTHORD_ENDPOINT`, then the `endpoint` of the instance configuration                             |
| `--wait <duration>` | How long does the command look for a claim? | `0`, or a duration of the form of the wall budget of `run agent` ([L2 Budget](L2-agent-cli.md#budget)), up to `24h`. Default `0`: one work pull |

- One work pull waits up to 90 seconds on the server when no work comes (`WORK_PULL_WAIT_MS` in `src/scheduler/contract.ts`). So a `--wait` value below 90 seconds gives one pull when no work comes.

- `run worker` refuses `--token` with `cli.run.worker.token` before it sends a request ([L1](L1-model.md#credentials-that-never-enter-the-agent)).
- `run worker` refuses `--config` with `cli.run.worker.config`, because it reads no server configuration.
- A repeated single-value option gives `cli.option.duplicate`. An invalid `--wait` value gives `cli.run.worker.option_invalid`.

## Credentials

(G2, G3)

1. **Instance key.** The instance key is the only start credential and the only credential toward the server ([L1](L1-model.md#credentials-that-never-enter-the-agent)). `run worker` reads it from `KANTHORD_WORKER_CONFIG` or from the instance file. The source rules, the file checks and the codes are those of `serve worker` (`resolveInstanceConfiguration` in `src/apps/worker/instance-config.ts`; `audit` and `readPrivate` in `src/kernel/files.ts`).
2. **Machine key.** `run worker` reads the machine key at each use and caches none (`src/apps/worker/copy-keys.ts`).
3. **Handover.** `run worker` takes the handover of its execution with `takeHandover` (`src/apps/worker/handover.ts`). The LLM credential of each agent session comes only from the handover. `run worker` reads no `--auth` file and declares no `--auth` option.
4. **No credential in the output.** The result line and each stderr line hold no instance key, machine key, client secret, worker token or handed-over credential value.
5. **Child environment.** The agent processes of the instance get no `KANTHORD_WORKER_CONFIG`, `KANTHORD_MACHINE_CONFIG`, `KANTHORD_TOKEN` or `KANTHORD_ENDPOINT`. This is the rule of `serve worker`.

## One binding

(G1)

1. `run worker` hosts exactly one binding. The answer of `worker.instance.connect` lists each binding entry of the instance, with its `state`.
2. The count includes only the entries with the state `serving`. A `draining` entry does not count, and `run worker` hosts none.
3. When the count is not 1, `run worker` refuses with `cli.run.worker.binding_count`. The `details` row holds the count. `run worker` registers nothing and sends no claim.
4. Reason: one binding gives one pull at a time. A pull of a second binding can commit a claim that the command then cannot host.
5. A later `binding_version` change does not add a binding. When the hosted binding becomes `draining` or leaves the answer before a claim, the command ends with `binding_drained`. During an execution, the command finishes the execution first, as `serve worker` drains a binding.

## Supersede

(G2)

1. One connection of an instance is current. `run worker` opens the connection with `worker.instance.connect` at step 3, before the binding check. No operation closes a connection.
2. Effect: a live `serve worker` or `run worker` of the same instance gets `worker.instance.connection_superseded` and exits `3`. This effect also occurs when `run worker` then refuses with `cli.run.worker.binding_count`.
3. A registration of the same client resumes the live registration (`src/worker/registrations.ts`). A pull of a runtime with an unended execution returns that execution (`claimOnce` in `src/scheduler/claim.ts`). So the first claim of `run worker` can be an execution that an earlier process of the instance claimed. This holds inside the registration window, 300 seconds by default (`src/worker/config.ts`). `run worker` hosts that execution with the same rules.
4. When a later process of the same instance takes the connection, `run worker` ends with `superseded`. It keeps its registration, so the later process takes over the live execution.
5. `docs/cli/run.md` tells the developer: run `run worker` with an instance that no other process runs. A run of the worker evaluation uses a new instance for each case.

## Run order

(G1, G2)

1. Parse the command line. Refuse `--token` and `--config`. Check `--wait`.
2. Resolve the instance configuration and the endpoint. Run steps 2 to 5 of the startup of `serve worker`: the endpoint check, the pi tool install, the worker token with the version check, and the record `Worker instance ready`.
3. Open the connection with `worker.instance.connect`. Run the check of [One binding](#one-binding).
4. Register the binding. Log `Worker application ready`.
5. Start the loops of `serve worker` for the instance: the instance heartbeat every 15 seconds, the work read, the copy checks and the token renewal every 30 minutes. Start the registration heartbeat every 60 seconds (`src/apps/worker/registration.ts`). `run worker` measures no footprint and runs no footprint order (`footprint` in `src/apps/worker/index.ts:305-307` at engine `adeacc47`).
6. Wait for the first answer of the instance heartbeat. It sets the claim gate. When no answer comes in 60 seconds, end with `failed` and the code `cli.run.worker.heartbeat_unavailable`.
7. Read the clock once. The wait deadline is that instant plus `--wait`.
8. Read the claim gate. When the gate is closed, read it again after 250 milliseconds. When the gate stays closed at each read until the wait deadline, end with `gate_closed`. Exception: a running 300-second retry limit of [Pull answers](#pull-answers) or [Host ends](#host-ends) replaces the wait deadline. At that limit, the run ends with `failed` and the code of the limit (`gateEnd` in `src/apps/worker/one-claim.ts:166-178` at engine `adeacc47`).
9. For a pull after the first, when the wait deadline passed, end with `no_work`. Else send one work pull with `scheduler.work.pull`. Handle the answer with [Pull answers](#pull-answers).
10. For a claim: host the execution with the rules of `serve worker`: the handover, the execution setup, the chain, the claim watch and the release. Handle the end with [Host ends](#host-ends).
11. Stop the loops of step 5. Deregister the binding when [Ends](#ends) says so. Write the [result](#result). Exit with the code of [Ends](#ends).

- `run worker` also sends the first work pull when the wait deadline passed at step 9. Reason: the default `--wait 0` means one pull. A retry pull of [Pull answers](#pull-answers) and [Host ends](#host-ends) is no new pull, and the deadline does not stop it.
- `run worker` never aborts a work pull at the wait deadline. Reason: an aborted pull can commit a claim with no worker until its lease ends (`docs/cli/other.md`, section `serve worker`). One pull lasts at most 90 seconds (`src/scheduler/contract.ts`).
- A refusal or a failure at steps 1 to 4 writes no result and exits `1`. `run worker` then releases what it acquired, as a startup failure of `serve worker`.
- A signal starts the [shutdown](#shutdown).

## Pull answers

(G1, G2)

The answers follow `nextStep` of `src/apps/worker/pull-loop.ts`. The pacing is the `Backoff` of `serve worker`.

| Answer                                                                                   | Action                                                                                                                                          |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| A claim                                                                                  | Go to step 10                                                                                                                                   |
| No work                                                                                  | Before the wait deadline: wait for the next pull with the backoff, then go to step 8. Else end with `no_work`                                   |
| `gateway.registration.required`                                                          | Register the binding again, then go to step 8. The next pull is a retry pull                                                                    |
| An indeterminate answer, a status of 500 or more, or `gateway.jwt.connection_superseded` | Wait with the backoff and pull again, also after the wait deadline. Reason: the server can hold a committed claim, and the next pull returns it |
| Another refusal with a status below 500                                                  | End with `failed` and the code of the refusal                                                                                                   |
| An answer that fails its schema                                                          | End with `failed` and `gateway.client.answer_invalid`                                                                                           |

- The retry of each answer of the fourth row stops after 300 seconds with no other answer. 300 seconds is the default registration window. `run worker` then ends with `failed` and the code `cli.run.worker.server_unavailable`.
- A connection that another process took ends with `superseded` through the instance exchange, as for `serve worker`.

## Host ends

(G1, G2)

| Outcome of the host                                                                                       | End                                                                   |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| The record `execution ended` with the `kind` `released` or `closed`                                       | `released` or `closed`                                                |
| The record with the `kind` `ended` and the `reason` `revoked`                                             | `revoked`                                                             |
| The record with the `kind` `ended` and another `reason`                                                   | `ended`                                                               |
| `SETUP_UNAVAILABLE`: a `gateway.` refusal of the handover (`failureOf` in `src/apps/worker/execution.ts`) | Wait with the backoff and pull again. The pull returns the same claim |
| A thrown diagnostic with no record                                                                        | `failed`, with the code of the diagnostic                             |

- The retry of `SETUP_UNAVAILABLE` stops after 300 seconds. `run worker` then ends with `failed` and the code of the last refusal.
- A retry pull returns the same execution while its row stays unended. The server can end that row during the retry, with a revocation or a stop order (`revoke` in `src/scheduler/settlement.ts`).
- When a retry pull answers no work, `run worker` ends with `revoked`. `execution_id` holds the first execution, and `reason` and `code` are `null`.
- When a retry pull commits a claim of another execution, `run worker` hosts that execution as the claim of the run. `execution_id` holds the hosted execution. Reason: the claim is committed, and only this process can host it before its lease ends.

## Shutdown

(G1, G2)

1. When a SIGINT or SIGTERM comes before step 4 sends the registration, `run worker` exits `2` with no result and no registration.
2. A signal while step 4 waits for the registration answer takes effect after the answer. `run worker` then ends with `stopped` (rule 6), as `serve worker` deregisters after the answer.
3. The first SIGINT or SIGTERM after the registration answer stops further pulls and aborts the outstanding pull, as for `serve worker`.
4. With a live execution, `run worker` pushes the coder checkpoint and releases the execution with `worker_stopped`. A review ends with no assessment.
5. Aelita decision: a claim that arrives with the aborted pull gets the same release with `worker_stopped`. Today `serve worker` starts that claim with a cancelled context and sends no release (`beginExecution` in `src/apps/worker/unit.ts`). A kept claim gets the same release. A kept claim is a claim that the run holds and does not host, in the backoff or the gate wait after `SETUP_UNAVAILABLE`. The run hosts the kept claim again, and the late-claim rule releases it ([L6 Host function and pull function](L6-worker.md#host-function-and-pull-function), rule 2; `stopEnd` in `src/apps/worker/one-claim.ts:180-186` at engine `adeacc47`).
6. `run worker` then ends with `stopped`.
7. A failed release ends with `failed` and `worker.stop.execution_live`.
8. A second SIGINT or SIGTERM stops the wait for the release. `run worker` abandons the live execution: it cancels the context of the execution, also while the stop of the first signal runs. It exits `2` when the abandon settles, or after 1 second. It writes no result and keeps the registration. The server then settles the claim as lost when the lease ends (`forceStop` in `src/apps/worker/index.ts:472-480` and `abandon` in `src/apps/worker/unit.ts:422-427` at engine `adeacc47`).
9. The 10-second watchdog of `serve worker` applies when no execution is live (`src/apps/worker/index.ts`).
10. `SIGHUP` reopens nothing.

## Ends

(G1, G2)

Aelita decision: the exit values. They keep the codes of `run agent` and `serve worker` where the meaning is the same.

| End                | Cause                                                                                                                                                                                            | Deregister | Result | Exit |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ | ---- |
| `released`         | The release of the execution, with or without a `stop`                                                                                                                                           | Yes        | Yes    | `0`  |
| `closed`           | The closure of the execution                                                                                                                                                                     | Yes        | Yes    | `0`  |
| `revoked`          | The server revoked the claim                                                                                                                                                                     | Yes        | Yes    | `0`  |
| `stopped`          | SIGINT or SIGTERM after step 4 sends the registration                                                                                                                                            | Yes        | Yes    | `2`  |
| `version_mismatch` | `worker.version.mismatch`: `run worker` releases a live execution with `worker_stopped`, as `serve worker` does                                                                                  | Yes        | Yes    | `5`  |
| `superseded`       | A later process took the connection                                                                                                                                                              | No         | Yes    | `3`  |
| `ended`            | The execution ended with no release and no closure                                                                                                                                               | No         | Yes    | `5`  |
| `failed`           | A failure after step 4: [Pull answers](#pull-answers), [Host ends](#host-ends), a failed release, `worker.instance.secret_changed`, `404 worker.instance.not_found`, a failed registration again | No         | Yes    | `5`  |
| `no_work`          | No claim before the wait deadline                                                                                                                                                                | Yes        | Yes    | `6`  |
| `binding_drained`  | The hosted binding became `draining` or left the answer before a claim                                                                                                                           | Yes        | Yes    | `6`  |
| `gate_closed`      | The claim gate stayed closed until the wait deadline                                                                                                                                             | Yes        | Yes    | `7`  |

- A refusal or a failure at steps 1 to 4, a signal before step 4 sends the registration, a second signal, and a Commander syntax error exit `1` or `2` with no result.
- `ended` and `failed` keep the registration, as `serve worker` does at `gateway.client.answer_invalid` and at an end with no release (`src/apps/worker/unit.ts`). Reason: a later process of the instance resumes the registration and its claim.
- Aelita decision: at `version_mismatch`, `run worker` releases a live execution or a kept claim ([Shutdown](#shutdown), rule 5) with `worker_stopped`. When that release fails, the run ends with `failed` and `worker.stop.execution_live`, as a stop does ([Shutdown](#shutdown), rule 7; `stoppedEnd` in `src/apps/worker/one-claim.ts:291-294` at engine `adeacc47`). It keeps the registration ([L5-D9](#decisions)).
- Engine `adeacc47` keeps the registration, but ends with `version_mismatch` and `code` `null`. Reason: `WorkerUnit.stop` throws in `endLiveExecution` before `deregisterEntry` (`src/apps/worker/unit.ts:388`, `:410-419`). [LB3](LB-worker-build.md#lb3-run-worker) PR 4 changes only `end` and `code` in `claimOnce` (`src/apps/worker/index.ts:437-447`).
- A failed deregistration keeps the end and sets `deregistered` to `false` in the result. The exit code then becomes `5`, and stderr holds the code of the failure.
- A release with a `stop` exits `0`. The server records the stop, and the `code` of the result names it.
- `run worker` gives no class. Reason: the server owns each retry of an execution. Exit `75` of `run agent` has no meaning here.

## Output

(G1, G3)

### Result

`run worker` writes one JSON line to stdout at step 11. The operational log stays on stderr as JSON lines.

| Field          | Value                                                                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------- |
| `end`          | One end of [Ends](#ends)                                                                                      |
| `instance`     | The instance name                                                                                             |
| `worker`       | The worker name of the binding, for example `coder@1`                                                         |
| `execution_id` | The claimed execution, or `null` when no claim came                                                           |
| `reason`       | The `reason` of the record `execution ended` for `ended`, `revoked` and `released` with a `stop`; else `null` |
| `code`         | The code of the record `execution ended`, or the code of `failed`; else `null`                                |
| `deregistered` | `true` after a successful deregistration; else `false`                                                        |
| `duration_ms`  | The time from the registration answer of step 4 to the result                                                 |

- `reason` and `code` hold no secret. The record `execution ended` removes secrets today (`docs/cli/other.md`, section `serve worker`).
- The result holds no agent content. The server keeps the session entries of the execution.

## Diagnostic codes

(G1, G3)

Each new code of `run worker` has the form `cli.run.worker.<reason>` ([L2-D13](L2-agent-cli.md#decisions)). The codes of `serve worker` stay: `worker.start.*`, `worker.instance.*`, `worker.machine.*`, `worker.version.*`, `worker.handover.*` and `worker.stop.*`. The rows use the closed row names of `docs/cli/other.md`, section "Output and exit behavior".

| Code                                   | Condition                                                          | Rows      | Source                          |
| -------------------------------------- | ------------------------------------------------------------------ | --------- | ------------------------------- |
| `cli.run.worker.token`                 | `--token` is on the command line                                   | `option`  | [L1-D17](L1-model.md#decisions) |
| `cli.run.worker.config`                | `--config` is on the command line                                  | `option`  | [Options](#options)             |
| `cli.run.worker.option_invalid`        | A `--wait` value fails its rule                                    | `option`  | [Options](#options)             |
| `cli.run.worker.binding_count`         | The connection answer lists no `serving` entry or more than one    | `details` | [One binding](#one-binding)     |
| `cli.run.worker.heartbeat_unavailable` | No answer of the instance heartbeat in 60 seconds                  | none      | [Run order](#run-order), step 6 |
| `cli.run.worker.server_unavailable`    | No answer other than the fourth row of Pull answers in 300 seconds | none      | [Pull answers](#pull-answers)   |

## Requirements on L6

(G5)

1. L6 gives one function that hosts one claimed execution and returns its outcome: the `kind`, `reason` and `code` of the record `execution ended`, `SETUP_UNAVAILABLE`, or a diagnostic. `serve worker` and `run worker` both call it. For `run worker`, the function hosts a claim that arrives after the stop request and releases it with `worker_stopped` ([Shutdown](#shutdown), rule 5).
2. L6 gives one function that sends one work pull for one registration and returns the answer kind of [Pull answers](#pull-answers). Today `requestWork` and `nextStep` are private to `pullLoop` (`src/apps/worker/pull-loop.ts`).
3. L6 keeps the registration heartbeat as a loop that `run worker` starts and stops.
4. L6 names the read command for the session entries of an execution, for [L1 AC18](L1-model.md#checks).

## Acceptance checks

(G4)

Each check runs the built `kanthord run worker` as a process against a local KanthorD server as a process. The only stub is the LLM stub at the outside edge. A refusal means: exit code `1`, no result, and the first stderr line that is no JSON line starts with the diagnostic code.

### L5 fixtures

- **Server.** A local KanthorD server, a project and one binding of `coder@1` that lists the instance I.
- **I.** A new worker instance from `worker instance create`, as an instance file with mode `0600`. Each check has its own I.
- **Stub.** The LLM stub of [L2](L2-agent-cli.md#l2-fixtures). The custody of the server holds the key K as the `openai-compatible` credential of `swe@1`, and of `re@1` for a `reviewer@1` binding, routed to Stub and sealed to I.
- **E.** One claimable `implement` execution of `coder@1`. The scripted answers make the coder commit one file and end its turn. The scripted `bash` call runs `env | cut -d= -f1`, which prints the name of each environment variable. Reason: a raw `env` output can hold an assignment that the secret guard blocks with the rule `env_assignment` (`ENV_CALL` in `src/apps/server/e2e-run-worker-test-support.ts:73-76` at engine `adeacc47`).
- **Run.** `kanthord run worker --instance I --endpoint <server>`.
- **Reads.** `kanthord scheduler execution get <E>` gives `claim_state`, `ended_at` and `stop` of E (`docs/cli/scheduler.md`). `kanthord scheduler execution list <project-id> --node <node-id>` lists the executions of the node of E. `kanthord worker registration list` gives the registrations of the binding.
- **Sources.** The `env` output is the tool result of the `bash` call in the next request that Stub receives. The session entries of E are the files below `<data directory>/pi/sessions/execution/<E>/` of I.
- **Secrets.** K, the private key of I, the client secret of the binding and each worker token that the server issued to I.

### Checks

1. **L5-AC1. A run claims one execution, hosts it and exits.**
   - Fixture: Server, I, Stub, E.
   - Command: Run.
   - Pass: exit `0`. stdout holds one result line with `end` `released`, `worker` `coder@1`, `execution_id` E and `deregistered` `true`. The read of E shows `claim_state` `finished` and `stop` `null`. The registration list holds no live registration of I. stdout, stderr and the session entries of E hold each secret zero times. The `env` output holds no `KANTHORD_WORKER_CONFIG`, `KANTHORD_MACHINE_CONFIG`, `KANTHORD_TOKEN` or `KANTHORD_ENDPOINT`.
2. **L5-AC2. A run with no work exits after the wait.**
   - Fixture: Server, I, Stub, no claimable execution.
   - Command: Run.
   - Pass: exit `6`. The result has `end` `no_work` and `execution_id` `null`. The registration list holds no live registration of I. The request log of Stub is empty ([L2 fixtures](L2-agent-cli.md#l2-fixtures)). The log omits `GET /models`, which the copy checks of I send (`MODELS_PATH` in `src/llm/probes.ts:68` at engine `adeacc47`). L5-U3 holds the rule of a longer wait.
3. **L5-AC3. A signal releases the live execution.**
   - Fixture: Server, I, Stub, E. Stub holds the first answer until the test sends SIGTERM.
   - Command: Run, then SIGTERM after Stub receives the first request.
   - Pass: exit `2`. The result has `end` `stopped` and `execution_id` E. The read of E shows `claim_state` `finished` and `stop.reason` `worker_stopped`. The registration list holds no live registration of I.
4. **L5-AC4. A binding count other than 1 refuses the run.**
   - Fixture: Server, I, E. Variant 1: a second binding lists I. Variant 2: no binding lists I.
   - Command: Run.
   - Pass: refusal with `cli.run.worker.binding_count`, with `details` `2` in variant 1 and `0` in variant 2. The registration list holds no registration of I. The execution list of the node of E is empty.
5. **L5-AC5. A later process supersedes the run and takes over the execution.**
   - Fixture: Server, I, Stub, E. Stub holds the first answer.
   - Command: Run. After Stub receives the first request, start a second Run with the same I. Wait for the exit of the first process. Then let Stub answer each request.
   - Pass: the first process exits `3`, and its result has `end` `superseded` and `deregistered` `false`. The second process exits `0`, and its result has `execution_id` E and `end` `released`.
6. **L5-AC6. A closed claim gate ends the run.**
   - Fixture: Server, I, E. The instance I is on a machine M, and the process has no machine configuration of M.
   - Command: Run with `--wait 2s`.
   - Pass: exit `7`. The result has `end` `gate_closed` and `execution_id` `null`. The execution list of the node of E is empty.

### Unit-level rules

1. **U12, from L1 AC17.** `kanthord run --help` lists `agent` and `worker`. Module: the program of the CLI (`src/apps/cli/index.ts`).
2. **U16, from L1 AC9.** `run worker` refuses `--token` before it sends a request. Module: the option parser of `run worker`.
3. **L5-U1.** `run worker` refuses `--config`. Module: the option parser of `run worker`.
4. **L5-U2.** `--wait` accepts `0` and a duration up to `24h`, and refuses each other value. Module: the option parser of `run worker`.
5. **L5-U3.** `run worker` aborts no work pull at the wait deadline. It also sends the first pull after the deadline. With a wait above 90 seconds and no work, it sends a second pull. Module: the one-claim loop of `run worker`.
6. **L5-U4.** Each row of [Pull answers](#pull-answers) and [Host ends](#host-ends) gives its action or its end, with the 300-second limits. Module: the one-claim loop of `run worker`.
7. **L5-U5.** Each end of [Ends](#ends) gives its deregistration, its result and its exit code. Module: the one-claim loop of `run worker`.
8. **L5-U6.** At `version_mismatch`, a failed release of a live execution or a kept claim gives `failed` with `worker.stop.execution_live`, the kept registration and exit `5` ([L5-D9](#decisions)). Module: `claimOnce` of `src/apps/worker/index.ts`.

## Handoffs to later layers

- [L6](index.md#layer-files): the [requirements](#requirements-on-l6).
- L7: the worker evaluation runs `run worker` as the process of each worker case, with a new instance for each case.
- LB: the build of `run worker`, its page in `docs/cli/run.md`, the leaf count of that page and the exact read commands of the checks.

## Decisions

1. **L5-D1.** `run worker` hosts exactly one `serving` binding of one instance and claims at most one execution. Constraint: a count other than 1 refuses with `cli.run.worker.binding_count` before the registration; a later binding change adds no binding.
2. **L5-D2.** `run worker` keeps the credential, startup, handover, claim gate and supersede rules of `serve worker`. Constraint: it adds no credential source; it refuses `--token` and `--config`; the LLM credential comes only from the handover.
3. **L5-D3.** The connection opens before the binding check, so a refused run still supersedes a live process of the instance. Constraint: `docs/cli/run.md` states the effect; each worker evaluation case uses a new instance.
4. **L5-D4.** `--wait` sets the time to look for a claim, with the default `0`: one work pull. Constraint: the first pull waits for the first heartbeat answer; `run worker` also sends the first pull after the deadline; it aborts no pull at the deadline.
5. **L5-D5.** An indeterminate pull, a status of 500 or more, a superseded connection and `SETUP_UNAVAILABLE` retry with the backoff of `serve worker` for at most 300 seconds, also after the wait deadline. Constraint: the limit equals the default registration window; a retry pull that commits another claim hosts that claim.
6. **L5-D6.** The ends and the exit codes are those of [Ends](#ends). Constraint: a release with a `stop` exits `0`; `ended` and `failed` exit `5` and keep the registration; `version_mismatch` exits `5` and deregisters, as `serve worker` stops, except L5-D9; `no_work` and `binding_drained` exit `6`; `gate_closed` exits `7`.
7. **L5-D7.** The result is one JSON line on stdout with no agent content. Constraint: the operational log stays on stderr; no line holds a credential value.
8. **L5-D8.** A claim that arrives with the pull that a stop aborts gets a release with `worker_stopped`. Constraint: `serve worker` sends no such release today; L6 builds it in the host function.
9. **L5-D9.** At `version_mismatch`, a failed release of a live execution or a kept claim ends the run with `failed` and `worker.stop.execution_live`, as a stop does (Aelita, 2026-12-05). Constraint: the run keeps the registration; LB3 PR 4 changes the engine.

## Open questions for Ulrich

None.
