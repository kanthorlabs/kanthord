# AGENTS.md

Rules for every agent that works in this repository. "The owner" is the human who owns it.

Read the documents in [docs](docs) before any work. They decide what KanthorD does. This file decides how we work on it.

## 1. The principle

KanthorD does everything deterministic. The model does only what is probabilistic. A deterministic check decides whether the model's output is accepted.

This holds for the product and for our own work: when a program can do or judge something, do not leave it to a model.

## 2. Checks before rules

- A rule that a program can decide is a lint rule, a type or a test. Text in this file is only for what no program can decide.
- When the owner gives the same correction twice, turn it into a check in the same pull request.
- Never weaken, skip or suppress a check to make work pass. Changing a check needs the owner's approval.
- `node --run check` runs every check. Run it before each handoff, and report every failure and every check that did not run.
- The tests that start a sandbox are the one exception: a sandbox cannot start inside the sandbox of a task. They stand in `e2e/sandbox/`, and `node --run test:sandbox` runs them. On macOS that run is started by hand: in the review of a task that changes the sandbox, and by the owner at any time. CI runs it on Linux, from the epic that builds the sandbox there.

Epic 0 builds these checks, and epic 1 builds `reference`:

| Check | Refuses |
|---|---|
| `test-place` | A test outside `e2e/` that is not on the list of exceptions with a reason |
| `test-order` | A test file whose first test is not its happy case, or that has two. A file that is not a test file and imports `node:test`, and a code file that imports a test file. |
| `test-fake` | A mock of our own code, or an import of our source inside `e2e/` |
| `test-clock` | A sleep or a timer in a test. In a test and in `e2e/`: a call of `spawn`, `execFile`, `exec`, `fork` or one of their `Sync` forms without a `timeout`, a use of one of them that is no direct call, and a reference to `node:child_process` that is no named import. |
| `parameters` | More than 3 parameters, or an object type written inline. A third parameter that is not named `params`. A parameter `params` that is not the last one, or whose type is not a name that ends with `Params`. |
| `callbacks` | A parameter that is a function, unless the function is passed directly to a call. An exported type, interface or class that would be refused as the type of a parameter. A method of an interface is not refused. A parameter or an exported type that reaches an imported value, through `typeof` or a default value, except below `keyof`, in an index, in `z.infer` and in a derived type such as `ReturnType`. |
| `inputs` | An exported function that does not start with one statement for each parameter that validates it with `zod`, or that has another reference to a parameter, except in a type |
| `branches` | `else`, or a branch inside a branch, except an `if` inside a loop |
| `nesting` | A function declared inside a function, unless it is passed directly to a call |
| `names` | A name with a plural word, except `params`. A collection is `taskList`, `keySet` or `stateByName`. |
| `regex` | A regular expression without the comment `// allow-regex: <reason>` above it, and every one in a test. A string given to `match` or `search` is one. `RegExp` gets no other name. |
| `comments` | A code comment, except that one above a regular expression |
| `escapes` | A name that is written with an escape. In a string, a template or a type of either, every escape except `\\`, `\n`, `\r`, `\t`, `\0`, a quote, a backtick and `\$`. |
| `suppressions` | A lint or type suppression. A config file of Biome other than `biome.json` at the root. A file named `.ignore`. A file that git tracks and an ignore file names. A link named `.gitignore`. |
| `file-size` | A file over 500 lines, or a test file over 1,000 |
| `blocking` | A blocking call |
| `boundaries` | An import that breaks section 7 |
| `imports` | An imported name that alone is the value of a variable or of an assignment, such as `const run = spawnSync`. An imported name in an export, and an export from another module, such as `export { readFile } from "node:fs/promises"`. A new name is given only in the import: `import { X as Y }`. |
| `home-path` | A home path with a user name, such as `/Users/<name>` or `/home/<name>`, in any file that git does not ignore. Write `$HOME`. |
| `commit` | A commit message, or a title of a pull request, that breaks section 9 |
| `pull-request-body` | A body of a pull request without the four parts of section 5, or without a code block under `## Data structures` when it changes `docs/reference/` |
| `ci` | A workflow with an action that is not pinned to a commit, without `permissions`, or with `corepack` on a line that is neither a comment nor the install of an exact version followed by `corepack enable` |
| `skill-measure` | A skill with an `eval/` folder whose text changed after its last measurement |
| `reference` | A `docs/reference/command.md` that differs from what the help text of `kanthord` renders |
| `types` | A type error in strict mode, in a `.ts`, `.mts` or `.cts` file |
| `format` | Code that differs from Biome's format, or that breaks one of its recommended lint rules |

