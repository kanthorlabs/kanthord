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
| CI runs the static checks and the tests in 4 shards for every pull request, and a merge needs its job `check` | A squash merge on GitHub starts no hook | `ci`, and the settings below |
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
| Outside `src/`, `node:child_process` is imported only in `checks/process/`, `e2e/support/process/`, `.agents/eval/` and the `scripts/` folder of a skill. `node:fs` is imported only in `checks/`, `e2e/support/`, `.agents/eval/` and the `scripts/` folder of a skill. A file of `src/` imports no file outside `src/`: this rule stays a rule about `src/`. | A test must start the command and a check must read a file, so the folders of `src/` cannot be the only ones. A test file goes through `e2e/support/`, as the program goes through its five places. | Section 7 of `AGENTS.md`, `folder-checks`, `folder-tests` and `blocking-command` |
| Every program of a test is started by `runProgram` of `e2e/support/process/run.ts`. It starts the program as the leader of a process group with a limit of 50 seconds, and stops the group when the program ends. | Without blocking, a `timeout` alone does not end the wait: Node stops only the program that it started, and `close` waits for every process that holds the output. With a child that holds the output for 7 seconds and a limit of 500 ms, `spawn` returned after 6 to 8 seconds, and with the group after 511 ms. One helper is one place to get this right, and the table of section 7 lets no other file of `e2e/` start a program. | Section 7 of `AGENTS.md`, `spawn-async` and `blocking-command` |
| In a test and in `e2e/`, `test-clock` refuses a call of `spawn`, `execFile`, `exec`, `fork`, `spawnSync`, `execFileSync` or `execSync` without a `timeout`. It follows no name: a use of one of them that is no direct call, and a reference to `node:child_process` that is no named import, are refused too. Each call gets 50 seconds. | The limit of the test script cannot stop a process that is blocked. It also does not end a test file while a program that the test started still runs: with a limit of 1 second and a program that never ends, the test was reported as failed and the run had not ended after 30 seconds. With a `timeout`, Node stops the program that the test started, and not a child of it: `runProgram` stops those. Forbidding a form is smaller than following it. | Section 2 of `AGENTS.md`, `spawn-limit` and `spawn-async` |
| An imported name gets another name only in its import, as in `import { X as Y }`. It is never the whole value of a variable or of an assignment. It is not exported, and no file exports from another module, also not a type. | A check that reads a name does not see it under another one. An export from another module passes an import on to a folder that may not import it: `export { readFile } from "node:fs/promises"` in `src/store/` passed every check, together with a file of `src/git/` that imported `readFile` from it. | Section 2 of `AGENTS.md`, `import-alias` |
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
| In `src/`, `boundaries` also limits `node:fs` to `src/store/` and `src/config/` | A program cannot tell a record from another file |
| `boundaries` judges the table of section 7 by the `includes` of `biome.json`: one plugin for each row, which gets every file except the folders of the row | Biome gives a plugin only the full path of a file, and a plugin cannot find the root of the repository. The `includes` are paths from the root, so a repository below a folder named `src` is judged like every other. |
| `names` is the rule of `kanthord-2026-12`: which names it reads, how it splits them, and which words are plural | It ran there from the first day. It does not read a key of a plain object, so the keys of the evaluation cases stay. The method `interface` left its list of schemas, because `zod` 4.6.7 has no such method. |
| `names` allows `bindings`, `dependencies`, `labels`, `limits` and `results`, and not the words that `kanthord-2026-12` allowed | They are words of our record fields, such as `key_results` |
| The hook refuses a commit while a tracked file has unstaged changes | The commit would differ from what was checked |
| Hooks and tests remove the `GIT_` variables | In an earlier version a test that a hook started changed the real repository |
| All tests share one limit of 60 seconds, and a `timeout` of a single test is refused | No test raises its own limit. This limit does not stop a program that a test started: `spawn-limit` and `spawn-async` give each such call its own. |
| Node splits the tests into the shards by their number. A shard that runs over 5 minutes fails. | All tests took seconds when this was decided. In 39 runs of CI, the slowest shard took 283 seconds at the 90th percentile. `compile-cache`, `home-copy` and `sample-ignore` make the tests faster. After the first two, the split by number gives the four shards 129, 125, 117 and 141 seconds of the tests one after another. The slowest is 10% over the mean, and about 12% after `sample-ignore`, so no other split is built. |
| The shard reaches Node through `NODE_OPTIONS` | Node ignores `--test-shard` after the pattern, so `node --run test -- --test-shard=1/2` runs every test |
| The setup of the project is `pnpm install --frozen-lockfile` | It passes on the code of today |
| The sandbox of the runner lets pnpm write its lock in `/private/tmp` | Without it the install fails there. With it, the install and both tools ran in the sandbox. |
| The hash of the cases of an evaluation covers the cases and not the file | Formatting must not change it |
| `runAtHome` and `startAtHome` give the `kanthord` command the compile cache folder `kanthord-compile-cache` in the temporary directory of the system. Nothing removes it. | The tests start the command about 2,600 times, and each start compiled the same files again. With the folder, all tests took 197 seconds and not 237. After one run the folder has 9 MB, and it does not grow with the next run. |
| A test gets a copy of a home that its test file built once with the real commands | The tests built the same two homes 288 times, which was 218 of the 584 seconds of all tests. The commands that build a home have their own tests. |
| The sample repository of a rule test ignores each copied file of `checks/` that the test does not give, with `.git/info/exclude` | Every run of `check:static` in a sample repository read the 42 copied files again, which was about 320 of its 600 ms. Tried: all tests took 147 seconds and not 207. The real `checks/` is checked by the job `static` and by the hook. |

## Not verified by a task

- Whether a test proves its task. The owner and the assistant read the tests in each pull request.
- An unexpected failure and a closed pipe of the command. No command can cause them yet.
- The workflow. It runs only on GitHub: the pull request of `ci` proves it.
- The two repaired evaluation scripts. Running them costs money, so the assistant compares the change by reading it.
- A commit with `--no-verify`. CI still checks its pull request.
- The time of the tests. The assistant measures it after `compile-cache`, after `home-copy` and after `sample-ignore`, and reports it.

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

### ignore-link

- title: refuse a link named .gitignore
- goal: `code-checks`
- type: fix
- dependencies: [spawn-limit]

#### Requirement

**Today:** `biome.json` sets `useIgnoreFile`, so Biome skips each file that a `.gitignore` names. `checks/suppressions.ts` refuses each file that `git ls-files -ci --exclude-per-directory=.gitignore` prints: a file that git tracks and a `.gitignore` names. git does not follow a `.gitignore` that is a link, and Biome 2.6.10 follows one at the root. So this repository passes `node --run check:static`: `src/read.ts` has an `else` and is tracked, `.gitignore` at the root is a link to `lib/list`, and `lib/list` has the line `src/read.ts`. Without the link, `branches` refuses the file. Biome does not follow a link `src/.gitignore`. `checks/file-list.ts` exports `linkList`, every link that git does not ignore, and `suppressions` refuses a link named `.ignore` with it. `runStaticCheck` of `e2e/support/repository.ts` takes `targetByLink` and `trackedList` in its second parameter. The repository has no link. Section 2 of `AGENTS.md` has the rule in the row `suppressions`, and nothing checks it.

**Build:** `suppressions` also refuses each link of `linkList` whose name is `.gitignore`, in every folder, also when git tracks the link and when its target does not exist. The refusal has the form of its others: the file and the rule. It still ends with 1 when it refuses something.

