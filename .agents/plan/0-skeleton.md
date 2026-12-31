# Skeleton

## Objective

A program refuses a bad change, so no reader has to find it.

## Key Results

- `kanthord --version` prints the version, and an unknown command ends with its error code and exit code.
- Every check listed in section 2 of `AGENTS.md` refuses a bad example and accepts a good one.
- A commit that breaks a check is refused without anyone starting the check.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `command` | The `kanthord` command runs: `--version`, `--help`, error codes, exit codes | There is no program to check |
| `code-checks` | Code checks: types, format, size, branches, parameters, callbacks, inputs, nesting, names, regular expressions, comments, escapes, suppressions, blocking calls, boundaries, imports | The agent's code gets worse with every task |
| `test-checks` | Test checks: place, order, fakes, clocks | Tests pass without proving anything |
| `commit-check` | Commit messages are checked | The history breaks our rules |
| `skill-check` | A skill with an evaluation is measured after its text changes | A skill gets worse and nobody sees it |
| `automatic` | The checks run by themselves before a commit and for every pull request | Someone has to remember them |
| `report-check` | The body of a pull request is checked | A report hides a structure that changed |

## Skill changes

No step is replaced. Every later task is verified by all the checks.

## Not in this epic

- Any command that reads or writes a record

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| Development tools: `typescript` 7.0.2, `@biomejs/biome` and `@biomejs/runtime` 2.6.10, `@types/node` 26.6.12, exact versions | Node runs TypeScript but cannot check types or give a syntax tree. The earlier version ran these versions. | `toolchain` |
| pnpm 12.30.1, a lock file, no package younger than 7 days, no install script | The earlier version used pnpm with these rules | `toolchain` |
| `commander` 15.1.0 parses the command line, behind our own layer | `parseArgs` of Node refuses `--retry -1` and has no subcommands and no help | `kanthord-command` |
| `zod` 4.6.7 validates input | The `inputs` rule needs one validator. `names` reads the keys of its schemas one story earlier, so that story installs it. | `code-names` |
| `@earendil-works/pi-coding-agent` 1.10.0 is installed in this epic, before the harness of epic 4 uses it. `pnpm-workspace.yaml` refuses the install script of `protobufjs`, which comes with it. | `boundaries` has a rule for the import of pi, and its test needs an import that `tsc` resolves. A package is installed by the first story whose code or test needs it. 1.10.0 is the version of the pi command on this machine, and 1.11.0 is younger than 7 days. | `code-reach` |
| Output and exit codes of every command: results on stdout with 0, a refusal or a failure on stderr with 1, wrong usage with 2. An error is `<code>: <message>`, and with `--json` one JSON object `{code, message, detail}`. | Scripts and tests depend on it | `kanthord-command`. The reference is written by a script from the help of the commands, in epic 8. |
| The codes `error.cli.command.unknown`, `error.cli.option.unknown`, `error.cli.option.repeated` and `error.cli.internal.unexpected` | Stable codes | `kanthord-command` |
| 22 checks: the 15 of `AGENTS.md`, plus `nesting`, `names`, `regex`, `callbacks`, `inputs`, `ci` and `format` | The earlier version had the first five as conventions, and adding a rule late cost it up to 70 changed files. `format` comes with Biome. | Section 2 of `AGENTS.md` |
| The check `escapes`: a name has no escape, and a string has only the escapes of a short list | An escape gives a name another text for every check that compares names. One rule that forbids it is smaller than a decoder in each check. | Section 2 of `AGENTS.md` |
| Every rule is on before epic 1, with no list of old violations | A list keeps old debt | Each story repairs the old code |
| A commit runs the static checks through a git hook. No hook runs the tests, and there is no hook before a push. | The earlier version moved the full run away from the commit when it got slow | `git-hooks` |
| CI runs the static checks and the tests in 2 shards for every pull request, and a merge needs its job `check` | A squash merge on GitHub starts no hook | `ci`, and the settings below |
| `main` needs a pull request, a passed `check` and a branch that is up to date. Only squash merges. This holds for the owner too. | Nothing else checks what lands on `main` | The settings of the repository |
| The settings of the repository are those of `kanthord-2026-12`: squash only, the title of the pull request as the subject, the branch deleted after the merge, actions pinned to commits, read permission, no wiki | The owner approved them there | The settings of the repository |
| Hooks are turned on once in each clone with `git config core.hooksPath .githooks` | An install script cannot do it: the sandbox of the agent refuses the change, and the install would fail | A how-to document, after `git-hooks` |
| The temporary runner in `.agents/skills/kanthord/scripts/` is skipped by the code rules, but not by `types`, `format`, `suppressions` and `home-path` | It runs these very tasks, and epics 4 and 6 delete it | Section 2 of `AGENTS.md` |
| A test file without a test is refused | `node --test` ends with 0 for it | `test-rules` |
| A closed set of values is one constant, not an `enum` | Node does not run an `enum`, and `erasableSyntaxOnly` refuses it | Section 8 of `AGENTS.md` |
| The keys of `detail` for each error of the command line: `command`, `option`, and `{}` for an unexpected failure | The agent of `kanthord-command` chose them, and the owner approved them after the run | `docs/reference/command.md` |
| A report and a pull request have a part `## Data structures`, and CI refuses a body of a pull request without the four parts | The owner had to ask for a structure that a report described in words | Section 5 of `AGENTS.md`, `pull-request-body` |
| A module is loaded by an import, with its name as a plain string. The names `require` and `getBuiltinModule` are written nowhere, also not as a string. Nothing imports `node:module`, except a test that imports the name `builtinModules`. No folder `src` is inside `src/`. This holds in every code file. | A check reads a module where its name is written. A loader under another name is not seen, and it was seen only in `src/`: in `e2e/`, `const load = process.getBuiltinModule` passed every check. | Section 7 of `AGENTS.md`, `reach-gaps`, `loader-reach` and `eval-import` |
| Six rules get stricter, each because its check had a gap that only refusing more can close: `ci`, `boundaries`, `regex` with `comments`, `test-order`, `inputs` and `callbacks` | The agents of epic 0 listed the gaps. TypeScript 7.0.2 has no stable API to read a type across files, so `callbacks` cannot follow an import. | Sections 2 and 7 of `AGENTS.md`, and the six stories from `corepack-pin` to `callbacks-type` |
| `suppressions` refuses a config file of Biome other than `biome.json` at the root, a file named `.ignore`, and a file that git tracks and an ignore file names | Each of them turned every code rule off for a file or a folder, and no check saw it | Section 2 of `AGENTS.md`, `config-gaps` |
| `types` reads `.ts`, `.mts` and `.cts` files. Nothing checks the types of a `.js`, `.mjs` or `.cjs` file. | Node runs `.mts` and `.cts` files, and `tsconfig.json` named only `.ts`. The only JavaScript files are in the temporary runner. | Section 2 of `AGENTS.md`, `module-types` |
| `home-path` also refuses a path after an escaped `\n`, `\r` or `\t` | A JSON line writes a line end in that way, and the results of the evaluations are such lines | `home-path-escape` |
| `inputs`, `blocking` and `boundaries` read every code file, as every other rule does. `inputs` skips `checks/plugin/`, the folder of the plugins of Biome. | The owner decided it: one set of rules for the program, the checks and the tests. A plugin of Biome 2.6.10 loads no package by its name. With `zod` loaded through a path, `biome ci` took 9.9 seconds and not 2.9, and all tests took 559 seconds and not 244, which is over the limit of a shard. 21 of the 29 parameters there are syntax nodes that `zod` cannot validate. | Sections 2 and 7 of `AGENTS.md`, and the stories from `loader-reach` to `inputs-support` |
| Outside `src/`, `node:child_process` is imported only in `checks/process/`, `e2e/support/`, `.agents/eval/` and the `scripts/` folder of a skill. `node:fs` is imported only in `checks/`, `e2e/support/`, `.agents/eval/` and the `scripts/` folder of a skill. A file of `src/` imports no file outside `src/`: this rule stays a rule about `src/`. | A test must start the command and a check must read a file, so the folders of `src/` cannot be the only ones. A test file goes through `e2e/support/`, as the program goes through its five places. | Section 7 of `AGENTS.md`, `folder-checks` and `folder-tests` |
| No test calls `spawnSync`, `execFileSync` or `execSync`, because `blocking` reads the tests. The rule of `test-clock` about these three calls, and the limit of 50 seconds for each, are removed. | Node stops a test that waits without blocking after the 60 seconds of the test script. Removing the blocking call is smaller than a limit for each one. | Section 2 of `AGENTS.md`, `blocking-support` and `spawn-limit-end` |
| An imported name gets another name only in its import, as in `import { X as Y }`. It is never the whole value of a variable or of an assignment. | A check that reads a name does not see it under another one | Section 2 of `AGENTS.md`, `import-alias` |
| `suppressions` refuses a link named `.gitignore` | Biome follows the link and skips the files that it names. git does not follow it, so the rule about a tracked file that an ignore file names sees nothing. | Section 2 of `AGENTS.md`, `ignore-link` |

## Two-way decisions

| Decision | Reason |
|---|---|
| The first version is `0.1.0`, read from `package.json` | One place for it |
| `kanthord` without arguments prints the usage on stderr and ends with 2 | It is wrong usage |
| A merge and a revert subject of git are accepted. `fixup!` and `squash!` are refused. | Otherwise a merge or a revert is refused |
| `checks/run.ts` runs every static check and reports all failures together | One run shows everything to repair |
| `file-size` is a script of our own | Biome's rule missed a file of 639 lines in a trial |
| `types` names `.agents/` in its config | TypeScript skips folders that start with a dot |
| A check test runs the real check in a temporary repository and asserts the file, the line and the name of the rule | A check that looks at nothing passes every example |
| Each task has its own test file | A command that selects a test by its name passes when no name matches |
| `boundaries` also limits `node:fs` to `src/store/` and `src/config/` | A program cannot tell a record from another file |
| `names` is the rule of `kanthord-2026-12`: which names it reads, how it splits them, and which words are plural | It ran there from the first day. It does not read a key of a plain object, so the keys of the evaluation cases stay. The method `interface` left its list of schemas, because `zod` 4.6.7 has no such method. |
| `names` allows `bindings`, `dependencies`, `labels`, `limits` and `results`, and not the words that `kanthord-2026-12` allowed | They are words of our record fields, such as `key_results` |
| The hook refuses a commit while a tracked file has unstaged changes | The commit would differ from what was checked |
| Hooks and tests remove the `GIT_` variables | In an earlier version a test that a hook started changed the real repository |
| All tests share one limit of 60 seconds, and a `timeout` of a single test is refused | No test raises its own limit. It stops a test that waits for a program, because no test waits in a blocking call. |
| Node splits the tests into the shards by their number. A shard that runs over 5 minutes fails. | All tests take seconds today |
| The shard reaches Node through `NODE_OPTIONS` | Node ignores `--test-shard` after the pattern, so `node --run test -- --test-shard=1/2` runs every test |
| The setup of the project is `pnpm install --frozen-lockfile` | It passes on the code of today |
| The sandbox of the runner lets pnpm write its lock in `/private/tmp` | Without it the install fails there. With it, the install and both tools ran in the sandbox. |
| The hash of the cases of an evaluation covers the cases and not the file | Formatting must not change it |

