# Slice 4a: real resources

Status: planned, in issue #123. Ruled by the human on 2026-12-13, as R31 to R46, and on 2026-12-17, at the start of the build in issue #188, as R47: the credential directory is `~/.config/kanthord`. No decision of this plan is open. Built in issue #188, against `main` at `658f473`: see "What the build changed". Read against `main` at `a9e59a7`. The DbC run and the trials T120 and T121 ran on macOS and on `homelab`: see "What the DbC run showed" and "Trials". The human approved the ranges on 2026-12-13: E26 to E45, T120 to T129, R31 to R50 and F120 to F129. A teammate builds the layer, so the planning makes no credential: T123 to T127 are the first step of the build. Ruled so far, in the walk of 2026-12-13: E26 as R31, E27 as R32 and E28 as R33. R34 came from the walk of E28: each platform kind has a zod schema of what it accepts. E29 is ruled as R35, in another form than the recommendation. E30 is ruled as R36, in the form that the human asked for: three forms of a repository address, with `ssh` first. E31 is ruled as R37, with a default that the human added. E32 is ruled as R38, the other way than the first recommendation: the target of a task is the external when the task has one, and else the binding. E33 is ruled as R39, in another form: two columns, `model` and `revision`. E34 is ruled as R40: the plan of 4b rules the place of the numbers. E35 is ruled as R41, as recommended. E36 is ruled as R42: one run, and no limit of cost. E37 is ruled as R43, as recommended. R44 rules the credentials of who builds. E38 and E39 came from the DbC run (F121, F124), and the human ruled both as recommended, as R45 and R46, in the review of pull request #124. In the plan of layer 4e, on 2026-12-16, in issue #186: R116, R117, R118 and R123 change sentences of this plan, each marked with its ruling, and the slice of R117 and R118 is built before the real run of this layer.

`4-evaluation.md` holds the rulings of slice 4 that this plan names: R1 to R30, and R31 to R47 of this plan. A ruling of slice 3 is named as "R25 of slice 3".

## Result

The scenario of slice 3, "write `hello.txt`", runs once by `client run`, with Sonnet 5.5 at the thinking level `high`, on the subscription login of a login directory of its own, against the private repository `kanthorlabs/kanthord-verify`. The worker fetches and pushes over `ssh` with the key of the machine (R36), and `gh` makes the pull request (R37). `.dev/evals/<run>/` holds the root, the client directory with the session file, and `client.json`. `validate` accepts the root, the task is `completed`, and its execution names its variant.

Each new part has an E2E test with the fake model provider first. The run with the real resources is no E2E test and no part of the gate.

## Why

- Each number of slice 4 comes from a real model provider. Slice 3 proved the worker with the fake only, on a `file://` remote, with no credential (R31 of slice 3).
- The thinking level is fixed to `off` in `agent/src/prompt.ts`, and R21 rules `high` for each execution of an evaluation.
- No option gives the agent an authentication file: the session entry creates an empty `auth.json` in its state directory.
- An execution does not say which model ran it, so two executions cannot be compared (R25 of slice 3).

## Read from the code and from pi on 2026-12-13

At `a9e59a7`, with pi 1.8.0. The script of the first point is `.run/plan-4a/levels.mjs`.

- **Each model of R7 and R14 has `high`.** From the list of pi, with no network: `anthropic/claude-opus-5-5` and `anthropic/claude-sonnet-5-5` have `low`, `medium`, `high`, `xhigh`, `max`, and no `off`. `openrouter/deepseek/deepseek-v4-flash` has `off`, `high`, `xhigh`. `openrouter/openai/gpt-6-luna` has `off` and `low` to `max`. `anthropic/claude-sonnet-4-6`, the model of the E2E tests, has `off`, `minimal`, `low`, `medium`, `high`, `max`.
- **pi changes a level that a model does not have, with no error.** `createAgentSession` calls `clampThinkingLevel`: the next higher level that the model has, else the next lower one. So `medium` on DeepSeek V4 Flash runs at `high`, and nothing says so.
- **pi says which levels a model has:** `AgentSession.getAvailableThinkingLevels()`, which returns `getSupportedThinkingLevels` of the model of the session. It is a method of the session that `createAgentSession` gives, so `agent/` needs no new dependency, and no request is sent before it answers.
- **The form `<provider>/<model>:<thinking>` is the form of pi itself,** for `--model` of its own command (`dist/core/model-resolver.d.ts`). Its resolver also matches a part of a name (`fuzzy`), so the agent does not use it: a variant names the exact model. An id of OpenRouter can hold a colon, for example `anthropic/claude-fable-5:batch`, and a slash, for example `deepseek/deepseek-v4-flash`.
- **A model reference is cut at its first slash today** (`modelPartOf`): the provider `openrouter` and the id `deepseek/deepseek-v4-flash`. An E2E test already runs `vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free`.
- **A second `run` of one session file keeps the level that the caller gives.** `createAgentSession` reads the level of the file only when the caller gives none. T120 ran it: the session file then holds each level, in order.
- **The level reaches the request in two forms** (T120). For Sonnet 4.6, the model of the E2E tests, `high` sends `thinking: { type: "adaptive" }` and `output_config: { effort: "high" }`, and `off` sends `thinking: { type: "disabled" }`. For Sonnet 5.5, each level sends the same `thinking` and `output_config: { effort: "low" }`, and the level is a message of the role `system` at the end of `messages`, with `output_config: { effort: "<level>" }`. A later turn keeps the message of each earlier level.
- **The thinking levels of pi are seven:** `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`.
- **The session entry gives pi an empty state directory** as `authPath` (`openSession` of `agent/src/prompt.ts`). `PI_OFFLINE` stops only the requests to `pi.dev` (the version check and the model list), read from `docs/environment-variables.md` of pi.
- **pi locks `auth.json` with `proper-lockfile`,** which makes a directory next to the file. `runtime-credentials` has a call that resolves when each write of a credential is done, and its text says why: an OAuth renewal "may already have spent the single-use refresh token".
- **Git on the host allows one transport.** `client/src/repository.ts` runs each command with `protocol.allow=never`, `protocol.file.allow=always`, no system and no global setting, and `GIT_TERMINAL_PROMPT=0`. `copyParamsOf` refuses a binding whose protocol is not `file`. `parseRepository` of the contract already accepts `ssh`, `https` and `file`.
- **`gh` gets the whole environment of the client.** `GhGitHost` starts `gh` with no `env`, so `gh` reads `GH_TOKEN` of the shell that started the client, and each other variable of the client (F120, F123). In this checkout `.envrc` exports the token of the account `kanthorlabs` as `GH_TOKEN`. So a real run from this shell makes its pull request with the token of the account, and not with `E2E_GH_TOKEN` of R15. R37 lets `client.json` name the variable.
- **The client mounts nothing of its own:** `ClientPlatformFactory.create` passes `mounts: []`.
- **Git on the host gets `PATH`, `HOME` and three variables of its own, and no `SSH_AUTH_SOCK`** (F122).
- **`mission.execution.open` takes `{ taskId, platform }`,** and the execution record holds `worker_id` and `platform`, and nothing of the model.
- **The scanner knows the tokens of this layer by their form:** a GitHub token (`gh[pousr]_…`, `github_pat_…`) and a key that starts with `sk-`, which the login tokens of Anthropic and a key of OpenRouter do. Read, and not tried.
- **`.env` is not in the root of this checkout today.** R15 and R29 name it.
- **Not read:** `.agents/plans/kanthord/3g-message-to-a-task.md`. The secret guard of this session refused it for a secret literal on line 40. Slice 4 needs neither 3f nor 3g (`3-worker-and-client.md`).