**Not in this story:** a `.gitignore` that is a file. A link with another name, also one that points to a `.gitignore`. An ignore file of the machine, such as `.git/info/exclude`, which is in no commit.

**You may decide:** the text of the message. List such decisions in your last message.

#### Criterion

- **link**: A tracked file with an `else` passes no longer when `.gitignore` at the root is a link to a file that names it: the link is refused, and the refusal names the link. A link named `.gitignore` in `src/` is refused too. A `.gitignore` that is a file, and a link with another name that points to it, are accepted. → `node --test e2e/suppressions-link.test.ts`

### import-alias

- title: refuse an imported name under another name or in an export
- goal: `code-checks`
- type: feat
- dependencies: [ignore-link]

#### Requirement

**Today:** a check that reads a name does not see it under another one. `test-clock` refuses `const run = spawnSync` only for three names of `node:child_process`, and `regex` refuses another name for `RegExp`. For every other import, a line such as `const run = execFile` passes each check, in every folder. Section 2 of `AGENTS.md` has the rule in the row `imports`, and nothing checks it. `biome.json` registers each check of our own as a plugin with its `includes`. A file can also pass an import on. `export { readFile } from "node:fs/promises";` in a file of `src/store/` passes every check, and so does a file of another folder that imports `readFile` from it, although section 7 allows `node:fs` only in two folders. `findDeclaration` of `checks/syntax.ts` gives the declaration of a name, and `checks/test-clock.ts` uses it to find an import.

No file breaks the first part of the new rule today. Three files break the second part, each with the type `Case` of `.agents/eval/case.ts`: `.agents/skills/planning-epic/eval/case.ts`, which only exports it from there, and the `cases.ts` of `planning-epic` and of `planning-story`, which export it again.

**Build:** a new check `imports`: a plugin `checks/imports.ts`, which `biome.json` gives every file except `.agents/skills/kanthord/scripts/**`, as it does for `branches`. It refuses a name that an `import` declares, as a named, a default or a namespace import, where that name alone is one of these:

- the value of a variable whose left side is one name: `const run = spawnSync`, `export const limit = childLimit`, `let load = path`
- the right side of an assignment to one name: `run = spawnSync`

The name can stand in parentheses, behind `as` or `satisfies`, and before `!`.

It also refuses, for a value and for a type:

- a name that an `import` declares, in an export: `export { join }`, `export { join as other }`, `export type { Case }` and `export default join`
- an export from another module: `export { join } from "node:path"`, `export * from "node:path"` and `export * as path from "node:path"`

Each message starts with `imports: `.

It accepts every other use: `import { X as Y }`, a call, a member such as `path.join`, a destructuring such as `const { join } = path`, the name in an array or in an object, the name as an argument, another name for a value that no import declares, and an export of such a value.

Repair the three files of the evaluations: `.agents/skills/planning-epic/eval/case.ts` goes, and each file imports the type from `.agents/eval/case.ts`. No case changes.

14 tests failed when the new rule was tried, in these files:

| File | Tests |
|---|---|
| `e2e/blocking.test.ts`, `e2e/boundaries-source.test.ts` | 3 each |
| `e2e/boundaries.test.ts`, `e2e/callbacks-typeof.test.ts`, `e2e/escapes-name.test.ts`, `e2e/names.test.ts`, `e2e/test-clock.test.ts`, `e2e/test-fake.test.ts`, `e2e/test-order-import.test.ts`, `e2e/test-order-outside.test.ts` | 1 each |

Most of them use `export * from` as one of the forms that their own check must read. Repair each test so that it still shows what its title says: a sample that must be accepted gets a form that `imports` accepts, and a test whose sample must be refused by its own check reads only the refusals of that check. `node --run check` shows each of them.

**Not in this story:** the default value of a parameter, which `callbacks` judges. A destructuring. A function that calls an imported one and is exported.

**You may decide:** the text of the messages. List such decisions in your last message.

#### Criterion

- **alias**: In `src/`, in `checks/` and in `e2e/`, a named, a default and a namespace import are each refused as the whole value of a variable and as the right side of an assignment, also in parentheses and behind `as`, and the refusal names the line. `import { X as Y }`, a call, a member, a destructuring, the name in an array and as an argument, and another name for a local value are accepted. → `node --test e2e/imports-alias.test.ts`
- **export**: In `src/`, in `checks/` and in `e2e/support/`, each of these is refused: `export { join }`, `export { join as other }`, `export default join` and `export type { Case }` for an imported name, and `export { join } from`, `export * from`, `export * as path from` and `export type { Stats } from`. An export of a value that the file declares is accepted. → `node --test e2e/imports-export.test.ts`

### spawn-async

- title: start each program of a test through one helper with a limit
- goal: `test-checks`
- type: fix
- dependencies: [import-alias]

#### Requirement

**Today:** in a test file and in `e2e/`, `checks/test-clock.ts` refuses a call of `spawnSync`, `execFileSync` or `execSync` without the key `timeout` in an object of the call, a use of one of them that is no direct call, and a reference to `node:child_process` that is no named import. It does not read `spawn`, `execFile`, `exec` and `fork`. Two calls start a program without a limit: `spawn` in `startAtHome` of `e2e/support/home.ts`, and `spawn` in `startCreate` of `e2e/repository-name.test.ts`. `e2e/support/limit.ts` exports `childLimit`, 50,000 milliseconds. Later stories let `blocking` read the tests, so every helper will start its program with `spawn`.

Measured with Node 26 on macOS:

| Case | Result |
|---|---|
| A test awaits the `close` event of a program that never ends, with `--test-timeout=1000` | The test is reported as failed after 1 second. The run has not ended after 30 seconds. |
| The same with `timeout: 500` in the options of `spawn` | The run ends |
| The program is `node --run`, whose script starts a child that holds the output for 7 seconds. Limit 500 ms. | `spawnSync` returns after 505 ms. `spawn` with a wait for `close` returns after 6 to 8 seconds: Node stops only the program that it started, and `close` waits for every process that holds the output. |
| The same with `detached: true`, and `process.kill(-child.pid, "SIGKILL")` on the `exit` event | `close` comes after 511 ms |
| A program that ends with 0 and leaves such a child, stopped in the same way | `close` comes after 84 ms, and the child runs no longer |
| A program that writes 300,000 characters and ends with 3, stopped in the same way | The whole output and the status 3 |

Most helpers start a program with children: `runStaticCheck` starts `node --run check:static`, which starts `checks/run.ts`, which starts `tsc` and Biome. `src/git/reach.ts` stops a process group in the same way. Section 2 of `AGENTS.md` has the rule in the row `test-clock`, and section 7 names the folder `e2e/support/process/`, which does not exist.

**Build:**

