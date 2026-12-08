# Slice 1: file-based contract

Status: ruled by the human. Built, in pull request #8. Changed after the DbC check of issue #19: see "Ruled after the DbC check". Changed after the batch quiz of 2026-12-08 (issue #37): see R58.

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
| R48 | Ruled by the human on 2026-12-08, in the review of pull request #20. A repository host is refused when the URL parser would rewrite it: an upper case letter, a default port and an empty port. `git@GitHub.com:...` is refused. An upper case letter in a host is refused in every form, also in the SSH forms, where the URL parser keeps it. |
| R49 | Ruled by the human on 2026-12-08, in the review of pull request #20. A directory of the layout that cannot be read is the error `error.directory.<input\|output\|file>.unreadable`, with the system code as its reason. |
| R50 | Ruled by the human on 2026-12-08, after the first weekly DbC report (issue #23). Sanitize first, then refuse what is still invalid (plan ruling 48). The reader and the writer remove whitespace at both ends of every text value, a blank line around the text of a section, whitespace around a section heading and a byte order mark at the start of a file. They refuse only what is still invalid after that. |
| R51 | Ruled by the human on 2026-12-08. A CRLF line ending is read as LF, in a file and in the text of a section, by R50. This changes the part of R26 that refused it. A carriage return with no line feed after it is still refused. The writer writes LF. |
| R52 | Ruled by the human on 2026-12-08. A token in the query of a URL is accepted as it is. No check can tell it from another value of a query, and a refusal of every query would break an ordinary link. The giver keeps a credential out of a URL. |
| R53 | Ruled by the human on 2026-12-08. An integer column takes every form that YAML reads as that integer, for example `1.0` and `0x1` for 1. The value in memory and in the database is the same integer. |
| R54 | Ruled by the human on 2026-12-08. The `## Error` section of an execution follows the rule of every section: no line that Markdown reads as a level 2 heading. The client replaces such a line before it writes the record, and keeps the text as it was in a file that an evidence links. An execution gets no link of its own. |
| R55 | Ruled by the human on 2026-12-08. A file under `output/file/` that no evidence links is refused, because everything in `output/` is published (plan ruling 47) and a file that no record names is a file that nobody reviewed. A file under `file/<execution id>/` is accepted while that execution has no `ended_at`: the client writes the file first, then the evidence record that links it. |
| R56 | Ruled by the human on 2026-12-08. A level 1 heading inside the text of a section is accepted. A line that starts with `# ` is common in a real text, for example a comment of a shell script. Only a level 2 heading is refused there. |
| R57 | Ruled by the human on 2026-12-08. The file-based contract will be organized by table, then record, then column file: `<table>/<id>/record.md`, and `runtime.json` for the runtime columns of a task. `status` moves to `runtime.json`. Issue #28 does it, in its own pull request. Until it merges, the layout of this document stands. |
| R58 | Ruled by the human on 2026-12-08, after the batch quiz (issue #37). `completed` and `discarded` are the terminal statuses: no move leaves them. A completed execution is the last execution of its task: `validate` refuses each execution that follows one, with `error.directory.execution.after_completed` on the later execution. A completed task is never reopened: a correction is a new task. `validate` cannot refuse an execution after a discard yet, because the status in `input/` does not change and so does not show when the discard happened. Issue #28 rules that part, with the status in `runtime.json`. |

## Ruled after the DbC check

The DbC check of issue #19 found clauses of this document that the code did not keep, and places where the document did not decide. The human ruled each row, R35 to R47, on 2026-12-08, with the approval of pull request #20. Where two forms were possible, the row takes the stricter one, because a reader that refuses more can be relaxed later without a change to a file that exists. R50 comes first: a row refuses only what is still invalid after the value is sanitized.

| # | Ruling |
| - | ------ |
| R35 | A section column holds a text or no value. The blank lines before the text and the whitespace after it are removed (R50). What is left has a character that is not whitespace, no carriage return on its own (R51) and no NUL character. `""` is not a value in memory, as an empty section is not a text in a file. |
| R36 | The client writes an evidence record first, and then replaces the execution record that lists it. While an execution has no `ended_at`, an evidence of that execution that it does not list yet is accepted. A name in `output/` that starts with a dot is ignored, so that the client can replace a record by a rename. |
| R37 | Only the last execution can be without `ended_at`. An execution does not start before the execution before it ended. |
| R38 | A check reads the text that is stored and used, and not a form that a parser rewrote. This holds for a repository address, for a URL and for a link. Whitespace at both ends is removed first, and the stored text has none (R50). A change of a letter or of a path is not sanitizing: R48 refuses it. |
| R39 | A URL in `externals` and in `link` holds no user name and no password. |
| R40 | An evidence links only a file under `file/<execution id>/` of its own execution. `input/` and `output/` are not symbolic links, and no symbolic link sits under `output/file/`. |
| R41 | A verification evidence needs no link and no content, because its result is in `verification`. The output of a command goes to a file under `file/<execution id>/` that the evidence links. The `content` section is for a short text. |
| R42 | `exit_code` is from 0 to 255. A command that a signal killed is recorded as 128 plus the number of the signal. An execution with an error has an `ended_at`. The `evidence` list is in the order of the ids. A time is at most 8640000000000000, the last moment of a date. |
| R43 | A name and a command are one line with no control character. Whitespace at both ends is removed first (R50), so two commands that differ only there are the same command. |
| R44 | A section heading is a level 2 heading in the `#` form whose text is the name, with no other markup. Whitespace around it and a closing `##` carry no meaning (R50). A heading in the underline form and a heading with inline code are refused. A byte order mark at the start of a record file is removed (R50). A NUL character is refused. |
| R45 | An error code has exactly three parts after `error`. |
| R46 | `new task` creates `input/` itself and refuses a directory that already holds `input/`. The new task has the status `pending`. |
| R47 | `outcomeOf` reads only the evidence of its execution and refuses an execution of another task. `matchSelector` matches only a key that the label holds itself. `outcomeOf` checks its three inputs with their schemas. |

Open after the check:

- How the status of a task relates to its executions. Issue #28 rules it, with the new layout of R57.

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
- The client writes an evidence record first, and then replaces the execution record that lists it. A reader accepts an evidence that a running execution does not list yet. The client replaces a record by a rename. A name in `output/` that starts with a dot is ignored, so the temporary file has a place.
- A task directory holds every execution of its task. At most one execution runs at a time. The order of the ids is the order of the attempts. Only the last execution can run, and an execution does not start before the execution before it ended. No execution follows one that ended as `completed`.
- A worker puts the files of an attempt under `file/<execution id>/`, so that two attempts never write the same file. An evidence links only a file of its own execution.
- `input/` and `output/` are directories and not symbolic links. No symbolic link sits under `output/file/`.
- Each file under `output/file/` is linked by an evidence. The client writes the file first, then the evidence record that links it, so a file under `file/<execution id>/` with no evidence yet is accepted while that execution runs.

## The record file

One Markdown file is one row of a table (plan ruling 29).

- The file name is `<id>.md`.
- The file uses LF line endings. A CRLF line ending is read as LF, and a byte order mark at the start of the file is removed, before the file is checked. A carriage return with no line feed after it and a NUL character are refused.
- The frontmatter is YAML. An integer column takes every form that YAML reads as that integer, for example `1.0` and `0x1` for 1. Each key is a column, except `version`. A key that appears twice is refused.
- Each long text column is a level 2 section of the body. The heading is the column name with a capital first letter: `## Requirement` is the column `requirement`. Whitespace around the heading carries no meaning. A level 2 heading in the underline form, and one whose text holds other markup such as inline code, are refused.
- The body holds every section of the record, in a fixed order, and nothing else. An empty section means no value. The text of a section starts at its first line that is not blank, with the indentation of that line, and ends at its last character that is not whitespace. In memory a text is brought to the same form, and `""` is not a text. The file is read by the rules of CommonMark, with a standard Markdown parser. A section is a level 2 heading at the top level of the body. A level 2 heading inside a fenced code block, a block quote or a list is text. Any other level 2 heading inside the text of a section is refused; the text uses every other level.
- An unknown key and an unknown section are refused. The key `__proto__` is refused in every map.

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
| `name` | frontmatter | string | `TEXT` | 1 to 200 characters, one line, with no control character. Whitespace at both ends is removed |
| `status` | frontmatter | integer | `INTEGER` | Enum, see below |
| `label` | frontmatter | map of string to string | `TEXT` with JSON | Optional |
| `bindings` | frontmatter | map of binding kind to binding | `TEXT` with JSON | Optional. The only kind is `repository`. Its value is a repository address, then `#`, then a branch, a tag or a commit. See below |
| `externals` | frontmatter | map of string to URL | `TEXT` with JSON | Optional. A key names an outside object, for example `jira`, `github.issue`, `github.pr`. A value is an `http` or `https` URL with no user name and no password. Whitespace at both ends is removed, and the rest is checked as it is written. A token in a query is not detected, so the giver keeps it out |
| `verification` | frontmatter | array of string | `TEXT` with JSON | Each item is one command: one line with no control character. Whitespace at both ends is removed. The array can be empty |
| `requirement` | section | text | `TEXT` | Not empty |
| `criterion` | section | text | `TEXT` | Not empty |

A task carries no credential. A binding names a resource, and the client uses its own credential for it (plan ruling 6).

A repository binding is parsed, and each part is validated:

- The accepted forms are the short SSH form `git@github.com:user/repo.git`, `ssh://`, `https://` and `file://`. `http://` and every other protocol are refused. An address of a Git transport helper, `<name>::<text>`, is refused.
- Whitespace at both ends of the binding is removed. The check reads the rest as it is written. An address that the URL parser would rewrite is refused, and so is an address with `\`. A host and a user name do not start with `-`. A host is written as the URL parser writes it: in lower case, with no default port and no empty port.
- The parser returns the protocol, the user, the host, the port, the path and the position.
- An address with a password is refused, also when the password is empty. An `https://` address with a user name is refused, because a token can hide there.
- An address with a query is refused. Every segment of the path is present, and none is `.` or `..`.
- The position after `#` is required. It follows the rules of a Git reference name. A test checks that the parser refuses each position that `git check-ref-format` refuses. It does not start with `-`, so that Git never reads it as an option. The same holds for the address.

| Value | Status | Side | Meaning |
| ----- | ------ | ---- | ------- |
| 0 | `pending` | start | The task exists and no worker can take it yet. |
| 1 | `available` | success | A worker can take the task. |
| 2 | `executing` | success | One worker holds the task. |
| 3 | `completed` | success | The task is done. |
| -1 | `blocked` | error | A blocker stops the task until someone resolves it. |
| -2 | `paused` | error | A human stopped the task for now. |
| -3 | `discarded` | error | The task will not be done. |

`completed` and `discarded` are the terminal statuses: no move leaves them. A completed task is never reopened. A correction is a new task.

The status in `input/` is the status at the moment the giver wrote the task. The client cannot write `input/`, so an outcome does not change the file. Issue #28 moves the status to a file that can change (R57), and relates it to the executions.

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
| `started_at` | frontmatter | integer | `INTEGER` | Epoch milliseconds, at most 8640000000000000. Not before `ended_at` of the execution before this one |
| `ended_at` | frontmatter | integer | `INTEGER` | Optional. Epoch milliseconds, not before `started_at`. Absent while the attempt runs |
| `evidence` | frontmatter | array of string | `TEXT` with JSON | The id of each evidence of this execution, in the order of their creation, which is the order of the ids. An id appears once. It can be empty |
| `error` | section | text | `TEXT`, can be `NULL` | Why the attempt broke. It can hold a stack trace. Empty when the attempt did not break. An execution with an error has an `ended_at`. The client replaces a line that Markdown reads as a level 2 heading, and keeps the text as it was in a file that an evidence links |

The only section is `## Error`. It always appears, and it is empty when the attempt did not break.

### Evidence

An evidence is one piece of proof. Every evidence has a name, and a link, a content that is not empty, or both. An evidence that checks the task also holds one map that is named after its kind. A verification evidence can have neither a link nor a content, because its result is in the map.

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
link: file/execution_01KBTWF0D9S6E3P1R8T4G5QWNB/session.jsonl
---

## Content
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `evidence_<ulid>`, equal to the file name |
| `execution_id` | frontmatter | string | `TEXT` | The id of an execution in `output/` |
| `name` | frontmatter | string | `TEXT` | 1 to 200 characters, one line, with no control character. Whitespace at both ends is removed |
| `link` | frontmatter | string | `TEXT` | Optional. An `http` or `https` URL with no user name and no password, or a path under `output/file/` of a regular file that exists. The path starts with `file/<execution id>/` of the execution of the evidence. No part of the path is a symbolic link, `.` or `..` |
| `verification` | frontmatter | map | `TEXT` with JSON | Optional. `command`, `exit_code` and `duration_ms` of one command of the task. `exit_code` is from 0 to 255, and a command that a signal killed is recorded as 128 plus the number of the signal. An execution holds at most one verification evidence for each command |
| `content` | section | text | `TEXT`, can be `NULL` | The text of the evidence. It can be empty. The output of a command goes to a file that the evidence links, because a line that Markdown reads as a level 2 heading cannot be in a section |

## The outcome of an execution

The package exports one function that computes the outcome, so that the client, the evaluation and the server decide the same way.

- A verification evidence passes when its `exit_code` is 0.
- The outcome is `completed` when `ended_at` is set, the `## Error` section is empty, and each command of the task has one verification evidence that passes.
- The outcome is `blocked` in every other case with `ended_at` set.
- An execution without `ended_at` has no outcome yet.
- The outcome of the task is the outcome of its last execution.
- Only the last execution of a task can have the outcome `completed`. `validate` refuses each execution that follows a completed one. The function computes the outcome of one execution and does not check this.
- With an empty verification list, the outcome is `completed` when `ended_at` is set and the `## Error` section is empty.
- The function reads only the evidence of the execution. It refuses an execution of another task. It checks its three inputs with their schemas, and refuses a row that a schema refuses.

## Label and selector

- A label is a key and a value on a task. A selector is a map of keys to values that a worker sends.
- A selector matches a task when the task holds every pair of the selector. An empty selector matches every task. A key counts only when the label holds it itself.
- The package exports the match as one function, so that the client and the server decide the same way.
- Kubernetes also has set-based selectors (`In`, `NotIn`, `Exists`). This slice leaves them out.

## Errors

- An error is an instance of the `Error` class. No function returns a second value that holds an error.
- `KanthordError` extends `Error`. It is the base of every error of KanthorD. Each kind of error extends it: `RecordFormatError`, `RecordValueError`, `RecordLinkError`, `DirectoryLayoutError`, `ConventionError`.
- The message of an error is its code. A code is scoped: `error.<scope>.<name>.<reason>`, for example `error.task.id.malformed_pattern`. It has exactly these three parts after `error`. A client uses the code as the key of its translation.
- The data of one error is in its `detail`, for example the file and the path of the column. The detail is never part of the code.
- A reader that finds several errors throws one `AggregateError` that holds them. Its message is a code too.
- A code that does not have the scoped form is refused when the error is created.

## Commands

- `validate <directory>` reads a task directory. It checks `input/` always and `output/` when an execution exists. It prints one line for each error, with the file and the error code, and exits with 1 when it finds an error. It also prints one line for each execution with its outcome, and the outcome of the task. A path that is not what the layout expects is an error with a code, and never a stack trace. A directory that cannot be read is `error.directory.<input|output|file>.unreadable`.
- `new task <directory>` creates `input/` and writes `input/task_<ulid>.md` with a new id, the status `pending` and empty sections, so that a human or an agent does not write a ULID by hand. It refuses a directory that already holds `input/`, so two commands at the same time write one task.
- A command line that a command does not know gets the usage text and the exit code 2.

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
| 13d | An execution after one that ended as `completed`: the later one `blocked`, running or `completed` | refused |
| 14 | A verification evidence whose command is not a command of the task | refused |
| 15 | An evidence with no link and an empty content | refused |
| 16 | An evidence link to a file that does not exist, or to a path outside `output/file/` | refused |
| 17 | A level 2 heading inside a fenced code block of a section | accepted |
| 18 | An ended execution where each command has a verification evidence with exit code 0 | outcome `completed` |
| 19 | An ended execution where one command exited with 1, or one command has no evidence, or the `## Error` section is not empty | outcome `blocked` |
| 20 | An ended execution of a task with an empty verification list and an empty `## Error` section | outcome `completed` |
| 21 | Each ruling R35 to R47 of the DbC check: one accepted or refused case for each sentence that the ruling adds | as the ruling says |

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