## Scope

In scope:

- The thinking level: `llm.thinking`, the level in `--model` of `agent run`, and the refusal of a level that the model does not have (R31, R32).
- The credential of the model provider, as two concerns (R33): the mount, `platform.container.credential`, and where the agent finds the credential, `llm.credential`. The option `--credential` of `agent run` fills both. `authPath` of the session entry (R33).
- The hosted remote: the three forms of R36 as one table, with the rows `file` and `ssh` built, and the credential of `gh` (R37).
- The variant of an execution: two columns of the execution record, `model` and `revision` (R39).
- `evals/`: one script that runs the scenario `hello` into `.dev/evals/<run>/`, and its E2E test (R41).
- One run with the real resources, and its evidence in the pull request (R42).
- New terms in `docs/vocabulary.md`: `thinking level`, `variant`, `scenario`.

Out of scope:

- The measurement, the place of its numbers and the limit of cost: layer 4b (R40).
- The hidden verification, a scenario set, the report: layers 4c and 4e.
- Opus, DeepSeek V4 Flash, Luna and a key of OpenRouter. R30 keeps that key in the same file, so the mount of this layer carries it with no change.
- Two executions at the same time on one login directory. Trial T124 tries the lock, and layer 4e is the first caller. R116 changes it: an evaluation runs one execution at a time, so no layer calls it yet.
- The system prompt of KanthorD: a round of layer 4g. The retry and the compaction of pi are on by R117 and R118, in a slice of their own, before the real run of this layer. Before R117 and R118 this read: "The system prompt of KanthorD, compaction and retry: a round of layer 4g."
- A proof of the limit of time with a real model provider. The E2E test of layer 3d proves the limit, and an hour of tokens proves nothing more (R27).

## The contract changes

Each one is level 2. One-way: R33 and R35 (a security boundary), R36 (a security boundary), R37 (a credential), R38 (the meaning of a key of a task) R39 (a stored data format), R45 (a schema that refuses what it accepted) and R46 (the meaning of a key of a task).

```ts
export const ThinkingLevel = z.enum([
	"off", "minimal", "low", "medium", "high", "xhigh", "max",
]);

export const FileCredential = z.strictObject({
	kind: z.literal("file"),
	path: AbsolutePath,
});
export const LlmCredential = z.discriminatedUnion("kind", [FileCredential]);

export const Llm = z.strictObject({
	model: ModelReference,
	thinking: ThinkingLevel,
	variables: VariableList,
	base_url: WebUrl.optional(),
	credential: LlmCredential.optional(),
});

export const ContainerLlm = Llm.extend({
	credential: FileCredential.extend({
		path: AbsolutePath.refine(isBelowCredential, { error: "outside_mount" }),
	}).optional(),
});

export const platformSchema = {
	[PlatformKind.container]: z.looseObject({ llm: ContainerLlm }),
} satisfies Record<PlatformKind, z.ZodType>;

export const ContainerConfig = z.strictObject({
	network: NetworkName.optional(),
	credential: AbsolutePath.optional(),
});

export const GithubConfig = z.strictObject({
	kind: z.enum(GithubImplementation),
	variable: VariableName.optional(),
});

export const gitHostVariable = {
	[GitHostKind.github]: "GH_TOKEN",
} as const satisfies Record<GitHostKind, string>;

export const OpenInput = z.strictObject({
	taskId: idOf("task"),
	platform: z.enum(PlatformKind),
	model: ModelReference,
	revision: Revision,
});
```

```
agent run [--name <name>] [--mount <source>:<target>[:ro|:rw]]... [--env <name>]... [--network <name>] [--message] [--base-url <url>] [--credential <file>] --model <provider>/<model>:<thinking> --directory <directory> --session <directory> [--] <prompt>
```

- `--model` holds the model and its thinking level in one text (R31). The level is what follows the last colon, and it is required. The provider is what comes before the first slash. What is between them is the id of the model, with each slash and each colon that it holds: `openrouter/deepseek/deepseek-v4-flash:high`, `openrouter/anthropic/claude-fable-5:batch:high`.
- A text with no colon, or with a last part that is no level, is the usage text, exit 2.
- R45: `ModelReference` refuses a text with a whitespace or a control character anywhere, after the trim, with `malformed_model`, at each door (F121).
- `agent run` reads the text into `llm.model` and `llm.thinking`, as it reads `--env` into `llm.variables`. `client.json` keeps the two keys.

R34, what a platform kind accepts. The human asked for one mechanism that a later pair of a platform and anything else reuses, and for zod (rule 11).

- **Each platform kind has one zod schema,** in `platformSchema`. It is a view of `client.json` that names only what the kind narrows: for the container, a credential of the kind `file` with a path below `/credential`. A new platform kind does not compile until it has a schema.
- **`ClientConfig` has one `.check`.** It parses the file with the schema of each kind under `platform` and passes each issue on. `parseClientConfig` does not change: the first issue gives `error.client.config.invalid` with its path, before any task is taken.
- **`run` of an agent parses its input with the schema of its platform,** in the place of the parse with `RunInput` alone. It holds the rule for a caller that skips `client.json`, as `agent run` and the worker do in code (F40). Its refusal is one code, `error.agent.run.unsupported`.
- **A later rule is an edit of a schema:** a kind, a value, an entry of a list, or two keys that depend on each other. It adds no table, no function and no error code.
- **A `client.json` that lists two platform kinds must pass the schema of each one.**
- **Tried on 2026-12-13** with zod 4.6.7 and a made-up kind `cloudflare` (`.run/plan-4a/zod-platform.ts`): `binding` on `container` is refused at `llm.credential.kind`, `/work/auth.json` at `llm.credential.path`, a second worker of a kind that the platform does not take at `worker.1.kind`, and `ClientConfig.extend` still works after `.check`.
- **The first forms, not kept:** a table `platformCredential` of credential kinds with a check in two places, and a list of such tables with a function for each place. Both rebuilt by hand what a schema is, and neither held a rule on a value.

New error codes, proposed:

| Code | When | Detail |
| ---- | ---- | ------ |
| `error.agent.thinking.unsupported` | The model does not have the level. Exit 65, before any request. | `model`, as `<provider>/<model>:<thinking>` (R39) |
| `error.agent.run.unsupported` | The input of `run` breaks the schema of its platform kind (R34). Before the session entry starts. | `platform`, `path` |
| `error.container.credential.unmounted` | `llm.credential` is given, and the platform was started with no credential directory. Before the session entry starts. | `path` |
| `error.container.credential.missing` | The file that `llm.credential.path` names is not in the credential directory, or is no regular file (R35). | `source`, `path` |
| `error.git_host.variable.missing` | `client.json` names a `variable` of a Git host, and the environment of the client does not hold it. At the start of the client, exit 1, before any task is taken. | `name` |

R37, the credential of the tool of a Git host. Ruled by the human, with the default.

- **`git.host.github.variable` is optional.** It names a variable of the environment of the client, by its name only. Its default is the variable that `gh` reads by itself, `GH_TOKEN`.
- **With a name,** `GhGitHost` starts `gh` with the environment of the client and with `GH_TOKEN` set to the value of that variable. A named variable that the environment does not hold is refused at the start of the client.
- **With no name,** nothing changes: `gh` reads `GH_TOKEN` when the shell holds it, and else its own login (R128 of slice 3). A default that is not set is no error.
- **Each later host does the same,** GitLab or Bitbucket for example: its config takes the same key `variable`, and `gitHostVariable` gains its default, the variable that the tool of that host reads by itself. A new `GitHostKind` does not compile until it has one. The slice that adds a host names its default.
- **The row `https` of R36 reads the same variable** when it is built, so one name serves Git and the tool of the host.
- **Read on 2026-12-13,** from `gh help environment`: `GH_TOKEN` "takes precedence over previously stored credentials".
- **Not kept:** an environment of its own for `gh`, with `PATH`, `HOME` and the token only. It drops `GH_HOST`, `GH_CONFIG_DIR` and a proxy of the person.