## Not verified by a task

- Whether a test proves its task. The owner and the assistant read the tests in each pull request.
- An unexpected failure and a closed pipe of the command. No command can cause them yet.
- The workflow. It runs only on GitHub: the pull request of `ci` proves it.
- The two repaired evaluation scripts. Running them costs money, so the assistant compares the change by reading it.
- A commit with `--no-verify`. CI still checks its pull request.

## By hand

| Who | What | When |
|---|---|---|
| Owner | `gh auth refresh -h github.com -s workflow` | Before `ci` |
| Assistant | The settings of the repository and the rule for `main` | After `ci` is merged |
| Assistant | A new primary run of both skills, because the repairs change the hash of their cases | After `code-functions`, the last story that repairs the `eval/` folders |
| Owner | `git config core.hooksPath .githooks` in each clone | After `git-hooks` |
| Both | The how-to for a new clone | After `git-hooks` |

The tasks are started from a session without a sandbox, because macOS refuses a sandbox inside a sandbox.

## Stories

They run one at a time, in this order. Every story ends with: "Follow `AGENTS.md`, also the rules in its table whose check does not exist yet."

### toolchain

- title: add the type check, the formatter and the runner of the static checks
- goal: `code-checks`
- type: chore
- dependencies: []

#### Requirement

**Today:** `package.json` has no version and no dependency. `node --run check` runs `node checks/home-path.ts` and then `node --test 'e2e/**/*.test.ts'`. Node runs the TypeScript files without a build step. There is no type check, no formatter and no lockfile in git. Every tracked `.ts` file already passes strict mode.

**Build:**

1. `package.json`: `"version": "0.1.0"`, `"packageManager": "pnpm@12.30.1"`, `"engines": { "node": ">=26.15.1" }`, and exactly these development dependencies: `typescript` 7.0.2, `@biomejs/biome` 2.6.10, `@biomejs/runtime` 2.6.10, `@types/node` 26.6.12. Commit-ready `pnpm-lock.yaml`. `CI=1` is set here, so install with `pnpm install --no-frozen-lockfile`. No install script: `prepare` and the like fail in the sandbox.
2. `pnpm-workspace.yaml` with `minimumReleaseAge: 10080`.
3. `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `noEmit`, `target` `esnext`, `module` `nodenext`, `skipLibCheck`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `types: ["node"]`. Without an `include`, TypeScript skips folders that start with a dot, so `include` names `**/*.ts` and `.agents/**/*.ts`. Exclude `node_modules` and `.dev`.
4. `biome.json`: the formatter, and the default recommended lint rules. Exclude `.dev`, `*.md` and `*.jsonl`. No rule is switched off.
5. `checks/run.ts`: runs every static check at the same time, prints the output of each, and exits with 1 when at least one fails. A failure never hides another. The steps are one list: `tsc`, `biome ci --error-on-warnings .` and `checks/home-path.ts`. Later tasks add to this list.
6. The scripts `check:static`, which is `node checks/run.ts`; `test`, which is `node --test --test-timeout=60000` with the pattern of today; and `check`, which runs `check:static` and then `test`.
7. `.gitattributes` with `* text=auto eol=lf`.
8. Repair with `biome check --write .`: the formatter changes `run.ts` in `.agents/skills/kanthord/scripts/`, and `run.ts` and `cases.ts` in the `eval/` folders of `planning-epic` and `planning-story`. Only their format changes.

**Tests:** a helper in `e2e/support/` makes a temporary git repository with copies of `package.json`, `tsconfig.json`, `biome.json` and `checks/`, a symbolic link to `node_modules`, and the files of the case. It runs `node --run check:static` there. Later tasks use this helper, so a test proves the rule and that `check` runs it. Each refusal asserts the file, the line and the name of the check or of the tool's rule, never only the exit code. Do not run the tests themselves inside that repository.

**Not in this story:** our own rules, git hooks, the `kanthord` command.

**You may decide:** the names inside `checks/run.ts` and the helper. List such decisions in your last message.

#### Criterion

- **types**: A type error is refused, also in a file below `.agents/`, and correct code is accepted. → `node --test e2e/types.test.ts`
- **format**: Unformatted code and code that breaks a recommended lint rule are refused, and formatted code is accepted. → `node --test e2e/format.test.ts`
- **every-failure**: One run reports a type error, a format error and a home path together, and ends with 1. → `node --test e2e/check-static.test.ts`

### kanthord-command

- title: add the kanthord command with its version, help and error codes
- goal: `command`
- type: feat
- dependencies: [toolchain]

#### Requirement

**Today:** there is no `src/` folder and no `kanthord` command. `package.json` has the version `0.1.0`.

**Build:** the `kanthord` command.

| Call | Output | Exit code |
|---|---|---|
| `kanthord --version` | The version of `package.json` on stdout | 0 |
| `kanthord --help` | The usage with every option on stdout | 0 |
| `kanthord` | The usage on stderr | 2 |
| An unknown command | `error.cli.command.unknown` on stderr | 2 |
| An unknown option | `error.cli.option.unknown` on stderr | 2 |
| An unexpected failure | `error.cli.internal.unexpected` on stderr, never a stack trace | 1 |

- An error is one line on stderr, `<code>: <message>`, and nothing goes to stdout. With `--json` it is one JSON object on one line, `{"code","message","detail"}`, also when the command line itself is wrong.
- Exit codes: 0 done, 1 refused or failed, 2 wrong usage.
- Add `commander` 15.1.0 as an exact dependency, with `pnpm install --no-frozen-lockfile`. It parses the command line behind one layer of our own: no text and no exit code of `commander` reaches the user. `parseArgs` of Node refuses a value that starts with `-`, such as `--retry -1`, which a later command needs.
- An option that is given twice is refused with `error.cli.option.repeated` and 2, unless it is declared as repeatable. `--json` is not repeatable.
- `src/command.ts` is the entry. It starts with `#!/usr/bin/env node`, is executable (mode 755), and is the `bin` entry `kanthord` of `package.json`.
- Read the version with `import manifest from "../package.json" with { type: "json" }`. Do not read the file with `node:fs`.
- The error codes are one constant in one file, with the exit code of each. `enum` itself does not run in Node.
- Set `process.exitCode`. Do not call `process.exit`, which can cut output. A closed pipe on stdout ends the program quietly.

**Tests:** start the file that `bin` in `package.json` names, as a program and not with `node`. Assert stdout, stderr and the exit code. Assert the code of an error, not its message.

**Not in this story:** any command with a noun, `--store` and `--config`. They are unknown for now. No test can cause an unexpected failure or a closed pipe yet, so no Criterion covers them.

**You may decide:** the text of the help and of the messages, and the files inside `src/`. List such decisions in your last message.

#### Criterion

- **version**: `--version` prints the version of `package.json` and ends with 0. → `node --test e2e/command-version.test.ts`
- **help**: `--help` prints the usage with every option on stdout and ends with 0. A call without arguments prints it on stderr and ends with 2. → `node --test e2e/command-help.test.ts`
- **wrong-usage**: An unknown command, an unknown option and a repeated option end with 2, print their code on stderr and nothing on stdout. → `node --test e2e/command-error.test.ts`
- **json**: With `--json`, each of these errors is one JSON object on stderr with `code`, `message` and `detail`. → `node --test e2e/command-json.test.ts`

### commit-message

- title: check a commit message
- goal: `commit-check`
- type: feat
- dependencies: [kanthord-command]

#### Requirement

**Today:** section 9 of `AGENTS.md` has the rule for a commit subject, and nothing checks it.

**Build:** `checks/commit.ts`, started as `node checks/commit.ts <file>`, where the file holds a commit message.

- The subject is the first line that is not empty and does not start with `#`.
- It is `<type>(<scope>): <subject>` or `<type>: <subject>`. The types are `feat`, `fix`, `docs`, `style`, `refactor`, `test` and `chore`. A scope has lowercase letters, digits and hyphens. The subject is not empty and has no space at its start or end.
- A subject that git writes for a merge or a revert is accepted: one that starts with `Merge ` or with `Revert "`. `fixup! …` and `squash! …` are refused.
- Accepted: exit code 0, no output. Refused: exit code 1 and one line on stderr that starts with `commit: `. No file or a missing one: exit code 1, also with `commit: `.
- It is not a step of `checks/run.ts`, because it needs a message.

**Not in this story:** the git hook and the workflow that start it, and the present tense, which no program can decide.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **accepted**: Every type passes, with and without a scope, with a body and comment lines of git, and so do a merge and a revert subject of git. → `node --test e2e/commit-accepted.test.ts`
- **refused**: An unknown type, a missing subject, a wrong scope, an empty message and a `fixup!` subject are refused. → `node --test e2e/commit-refused.test.ts`

### ci

- title: run the checks for every pull request
- goal: `automatic`
- type: chore
- dependencies: [commit-message]

#### Requirement

**Today:** `node --run check:static` runs the static checks, `node --run test` the tests, and `node checks/commit.ts <file>` checks a commit message. Nothing runs them for a pull request.

**Build:** `.github/workflows/check.yml`, for every pull request and every push to `main`:

| Job | Does |
|---|---|
| `static` | Installs, then `node --run check:static` |
| `title` | Only for a pull request: writes the title into a file and runs `node checks/commit.ts` on it. A squash merge uses the title as the commit subject. The title reaches the script through an environment variable, never inside the script text. |
| `test` | A matrix of 2 shards: installs, then `node --run test` with `NODE_OPTIONS: --test-shard=<n>/2` in its environment, and `timeout-minutes: 5`. Node ignores the option after the pattern, so `node --run test -- --test-shard=<n>/2` would run every test in both shards. |
| `check` | Runs always, needs every other job, and fails unless each of them passed or was skipped |

- `permissions` is `contents: read`. Node is 26.15.1. Install with `corepack enable` and `pnpm install --frozen-lockfile`.
- Every action is pinned to a commit: `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1` with `persist-credentials: false`, and `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`.

