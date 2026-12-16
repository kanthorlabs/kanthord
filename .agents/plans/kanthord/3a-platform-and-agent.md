# Slice 3a: platform and agent as code

Status: built, in issue #84. Planned in issue #77. The human ruled D5 to D7 and D9 to D14 as recommended on 2026-12-11, as R46 to R54, and D8 in the form that the human asked for, as R55. In the review of pull request #78, the human renamed `OutputCheck<T>.errorList` to `errors`, as R56. In the review of pull request #86, the human ruled that the session entry does not need `endOtherProcess`, as R57. The DbC run of step 1 found F40 to F42, and the build fixes each one. "What the build found" lists where the build left the plan.

`3-worker-and-client.md` holds the rulings of slice 3 (R1 to R45) that this plan names. The contracts that this layer changes are in `2a-agent-in-container.md`, `2b-mount-rule.md` and `2f-message.md`.

## Result

The agent is code. `ContainerPlatform` creates a container whose main process waits, and `ContainerAgent<T>` starts the session entry in it by `podman exec`. `agent run` is a thin command on top of the two classes: it creates a platform, asks it for an agent, calls `run` once, and stops both. Every E2E test of slice 2 passes on the new code, the seven tests of `--message` included, with the address of the fake in the place of a models file.

## Why

- The worker of 3b imports the agent and calls it in the client process (R1). `runAgent` and the module-level `runState` of `agent/src/container.ts` serve one agent run in one process, and a client hosts several workers (R2).
- The worker runs the verification in the container of the agent after the agent settled (R10). So the session entry can no longer be the main process of its container.
- R30 removes the models file: pi knows its models and their prices (T37), and `--base-url` points a provider at the fake (T38).

## What the DbC run showed

Run on 2026-12-11 at `e7a8aee`, on the contracts of 2a, 2b, 2e and 2f. See `.dev/findings/README.md`, "The DbC check before layer 3a".

- **2e and 2g:** the probes of `.dev/dbc/slice-2g` carry the clauses of the output file: 14 clauses, 64 probes, all held. F37, F38 and F39 are fixed by #73.
- **2a, 2b and 2f:** `.dev/dbc/slice-2a/report-3a.md`: 37 clauses, 98 probes, 89 held, 9 broken, 0 invalid.
- **F40, a gap.** `RunInput` takes every form that only the command refuses: a variable `1BAD` or `NODE_OPTIONS`, the same variable twice, the target `/` or `/kanthord`, two overlapping targets, and the network `--privileged`. The worker calls the code and not the command (R1), so these rules must move into the schemas of this layer.
- **F41, a breach of plan ruling 48.** A message line of exactly 1 MiB with CRLF is refused with `error.agent.message.too_large`. The byte limit counts the carriage return that sanitizing removes.
- **F42, a breach of an example.** The usage line of `2b-mount-rule.md` has no `[--message]`.
- **Held:** a byte order mark before a message line, the number of a line after a blank line, a hostile key in a message line, and the error codes of `contracts/src/v1/agent.ts` against the tables of the three plans.

## What the trials showed

They ran on 2026-12-11 on macOS (Podman 5.5.1) and on `homelab` (Debian 13, Linux 6.12, rootless Podman 6.1.3, R45), with the image of `main` at `e7a8aee`. The scripts are in `.run/trial-slice-3a/`. Each result held on both machines, except where the table says otherwise. Every value of a credential was made up.