1. **The rule.** `test-clock` treats `spawn`, `execFile`, `exec` and `fork` as it treats the three names of today. A direct call needs an object that is written in the call and has the key `timeout`. A use that is no direct call is refused: the name as a value, as an argument, such as `promisify(execFile)`, or with `.call`. Nothing else of the rule changes.
2. **The helper.** A new file `e2e/support/process/run.ts` exports one function:

   ```ts
   type ProgramParams = {
   	cwd?: string;
   	environment?: Record<string, string | undefined>;
   	input?: string;
   };

   type ProgramResult = {
   	status: number | null;
   	signal: string | null;
   	stdout: string;
   	stderr: string;
   };

   export const runProgram = async (
   	command: string,
   	argumentList: string[],
   	params: ProgramParams = {},
   ): Promise<ProgramResult>
   ```

   - It starts the program with `spawn`, with `detached: true`, `timeout: childLimit` and `killSignal: "SIGKILL"`.
   - `environment` is the whole environment of the program. Without it, the program gets the environment of the test.
   - It writes `input` to the input of the program and closes it. Without `input`, the program has no input.
   - On the `exit` event it stops the process group of the program with `SIGKILL`. Then it waits for `close` and returns.
   - It rejects when the program cannot be started.
   - It follows `AGENTS.md`, also the rows whose check does not read `e2e/` yet: it validates each parameter with `zod`, and it has no blocking call.
3. **The two calls.** `startAtHome` and `startCreate` start their program through `runProgram`. After it, `e2e/support/process/run.ts` has the only call of `spawn`, `execFile`, `exec` or `fork` in `e2e/`.

The happy cases of `e2e/test-clock-spawn.test.ts` and of `e2e/test-clock-form.test.ts` accept `spawn("node")` today. Repair them, so that each still shows what its title says. `node --run check` shows whether another test needs the same.

**Not in this story:** the helpers that call `spawnSync` or `execFileSync`. They change in the stories `blocking-static` and `blocking-command`. A process that leaves the process group of its program and holds the output. A `timeout` with the value 0 or with a computed value. A call outside a test file and outside `e2e/`.

**You may decide:** the text of the message, and whether the two types are exported. List such decisions in your last message.

#### Criterion

- **async**: Each of `spawn`, `execFile`, `exec` and `fork` is refused without a `timeout`: with no options, with an object that lacks the key, and with options that are given as a name. It is refused in a test file and in a file of `e2e/support/`, as a value, with `.call` and in `promisify(execFile)`. Each of the four is accepted with the key in an object of the call, also next to a spread. → `node --test e2e/test-clock-async.test.ts`
- **group**: `runProgram` returns the status, the stdout and the stderr of a program: for one that ends with 3 after 300,000 characters of output, and for one that prints its input and its environment. It returns for a program that ends with 0 while a child that it started holds the output and never ends. For a program that stops itself with `SIGTERM` next to such a child, it returns the signal. → `node --test e2e/process-run.test.ts`

### eval-import

- title: load the cases of an evaluation with a static import
- goal: `code-checks`
- type: refactor
- dependencies: [spawn-async]

#### Requirement

**Today:** `.agents/eval/run.ts` is the runner of every skill evaluation. Four skills have an `eval/` folder: `grilling`, `planning-epic`, `planning-review` and `planning-story`. Each has an `eval/run.ts` with the one line `import "../../../eval/run.ts";` and an `eval/cases.ts` that exports `caseList`. The runner finds the folder of the skill from `process.argv[1]`, takes the name of the skill from it, and loads the cases with `import(pathToFileURL(join(here, "cases.ts")).href)`. It is the only `import()` of the repository whose name is not a plain string. Section 7 of `AGENTS.md` says that a module is loaded with its name as a plain string. `boundaries` checks that only in `src/` today, and the next story lets it read every code file. `.agents/eval/case.ts` exports the type `CaseModule`, which only this `import()` uses.

The runner is a script with no exported function. Started with `--repeat 0`, it ends with 2 before it loads a case. Started from a skill folder without a `cases.ts`, it ends with 1 and `ERR_MODULE_NOT_FOUND`. The result of a run has `cases`, the first 12 characters of the SHA-256 of `JSON.stringify(caseList)`. Today these are `b6cfa523927f` for `grilling`, `5aaf65c62450` for `planning-epic`, `41b5b8a5f94c` for `planning-review` and `d785ade75ad2` for `planning-story`, and each equals `cases` in the last line of the `eval/primary.jsonl` of its skill.

**Build:** `.agents/eval/run.ts` imports the `caseList` of each of the four skills with a static import, each under its own name, and takes the list of the skill that started it from one object whose keys are the four skill names. `pathToFileURL`, the `import()` and the type `CaseModule` go. A start from a skill that the object does not have ends with 2, with a message on stderr that names the skill, before the runner creates a folder or a file. The four `eval/run.ts` files do not change, and no case changes: the four values of `cases` above stay. Compute the four values after the change, and give them in your last message.

**Tests:** the test starts the real runner as a program, through `runProgram` of `e2e/support/process/run.ts`. For the unknown skill, it makes a folder in a temporary place with a `SKILL.md` and an `eval/run.ts` that imports the runner by its full path. It runs no case, so no model is called.

**Not in this story:** any other change of the runner. No command runs a case, because a case costs money: the reviewer reads the change.

**You may decide:** the text of the message, and the names of the four imports. List such decisions in your last message.

#### Criterion

- **runner**: Each of the four runners, started with `--repeat 0`, ends with 2. A runner that is started from a skill folder that it has no cases for ends with 2 and names the skill on stderr. → `node --test e2e/eval-runner.test.ts`

### loader-reach

- title: refuse a hidden loader in every code file
- goal: `code-checks`
- type: fix
- dependencies: [eval-import]

#### Requirement

**Today:** `biome.json` gives `checks/boundaries.ts` only `src/**`. Biome gives a plugin the full path of a file, and the check takes the path from the last `/src/` of it. There it refuses: a module name that is no plain string, `node:module`, the names `require` and `getBuiltinModule` where they are not the function of a call, also as a string, a template and a type, the name `Function` outside a type, an import that leaves `src/`, and an import of the table of section 7 outside its folders. Outside `src/` none of this holds. In `e2e/support/run.ts`, these lines pass every check:

```ts
const load = process.getBuiltinModule;
const child = load("node:child_process");

export const run = () => child.spawnSync("node");
```

Section 7 of `AGENTS.md` now states the loader rules for every code file, and says that `require` and `getBuiltinModule` are written nowhere. Nothing checks it outside `src/`. After `eval-import`, every `import()` of the repository has a plain string. These places break the new reach today: `checks/boundaries.ts` and `checks/module-reference.ts` write the two names 7 times, on 5 lines, as strings and in a type, and `e2e/blocking.test.ts` imports `builtinModules` from `node:module`.

**Build:** `boundaries` becomes two plugin files. `biome.json` gives the first one every file except `.agents/skills/kanthord/scripts/**`, and the second one only `src/**`. So no file outside `src/` is judged by its path. Biome gives a plugin only the full path of a file, and a plugin cannot find the root of the repository: when the repository lies below a folder named `src`, the path of `checks/ci.ts` has a `/src/` too.

The first plugin refuses, in every file that it reads:

1. A module name that is no plain string, as today in `src/`.
2. `node:module`, with and without `node:`, in every form that it reads. One exception: in a file whose name ends with `.test.ts`, a named import that names only `builtinModules`.
3. The names `require` and `getBuiltinModule`, in every form that it reads today, and now also as the function of a call: `require("x")`, `process.getBuiltinModule("x")` and `module.require("x")` are refused, in `src/` too.
4. The name `Function` outside a type, as today in `src/`.

The second plugin refuses, as today: an import that leaves `src/`, and an import of the table outside its folders.

The two check files must not break the rule themselves. They take the two names from one place, which builds each name from parts, as `checks/suppressions.ts` builds the texts that it looks for. The form `"require"` of `ModuleReference` gets another name. `blocking`, `test-clock`, `test-fake` and `test-order` still read a call of the two loaders as today.