One warning code, the first of KanthorD (R35):

| Code | When | Detail |
| ---- | ---- | ------ |
| `warning.container.credential.shared_directory` | The credential directory holds another entry than the credential file and the lock of pi. One line on the standard error, in the form of an error line, once for each start of `client run`, `client serve` and `agent run`. The command goes on, and its exit code does not change. | `source`, `entry` (the first other entry), `count` |

R35, what the code verifies of a credential directory. Ruled by the human: the code verifies only that the directory holds what is needed, it does not refuse a directory because it holds something else, and it warns, so that the person uses the directory at their own risk.

- **Needed:** the file that `llm.credential.path` names, as a regular file. Whether the file holds a credential of the model provider is the check of pi, as today: with none, the session entry ends with `error.agent.prompt.failed` and the text of pi, and sends no request (T41 of slice 3).
- **Warned, not refused:** each other entry of the directory. The agent can read it and change it, because the mount is read-write.
- **Still refused, by its place and not by its content:** a directory that plan ruling 22 refuses, `~/.pi` and what is inside it included. R35 does not change that ruling.
- **This changes one sentence of R6:** "a directory of its own that holds `auth.json` and nothing else" is an advice that the warning repeats, and no rule.
- **Tried on 2026-12-13:** `pi --agent-dir <directory> --list-models` alone leaves `models-store.json` next to `auth.json`. So the login of R6, as written, gives a directory that warns. To have no warning, the person moves `auth.json` alone into another directory. Read, and not tried: the session entry runs pi with `modelsPath: null`, so in the container pi writes only the credential file and its lock.

The directory of the file also passes each source rule of a read-write mount (plan ruling 22), so a file inside `~/.pi` is `error.container.mount.credential_source`, as today.

## The forms of a repository address (R36)

Ruled by the human on 2026-12-13, as a design for each use of Git by the client.

| Form | Use | Receive and send | Credential | What `client.json` names |
| ---- | --- | ---------------- | ---------- | ------------------------ |
| `ssh`: `git@host:path` or `ssh://` | The common case, and the first in priority. Built in layer 4a. | Both | The SSH setup of the machine: its key, `~/.ssh/config` and its known hosts. KanthorD holds no key. | Nothing |
| `https://` | CI, or a machine with no `ssh`. Designed here, and built with the first such environment. | Both | A token from a variable of the environment | The name of the variable, under `git.host.github` |
| `file://` | Tests and local work. Built in slice 3. | Both | None | Nothing |

- **No prompt, ever.** `GIT_TERMINAL_PROMPT=0`, and `ssh` in batch mode.
- **No hang.** `ssh` gives up a connection after `SSH_CONNECT_TIMEOUT_SECOND`, 30. Batch mode stops a prompt, and not a host that drops each packet, where the connect of the system waits for minutes.
- **No setting of the Git of the person** (R80 of slice 3): no system and no global configuration, and `protocol.allow=never` with one `allow` for each form that is built.
- **No credential in an address, an argument or the repository copy.**
- **One address for receive and send.** A later binding that is only read uses the same table.
- **A CI machine can use `ssh`,** with a key from a secret: known, and not tried here. A token is still its natural credential: no person sets up a key and its known hosts, and `gh` needs a token there anyway.
- **The cost of `ssh`:** the key of the machine writes to each repository that its account can write to. A deploy key of one repository narrows it, and it is the choice of the person.
- **`parseRepository` does not change:** it accepts the three forms already, and reads `git@host:path` as `ssh`.

## The target of a pull request (R38)

Ruled by the human on 2026-12-13, in two steps. The target of a task is one repository at one position: where the work starts, and where its pull request goes.

| The task holds | The target | The work starts at | The base of the pull request |
| -------------- | ---------- | ------------------ | ---------------------------- |
| No external | The binding | The position of the binding | That position, by R126 of slice 3 |
| `github.repository: git@github.com:<owner>/<repo>.git#<branch>` | The external | The position of the external | That position, by R126 |

- **The external has the form of a binding:** `<address>#<position>`, and the `#<position>` is required. One function reads both. By R46, the function reads the parts that `parseRepository` gives, and not two prefixes of the text (F124). It names `github.com/<owner>/<repo>` for the protocol `ssh`, the host `github.com`, the user `git` or none, the port none or `22`, and two parts of a path, `.git` optional. An external with no `#` is refused by the task contract, so each external of today gains one: the example `available` and the tests of `e2e/client-pr.test.ts` and `e2e/contracts.test.ts`. This changes R147 of slice 3 at this point.
- **With an external, the work starts at the external,** and its pull request goes there. So the pull request holds the work of the task only. The position of the binding is then not used: the binding gives the address that Git fetches from and pushes to.
- **With no external, the target is the binding.** The pull request goes to its repository when the binding is an SSH address of `github.com`. Else the task gets no pull request, as today.
- **R126 stays for the base:** the position when it is a branch, else the default branch of the remote. A pull request cannot go into a tag or a commit.
- **A position that the repository copy does not hold** is refused before the agent starts, with `error.repository.position.missing`, as today. It now covers the position of the external.
- **Why the binding gives the target now:** the external exists because slice 3 pushed to `file://` only, and `gh` refuses such an address (D76 of the plan of 3e). Plan ruling 57 says that the worker makes the pull request "on the repository that the task binds", and R36 lets a task bind GitHub.
- **Why now:** no task with an `ssh` binding exists yet, because the client refused each one until R36.
- **Still silent:** a binding with a host alias, for example `kanthorlabs.github.com`, or a `file://` binding, gets no pull request unless the task names the external.
- **A task that binds `github.com` always gets a pull request.** It cannot ask for a push alone. The executions of a scenario set push to `file://` (R12).

## The variant of an execution (R39)

Ruled by the human on 2026-12-13, in another form than the recommendation, which was four columns: `worker`, `model`, `thinking` and `image`.

```yaml
model: anthropic/claude-sonnet-5-5:high
revision: 3f9c2e1b7a4d5c6e8f0a1b2c3d4e5f6a7b8c9d0e
```

- **Two columns, written by `open`.** Both are required, so each example of `contracts/example/` gains them in the contract commit, as with `platform` (R29 of slice 3).
- **`model` holds the model and its thinking level in one text,** `<provider>/<model>:<thinking>`.
- **One text form in the whole system.** The pattern of R31 names a model wherever it is a text: the option `--model`, the column of the record, the detail of an error and a line of output. One contract type, `ModelReference`, reads it and writes it. Only `llm` keeps two keys, `model` and `thinking`, as a structure that follows pi: in `client.json`, and in the input of `run`, which is the same schema (R52 of slice 3).
- **`revision` is the commit of the code of KanthorD that the client runs,** the whole hash: 40 lowercase hexadecimal characters for SHA-1, or 64 for a repository in the SHA-256 format of Git. An evaluation runs on any machine, with an image that each machine builds, so the id of an image says nothing, and the commit says which version ran.
- **The name is `revision` and not `commit`:** `revision` is the term of KanthorD (plan ruling 38), and `COMMIT` is a keyword of SQL (plan ruling 31).
- **The client reads it once, at its start,** by `git rev-parse HEAD` in the directory of its own code. This is one exception to plan ruling 69, where Git on the host runs in the copy only: no agent changes the code of the client.
- **A checkout with a change that is not committed** gives `<hash>-dirty`, and the client goes on (R35: mark and warn, do not refuse).
- **Code that is in no checkout** gives `unknown`. It happens today: `checks/push-gate.ts` runs the tests on a tree that `git checkout-index` wrote, with no `.git`. A variable that names the revision of a build with no checkout is not built.
- **No `worker` column.** The human found it redundant next to `worker_id`. Read on 2026-12-13: in a file-based root, `worker_id` does not lead to the kind. `worker.json` of the client directory holds the ids only, and the kind comes from the place of the worker in `client.json`. With one kind, `coder`, the column would say nothing. The slice that adds a second worker kind rules how a root names it.
- **No `image` column.**
- **What a report does with `-dirty` and `unknown`** is for the plan of 4e. R123 rules it: the report prints the revision of each variant, marks a variant that holds `-dirty`, `unknown` or two revisions, and refuses nothing.