Build the check `ci`, the script `checks/ci.ts` and a step of `checks/run.ts`: it refuses a file in `.github/workflows/` with an action that is not pinned to a full commit id, or without `permissions`. A repository without workflows is accepted.

**Not in this story:** balancing the shards by their time, and the settings of the repository on GitHub. The workflow itself runs only on GitHub: the pull request of this task proves it.

**You may decide:** the names of the steps. List such decisions in your last message.

#### Criterion

- **ci**: Our workflow is accepted. An action pinned to a tag and a workflow without `permissions` are refused. → `node --test e2e/ci.test.ts`

### code-shape

- title: check branches, parameters, nesting, comments, suppressions and file size
- goal: `code-checks`
- type: feat
- dependencies: [ci]

#### Requirement

**Today:** `node --run check:static` runs `checks/run.ts` with TypeScript, Biome, `checks/home-path.ts` and `checks/ci.ts`. No rule of our own exists for the shape of code. Biome 2.6.10 loads a plugin written in TypeScript: `defineRule`, `ast`, `nodeKinds` and `registerDiagnostic` come from `@biomejs/runtime/plugin`, and `js_ast.d.ts` in that package lists every node. An entry of `plugins` in `biome.json` can be `{ "path": …, "includes": […] }`, and `includes` accepts a `!` pattern.

**Build:** six checks. Every message starts with the name of the check, for example `branches: …`.

| Check | Refuses | With |
|---|---|---|
| `branches` | Every `else`. An `if`, `switch`, loop or `try` inside another one of these in the same function. Allowed: an `if` directly inside a loop that is in no other branch. A nested function starts again. `?:`, `&&` and `??` are no branches. | Biome plugin |
| `parameters` | More than 3 parameters, except in a function that is passed directly to a call. An object type (`TS_OBJECT_TYPE`) anywhere except directly after `type X =`. | Biome plugin |
| `nesting` | A function declared inside a function, unless it is passed directly to a call. | Biome plugin |
| `comments` | Every comment. `#!` in the first line is not a comment. | Biome plugin |
| `suppressions` | `biome-ignore`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck` and `eslint-disable` anywhere in a code file, in a string too. A Biome suppression can silence a plugin, so this is a script of its own. | Script in `checks/` |
| `file-size` | A code file over 500 lines, or a `*.test.ts` file over 1,000. Biome's own rule missed a file of 639 lines, so count the lines in a script. | Script in `checks/` |

- A code file is a `.ts`, `.mts`, `.cts`, `.js`, `.mjs` or `.cjs` file that git does not ignore. Find them as `checks/home-path.ts` does.
- `.agents/skills/kanthord/scripts/` is skipped by all of them except `suppressions`. No other exception exists.
- The checks and their tests obey the rules too. Build a forbidden word from parts in a test.

**Repair in this story,** without changing behavior: everything in `src/`, `checks/` and `e2e/` that breaks a new rule, and:

- `.agents/skills/planning-epic/eval/run.ts` and `.agents/skills/planning-story/eval/run.ts`: two nested branches each, in the function `attempt`.
- `.agents/skills/planning-epic/eval/cases.ts`: over 500 lines. Split it into files next to it. `caseList` keeps the same cases in the same order.
- In both `run.ts`, `cases` of a result is the hash of the file `cases.ts`. Make it the hash of `JSON.stringify(caseList)`, so format and file layout no longer change it. `caseList` is plain data.

Do not run the evaluations: they cost money. Do not change a `.jsonl` file.

**Not in this story:** blocking calls, imports, rules for tests.

**You may decide:** how many plugin files there are and how the cases are split. List such decisions in your last message.

#### Criterion

- **branches**: An `else` and a nested branch are refused, and an `if` inside a loop is accepted. → `node --test e2e/branches.test.ts`
- **parameters**: A fourth parameter and an inline object type are refused, and three parameters with a named type are accepted. → `node --test e2e/parameters.test.ts`
- **nesting**: A function inside a function is refused, and one that is passed to a call is accepted. → `node --test e2e/nesting.test.ts`
- **comments**: A line comment and a block comment are refused, and a file with `#!` is accepted. → `node --test e2e/comments.test.ts`
- **suppressions**: Each of the five suppressions is refused, and code without one is accepted. → `node --test e2e/suppressions.test.ts`
- **file-size**: 501 lines of code and 1,001 lines of a test are refused, and 500 and 1,000 are accepted. → `node --test e2e/file-size.test.ts`

### code-names

- title: check names and regular expressions
- goal: `code-checks`
- type: feat
- dependencies: [code-shape]

#### Requirement

**Today:** our own Biome plugins are in `checks/` and registered in `biome.json`. `comments` refuses every comment. `checks/home-path.ts` uses one regular expression. `zod` is not installed.

**Build:** two Biome plugins for every code file, with the same exception for the temporary runner as `branches`. Every message starts with the name of the check.

- `names` refuses a name that holds a plural word. A collection is named for what it is: `taskList`, `keySet`, `stateByName`. Each list below is one constant in the check.
  - **Names it reads:** a name that our code declares: a variable, a parameter, a function, a class, a type, a type parameter, and a member of a type or of a class, also a private one. A key of an object literal is read only when the object is passed to a method named `object`, `strictObject`, `looseObject`, `extend` or `safeExtend`, which are the schemas of `zod`. The check looks only at the name of the method.
  - **Names it does not read:** a use of a name, a key of any other object literal, such as `options` in a call of `parseArgs`, and `values` in `import { values } from …`. A variable that takes such a name is read: `const { values } = …` is refused, and `const { values: valueByName } = …` is accepted.
  - **Words:** a name splits at every character that is not a letter or a digit, and before an uppercase letter that follows a lowercase letter or a digit, or that is followed by a lowercase letter after an uppercase one: `filesIn` is `files` and `in`, `HTTPServer` is `http` and `server`. A word of one character is dropped. Words are compared in lowercase.
  - **Plural:** a word that ends in `s`, unless it ends in `ss`, `us` or `is`, or is one of `alias`, `as`, `atlas`, `canvas`, `fs`, `has`, `https`, `js`, `lens`, `ms`, `news`, `os`, `series`, `species`, `ts`. Also `children`, `criteria`, `feet`, `indices`, `matrices`, `media`, `men`, `mice`, `people`, `teeth`, `vertices` and `women`.
  - **Allowed:** the plural words of our record fields: `bindings`, `dependencies`, `labels`, `limits`, `results`.
- `regex` refuses a regular expression, as a literal and through `RegExp`. Outside a `*.test.ts` file, one is allowed when the line above it is the comment `// allow-regex: <reason>` with a reason. `comments` accepts exactly this comment.

Add `zod` 4.6.7 as an exact dependency, with `pnpm install --no-frozen-lockfile`. No file in `src/` imports it yet. A test case imports `z` from it.

**Repair in this story,** without changing behavior: every name and every regular expression in `src/`, `checks/`, `e2e/` and the two `eval/` folders that breaks a new rule. `checks/home-path.ts` keeps its expression and gets the comment.

Do not run the evaluations: they cost money. Do not change a `.jsonl` file.

**Not in this story:** whether a name is a good name.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **names**: A plural name is refused, also an irregular one and a key of a schema. A singular name, a collection name, an allowed field name and a key of a plain object are accepted. → `node --test e2e/names.test.ts`
- **regex**: A literal and a `RegExp` call are refused, and code without one is accepted. → `node --test e2e/regex.test.ts`
- **regex-marker**: An expression with the comment is accepted outside a test and refused inside one, and a comment without a reason is refused. → `node --test e2e/regex-marker.test.ts`

### code-functions

- title: check callbacks and inputs
- goal: `code-checks`
- type: feat
- dependencies: [code-names]

#### Requirement

**Today:** `src/` has the `kanthord` command. No rule limits what a function takes or trusts. `zod` 4.6.7 is installed, and no file in `src/` imports it.

**Build:** two Biome plugins. Every message starts with the name of the check.

- `callbacks`, for every code file except the temporary runner: refuses a parameter whose type is a function, and a function type in a property of a type that a parameter uses. A function that is passed directly to a call, such as to `map` or to `test`, is not a parameter of ours and stays allowed.
- `inputs`, for `src/**`: an exported function and a public method validate each parameter before they use it. The first use of the parameter is the second argument of `z.parse(<schema>, <value>)` or `z.safeParse(<schema>, <value>)`, alone or inside an object or an array, where `z` comes from `zod`. A function that is not exported trusts its parameters.

**Repair in this story,** without changing behavior: everything in `src/`, `checks/`, `e2e/` and the two `eval/` folders that breaks a new rule.

Do not run the evaluations: they cost money. Do not change a `.jsonl` file.

**Not in this story:** validating files and replies, which no code reads yet.

**You may decide:** how the plugins share code. List such decisions in your last message.

#### Criterion

- **callbacks**: A function as a parameter and in a parameter type is refused, and a function passed directly to a call is accepted. → `node --test e2e/callbacks.test.ts`
- **inputs**: An exported function that uses a parameter before it validates it is refused in `src/`. One that validates first, and one that is not exported, are accepted. → `node --test e2e/inputs.test.ts`

### code-reach

- title: check blocking calls and import boundaries
- goal: `code-checks`
- type: feat
- dependencies: [code-functions]

#### Requirement

**Today:** `src/` has the `kanthord` command, which imports `../package.json` and nothing that blocks. Our own Biome plugins are in `checks/` and registered in `biome.json`. Section 7 of `AGENTS.md` has the table of allowed imports. No package of pi is installed, so `tsc` refuses every import of `@earendil-works/*`.

**Build:** two Biome plugins that apply only to `src/**`. Every message starts with the name of the check.

`blocking` refuses:

- a name that ends with `Sync`, imported from any module of Node
- `DatabaseSync` of `node:sqlite`, and `Atomics.wait`
- a default or `*` import, a re-export, `import()`, `require` or `process.getBuiltinModule` of `node:fs`, `node:child_process`, `node:crypto`, `node:zlib` or `node:sqlite`, because a blocking call could pass through it

`boundaries` refuses:

- an import that the table in section 7 of `AGENTS.md` allows only in another folder
- a relative import that leaves `src/`, except `../package.json` in `src/command.ts`
- `import()` and `require` with a name that is not a plain string

Both treat a module with and without `node:` the same, and look at static imports, `import type`, re-exports, `import()` and `require`.

Add `@earendil-works/pi-coding-agent` 1.10.0 as an exact dependency, with `pnpm install --no-frozen-lockfile`. The install fails with `ERR_PNPM_IGNORED_BUILDS` until `pnpm-workspace.yaml` has `allowBuilds` with `protobufjs: false`: that package comes with pi and has an install script, which must not run. No file in `src/` imports pi yet. A test case imports it, so `tsc` accepts the case in `src/harness/`.