18 tests failed with the new rule when it was tried before the stories of this plan, in the files of the table. Repair each one so that it shows what the rule does now. A sample that was accepted because it was a direct call, or because it was outside `src/`, is refused now. A test whose title no longer holds gets a title that does.

| File | Tests |
|---|---|
| `e2e/boundaries.test.ts` | 5 |
| `e2e/boundaries-loader.test.ts` | 3 |
| `e2e/boundaries-require.test.ts` | 3 |
| `e2e/blocking.test.ts` | 2 |
| `e2e/boundaries-string.test.ts` | 2 |
| `e2e/boundaries-source.test.ts`, `e2e/regex-alias.test.ts`, `e2e/test-order-import.test.ts` | 1 each |

`node --run check` shows each of them.

One more test is wrong and does not fail: "accepts Function in a type in src/, and every use in checks/" of `e2e/boundaries-function.test.ts`. It writes its samples to `checks/member.ts` and `checks/reference.ts`, which are files of the checks. Biome then loads no plugin, so the test sees no refusal. Give its samples names that no file of `checks/` has, and repair it like the others: every use in `checks/` is refused now.

**Not in this story:** the folders of the table outside `src/`, which the next stories add. Removing the call forms from `checks/module-reference.ts`. A name that is built while the program runs and is never written as one string.

**You may decide:** the text of the messages, the name of the second plugin file, and how the plugins share code. List such decisions in your last message.

#### Criterion

- **reach**: In `checks/`, in `e2e/` and in `.agents/`, each of these is refused: `const load = process.getBuiltinModule`, each of the two names as a string and as a type, `node:module` in every form, `Function` as a reference, and an `import()` whose name is not a plain string. An import of `node:path` and a relative import are accepted there. → `node --test e2e/boundaries-reach.test.ts`
- **call**: In `src/` and in `checks/`, `require("node:path")`, `process.getBuiltinModule("node:path")` and `module.require("node:path")` are each refused. → `node --test e2e/boundaries-call.test.ts`
- **list**: A test file whose import of `node:module` names only `builtinModules` is accepted. The same import in a file that is no test file, and an import that also names `createRequire`, are refused. → `node --test e2e/boundaries-list.test.ts`
- **place**: In a repository that lies below a folder named `src`, `const load = process.getBuiltinModule` in `checks/` is refused, an import of `node:fs` in `checks/` is accepted, and an import of `node:fs` in `src/git/` is refused. → `node --test e2e/boundaries-place.test.ts`

### folder-checks

- title: limit the files and the programs of the checks and the scripts
- goal: `code-checks`
- type: feat
- dependencies: [loader-reach]

#### Requirement

**Today:** `boundaries` reads every code file. A second plugin, which `biome.json` gives only `src/**`, judges the table of section 7 by the path of the file. The table now names folders outside `src/` too, and nothing checks them. A plugin cannot find the root of the repository, and the `includes` of `biome.json` are paths from the root. Tried: one plugin for each row of the table, with the folders of the row as `includes`, gave the same 51 refusals in a repository below a folder named `src` as in another place. Outside `src/` and `e2e/`, these files import `node:child_process`:

| File | Starts |
|---|---|
| `checks/run.ts` | Each static check. `package.json` starts it as `node checks/run.ts`. |
| `checks/file-list.ts` | `git ls-files`. Five checks import it. |
| `checks/reference.ts` | `kanthord --help` |
| `checks/suppressions.ts` | `git ls-files -ci` |
| `.agents/eval/run.ts`, and 2 files in the `scripts/` folder of a skill | pi and git |

`checks/reference.ts` names `node checks/reference.ts --write` in the text that it renders and in its refusal. `docs/reference/command.md` has that text. `e2e/reference.test.ts` copies `checks/reference.ts`, starts it and asserts that command. `node:fs` is imported by 10 files of `checks/`, by `.agents/eval/run.ts` and by 3 files in the `scripts/` folder of a skill. No file outside `src/` imports pi. Many tests write a sample into `lib/` or into `checks/`.

**Build:**

1. **A folder for the checks that start a program.** Move `checks/run.ts`, `checks/file-list.ts` and `checks/reference.ts` to `checks/process/`. The `git ls-files -ci` call of `checks/suppressions.ts` moves into `file-list.ts`, which exports its result as `hiddenList`. After it, no file of `checks/` outside `checks/process/` imports `node:child_process`. Correct every path: `package.json`, the imports, `e2e/reference.test.ts`, and the command that `reference.ts` names, which becomes `node checks/process/reference.ts --write`. Then render `docs/reference/command.md` again with that command.
2. **The table by `includes`.** Each row of the table becomes its own plugin file, which refuses every reference to the modules of its row. `biome.json` gives it every file except the folders of the row, `.agents/skills/kanthord/scripts/**` and `e2e/**`:
   - `node:child_process`: except `src/git/**`, `src/platform/**`, `src/sandbox/**`, `checks/process/**`, `.agents/eval/**` and `.agents/skills/*/scripts/**`
   - `node:fs` and `node:fs/promises`: except `src/store/**`, `src/config/**`, `checks/**`, `.agents/eval/**` and `.agents/skills/*/scripts/**`
   - a package of pi: except `src/harness/**`

   No plugin reads the path of a file for the table any more. A file in another folder, such as `lib/count.ts`, and a file at the root are refused for each of the three. A file of `src/` is judged as today, and a file of `e2e/` is not judged.
3. **Tests.** A test with a sample that the new rule refuses is repaired, so that it still shows what its title says. `node --run check` shows each of them. Known today: samples of `e2e/boundaries.test.ts` and `e2e/regex-alias.test.ts`.

**Not in this story:** `e2e/`, which the story `folder-tests` adds. An import that leaves its folder: that rule stays a rule of `src/`.

**You may decide:** the text of the messages, and the names of the plugin files. List such decisions in your last message.

#### Criterion

- **process**: An import of `node:child_process` is accepted in `checks/process/`, in `.agents/eval/` and in the `scripts/` folder of a skill. It is refused in `checks/`, in `src/store/`, in the `eval/` folder of a skill, in `lib/` and in a file at the root. → `node --test e2e/boundaries-process.test.ts`
- **file**: An import of `node:fs` and one of `node:fs/promises` are accepted in `checks/`, in `.agents/eval/` and in the `scripts/` folder of a skill, and refused in `src/git/`, in `lib/` and in the `eval/` folder of a skill. An import of a package of pi is refused in `checks/` and accepted in `src/harness/`. → `node --test e2e/boundaries-file.test.ts`

### folder-tests

- title: let only e2e/support read a file and start a program
- goal: `test-checks`
- type: feat
- dependencies: [folder-checks]

#### Requirement

**Today:** one plugin for each row of the table of section 7 refuses its modules, and `biome.json` gives each of them every file except the folders of the row and `e2e/**`. Section 7 of `AGENTS.md` says that a test file of `e2e/` reads no file and starts no program itself: it goes through `e2e/support/`. Nothing checks it. 41 test files of `e2e/` import one of the modules. 40 import `node:fs`, mostly for `writeFileSync`, `rmSync`, `readFileSync`, `readdirSync`, `mkdirSync`, `existsSync`, `chmodSync` and `mkdtempDisposableSync`. 7 imported `node:child_process` before `spawn-async`: `commit-refused` for a type, and `home-path`, `home-path-escape`, `reference`, `repository-name`, `task-branch` and `task-files` for a call. `runProgram` of `e2e/support/process/run.ts` starts a program without blocking and returns its status and output. `e2e/support/` has helpers for some of this, such as `writeText` and `createHome` of `home.ts` and `listFile` of `remote.ts`. The unit tests of `src/store/` import `node:fs/promises`, and `src/store/` is their folder in the table.

