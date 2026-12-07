# Slice 1: file-based contract

Status: ruled by the human. Built, in pull request #8.

## Result

The contract between server and client exists as record files. A command says whether a task directory follows the contract, and reports each error by its code. Slice 3 (worker and client) reads and writes these files. The server later stores the same records in its database and carries them over its API.

## Scope

In scope:

- `contracts/`, the first workspace package: zod schemas, the reader and the writer of a record file, the match of a selector against a label, the outcome of an execution.
- Three records: `task`, `execution` and `evidence`.
- The layout of a task directory.
- Two commands: `validate` and `new task`.
- Example task directories.
- Tests that enforce plan rulings 26 to 28 on every schema.

Out of scope:

- Dependencies between tasks. They arrive with the server slice that decides eligibility.
- The moves between task statuses, except the outcome of an execution.
- Handoff (plan ruling 10).
- A live event stream of a run. Slice 3 adds it.
- Everything that exists only with a server: API, MCP tools, tokens, leases, registration.

## Ruled so far

| # | Ruling |
| - | ------ |
| R1 | The task is in `input/`. What the client writes is in `output/`. |
| R2 | A task matches a worker by label and selector, as in Kubernetes. No kind column exists. Keys and values follow the label syntax of Kubernetes. The selector is equality-based. |
| R3 | A task has `bindings` for its mandatory resources and `externals` for outside objects that are optional or used at run time. `bindings` is a map from the binding kind to the binding. The first kind is `repository`. |
| R4 | A task can be executed several times. An evidence holds arbitrary data: a link or a large text. |
| R5 | The task status values are `pending`, `available`, `executing`, `blocked`, `paused`, `completed`, `discarded`, with the meanings in the table below. |
| R6 | Every `_at` column is in epoch milliseconds. |
| R7 | The verification list of a task can be empty. |
| R8 | The key of the contract version is `version`. The word `revision` is kept for a version of a resource (plan ruling 38). |
| R9 | The dependencies `yaml` 2.9.1 and `ulid` 3.0.2 are approved. Node has no YAML parser. `ulid` is the official implementation of the ULID specification and is small, so it is preferred over a hand-written ULID. |
| R10 | The delegation table gets the row `contracts/` at level 2. |
| R11 | An execution has no status. The verification decides by program: when it passes, the task is `completed`; otherwise the task is `blocked`. |
| R12 | A task has the sections `## Requirement` and `## Criterion`. |
| R13 | The client writes two records: `execution` and `evidence`. |
| R14 | An execution that broke holds a `## Error` section. The text can be large, for example a stack trace. |
| R15 | A repository binding is one string: the Git address, then `#`, then the position. For example `git@github.com:user/repo.git#main`, `git@github.com:user/repo.git#v1.0.0`, `git@github.com:user/repo.git#abc123`. |
| R16 | The large text of an evidence is the column `content`, in the section `## Content`. |
| R17 | The position after `#` in a repository binding is required. |
| R18 | The end of an execution is the column `ended_at`. |
| R19 | An execution links its evidence records by the column `evidence`, an array of evidence ids. The result of a verification command is an evidence. |
| R20 | An evidence that checks the task holds one map that is named after its kind. The only kind in this slice is `verification`. No `kind` column and no status column exist. |
| R21 | The link between execution and evidence goes both ways: the execution lists its evidence ids, and each evidence holds `execution_id`. |
| R22 | An execution holds no copy of the command list. The task is the state of what to do, and the execution is the result at run time. |
| R23 | Every section of a record always appears. An empty section means no value, and it is `NULL` in the database. An empty `## Error` means no error. |
| R24 | A task does not hold the same command twice. The schema of the task refuses it. |
| R25 | A task directory allows several executions of its task. `output/` is flat: every execution record and every evidence record sits side by side, linked by id. |
| R26 | From the review of pull request #8: a URL in `link` and in `externals` is an `http` or `https` URL. A link to a file never resolves through a symbolic link. An execution lists an evidence id once and holds at most one verification evidence for each command. A record file uses LF line endings. |
| R27 | An error is an instance of the `Error` class and of a class that extends it. No second value holds an error. |
| R28 | The message of an error is a scoped code, for example `error.task.id.malformed_pattern`. A client uses it as the key of its translation. |
| R29 | Data stays out of an error code. A file name, a key or a position is in the `detail` of the error. A nested column reports under its top-level column. |
| R30 | `TaskStatus` is a constant object with a union type, not an `enum`. The values are grouped: `pending` 0, the success side positive (`available` 1, `executing` 2, `completed` 3), the error side negative (`blocked` -1, `paused` -2, `discarded` -3). |
| R31 | A repository address takes the short SSH form, `ssh://`, `https://` or `file://`. `http://` and an address with a password are refused. |
| R32 | A validation parses its text and checks the parts. A regular expression is used only when no other way exists, under the marker comment of the regular expression lint. |
| R33 | A record file is read by a standard Markdown parser: `mdast-util-from-markdown` 2.1.0, `micromark-extension-frontmatter` 2.0.0 and `mdast-util-frontmatter` 2.0.1. They add 47 packages to the lock file in total. |
| R34 | The human approved the security rules of the repository address: no user name in an `https://` address, no query, no address and no position that starts with `-`, and a position that follows the rules of a Git reference name. |

