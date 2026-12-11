# KanthorD implementation plan

Status: approved by the human. Items under "Rulings" are decided. Items under "Proposed" get their final form in the slice that uses them.

## What KanthorD is

- **Server**: the control plane. It owns tasks and their resources (links, dependencies, constraints), decides which task a client gets, and receives every output (outcome, evidence, handoff). Clients talk to each other only through the server.
- **Agent**: our customized pi coding agent, built on the pi SDK and extended through pi extensions. One example is the secret guard, which refuses to read a file that holds a secret. An agent runs on its own from a command.
- **Worker**: a workflow for one kind of work. It runs agents. Examples: coder, examine. A registered worker is one running instance of a kind.
- **Client**: the program a person installs. One client process hosts N worker instances and manages the resources they share, credentials included. It takes its input from files first, and from the server API later.
- **Apps**: the consumers of the control-plane API. The webapp is for humans. The command line is for humans, for harnesses (Claude Code, Pi, OpenCode) and for the client worker. Both use the same mechanism to reach the server.

## Rulings

| # | Area | Ruling |
| - | ---- | ------ |
| 1 | Task assignment | Pull-based. A client asks for the next task and the server decides. A client may ask for a specific task; the server checks eligibility (dependencies, constraints) before it grants it. |
| 2 | Tools | Two categories. Server tools are an MCP server on the stateless revision 2026-07-28. Client tools are pi extensions and depend on the host (macOS and Linux differ, for example Keychain). |
| 3 | Server surfaces | The control-plane API and the MCP endpoint are separate surfaces of the same server. Each can have its own authentication and authorization rules, both based on our JWT. |
| 4 | Versioning | One contract version number. A client release lists the contract versions it supports and uses the highest one it shares with the server. Tool sets may differ between versions. |
| 5 | Identity | JWT with RBAC. A deployment command issues a token with standard claims. The human hands tokens out. No self-serve sign-in. |
| 6 | Client process | One client process hosts N worker instances and manages their shared resources. One process with one instance is the 1:1 case of the same design. |
| 7 | Install forms | The user chooses: container (Podman or Docker) or native. The container form comes first because it is the safer one. The native form needs a sandbox integration (`@anthropic-ai/sandbox-runtime`) and comes later. |
| 8 | Evaluation | It covers the client only, with real resources (LLM, Git, S3 and others). It runs by defined steps, is observable while it runs, and writes file-based results. |
| 9 | Webapp | It comes after the server, as a viewer. See ruling 21 for the build order. |
| 10 | Handoff | Two kinds: a blocker that needs fixing (by the same worker or handed to another), and a suggestion that needs a follow-up task. The design is deferred until that work starts. |
| 11 | Stack | Node.js server, Hono, SQLite, ui-sdk with React 19 and Vite, Podman. |
| 12 | Deployment | First: Podman on any machine, with the server also serving the webapp. Later: Cloudflare Workers for the API and Cloudflare Pages for the webapp. |
| 13 | Portability | The server core uses web-standard APIs only. Storage sits behind an adapter: `node:sqlite` first, Cloudflare D1 later. |
| 14 | Dependencies | Built-in first (`AGENTS.md` rule 9). |
| 15 | Token kinds | Two kinds: a person's token and a client token. Both are long-lived and come from the deployment command. A client has one client token, and every worker of that client uses it. Another harness (Claude Code, Pi) follows the same rule. The lifetime is defined later. |
| 16 | Container runs and mounts | Every run of an agent happens inside a container, to keep the host safe, and so does every command that a task or an agent controls. The client process and its workers run on the host for now, and run no such command themselves. A client in a container is a later ruling (R9 of slice 3). The container sees only what is mounted on purpose: a file or a directory that the work needs, for example the pi `auth.json`. |
| 17 | Command line | It is part of `apps/`, at the same level as the webapp. It wraps the control-plane API only. It accepts a person's token or a client token. |
| 18 | Lease | A task is worked by at most one worker at a time. The server grants a lease on a task to one worker instance, and the lease is the lock. For a call with a client token that reads or changes a task, the server checks that a worker of this client holds the lease on that task. The check applies on both surfaces. A client never holds a person's token. |
| 19 | E2E tests | An E2E test runs our own programs end to end. It fakes only an external platform, for example an LLM provider or GitHub. Every resource we control is the real one, for example SQLite. |
| 20 | Lint and format | Biome. The human accepts its limits in exchange for its speed. An agent reports each limit that the work reaches, and the human decides. |
| 21 | Build order | After the skeleton and the contract come the agent, then the worker and client. The worker and client take file-based input first and API-based input later. The contract between server and client is first defined as a file-based structure. The agent and the client each run from a command. The evaluation follows them. |
| 22 | Mount rules | The run command takes an explicit list of mounts and mounts nothing by default. A mount is read-only unless the work must write to it. The run command refuses the home directory, the root directory and any directory that contains them. It refuses a credential directory of the host, a directory that is inside one or contains one, and accepts a file named by its exact path wherever it is (R20 and R23 of slice 2). It refuses a read-only source that a read-write mount reaches (R67). It refuses a target that is, is inside, or contains a system directory of the agent, one of its own targets, or another target (R31 and R62 to R65). It decides "is", "is inside" and "contains" of a source by the device and the inode number, never by the text (R48). Code enforces these rules. |
| 23 | Package manager | pnpm. |
| 24 | Repository | `kanthorlabs/kanthord` on GitHub, public, open to contributors. Each slice is one pull request to `main`. |
| 25 | Licence | Apache-2.0. The human delegated the choice. |
| 26 | Names | Every name outside code is in snake_case. Only code uses camelCase or PascalCase. |
| 27 | Ids | Every id has the form `<entity>_<ulid>`. The ULID follows https://github.com/ulid/javascript. |
| 28 | State columns | Every state column is an integer in the database and an enum in the code. No column is a boolean. A column that would be a boolean is a timestamp instead: an epoch integer with the suffix `_at`. |
| 29 | Record files | A file-based record is one directory for one row of a table. A directory is one table, a record directory in it is one row, and a file in the record directory holds a group of columns. `record.md` is a Markdown file: the frontmatter holds the columns, and a long text column is a section of the body. `runtime.json` holds the runtime columns of a task, the status first. |
| 30 | Task | A task has a requirement, a criterion and a verification list. The requirement and the criterion are text for the agent to follow. The verification list is an array of commands that decide whether the task passes. It can be empty. |
| 31 | Contract data types | The file-based contract uses data types that port to the database without change. |
| 32 | Singular names | Every name in the data design is singular: a table, a column and each other name. A plural name is allowed only when the human names it as an exception. The exceptions so far are `bindings` and `externals`, and `mounts` and `variables` (R6 of slice 3). The option `--models` of `agent run`, which names the file `models.json` of pi, is one more until layer 3a removes it (R17 and R60 of slice 2, R30 of slice 3). A lint enforces the rule, not text. |
| 33 | Label and selector | A task matches a worker by the mechanism of Kubernetes. A task defines its labels. A worker sends a selector. The server returns a task whose labels match the selector. |
| 34 | Bindings and externals | `bindings` binds the mandatory resources of a task. The first binding is the repository; more kinds follow. `externals` binds outside objects that are optional or used at run time. |
| 35 | Execution | A task can be executed several times, by different workers, for example after a failure. An outcome belongs to one execution. |
| 36 | Evidence | An evidence holds arbitrary data: a link or a large text. |
| 37 | Task status | `pending` 0. The success side is positive: `available` 1, `executing` 2, `completed` 3. The error side is negative: `blocked` -1, `paused` -2, `discarded` -3. In the code it is a constant object with a union type, because Node runs the files directly and cannot run an `enum`. |
| 38 | Version and revision | `revision` is the KanthorD term for a version of a resource. A change to a resource in use creates a new revision, and whoever uses the old revision keeps it. The rotation of a credential is the first case. The word `version` stays for the contract version, where the key in a record file is `version`. |
| 39 | Time unit | Every `_at` column is in epoch milliseconds. |
| 40 | Result of an execution | The verification decides, and only by program for now. When the verification passes, the task is `completed`. Otherwise the task is `blocked`. An execution has no status of its own. |
| 41 | Vocabulary | `docs/vocabulary.md` holds the terms of KanthorD. Every document and every name uses a term as that file defines it. The file is split by scope when it grows. |
| 42 | Empty section | Every section of a record file always appears. An empty section means no value, and it is `NULL` in the database. |
| 43 | Error class | An error is an instance of the `Error` class of the language, and of a class that extends it for each kind of error. No function returns a second value that holds an error. |
| 44 | Error code | The message of an error is a scoped code, for example `error.outcome.id.malformed_pattern`. A client uses the code as the key of its translation. |
| 45 | Regular expression | A lint refuses a regular expression outside test files. The exception is the marker comment `// allow-regex: <reason>` on its statement. A validation parses its text and checks the parts. |
| 46 | Markdown parser | A record file is read by a standard Markdown parser, by the rules of CommonMark. |
| 47 | Public by default | KanthorD is open source, so every agent and every program assumes that it works in a public place. A report, a finding, a log and an artifact are published, so that every contributor sees the progress. Nothing that is published holds sensitive information: a credential, a key or a token. Code checks it before the publication, and the publication is refused when the check fails. |
| 48 | Sanitize first | A reader and a writer first remove what carries no meaning, and then refuse what is still invalid. They do not refuse a value for something that they can remove. What carries no meaning is whitespace at both ends of a value, a blank line around a text, a byte order mark at the start of a file and a carriage return before a line feed. What is removed never reaches a check or a store: the value that is checked is the value that is used. |
| 49 | Agent and worker | An agent receives an input and produces an output. A worker talks to the world, KanthorD included. It prepares the input of an agent, for example the bindings of a task. It receives the output of the agent, and it decides what the system does with that output, for example what becomes an evidence. So a worker writes every record that the work on a task produces, the runtime columns of the task included, and an agent writes none. The giver still writes the task itself. |
| 50 | Server tools of an agent | An agent needs server tools too, but for now an agent that a worker starts gets none. First the server tools are classified: which of them an agent can use, and which only a worker can use. Until that is ruled, the worker adds the evidence and submits the outcome (ruling 49). |
| 51 | Heartbeat | A worker sends a heartbeat for its running execution. The answer carries the status of the task. So one round trip tells the system that the worker is active, and tells the worker that its task changed, for example that a human paused it. The worker then stops its agent. The file-based form and the server use the same operation. The time of a heartbeat is stored in its execution, as `heartbeat_at`, so that any judge reads it, also a server that keeps no memory between requests (R81 of slice 3). This replaces: "The time of a heartbeat is kept in memory only: it is a temporary value, and no record stores it." |
| 52 | Stop of an agent run | A run of an agent stops in two ways, with the same result. A `SIGTERM`, a `SIGINT` or a `SIGHUP` to `agent run` stops the run that this process started. The command `agent stop <name>` stops the run that `agent run --name <name>` started, from any process. Both stop the container with a limit of 10 seconds, kill it when it does not stop in that time, and remove it. Inside the container, the session entry aborts the session of the agent, and `agent run` exits with an error code. The files that the agent wrote stay on the mounts, and the worker decides what the system does with them (ruling 49). |
| 53 | Dogfooding | KanthorD is used to build KanthorD. Dogfooding is its own slice, after the evaluation. Both run the same worker, and both write the same measurement. An evaluation runs a fixed set of scenarios with no orchestrator, so that two evaluations can be compared. In dogfooding an orchestrator gives the work of a later slice to workers as tasks, and an execution that goes wrong becomes a scenario of the evaluation. |
| 54 | Orchestrator | An orchestrator is a harness session that plans work with the human, gives it to workers as tasks, watches each execution and reads each outcome. It works through the skill `orchestrate`. The skill runs commands only: the commands of the file-based client first, the command line of `apps/cli/` later. |
| 55 | Message | An orchestrator sends a message to an execution that runs, to change its direction. A message has one kind. The worker passes it to its agent while the agent works, and the agent takes it after its current tool call. The worker has no hold time: when the agent settles, the worker closes the input and waits for no message. A message that comes later finds no agent. An answer to an agent that stopped with a question goes into the next execution, as a resume (ruling 60, R34 of slice 3). An evaluation takes no message. A person or a skill sends a message by one command with the text as an argument, `client message <task> <text>`: the command writes the message into `runtime.json` of the task, and the worker finds it at its heartbeat (ruling 51, R35 and R37 of slice 3). |
| 56 | Credential of the model provider | The agent uses the authentication file of pi. `agent run` takes the file by the option `--credential` and mounts it (ruling 16). The file holds a subscription login or an API key, depending on the model provider. The first one is the subscription of Anthropic. A credential can also be a variable of the environment that pi reads, for example `ANTHROPIC_API_KEY`: `agent run --env <name>` passes it by its name only, and passes no variable that the caller does not name. It refuses a name that changes how the agent itself runs: a name that the image sets, `HOME`, `TMPDIR`, and a name that starts with `NODE_`, `PI_`, `LD_` or `BASH_` (R20, R32, R49 and R66 of slice 2). |
| 57 | Pull request of a task | The worker pushes the branch and makes the pull request, on the repository that the task binds (ruling 34). So the container of an agent needs no credential of the repository. |
| 58 | Limit | An execution has a limit of time and a limit of cost, and the human sets the numbers. A limit of cost needs a price of the model: the worker refuses to start an execution with a limit of cost for a model with no price. At a limit the worker stops its agent (ruling 52), the execution ends with an error, and the task becomes `blocked`. A handoff (ruling 10) then says what the execution left. The next execution of the task either resumes that work or starts fresh. The design of this handoff is part of slice 5, and it changes the contract. |
| 59 | Output of an agent | A contract defines what an agent produces for its worker. A layer of slice 2 builds it, before slice 3. |
| 60 | Checkpoint and resume | A worker keeps what an execution that stopped left, as a checkpoint, and a resume gives the checkpoint back to the next agent run: the same working directory, the same session continued, and a prompt that says why the execution stopped. The giver answers resume or fresh in the same write as its move of the task to `available`. For now, only the same worker on the same machine resumes. Workers on several machines register to KanthorD, and a checkpoint does not travel between them. Any other worker starts the task fresh. |
| 61 | Extension | The term is `extension`, the official name in pi. The secret guard is an extension of the agent. `hook` is not a term of KanthorD (R5 of slice 2). |
| 62 | Gate and Podman | The gate needs a running Podman: `node --run check` runs the container tests, also in the pre-push hook. With no Podman the gate fails with a message that says so, and it never skips. A later `bootstrap` step runs the prerequisites (R8 of slice 2). |
| 63 | Container engine | The container engine is Podman for now. Docker (ruling 7) comes later (R9 of slice 2). |
| 64 | Commands of the agent | One public command starts an agent run: `agent run`. It takes the prompt and the paths of the host that the session needs, and it mounts them. The caller names each one, so ruling 22 holds. The program that runs the session inside the container is the session entry of the image. It is not a command. Where an earlier plan says `agent prompt`, it means an option of `agent run` or the session entry (R60 of slice 2). |
| 65 | Platform | A worker and its agent meet at a generic contract, so that an agent can run in more than one kind of place. `Platform` is where an agent runs and where its worker runs the verification, and `Agent<T>` is one pi session on it. A container is the first kind. The host and Cloudflare Workers are later kinds, and each one is an implementation of the same interfaces (R11 to R14 of slice 3). |
| 66 | Runnable | A platform, an agent, a worker and the client have the same three steps: `start` prepares, `run` takes an input and gives the expected output, and `stop` shuts down gracefully and cleans up. One stop goes down from the client to each worker, its agent and its platform (R3 of slice 3). |
| 67 | Mission | The client talks to KanthorD through `Mission`, the client SDK. It works on a file-based root first, and a second SDK works with the server later (ruling 21). The file-based form stays for a test, for an evaluation and for a light run with no server (R21 to R23 of slice 3). |
| 68 | Place of the verification | The worker runs the verification of a task on the platform of its agent, after the agent finished. For a container, that is the same container (R10 of slice 3). |
| 69 | Repository copy | The client keeps one bare copy of each repository and shares it between its tasks. A working directory borrows its history from the copy. The commits of an agent leave their platform as a bundle. Git on the host runs in the copy only, and never in a directory that an agent changed (R15 of slice 3). |
| 70 | State check | The agent commits its own work. After the agent settles, the worker checks what it left, the Git state first, and sends the work back when the check fails. The worker never commits (R16 to R18 of slice 3). |
| 71 | Settings of the model | Everything of the model is one property, `llm`: the model, the names of the variables and, when needed, the address of the model provider. The worker passes it to each `run` of an agent. No models file exists: pi brings its own list of models and their prices (R30 of slice 3). |