**Build:**

1. In `biome.json`, the plugins of the rows `node:child_process` and `node:fs` get `e2e/support/**` as an exception in place of `e2e/**`, and the plugin of pi loses its exception `e2e/**`. So these modules are refused in every file of `e2e/` outside `e2e/support/`, also for `import type`.
2. Each of the 41 test files goes through a helper of `e2e/support/`: an existing one where it does the job, a new one otherwise. What each test does and asserts stays.
3. A new helper follows `AGENTS.md`, also the rows whose check does not read `e2e/` yet. It is asynchronous and imports from `node:fs/promises`. It starts a program only through `runProgram`. It validates each parameter with `zod`. A test that calls it awaits it.
4. A test with a sample that the new rule refuses is repaired, so that it still shows what its title says. `node --run check` shows each of them.

**Not in this story:** the helpers that exist. They keep their blocking calls and their imports of `node:child_process` until the stories `blocking-static` and `blocking-command`.

**You may decide:** the names and the files of the new helpers, and the text of the messages. List such decisions in your last message.

#### Criterion

- **support**: In a test file of `e2e/`, an import of `node:fs`, of `node:fs/promises` and of `node:child_process` is each refused, also an `import type`. The same imports are accepted in a file of `e2e/support/`. An import of a package of pi is refused in `e2e/support/`. → `node --test e2e/boundaries-test.test.ts`

### blocking-checks

- title: refuse a blocking call in the checks and the scripts
- goal: `code-checks`
- type: feat
- dependencies: [folder-tests]

#### Requirement

**Today:** `biome.json` gives `checks/blocking.ts` only `src/**`. It refuses a named import of Node whose name ends with `Sync`, a default import and a whole-module reference of `node:child_process`, `node:crypto`, `node:fs`, `node:sqlite` and `node:zlib`, and `Atomics.wait`. Section 2 of `AGENTS.md` says that every rule reads every code file. Outside `src/` and `e2e/`, 14 files import such names. These are the counts from before `folder-checks`, which moved the git call of `checks/suppressions.ts` into `file-list.ts`:

| Files | Names |
|---|---|
| `.agents/eval/run.ts` | 9 |
| `.agents/skills/planning-review/scripts/start.ts` | 8 |
| `.agents/skills/planning-story/scripts/contracts.ts` | 6 |
| `checks/process/reference.ts` | 5 |
| `checks/ci.ts`, `checks/skill-measure.ts` | 3 each |
| `checks/process/file-list.ts`, `checks/suppressions.ts`, `checks/test-place.ts`, `.agents/skills/planning-story/scripts/size.ts` | 2 each |
| `checks/commit.ts`, `checks/file-size.ts`, `checks/home-path.ts`, `checks/pull-request-body.ts` | 1 each |

`checks/process/file-list.ts` computes its lists when it is loaded, and the checks import them. `create.ts` and `check.ts` of the temporary runner start `contracts.ts` and `size.ts` as programs and read their output and exit code.

**Build:** `biome.json` gives `blocking` every file except `.agents/skills/kanthord/scripts/**` and `e2e/**`.

Repair the 14 files: each uses the asynchronous function, from `node:fs/promises` or a program that is started without blocking. A script may await at its top level. `checks/process/file-list.ts` still exports `fileList`, `codeFileList`, `linkList` and `hiddenList` as lists, so no importer changes. The output and the exit code of every check and of every script stay exactly as they are.

A test with a sample that the new reach refuses is repaired, so that it still shows what its title says. `node --run check` shows each of them. Known today: samples in `checks/` of `e2e/blocking.test.ts`, `e2e/boundaries-require.test.ts` and `e2e/boundaries.test.ts`.

**Tests:** `e2e/eval-runner.test.ts` starts the runner of the evaluations. No command runs a case, because a case costs money. `node .agents/skills/<name>/eval/run.ts --case none --no-save` costs nothing and goes through the folders, the copy of the skill and the earlier results. Run it for each of the four skills before and after your change, and give the exit codes in your last message: each is 0 today. The reviewer reads the rest of the change of `.agents/eval/run.ts`.

**Not in this story:** `e2e/`. The temporary runner.

**You may decide:** nothing but the text of a message that you must change. Your last message says so.

#### Criterion

- **reach**: In `checks/`, in `.agents/` and in `lib/`, each of these is refused by `blocking`: a named import of `readFileSync` of `node:fs`, one of `spawnSync` of `node:child_process`, a default import of `node:fs`, and `Atomics.wait`. An import of `readFile` of `node:fs/promises` in `checks/` is accepted. → `node --test e2e/blocking-reach.test.ts`

### blocking-static

- title: refuse a blocking call in the tests of the checks
- goal: `test-checks`
- type: feat
- dependencies: [blocking-checks]

#### Requirement

**Today:** `blocking` reads every code file except those of `e2e/`. After `folder-tests`, no test file of `e2e/` imports `node:fs` or `node:child_process`, so the blocking calls of `e2e/` are in `e2e/support/`. `runProgram` of `e2e/support/process/run.ts` and the helpers that the stories before this one added do not block. The older helpers are two groups.

| Group | Files of `e2e/support/` |
|---|---|
| Helpers of the tests of the checks | `repository.ts`, `commit.ts`, `pull-request-body.ts`, `hook.ts` |
| Helpers of the tests of the command | `bind.ts`, `command.ts`, `execution.ts`, `home.ts`, `project-change.ts`, `project-store.ts`, `project-update.ts`, `project.ts`, `remote.ts`, `skill-script.ts`, `task-update.ts`, `task.ts`, `unbind.ts` |

The four files of the first group call `spawnSync`, `execFileSync` and functions of `node:fs` that end with `Sync`, such as `mkdtempDisposableSync`. 49 test files import `repository.ts` for `runStaticCheck`, 4 import `hook.ts`, 3 import `pull-request-body.ts` and 2 import `commit.ts`. Only 9 of the test files of `e2e/` have an asynchronous test today. `e2e/test-clock.test.ts`, `e2e/test-clock-spawn.test.ts` and `e2e/test-clock-form.test.ts` write samples with `spawnSync` into `e2e/`.

**Build:** `biome.json` gives `blocking` every file except `.agents/skills/kanthord/scripts/**` and the 13 files of the second group, each named by its path.

Repair what the new reach refuses:

1. **The four helpers.** Each exported function that read a file or started a program is asynchronous. It imports from `node:fs/promises`, and starts a program only through `runProgram`, so the four files import `node:child_process` no longer. It returns the same value as before, in a promise: `runStaticCheck` still gives `status` and `output`.
2. **Their tests.** Each test that calls one of them is asynchronous and awaits it. A `using` of a temporary folder becomes `await using`. What each test asserts stays.
3. **The samples.** In the three `test-clock` test files, a sample in `e2e/` that must be accepted uses `spawn`, because `blocking` refuses `spawnSync` there now. A sample that must be refused by `test-clock` stays, and its test reads only the refusals of `test-clock`.

`node --run check` shows each file that still breaks the rule and each test that fails.

**Not in this story:** the 13 helpers of the second group and their tests.

**You may decide:** nothing but the text of a message that you must change. Your last message says so.

