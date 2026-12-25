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

Epic 0 builds these checks:

| Check | Refuses |
|---|---|
| `test-place` | A test outside `e2e/` that is not on the list of exceptions with a reason |
| `test-order` | A test file whose first test is not its happy case, or that has two |
| `test-fake` | A mock of our own code, or an import of our source inside `e2e/` |
| `test-clock` | A sleep or a timer in a test |
| `parameters` | More than 3 parameters, or an object type written inline |
| `branches` | `else`, or a branch inside a branch, except an `if` inside a loop |
| `comments` | A code comment |
| `suppressions` | A lint or type suppression |
| `file-size` | A file over 500 lines, or a test file over 1,000 |
| `blocking` | A blocking call in the program |
| `boundaries` | An import that breaks section 7 |
| `home-path` | A home path with a user name, such as `/Users/<name>` or `/home/<name>`, in any file that git does not ignore. Write `$HOME`. |
| `commit` | A commit message that breaks section 9 |
| `skill-measure` | A skill with an `eval/` folder whose text changed after its last measurement |
| `types` | A type error in strict mode |

## 3. Decisions

- A **one-way** decision is costly to undo: a contract, a stored format, a dependency, a security boundary, deleting data, a recurring cost.
- A **two-way** decision can be undone with one small change and no data loss.
- When in doubt, it is one-way.
- Take two-way decisions yourself and list them in the pull request.
- A one-way decision needs the owner's approval. An approved plan that names the decision is that approval.
- Before you propose a new mechanism, search the documents and the code for one that already covers it, and extend that one.
- Prefer to forbid a case over building a mechanism that handles it.

## 4. Work is a task

This section is for the agent that works with the owner. An agent that was given a task does that task and skips this section.

- Every feature and every fix is a task in the format of [task](docs/reference/entities/task.md). Use the `kanthord` skill to plan, run and finish it. Never write that code yourself, and never repair the code of a task by hand.
- The documents in `docs/`, this file and the skills are not tasks. Write them together with the owner.
- An epic is a project. The owner approves its tasks before the first one runs, and merges the pull request of each one before the next one starts.
- Fix every problem you find right away. One that cannot or should not be fixed now goes into [.agents/todo.md](.agents/todo.md). Read that list before you plan an epic.
- While tasks run, stop only for one of these, with a recommendation first:
  1. A one-way decision that the plan does not cover.
  2. A check or a target that the work cannot meet.
  3. A missing login or access.
  4. A `blocked` task. Review it with the owner.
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
- Two things are tested completely from the start, because everything depends on them: every pair of task command and [status](docs/reference/entities/task.md#status), and the store operations, including two writers that race. Each is one test that loops over its cases.
- Assert the observed result and the error code. Do not assert message text.
- Do not test each field of a schema. One test shows that invalid input is refused.

## 7. Code

- TypeScript in strict mode, run by Node without a build step.
- Validate data with a schema where it enters: command input, stored files, platform and model replies. Code behind that point trusts it.
- Only these places touch the outside:

| Place | The only code that may |
|---|---|
| store | Read or write a record |
| harness | Import pi |
| git | Run a git command that changes something |
| platform | Call a git host |
| sandbox | Start a command that can run code from a task |

- Every state change goes through the one transition function.
- Use what Node provides first. A new dependency is a one-way decision: name the built-in you considered and what it lacks.

## 8. Contracts and data

- `docs/reference/` is a contract: the config and the record formats. Change the document first, in its own commit, then the code.
- Tests fail when the program and a contract differ.
- Use snake_case for every name outside the code: record fields, state values, error codes, config keys and JSON output. A record type in the code uses the same field names, so nothing is renamed on the way.
- An error code is `error.<scope>.<subject>.<reason>`: exactly three parts after `error`, for example `error.execution.limit.time`. Values go in `detail`, never in the code.
- Never shorten a field name in one place, for example `deps` for `dependencies`.
- Add a stored field only when it cannot be computed from other records, or when computing it costs too much. Say why in the plan.
- A closed set of values is one enum in the code.
- Keep no backward compatibility before the first release.

## 9. Git

- One branch and one pull request for each task: `kanthord/<project>/<task>`. Other work uses `<type>/<name>`, for example `docs/config`. Never commit to `main` directly, unless the owner asks for it.
- Before new work, run `git status --short`. When there are changes you did not make, find out what they are and ask. Never stash or discard them on your own.
- Stage exact paths. Never use `git add -A`.
- A commit subject is `<type>(<scope>): <subject>` in the present tense. The scope is optional. The types are `feat`, `fix`, `docs`, `style`, `refactor`, `test` and `chore`.
- Commit a test together with the code that makes it pass.
- Temporary files go in `.dev/`, which git ignores.

## 10. Epics

- [.agents/plan](.agents/plan/README.md) has the epics, their order and their goals.
- Build the smallest version that works end to end, then add one epic on top of it.
- Never start an epic before the one below it is verified.
- Build only what the current epic needs.