**Not in this story:** network calls, such as `fetch`, and the rule that every state change goes through one function. Nothing checks them yet.

**You may decide:** how the plugins share code. List such decisions in your last message.

#### Criterion

- **blocking**: Each blocking form is refused in `src/`, and the asynchronous one is accepted. The same blocking call in `checks/` is accepted. → `node --test e2e/blocking.test.ts`
- **boundaries**: Each import of the table is refused outside its folders and accepted inside them. → `node --test e2e/boundaries.test.ts`
- **leaving-src**: An import from `src/` into `checks/` or `e2e/` is refused, and one inside `src/` is accepted. → `node --test e2e/boundaries-source.test.ts`

### test-rules

- title: check the place, order, fakes and clocks of tests
- goal: `test-checks`
- type: feat
- dependencies: [code-reach]

#### Requirement

**Today:** every test is in `e2e/` and uses `test` of `node:test`. The first title of a file describes the happy case, and every other title starts with `edge:`. `node --test` ends with 0 for a file without a test. `node --run test` runs only `e2e/**/*.test.ts`. Our own Biome plugins and scripts are in `checks/`.

**Build:** four checks. Every message starts with the name of the check.

| Check | Refuses | With |
|---|---|---|
| `test-place` | A `*.test.ts` file outside `e2e/` that is not in `checks/test-place.json`. An entry there whose file does not exist or whose reason is empty. A `*.spec.*` file, and a `*.test.*` file that does not end with `.test.ts`, because `check` would never run it. | Script |
| `test-order` | In a `*.test.ts` file: no test, a first test whose title starts with `edge:`, a later one whose title does not. A title that is not a plain string. A test that is not at the top level of the file. `describe`, `it`, `suite`, a default or `*` import of `node:test`, and `skip`, `only` and `todo`, because each of them hides a test from this check. | Biome plugin |
| `test-fake` | `mock` of `node:test`, imported or used as a member such as `context.mock`, in every `*.test.ts` file and in `e2e/`. In `e2e/`: a relative import that leaves `e2e/`. | Biome plugin |
| `test-clock` | In every `*.test.ts` file and in `e2e/`: `setTimeout`, `setInterval`, `node:timers`, `node:timers/promises`, `AbortSignal.timeout`, `Atomics.wait`, and a string with the word `sleep` as a command. | Biome plugin |

- `checks/test-place.json` is a list of `{ "path", "reason" }` and starts as `[]`.
- `test` also runs the tests on that list: its pattern becomes `{e2e,src,checks}/**/*.test.ts`. Node accepts it when a folder is missing.
- The option `timeout` of a function such as `spawnSync` is allowed. It is a limit and not a wait. The option `timeout` of a single `test` is refused: all tests share the limit of the `test` script.
- Every existing test must pass the new checks. Repair one that does not, without removing what it proves.

**Not in this story:** whether a test proves its Criterion. Only a reader sees that.

**You may decide:** how the plugins find a call of `test`. List such decisions in your last message.

#### Criterion

- **test-place**: A test in `src/` is refused without an entry and accepted with one that has a reason. → `node --test e2e/test-place.test.ts`
- **test-order**: A file without a test, with an edge case first or with two happy cases is refused, and one happy case followed by edge cases is accepted. → `node --test e2e/test-order.test.ts`
- **test-fake**: A mock and an import of `src/` in `e2e/` are refused, and an import of `e2e/support/` is accepted. → `node --test e2e/test-fake.test.ts`
- **test-clock**: A timer and a `sleep` command are refused, and waiting for an event is accepted. → `node --test e2e/test-clock.test.ts`

### skill-measure

- title: check that a changed skill is measured again
- goal: `skill-check`
- type: feat
- dependencies: [test-rules]

#### Requirement

**Today:** `planning-epic` and `planning-story` in `.agents/skills/` have an `eval/` folder. Each line of `eval/primary.jsonl` is a JSON object, and its `skill` is the first 12 characters of the SHA-256 of `SKILL.md`, in hexadecimal. The last line of both files matches the skill. `eval/secondary.jsonl` has the same shape and can be older. The other skills have no `eval/` folder.

**Build:** `checks/skill-measure.ts`, as a step of `checks/run.ts`.

- For each `.agents/skills/<name>/eval/` folder it compares `skill` of the last line of `primary.jsonl` with the hash of `SKILL.md`.
- Refused, with exit code 1: the hash differs, `primary.jsonl` is missing or empty, or its last line is not JSON with a `skill`.
- Each refusal is one line on stderr: `.agents/skills/<name>/SKILL.md: skill-measure: …`, with the command that measures it.
- A skill without an `eval/` folder and a repository without skills are accepted.

Do not run an evaluation and do not change a `.jsonl` file.

**Not in this story:** the secondary results, a change of the cases, and whether a score is good enough.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **measured**: A skill with a current measurement and one without an `eval/` folder are accepted, also when the secondary result is older. → `node --test e2e/skill-measured.test.ts`
- **changed**: A changed `SKILL.md`, a missing result and a broken last line are refused with the name of the skill. → `node --test e2e/skill-changed.test.ts`

### git-hooks

- title: add the git hooks that check a commit and its message
- goal: `automatic`
- type: feat
- dependencies: [skill-measure]

#### Requirement

**Today:** `node --run check:static` runs every static check, and `node checks/commit.ts <file>` checks a commit message. Someone has to start both. The tests run in CI. Git sets `GIT_DIR` and `GIT_INDEX_FILE` for a hook. In a worktree, `git init` in another folder then changes the real repository instead of a new one, and our tests call `git init`.

**Build:** two executable shell files, for `core.hooksPath=.githooks`:

- `.githooks/pre-commit` first removes every variable that `git rev-parse --local-env-vars` lists, then runs `node --run check:static`. It does not run the tests.
- `.githooks/commit-msg` runs `node checks/commit.ts "$1"`.

Each ends with the exit code of its command. `pre-commit` checks the files in the folder, not only the staged ones. When a tracked file has changes that are not staged, it refuses the commit and names the file, because the commit would differ from what was checked. An untracked file is no reason to refuse.

Do not set `core.hooksPath` yourself, not in a script of `package.json` either. The owner sets it once for each clone.

**Tests:** make a temporary git repository with a copy of `.githooks/` and `checks/commit.ts`, set `core.hooksPath` there, and give its `package.json` a small `check:static` of its own. Never start the real one in a test. Give git a name and an email in that repository.

**Not in this story:** `--no-verify`, and a hook before a push, which we do not want: CI runs the tests.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **bad-change**: A commit is refused while `check:static` fails, and made when it passes. → `node --test e2e/hook-check.test.ts`
- **bad-message**: A commit with a wrong subject is refused. → `node --test e2e/hook-message.test.ts`
- **worktree**: In a worktree, `check:static` sees no variable of git, and a bad change is refused there too. → `node --test e2e/hook-worktree.test.ts`
- **unstaged**: A commit is refused while a tracked file has unstaged changes. → `node --test e2e/hook-unstaged.test.ts`

### error-detail

- title: test the detail of each error of the command line
- goal: `command`
- type: test
- dependencies: [git-hooks]

#### Requirement

**Today:** [docs/reference/command.md](../../docs/reference/command.md) names the `detail` of each error of the command line, and `kanthord` prints these values with `--json`. `e2e/command-json.test.ts` asserts the code of each error, and of `detail` only that it is an object. So a key can change, and every test passes. `e2e/support/command.ts` has `runCommand`, which starts the command as a program.

**Build:** `e2e/command-detail.test.ts`. It asserts the code and the whole `detail` of each row:

| Arguments | `code` | `detail` |
|---|---|---|
| `--json unknown` | `error.cli.command.unknown` | `{"command":"unknown"}` |
| `--json first second` | `error.cli.command.unknown` | `{"command":"first"}` |
| `--json --unknown` | `error.cli.option.unknown` | `{"option":"--unknown"}` |
| `--json -x` | `error.cli.option.unknown` | `{"option":"-x"}` |
| `--json --config=config.json` | `error.cli.option.unknown` | `{"option":"--config=config.json"}` |
| `--json --store file:///tmp/store` | `error.cli.option.unknown` | `{"option":"--store"}` |
| `--unknown word --json` | `error.cli.option.unknown` | `{"option":"--unknown"}` |
| `--json --json` | `error.cli.option.repeated` | `{"option":"--json"}` |
| `--version --json --version` | `error.cli.option.repeated` | `{"option":"--version"}` |

- Compare `detail` as a whole, so that an added, a missing or a renamed key fails.
- The program prints every value of the table today. Change no file in `src/` and no other test. When the program prints another value, do not change the test to make it pass: say it in your last message.

**Not in this story:** `error.cli.internal.unexpected`, which no command line can cause, and the text of `message`.

**You may decide:** the titles of the tests, and how the rows are grouped into them. List such decisions in your last message.

#### Criterion

- **detail**: With `--json`, each wrong command line prints the `detail` that `docs/reference/command.md` names for its code. → `node --test e2e/command-detail.test.ts`

### pull-request-body

- title: check the body of a pull request
- goal: `report-check`
- type: feat
- dependencies: [error-detail]

#### Requirement

**Today:** section 5 of `AGENTS.md` has the shape of a pull request: the four parts `## Conclusion`, `## One-way decisions`, `## Data structures` and `## Details`, in this order. Section 2 has the row `pull-request-body`, and nothing checks it. In `.github/workflows/check.yml`, the job `title` gives the title of the pull request to `node checks/commit.ts` through an environment variable and a file, and the job `check` needs `static`, `title` and `test`. For a pull request, GitHub checks out a merge commit whose first parent is the target branch.

**Build:** the check `pull-request-body`. It is `checks/pull-request-body.ts`, started as `node checks/pull-request-body.ts <body file> <path file>`. The body file holds the body of a pull request. The path file holds the paths that the pull request changes, one on each line.

- A line ends with a line feed, with or without a carriage return before it. GitHub sends both.
- A code block starts and ends with a line that starts with three backticks. A line inside a code block is never a heading.
- A heading is a line that starts with `## `. The body has exactly the four headings of section 5, once each and in that order.
- Only empty lines come before the first heading.
- A part is the lines from its heading to the next heading, or to the end. A part that has only white space is refused.
- When a line of the path file starts with `docs/reference/`, the part `## Data structures` must hold a code block. Without such a path, the part may be only `None`.
- Accepted: exit code 0, no output. Refused: exit code 1 and one line on stderr for each broken rule, which starts with `pull-request-body: `. A missing argument or a file that cannot be read: exit code 1, also with `pull-request-body: `.
- It imports only modules of Node. It is not a step of `checks/run.ts`, because it needs a pull request.