#### Criterion

- **static**: In a test file of `e2e/` and in each of `repository.ts`, `commit.ts`, `pull-request-body.ts` and `hook.ts` of `e2e/support/`, each of these is refused by `blocking`: a named import of `readFileSync` of `node:fs`, one of `spawnSync` of `node:child_process`, and a default import of `node:fs`. An import of `readFile` of `node:fs/promises` in `e2e/support/repository.ts` is accepted. → `node --test e2e/blocking-static.test.ts`

### blocking-command

- title: refuse a blocking call in the tests of the command
- goal: `test-checks`
- type: feat
- dependencies: [blocking-static]

#### Requirement

**Today:** `biome.json` gives `blocking` every file except `.agents/skills/kanthord/scripts/**` and 13 helper files of `e2e/support/`: `bind.ts`, `command.ts`, `execution.ts`, `home.ts`, `project-change.ts`, `project-store.ts`, `project-update.ts`, `project.ts`, `remote.ts`, `skill-script.ts`, `task-update.ts`, `task.ts` and `unbind.ts`. They start the `kanthord` command and git with `spawnSync` and `execFileSync`, and they read and write the home and the store of a test with functions of `node:fs` that end with `Sync`. `startAtHome` of `home.ts` already starts the command through `runProgram` of `e2e/support/process/run.ts`. About 100 test files import one of the 13, most of them `home.ts`, `task.ts` and `bind.ts`. The plugin of the row `node:child_process` has the exception `e2e/support/**` in `biome.json`, and section 7 of `AGENTS.md` names only `e2e/support/process/`.

**Build:** `biome.json` gives `blocking` every file except `.agents/skills/kanthord/scripts/**`. The plugin of the row `node:child_process` gets the exception `e2e/support/process/**` in place of `e2e/support/**`.

Repair what the two changes refuse:

1. **The 13 helpers.** Each exported function that read a file or started a program is asynchronous. It imports from `node:fs/promises`, and starts a program only through `runProgram`. It returns the same value as before, in a promise: `runAtHome` still gives `status`, `stdout` and `stderr`.
2. **Every other file of `e2e/support/`** that still imports `node:child_process`, also for a type, goes through `runProgram` too.
3. **Their tests.** Each test that calls one of them is asynchronous and awaits it. A `using` of a temporary folder becomes `await using`. What each test asserts stays.

`node --run check` shows each file that still breaks the rule and each test that fails. After this story, no file that `blocking` reads imports a name of Node that ends with `Sync`.

**Not in this story:** the three `Sync` names in the list of `test-clock`. `blocking` refuses their import in every file now, and the list stays as it is.

**You may decide:** nothing but the text of a message that you must change. Your last message says so.

#### Criterion

- **command**: In each of the 13 helper files, each of these is refused by `blocking`: a named import of `readFileSync` of `node:fs`, one of `spawnSync` of `node:child_process`, and a default import of `node:fs`. → `node --test e2e/blocking-command.test.ts`
- **process**: An import of `node:child_process`, also an `import type`, is refused in `e2e/support/home.ts` and in a new file of `e2e/support/`. It is accepted in a file of `e2e/support/process/`. → `node --test e2e/boundaries-support.test.ts`

### inputs-checks

- title: validate the parameters of every exported function outside the plugins
- goal: `code-checks`
- type: feat
- dependencies: [blocking-command]

#### Requirement

**Today:** `biome.json` gives `checks/inputs.ts` only `src/**`. It refuses an exported function that does not start with one statement for each parameter that validates it with `zod`. Section 2 of `AGENTS.md` says that every rule reads every code file, and that `inputs` skips `checks/plugin/`, the plugins of Biome. That folder does not exist. Biome 2.6.10 loads a plugin without packages: a plugin that imports `zod` by its name does not load. The plugin files are each file of `checks/` that `biome.json` names under `plugins`, and each file that one of them imports. No other file of `checks/` imports one of them, and no plugin file imports another file of `checks/`. The other files of `checks/` export no function.

Outside the plugins, `src/` and `e2e/`, two files export a function with a parameter that nothing validates: `.agents/skills/planning-review/eval/expect.ts` and `.agents/skills/planning-story/eval/cases-rules.ts`, with 11 parameters together. The value `cases` of an evaluation is the first 12 characters of the SHA-256 of `JSON.stringify(caseList)`: `41b5b8a5f94c` for `planning-review` and `d785ade75ad2` for `planning-story`.

Many tests of the checks write a sample with an exported function into `lib/`, `checks/` or `.agents/`, where no parameter is validated. 16 test files have such a sample: `branches`, `callbacks`, `callbacks-interface`, `callbacks-typeof`, `comments-marker`, `format`, `inputs`, `names`, `names-params`, `nesting`, `parameters`, `parameters-params`, `regex`, `regex-alias`, `regex-marker` and `regex-method`, each with `.test.ts` in `e2e/`.

**Build:**

1. **A folder for the plugins.** Move every plugin file to `checks/plugin/`, and correct the paths in `biome.json`. The files keep their names, and the imports between them stay relative.
2. **The reach.** `biome.json` gives `inputs` every file except `.agents/skills/kanthord/scripts/**`, `checks/plugin/**` and `e2e/**`.
3. **The two evaluation files.** Each exported function validates each parameter first. The case data must not change: the two values of `cases` above stay. Compute them before and after, and give both in your last message.
4. **The samples.** In each of the 16 test files, a sample that `inputs` refuses now is repaired: its function validates its parameter, or is not exported. The test still shows what its title says.

`node --run check` shows each file that still breaks the rule and each test that fails.

**Not in this story:** `e2e/`, which the next story adds. A function of a plugin file.

**You may decide:** nothing but the text of a message that you must change. Your last message says so.

#### Criterion

- **reach**: An exported function with a parameter that nothing validates is refused by `inputs` in `checks/`, in `.agents/` and in `lib/`. The same function is accepted in `checks/plugin/`. A function that validates each parameter first is accepted in `checks/`. → `node --test e2e/inputs-reach.test.ts`

### inputs-support

- title: validate the parameters of every test helper
- goal: `test-checks`
- type: feat
- dependencies: [inputs-checks]

#### Requirement

**Today:** `biome.json` gives `inputs` every file except `.agents/skills/kanthord/scripts/**`, `checks/plugin/**` and `e2e/**`. The helpers of `e2e/support/` export functions whose parameters nothing validates. Before the stories from `folder-tests` to `blocking-command`, these were 191 parameters in 20 files, most of them in `task.ts`, `bind.ts`, `home.ts`, `hook.ts`, `project.ts` and `remote.ts`. Those stories added helpers that validate already, such as `runProgram` of `e2e/support/process/run.ts`, and made the old ones asynchronous. A helper takes plain data: a text, a list of texts, an object of texts, a number, and the result of a program with `status`, `stdout` and `stderr`. A test file exports nothing. `zod` loads in about 20 milliseconds in Node.

**Build:** `biome.json` gives `inputs` every file except `.agents/skills/kanthord/scripts/**` and `checks/plugin/**`.

Repair each helper of `e2e/support/` that the new reach refuses. Each exported function starts with one statement for each parameter that validates it with `zod`, and uses the parameter nowhere else. A schema says what the helper needs: a text is `z.string()`, and an object names its keys. Do not validate with a schema that accepts everything, such as `z.any()`, `z.unknown()` or `z.custom()` without a check. What each helper returns stays, and no test changes what it asserts.