## Constraints that follow from the rulings

- **Storage interface.** D1 rejects transaction control statements and offers an atomic `batch()` instead. The storage interface is therefore async and offers single statements and atomic batches, with no interactive transactions. The `node:sqlite` adapter is synchronous inside and implements the same interface.
- **Server tools never ask for input mid-call.** Pi fails a tool call that requests elicitation or sampling.
- **A container client is a Linux host**, also on a Mac. The client reports its host kind at registration, and its client tool set follows from that.
- **Client resources work from files and environment variables alone**, so that the same configuration works in a container.
- **The webapp is a static build** with a configurable API address, and the server supports an allow-list of origins, so that the later split deployment needs no rewrite.
- **The server attaches to a task what its worker needs**, for example the outcome of a task it depends on, because a client reads only the tasks it holds. The contracts list what is attached.
- **Evaluation asserts on results**, not on model wording: task state, submitted outcome, evidence, repository state.
- **Every external platform has a fake** that an E2E test can put in its place: the model provider, GitHub, hosted object storage. Nothing we control is faked: the database, the containers, Git itself and the file system are real.

## Proposed, not yet ruled

- **P2. Lease expiry.** Ruled for slice 3 and slice 7 by R73 and R81 of slice 3, in another form: a task that a worker takes holds a deadline, `visible_at`, 3600 seconds after the take, which no heartbeat moves, and an execution with no heartbeat for 60 seconds is lost. Both end the execution with an error, and the task becomes `blocked`. It does not go back to the queue.
- **P4. Roles.** `admin`, `member` (a human) and `client` (a client or another harness).
- **P5. Paths.** `/api/v<n>/…` for the control plane and `/mcp/v<n>` for MCP.
- **P6. Tooling defaults.** TypeScript run by Node directly, `node:test`.
- **P7. Command line details.** Each slice adds the commands for the API it adds. The evaluation steps run the same commands. Every command has a machine-readable output form and stable exit codes, because harnesses consume it. The token issue command stays with the server, because it needs the signing secret.
- **P11. Measurement.** Code computes one measurement for each execution, from the records and the session file: the result, the cost, the effort and the messages that it needed. No agent writes a number.