- Every rule applies to every code file. `inputs` skips `checks/plugin/`, the plugins of Biome: Biome loads a plugin without packages, so a plugin cannot load `zod`.
- The runner in `.agents/skills/kanthord/scripts/` is temporary. Only `types`, `format`, `suppressions` and `home-path` look at it.
- A story that adds a rule repairs the code that breaks it. There is no list of old violations.
- A static check reads what is written. It cannot follow a name, a command or code that is built while the program runs, and no rule tries to.
- A commit runs the static checks through a git hook. CI runs them and the tests for every pull request, and a merge needs its job `check`.
- `skill-measure` compares `SKILL.md` with the last line of `eval/primary.jsonl`. It does not read the secondary results.

## 3. Decisions

- A **one-way** decision is costly to undo: a contract, a stored format, a dependency, a security boundary, deleting data, a recurring cost.
- A **two-way** decision can be undone with one small change and no data loss.
- When in doubt, it is one-way.
- Take two-way decisions yourself and list them in the pull request.
- An error code and the keys of its `detail` are two-way decisions until the first release.
- A one-way decision needs the owner's approval. An approved plan that names the decision is that approval.
- Before you propose a new mechanism, search the documents and the code for one that already covers it, and extend that one.
- Prefer to forbid a case over building a mechanism that handles it.
- A step that a skill or this file names is part of the work, like the talk with the owner: a review, a measurement, a worker with a fresh context, the run of a task. Do it, and report its cost. Ask first only for a cost that no step names, and for a recurring cost.

## 4. Work is a task

This section is for the agent that works with the owner. An agent that was given a task does that task and skips this section.

- Every feature and every fix is a task in the format of [task](docs/reference/entities/task.md). Use the `managing-project` skill to plan, create and review it, and the `kanthord` skill to run and finish it. Never write that code yourself, and never repair the code of a task by hand.
- The documents in `docs/`, this file and the skills are not tasks. Write them together with the owner. The owner merges their pull requests, or tells you to.
- An epic is a project. The owner approves each task before it can run: before `project start` for the first ones, and before its record is written for a task that is added to a started project. You review the pull request of each task, and merge it when the review finds nothing and its job `check` passed. The next task starts after the merge. The owner reviews after it, from your report.
- Fix every problem you find right away: a problem in the code is a task, and a problem in a document or a skill is fixed with the owner. A problem that only a later epic can solve goes into the plan file of that epic, under "Open from earlier epics". [.agents/todo.md](.agents/todo.md) holds only what has no such home, and gets an entry only on the word of the owner. Read both before you plan an epic.
- While tasks run, stop only for one of these, with a recommendation first:
  1. A one-way decision that the plan does not cover, also one that the agent of a task took.
  2. A check or a target that the work cannot meet.
  3. A missing login or access.
  4. A `blocked` task. Review it with the owner.
  5. A task whose review still finds something after 2 rounds of feedback.
- Never continue past a stop on a guess.

## 5. Working with the owner