| # | Trial | Result |
| - | ----- | ------ |
| T39 | T32 on Linux: a process that `podman exec` starts in a container whose main process is `sleep infinity` (`exec.sh`, cases A to F) | **The same as T32 on macOS.** `/run/.containerenv` is there inside an exec. A `SIGTERM` to the `podman exec` process on the host does not reach the process in the container: the host process ends (with 1 on Linux, 143 on macOS), and the process stays alive. `kill -TERM <pid>` from a second exec runs the handler: exit 65 after 0.21 seconds. **`podman stop` never runs the handler of an exec process:** with `sleep` as the main process it kills after the limit (3.19 seconds with `--time 3`), and with `--init` after 0.15 seconds, both with exit 137. A file that one exec wrote outside `/work` is there for the next one. |
| T40 | T36 on Linux (case J) | **The same as T36.** `podman exec --env <name>` takes the value from the caller for that exec only. A second exec and the main process do not have it. `podman cp` puts a file into the running container. |
| T41 | The real session entry by `podman exec`, with no models file: `ModelRuntime.create({ modelsPath: null })` and `registerProvider(provider, { baseUrl })` from a variable, in an image patched for the trial (`session-exec.ts`, S1 and S7) | **It works.** The model `anthropic/claude-sonnet-4-6` of pi, the fake as its address, and `ANTHROPIC_API_KEY` by `--env`: exit 0, 26 event lines ending with `agent_settled`, `hello.txt` in `/work`, one session file, and two requests to the fake with the model id of pi. The container still runs after the exec. **A model that pi does not know** gives exit 65 and `error.agent.model.unknown`. **No key** gives exit 65 and `error.agent.prompt.failed` with the text of pi, "No API key found for anthropic", and no request. |
| T42 | A stop of the session entry from a second exec (S2 and `frozen.sh`) | **`podman top <name> pid args` gives the pid of the session entry** in the namespace of the container. `kill -TERM` from a second exec: exit 65 and `error.agent.prompt.stopped` after 0.2 to 0.3 seconds, the last event `agent_settled` with `aborted: true`, one session file, and no process of the agent left. **A frozen session entry** (`kill -STOP`) ignores the `SIGTERM`, and `kill -KILL` from a second exec ends the exec with 137. |
| T43 | A stream through `podman exec --interactive` (B2, B3 and S3) | **Each line reaches the process, and the end of the input reaches it as an end of file.** With the session entry: a message sent at `tool_execution_start` is in the next request, and the exec exits with 0 after the input closes at `agent_settled`. **When the `podman exec --interactive` process on the host dies, the process in the container reads an end of file:** the session entry then goes on to the settle by itself. Without `--interactive`, it stays alive. |
| T44 | What a command of the agent can do to a session entry that is not the first process (G, H, L, S5, S6) | **It can kill it.** `kill -KILL $PPID` in a `bash` call ends the exec with 137, with no error line, and the event lines end in the middle of the tool call. **It can write to its standard error** by `/proc/$PPID/fd/2`: the exec exits with 0 and the standard error holds the forged line. A forged line on `/proc/$PPID/fd/1` is on the standard output, as R74 accepts for `/proc/1/fd/1` today. **A background process that an exec leaves becomes a zombie when it ends,** with `sleep` as the main process. With `--init`, `podman-init` reaps it. **An exec ends when its process ends,** also when a child holds its standard output open. |
| T45 | A second exec that opens the session file of the first one with `SessionManager.open` (S4) | **One session file, and the second request holds the first prompt, the first answer and the second prompt.** The session header of the second exec has the id of the first. This is the base of R42, in layer 3c. |
| T46 | The cost of an exec (K) | One `podman exec <name> true` takes 0.11 to 0.16 seconds. One `podman run --rm` takes 0.15 seconds. |

## Scope

In scope:

- `contracts/src/v1/platform.ts`, new: `Runnable<I, O>`, `Agent<T>`, `Platform`, `AgentParams<T>`, `Llm`, `RunInput` and `CommandOutput` (D13).
- `contracts/src/v1/output.ts`: the types of R55 and the rename of the form of 2e to `CoderOutput`, whose schema computes its `verdict` (D8).
- `contracts/src/v1/agent.ts`: the parameters of `ContainerPlatform` as a schema with the rules of form of F40, `--base-url`, and the removal of the models file (R30). The meaning of D10. The two codes of D7 are named in this plan only, and join the contract in 3c.
- `agent/src/`: `ContainerPlatform` and `ContainerAgent<T>`, the session entry on `podman exec` with `registerProvider`, and `agent run` and `agent stop` on top of them. `runAgent` and `runState` go (R2).
- F41 in `agent/src/message.ts`.
- The E2E tests of slice 2 on the new setup, and the new cases below.
- `checks/singular-name.ts`: `mounts`, `variables` and `errors` join `exceptionWordSet`, with a case of `e2e/gate.test.ts` (R6, R56).
- New terms in `docs/vocabulary.md`: `platform` (R13), `llm` (R30) and `working directory` (R7).

Out of scope:

- `Platform.run`, the mount of the repository copy and the output directory: layer 3b. `Platform.read`: layer 3e (R43).
- The read of the output file by `run` (R8): layer 3b, the first caller that gives a definition. This layer writes its type only (D8).
- The refusal of a second `run` while one is in flight, and the continued session file: layer 3c, the first caller that calls `run` twice (R42). This layer names the error code (D7).
- The system prompt of KanthorD and the thinking level (R5).
- The worker, `Mission`, `client.json` and the lint of R12 on the files of a worker: layer 3b.

## The interfaces (R3, R12, D5, D6, D12 to D14)

