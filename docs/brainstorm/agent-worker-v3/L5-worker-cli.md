# L5: The worker CLI

Status: `draft`.

Back to the [index](index.md). The terms follow the [glossary](index.md#glossary). [L1](L1-model.md) is the model that this page satisfies. [L2](L2-agent-cli.md) is the sibling command `run agent`. Each KanthorD path starts at `engine/`. The code of today is engine `43438314`.

## Goals

1. **G1.** `kanthord run worker` claims one execution of one worker instance, runs it, releases it and exits. The page states the full CLI contract: the command, each input, the output, the exit codes and each diagnostic code.
2. **G2.** `run worker` keeps each rule of `serve worker` that the instance key, the machine key, the handover and the claim follow. It adds only the rules of one claim.
3. **G3.** Each credential rule of L1 for `run worker` maps to one CLI rule and one diagnostic code. No rule becomes weaker.
4. **G4.** Each public behavior of L5 is an end-to-end acceptance check or a unit-level rule with its owning module ([index](index.md#reading-order)).
5. **G5.** Each need of L5 from the worker is a requirement on [L6](index.md#layer-files), not an L6 design.

## Evaluation of the direction

(G1)

### R5. The worker CLI runs `coder@1` against a KanthorD server (fits)

- **Evidence.** `serve worker` hosts each binding of one instance and pulls work until it stops (`docs/cli/other.md`, section `serve worker`; `pullLoop` in `src/apps/worker/pull-loop.ts`). `coder@1` is a released worker of the catalog (`WORKER_CATALOG` and `RELEASED_WORKER_NAMES` in `src/worker/catalog.ts`).
- **Fit.** `run worker` hosts the one binding of one instance and claims at most one execution. The worker of the binding decides the worker that runs: `coder@1`, `reviewer@1` or another worker of the catalog. The command holds no worker name.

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
- `run worker` calls public API operations over HTTP only. It opens no database, reads no server configuration and reads no `cli.yaml`, as `serve worker`.
- `serve worker` stays the long-running process. `run worker` adds no option to it and changes none of its rules.

## Options

(G1, G2)

| Option              | Question                                | Rule                                                                                                                                         |
| ------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `--instance <name>` | Which worker instance runs?             | The rule of `serve worker`: it selects the instance file, or it equals the `name` of `KANTHORD_WORKER_CONFIG`                                |
| `--endpoint <url>`  | Which server?                           | The rule of `serve worker`: the option, then `KANTHORD_ENDPOINT`, then the `endpoint` of the instance configuration                          |
| `--wait <duration>` | How long does the run look for a claim? | A duration of the form of `--budget` of `run agent` ([L2 Budget](L2-agent-cli.md#budget)), or `0`. Default `0`: one work pull. Maximum `24h` |

- `--token` is refused with `cli.run.worker.token`, before the run sends a request ([L1](L1-model.md#credentials-that-never-enter-the-agent)).
- `--config` is refused with `cli.run.worker.config`, because the run reads no server configuration.
- A repeated single-value option gives `cli.option.duplicate`. An invalid `--wait` value gives `cli.run.worker.option_invalid`.

## Credentials

(G2, G3)

1. **Instance key.** The instance key is the only start credential and the only credential toward the server ([L1](L1-model.md#credentials-that-never-enter-the-agent)). `run worker` reads it from `KANTHORD_WORKER_CONFIG` or the instance file, with the source rules, the file checks and the codes of `serve worker` (`resolveInstanceConfiguration` in `src/apps/worker/instance-config.ts`; `audit` and `readPrivate` in `src/kernel/files.ts`).
2. **Machine key.** `run worker` reads the machine key at each use and caches none, as `serve worker` (`src/apps/worker/copy-keys.ts`).
3. **Handover.** `run worker` takes the handover of its execution with `takeHandover` (`src/apps/worker/handover.ts`). The LLM credential of each agent session comes only from the handover. `run worker` reads no `--auth` file and declares no `--auth` option.
4. **No credential in the output.** The result line and each stderr line hold no instance key, machine key, client secret, worker token or handed-over credential value.
5. **Child environment.** The agent processes of the instance do not receive `KANTHORD_WORKER_CONFIG`, `KANTHORD_MACHINE_CONFIG`, `KANTHORD_TOKEN` or `KANTHORD_ENDPOINT`, as for `serve worker`.

## One binding

(G1)

1. `run worker` hosts exactly one binding. The connection answer `worker.instance.connect` lists the bindings that list the instance.
2. When the answer lists no binding or more than one binding, the run refuses with `cli.run.worker.binding_count`. The `count` row holds the number. The run registers nothing and sends no claim.
3. Reason: a pull of one binding can commit a claim that the run then cannot host, and an aborted pull leaves a claim with no worker until its lease ends (`docs/cli/other.md`, section `serve worker`, the stop rules). One binding gives one pull at a time.

## Run order

(G1, G2)

1. Parse the command line. Refuse `--token` and `--config`. Check `--wait`.
2. Resolve the instance configuration and the endpoint. Run steps 2 to 5 of the startup of `serve worker`: the endpoint check, the pi tool install, the worker token with the version check and the record `Worker instance ready`.
3. Open the connection with `worker.instance.connect`. Run the check of [One binding](#one-binding).
4. Register the binding. Log `Worker application ready`.
5. Start the instance heartbeat, the work read, the copy checks and the token renewal of `serve worker`. The claim gate stays closed until the first heartbeat answer, as for `serve worker`.
6. Read the clock once. The wait deadline is that instant plus `--wait`.
7. Send one work pull with `scheduler.work.pull` when the gate is open. A closed gate sends no pull and reads the gate again after 250 ms.
8. For no claim: when the clock is before the wait deadline, go to step 7. Else go to step 10 with the end `no_work`. When the gate stayed closed until the deadline, the end is `gate_closed`.
9. For a claim: host the execution with the rules of `serve worker`: the handover, the execution setup, the chain, the claim watch and the release. The end is the `kind` of the record `execution ended`: `released`, `closed` or `ended`.
10. Stop the instance loops. Deregister the binding. Write the [result](#result). Exit with the code of [Exit codes](#exit-codes).

- The run never aborts a work pull at the wait deadline. It sends no new pull after the deadline. Reason: an aborted pull can commit a claim with no worker until its lease ends. The run therefore waits at most `--wait` plus one pull, and one pull lasts at most 90 seconds (`src/scheduler/contract.ts`).
- A refusal or a failure at steps 1 to 4 writes no result and exits `1`. It releases what the run acquired, as a startup failure of `serve worker`.
- A pull answer that fails its schema ends the run with `gateway.client.answer_invalid`. A `gateway.registration.required` answer registers the binding again, as for `serve worker`.
- A signal starts the [shutdown](#shutdown).

## Supersede

(G2)

1. One connection of an instance is current. `run worker` opens the connection as `serve worker` does, so a `serve worker` of the same instance gets `worker.instance.connection_superseded` and exits `3`.
2. When a later process of the same instance takes the connection, `run worker` ends with `worker.instance.superseded`, keeps its registration and exits `3`, as `serve worker`. A live execution then has no worker until its lease ends.
3. `docs/cli/run.md` tells the developer to run `run worker` with an instance that no `serve worker` runs.

## Shutdown

(G1, G2)

1. The first SIGINT or SIGTERM stops further pulls and aborts the outstanding pull, as for `serve worker`.
2. With a live execution, the run pushes the coder checkpoint and releases the execution with `worker_stopped`, as for `serve worker`. A review ends with no assessment.
3. The run then deregisters the binding, writes the result with the end `stopped` and exits `2`.
4. A failed release exits `1` with `worker.stop.execution_live`. A failed deregistration exits `1` with its code.
5. The 10-second watchdog of `serve worker` applies when no execution is live (`src/apps/worker/index.ts`).
6. `SIGHUP` reopens nothing.

## Output

(G1, G3)

### Result

The run writes one JSON line to stdout after step 10. The operational log stays on stderr as JSON lines, as for `serve worker`.

| Field          | Value                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `end`          | `released`, `closed`, `ended`, `no_work`, `gate_closed` or `stopped`                                   |
| `instance`     | The instance name                                                                                      |
| `worker`       | The worker name of the binding, for example `coder@1`                                                  |
| `execution_id` | The claimed execution, or `null` for `no_work` and `gate_closed`, and for `stopped` before a claim     |
| `reason`       | The `reason` of the record `execution ended` for `ended` and for `released` with a `stop`; else `null` |
| `code`         | The `code` of the same record; else `null`                                                             |
| `duration_ms`  | The time from the clock read of step 6 to the result                                                   |

- `reason` and `code` hold no secret: the record `execution ended` removes secrets today (`docs/cli/other.md`, section `serve worker`).
- The result holds no agent content. The server keeps the session entries of the execution.

### Exit codes

(G1)

Aelita decision: the values of the table. They keep the codes of `run agent` and `serve worker` where the meaning is the same.

| Exit | End or cause                                                                                                             |
| ---- | ------------------------------------------------------------------------------------------------------------------------ |
| `0`  | `released` or `closed`: the server has the outcome of the execution                                                      |
| `1`  | A refusal or a failure of steps 1 to 4, the end `ended`, a failed release or deregistration, or a Commander syntax error |
| `2`  | `stopped`: SIGINT or SIGTERM                                                                                             |
| `3`  | `worker.instance.superseded`                                                                                             |
| `6`  | `no_work`: no claim before the wait deadline                                                                             |
| `7`  | `gate_closed`: the machine claim gate stayed closed until the wait deadline                                              |

- A release with a `stop` exits `0`. The server records the stop, and the worker did its part. The `code` of the result names the stop.
- The end `ended` exits `1`, as an execution of `serve worker` that ends with no release and no closure.

## Diagnostic codes

(G1, G3)

Each new code of `run worker` has the form `cli.run.worker.<reason>` ([L2-D13](L2-agent-cli.md#decisions)). The startup codes of `serve worker` stay: `worker.start.*`, `worker.instance.*`, `worker.machine.*`, `worker.version.*` and `worker.handover.*`.

| Code                            | Condition                                                       | Rows     | Source                          |
| ------------------------------- | --------------------------------------------------------------- | -------- | ------------------------------- |
| `cli.run.worker.token`          | `--token` is on the command line                                | `option` | [L1-D17](L1-model.md#decisions) |
| `cli.run.worker.config`         | `--config` is on the command line                               | `option` | [Options](#options)             |
| `cli.run.worker.option_invalid` | A `--wait` value fails its rule                                 | `option` | [Options](#options)             |
| `cli.run.worker.binding_count`  | The connection answer lists no binding or more than one binding | `count`  | [One binding](#one-binding)     |

## Requirements on L6

(G5)

1. L6 gives one function that hosts one claimed execution and returns the `kind`, `reason` and `code` of the record `execution ended`. `serve worker` and `run worker` both call it.
2. L6 gives one function that sends one work pull for one registration and returns the claim or no claim. Today `requestWork` and `nextStep` are private to `pullLoop` (`src/apps/worker/pull-loop.ts`).
3. L6 names the read command for the session entries of an execution, for [L1 AC18](L1-model.md#checks).

## Acceptance checks

(G4)

Each check runs the built `kanthord run worker` as a process against a local KanthorD server as a process. The only stub is the LLM stub at the outside edge. A refusal means: exit code `1`, no result, and the first stderr line that is no JSON line starts with the diagnostic code.

### L5 fixtures

- **Server.** A local KanthorD server, a project and one binding of `coder@1` that lists the instance I.
- **I.** A worker instance from `worker instance create`, as an instance file with mode `0600`.
- **Stub.** The LLM stub of [L2](L2-agent-cli.md#l2-fixtures). The custody of the server holds the key K as the `openai-compatible` credential of `swe@1`, routed to Stub, sealed to I.
- **E.** One claimable `implement` execution of `coder@1`. The scripted answers make the coder commit one file and end its turn.
- **Run.** `kanthord run worker --instance I --endpoint <server>`.

### Checks

1. **L5-AC1. A run claims one execution, runs it and exits.**
   - Fixture: Server, I, Stub, E.
   - Command: Run.
   - Pass: exit `0`. stdout holds one result line with `end` `released`, `worker` `coder@1` and `execution_id` E. The server shows E released. The server lists no registration of I. stdout and stderr hold K, the private key of I and the client secret zero times.
2. **L5-AC2. A run with no work exits after one pull.**
   - Fixture: Server, I, Stub, no claimable execution.
   - Command: Run.
   - Pass: exit `6`. The result has `end` `no_work` and `execution_id` `null`. The server lists no registration of I. Stub receives no request.
3. **L5-AC3. A signal releases the live execution.**
   - Fixture: Server, I, Stub, E. Stub holds the first answer until the test sends SIGTERM.
   - Command: Run, then SIGTERM after Stub receives the first request.
   - Pass: exit `2`. The result has `end` `stopped` and `execution_id` E. The server shows E released with the stop `worker_stopped`. The server lists no registration of I.
4. **L5-AC4. A second binding refuses the run.**
   - Fixture: Server, I, a second binding that lists I.
   - Command: Run.
   - Pass: refusal with `cli.run.worker.binding_count`, `count` `2`. The server lists no registration of I and no claim.
5. **L5-AC5. A later process supersedes the run.**
   - Fixture: Server, I, Stub, E. Stub holds the first answer.
   - Command: Run. After Stub receives the first request, start `kanthord serve worker --instance I`.
   - Pass: `run worker` exits `3`, and its stderr names `worker.instance.superseded`. It writes no result.

### Unit-level rules

1. **U12, from L1 AC17.** `kanthord run --help` lists `agent` and `worker`. Module: the program of the CLI (`src/apps/cli/index.ts`).
2. **U16, from L1 AC9.** `run worker` refuses `--token` before it sends a request. Module: the option parser of `run worker`.
3. **L5-U1.** `run worker` refuses `--config`. Module: the option parser of `run worker`.
4. **L5-U2.** `--wait` accepts `0` and a duration up to `24h`, and refuses each other value. Module: the option parser of `run worker`.
5. **L5-U3.** No work pull is aborted at the wait deadline. Module: the one-claim loop of `run worker`.

## Handoffs to later layers

- [L6](index.md#layer-files): the [requirements](#requirements-on-l6).
- L7: the worker evaluation runs `run worker` as the process of each worker case.
- LB: the build of `run worker`, its page in `docs/cli/run.md`, and the leaf count of that page.

## Decisions

1. **L5-D1.** `run worker` hosts exactly one binding of one instance and claims at most one execution. Constraint: the run refuses an instance with no binding or more than one binding with `cli.run.worker.binding_count`, before it registers.
2. **L5-D2.** `run worker` keeps the credential, startup, handover, claim gate and supersede rules of `serve worker`. Constraint: it adds no credential source; it refuses `--token` and `--config`; the LLM credential comes only from the handover.
3. **L5-D3.** `--wait` sets the time to look for a claim, with the default `0`: one work pull. Constraint: the run never aborts a work pull at the wait deadline.
4. **L5-D4.** The run deregisters its binding before exit, except at a supersede. Constraint: a supersede keeps the registration, as for `serve worker`.
5. **L5-D5.** The exit codes are `0` for `released` or `closed`, `1` for a refusal, a failure or `ended`, `2` for `stopped`, `3` for a supersede, `6` for `no_work` and `7` for `gate_closed`. Constraint: a release with a `stop` exits `0`, and the result names the stop.
6. **L5-D6.** The result is one JSON line on stdout with no agent content. Constraint: the operational log stays on stderr; no line holds a credential value.

## Open questions for Ulrich

None.