## Repository layout

| Path | Content |
| ---- | ------- |
| `contracts/` | Shared zod schemas and interfaces. First the file-based structure between server and client, and the interfaces `Runnable`, `Agent`, `Platform` and `Mission` (rulings 65 to 67). Later the control-plane API, the MCP tool list, error codes, token claims and supported versions. |
| `server/` | Hono application, both surfaces, storage adapters, token issue command, container build file. |
| `agent/` | Our customized pi: extensions, client tools per host kind, its command, and the container platform (ruling 65). |
| `client/` | Client process, worker kinds, the SDK `Mission` for the file-based input and later for the server (ruling 67), its command. A container build file follows a later ruling (ruling 16). |
| `apps/cli/` | Command line. |
| `apps/web/` | Webapp. |
| `e2e/` | E2E tests and the fakes of external platforms. |
| `evals/` | The scenarios of the evaluation and its runner. |
| `.agents/skills/` | The skills of a harness. The skill `orchestrate` is the one of dogfooding. |
| `.dev/` | Local work, ignored by git. Evaluation results go to `.dev/evals/<run>/`. The records of dogfooding go to `.dev/dogfood/`. |

## Slices

Each slice is one layer on top of a verified base (`AGENTS.md` rule 10) and one pull request with one verifiable result (rule 6). Each slice writes its E2E test first (rule 12). A commit runs only the branch name check and the commit message check, and does not run the gate (issue #79). The tip of each push passes the gate. Check: `checks/push-gate.ts`, which runs the gate in the pre-push hook on the tree of the tip of each pushed branch, once, and not on its earlier commits. CI runs the gate once, on the merge result of a pull request and on each push to `main`, and does not check each commit: the repository allows only a squash merge, so only the tree of the head reaches `main` (issue #70). The title of a pull request is the subject of its squash commit, so CI checks it as a commit subject: `.github/workflows/pull-request-title.yml`. Each slice carries its own contracts as zod schemas, and the human reviews them (rule 4). A slice is cut finer when it starts.

| # | Slice | What proves it |
| - | ----- | -------------- |
| 0 | Skeleton and gates | One command runs Biome (format, lint), the type check and the tests. A check refuses a code comment. |
| 1 | File-based contract | zod schemas and a directory layout for what the server gives a client (task, resources) and what the client returns (outcome, evidence, handoff). The human approves them. A test validates sample directories against the schemas. |
| 2 | Agent | E2E in a container with a fake model provider: the agent runs from its command and completes a prompt, and the secret guard refuses to read a file that holds a secret. Cut into seven layers in `docs/slices/2-agent.md`: 2a agent in a container, 2b mount rules, 2c secret guard on `read`, 2d secret guard on command output, 2e output of an agent, 2f message to an agent run, 2g the output file on a mount of its own. |
| 3 | Worker and client, file-based | E2E with a fake model provider and real Git: a root with one task goes in, a coder worker completes it on a container platform, and the execution and evidence records come out. The client runs on the host (ruling 16). Cut into seven layers in `docs/slices/3-worker-and-client.md`: 3a platform and agent as code, 3b mission and the first task, 3c the guardrails, 3d stop, pause, heartbeat and limit of time, 3e branch and pull request, 3f client in the background, 3g message to a task. |
| 4 | Evaluation | Not an E2E test. A set of scenarios runs with a real model provider and a real hosted Git remote, with no orchestrator. Code writes a measurement for each execution, and a report compares two evaluations. Results are in `.dev/evals/<run>/`. Plan: `docs/slices/4-evaluation.md`. |
| 5 | Dogfooding | E2E with a fake model provider: the scripts of the skill `orchestrate` give a task to a file-based worker, send a message to its execution, and collect its outcome and its measurement. An execution that stops at its limit leaves a handoff and a checkpoint, and the same worker resumes the work. Then, not an E2E test: a worker makes one pull request of this repository. Plan: `docs/slices/5-dogfooding.md`. |
| 6 | Server: task round trip | E2E: with a person's token from the token issue command, the command line creates a task and shows it. The server runs in a Podman container. |
| 7 | Server: lease | E2E: with a client token, the command line registers a worker, takes the next task, renews the lease and submits an outcome. A second client is refused on the same task. |
| 8 | Server tools | E2E: with a client token, calls to the MCP endpoint read the held task, add evidence and submit the outcome. |
| 9 | Client, API-based | E2E: the command line creates a task, a worker in the client container takes it from the server and completes it, and the command line shows the outcome and evidence. |
| 10 | Webapp viewer | A human reads tasks, outcomes and evidence in the browser. |

Milestone 1 is slice 4, the first passing evaluation.

Milestone 2 is slice 5, the first pull request of this repository that a worker made. From slice 6 on, each slice is built through the skill of slice 5, and its pull request reports the measurements of its executions. A slice never waits for a worker: the orchestrator takes back a task that a worker does not complete.

Later, in an order to be ruled: examine worker, the suggestion kind of a handoff, the classes of server tools that ruling 50 asks for, native client with sandbox, Cloudflare deployment.