Proposed for `contracts/src/v1/platform.ts`:

```ts
export interface Runnable<I, O> {
	start(): Promise<void>;
	run(input: I): Promise<O>;
	stop(): Promise<void>;
}

export interface Agent<T> extends Runnable<RunInput, T> {}

export interface Platform extends Runnable<string, CommandOutput> {
	agent(params: AgentParams<never>): Agent<undefined>;
	agent<T extends Output>(params: AgentParams<T>): Agent<T>;
	read(path: string): Promise<Buffer>;
}

export interface AgentParams<T extends Output> {
	output?: OutputDefinition<T>;
}

export const Llm = z.strictObject({
	model: ModelReference,
	variables: VariableList,
	base_url: WebUrl.optional(),
});
export type Llm = z.infer<typeof Llm>;

export interface RunInput {
	prompt: string;
	llm: Llm;
	output?: string;
	message?: Readable;
	event?: Writable;
}

export interface CommandOutput {
	status: number;
	stdout: string;
	stderr: string;
}
```

- `CommandOutput` above is the shape of R54. R85 of the plan of 3b ruled first, so 3a writes `{ exitCode, stdout, stderr, cutByteCount, durationMs }` (`3b-mission-and-first-task.md`, "`Platform.run` and `CommandOutput`").
- `agent()` has two forms. With a definition it gives an `Agent<T>`, whose `run` resolves with the output that it read. With none it gives an `Agent<undefined>`, whose `run` resolves with nothing (R8), as the one of `agent run` does. The form with no definition comes first: TypeScript takes the first form that matches, and `agent({})` matches the generic form too, with `T` as `Output`. Tried with `tsc` 7.0.2 and zod 4.6.7 on 2026-12-11: in this order `agent({})` is an `Agent<undefined>` and `agent({ output })` an `Agent<T>`.
- `VariableList` is a list of `VariableName`, unique, with no reserved name of R49 and R66 of slice 2 (F40). A name that the image sets is checked by `run`, which knows the image.
- `RunInput` is a schema too: `prompt` is a text that is not empty, `output` is a `pathname` of R91 of slice 2, and `message` and `event` are streams. A stream is no value for zod, so the schema checks that each one is a stream of Node.
- `AgentParams<T>` has no other field in 3a. The system prompt joins it with the layer that builds it (R5).

The parameters of `ContainerPlatform`, proposed for `contracts/src/v1/agent.ts`, as the options of `agent run` that go to the platform:

```ts
export const ContainerPlatformParams = z.strictObject({
	name: Name.optional(),
	directory: OptionText,
	session: OptionText,
	mounts: MountList,
	network: NetworkName.optional(),
});
```

- `MountList` refuses the target `/`, a system target of the agent and two overlapping targets, as `agent run` does today (F40). The rules that read the machine stay in `start()`: a real path, the home directory, a credential directory, a read-only source that a read-write mount reaches, and a source that is not a directory.
- `NetworkName` has the form of a name of Podman: a letter or a digit first, then letters, digits, `-`, `_` and `.`. A name that breaks the form is `error.container.network.unknown` with the name in the detail: no network of Podman has that name. Today `agent run` passes it to `podman network exists`, which gives 1 for `bad/name`, so `error.container.network.unknown`, and 125 for `--privileged`, an unknown flag, so `error.container.engine.unavailable`. Tried with Podman 5.5.1 on 2026-12-11. A network that does not exist stays `error.container.network.unknown`, from `start()`.
- `MountTarget.modelFile` and the system target `/config/models.json` go with the models file (R30). `RunInput.modelFile` goes.
- The old `RunInput` of `agent.ts` goes. The command reads its options into `ContainerPlatformParams` and the new `RunInput`.

## The output (R55)

Proposed for `contracts/src/v1/output.ts`, in the form that the human asked for: the verdict is part of the output, and an output source only reads.

```ts
export type ReadVerdict = Exclude<OutputVerdict, typeof OutputVerdict.incorrect>;

export interface Output {
	readonly verdict: ReadVerdict;
}

export interface OutputDefinition<T extends Output> extends RecordDefinition<T> {}

export interface OutputCheck<T extends Output> {
	verdict: OutputVerdict;
	errors: KanthordError[];
	output: T | undefined;
}

export interface OutputSource<T extends Output> {
	read(location: string): Promise<T>;
	check(location: string): Promise<OutputCheck<T>>;
}
```