## The task directory

```
<directory>/
  input/
    task_<ulid>.md           one task record
  output/
    execution_<ulid>.md      one execution record for each attempt
    evidence_<ulid>.md       one record for each evidence
    file/                    files that an evidence links to
```

- The giver writes `input/` before the client starts. The client never writes there. The container mounts it read-only (plan ruling 22).
- The client writes `output/`. For each attempt it writes one execution record when the work starts and replaces it when the work ends. An attempt is over when `ended_at` is set.
- A task directory holds every execution of its task. At most one execution runs at a time. The order of the ids is the order of the attempts.
- A worker puts the files of an attempt under `file/<execution id>/`, so that two attempts never write the same file.

## The record file

One Markdown file is one row of a table (plan ruling 29).

- The file name is `<id>.md`.
- The file uses LF line endings. A CRLF line ending is refused.
- The frontmatter is YAML. Each key is a column, except `version`. A key that appears twice is refused.
- Each long text column is a level 2 section of the body. The heading is the column name with a capital first letter: `## Requirement` is the column `requirement`.
- The body holds every section of the record, in a fixed order, and nothing else. An empty section means no value. The file is read by the rules of CommonMark, with a standard Markdown parser. A section is a level 2 heading at the top level of the body. A level 2 heading inside a fenced code block, a block quote or a list is text. Any other level 2 heading inside the text of a section is refused; the text uses level 3 and deeper.
- An unknown key and an unknown section are refused.

### Task

```markdown
---
version: 1
id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
name: Add a health endpoint
status: 1
label:
  worker: coder
  language: typescript
bindings:
  repository: git@github.com:kanthorlabs/example.git#main
externals:
  github.issue: https://github.com/kanthorlabs/example/issues/12
verification:
  - pnpm run check
  - pnpm run test:health
---

## Requirement

The server answers `GET /health` with status 200 and the body `{"status":"ok"}`.

## Criterion

The endpoint needs no token. The existing endpoints keep their behaviour.
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `task_<ulid>`, equal to the file name |
| `name` | frontmatter | string | `TEXT` | 1 to 200 characters, one line |
| `status` | frontmatter | integer | `INTEGER` | Enum, see below |
| `label` | frontmatter | map of string to string | `TEXT` with JSON | Optional |
| `bindings` | frontmatter | map of binding kind to binding | `TEXT` with JSON | Optional. The only kind is `repository`. Its value is a repository address, then `#`, then a branch, a tag or a commit. See below |
| `externals` | frontmatter | map of string to URL | `TEXT` with JSON | Optional. A key names an outside object, for example `jira`, `github.issue`, `github.pr`. A value is an `http` or `https` URL |
| `verification` | frontmatter | array of string | `TEXT` with JSON | Each item is one command. The array can be empty |
| `requirement` | section | text | `TEXT` | Not empty |
| `criterion` | section | text | `TEXT` | Not empty |

A task carries no credential. A binding names a resource, and the client uses its own credential for it (plan ruling 6).

A repository binding is parsed, and each part is validated:

- The accepted forms are the short SSH form `git@github.com:user/repo.git`, `ssh://`, `https://` and `file://`. `http://` and every other protocol are refused.
- An address with a password is refused. An `https://` address with a user name is refused, because a token can hide there.
- An address with a query is refused. Every segment of the path is present, and none is `.` or `..`.
- The position after `#` is required. It follows the rules of a Git reference name. It does not start with `-`, so that Git never reads it as an option. The same holds for the address.

| Value | Status | Side | Meaning |
| ----- | ------ | ---- | ------- |
| 0 | `pending` | start | The task exists and no worker can take it yet. |
| 1 | `available` | success | A worker can take the task. |
| 2 | `executing` | success | One worker holds the task. |
| 3 | `completed` | success | The task is done. |
| -1 | `blocked` | error | A blocker stops the task until someone resolves it. |
| -2 | `paused` | error | A human stopped the task for now. |
| -3 | `discarded` | error | The task will not be done. |

### Execution

One execution is one attempt of one worker at one task. The record says when the attempt ran and which evidence it produced.

```markdown
---
version: 1
id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
task_id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
started_at: 1765094400000
ended_at: 1765095240000
evidence:
  - evidence_01KBTWG4M7A2C9X6V3B8N5K1ZD
  - evidence_01KBTWG9Q2F8H4J7M1P6R3T5WY
  - evidence_01KBTWGF5N1D7S3K9M2X8C4VBA
---

## Error
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `execution_<ulid>`, equal to the file name |
| `task_id` | frontmatter | string | `TEXT` | The id of the task in `input/` |
| `started_at` | frontmatter | integer | `INTEGER` | Epoch milliseconds |
| `ended_at` | frontmatter | integer | `INTEGER` | Optional. Epoch milliseconds, not before `started_at`. Absent while the attempt runs |
| `evidence` | frontmatter | array of string | `TEXT` with JSON | The id of each evidence of this execution, in the order of their creation. An id appears once. It can be empty |
| `error` | section | text | `TEXT`, can be `NULL` | Why the attempt broke. It can hold a stack trace. Empty when the attempt did not break |

The only section is `## Error`. It always appears, and it is empty when the attempt did not break.

### Evidence

An evidence is one piece of proof. Every evidence has a name, and a link, a content that is not empty, or both. An evidence that checks the task also holds one map that is named after its kind.

A verification evidence holds the result of one command of the task:

```markdown
---
version: 1
id: evidence_01KBTWG4M7A2C9X6V3B8N5K1ZD
execution_id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
name: pnpm run check
verification:
  command: pnpm run check
  exit_code: 0
  duration_ms: 15012
---

## Content

Checked 12 files in 4ms. No fixes applied.
```

A plain evidence holds data and no check:

```markdown
---
version: 1
id: evidence_01KBTWGF5N1D7S3K9M2X8C4VBA
execution_id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
name: Agent session
link: file/session.jsonl
---

## Content
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `evidence_<ulid>`, equal to the file name |
| `execution_id` | frontmatter | string | `TEXT` | The id of an execution in `output/` |
| `name` | frontmatter | string | `TEXT` | 1 to 200 characters, one line |
| `link` | frontmatter | string | `TEXT` | Optional. An `http` or `https` URL, or a path under `output/file/` of a regular file that exists. No part of the path is a symbolic link |
| `verification` | frontmatter | map | `TEXT` with JSON | Optional. `command`, `exit_code` and `duration_ms` of one command of the task. An execution holds at most one verification evidence for each command |
| `content` | section | text | `TEXT`, can be `NULL` | The large text of the evidence. It can be empty |

## The outcome of an execution

The package exports one function that computes the outcome, so that the client, the evaluation and the server decide the same way.

- A verification evidence passes when its `exit_code` is 0.
- The outcome is `completed` when `ended_at` is set, the `## Error` section is empty, and each command of the task has one verification evidence that passes.
- The outcome is `blocked` in every other case with `ended_at` set.
- An execution without `ended_at` has no outcome yet.
- The outcome of the task is the outcome of its last execution.
- With an empty verification list, the outcome is `completed` when `ended_at` is set and the `## Error` section is empty.

## Label and selector