Add the job `body` to the workflow. It runs only for a pull request, as `title` does:

- It checks out with `fetch-depth: 2` and `persist-credentials: false`, and sets up Node 26.15.1. It installs nothing. Both actions are pinned to the commits that the other jobs use.
- The body reaches the script through an environment variable, never inside the script text: `BODY: ${{ github.event.pull_request.body }}`, then `printf '%s\n' "$BODY" > "$RUNNER_TEMP/body"`.
- `git diff --name-only HEAD^1 HEAD > "$RUNNER_TEMP/path"` writes the path file.
- The job `check` also needs `body`.

**Not in this story:** whether a part says the truth, which no program can decide. A structure that only the code holds. A git hook, because a commit has no body of a pull request. The workflow itself runs only on GitHub: the pull request of this task proves the job.

**You may decide:** the text of the messages, and the names of the steps. List such decisions in your last message.

#### Criterion

- **accepted**: A body with the four parts is accepted: with `None` as a part, with carriage returns, with a heading inside a code block, and with a changed path outside `docs/reference/`. → `node --test e2e/pull-request-body-accepted.test.ts`
- **refused**: A missing part, a wrong order, a part twice, another heading, text before the first heading, an empty part and an empty body are refused. → `node --test e2e/pull-request-body-refused.test.ts`
- **structure**: With a changed path in `docs/reference/`, a part `## Data structures` without a code block is refused, and one with a code block is accepted. → `node --test e2e/pull-request-body-structure.test.ts`

### reach-gaps

- title: refuse a loader that hides its module
- goal: `code-checks`
- type: fix
- dependencies: [pull-request-body]

#### Requirement

**Today:** in `src/`, `blocking` and `boundaries` read the name of a module in a static import, `import type`, a re-export, `import()`, `require("…")` and `process.getBuiltinModule("…")`. `checks/module-reference.ts` finds these forms for both. Section 7 of `AGENTS.md` says that nothing in `src/` imports `node:module`, and that `require` and `getBuiltinModule` get no other name. Nothing checks it: these lines load a module, and both checks accept them in `src/`:

```ts
import { createRequire } from "node:module";
import { getBuiltinModule as find } from "node:process";

const load = createRequire(import.meta.url);
export const first = load("node:fs");
export const second = find("node:fs");
const builtin = process.getBuiltinModule;
export const third = builtin("node:child_process");
export const fourth = process.getBuiltinModule.call(process, "node:fs");
```

`boundaries` reads the last `/src/` of a path as the start of the program. So it would judge a file `src/git/src/store/file.ts` as `src/store/file.ts`. Section 7 says that no folder named `src` is inside `src/`. No such folder exists, and nothing checks it. `checks/file-list.ts` exports `fileList`, every file that git does not ignore. `checks/run.ts` runs 8 steps. `.agents/todo.md` has one entry for each of the two gaps.

**Build:**

`boundaries` also refuses in `src/`:

- `node:module`, with and without `node:`, in every form that it reads. No folder may import it.
- the name `require` or `getBuiltinModule` where it is not the function of a call. Refused are, for example, `const load = require`, `const builtin = process.getBuiltinModule`, `const { getBuiltinModule } = process`, `const { getBuiltinModule: find } = process`, an import that names `getBuiltinModule`, `process.getBuiltinModule.call(process, "x")`, the same with `apply` and `bind`, and either name as an argument.
- `require("x")`, `process.getBuiltinModule("x")` and `process["getBuiltinModule"]("x")` are judged as today.

`blocking` does not change.

Add `checks/boundaries-folder.ts` and a step of `checks/run.ts` that starts it. It refuses each file of `fileList` whose path starts with `src/` and has another folder named `src` below it: exit code 1 and one line on stderr for each file, `<file>: boundaries: <reason>`. Without such a file: exit code 0 and no output.

In `.agents/todo.md`, delete the entry about `boundaries` and a folder `src` inside `src/`. In the entry about `blocking` and `boundaries`, keep only what is still unseen after this story: code that is built from text with `new Function` loads any module. `eval` is refused by `lint/security/noGlobalEval` of Biome.

**Not in this story:** code that is built from text, and the gaps of `callbacks` and `inputs`, which are other entries of the to-do list.

**You may decide:** the text of the messages, and how the plugins share code. List such decisions in your last message.

#### Criterion

- **loader**: In `src/`, an import of `node:module` and a use of `require` or `getBuiltinModule` that is not the function of a call are refused, and a direct call is judged as before. The same lines in `checks/` are accepted. → `node --test e2e/boundaries-loader.test.ts`
- **folder**: A file in a folder `src` inside `src/` is refused, and a repository without such a folder is accepted. → `node --test e2e/boundaries-folder.test.ts`

### corepack-pin

- title: install an exact version of Corepack in the workflow
- goal: `automatic`
- type: chore
- dependencies: [reach-gaps]

#### Requirement

**Today:** the jobs `static` and `test` of `.github/workflows/check.yml` each have a step that runs `corepack enable`. Node 26 comes without Corepack, so the step uses the Corepack of the runner image, whose version nobody chose. `package.json` names pnpm 12.30.1 in `packageManager`. `checks/ci.ts` reads each file of `.github/workflows/` line by line and refuses an action that is not pinned and a file without `permissions`. Section 2 of `AGENTS.md` has the new rule of `ci`, and nothing checks it. `.agents/todo.md` has an entry about Corepack.

**Build:**

- In both jobs, the step runs `npm install --global corepack@0.35.0 && corepack enable` on one line.
- `ci` also refuses every line of a workflow that has the text `corepack`, in lowercase, with two exceptions. One is a comment line, which the rule for an action skips too. The other is a line that is exactly `npm install --global corepack@<version> && corepack enable` after its indentation, a `- ` and a `run: ` at its start are removed, where the version is three numbers with dots between them. So `corepack enable` alone, `corepack@latest`, `corepack@^0.35.0`, two spaces between the words, the install on another line, and `corepack prepare pnpm@latest --activate` are refused. The message is `<file>:<line>: ci: <reason>`, as for an action today.
- Delete the entry about Corepack from `.agents/todo.md`.

**Not in this story:** another way to get pnpm. The workflow itself runs only on GitHub: the pull request of this task proves that the install works there.

**You may decide:** the text of the message and the name of the step. List such decisions in your last message.

#### Criterion

- **corepack**: Our workflow and a comment line that names Corepack are accepted. Every other line with `corepack` that is not the exact install and enable is refused, with the line. → `node --test e2e/ci-corepack.test.ts`

### loader-forms

- title: refuse three more ways to load a module unseen
- goal: `code-checks`
- type: fix
- dependencies: [corepack-pin]

#### Requirement

**Today:** in `src/`, `boundaries` refuses `node:module`, and the names `require` and `getBuiltinModule` where they are not the function of a call. `checks/module-reference.ts` reads a call as `require` only when its function is the plain name `require`. Section 7 of `AGENTS.md` says that neither name is written as a string, and that the name `Function` is written only in a type. Nothing checks either. Each of these lines loads `node:fs` in `src/`, and `blocking` and `boundaries` accept them. The last one is in a `.cts` file:

```ts
export const first = new Function('return import("node:fs")')();
export const second = Reflect.get(process, "getBuiltinModule")("node:fs");
const name = ("getBuiltin" + "Module") as "getBuiltinModule";
export const third = process[name]("node:fs");
export const fourth = module.require("node:fs");
```

`.agents/todo.md` has an entry about these forms.

**Build:** in `src/`:

- A call of a member named `require` on any object, such as `module.require("x")`, is read as `require("x")`. `blocking` and `boundaries` judge its module, and refuse a name that is not a plain string.
- `boundaries` refuses the strings `"require"` and `"getBuiltinModule"`: as a string literal, as a template without a substitution, and as a type such as `as "getBuiltinModule"`. The key of a direct call, `process["getBuiltinModule"]("x")`, is judged as today. This closes the second and the third line above, with no rule about `process`.
- `boundaries` refuses the name `Function` wherever it is not a type: as a reference (`new Function("…")`, `Function("…")`, `const build = Function`, `value instanceof Function`, an argument), as a member (`globalThis.Function`, `global.Function`), and as a key of a destructuring (`const { Function: build } = globalThis`).
- This test has examples that the new rule refuses. Repair them, so that the test still shows what its title says. `node --run check` shows whether another test needs the same: in `e2e/boundaries-loader.test.ts`, "accepts a direct call in src/, and the lines of a hidden loader in checks/". It accepts `export const third = "require";` and `["getBuiltinModule"]` today.
- Delete the entry about these forms from `.agents/todo.md`. Section 2 of `AGENTS.md` says what no rule tries to follow.

**Not in this story:** a name that is built while the program runs and is never written as one string, such as `"getBuiltin" + "Module"` without a type, or the `constructor` of a function. Any rule about the name `process`. `eval`, which `lint/security/noGlobalEval` of Biome refuses.

**You may decide:** the text of the messages, and how the plugins share code. List such decisions in your last message.

#### Criterion

- **member-require**: In `src/`, `module.require` of a module is judged like `require` of it, by `blocking` and by `boundaries`. → `node --test e2e/boundaries-require.test.ts`
- **string**: In `src/`, the strings `"require"` and `"getBuiltinModule"` are refused as a value and as a type, and the key of a direct call is judged as before. The same lines in `checks/` are accepted. → `node --test e2e/boundaries-string.test.ts`
- **function**: In `src/`, the name `Function` is refused as a reference, as a member and as a key of a destructuring. → `node --test e2e/boundaries-function.test.ts`

### regex-gaps

- title: close the gaps of regex and comments
- goal: `code-checks`
- type: fix
- dependencies: [loader-forms]

#### Requirement

**Today:** `regex` refuses a regular expression literal and a call of `RegExp`, also as `new RegExp(…)` and `globalThis.RegExp(…)`, unless the line above has `// allow-regex: <reason>`. In a test file it refuses every one. `comments` accepts that comment wherever it stands. `checks/regex-marker.ts` reads the comment for both. Section 2 of `AGENTS.md` has the stricter rules of `regex` and `comments`, and nothing checks them. In any code file, each of these lines is accepted today, except the last one:

```ts
// allow-regex: not above a regular expression
export const first = 1;
export const second = "aab".match("a+");
export const third = "aab".search("a+");
const Build = RegExp;
export const fourth = new Build("a+");
export const fifth = globalThis.RegExp("a+");
```

`matchAll` is not in the rule: `tsc` refuses a string there with TS2345. No code of the repository has one of these forms. `.agents/todo.md` has an entry about them.

**Build:**