- **`Output` is the base of every kind of output.** It holds the verdict. The schema of a kind computes `verdict` from its other columns when it parses the source, once. So the verdict always belongs to the output that was read, and no second call can take the verdict of another value (F39, R93).
- **An output that was read is never `incorrect`.** `incorrect` means that no output could be read, so `Output.verdict` is `finished`, `blocker` or `remaining`. Only `check` gives `incorrect`, with its errors and no output. `OutputVerdict` is an object of numbers, so `ReadVerdict` excludes the value `OutputVerdict.incorrect` and not the key `"incorrect"`, which would exclude nothing.
- **`OutputCheck<T>.errors` is the `errorList` of 2g, renamed (R56), and keeps its type, `KanthordError[]`.** The errors of a check are not only the codes of `OutputErrorCode`: the errors of the record, from `readRecord`, have codes of their own, and `validate-output` prints the detail of each error. The rename touches `checkOutputFile`, `validate-output` in `contracts/src/command.ts` and the unit test of `output.ts`. `errors` is a plural, so it joins `exceptionWordSet` of `checks/singular-name.ts` (plan ruling 32).
- **The file holds no `verdict`.** The schema of a kind refuses a `verdict` column, so an agent cannot write its own verdict, and a test writes the sections of the file only.
- **This changes R93 of slice 2.** `checkOutputFile` is no longer the only door to a verdict: `read` and `check` of one source share one open, one limit, and the one verdict that the schema computes.
- **`read`** gives the output, or throws its error codes when the source is missing or breaks its form. `run` uses it (R8), and the worker treats a throw as `incorrect` (R27 of slice 2). The worker reads `output.verdict` of the result.
- **`check`** never throws for the content: `{ verdict: output.verdict, errors: [], output }` or `{ verdict: OutputVerdict.incorrect, errors, output: undefined }`. `validate-output` uses it. A `location` that breaks its form still throws, as R92 rules for a pathname.
- **`location`** is the word of the kind for its place: a `pathname` below the trusted directory for a file (R91 of slice 2), and a link for a link. It is `RunInput.output`. No interface holds a directory of the host: the file source gets it from the platform when the agent is created (R12).
- **`FileOutputSource<T>`** holds the open of 2g: below a trusted directory, no link at any level, the limit of 1 MiB. `checkOutputFile(directory, pathname)` becomes `new FileOutputSource(directory, coderOutputDefinition).check(pathname)`. **`LinkOutputSource<T>`** is not built. It is named only to show that the interface holds a second kind.
- **The form of 2e becomes one kind, `CoderOutput extends Output`,** because `Output` is now the base. Its schema keeps the five sections and adds `verdict` by the rule of 2e: a blocker gives `blocker`, else remaining work gives `remaining`, else `finished`. `outputDefinition` becomes `coderOutputDefinition`. The rename touches `contracts/src/v1/output.ts` and its unit test only. 3a builds the rename and the verdict of the schema, and `checkOutputFile` returns `output.verdict`, so its unit test expects `verdict` in each output that it read.
- **Who binds what.** The worker gives the form in `AgentParams<T>.output`, an `OutputDefinition<T>`. `ContainerAgent` binds it to a `FileOutputSource<T>` on its output directory, and a later platform to its own kind. `run` resolves with `source.read(input.output)`. The agent exposes no source: the worker needs only the `T` that `run` gives, and `validate-output` creates its own file source.

## The command (R30, R41)

```
agent run [--name <name>] [--mount <source>:<target>[:ro|:rw]]... [--env <name>]... [--network <name>] [--message] [--base-url <url>] --model <provider>/<model> --directory <directory> --session <directory> [--] <prompt>
```

- `--models` goes. An unknown option is the usage text, exit 2.
- `--base-url` is optional, in the form of D11. `--env` fills `llm.variables`.
- With `--message`, the standard input of the command is `RunInput.message`. The standard output is `RunInput.event`.
- On `SIGTERM`, `SIGINT` or `SIGHUP`, the command calls `stop()` of the agent and then of the platform.
- `agent stop <name>` keeps its form. It ends the session entry first, as `ContainerAgent.stop()` does, and then stops the container. `podman stop` alone never runs the handler of the session entry (T39).
- The exit codes, the error codes and the one error line stay, but for D10.

## Inside the container (level 3)

The session entry and the image are no contract (`2a-agent-in-container.md`). These are decisions of the agent, listed for the review:

- The main process is `sleep infinity` under `--init` (T39, T44): `podman-init` reaps a zombie that the agent leaves, and a stop takes 0.15 seconds in the place of the limit. The entry point of the image stays the session entry, and `ContainerPlatform` overrides it.
- `ContainerAgent.run` starts `node /kanthord/agent/src/session.ts` by `podman exec`, with `--interactive` only when `message` is given, and with `--env` for each name of `llm.variables` (T40). It passes the base URL as an argument of the session entry.
- The session entry calls `ModelRuntime.create` with `modelsPath: null` and `registerProvider(model.provider, { baseUrl })` when a base URL is given (T41).
- `stop()` runs a second small program of the image by `podman exec`: it sends `SIGTERM` to each process whose command is the session entry, waits up to the limit of 10 seconds, and then sends `SIGKILL` (T42). Then `ContainerPlatform.stop()` removes the container. A process of the agent can copy the command line of the session entry, and gets the same signal, which ends it as the stop of its container would.
- `run` reads the standard error of the exec only when the exec ends with 65, and keeps its last line, as `exitCodeOf` does today. So a line that the agent writes on the standard error of a session entry that ends with 0 is not printed (T44).
- `endOtherProcess` of `agent/src/process.ts` acts only as the first process, so it no longer runs. It goes: the end of the session entry no longer ends the processes of the agent, and the verification of 3b finds them (R10).

## Decisions, all ruled

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| D5 | How `run` gives the events of its agent to its caller (left to this plan by slice 3) | **Ruled as R46, as recommended.** **`RunInput.event`, an optional `Writable`.** `run` writes each event line to it, as the session entry printed it. `agent run` passes its standard output, and the worker of 3b a file of the execution. With no stream, the lines are dropped. Refused: a callback in `AgentParams<T>`, which fixes the sink for the life of the agent, while the stream of messages is given to each `run` (R33). Refused: a list of events in the result, which holds a whole session in memory and changes `Runnable<RunInput, T>`. | Level 2: a contract. Two-way: no caller but `agent run` yet. |
| D6 | The type of the stream of messages (R33) | **Ruled as R47, as recommended.** **A `Readable` of bytes, passed to the session entry as it is.** The session entry keeps the reader of 2f, with its line numbers and its two error codes. `agent run --message` passes its standard input, so a test can still send a broken line (R41). The worker of 3g writes JSON lines of R84 into a `PassThrough`. Refused: an `AsyncIterable<string>` of texts. It is easier for the worker, but no broken line can then reach the session entry, and the seven tests of `--message` lose three of their cases. | Level 2: a contract. Two-way. |
| D7 | The error code of a `run` while a `run` of the same instance is in flight, and of a `run` before `start()` or after `stop()` | **Ruled as R48, as recommended.** **`error.agent.run.busy` for the first, and `error.agent.run.not_started` for the second, each with no detail.** Both are mistakes of the caller, and no program of 3a can make them. So both are built in 3c, where a caller first calls `run` twice (R42, R43), with a unit test listed in `checks/e2e-first.json`. This plan only names them. Refused: one code for both, which a caller cannot tell apart. | Level 2: two error codes. Two-way: no code is written in 3a. |
| D8 | How the form of an output meets the place where the agent leaves it (R8, R89). Open again, in the form that the human asked for: an interface of an output source, and an `Output` that holds its own verdict. | **Ruled as R55, with the rename to `CoderOutput` and a verdict that excludes `incorrect`.** **`Output` is a base with `verdict`, every kind is a `T extends Output`, and `OutputSource<T>` has `read` and `check`.** See "The output" above. The verdict is computed once, when the source is parsed, and travels with the output, so `output.verdict` gives it. A source is bound to its place by the platform: `FileOutputSource<T>` now, `LinkOutputSource<T>` later. 3a writes the types, and 3b builds the file source (R43). To rule: 1. The form of 2e is renamed from `Output` to `CoderOutput`, and `outputDefinition` to `coderOutputDefinition`, because `Output` becomes the base. The other choice keeps the old name and calls the base `OutputBase`, which spares a rename and reads worse at every use. 2. `Output.verdict` excludes `incorrect`. Refused, in this round: `verdictOf(output)` on the source, which the human found to ask for a value that the source had already read. Refused before: a function `readRecordFile<T>` and an exported `verdictOfOutput`, with no interface. | Level 2: a contract, and a rename of a contract type. Two-way: no caller outside the contract and its tests. |
| D9 | What a method that is not built yet does when it is called (R43) | **Ruled as R49, as recommended.** **Nothing can call it.** In 3a, `ContainerPlatform` implements `Omit<Platform, "run" \| "read">`, and its `agent()` takes no `output`. The type checker refuses a call of a part that is not built. Layer 3b widens the class with `run` and `output`, and 3e makes it implement `Platform` in full. Refused: a method that throws a new error code, which is a contract that lives for one layer. Refused: a method that throws a plain `Error`, which is a stack trace and no error code. | Two-way: an internal of `agent/`. |
| D10 | What the exit status 137 of the session entry means, now that it is no longer the first process | **Ruled as R50, as recommended.** **`error.container.command.killed`, with a wider meaning:** "The session entry was killed: by the stop after the limit of 10 seconds, by the memory limit of its container, or by a process of its container." The detail holds the name. A command of the agent can now kill the session entry (T44), and the kernel kills it at the memory limit with the same status. Today the table says "The container did not stop in the limit and was killed". Refused: a new code for a kill that is not part of a stop. The status does not say who killed the entry, so the code cannot either. | Level 2: the meaning of an error code. Two-way. |
| D11 | The form of `--base-url` and of `llm.base_url` | **Ruled as R51, as recommended.** **`WebUrl` of `contracts/src/v1/url.ts`:** `http://` or `https://`, a host, no whitespace, no control character and no credential. A value that breaks it is the usage text and exit 2, as a malformed `--model` is. The session entry applies it to the provider of `--model`. It takes no path rule of its own: pi joins the paths of its API to the address. | Level 2: the input of a command. Two-way. |
| D12 | One shape of `llm` for `client.json` and for `run` | **Ruled as R52, as recommended.** **One schema `Llm`, with the names of the file:** `model`, `variables` and `base_url`, in snake case (R27). The client passes the object of the file into `run` with no mapping, and one schema checks both doors. Refused: `baseUrl` in the code and `base_url` in the file, two schemas for one value. | Level 2: a contract. Two-way. |
| D13 | Where the interfaces live | **Ruled as R53, as recommended.** **A new file `contracts/src/v1/platform.ts`** for the interfaces of R3 and R12, `Llm` and `RunInput`. `contracts/src/v1/agent.ts` keeps what belongs to a container and to the commands: the error codes, `Name`, `Mount`, `MessageLine`, the limits and `ContainerPlatformParams`. The interfaces do not depend on Podman, and the file says so by its imports. | Level 2: a contract. Two-way. |
| D14 | The shape of `CommandOutput`, which `Platform.run` returns (R43 asks for the interfaces whole) | **Ruled as R54, as recommended.** **`{ status, stdout, stderr }`**, a number and two texts. 3a writes the type, and the plan of 3b adds its rules: the limit of the size and what a signal gives. If the plan of 3b is ruled first with another shape, 3a takes that one. | Level 2: a contract. Two-way: nothing returns it before 3b. |