A test with a sample in `e2e/` that `inputs` refuses now is repaired, so that it still shows what its title says. `node --run check` shows each file that still breaks the rule and each test that fails.

**Not in this story:** a function that is not exported. `checks/plugin/`.

**You may decide:** the names of the schemas, and where helpers share one. List such decisions in your last message.

#### Criterion

- **support**: An exported function with a parameter that nothing validates is refused by `inputs` in a file of `e2e/support/` and in another file of `e2e/`. A function that validates each parameter first is accepted there. → `node --test e2e/inputs-support.test.ts`

### compile-cache

- title: give the command of a test home a compile cache
- goal: `automatic`
- type: test
- dependencies: [spawn-async]

#### Requirement

**Today:** `homeEnvironment` of `e2e/support/home.ts` returns the whole environment of a program that a test starts in a home: `HOME`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `PI_CODING_AGENT_DIR` and `PATH`. `runAtHome` and `startAtHome` of that file start the `kanthord` command with it. `runAtHome` puts the `environment` of its params after it, so a test replaces a variable. Two helpers of `e2e/support/skill-script.ts` use it for git and for the scripts of a skill. The command is `src/command.ts`, which Node runs without a build step. Each start removes the types of the 64 code files of `src/` and compiles them and their packages again. Node keeps this work in the folder that the variable `NODE_COMPILE_CACHE` names, and a later start reads it there. Node resolves a relative value from the working directory of each program, so only an absolute path names one folder for every program. `tmpdir()` of `node:os` reads the variable `TMPDIR`.

Measured on macOS with 10 cores and Node 26.15.1:

| Case | Result |
|---|---|
| `kanthord --version` | 111 ms, and 68 ms with a filled folder |
| `node --run test`, 680 tests, two runs | 244 and 229 seconds |
| The same, with the variable for each `kanthord` command that a test starts | 197 seconds |
| The same, with the variable for every program that a test starts | 197 seconds |
| The same, with the variable for the test files too | 181 seconds |
| The three `skill-*` test files, three runs, with the variable in `homeEnvironment` | The folder had 1,813, 1,867 and 1,921 files: a script is copied to a new path for each home, so its entry is never read again |
| A test file with `NODE_TEST_CONTEXT` starts `node --test` with a second test file | The second file runs no test and ends with 0 |
| The same without that variable, with `NODE_OPTIONS=--test-shard=2/4` | The same |

All 680 tests passed in each run, and each run started with an empty folder, which had 9 MB after it. The tests started `kanthord` about 2,600 times, which was 82% of the time of all their programs. In CI, the slowest shard of a run took 283 seconds at the 90th percentile of 39 runs, and one shard was stopped at its limit of 300 seconds. Every test file has `NODE_TEST_CONTEXT`, and the workflow sets `NODE_OPTIONS` to the shard.

**Build:**

1. `e2e/support/home.ts` exports `compileCache`: the path of the folder `kanthord-compile-cache` in the folder that `tmpdir()` gives. It is computed once, when the file is loaded.
2. `runAtHome` and `startAtHome` give their program the variable `NODE_COMPILE_CACHE` with the value of `compileCache`, next to what `homeEnvironment` returns. A value that a test gives in the `environment` of `runAtHome` still replaces it. `homeEnvironment` does not change, so a program of `skill-script.ts` gets no such variable.

Nothing removes the folder. Every test file and every run shares it: in the runs above, up to 9 test files wrote it at the same moment. No file of `src/` changes, and `package.json` and the workflow stay as they are.

**Tests:** the test makes a temporary folder and writes a sample test file into it. The sample imports `createHome` and `runAtHome` by their full path and runs `kanthord --version` in a home. The test starts `node --test` with the sample through `runProgram` of `e2e/support/process/run.ts`. The environment of that program is the one of the test without `NODE_TEST_CONTEXT` and without `NODE_OPTIONS`, and with `TMPDIR` set to the temporary folder. The test file imports neither `node:fs` nor `node:child_process`: it uses the helpers of `e2e/support/`. A helper that you add is asynchronous, imports from `node:fs/promises`, starts a program only through `runProgram`, and validates each parameter with `zod`.

**Not in this story:** the 42 starts of the command through `runCommand` of `e2e/support/command.ts`, which has no home, and the 5 of `startCreate` in `e2e/repository-name.test.ts`, which builds its own environment. Together they are under 2% of the starts. A program that is not `kanthord`, such as `node --run check:static`: the variable saved nothing there. The test files themselves: they need the variable before Node starts them. A cache that one CI run passes to the next.

**You may decide:** the name of the sample file, and the helpers that you add. List such decisions in your last message.

#### Criterion

- **cache**: A test file that is started with `TMPDIR` set to an empty folder, and that runs `kanthord --version` through `runAtHome`, ends with 0 and leaves the folder `kanthord-compile-cache` there, with at least one entry. When the test file gives `NODE_COMPILE_CACHE` in the `environment` of `runAtHome`, with a folder of its own, the entries are in that folder, and `kanthord-compile-cache` is not made. → `node --test e2e/compile-cache.test.ts`

### home-copy

- title: give each test a copy of a home that its file builds once
- goal: `automatic`
- type: test
- dependencies: [inputs-support, compile-cache]

#### Requirement

**Today:** three helpers of `e2e/support/` make the home of a test. After the stories before this one they are asynchronous, they start each program through `runProgram`, and a test takes the home with `await using`.

| Helper | Makes |
|---|---|
| `createInstance` of `remote.ts` | A temporary folder with `config/kanthord/config.json` |
| `createBindable` of `bind.ts` | That, and `pi/models.json`, the bare git repository `remote/api.git` with one commit on `main`, `kanthord repository create` with its address, a project file and `kanthord project create`. The home has `path`, `address` and `id`, the id of the project. |
| `createTaskHome` of `task.ts` | That, and `project bind` for the repository `api` with `--ref-base main` and for the model `luna` |

Each call builds its home again, with every command. Measured before those stories, with 647 tests that ran one after another:

| Helper | Calls | Test files | One call |
|---|---|---|---|
| `createTaskHome` | 197 | 52 | 0.93 seconds |
| `createBindable`, not through `createTaskHome` | 91 | 13 | 0.38 seconds |

Together that was 218 of the 584 seconds of all tests. `e2e/bind-refused.test.ts` built 43 homes for 9 tests. Tried on a home of `createTaskHome`:

| Case | Result |
|---|---|
| The files of the home | 29 files with 28 KB. Only `data/kanthord/repository/local/api/record.md` holds the path of the home, in `address`, which is the `file:` address of the remote. |
| A copy of the folder, with that path replaced in the copy | 6 ms. To build the home took 1,179 ms. |
| `project get`, `repository get` and `task create` in the copy | Each ends with 0 |
| A branch `next` is added to the remote of the copy only, then `project bind` with `--ref-base next` | 0 in the copy. 1 and `error.repository.branch.unknown` in the first home. |
| The same with a `TMPDIR` that has a space, and only the plain path replaced | The `address` of the copy still names the first home, as `a%20b/...`, and the bind ends with 1 in the copy |
| A handler of the `beforeExit` event of `process` that removes a folder without a blocking call | Nothing is left after `node --test` of a test file, also when a test failed |

A test file that starts `node --test` with a second test file must take `NODE_TEST_CONTEXT` and `NODE_OPTIONS` out of the environment: with either of them the second file runs no test and ends with 0, as the story `compile-cache` measured.