- `regex` treats a call of a member named `match` or `search` as a regular expression when its first argument is a string literal or a template. It needs the comment on the line above the line that has the name `match` or `search`, and it is refused in a test file. An argument that is built, such as `"a" + suffix`, is not judged.
- `regex` refuses the name `RegExp` where it is not the function of a call or of `new`: `const Build = RegExp`, `RegExp` as an argument, and `{ RegExp }`. `value instanceof RegExp`, `RegExp` as a type, and `RegExp` as the object of a member that is written out, such as `RegExp.escape(word)`, are accepted, because none gives it another name.
- `comments` accepts `// allow-regex: <reason>` only where `regex` uses it: on the line above a line with a regular expression. Everywhere else it is a comment and is refused. In a test file it is refused everywhere.
- These tests have an example that the new rule refuses. Repair each example, so that the test still shows what its title says. `node --run check` shows whether another test needs the same: in `e2e/regex-marker.test.ts`, "edge: refuses an expression in a test, also with the comment" and "edge: refuses an expression when the line above it is not the comment". Their examples have the comment in a place where `comments` refuses it now.
- Delete the entry about `comments` and `regex` from `.agents/todo.md`.

**Not in this story:** an argument of `match` or `search` that is a name, because a check cannot know whether it holds a string. `replace`, `replaceAll` and `split` with a string, which build no regular expression.

**You may decide:** the text of the messages, and how the two plugins share code. List such decisions in your last message.

#### Criterion

- **method**: A string given to `match` or `search` is refused without the comment and accepted with it, and refused in a test file. A string given to `replace` or `split` is accepted. → `node --test e2e/regex-method.test.ts`
- **alias**: `RegExp` under another name is refused. A direct call of it is judged as before, and `instanceof RegExp`, the type `RegExp` and `RegExp.escape(word)` are accepted. → `node --test e2e/regex-alias.test.ts`
- **marker-place**: The comment `// allow-regex: <reason>` is refused where no regular expression follows on the next line, and in a test file. → `node --test e2e/comments-marker.test.ts`

### test-gaps

- title: refuse a test that is declared outside its test file
- goal: `test-checks`
- type: fix
- dependencies: [regex-gaps]

#### Requirement

**Today:** `test-order` reads one file, and `biome.json` gives it only the files that end with `.test.ts`. So these two files pass, and `e2e/first.test.ts` has three tests of which `test-order` sees one:

```ts
// e2e/support/declare.ts
import { test } from "node:test";

export const declare = () => {
	test("a second happy case", () => {});
};
```

```ts
// e2e/first.test.ts
import { test } from "node:test";
import "./second.test.ts";
import { declare } from "./support/declare.ts";

test("happy case", () => {});
declare();
```

No file of the repository other than a test file imports `node:test`, and no code file imports a test file. Section 2 of `AGENTS.md` has the stricter rule of `test-order`, and nothing checks it. `.agents/todo.md` has an entry about `test-order` and `test-clock`.

**Build:** `test-order` also refuses:

- `node:test` in a code file that does not end with `.test.ts`, in every form that `checks/module-reference.ts` reads. Node has this module only with the prefix `node:`.
- in every code file, a module whose name ends with `.test.ts`, in every form that it reads. So a file of `e2e/support/` cannot import a test file either.
- Both apply to every code file, except `.agents/skills/kanthord/scripts/`, which the code rules skip.
- These tests have an example that the new rule refuses. Repair each example, so that the test still shows what its title says. `node --run check` shows whether another test needs the same: in `e2e/callbacks.test.ts`, "accepts a function that is passed to a call, and a parameter of data", and in `e2e/test-fake.test.ts`, "accepts an import of e2e/support/ and of a package". Their examples import `node:test` in a file that is not a test file.
- Delete the entry about `test-order` and `test-clock` from `.agents/todo.md`. Section 2 of `AGENTS.md` says what no rule tries to follow, which covers a command that is built from parts.

**Not in this story:** a command that `test-clock` cannot see because it is built while the test runs.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **outside**: A file that is not a test file and imports `node:test` is refused, and a test file that imports it by name is accepted. → `node --test e2e/test-order-outside.test.ts`
- **import**: A code file that imports a test file is refused, a test file and a file of `e2e/support/` alike. A test file that imports a file of `e2e/support/` is accepted. → `node --test e2e/test-order-import.test.ts`

### inputs-first

- title: validate each parameter in the first statements of a function
- goal: `code-checks`
- type: fix
- dependencies: [test-gaps]

#### Requirement

**Today:** in `src/`, `inputs` refuses an exported function whose parameter is used before it is the value in `z.parse(<schema>, <value>)` or `z.safeParse(<schema>, <value>)` of `zod`. It reads the order of the source, not each path. So it accepts each of these functions, and each one returns a value that nothing validated. This story closes the first two:

```ts
import { z } from "zod";

const wrap = <T>(value: T) => value;

export const first = (value: unknown, flag: boolean) => {
	if (z.parse(z.boolean(), flag)) {
		return z.parse(z.string(), value);
	}
	return value;
};

export const second = (value: unknown) => {
	z.safeParse(z.string(), value);
	return value;
};

export const third = wrap((value: unknown) => value);
```

No exported function of `src/` has a parameter today. `e2e/inputs.test.ts` has the cases of the rule as it is. Section 2 of `AGENTS.md` has the stricter rule, and nothing checks it. `.agents/todo.md` has an entry about `inputs`.

**Build:** `inputs` gets this rule in place of the first use. It applies to the same functions as today.

- The body of the function is a block. It starts with one statement for each parameter, in any order: `const <name> = z.parse(<schema>, <parameter>);` or the same with `z.safeParse`. The call is the whole value of the `const`.
- No other statement comes before them.
- The function has no other reference to the parameter. It works with the name of the `const`. The three uses in a type that the check skips today stay accepted: `typeof <parameter>`, `<parameter> is <type>` and `asserts <parameter>`. A member or a key with the same name, such as `checked.value` or `{ value: 1 }`, is no reference.
- A parameter that the function does not use is validated too. Biome refuses a `const` that is never read unless its name starts with `_`.
- A function with parameters whose body is an expression is refused. So is a parameter that is not a plain name, as today.
- Repair the cases of `e2e/inputs.test.ts` that the new rule judges differently. Delete the entry about `inputs` from `.agents/todo.md`.

**Not in this story:** a function that is an argument of a call, such as `wrap((value) => value)` above, `z.string().refine((value) => value !== "")` or `[1, 2].map((item) => item * 2)`. It is accepted as today, also when the result of the call is exported. The one exception of today stays: the check looks into an argument of `Object.freeze`, so `Object.freeze((value: string) => value)` is judged like an exported function. Whether the schema fits the parameter, and what the function does with a failed `z.safeParse`. The value that was not validated cannot be used: the function has no other reference to the parameter, and the `data` of a failed result is `undefined`.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **first**: An exported function that starts with one validating statement for each parameter is accepted. A validation in a branch, one after another statement, one whose result is not kept, and a second reference to a parameter are refused. → `node --test e2e/inputs-first.test.ts`
- **argument**: A function that is an argument of a call is accepted as today, also when the result of the call is exported: with `refine` of `zod`, with `map` of a list, and with a function of our own. An argument of `Object.freeze` is judged like an exported function. → `node --test e2e/inputs-argument.test.ts`

### callbacks-type

- title: refuse an exported type that holds a function
- goal: `code-checks`
- type: fix
- dependencies: [inputs-first]

#### Requirement

**Today:** `callbacks` refuses a parameter whose type is a function or holds one. It follows a type that is declared in the same file, and it cannot follow an import: a Biome plugin reads one file, and `typescript` 7.0.2 has no stable API that reads a type across files. So the second file is accepted:

```ts
// lib/type.ts
export type Handler = { run: (value: string) => void };
export const same = (handler: Handler) => handler;
```

```ts
// lib/use.ts
import type { Handler } from "./type.ts";

export const start = (handler: Handler) => handler;
```

In `lib/type.ts`, `callbacks` refuses the parameter of `same` and accepts the type `Handler`. No code file of the repository exports a type, an interface or a class that holds a function. Section 2 of `AGENTS.md` has the stricter rule, and nothing checks it. `.agents/todo.md` has an entry about `callbacks`.

**Build:** `callbacks` also refuses, in every code file that it reads today:

- an exported type, interface or class that it would refuse as the type of a parameter in the same file. It judges the declaration as it judges that parameter today, with the same exceptions.
- a declaration that is exported later in the file, such as `type Handler = …` with `export type { Handler }`.
- a value that is imported, when the check reaches it while it follows the type of a parameter or an exported type, because it cannot see what the value is. With `run` imported from `./run.ts`, these are the ways: `typeof run`, `typeof tool.run` after `import * as tool`, `typeof import("./run.ts").run`, `typeof again` after `const again = run`, and a default value, `(handler = run) => handler`. So `export type Handler = typeof run` is refused too.
- Today the check skips what is below `keyof` and inside `ConstructorParameters`, `InstanceType`, `Parameters` and `ReturnType`. An imported value stays accepted there. It is also accepted in an index such as `(typeof stateList)[number]` and in `z.infer<typeof schema>`. These two are new exceptions, and only for an imported value: a type of the same file in an index or in `z.infer`, such as `Option["run"]`, is judged as today.
- These tests have an example that the new rule refuses. Repair each example, so that the test still shows what its title says. `node --run check` shows whether another test needs the same: in `e2e/callbacks.test.ts`, "accepts a function that is passed to a call, and a parameter of data" and "edge: refuses a parameter whose type is a function"; in `e2e/names.test.ts`, "edge: refuses a plural word in every kind of declared name"; in `e2e/parameters.test.ts`, "edge: refuses a fourth parameter in every kind of function and in a function type". Their examples export a type that holds a function.
- Delete the entry about `callbacks` from `.agents/todo.md`.

**Not in this story:** a type of a package, such as `Command` of `commander`, as the type of a parameter. A type that is re-exported from another file, which is judged in its own file.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **exported-type**: An exported type, interface or class that holds a function is refused, also when it is exported later in the file, and one without a function is accepted. → `node --test e2e/callbacks-type.test.ts`
- **typeof-import**: Each of the five ways to reach an imported value is refused in the type of a parameter, and `typeof` an imported name in an exported type. An imported value is accepted below `keyof`, in an index, in `z.infer` and in the four derived types. `typeof` a name of the same file is judged as before, and so is an index of a type of the same file that holds a function, which is refused. → `node --test e2e/callbacks-typeof.test.ts`

### escapes

- title: refuse an escape that hides a name
- goal: `code-checks`
- type: feat
- dependencies: [callbacks-type]