- Put the conclusion or the recommendation first, then the reason, then the alternatives.
- To plan, use the `planning-epic` skill for the roadmap and the goals of each epic, the `planning-story` skill for one epic in detail, and the `grilling` skill for each round of questions. Outside a planning session, raise one open item at a time.
- When a document already answers the question, say so and point to it.
- To explain a problem, use the `explain` skill: a short numbered timeline, with and without the fix.
- When the owner makes a decision, write it into the document that owns the subject, then search the other documents for sentences that it makes wrong. The document holds the rule, and git holds the history.
- `docs/` follows [Diátaxis](https://diataxis.fr): `tutorials/` teach, `how-to/` guides solve one task, `reference/` states facts, `explanation/` gives reasons. One document serves one need and links to the others. A folder exists only when it has a document, and `docs/README.md` lists every document.
- `docs/` holds only completed documents, and none of them mentions a status. A draft lives in `.dev/docs/` under the same path, and moves to `docs/` when the owner settles it. A completed document mentions and links only what is completed. When a document moves in, add its links to the others from `.dev/docs/links.md`.
- A report and a pull request have this shape:

```markdown
## Conclusion
What was done, the result, and what the owner must do, if anything.

## One-way decisions
Each decision, its reason and the cost of undoing it, or "None".

## Data structures
Each record, config, file format, command output and error detail that the work adds or changes: the whole structure with a realistic value for each key, and each key marked as new, changed or unchanged. An interface that other code calls is shown as its code, with the type of each parameter and of each result. Or "None".

## Details
Two-way decisions, test evidence and everything else.
```

## 6. Tests

- **E2E first.** An E2E test runs the real `kanthord` command as a user runs it. The daemon, pi, git, the sandbox and the store are real.
- **The model is scripted.** A test uses a fake model provider and still counts as E2E. Real models run only in the evaluation epic.
- **Integration tests** are for external systems we do not control, such as GitHub, and use a fake of that system.
- **Unit tests** are few, only for what neither of the others can reach.
- **One happy case** per capability comes first and covers as much of the normal path as it can.
- **An edge case is added when it appears.** Before you fix a bug, write a test that reproduces it and see it fail. Start its title with `edge:`.
- Two things are tested completely, because everything depends on them: every pair of task command and [status](docs/reference/entities/task.md#status), from the epic in which both exist, and the store operations, from the start, including two writers that race. Each is one test that loops over its cases.
- Assert the observed result and the error code. Do not assert message text.
- Do not test each field of a schema. One test shows that invalid input is refused.

## 7. Code

- TypeScript in strict mode, run by Node without a build step.
- Validate data with a schema where it enters: command input, stored files, platform and model replies. Code behind that point trusts it.
- Verify an external resource where it enters: a git address, a branch, a model. The command that stores its name first asks the system that owns it, and refuses what does not answer.
- Only these places touch the outside:

| Place | The only code that may |
|---|---|
| store | Read or write a record |
| harness | Import pi |
| git | Run a git command that changes something |
| platform | Call a git host |
| sandbox | Start a command that can run code from a task, and write its home, its temporary folder and its output |

- Each place is a folder of `src/`. The `boundaries` check allows these imports only in these folders, in every code file. So a test file of `e2e/` reads no file and starts no program itself: it goes through `e2e/support/`, and every program of a test is started by `e2e/support/process/`.

| Import | Folders |
|---|---|
| A package of pi, `@earendil-works/*` | `src/harness/` |
| `node:child_process` | `src/git/`, `src/platform/`, `src/sandbox/`, `checks/process/`, `e2e/support/process/`, `.agents/eval/` and the `scripts/` folder of a skill |
| `node:fs` and `node:fs/promises` | `src/store/`, `src/config/`, `src/sandbox/`, `checks/`, `e2e/support/`, `.agents/eval/` and the `scripts/` folder of a skill |

- A module is loaded by an import, with its name as a plain string. The names `require` and `getBuiltinModule` are written nowhere, also not as a string. Nothing imports `node:module`, except a test that imports the name `builtinModules`. The name `Function` is written only in a type.
- A file of `src/` imports no file outside `src/`, except `src/command.ts`, which reads `package.json`. No folder named `src` is inside `src/`.
- Every state change goes through the one transition function.
- The contract of code that other code calls is an `interface`, and a class implements it. An abstract class shares code between classes and is never the contract.
- Use what Node provides first. A new dependency is a one-way decision: name the built-in you considered and what it lacks.
- Dependencies have exact versions, come through pnpm with a lock file, are at least 7 days old and run no install script.

## 8. Contracts and data

- `docs/reference/` is a contract: the config and the record formats. Change the document first, in its own commit, then the code.
- A contract is settled when the owner said yes to it in the planning. A story comes after its contract.
- Tests fail when the program and a contract differ.
- The reference of the command line, `docs/reference/command.md`, is rendered from the help text of the command. Nobody writes it by hand.
- Only the JSON output of a command is a contract. The text for a person can change.
- Use snake_case for every name outside the code: record fields, state values, error codes, config keys and JSON output. A record type in the code uses the same field names, so nothing is renamed on the way.
- An error code is `error.<scope>.<subject>.<reason>`: exactly three parts after `error`, for example `error.execution.limit.time`. Values go in `detail`, never in the code.
- Never shorten a field name in one place, for example `deps` for `dependencies`.
- Add a stored field only when it cannot be computed from other records, or when computing it costs too much. Say why in the plan.
- A closed set of values is one constant in the code. Node does not run an `enum`.
- Keep no backward compatibility before the first release.

## 9. Git

- One branch and one pull request for each task: `<type>/<project>/<task>`, from the [template](docs/reference/entities/repository.md#template) of the repository. Other work uses `<type>/<name>`, for example `docs/config`. Nobody commits to `main` directly: it takes only squash merges of pull requests whose checks passed.
- The title of a pull request follows the rule of a commit subject, because the squash merge uses it.
- Before new work, run `git status --short`. When there are changes you did not make, find out what they are and ask. Never stash or discard them on your own.
- Stage exact paths. Never use `git add -A`.
- A commit subject is `<type>(<scope>): <subject>` in the present tense. The scope is optional. The types are `feat`, `fix`, `docs`, `style`, `refactor`, `test` and `chore`.
- Commit a test together with the code that makes it pass.
- Temporary files go in `.dev/`, which git ignores.

## 10. Epics

- [.agents/plan](.agents/plan/README.md) has the epics, their order and their goals.
- Build the smallest version that works end to end, then add one epic on top of it.
- Never start an epic before the one below it is verified: each of its Key Results was shown to hold after its last task was merged.
- Build only what the current epic needs.