- A label is a key and a value on a task. A selector is a map of keys to values that a worker sends.
- A selector matches a task when the task holds every pair of the selector. An empty selector matches every task.
- The package exports the match as one function, so that the client and the server decide the same way.
- Kubernetes also has set-based selectors (`In`, `NotIn`, `Exists`). This slice leaves them out.

## Errors

- An error is an instance of the `Error` class. No function returns a second value that holds an error.
- `KanthordError` extends `Error`. It is the base of every error of KanthorD. Each kind of error extends it: `RecordFormatError`, `RecordValueError`, `RecordLinkError`, `DirectoryLayoutError`, `ConventionError`.
- The message of an error is its code. A code is scoped: `error.<scope>.<name>.<reason>`, for example `error.task.id.malformed_pattern`. A client uses the code as the key of its translation.
- The data of one error is in its `detail`, for example the file and the path of the column. The detail is never part of the code.
- A reader that finds several errors throws one `AggregateError` that holds them. Its message is a code too.
- A code that does not have the scoped form is refused when the error is created.

## Commands

- `validate <directory>` reads a task directory. It checks `input/` always and `output/` when an execution exists. It prints one line for each error, with the file and the error code, and exits with 1 when it finds an error. It also prints one line for each execution with its outcome, and the outcome of the task.
- `new task <directory>` writes `input/task_<ulid>.md` with a new id and empty sections, so that a human or an agent does not write a ULID by hand.

## Tests, written first

`e2e/contracts.test.ts` runs the real commands.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Each example directory | accepted |
| 2 | `new task`, then `validate` after the sections are filled | accepted |
| 3 | An id of the wrong form, or an id that differs from the file name | refused |
| 4 | An unknown column, a missing column, a column of the wrong type | refused |
| 5 | A missing section, an unknown section, a section out of order, a level 2 heading inside a section | refused |
| 6 | A status outside the enum | refused |
| 7 | A label key or value outside the syntax | refused |
| 8 | An unknown binding kind, or a repository binding without `#` and a position | refused |
| 9 | A task with an empty verification list | accepted |
| 9a | A task that holds the same command twice | refused |
| 10 | Two task records in `input/` | refused |
| 11 | An execution whose `task_id` is not the task of `input/` | refused |
| 12 | An execution that lists an evidence id with no record in `output/`, or an evidence record that the execution does not list | refused |
| 13 | An evidence whose `execution_id` is not an execution of `output/` | refused |
| 13a | Two executions without `ended_at` | refused |
| 13b | An evidence that two executions list | refused |
| 13c | Two ended executions, the first `blocked` and the last `completed` | accepted, outcome `completed` |
| 14 | A verification evidence whose command is not a command of the task | refused |
| 15 | An evidence with no link and an empty content | refused |
| 16 | An evidence link to a file that does not exist, or to a path outside `output/file/` | refused |
| 17 | A level 2 heading inside a fenced code block of a section | accepted |
| 18 | An ended execution where each command has a verification evidence with exit code 0 | outcome `completed` |
| 19 | An ended execution where one command exited with 1, or one command has no evidence, or the `## Error` section is not empty | outcome `blocked` |
| 20 | An ended execution of a task with an empty verification list and an empty `## Error` section | outcome `completed` |

A unit test covers the match of a selector against a label: every pair present, one pair absent, one value different, an empty selector.

A second test enforces the plan rulings on every record schema of the package:

- Every name is in snake_case (ruling 26).
- Every `id` and every `<name>_id` has the form `<entity>_<ulid>` (ruling 27).
- Every `status` is an integer enum. No column is a boolean. Every column that ends with `_at` is an integer (ruling 28).

Ruling 32 (singular names) is not part of this test. The singular name lint enforces it for the whole repository.

## Steps

1. The human rules every decision. Done.
2. Write `e2e/contracts.test.ts`, the selector test and the ruling test. They fail.
3. Add the package, the schemas, the reader, the writer and the commands until all cases pass.
4. Add the example directories.
5. Report in the shape of `AGENTS.md` rule 8 and open the pull request.

## Done when

- `pnpm run check` passes with the new tests.
- The pull request passes the GitHub Actions workflow.
- The human approved the contract.