#### Requirement

**Today:** a check that looks for a name compares the text of the source. JavaScript reads an escape in a name, in a string and in a template as the character that it stands for. So a name that is written with an escape is the same name for Node and another text for every check. Each of these lines of a file in `src/` passes `node --run check:static`, and Node loads `node:fs` with the second to the fifth:

```ts
export const first = requir\u0065("node:fs");
export const second = process.getBuiltinModul\u{65}("node:fs");
export const third = new Functio\u006e('return import("node:fs")')();
export const fourth = process["getBuiltinModul\u0065"]("node:fs");
const name = "getBuiltinModul\x65";
export const fifth = process[name]("node:fs");
export const sixth = new RegEx\u0070("a+");
```

`require` exists only in a `.cts` file. There, `const first = requir\u0065("node:fs");` passes and loads `node:fs` too. In a test file, `setTimeou\u0074(() => {}, 1)` passes `test-clock`.

Other escapes hide a name in the same way, and each of these passes too:

- A `\` before a line break continues a string: `"getBuiltin\`, then `Module"` on the next line, is the string `getBuiltinModule`. JavaScript reads a line feed, a carriage return, U+2028 and U+2029 as a line break.
- An escape that is not needed stands for its letter: `"\e"` is `e`. `lint/suspicious/noUselessEscapeInString` of Biome refuses it in a string value and in a template without a tag. It does not look at a quoted name of an import, a module name, a template with a tag, or a type. So `import { "getBuiltinModul\e" as find } from "node:process";` passes, and `find("node:fs")` loads the module.

`lint/suspicious/noOctalEscape` of Biome refuses an octal escape such as `"\145"`.

No code file of the repository has an escape that this story refuses. `checks/file-list.ts` has `"\0"`, which stays accepted. `e2e/boundaries.test.ts` writes `import("node:f\u0073")` into an example of "edge: refuses a name of a module that is not a plain string". That test reads only the refusals of `boundaries`, so it needs no repair. Section 2 of `AGENTS.md` has the rule `escapes`, and nothing checks it.

**Build:** a check `escapes`, for every code file except `.agents/skills/kanthord/scripts/`, which the code rules skip. It refuses:

- an escape in a name. This is every identifier of the file, whatever it is used for: a reference, a declared name, a member, a key, a private name such as `#cou\u006et`, a label, a name of a type, and a name in an import or an export.
- in a string and in a template, every escape that is not on this list: `\\`, `\n`, `\r`, `\t`, `\0`, `\'`, `\"`, `` \` `` and `\$`. This is every string and every template of the file, whatever it is used for: a value, a key, a module name, a quoted name in an import or an export, a template with a tag such as `String.raw`, and a type that is a string or a template.
- So `\u`, `\x`, an escape that is not needed, and a `\` before each kind of line break are refused, and nothing depends on a rule of Biome.
- `\0` is accepted only when no digit follows it.
- A `\\` is a backslash and starts no escape. So `"\\u0065"` is accepted, and `"\\\u0065"` is refused.
- A regular expression literal is not judged. Its text is no name, and `regex` judges it.
- There are two messages, `escapes: <reason>`. The one for a name says to write the letter. The one for a string says how to write a character that is not on the list: `String.fromCodePoint(27)`.
- A refusal is reported at the line where the name, the string or the part of the template starts. A plugin of Biome reports a node or a token, not a place inside one.
- No file of the repository needs a repair. `node --run check` shows whether a test does.

**Not in this story:** reading an escape as its character and then comparing the name. The rule forbids the escape, so no check has to. A name that is built while the program runs, which section 2 of `AGENTS.md` leaves out. A literal type with a character that cannot be typed: no code has one.

**You may decide:** the text of the two messages, and whether the check is one plugin or more. List such decisions in your last message.

#### Criterion

- **name**: A name that is written with `\u0065` or with `\u{65}` is refused in each place where a name is written, in `src/`, in `checks/` and in a test file. The same names without the escape are accepted. → `node --test e2e/escapes-name.test.ts`
- **string**: Every escape that is not on the list is refused: `\u`, `\x`, `\e`, and a `\` before a line feed and before U+2028. It is refused in a value, a key, a module name, a quoted name of an import, a template with and without a tag, and a type. The escapes of the list, `"\\u0065"` and `/\u0061/` in a regular expression literal are accepted, and `"\\\u0065"` is refused. → `node --test e2e/escapes-string.test.ts`

### interface-method

- title: accept a method of an interface
- goal: `code-checks`
- type: fix
- dependencies: [escapes]

#### Requirement

**Today:** `callbacks` counts a method of an interface as a function that the interface holds. So it refuses the interface of the first file, and the parameter of the second:

```ts
// lib/store.ts
export interface Store {
	list(kind: string): Promise<string[]>;
}
```

```ts
// lib/use.ts
interface Store {
	list(kind: string): Promise<string[]>;
}

export const show = (store: Store) => store.list("repository");
```

It accepts a class with the same method, as an export and as the type of a parameter. Section 7 of `AGENTS.md` says that the contract of code that other code calls is an `interface`, and section 2 says that a method of an interface is not refused. Nothing in the check does that. No code file of the repository declares an interface with a method.

**Build:** `callbacks` no longer counts a method of an interface as a function. Only this changes:

- The method is written as a method in the body of an `interface`: `list(kind: string): Promise<string[]>`, and the optional form `list?(kind: string): Promise<string[]>`.
- Such an interface is accepted where it is refused today: as an export, with `declare`, as the default export, when it is exported later in the file, also under another name, and as the type of a parameter.
- What is inside the method is judged as today. A method that takes a function, `watch(handler: () => void): void`, and a method that returns one, `reader(): () => string`, are refused.
- Everything else is refused as today: a property whose type is a function, `done: () => void`, in an interface, a class and a type. A method in an object type, `type Option = { done(): void }` and `(option: { done(): void })`. A call signature and a construct signature in an interface. An interface that reaches a function through `extends`.
- The two messages stay as they are.
- The test "edge: refuses an exported type, interface or class that holds a function" in `e2e/callbacks-type.test.ts` has five examples that the new rule accepts: `lib/method.ts`, `lib/declared-interface.ts`, `lib/default-interface.ts`, `lib/later-name.ts` and `lib/later-default.ts`. Each has an interface with the method `done(): void`. Write it as the property `done: () => void`, so that the test still shows what its title says. `node --run check` shows whether another test needs the same.

**Not in this story:** `parameters` and `inputs`. A method of an interface with a fourth parameter stays refused, and a public method of a class validates its parameters as today.

**You may decide:** how the check tells a method of an interface from another function. List such decisions in your last message.

#### Criterion

- **interface-method**: An interface with a method is accepted: as an export, with `declare`, as the default export, exported later in the file, with an optional method, and as the type of a parameter. An interface is still refused for a method that takes a function or returns one, for a property whose type is a function, for a call signature, for a construct signature, and for a function that it reaches through `extends`. A method in an object type is still refused. → `node --test e2e/callbacks-interface.test.ts`

### params-parameter

- title: name the third parameter params
- goal: `code-checks`
- type: feat
- dependencies: [interface-method]

#### Requirement

**Today:** `parameters` refuses a fourth parameter and an object type that is written inline. It accepts every third parameter, so this passes:

```ts
export const join = (first: string, second: string, last: string) =>
	first + second + last;