## Tests, written first

The E2E tests of slice 2 run on the new code. `e2e/support/agent.ts` drops the models file: `runArgumentList` gives `--model anthropic/claude-sonnet-4-6`, `--base-url http://<fake>:8080` and `--env ANTHROPIC_API_KEY`, with a made-up value in the environment of the test (R30).

A case number is the place of the case in its file at `e7a8aee`, from 1.

| # | File and case | Change |
| - | ------------- | ------ |
| 1 | Every case of `agent.test.ts`, `agent-mount.test.ts`, `agent-output.test.ts`, `agent-output-file.test.ts`, `agent-secret-guard.test.ts`, `agent-secret-guard-output.test.ts` and `agent-message.test.ts` | Passes with the new setup, with no change of what it asserts, but for the rows below. |
| 2 | `agent.test.ts`, case 3: the container sees only what is mounted | The `write` to `/config/models.json` and the check that the models file did not change go: there is no models file (R30). The writes to the mounts `/plain` and `/explicit` stay, on another file of the config directory, and so do the read of the host and the variables. |
| 3 | `agent.test.ts`, case 6: a failed agent run | The two cases of a models file that is missing, or that pi cannot parse, go. The case of a model that pi does not know stays `error.agent.model.unknown`. |
| 4 | `agent.test.ts`, case 7, a usage error | Gains `--models`, a `--base-url` that is not a web URL, and one with a user and a password: the usage text, exit 2 (R30, D11). |
| 5 | `agent.test.ts`, case 13, an agent run that does not stop in the limit, and `agent-output.test.ts`, case 5, an agent run that does not end normally | `podman kill --signal STOP` signals the first process, which is `podman-init` now. Each test freezes the session entry by `podman exec <name> kill -STOP <pid>`, with the pid from `podman top`. Each asserts the same: `error.container.command.killed` after 10 seconds, and no container. |
| 6 | `agent.test.ts`, case 2, `codemode` | The list of decision models comes from pi, with the key of the test. The case asserts that `models` is an object and that the list is a list, and no longer that it is empty. |
| 7 | `agent-mount.test.ts`: case 2, `--models /`; case 6, the targets `/config/models.json` and `/config`; case 10, a models file inside the session directory | The cases of `--models` go with the option. `/config/models.json` and `/config` leave the list of system targets of case 6, because `/config/models.json` is no longer one (R30), and `/config` is accepted as a target. A read-only `--mount` inside the working directory keeps `writable_source`. |
| 8 | `agent-mount.test.ts`, case 8, a credential from a variable | Unchanged in what it asserts: it is now how every test reaches the fake. |
| 9 | `agent-output.test.ts`, case 1, the cost of a turn | The price of `anthropic/claude-sonnet-4-6` in the installed pi, in the place of the price of a models file (R30). |
| 10 | `agent-output.test.ts`, case 6, a model with no price | Unchanged in what it asserts, with a model of pi that has no price and speaks the API of the fake: pi 1.8.0 has `vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free`, on `anthropic-messages`, with the key `AI_GATEWAY_API_KEY`. Not tried: step 2 tries it first. If no such model reaches the fake, the case goes to the human before step 4, as a change of what a test asserts. |
| 11 | `agent.test.ts`, new case 15: a command of the agent kills the session entry with `kill -KILL $PPID` (T44) | Exit 1 and `error.container.command.killed` (D10). No container is left. |
| 12 | `agent.test.ts`, case 9, a refused mount or network | Gains a network name that breaks the form of `NetworkName`: `error.container.network.unknown` and no container (F40). |
| 13 | `agent-message.test.ts`, case 5 | Gains a line of exactly 1 MiB with CRLF, which is accepted (F41). |
| 14 | `gate.test.ts` | A name with `mounts`, `variables` or `errors` passes the check of singular names (R6, R56). |