## The credentials of who builds (R44)

Ruled by the human on 2026-12-13. Level 1: a credential. A teammate of the human builds the layer.

| For | Credential | Where it is |
| --- | ---------- | ----------- |
| The model provider | A subscription login of Anthropic (R5) | `~/.config/kanthord` on the machine of who builds, made by `pi --agent-dir ~/.config/kanthord` and `/login anthropic` (R6, R33, R35, R47) |
| `gh`, which makes the pull request | A personal access token of GitHub with the same rights as the token of R15 | `E2E_GH_TOKEN` in the `.env` of the teammate, named by `git.host.github.variable` (R37) |
| Git, which fetches and pushes | The SSH key of the machine of the teammate (R36) | The SSH setup of that machine. The token does not push. |

- **The key needs the right to write to `kanthorlabs/kanthord-verify`.** R44 names the login and the token. The push goes over `ssh` since R36, so the account of the key, or a deploy key of that repository, must have that right. T125 tries it.
- **The token of R15 reads `kanthorlabs/kanthord-scenario` too** (R29), so a token with the same rights reads the own set. Layer 4a does not need that right.
- **Whether the token can open a pull request** was not tried (R29). T126 tries it.
- **Not known,** from "The subscription of Anthropic" of `4-evaluation.md`: whether a second login of one account ends the first one. It matters only when the teammate logs in with an account that another machine uses.

## Inside the container and the client (level 3)

- `ContainerPlatform` mounts the directory of `platform.container.credential` at `/credential`, read-write, and knows nothing of the model. `/credential` joins the system targets, so no `--mount` reaches it. `ContainerAgent.run` parses its input with `ContainerLlm` (R34), which refuses a path that is not below `/credential`, and starts the session entry with `--credential <path>`. The session entry gives it to `ModelRuntime.create` as `authPath`. With no `llm.credential`, the state directory stays as today.
- `agent run --credential <file>` names a file of the host (R1). The command fills both: the directory of the file as the mount, and `/credential/<name>` as `llm.credential`, as `--model` fills two keys.
- A later platform reuses the contract (R33). A host platform takes the kind `file` with a path of the host and no mount. A platform with no file system adds one member to `LlmCredential`. `llm.variables` stays the place of a key in a variable.
- The path of `llm.credential` is what the agent of one platform kind sees, so one `llm` fits one kind. The slice that adds a second kind rules how one `client.json` serves two.
- The session entry waits for the writes of a credential before it exits, also on a stop. A kill after the limit of 10 seconds can still lose a renewed token: see "Known limits".
- The session entry asks the session for `getAvailableThinkingLevels()`, and throws when the list does not hold the level that it asked for, before the first prompt (R32). No dependency is added.
- `client/src/repository.ts` holds one table with a row for each form of R36, in the place of the constant `allowedProtocol`. A row holds the `allow` setting of its protocol and its environment. `copyParamsOf` and `gitOptionList` read the table. This layer builds the rows `file` and `ssh`. The row `ssh` adds `protocol.ssh.allow=always`, `GIT_SSH_COMMAND="ssh -o BatchMode=yes -o ConnectTimeout=30"`, the number from `SSH_CONNECT_TIMEOUT_SECOND` of `client/src/constant.ts` (R82 of slice 3), and `SSH_AUTH_SOCK` of the client when it has one, so that a key with a passphrase in an agent of SSH pushes (F122). Nothing else of the environment of the person reaches Git: the DbC run found that Git takes no `GIT_SSH_COMMAND`, `GIT_SSH`, `GIT_ASKPASS`, `SSH_ASKPASS` or `GIT_CONFIG_PARAMETERS` of the client.
- The row `https`, designed and not built: `protocol.https.allow=always`, and one more setting for a command that reaches the remote, `credential.https://github.com.helper`, a helper that prints the token from a variable of its own environment. The token is in no argument, no address and no file of the copy, and Git offers it to `github.com` only. Until the row is built, an `https` binding stays `error.repository.protocol.refused`.
- `GhGitHost` starts `gh` with the environment of the client, and with `GH_TOKEN` from the named variable when `client.json` names one (R37).
- `evals/src/hello.ts` makes `.dev/evals/<run>/`, adds the task by `contract new task`, writes `client.json`, runs `client run`, runs `validate`, and prints the status of the task, the link of the pull request and the variant. Its credential file is `~/.config/kanthord/auth.json` when no other file is given (R47). The human starts it with `node --env-file=.env`, a built-in of Node.

## Decisions