```

`names` reads `params` as a plural word. So it refuses the parameter `params`, the type `UpsertParams` and the name `upsertParamsSchema`. Section 2 of `AGENTS.md` has the stricter rows of `parameters` and of `names`, and nothing checks them.

**Build:** `parameters` also refuses, in every code file and in every kind of function that it judges today, also in a function type and in a method of an interface:

- a third parameter that is not named `params`.
- a parameter `params` that is not the last parameter.
- a parameter `params` whose type is not written as one name that ends with `Params`. `params: UpsertParams` and `params: AgentParams<Item>` are accepted. `params` without a type, `params: string`, `params: Option`, `params: UpsertParams[]` and `params: Partial<UpsertParams>` are refused.
- A function that is passed directly to a call is not judged, as today.
- A `this` parameter of TypeScript is not counted.
- Each new refusal has its own message, `parameters: <reason>`.

`names` accepts the word `params`, wherever it stands in a name. Every other plural word stays refused, also next to it: `itemsParams` is refused for `items`.

**Repair in this story,** without changing behavior:

- Seven functions have a third parameter with another name: `pi`, `grade`, `evaluate`, `tryEvaluate` and `attempt` in `.agents/eval/run.ts`, `run` in `.agents/skills/planning-review/scripts/start.ts`, and `epic` in `.agents/skills/planning-story/eval/cases.ts`. `node --run check:static` shows whether another function needs the same.
- Four tests have an example that the new rule refuses. Repair each example, so that the test still shows what its title says. `node --run check` shows whether another test needs the same: in `e2e/parameters.test.ts`, "accepts three parameters with a named type, and more in a function passed to a call" and "edge: refuses a fourth parameter in every kind of function and in a function type"; in `e2e/callbacks.test.ts`, "accepts a function that is passed to a call, and a parameter of data"; in `e2e/callbacks-typeof.test.ts`, "accepts an imported value below keyof, in an index, in z.infer and in a derived type".

Do not run the evaluations or a review: they cost money. Do not change a `.jsonl` file.

**Not in this story:** what the first two parameters are, the name before `Params`, and whether the type is an `interface` or a `type`. None of them is judged.

**You may decide:** the text of the messages, and how each of the seven functions is repaired: with `params` and its type, or with fewer parameters. List such decisions in your last message.

#### Criterion

- **params**: A third parameter with another name is refused in a declaration, an arrow function, a method, a constructor, a function type and a method of an interface. `params` before another parameter is refused. `params` is refused without a type, with `string`, with a name that does not end with `Params`, with a list and with `Partial`. Accepted are `params: UpsertParams` as the third and last parameter, as the second and as the only one, a type with type arguments, and any third parameter of a function that is passed to a call. → `node --test e2e/parameters-params.test.ts`
- **names**: `params`, `UpsertParams` and `upsertParamsSchema` are accepted, and `itemsParams` is refused. → `node --test e2e/names-params.test.ts`

### config-gaps

- title: refuse a file that turns the code rules off
- goal: `code-checks`
- type: fix
- dependencies: [params-parameter]

#### Requirement

**Today:** `biome.json` at the root registers every code check of our own, and `node --run check:static` starts `biome ci --error-on-warnings .`. A file `src/read.ts` that has an `else`, a `readFileSync` and a parameter that nothing validates is refused by four rules. Each of these files makes it pass, and no check sees them:

| File | Why Biome obeys it |
|---|---|
| `src/biome.json` with `"root": false` and `"linter": { "enabled": false }` | Biome 2.6.10 reads a config in a folder below the root. It reads four names in this way: `biome.json`, `biome.jsonc`, `.biome.json` and `.biome.jsonc`. |
| `.ignore` at the root or `src/.ignore`, with the line `read.ts` | `biome.json` sets `useIgnoreFile`, and Biome also obeys a file named `.ignore`. git does not read that file, so `src/read.ts` is committed as usual. |
| `src/.gitignore` with the line `read.ts`, or the line `src/read.ts` in `.gitignore` at the root, while git tracks `src/read.ts` | git keeps a file that it tracks, and Biome skips it |

Without `"root": false`, Biome refuses a second config itself. A link with one of the four names changes nothing: Biome does not read it. `checks/suppressions.ts` reads the lines of `codeFileList` of `checks/file-list.ts`, so it sees none of these files. `fileList` of the same module has every file that git does not ignore. `git ls-files -ci --exclude-per-directory=.gitignore` prints each file that git tracks and a `.gitignore` of the repository names. It reads no ignore file of the machine, so it gives the same list everywhere. It prints nothing in the repository of today, which has one config of Biome, `biome.json` at the root, and no file named `.ignore`. Section 2 of `AGENTS.md` has the new rules in the row `suppressions`, and nothing checks them.

**Build:** `suppressions` also refuses these three, each with the file and the rule, as its other refusals have them. It still ends with 1 when it refuses something.

1. **A second config of Biome.** A file of `fileList` whose name is `biome.json`, `biome.jsonc`, `.biome.json` or `.biome.jsonc`, in every folder. The only exception is `biome.json` at the root.
2. **A file named `.ignore`,** in every folder, also at the root.
3. **A file that git tracks and an ignore file names:** each file that `git ls-files -ci --exclude-per-directory=.gitignore` prints.

**Tests:** both use `runStaticCheck` of `e2e/support/repository.ts`, which copies `biome.json`, `tsconfig.json` and `checks/` into a temporary repository and adds nothing to its index. The test of point 3 must add its file to the index.

**Not in this story:** a change of `biome.json` at the root, of `tsconfig.json` or of a file in `checks/`, which the review of a pull request sees. A file that git ignores and does not track: it is in no commit.

**You may decide:** the text of each message, and how a test adds a file to the index. List such decisions in your last message.

#### Criterion

- **config**: A file that has an `else` passes no longer when a second config of Biome next to it turns the linter off: each of the four names is refused, in `src/` and in a folder below it, and the refusal names the file. A repository whose only config is `biome.json` at the root is accepted, also with a file `docs/biome.md` and a file `src/biome.ts`. → `node --test e2e/suppressions-config.test.ts`
- **ignore**: A file named `.ignore` is refused at the root and in `src/`. A tracked file is refused when a `.gitignore` in its folder names it, and when the `.gitignore` at the root names it, and the refusal names the tracked file. A `.gitignore` that names only files that git does not track is accepted, and so is a file `src/ignore.ts`. → `node --test e2e/suppressions-ignore.test.ts`

### module-types

- title: check the types of .mts and .cts files
- goal: `code-checks`
- type: fix
- dependencies: [config-gaps]

#### Requirement

**Today:** `tsconfig.json` has `"include": ["**/*.ts", ".agents/**/*.ts"]`. `checks/file-list.ts` also counts `.mts` and `.cts` as code files, and Node runs both. So `export const count: number = "one";` is refused in `src/count.ts` and passes in `src/count.mts`, and a `.cts` file with the same error passes too. No file of the repository ends with `.mts` or `.cts`. Section 2 of `AGENTS.md` names the three endings in the row `types`.

**Build:** `include` of `tsconfig.json` becomes `["**/*.ts", "**/*.mts", "**/*.cts", ".agents/**/*.ts", ".agents/**/*.mts", ".agents/**/*.cts"]`. With it, `tsc` passes on the repository of today. `format` wants the list on several lines.

**Tests:** the test uses `runStaticCheck` of `e2e/support/repository.ts`, as `e2e/types.test.ts` does. A correct `.cts` file has no `export`: `const count: number = 1;` and `module.exports = { count };`.

**Not in this story:** a `.js`, `.mjs` or `.cjs` file. The owner decided that nothing checks their types.

**You may decide:** nothing. Your last message says so.

#### Criterion

- **module-types**: A type error in a `.mts` file and one in a `.cts` file are each refused, in `src/` and below `.agents/`, and the output names the file. Correct `.mts` and `.cts` files are accepted. → `node --test e2e/types-module.test.ts`

### home-path-escape

- title: refuse a home path that follows an escaped line end
- goal: `code-checks`
- type: fix
- dependencies: [module-types]

#### Requirement

**Today:** `checks/home-path.ts` reads every file of `fileList` line by line, with one regular expression. The expression refuses a home path only when the character before its first slash is not a letter, a digit, `_`, `.`, `~` or `-`. That keeps `https://example.com/home/page` and `src/home/list.ts` accepted. A JSON string writes a line end as the two characters `\n`, so the letter `n` stands before the slash. A line of a `.jsonl` file with the text `cwd:`, then `\n`, then a home path with a user name passes the check. The same holds after `\t` and `\r`. The results of the skill evaluations are `.jsonl` files, and a model can put such a path into an answer. No file of the repository has such a place today.

**Build:** `home-path` also refuses a home path whose first slash follows the two characters `\n`, `\r` or `\t`: a backslash and that letter. Everything that it refuses or accepts today stays. The refusal has the form of today: the file, the line and the rule, and never the user name.

**Tests:** `home-path` reads the test file too. So a test builds each path from its parts, as `e2e/home-path.test.ts` does.

**Not in this story:** a path that follows a letter for another reason, such as an option `-I` with the path right behind it.

**You may decide:** how the expression is written, and its comment `// allow-regex:`. List such decisions in your last message.

#### Criterion

- **escaped**: A line of a `.jsonl` file that has a home path with a user name right after an escaped `\n`, one after `\t` and one after `\r` are each refused, and the output names each line and not the user name. `https://example.com/home/page` and `src/home/list.ts` are accepted. → `node --test e2e/home-path-escape.test.ts`

### spawn-limit

- title: refuse a test that starts a program without a limit
- goal: `test-checks`
- type: fix
- dependencies: [home-path-escape]

#### Requirement

**Today:** `node --run test` gives every test 60 seconds, with `--test-timeout=60000`. Node cannot stop a test that waits in `spawnSync`, `execFileSync` or `execSync`: the process is blocked, so the timer does not fire. With `--test-timeout=100`, a test that calls `spawnSync` for a program of 400 ms passes. So a command that never ends hangs the whole run. `e2e/` has 18 such calls in 13 files, and none has a `timeout`:

| Files | Calls |
|---|---|
| In `e2e/support/`: `bind.ts`, `command.ts`, `commit.ts`, `home.ts`, `pull-request-body.ts` | 1 each |
| In `e2e/support/`: `hook.ts`, `remote.ts`, `repository.ts`, `skill-script.ts` | 2 each |
| In `e2e/`: `home-path.test.ts` | 2 |
| In `e2e/`: `reference.test.ts`, `task-branch.test.ts`, `task-files.test.ts` | 1 each |

`e2e/hook-worktree.test.ts` has two more such calls inside a text, which it writes into another repository as a program. They are no calls of the test file, and they stay as they are.

With a `timeout`, `spawnSync` sends `SIGTERM` to the program when the time is over, and returns `status: null` with the error `ETIMEDOUT`, also when a program that it started still holds the output. `execFileSync` throws that error. A program that ignores `SIGTERM` is not stopped.

`test-clock` in `checks/test-clock.ts` refuses a timer, a sleep and the `timeout` of a single test. `biome.json` gives it every test file and every file of `e2e/`. Its happy case in `e2e/test-clock.test.ts` accepts `spawnSync("node", [], { timeout: 1000 })`. `checks/module-reference.ts` reads every form in which a file reaches a module, and `blocking` and `boundaries` use it for `src/`. No test file and no file of `e2e/` reaches `node:child_process` in another way than a named import. Section 2 of `AGENTS.md` has the new rule in the row `test-clock`, and nothing checks it.

**Build:**

1. **The rule.** In a test file and in a file of `e2e/`, `test-clock` refuses:
   - a reference to the module `node:child_process` that is no named import: a namespace, a default import, `require`, `process.getBuiltinModule`, `import()` and a re-export. The name with the prefix `node:` and the name without it are the same module. A named import stays, also of a type and of `spawn`.
   - a use of `spawnSync`, `execFileSync` or `execSync`, also under another name of its import, that is no direct call: the name as a value, as an argument, or with `.call`.
   - a direct call of one of the three when no argument of the call is an object that is written in the call and has the key `timeout`. An object with a spread and the key is accepted, such as `{ ...options, timeout: childLimit }`. Options that are given as a name are refused, because the check cannot read them.

   So the check follows nothing: it forbids every form in which it could not see the call. The 18 calls of today have the form that stays.
2. **The limit.** A new file `e2e/support/limit.ts` exports `childLimit`, the number `50_000`: 50 seconds, below the 60 seconds of a test.
3. **This story repairs** every call that the rule refuses: the 18 of the table, and each one that a story before this one added, such as in `e2e/home-path-escape.test.ts`. Each one gets `timeout: childLimit` in an object of its call. Nothing else of these files changes.

**Tests:** the test waits for nothing. It gives examples to `runStaticCheck`, as `e2e/test-clock.test.ts` does.

**Not in this story:** `spawn`, `exec`, `execFile` and `fork`, which do not block, so the limit of the test script stops their test. A `timeout` with the value 0 or with a computed value: a static check reads what is written. A program that the stopped program started, and that lives on. A program that ignores `SIGTERM`: no call gets a `killSignal`. A call outside a test file and outside `e2e/`.

**You may decide:** the text of the message. List such decisions in your last message.

#### Criterion

- **spawn**: Each of the three names is refused without a `timeout`: with no options, with an object that lacks the key, and with options that are given as a name. It is refused in a test file and in a file of `e2e/support/`, also under another name of its import. Each of the three is accepted with the key in an object of the call, also next to a spread, and a call of `spawn` and an import of a type are accepted. → `node --test e2e/test-clock-spawn.test.ts`
- **form**: In a file of `e2e/`, each of these is refused, with `node:child_process` and with `child_process`: a namespace, a default import, `require`, `process.getBuiltinModule`, `import()` and a re-export. A use of one of the three names as a value, as an argument and with `.call` is refused. `childLimit` of `e2e/support/limit.ts` is 50,000. → `node --test e2e/test-clock-form.test.ts`