**Build:**

1. **One build for each test file.** The first call of `createBindable` in a test file builds its home with the commands, as today. That home is the prepared home. No test gets it, and nothing changes it after it is built. `createTaskHome` has a prepared home of its own in the same way.
2. **A copy for each call.** Every call, also the first, returns a new temporary folder with a copy of the prepared home. In the files of the copy, each occurrence of the path of the prepared home is the path of the copy, also in the form that `pathToFileURL` gives it. The home that a call returns has what it has today: its own `path`, the `address` of its own remote, the `id` of the project, and its removal when the test leaves it.
3. **The end of the test file.** When the test file ends, its prepared homes are removed. A file of `e2e/support/` imports no `node:test`, and it has no blocking call.
4. **The tests.** No test changes what it does after it got its home, and none changes what it asserts. `node --run check` shows each test that fails with a copy. Repair its use of the helper, so that it still shows what its title says, and name each such test in your last message.

**Not in this story:** `createInstance`, which starts no program. The temporary repository of `runStaticCheck` and of the hook tests. A home that two tests share, and a prepared home that two test files share. Any change of `src/`.

**You may decide:** the names and the files of new helpers, whether the prepared home of `createTaskHome` starts as a copy of the one of `createBindable`, and how the prepared homes are removed. List such decisions in your last message.

#### Criterion

- **copy**: For `createBindable` and for `createTaskHome`: two homes in one test file have different paths and the same project id, and the repository record of each names the remote of its own home. A task that is created in the first home of `createTaskHome` is not listed in the second, and not in a third home that is taken after it. After a branch is added to the remote of the second home only, `project bind` with that branch as `--ref-base` ends with 0 in the second home and with 1 in the first. The same holds when the temporary directory has a space in its path. → `node --test e2e/home-copy.test.ts`
- **clean**: A test file that is started with `TMPDIR` set to an empty folder, and that takes two homes of `createTaskHome` and one of `createBindable`, ends with 0 and leaves no entry in that folder but `kanthord-compile-cache`. The test shows that the sample ran its tests and got its three homes. → `node --test e2e/home-clean.test.ts`

### sample-ignore

- title: ignore the copied checks in the sample repository of a rule test
- goal: `automatic`
- type: test
- dependencies: [home-copy]

#### Requirement

**Today:** `runStaticCheck` of `e2e/support/repository.ts` makes the sample repository of a rule test. It makes a temporary folder, runs `git init` there, and copies `package.json`, `tsconfig.json`, `biome.json` and the folder `checks` of this repository into it. It writes `checks/test-place.json` with an empty list, links `node_modules`, writes each file of `textByFile`, makes each link of `targetByLink`, and adds the paths of `trackedList` with `git add --force`. Then it runs `node --run check:static` there, returns `status` and `output`, and removes the folder, also when a step failed. With `parent` in its params, the repository is a folder below the temporary one. 66 test files call it, and all tests together run it 230 times.

`checks/` has 42 files. In every one of these runs, Biome and the scripts of `checks/` read all of them again, and no test needs that: a test that wants a file of `checks/` checked gives that file itself. 23 test files give a path below `checks/` in `textByFile`. Two of them give a path that is also a copied file: `e2e/boundaries.test.ts` gives `checks/process/run.ts`, and `e2e/test-place.test.ts` gives `checks/test-place.json`.

What a check reads in the sample repository: `biome.json` has `vcs.useIgnoreFile`, so Biome skips a file that git ignores. `checks/process/file-list.ts` lists the files with `git ls-files --cached --others --exclude-standard`, so the scripts skip it too. Both follow `.git/info/exclude`, the ignore file of one clone, which git never tracks. The folder `.git/info` comes from the template of `git init`, and a user can have a template without it. `--exclude-standard` also follows the ignore file of the user, which `core.excludesFile` names. `hiddenList` of `file-list.ts` reads only the `.gitignore` files, so `suppressions` does not see `.git/info/exclude`. `tsc` reads every file, ignored or not.

Measured on macOS with 8 cores, Node 26.15.1 and Biome 2.6.10, in a sample repository with the one file `lib/sample.ts`:

| Case | Result |
|---|---|
| `node --run check:static` | About 600 ms |
| `biome ci --error-on-warnings .` alone | About 400 ms, for 46 files |
| The same two, with each of the 42 copied files in `.git/info/exclude`, as one line `/<path>` | About 280 ms, and 80 ms for 4 files |
| A file `checks/own.ts` that is added and has no line there | Biome reads it: 5 files |
| A copied file that has a line there, and that is then written again with a bad sample | Biome does not read it |
| A `package.json` of the test whose script `check:static` is `git -c core.excludesFile=/dev/null ls-files --others --exclude-standard`, with `lib/sample.ts` and `checks/own.ts` | The output of `runStaticCheck` has 48 paths today. With the lines it has 6: `biome.json`, `checks/own.ts`, `lib/sample.ts`, `node_modules`, `package.json`, `tsconfig.json`. The same with `parent`. |
| The 66 test files, with a line for every copied file that the test does not give | 65 seconds and not 130. All 212 tests passed. |
| `node --run test` with them | 147 seconds and not 207. All 706 tests passed. |

**Build:**

1. Before `runStaticCheck` writes a file of the test, it makes the folder `.git/info` of the sample repository when it is missing, and writes `.git/info/exclude` there.
2. The file has one line for each file below `checks/` of the sample repository, also for `checks/test-place.json`. A path that the test gives has no line: a key of `textByFile`, a key of `targetByLink`, and a path of `trackedList`.
3. A line is `/` and the path from the root of the sample repository. With `parent`, that root is the folder of the repository, not the temporary folder.

Nothing else of `runStaticCheck` changes: what it copies, its steps and their order, what it returns, and that it removes its folder when a step failed. The copied files stay in the sample repository: `biome.json` loads the plugins from `checks/plugin/`, and `package.json` starts `checks/process/run.ts`. No other test file changes, and no file of `checks/` or of `src/`, `biome.json` or `package.json`. `node --run check` passes with every test as it is: a test that fails then shows a fault of this change, and is not repaired.

**Tests:** the test gives `runStaticCheck` a `package.json` of its own, whose script `check:static` is `git -c core.excludesFile=/dev/null ls-files --others --exclude-standard`. The `output` is then the files that git does not ignore in the sample repository, one path in each line. The test compares the lines with a list, and needs no helper for git. The test file imports neither `node:fs` nor `node:child_process`.

**Not in this story:** fewer runs of `check:static` in a test file. The other helpers of `e2e/support/` that make a temporary repository, such as the one of the hook tests. What `check:static` runs. The shards of CI.

**You may decide:** the names of what you add in `e2e/support/repository.ts`, and of the helpers of the test. List such decisions in your last message.

#### Criterion

- **ignore**: `runStaticCheck` gets `lib/sample.ts`, `checks/own.ts` and a `package.json` whose script `check:static` lists the files that git does not ignore. Its output has exactly these paths: `biome.json`, `checks/own.ts`, `lib/sample.ts`, `node_modules`, `package.json` and `tsconfig.json`. The same holds with a `parent`. When the test also gives `checks/process/run.ts` and `checks/test-place.json`, the output has these two paths too. With the `package.json` of this repository, `runStaticCheck` with a file `checks/own.ts` that has an `else` ends with 1, and its output names `checks/own.ts` with the rule `branches`. → `node --test e2e/sample-ignore.test.ts`