The human ruled E26 to E37 on 2026-12-13, in a walk of one decision at a time, as R31 to R43. The rulings join `4-evaluation.md`. R34 has no decision of its own: it came from the walk of E28. A row keeps its first recommendation where the ruling took another form. E38 and E39 came from the DbC run, after the walk, and the human ruled them as R45 and R46, as recommended.

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| E26 | The form of the thinking level (R9). | **Ruled as R31, with a change of the human: the command takes one option, `--model <provider>/<model>:<thinking>`, and no `--thinking`.** `llm.thinking` is required, one of the seven levels of pi. `model` has no default either (R5 of slice 3), and a variant must name its level. The E2E tests name `off` with `claude-sonnet-4-6`, which has it, so no test changes what it asserts. Refused: an optional key that means `off`, which hides a part of the variant in the code. A required key is the cheaper start: to make it optional later accepts more, and the other way refuses a file that was valid. | Level 2: a contract. Two-way. |
| E27 | A level that the model does not have. | **Ruled as R32, by the human: the agent verifies the level, with the method of pi, `AgentSession.getAvailableThinkingLevels()`.** It refuses a level that the list does not hold, with `error.agent.thinking.unsupported`. Else pi runs another level and the record of the execution names a level that did not run. Refused: record the level that pi chose, which makes a variant depend on the list of pi. | Level 2: an error code. Two-way. |
| E28 | Where the credential file is named, and how it is mounted (R1, R6). | **Ruled as R33, in the form that the human asked for: two concerns and two keys. `platform.container.credential` is a directory of the host, which the platform mounts at `/credential`, read-write. `llm.credential` is a tagged value, `{ kind: "file", path }`, that says where the agent finds the credential on its platform.** The first proposal, kept for the record: `platform.container.credential` in `client.json` and `--credential <file>` of `agent run`. The platform always mounts the directory of the file, read-write, at `/credential`. A mount exists from the start of the container, so the file is a parameter of the platform and not of `llm`, which goes to each `run`. One form only: the read-only mount of the file alone (T9) loses a renewed login, and R30 keeps each credential in the one file. `llm.variables` stays for a key in a variable. | One-way: a security boundary. Level 1: a credential. |
| E29 | "A directory of its own" (R6), by code. | **Ruled as R35, by the human, in another form: the code verifies that the directory holds the credential file, warns of each other entry, and refuses none.** The recommendation was: `start()` refuses a directory that holds another entry than the file and the lock of pi. So a mistake cannot mount `~/.pi/agent` under another name, or a directory with a second secret. | One-way: a security boundary. |
| E30 | The transport of a hosted remote (R15, R31 and R80 of slice 3). | **Ruled as R36, in the form that the human asked for: a design of three forms, `ssh`, `https` and `file`, with `ssh` first. Layer 4a builds `ssh`, and `https` is built with the first environment that has no `ssh`.** See "The forms of a repository address". The recommendation was: `https` joins `file`. `ssh` stays refused. The token of R15 works over `https` only. Over `ssh`, Git uses the key of the human, which writes to each repository of the account. | One-way: a security boundary. |
| E31 | The credential that pushes and that makes the pull request (R15). | **Ruled as R37: `git.host.github.variable` is optional, its default is `GH_TOKEN`, and each later host gets the same key with its own default.** Since R36, Git pushes over `ssh` with no token, so the key serves `gh` only in this layer. The first recommendation: `git.host.github.variable` names a variable of the environment of the client, by its name only, as `llm.variables` does. The client gives its value to Git through a helper for `https://github.com`, and to `gh` as `GH_TOKEN`, each in an environment of its own. The scenario of 4a names `E2E_GH_TOKEN`. One token for both, so the pull request is made by who pushed. Refused: the login of `gh` for Git (`gh auth git-credential`), which is the account of the human. | One-way: a credential. Level 1. |
| E32 | Whether a binding of GitHub gives the repository of the pull request (R121 of slice 3 left it here). | **Ruled as R38: yes. With no external, the target of the pull request is the binding. The external is the override, and it can name the base branch.** See "The target of a pull request". The first recommendation was: No. The task keeps the external `github.repository`. The scenario names the binding and the external. A change later accepts more. | One-way: the meaning of a key of a task, and the external refuses a form with no position. The first draft said two-way. |
| E33 | The variant of an execution (R25 of slice 3). | **Ruled as R39, in another form: two columns, `model` as `<provider>/<model>:<thinking>` and `revision` as the commit of the code. No `worker` and no `image`.** See "The variant of an execution". The recommendation was: **Four columns of the execution record, written by `open`: `worker`, the kind; `model`; `thinking`; and `image`, the id of the image of the agent, absent on a platform with no image.** The image holds the code of the agent and the version of pi, so its id is their revision. Each one is required but `image`, so each example of `contracts/example/` gains them in the contract commit, as with `platform` (R29 of slice 3). Not added: the commit of the client, which a client outside a checkout does not have. The script of an evaluation records it for its run. | One-way: a stored data format. |
| E34 | Where the numbers of a measurement go (R84 of slice 3 left it here). | **Ruled as R40: this plan does not rule it. The plan of layer 4b rules the place and the columns together, on a real session file.** R84 gave the question to layer 4a when that layer was the whole of slice 4, and R13 cut the measurement out as layer 4b. Layer 4a keeps the session file and the file of the events in the client directory, as today, and stores no number. The sentence of R84 of slice 3 and of "Needs from earlier slices" of `4-evaluation.md` reads "the plan of layer 4b rules where its numbers go". The first recommendation was: **One file, `measurement.json`, in the directory of its execution, next to `record.md` (plan ruling 29). The plan of 4b rules its columns.** This layer writes no number. | One-way: a stored data format. Only the place is ruled now. |
| E35 | `evals/` appears in this layer, and R17 adds its row of `AGENTS.md` in the pull request of 4c. | **Ruled as R41, as recommended.** `evals/` has one script, `evals/src/hello.ts`, and no `package.json`: the script starts the commands of `contracts/` and of `client/` as processes, and takes `zod` from the root, as `checks/` does. It holds the requirement, the criterion and the verification of the scenario as text. No `evals/scenario/` directory yet: the layout of a scenario is a decision of layer 4c. The sentence of R17 reads "The pull request of layer 4a adds the row". **This layer creates `evals/` with the scenario `hello` and one script, and its pull request adds the row, at level 3.** Rule 5 asks for the row in the pull request that creates the directory. Refused: a run by hand from this plan, which no code repeats (rule 3). | Level 1: `AGENTS.md`. It changes the layer of R17. |
| E36 | The run that proves the layer. | **Ruled as R42: one run of `evals/src/hello.ts` with `anthropic/claude-sonnet-5-5:high`, and no limit of cost for the layer.** The human sets a limit in the settings of each model provider, outside KanthorD. So who builds runs each trial and each run that the work needs, and asks for none. The pull request reports the cost that pi wrote. R28 stays as it is. Not changed by this ruling: the limit of cost of R3, which layer 4b builds in code. The plan of 4b asks whether the limit of a model provider replaces it. The first recommendation was a limit of 10 USD for the layer. The draft before it: **Once, with Sonnet 5.5 at `high` (R7).** The summary goes into the pull request (R25). The cost is not measured yet: the task is one file, so under 1 USD by a guess. A second run is a decision of the human. | Two-way. A cost for each run. |
| E37 | What a run leaves on `kanthord-verify`. | **Ruled as R43, as recommended.** **The branch and the pull request stay.** Each run has a new task, so a new branch. Nothing of KanthorD deletes on a remote in this layer, and the human closes what a run left. | Two-way. |
| E38 | A model reference with a space, a tab or a line break inside (F121). `Llm`, `RunInput` and `client.json` accept one today, and R39 writes the text into the column `model` of the execution record. | **Ruled as R45, as recommended, in the review of pull request #124: `ModelReference` refuses a whitespace or a control character anywhere, after the trim, with `malformed_model`, in the contract commit of 4a.** pi names no model so, and a line break in a column breaks the record. The other way keeps the text as it is, and the record writer must then refuse it. | One-way: the schema refuses what it accepted. Level 2. |
| E39 | Which addresses of a binding name the repository of a pull request (R38, F124). `hostRepositoryOf` knows two prefixes, so `github.com:<owner>/<repo>.git`, `ssh://github.com/...` and `ssh://git@github.com:22/...` fetch from GitHub and get no pull request, with no error. | **Ruled as R46, as recommended, in the review of pull request #124: the one function of R38 reads the parts of `parseRepository`: `ssh`, `github.com`, the user `git` or none, the port none or `22`, and two parts of a path. The external takes the same forms.** The other way keeps the two prefixes of R147, and a binding in another form gets no pull request, as a host alias does. | One-way: the meaning of a key of a task. Level 2. |

## Trials

T120 and T121 ran on 2026-12-13, on macOS (Podman 5.5.2, Node 24.15) and on Linux (`homelab`: Debian 13, Linux 6.12, rootless Podman 6.1.3, Node 24.17), with pi 1.8.0 and the fake model provider of `e2e/fake/`. The scripts and their output are in `.run/trial-slice-4a/`. Every value of a credential was made up. The two machines gave the same result. T128 and T129 ran in the walk of E30. T122 moved to a later layer. T123 to T127 need the login directory and `.env`: the build runs them first, on the machine of who builds, before any code. A ruling that such a trial breaks goes back to the human (rule 2): R33 stands on T123, and R36 and R37 on T125 and T126.