Rows 2, 3, 6, 7 and 9 change what a test asserts, so each one is a level 2 change, listed in the pull request. Each one follows R30, which the human ruled.

No unit test and no integration test is planned in 3a, so `checks/e2e-first.json` gains no entry. The unit test of `contracts/src/v1/output.ts` has its entry already. F40 is checked through `agent run`: the command reads its options only through `ContainerPlatformParams` and `RunInput`, so the cases of `agent-mount.test.ts` and `agent.test.ts` that refuse a variable, a target or a network are the check of the schemas. `.dev/` is not in the repository, so the DbC probe of `.dev/dbc/slice-2a` is evidence, not a check.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/platform.ts` | New: the interfaces, `Llm` and `RunInput` (D5, D6, D8, D12 to D14). The contract commit of step 3. |
| `contracts/src/v1/output.ts` | `Output`, `ReadVerdict`, `OutputDefinition<T>`, `OutputCheck<T>` and `OutputSource<T>` as types, and the rename of the form of 2e to `CoderOutput` (D8). `FileOutputSource<T>` is built in 3b. The contract commit of step 3. |
| `contracts/src/v1/agent.ts` | `ContainerPlatformParams`, with the rules of F40. `--base-url`. The models file goes (R30). The meaning of `error.container.command.killed` (D10) and the names of D7 in the plan only. `ContainerPlatformParams` in the contract commit of step 3, and the removal of the old `RunInput` and of the models file in the contract commit of step 5. |
| `checks/singular-name.ts` | `mounts`, `variables` and `errors` join `exceptionWordSet` (R6, R56). |
| `e2e/gate.test.ts` | The case of R6. |
| `e2e/*.test.ts`, `e2e/support/agent.ts` | The rows above. |
| `.agents/plans/kanthord/2a-agent-in-container.md` | The usage line, the rules of `run` without `--models`, the session entry under `podman exec`, the meaning of D10. |
| `.agents/plans/kanthord/2b-mount-rule.md` | The usage line is marked as the form of 2b, before 2f (F42). |
| `.agents/plans/kanthord.md` | Plan ruling 32: `mounts`, `variables` and `errors` are exceptions, and `--models` no longer is (R6, R30, R56). |
| `docs/vocabulary.md` | `platform`, `llm`, `working directory`. |
| `.agents/plans/kanthord/3-worker-and-client.md` | The status of 3a, and the rulings of D5 to D14 from R46. |

`AGENTS.md`, `package.json` and the workflows do not change. No dependency is added.

## Steps

1. Open the issue and the branch `feat/#<issue>-platform-and-agent` in a worktree under `.dev/`.
2. Change `e2e/support/agent.ts` and the tests of the table. They fail. Commit nothing yet.
3. Commit the part of the contract that adds, on its own and green: `contracts/src/v1/platform.ts`, the types of `contracts/src/v1/output.ts` with the rename to `CoderOutput`, its verdict and its unit test, and `ContainerPlatformParams` in `contracts/src/v1/agent.ts`. The old `RunInput` and `MountTarget.modelFile` stay, because the code of 2a still uses them.
4. Build `ContainerPlatform`, `ContainerAgent<T>` and the stop program, move the session entry to `registerProvider`, and put `agent run` and `agent stop` on top. Remove `runAgent` and `runState`. Fix F41.
5. Commit the tests with the code that makes them pass. Then commit the part of the contract that removes, on its own: the old `RunInput` and `MountTarget.modelFile` of `contracts/src/v1/agent.ts`, which no code uses any more.
6. Run the gate on the Mac, and the agent tests on `homelab` (R45). GitHub Actions is the gate on Linux.
7. Run the probes of `.dev/dbc/slice-2a` again, with the image built first. F41 and F42 must hold. The clauses of `RunInput` change to the new schemas, by D13.
8. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved the contract and each changed assertion of the table.
- The pull request is merged.

## What the build found

- **Without `endOtherProcess`, R74 no longer holds for a process that outlives its command.** With `/proc/$PPID/fd/2`, the standard error of the session entry under `podman exec`, the loop case of `e2e/agent-output.test.ts`, case 8, ended with a forged `error.agent.prompt.stopped` after the true error line. The human ruled that the session entry does not need `endOtherProcess` (R57): the loop case goes, and the limit joins "Known limit". Case 8 now writes to `/proc/$PPID/fd/2`, the true standard error of the session entry: with `/proc/1/fd/2` it wrote to `podman-init` and proved nothing.
- **A rule of form comes before a rule of the machine.** The target rules moved into `MountList` (F40), which runs before `start()`. So `--mount /:/` gets `error.container.mount.root_target`, and no longer `root_source`, in case 7 of `e2e/agent-mount.test.ts`.
- **`env.missing` and a name that the image sets** are checked by `run`, after the platform created the container. The container is removed before `agent run` ends, so the cases still leave no container.
- **The convention check reads the input side of a schema.** `z.toJSONSchema` cannot represent the transform that computes `verdict`, so `checkConvention` and its unit test read the schema with `io: "input"`, the columns of the file. A schema with no transform gives the same columns.
- **`ModelReference` is a text, no longer a pair.** A schema that a caller parses twice must give the same value, and the worker passes the `llm` of `client.json` into `run` (R52). `modelPartOf` splits it where it is needed.
- **The detail of `error.container.mount.malformed`** names the option, `{"option":"mount"}`. Before, it named the field of the old `RunInput`, `mountList`. The schema `Mount` gives the same detail to a caller of the code. `MountText` only splits the text of `--mount` and passes the parts to `Mount`, so one schema holds the rules of form, and each part is trimmed, as a name of `--env` and `--network` is.
- **An exit with 65 whose last line of the standard error is no error line** gives `error.agent.prompt.failed` with that line in `message`. Before, `agent run` printed the line as it was. The session entry always ends with its error line, so only a process that the agent left can cause it (R57).
- **When the event stream closes or fails, `run` drops the rest of the events** and the agent run goes on to its end, as with no stream (R46). Before the fix, `agent run | head -c 300` never ended: `podman exec` waited on a full pipe, and the container stayed.
- **Row 10 tried:** `vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free`, with `AI_GATEWAY_API_KEY`, reaches the fake and costs 0.

## Known limit

- **A process that a command of the agent leaves can forge the error line** of a failed agent run, by a write to `/proc/$PPID/fd/2` after the true error line (R57). A forged line before the true error line, and a line after an exit with 0, never reach the standard error of `agent run`.
- **A command of the agent can end the session entry** (T44): it runs as root in the same container, and the session entry is no longer the first process, which Linux protects. The worker sees `error.container.command.killed` (D10). The human accepted a forged line of the output for the same reason (R74).
- **A `SIGKILL` of `agent run` leaves a container that waits forever.** Today the container ends when the session entry ends. Now its main process is `sleep infinity`, so it stays until `agent stop <name>` or `podman rm`. An agent run with no name has no name that `agent stop` takes. Layer 3d ends the containers that a client left, by their label.
- **When the `podman exec` process on the host dies, the session entry goes on** to its settle (T43), and its events are lost. The next `stop()` ends it.
- **The cost that a test expects depends on the prices of the installed pi** (R30).