| # | Trial | Needs |
| - | ----- | ----- |
| T120 | **Ran** (`t120-thinking.mjs`). `createAgentSession` on the host with the fake, for each level of pi with Sonnet 5.5, for `off`, `high`, `xhigh` and `max` with Sonnet 4.6, and four `run`s of one session file. **The level reaches the request.** Sonnet 4.6: `high` sends `thinking: { type: "adaptive" }` and `output_config: { effort: "high" }`; `off` sends `thinking: { type: "disabled" }`. Sonnet 5.5: each level sends `output_config: { effort: "low" }` at the top, and the level as a message of the role `system` at the end of `messages`, `output_config: { effort: "high" }` for `high`. **A level that the model does not have changes with no error:** `off` and `minimal` run as `low` on Sonnet 5.5, `xhigh` runs as `max` on Sonnet 4.6, and `session.thinkingLevel` and the session file name the level that ran. `getAvailableThinkingLevels()` gives `low` to `max` for Sonnet 5.5, and `off`, `minimal`, `low`, `medium`, `high`, `max` for Sonnet 4.6, before any request. **A second `run` takes the level that the caller gives,** and the session file adds an entry for it. With no level, it takes the last level of the file. A later request keeps the level message of each earlier `run`. So row 2 of the tests asserts `output_config.effort` of the request, with Sonnet 4.6. | Nothing |
| T121 | **Ran** (`t121-credential-read.mjs`). `agent run` with a made-up `auth.json` that holds an OAuth login of Anthropic and a key of OpenRouter, on a read-write mount at `/credential`, and four tool calls: `cat`, `read`, `base64` and `cut -c1-60` of the file. **The guard of 2d left no token in the session file and in no request:** `cat` and `cut` gave `redacted.secret.anthropic_or_openai_api_key` for each of the three, and `read` was refused with `error.secret.read.refused`. **The output of `base64` reached the next request whole,** as trial T5 of slice 2 found for each encoding. **The standard output of `agent run` held each token once, in `tool_execution_update`,** which streams the output before the guard (R25 of slice 2, R87 of slice 3). The worker writes that line into `event.jsonl` of the client directory, which is never published (R84 of slice 3). The file of the host did not change. | Nothing |
| T122 | Moved to the layer that builds the row `https` (R36): the helper, by `git credential fill`: the token for `https://github.com`, nothing for another host, and nothing in `ps` or in the settings of the copy. | Nothing |
| T123 | A real request in the container with the login directory on a read-write mount: Sonnet 5.5 at `high`. The cost that pi reports, whether pi renews and writes the file, and whether `PI_OFFLINE` lets the renewal through. It answers "not tried" of T9 and of T11. **Ran on 2026-12-17** in the build, on a Linux `amd64` machine with rootless Podman 6.1.3, in the agent image of the branch, with `~/.config/kanthord` (R47) at `/credential`, read-write, `authPath` `/credential/auth.json` and `PI_OFFLINE=1`. **The request completed:** `stopReason` `stop`, the level `high`, `getAvailableThinkingLevels()` `low` to `max`, 1,577 tokens, a cost of 0.003963 USD that pi computed (`totalFromProvider: false`), 1.2 seconds. **No renewal:** the login was valid for 7 more hours, so `auth.json` kept its hash and its time, and no lock stayed. Whether `PI_OFFLINE` lets a renewal through is still not tried: no code of this build changes the login to force one. | The login directory |
| T124 | Two containers on one login directory: whether the lock of pi holds through the mount. **Ran on 2026-12-17**, on the machine of T123. Two requests of T123 at the same time both completed, and `auth.json` did not change. With no renewal pi took no lock, so the lock itself was tried with `proper-lockfile` 4.1.2 of the image: a container that holds the lock of `/credential/auth.json` makes `auth.json.lock` in the directory of the host, a second container gets `ELOCKED`, and after the release it takes the lock. So the lock holds through the mount. | The login directory |
| T125 | A fetch and a push over `ssh` to `kanthord-verify` with the key of the machine of who builds, and a push that the network ends. **Ran on 2026-12-17**, on the machine of T123, with `protocol.allow=never`, `protocol.ssh.allow=always`, `GIT_TERMINAL_PROMPT=0` and `ssh -o BatchMode=yes -o ConnectTimeout=30`. A clone of `kanthord-verify` and a push of the branch `kanthord/t125-1797472170` took 3 seconds. A host with no route fails at once, and a host that drops each packet (`192.0.2.1`) fails at the `ConnectTimeout`, exit 128, with no prompt. Not tried: a network that ends in the middle of a transfer. | The key |
| T126 | The real `gh` with `GH_TOKEN`: `pr list`, `pr create`, `pr edit`, a body of more than 65,536 characters, and an HTML block that is not closed. Left by the plan of 3e. Also `pr list --head <branch>` when a fork holds an open pull request from a branch of the same name: `GhGitHost` edits the first one that `gh` lists. **Ran on 2026-12-17**, with the calls of `GhGitHost`: once with the own login of `gh` (R37, no `variable`), and once with `GH_TOKEN` from `E2E_GH_TOKEN`. `pr list --head` gives `[]` and then the pull request, `pr create` gives its link (kanthord-verify#71), `pr edit` and `pr view` work with either credential. **GitHub took bodies of 65,536, 65,537 and 70,000 characters with exit 0, and stored each one whole,** so no limit was met at 65,536. An HTML block that is not closed is taken with exit 0. A second `pr create` for a branch with an open pull request fails with exit 1. Not tried: a fork with a branch of the same name. | `.env` |
| T127 | The time of `SessionManager.open` on the session file of the real request of T123. Left by the plan of 3c. **Ran on 2026-12-17:** 0.37 ms for the session file of T123. | T123 |
| T128 | **Ran on 2026-12-13, on macOS, read-only, with `git ls-remote`** (`.run/plan-4a/ssh.sh`). Git over `ssh` with the environment of `gitEnvironment`, `protocol.allow=never`, `protocol.ssh.allow=always` and `BatchMode=yes`. **It works with no `SSH_AUTH_SOCK`,** for `git@github.com:kanthorlabs/kanthord-verify.git` and for the alias `kanthorlabs.github.com`. **A host with no known key fails with "Host key verification failed", exit 128, and no prompt.** Not tried: a push, Linux, and a key whose passphrase only an agent holds. | Nothing |
| T129 | **Ran on 2026-12-13, on macOS** (`.run/plan-4a/fake-ssh.sh`). A fake `ssh` first on the `PATH`, which runs the command of Git that it gets against a local directory. With the environment of T128, a clone and a push to `git@github.com:example/repo.git` reach a local bare repository, with no network. The fake got `git-upload-pack 'example/repo.git'` and `git-receive-pack 'example/repo.git'`. **So an E2E test can run the row `ssh`,** with a fake of the host as `e2e/fake/gh.ts` is one. | Nothing |

## What the DbC run showed

The `dbc` skill ran on what this layer builds on: `Llm` and `RunInput` with `ModelReference` and `modelPartOf`; `ContainerPlatformParams` and the source rules of a mount, with a login directory; `ClientConfig`; `parseRepository` with an `ssh` address, against what Git gives to `ssh`; the copy of `client/src/repository.ts` and the environment of its Git; `GhGitHost.pr` and the environment of `gh`; the external `github.repository` and `hostRepositoryOf`; `Execution` and `OpenInput`. Run on `main` at `a9e59a7`, on 2026-12-13, on macOS and on Linux (`homelab`). Probes: `.dev/dbc/slice-4a/probe.ts`. Report: `.dev/dbc/slice-4a/report.md` and `report-linux.md`. Probes: 86. Held: 68. Broken: 18. Invalid: 0. Clauses: 16, the same on both machines, after the probes of F123 were turned round to R37. The old probe files ran first, on `main` at `a9e59a7`: slice 3e, Probes: 71. Held: 71; slice 3f, Probes: 46. Held: 46; slice 3g, Probes: 25. Held: 22. Broken: 3, where F110 is now fixed and F111 waits for the build of 3g.

| # | Finding | Severity | Door of the fix | Where 4a settles it |
| - | ------- | -------- | --------------- | ------------------- |
| F120 | `gh` makes the pull request with the `GH_TOKEN` of the shell, and never with `E2E_GH_TOKEN`: with only `E2E_GH_TOKEN` set, `gh` gets no token and falls back to its own login. | known gap | one-way | R37 |
| F121 | `Llm`, `RunInput` and `client.json` accept a model reference with a space, a tab, a line feed or U+2028 inside, and R39 writes the text into a column of the record. | gap | one-way | R45 |
| F122 | Git on the host gets no `SSH_AUTH_SOCK`, so a key whose passphrase only an agent of SSH holds cannot fetch or push. | known gap | two-way | The row `ssh` passes it, inside R36 |
| F123 | `gh` gets the whole environment of the client, a key that `llm.variables` names included. | gap | two-way | Accepted by R37, which keeps that environment. "Known limits" said otherwise, and is fixed. |
| F124 | `github.com:<owner>/<repo>.git`, `ssh://github.com/...` and `ssh://git@github.com:22/...` are bindings that fetch from GitHub, and `hostRepositoryOf` names no repository for them, so their task gets no pull request, with no error. | gap | one-way | R46 |

What held: a login directory of its own, inside or outside the home directory, is accepted on `/credential`, also with other entries, so R35 needs no change of a rule of today; `~/.pi/agent` is refused by its path, by a symbolic link, by `..`, and on macOS in another case of its letters; `/credential` is no system target today; `client.json` refuses `platform.container.credential`, `llm.credential`, `llm.thinking`, `git.host.github.variable` and a `__proto__` key under `platform`; Git and `parseRepository` read one user, host, port and path for eight forms of an `ssh` address, the short form, a port, an IPv6 host, a host alias and `~user` included; an `ssh` address whose host, user or port starts with a dash is refused; Git on the host takes no `GIT_SSH_COMMAND`, `GIT_SSH`, `GIT_ASKPASS`, `SSH_ASKPASS` or `GIT_CONFIG_PARAMETERS` of the client; `modelPartOf` keeps each slash and colon of an id after the first slash; each example root validates, and its execution records have no `model` and no `revision` yet.

Each finding is a file under `.dev/findings/`, and `.dev/findings/README.md` lists them.

## Tests, written first

Each one is an E2E test with the fake model provider.

| # | File and case | Asserts |
| - | ------------- | ------- |
| 1 | `e2e/support/agent.ts`, `e2e/support/client.ts` | Each run names `--model anthropic/claude-sonnet-4-6:off`, and each `client.json` names `"thinking": "off"`. No case changes what it asserts. |
| 2 | `agent.test.ts`, new edge case: the thinking level | With `anthropic/claude-sonnet-4-6:high`, the request that the fake receives holds `output_config.effort` `high` and `thinking.type` `adaptive`, and with `:off` it holds `thinking.type` `disabled` (T120). `anthropic/claude-sonnet-4-6:xhigh`, a level that the model does not have, gives exit 65, `error.agent.thinking.unsupported`, and no request. |
| 3 | `agent.test.ts`, the usage case | Gains a `--model` with no level, one whose last part is no level, and, by R45, one with a space inside the id: the usage text, exit 2. The case of row 2 gains a model with two slashes and one with a colon in its id, each with its level: the fake receives the id whole. |
| 4 | `agent-mount.test.ts`, new edge case: the credential file | The form of T9: the fake receives the key of the mounted file, with no `--env`. A write by pi reaches the file of the host. A `--mount` on `/credential` is `system_agent_target`. A missing file and a file inside `.pi` of the home directory of the test are refused, each with its code and no container. A directory with a second entry runs to exit 0, with the one warning line on the standard error first (R35). |
| 5 | `client.test.ts`, the happy case | The execution record holds `model`, as `anthropic/claude-sonnet-4-6:off`, and `revision`, as 40 or 64 hexadecimal characters with or without `-dirty`, or `unknown` (R39). |
| 6 | `client.test.ts`, new edge case: the credential of `client.json` | The task completes with a key that only the file holds. A `client.json` with the credential kind `binding` is `error.client.config.invalid` at `llm.credential.kind`, and one with the path `/work/auth.json` at `llm.credential.path`, each with exit 1 and no task taken (R34). An `llm.credential` with no `platform.container.credential` ends the execution with `error.container.credential.unmounted`, and no request reaches the fake. |
| 6b | `agent/src/agent.test.ts`, new edge case: an input that the platform does not accept | `run` with the kind `binding`, and with a path outside `/credential`, is refused with `error.agent.run.unsupported` and the path of the issue. A unit test: no program reaches `run` with such an input, because `agent run` makes the kind `file` below `/credential`, and `parseClientConfig` refuses another one. The file is in `checks/e2e-first.json` already, and its reason gains this case: a level 2 change. |
| 6c | `contracts/src/v1/client.test.ts` or the E2E case of row 6 | Each schema of `platformSchema` refuses nothing that the base schema needs: the example `client.json` of each kind passes both. TypeScript cannot prove that a view is narrower than its base. `contracts/src/v1/client.test.ts` does not exist: the unit form needs a new entry of `checks/e2e-first.json`, a level 2 decision, so the E2E case comes first. |
| 7 | `client-pr.test.ts`, new edge case: the token of the host | With `variable`, the fake `gh` sees `GH_TOKEN` with the value of that variable, and not the `GH_TOKEN` of the test. With no `variable`, it sees the `GH_TOKEN` of the test, and none when the test sets none. A named variable that the environment does not hold is `error.git_host.variable.missing`, exit 1, and no task is taken (R37). |
| 8 | `client.test.ts`, the case of a refused protocol | An `https` binding is `error.repository.protocol.refused` with `{"protocol":"https"}`, and no longer an `ssh` one (R36). An `ssh` binding to a closed port of the loopback, for example `ssh://git@127.0.0.1:1/example/repo.git`, is `error.repository.fetch.failed`, with no prompt and no hang. This changes what the case asserts: level 2. |
| 8b | `client-pr.test.ts`, new edge case: a binding over `ssh` | With the fake `ssh`, a task that binds `git@github.com:example/repo.git#main` completes: the fetch and the push reach the remote of the test, and the fake got one `git-upload-pack` and one `git-receive-pack`, and the `SSH_AUTH_SOCK` of the client (F122). The fake got `-o BatchMode=yes` and `-o ConnectTimeout=30`. |
| 8c | `client-pr.test.ts`, new edge case: the target of the pull request | With the fake `ssh` and the fake `gh`, in one test: no external gives `--repo github.com/example/repo` and `--base main`, and the work starts at `main`; an external with `#epic` gives `--base epic`, and the first commit of the agent has the tip of `epic` as its parent; an external with a position that the remote does not hold ends the execution with `error.repository.position.missing`, and the fake model provider got no request. A `file://` binding with no external still gets no pull request. By R46, a binding `ssh://git@github.com:22/example/repo.git#main` gives `--repo github.com/example/repo` too. |
| 8d | `contracts.test.ts`, the externals of a task | An external with `#<position>` validates. One with no `#`, with an empty position, or with a position that `checkPosition` refuses, is `error.task.externals.malformed_github_repository`. Each external of the examples and of the tests gains its position: this changes what cases assert, level 2. |
| 9 | `contracts.test.ts` | Each example validates with the two columns. An execution with no `model`, with a `model` that has no level, or with no `revision`, is refused, and so is a `revision` of 39, 41, 63 or 65 characters, or with a capital letter. |
| 10 | `e2e/evals.test.ts`, new: the happy case | `evals/src/hello.ts` with the fake model provider, the fake `ssh` and the fake `gh`: the root validates, the task is `completed`, and the output names the variant. |

A push over `ssh` gets a fake in `e2e/`: `e2e/fake/ssh.ts`, a program named `ssh` first on the `PATH` of the client of the test, in the form of T129. GitHub over `ssh` is an external platform, so rule 11 allows the fake. Row 8b uses it.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/platform.ts` | `ThinkingLevel`, `Llm.thinking`, `FileCredential`, `LlmCredential`, `Llm.credential`, `ContainerLlm`, `platformSchema`. |
| `contracts/src/v1/agent.ts` | `--model` with its level, `--credential`, `ContainerPlatformParams.credential`, the target `/credential`, four error codes and the first warning code. By R45, `ModelReference` refuses a whitespace and a control character. |
| `contracts/src/v1/client.ts` | `ContainerConfig.credential`, and the one `.check` of `ClientConfig` (R34). |
| `contracts/src/v1/git-host.ts` | `GithubConfig.variable`, `gitHostVariable`, one error code (R37). The external `github.repository` takes the form of a binding, with a required `#<position>` (R38). By R46, one function reads the repository of GitHub from the parts of `parseRepository`, in the place of `hostRepositoryOf`. |
| `contracts/src/v1/execution.ts`, `mission.ts` | The columns `model` and `revision`, and `OpenInput` (R39). |
| `contracts/example/` | Each execution record gains the columns. |
| `AGENTS.md` | The row of `evals/` at level 3 in the path table of rule 5 (R17, R41). A level 1 file: the human reads the line in the pull request, as with `client/` (R32 of slice 3). |
| `.agents/plans/kanthord.md` | Plan rulings 56, 57, 69 and 71: changed by the pull request of this plan. The build changes the row of slice 4 when 4a is done. |
| `docs/vocabulary.md` | `thinking level`, `variant`, `scenario`. |
| `.agents/plans/kanthord/4-evaluation.md` | R31 to R46, and each sentence of an earlier ruling that they change: the pull request of this plan. The build changes the status of 4a. |
| `.agents/plans/kanthord/2a-agent-in-container.md`, `2b-mount-rule.md` | The usage line, and the rule of the login directory. |
| `.agents/plans/kanthord/3-worker-and-client.md` | R25, R31, R80, R84, R121, R126, R128 and R147 name the ruling of slice 4 that changes them: the pull request of this plan. |
| `.agents/plans/kanthord/3b-mission-and-first-task.md`, `3e-branch-and-pull-request.md`, `2b-mount-rule.md` | D37 and D40 of 3b, D76 and D77 of 3e, and the option `--credential` of 2b name the ruling of slice 4 that changes them: the pull request of this plan. |

No dependency is added.

## Steps

Of the planning, before any code:

1. The human rules the ranges and each decision. Done on 2026-12-13.
2. Open the issue and the branch `docs/#<issue>-plan-layer-4a` in a worktree under `.dev/`. Done: #123.
3. Run the DbC check and T120 and T121. Done on 2026-12-13.
4. Change this plan by what the DbC check and the trials showed. A finding or a result that breaks a ruling goes back to the human. Done: E38 and E39 went back to the human.
5. Record R31 to R46 in `4-evaluation.md`, with each sentence of an earlier ruling that they change. Done.
6. Open the pull request of the plan. Done: #124.
7. The human rules E38 and E39, as R45 and R46, before the build. Done on 2026-12-13, in the review of pull request #124.

Of the build, in its own issue:

0. Who builds makes the three credentials of R44, and runs T123 to T127.
1. The tests of the table. They fail.
2. The contract commit that adds, on its own and green.
3. The agent: the thinking level and the credential file.
4. The client: the credential of the platform, the table of the forms with `ssh`, the credential of `gh`, the variant.
5. `evals/` and its test.
6. The gate on the Mac, and the agent tests on `homelab` (R45 of slice 3).
7. The real run of R42, and its summary in the pull request.

## What the build changed

The build ran on 2026-12-17, in issue #188. Each point is two-way and inside the rulings.

- **The write through the mount.** Row 4 asks that a write by pi reaches the file of the host. pi writes the credential file only at a renewal, which a made-up key never has (T123). The test proves the read-write mount by a command of the agent that writes into `/credential`, and T123 and T124 hold the rest.
- **The exit code of a refused level.** The session entry exits with 65, as for each error; `agent run` exits with 1 and the error line, as `error.agent.model.unknown` does.
- **The order of two refusals in `run`.** An input that `RunInput` refuses with a known error code keeps that code, and only then does the schema of the platform give `error.agent.run.unsupported` (R34).
- **`GitIdentity` moved** from `contracts/src/v1/agent.ts` to `contracts/src/v1/git-identity.ts`, with no change of the schema: `agent.ts` passed the limit of 500 lines.
- **The revision of the client** is `unknown` when the top of the Git checkout is not the directory of the code of the client, so a tree inside another checkout, as the push gate writes one, names no foreign commit.
- **The fake `ssh`** reads its settings from its own wrapper script, because Git on the host gets no variable of the test (R80 of slice 3).
- **`evals/src/hello.ts`** takes `--model`, `--credential`, `--repository`, `--base`, `--variable`, `--base-url`, `--network` and `--directory`. With none, it runs `anthropic/claude-sonnet-5-5:high` with `~/.config/kanthord/auth.json` (R47) against `E2E_GH_REPO` at `E2E_GH_BASE_BRANCH`, and names `E2E_GH_TOKEN` only when the environment holds it, else `gh` uses its own login (R37).
- **The real run of R42** ran on the evaluation machine, with the own login of `gh`: the task `completed` in 17 seconds, kanthord-verify#72 holds `hello.txt`, the root validates, the execution names `anthropic/claude-sonnet-5-5:high` and the commit `e226877`, and pi wrote a cost of 0.014315 USD for 2 turns. The credential directory warned of its 3 other entries (R35, R47).

## Done when

- `node --run check` passes locally and in GitHub Actions.
- One real run ended with the task `completed`, a pull request on `kanthord-verify`, and a root that `validate` accepts.
- The human approved the contract changes and the row of `AGENTS.md`.
- The pull request is merged.

## Known limits

- **The agent can read each credential of the file, and change the file** (R6, R30, T5 of slice 2). The mount is read-write. It can do the same to each other entry of the credential directory, which the code warns of and does not refuse (R35).
- **A kill of the session entry during a renewal can break the login.** The token endpoint has replaced the refresh token by then. The human logs in again in the login directory. The login of the human on the host is another one, and stays.
- **The token of the host is in the environment of the client process,** so each program that the client starts on the host could read it. The client starts Git and `gh` only. Git gets an environment of its own; `gh` gets the whole environment of the client, a key that `llm.variables` names included (R37, F123). No container gets the token.
- **The file of the events holds what a command of the agent prints before the guard** (T121, R25 of slice 2). A command that prints the credential file leaves the login in `event.jsonl` of the client directory, under `.dev/evals/<run>/`. It is never published (R84 of slice 3), and the summary of a run in a pull request takes no line of it.
- **A copy of the login of the host is no login of its own** (R6). A renewal in the container spends the refresh token that the copy shares with `~/.pi/agent/auth.json`, and the login of the host breaks. No code can tell a copy from a login: who builds logs in again in the login directory (R44).
- **Each real run costs money and leaves a branch and a pull request** (R42, R43). KanthorD holds no limit of cost in this layer: the limit is the one that the human set at the model provider.
- **The cost that pi reports comes from its own price list.** Whether the bill of the subscription has these prices is not known (R5).
