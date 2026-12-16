# Slice 1: file-based contract

Status: ruled by the human. Built, in pull request #8. Changed after the DbC check of issue #19: see "Ruled after the DbC check". Changed after the batch quiz of 2026-12-08 (issue #37): see R58. Changed by issue #28: the layout by table, record and column file, and the state machine of the status. See "Ruled with issue #28". Changed by issue #119: the executions and the evidence of a task sit inside the directory of that task. See "Ruled with issue #119".

## Result

The contract between server and client exists as record files. A command says whether a root follows the contract, and reports each error by its code. Slice 3 (worker and client) reads and writes these files. The server later stores the same records in its database and carries them over its API.

## Scope

In scope:

- `contracts/`, the first workspace package: zod schemas, the reader and the writer of a record file, the match of a selector against a label, the outcome of an execution.
- Three records: `task`, `execution` and `evidence`.
- The layout of a root.
- The runtime file of a task, which holds its status.
- The moves between task statuses: the table of moves, the move function, and the check of the pair of a status and the executions.
- Two commands: `validate` and `new task`.
- Example roots.
- Tests that enforce plan rulings 26 to 28 on every schema.

Out of scope:

- Dependencies between tasks. They arrive with the server slice that decides eligibility.
- A program that makes a move. The worker of slice 3 is the first writer of a move.
- Handoff (plan ruling 10).
- A live event stream of a run. Slice 3 adds it.
- Everything that exists only with a server: API, MCP tools, tokens, leases, registration.

## Ruled so far

| # | Ruling |
| - | ------ |
| R1 | A record is under the directory of its table: `task/`, `execution/` or `evidence/`. Changed by issue #28 (R57): the first form was `input/` for the task and `output/` for what the client writes. A path depends on the table, and not on who writes the record. Changed by R81: the tables `execution/` and `evidence/` sit inside the record directory that owns them. |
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
| R13 | The worker writes two records: `execution` and `evidence` (plan ruling 49). |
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
| R25 | A root allows several executions of each task. A table directory is flat: `execution/` holds the executions of every task and `evidence/` holds the evidence of every execution, side by side, linked by id. Changed by R81: the place is `task/<task id>/execution/<execution id>/`. |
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
| R49 | Ruled by the human on 2026-12-08, in the review of pull request #20. A directory or a file of the layout that cannot be read is the error `error.directory.<task\|execution\|evidence\|record\|runtime\|file>.unreadable`, with the system code as its reason. |
| R50 | Ruled by the human on 2026-12-08, after the first weekly DbC report (issue #23). Sanitize first, then refuse what is still invalid (plan ruling 48). The reader and the writer remove whitespace at both ends of every text value, a blank line around the text of a section, whitespace around a section heading and a byte order mark at the start of a file. They refuse only what is still invalid after that. |
| R51 | Ruled by the human on 2026-12-08. A CRLF line ending is read as LF, in a file and in the text of a section, by R50. This changes the part of R26 that refused it. A carriage return with no line feed after it is still refused. The writer writes LF. |
| R52 | Ruled by the human on 2026-12-08. A token in the query of a URL is accepted as it is. No check can tell it from another value of a query, and a refusal of every query would break an ordinary link. The giver keeps a credential out of a URL. |
| R53 | Ruled by the human on 2026-12-08. An integer column takes every form that YAML reads as that integer, for example `1.0` and `0x1` for 1. The value in memory and in the database is the same integer. |
| R54 | Ruled by the human on 2026-12-08. The `## Error` section of an execution follows the rule of every section: no line that Markdown reads as a level 2 heading. The client replaces such a line before it writes the record, and keeps the text as it was in a file that an evidence links. An execution gets no link of its own. Since R75 of slice 3 the client writes `## Error` as an error code and a detail of one line of JSON, so it never needs the replacement: R54 stays the rule of a reader. |
| R55 | Ruled by the human on 2026-12-08. A file under `execution/<execution id>/file/` that no evidence links is refused, because every file of an execution is published (plan ruling 47) and a file that no record names is a file that nobody reviewed. The file is accepted while that execution has no `ended_at`: the worker writes the file first, then the evidence record that links it. Changed by R81: the place is `task/<task id>/execution/<execution id>/`. |
| R56 | Ruled by the human on 2026-12-08. A level 1 heading inside the text of a section is accepted. A line that starts with `# ` is common in a real text, for example a comment of a shell script. Only a level 2 heading is refused there. |
| R57 | Ruled by the human on 2026-12-08. The file-based contract is organized by table, then record, then column file: `<table>/<id>/record.md`, and `runtime.json` for the runtime columns of a task. `status` is in `runtime.json`. Issue #28 built it, and it replaced the layout of `input/` and `output/`. |
| R58 | Ruled by the human on 2026-12-08, after the batch quiz (issue #37). `completed` and `discarded` are the terminal statuses: no move leaves them. A completed execution is the last execution of its task: `validate` refuses each execution that follows one, with `error.directory.execution.after_completed` on the later execution. A completed task is never reopened: a correction is a new task. `validate` refuses the status `discarded` with a running execution and with a last execution that ended as `completed` (R61). No file holds the time of a move, so `validate` cannot tell an execution that ended as `blocked` before the discard from one after it. |

## Ruled after the DbC check

The DbC check of issue #19 found clauses of this document that the code did not keep, and places where the document did not decide. The human ruled each row, R35 to R47, on 2026-12-08, with the approval of pull request #20. Where two forms were possible, the row takes the stricter one, because a reader that refuses more can be relaxed later without a change to a file that exists. R50 comes first: a row refuses only what is still invalid after the value is sanitized.

| # | Ruling |
| - | ------ |
| R35 | A section column holds a text or no value. The blank lines before the text and the whitespace after it are removed (R50). What is left has a character that is not whitespace, no carriage return on its own (R51) and no NUL character. `""` is not a value in memory, as an empty section is not a text in a file. |
| R36 | The worker writes an evidence record first, and then replaces the execution record that lists it. While an execution has no `ended_at`, an evidence of that execution that it does not list yet is accepted. A name that starts with a dot is ignored in a table directory and in a record directory, and not under `file/`. So a writer replaces a file by a rename, and makes a new record directory under a dot name and renames it. |
| R37 | Only the last execution can be without `ended_at`. An execution does not start before the execution before it ended. |
| R38 | A check reads the text that is stored and used, and not a form that a parser rewrote. This holds for a repository address, for a URL and for a link. Whitespace at both ends is removed first, and the stored text has none (R50). A change of a letter or of a path is not sanitizing: R48 refuses it. |
| R39 | A URL in `externals` and in `link` holds no user name and no password. |
| R40 | An evidence links only a file under `execution/<execution id>/file/` of its own execution. A table directory, a record directory and `file/` are not symbolic links, and no symbolic link sits under `file/`. Changed by R81: the place is `task/<task id>/execution/<execution id>/`. |
| R41 | A verification evidence needs no link and no content, because its result is in `verification`. The output of a command goes to a file under `execution/<execution id>/file/` that the evidence links. The `content` section is for a short text. Changed by R81: the place is `task/<task id>/execution/<execution id>/`. |
| R42 | `exit_code` is from 0 to 255. A command that a signal killed is recorded as 128 plus the number of the signal. An execution with an error has an `ended_at`. The `evidence` list is in the order of the ids. A time is at most 8640000000000000, the last moment of a date. |
| R43 | A name and a command are one line with no control character. Whitespace at both ends is removed first (R50), so two commands that differ only there are the same command. |
| R44 | A section heading is a level 2 heading in the `#` form whose text is the name, with no other markup. Whitespace around it and a closing `##` carry no meaning (R50). A heading in the underline form and a heading with inline code are refused. A byte order mark at the start of a record file is removed (R50). A NUL character is refused. |
| R45 | An error code has exactly three parts after `error`. |
| R46 | `new task` creates `task/` itself when the root has none. The new task has the status `pending`. Changed by issue #28 (R65): the command adds a task to a root that already holds one, where it refused a second task before. |
| R47 | `outcomeOf` reads only the evidence of its execution and refuses an execution of another task. `matchSelector` matches only a key that the label holds itself. `outcomeOf` checks its three inputs with their schemas. |

Closed after the check:

- How the status of a task relates to its executions. Issue #28 ruled it: see R61 to R64 and "The status of a task".

## Ruled with issue #28

The human ruled R59 to R65 on 2026-12-08, in issue #28, and R76, R78, R79 and R80 on the same day, after the DbC check of the pull request of that issue. The other rows are proposed with that pull request, and each one says so: R66 to R71, R72 to R75 from the DbC check, and R77. They are level 2, and the human rules them with the approval of that pull request.

| # | Ruling |
| - | ------ |
| R59 | A directory under the root is one table. A record directory is one row, and its name is the primary key. A file in a record directory holds a group of columns. A root for one run holds one task, and a full export of the database holds many: one layout serves both. Markdown is used where a column holds a long text, and JSON where a program writes plain values. This changes plan ruling 29 from one Markdown file to one directory for one row of a table. |
| R60 | The content of `runtime.json` is `version`, `status`, and `worker_id` and `visible_at` while a worker holds the task, for example `{"version": 1, "status": 0}`. `status` is the integer of R30. `version` is the version of the contract. The file holds no `id`: the record directory names the task. An unknown key is refused. Every task has one, and a task without it is refused. It has two writers: the worker writes it for its moves, and the giver for its own. An execution has no `runtime.json`. The time of a heartbeat is `heartbeat_at` of the execution (R81 and R103 of slice 3). Changed by R103 of slice 3, in layer 3d. From layer 3g the file also holds the required key `message`, the list of the messages that wait for an execution, an empty list when none waits (R40 and R154 of slice 3), for example `{"version": 1, "status": 0, "message": []}`. |
| R61 | A link of an evidence to a file is a path from the root: `execution/<execution id>/file/<path>`, with the execution of the evidence. The value alone finds the file after an export, with no second column. The rules of R26, R40 and R41 stay. Changed by R79: the link is a `file://` URL, and its path is still the path from the root. Changed by R81: the place is `task/<task id>/execution/<execution id>/`. |
| R62 | The status follows a state machine. One table of moves is the rule for a write and the rule for `validate`. A file shows a state and not a move, so `validate` checks that the pair of the status and the executions of the task can be reached by the moves. |
| R63 | A write of a status calls one move function, and the server calls the same function. The function refuses a move that is not in the table of moves, and a move whose result is a pair that `validate` refuses. So a human cannot resume or discard a paused task while its execution runs, and not after it ended as `completed`. `validate` does not accept `available` with a running execution, because a second worker could then take the task, against plan ruling 18. |
| R64 | A worker that finds `paused` stops its agent, ends its execution and makes no move. When a pause arrives after the execution ended as `completed`, the finished execution wins: the worker moves `paused` to `completed`. An execution starts only when the status is `executing`, no execution runs, and the last execution did not end as `completed`. |
| R65 | `validate <root>` accepts a root with one task or more. It prints one line for each task with its status, and after it one line for each execution of that task. The line `Outcome:` is gone, because the status holds it and `validate` checks the pair. `new task <root>` adds one task to the root, and accepts a root that already holds a task. This changes R46. The rules of the executions (R25, R37, R58) hold for each task, and not for the root. |
| R66 | Proposed. The error codes. The part after `directory` names the table, or `record`, `runtime` or `file`, and no longer `input` or `output`. `error.directory.task.missing` takes the place of `error.directory.input.missing` and `error.directory.task.not_single`. `error.<entity>.id.file_name_mismatch` becomes `error.<entity>.id.directory_name_mismatch`. `unknown_file` becomes `unknown_name`. An execution of a task that the root does not hold is `error.execution.task_id.unknown`. A task without `runtime.json` is `error.directory.runtime.missing`. A value of `runtime.json` reports under the entity `task`, for example `error.task.status.unknown_value`, and a file that is not a JSON map is `error.task.runtime.malformed`. A pair that cannot be reached is `error.task.status.unreachable`. A move that the function refuses is `error.task.move.<unknown\|other_mover\|unreachable_start\|unreachable\|invalid>`, of the new class `StatusMoveError`. |
| R67 | Proposed. The move function also takes the mover, `giver` or `worker`, and refuses a move of the other mover. |
| R68 | Proposed. `new task` prints the path of the new `record.md`. |
| R69 | Proposed. The terms `root`, `record directory`, `runtime file`, `giver` and `move` enter `docs/vocabulary.md`. The term for the directory of one task leaves it, because a reader would now take it for `task/`. |
| R70 | Proposed. The move function also refuses a move that starts from a pair that `validate` refuses, for example `blocked` to `available` for a task with no execution. Issue #28 names only the pair of the result. The stricter form is taken, because a function that refuses more can be relaxed later. |
| R71 | Proposed. `runtime.json` follows the rules of a record file where they apply: a key that appears twice is refused, and a byte order mark at the start is removed (R50). |
| R72 | Proposed. A name of the layout counts as the directory lists it, character for character. `TASK/` is not `task/`, and a link names its file in the same case and in the same Unicode form. So a root gets one answer on every machine, also on a file system that takes two such names for one. `new task` refuses a root that holds `task/` under another form of the name. Ruled by the human on 2026-12-13, in issue #117 (F17 of the weekly DbC report): `new task` refuses on every file system, before it creates `task/`, a root that holds a name other than `task` that is `task` when the case is ignored, by Unicode case folding, for example `TASK`, `Task` and `taſk`. The code stays `error.directory.task.not_created` with the reason `EEXIST`, as on a file system that takes the two names for one. The reason: a root that `new task` made beside `TASK/` on Linux loses its task when it is copied to macOS, where the two directories merge into `TASK/`. `validate` does not change: an unknown name in the root stays ignored. |
| R73 | Proposed. Under `file/` only a regular file and a directory are accepted. Anything else, for example a named pipe, is `error.directory.file.not_a_file`, because it cannot be linked and cannot be published (R55). |
| R74 | Proposed. `validate` prints each error on one line: a line break and a control character in the name of the file, and in a value of the detail of the error, are printed as `\uXXXX`. |
| R75 | Proposed. The table of moves is not exported, so no caller changes it. The check of the pair answers no for a row that does not exist. The function that names the row refuses a value that is no outcome with `error.task.outcome.invalid`. A reader refuses a file that is no text with `error.<entity>.file.invalid_type`, and with `error.task.runtime.malformed` for the runtime file. |
| R76 | Ruled by the human on 2026-12-08, after the DbC check of pull request #41 (finding F27). The reader accepts an empty `## Requirement` and an empty `## Criterion` while the status of the task is `pending`, and refuses them for every other status with `error.task.<column>.empty`. `new task` writes a pending task with two empty sections, so a root that follows the contract still follows it after the command. The move to `available` is the moment that needs the text. This changes R35 for these two columns, and the sentence of R46 on the sections. |
| R77 | Proposed. A move has conditions on the task, and the move function checks each one. So it also takes the task record. The first condition: a task with an empty requirement or an empty criterion makes one move only, from `pending` to `discarded` (R78). Every other move of such a task is `error.task.move.not_ready`. This is the precondition that keeps the invariant of R76 and R78. No flag names a task with empty sections: the status and the record say it. A later condition of a move is one more row in the list of conditions, with no new parameter. |
| R78 | Ruled by the human on 2026-12-08. A pending task with an empty section can be discarded: `discarded` means that the giver no longer needs the task, and the giver can always take that action. So the reader accepts an empty `## Requirement` and an empty `## Criterion` also while the status is `discarded`. This changes R76, which refused them for every status other than `pending`. |
| R79 | Ruled by the human on 2026-12-08. The link of an evidence is a standard URL: `file://` for a local file, `https://` for a web link, and `s3://` or `r2://` for an object in a store that is compatible with S3. This changes R61, where a link to a file was a bare path. |
| R80 | Ruled by the human on 2026-12-08. The forms of R79. A link to a local file is `file:///execution/<execution id>/file/<path>`: it has no host, and its path starts at the root and not at the root of the machine, so the value still finds the file after an export and holds no path of a host. Each part of the path is percent-encoded as `encodeURIComponent` writes it, and every other form of the same name is refused, so one file has one link. The package exports the function that writes the link of a file. An `s3://` and an `r2://` link names a bucket and a key and holds no credential, and `validate` does not ask the store for the object. `http://` stays accepted for a web link, as in R26. A link with no scheme and a link of another scheme are refused. Changed by R81: the place is `task/<task id>/execution/<execution id>/`. |

## Ruled with issue #119

The human ruled R81 on 2026-12-12, in the review of pull request #118 (issue #112). R82 was proposed with pull request #120, and the human approved it on 2026-12-13 with the contract commit of that pull request.

| # | Ruling |
| - | ------ |
| R81 | Ruled by the human on 2026-12-12, as option C of three. The executions and the evidence of a task sit inside the directory of that task: `task/<task id>/execution/<execution id>/` and `task/<task id>/execution/<execution id>/evidence/<evidence id>/`. A link to a file is `file:///task/<task id>/execution/<execution id>/file/<path>`. The record of an execution keeps `task_id`, and the record of an evidence keeps `execution_id`, so that a record still ports to the database (plan ruling 31). Each must name the directory that holds its record. The reason: a step that holds the lock of a task reads only the directory of that task (R166 of slice 3), and nothing else on disk leads from a task to its executions. Refused: a list of the executions in `runtime.json`, which takes two writes and stores one fact twice, and `execution/<task id>/<execution id>/` with `evidence/<execution id>/<evidence id>/`, which keeps three tables for one tree. The version of the contract stays 1, because no root is published yet (as R40 of slice 3 argues). This changes R1, R25, R40, R41, R55, R61 and R80. One-way: a stored data format. |
| R82 | Approved by the human on 2026-12-13, with the contract commit of pull request #120. The error codes of R81. An execution whose `task_id` is not the task of its directory is `error.execution.task_id.directory_mismatch`, and an evidence whose `execution_id` is not the execution of its directory is `error.evidence.execution_id.directory_mismatch`. `error.execution.task_id.unknown`, `error.evidence.execution_id.unknown` and `error.execution.evidence.belongs_to_other` are gone, because the layout cannot hold their case: an evidence that another execution lists is `error.execution.evidence.missing_record` for that execution. A table directory inside a record directory takes the codes of its table: `error.directory.execution.*` and `error.directory.evidence.*`. `validate` reads each task in full and gives its errors in the order of the task ids, and inside a task in the order of the layout. `readDirectoryPart(root, taskIdList)` reads only the named tasks, with the same rules, and ignores a task that does not exist. |
| R83 | Ruled by the human on 2026-12-13, in issue #125, the build of layer 3g. An execution runs its verification again in each round of a message (R159 of slice 3), and the evidence of one run stays grouped. The map `verification` gains `round`, a required integer from 0: 0 for the run before any round, and `r` for the run of round `r`. An execution holds at most one verification evidence for each command in one round. The outcome reads the last round only: the highest `round` of the verification evidence of the execution. It is `completed` when `ended_at` is set, the `## Error` section is empty, and each command of the task has one verification evidence of that round that passes. A run that a message cut keeps the commands it ran in its round, so a person reads that the first run failed at the third command of five, and that round 1 passed all five. The output of a command of round 0 stays `verification/<n>.txt`; the output of round `r` is `round/<r>/verification/<n>.txt`. The version of the contract stays 1, because no root is published yet (as R40 of slice 3 argues). This changes R26 and "The outcome of an execution". One-way: a stored data format and the rule of the outcome. |

Closed after the DbC check of pull request #41:

- A root that follows the contract was refused from `new task` until the giver filled the two sections of the new task. Finding F27. The human ruled it: see R76.

## Ruled with issue #117

The human ruled F17 and F18 of the weekly DbC report of 2026-12-12 on 2026-12-13, in the review of issue #117. F17 is recorded in R72, F18a in R83 and F18b in R84. R85 closes the rest of F18b that the review of pull request #130 found.

| # | Ruling |
| - | ------ |
| R83 | Ruled by the human on 2026-12-13 (F18a of issue #117). `lastExecutionOf` refuses a list of outcomes in which an item before the last one is not `blocked`, with `error.task.outcome.invalid`. Only the last execution of a task can be running or completed. The reason: an exported function verifies its input, as `outcomeOf` does by R47, also when its callers today pass only lists that `readDirectory` checked (issue #127). Two-way: no stored format changes. |
| R84 | Ruled by the human on 2026-12-13 (F18b of issue #117). `SectionText` refuses a text that holds a level 2 heading, in the `#` form or in the underline form, with the reason `heading_in_text`. So `Execution.error`, `Evidence.content`, `Task.requirement`, `Task.criterion` and the sections of `CoderOutput` refuse it at every door: a record file, a row in memory and the writer. The code stays `error.<entity>.<column>.heading_in_text`. The writer keeps its check that the text it wrote reads back the same. The reason: a value that the schema accepts and no file can hold fails only when the worker writes it, far from the step that made it (issue #127). One-way: an exported schema refuses more. No stored file changes, because the writer refused such a text already. |
| R85 | Ruled by the human on 2026-12-13, in the review of pull request #130: a section that another section follows refuses a text that no record file can hold. The form is proposed with that pull request. Such a section refuses a text after which a level 2 heading is no longer read as a heading, for example a code fence or an HTML comment that is not closed, with the reason `unclosed_block`. The last section of a record accepts it, because the end of the file closes the block: `Task.criterion`, `Execution.error`, `Evidence.content` and `suggestion` of `CoderOutput`. So `Task.requirement` and `summary`, `decision`, `remaining` and `blocker` of `CoderOutput` refuse it at every door: a record file, a row in memory and the writer. The code is `error.<entity>.<column>.unclosed_block`. A reader that finds such a section also reports each section that the open block swallowed as `missing_section`. The reason is the reason of R84. One-way: an exported schema refuses more, and a new error code appears. No stored file changes: a file with such a text lost its next section already, and was refused. |

## The root

```
<root>/
  task/
    task_<ulid>/
      record.md        id, name, label, bindings, externals, verification, requirement, criterion
      runtime.json     version, status, worker_id, visible_at, message
      execution/
        execution_<ulid>/
          record.md    id, task_id, worker_id, platform, started_at, heartbeat_at, ended_at, evidence, error
          file/        the files of this execution
          evidence/
            evidence_<ulid>/
              record.md  id, execution_id, name, link, verification, content
```

- A directory named after a table is one table. A record directory is one row of its table, and its name is the id of the record. A file in a record directory holds a group of columns.
- The executions of a task sit in the directory of that task, and the evidence of an execution sit in the directory of that execution (R81). The `task_id` of an execution names the task of its directory, and the `execution_id` of an evidence names the execution of its directory.
- `task/` is required and holds one task or more. `execution/`, `evidence/` and `file/` are optional.
- A table directory holds only record directories of its table. A record directory holds only the names of the layout above. Every other name is refused.
- A name that starts with a dot is ignored in a table directory and in a record directory, and not under `file/`. So a writer replaces a file by a rename, and makes a new record directory under a dot name and renames it.
- An unknown name in the root is ignored.
- A name counts as the directory lists it, character for character. `TASK/` is an unknown name and not the table `task/`, also on a file system that takes the two for one name.
- A table directory, a record directory and `file/` are directories and not symbolic links. No symbolic link sits under `file/`.
- The giver writes the task record before a worker starts. The worker writes each execution record and each evidence record (plan ruling 49). An agent writes no record: its container gets its input read-only and one writable place for its output, and no directory of a table (plan ruling 22).
- For each attempt the worker writes one execution record when the work starts and replaces it when the work ends. An attempt is over when `ended_at` is set.
- The worker writes an evidence record first, and then replaces the execution record that lists it. A reader accepts an evidence that a running execution does not list yet.
- A root holds every execution of each task. The rules of the executions hold for each task, and not for the root. At most one execution of a task runs at a time. The order of the ids is the order of the attempts. Only the last execution of a task can run, and an execution does not start before the execution before it ended. No execution follows one that ended as `completed`.
- A worker puts the files of an attempt under `file/` of the record directory of its execution, so that two attempts never write the same file. An evidence links only a file of its own execution.
- Under `file/` only a regular file and a directory are accepted. A named pipe, for example, is refused.
- Each file under `file/` is linked by an evidence. A link to a file is `file:///task/<task id>/execution/<execution id>/file/<path>`, with each part of the path percent-encoded. Once decoded, a link names its file as the directory lists it, in the same case and in the same Unicode form. The worker writes the file first, then the evidence record that links it, so a file with no evidence yet is accepted while its execution runs.

## The record file

One record directory is one row of a table (plan ruling 29). `record.md` in it is the record file: one Markdown file that holds the columns of the record, except the runtime columns.

- The file name is `record.md`. The name of its record directory is the id of the record.
- The file uses LF line endings. A CRLF line ending is read as LF, and a byte order mark at the start of the file is removed, before the file is checked. A carriage return with no line feed after it and a NUL character are refused.
- The frontmatter is YAML. An integer column takes every form that YAML reads as that integer, for example `1.0` and `0x1` for 1. Each key is a column, except `version`. A key that appears twice is refused.
- Each long text column is a level 2 section of the body. The heading is the column name with a capital first letter: `## Requirement` is the column `requirement`. Whitespace around the heading carries no meaning. A level 2 heading in the underline form, and one whose text holds other markup such as inline code, are refused.
- The body holds every section of the record, in a fixed order, and nothing else. An empty section means no value. The text of a section starts at its first line that is not blank, with the indentation of that line, and ends at its last character that is not whitespace. In memory a text is brought to the same form, and `""` is not a text. The file is read by the rules of CommonMark, with a standard Markdown parser. A section is a level 2 heading at the top level of the body. A level 2 heading inside a fenced code block, a block quote or a list is text. Any other level 2 heading inside the text of a section is refused; the text uses every other level. The text of a section that another section follows does not end inside a block that is still open, such as a code fence or an HTML comment, because the next heading would be read as part of that block (R85).
- An unknown key and an unknown section are refused. The key `__proto__` is refused in every map.

### Task

```markdown
---
version: 1
id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
name: Add a health endpoint
label:
  worker: coder
  language: typescript
annotation:
  issue: "12"
bindings:
  repository: git@github.com:kanthorlabs/example.git#main
externals:
  github.issue: https://github.com/kanthorlabs/example/issues/12
  github.repository: git@github.com:kanthorlabs/example.git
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
| `id` | frontmatter | string | `TEXT` primary key | `task_<ulid>`, equal to the name of its record directory |
| `name` | frontmatter | string | `TEXT` | 1 to 200 characters, one line, with no control character. Whitespace at both ends is removed |
| `label` | frontmatter | map of string to string | `TEXT` with JSON | Optional |
| `annotation` | frontmatter | map of string to string | `TEXT` with JSON | Optional. Metadata that no selector matches, for example the number of an issue (R125 of slice 3). A key follows the syntax of a key of a label. A value is 1 to 200 characters, one line, with no control character. Whitespace at both ends is removed |
| `bindings` | frontmatter | map of binding kind to binding | `TEXT` with JSON | Optional. The only kind is `repository`. Its value is a repository address, then `#`, then a branch, a tag or a commit. See below |
| `externals` | frontmatter | map of string to URL | `TEXT` with JSON | Optional. A key names an outside object, for example `jira`, `github.issue`, `github.pr`. A value is an `http` or `https` URL with no user name and no password. Whitespace at both ends is removed, and the rest is checked as it is written. A token in a query is not detected, so the giver keeps it out. The key `github.repository` names the GitHub repository of the pull request of the task (R121 and R147 of slice 3), and takes the SSH form only: `git@github.com:<owner>/<repo>.git` or `ssh://git@github.com/<owner>/<repo>.git`, `.git` optional. Another form is `error.task.externals.malformed_github_repository`, and an `https` URL with a credential is `error.task.externals.credential_in_url` |
| `verification` | frontmatter | array of string | `TEXT` with JSON | Each item is one command: one line with no control character. Whitespace at both ends is removed. The array can be empty |
| `requirement` | section | text | `TEXT`, can be `NULL` | Empty only while the status of the task is `pending` or `discarded` (R76, R78) |
| `criterion` | section | text | `TEXT`, can be `NULL` | Empty only while the status of the task is `pending` or `discarded` (R76, R78) |

A task carries no credential. A binding names a resource, and the client uses its own credential for it (plan ruling 6).

A repository binding is parsed, and each part is validated:

- The accepted forms are the short SSH form `git@github.com:user/repo.git`, `ssh://`, `https://` and `file://`. `http://` and every other protocol are refused. An address of a Git transport helper, `<name>::<text>`, is refused.
- Whitespace at both ends of the binding is removed. The check reads the rest as it is written. An address that the URL parser would rewrite is refused, and so is an address with `\`. A host and a user name do not start with `-`. A host is written as the URL parser writes it: in lower case, with no default port and no empty port.
- The parser returns the protocol, the user, the host, the port, the path and the position.
- An address with a password is refused, also when the password is empty. An `https://` address with a user name is refused, because a token can hide there.
- An address with a query is refused. Every segment of the path is present, and none is `.` or `..`.
- The position after `#` is required. It follows the rules of a Git reference name. A test checks that the parser refuses each position that `git check-ref-format` refuses. It does not start with `-`, so that Git never reads it as an option. The same holds for the address.

### The runtime file

`runtime.json` holds the runtime columns of a task: `status`; the lease, `worker_id` and `visible_at`, while a worker holds the task (R103 of slice 3); and `message`, the messages that wait for the execution that runs (layer 3g, R154 of slice 3).

```json
{
	"version": 1,
	"status": 2,
	"worker_id": "worker_01KC4Z6W8X2Y4Z6A8B0C2D4E6F",
	"visible_at": 1765402168000,
	"message": [
		{
			"id": "message_01KC4Z8Q3T7M2N5P6R8S9V0W1X",
			"execution_id": "execution_01KC4Z7A9B2C3D4E5F6G7H8J9K",
			"text": "use the v2 endpoint",
			"created_at": 1765398568000
		}
	]
}
```

| Column | Type in the file | Type in SQLite | Rule |
| ------ | ---------------- | -------------- | ---- |
| `status` | integer | `INTEGER` | Enum, see "The status of a task" |
| `worker_id` | string | `TEXT` | Optional. `worker_<ulid>`. Present with `visible_at`, and absent with it. Required while the task is `executing`, and allowed only while it is `executing` or `paused` |
| `visible_at` | integer | `INTEGER` | Optional. Epoch milliseconds, at most 8640000000000000. The deadline of the task |
| `message` | list of maps | `TEXT` with JSON, as `externals` | Required, an empty list when no message waits. At most `MESSAGE_WAIT_LIMIT`, 100, items. Not empty only while the task is `executing` or `paused` (R152 of slice 3) |
| `message[].id` | string | `TEXT` | `message_<ulid>`. Unique in the list |
| `message[].execution_id` | string | `TEXT` | An execution of the task that has not ended |
| `message[].text` | string | `TEXT` | Trimmed, not empty, at most `MESSAGE_TEXT_LIMIT_BYTE`, 65,536, bytes of UTF-8. It can hold several lines |
| `message[].created_at` | integer | `INTEGER` | Epoch milliseconds, not before `started_at` of its execution |

- The file is JSON. `version` is the version of the contract, as in a record file. The file holds no `id`: the record directory names the task.
- An unknown key is refused. A key that appears twice is refused. A byte order mark at the start of the file is removed. Whitespace between the values carries no meaning.
- Every task has one. A task without `runtime.json` is refused. `new task` writes it with `pending` and `"message": []`.
- It has two writers. The worker writes it for its moves, and the giver for its own: the column "Who" of the moves says which. An agent writes no record (plan ruling 49).
- A change of the status reaches the worker by its heartbeat (plan ruling 51). In the file-based form a heartbeat reads `status` from `task/<id>/runtime.json` and writes `heartbeat_at` into the execution record. It writes `runtime.json` only when it takes the messages of its execution, in the same write (R38 of slice 3), and when the judge ends the execution (R102 of slice 3). An execution has no `runtime.json`.
- A missing lease column means that no worker holds the task: it is a state, not a default, as `ended_at` of an execution. `acquire` writes both with the move to `executing`. `release`, the judge, the cleanup of a client that starts again and a move to `discarded` remove them. A pause keeps them. A giver who moves a paused task back to `available` by hand removes them, or `validate` refuses the file.
- `validate` refuses `worker_id` without `visible_at` with `error.task.worker_id.without_visible_at`, `visible_at` without `worker_id` with `error.task.visible_at.without_worker_id`, an `executing` task with no lease with `error.task.worker_id.missing`, and a lease in another status than `executing` or `paused` with `error.task.worker_id.unexpected`. An execution that runs on an `executing` or `paused` task whose `worker_id` is not its own is `error.execution.worker_id.not_holder`. `validate` never reads the clock: a deadline that passed is valid in a file.
- `validate` refuses a message that names no execution of its task with `error.task.message.execution_unknown`, one whose execution ended with `error.task.message.execution_ended`, a message in a task that is not `executing` or `paused` with `error.task.message.unexpected`, two messages with one id with `error.task.message.duplicated_id`, and a `created_at` before `started_at` of its execution with `error.task.message.before_started_at`. The detail names the file and the id of the message: `{"message"}` (R156 of slice 3). The form of a message keeps the codes of the reader, with the path of the item, for example `error.task.message.too_big {"path":"message.0.text"}`.

## The status of a task

| Value | Status | Side | Meaning |
| ----- | ------ | ---- | ------- |
| 0 | `pending` | start | The task exists and no worker can take it yet. |
| 1 | `available` | success | A worker can take the task. |
| 2 | `executing` | success | One worker holds the task. |
| 3 | `completed` | success | The task is done. |
| -1 | `blocked` | error | A blocker stops the task until someone resolves it. |
| -2 | `paused` | error | A human stopped the task for now. |
| -3 | `discarded` | error | The task will not be done. |

The status follows a state machine. One table of moves is the rule for a write and the rule for `validate`.

| From | To | Who | When |
| ---- | -- | --- | ---- |
| `pending` | `available` | giver | The task is ready: its requirement and its criterion are filled. |
| `available` | `executing` | worker | It starts an execution. |
| `executing` | `completed` | worker | The execution ended and its outcome is `completed`. |
| `executing` | `blocked` | worker | The execution ended and its outcome is `blocked`. |
| `executing` | `paused` | giver | A human pauses the task while a worker holds it. |
| `paused` | `completed` | worker | Its execution had ended as `completed` before it saw the pause. The finished execution wins. |
| `blocked` | `available` | giver | The blocker is resolved. |
| `available` | `paused` | giver | A human stops the task for now. |
| `paused` | `available` | giver | The human resumes it. Not while its execution runs, and not after it ended as `completed`. |
| `pending`, `available`, `paused`, `blocked` | `discarded` | giver | The task will not be done. From `pending`: also with an empty requirement or an empty criterion. From `paused`: not while its execution runs, and not after it ended as `completed`. |

- `completed` and `discarded` are the terminal statuses: no move leaves them. A completed task is never reopened. A correction is a new task.
- A worker that finds `paused` stops its agent, ends its execution and makes no move.
- When a pause arrives after the execution ended as `completed`, the finished execution wins. The worker moves `paused` to `completed`.
- A dead worker: whoever cleans up ends the execution with an error, which gives `executing` to `blocked`. When it finds `paused` with an execution that ended as `completed`, it makes the move to `completed`.
- An execution starts only when the status is `executing`, no execution runs, and the last execution did not end as `completed`.

A file shows a state and not a move. So `validate` checks that the pair of the status and the executions of the task can be reached by the moves:

| The executions of the task say | Status accepted |
| ------------------------------ | --------------- |
| No execution | `pending`, `available`, `paused`, `discarded`, `executing` |
| The last one is running | `executing`, `paused` |
| The last one ended as `completed` | `executing`, `completed`, and `paused` as the moment before the move to `completed` |
| The last one ended as `blocked` | `executing`, `blocked`, `available`, `paused`, `discarded` |

- `validate` refuses every other pair with `error.task.status.unreachable`. These are 15 pairs that it accepts and 13 that it refuses.
- The table reads the status and the last execution only. `validate` also refuses each execution that follows one that ended as `completed`, whatever the status is.
- `validate` refuses `discarded` with a running execution and with a last execution that ended as `completed`. No file holds the time of a move, so it cannot tell an execution that ended as `blocked` before the discard from one after it.

The package exports one move function, so that every writer of a status and the server decide the same way.

- It takes the status before, the status after, what the executions of the task say (one row of the table above), who makes the move, and the task record.
- A move has conditions, and the function checks each one in a list. A condition is the precondition of the move that keeps an invariant of the state after it. A later condition is one more row of the list.
- It refuses a move of a task that is not ready, with `error.task.move.not_ready`: a task that becomes `available` holds its requirement and its criterion. A task with an empty section makes one move only, from `pending` to `discarded`, because the giver can always say that a task is no longer needed (R78).
- It refuses a move that is not in the table of moves. So it refuses every move out of `completed` and out of `discarded`.
- It refuses a move of the other mover.
- It refuses a move that starts from a pair that `validate` refuses.
- It refuses a move whose result is a pair that `validate` refuses. This one check holds the column "When" of every row. For example, it refuses `executing` to `completed` while the execution runs.
- So a human cannot resume or discard a paused task while its execution runs. The worker or whoever cleans up ends the execution first.
- After a completed execution the moves lead only to `completed`: from `executing` the function accepts `completed` and `paused`, and from `paused` only `completed`.
- The table of moves is not exported, so no caller changes it. The function checks its parameters with their schemas and refuses the rest with `error.task.move.invalid`.

### Execution

One execution is one attempt of one worker at one task. The record says when the attempt ran and which evidence it produced.

```markdown
---
version: 1
id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
task_id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
worker_id: worker_01KBTWEZ7Q4M2N8P5R3S6T9VWX
platform: container
started_at: 1765094400000
heartbeat_at: 1765095230000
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
| `id` | frontmatter | string | `TEXT` primary key | `execution_<ulid>`, equal to the name of its record directory |
| `task_id` | frontmatter | string | `TEXT` | The id of the task whose directory holds the execution (R81) |
| `worker_id` | frontmatter | string | `TEXT` | `worker_<ulid>`, the worker that ran the attempt (R24 of slice 3). `validate` checks the form only |
| `platform` | frontmatter | string | `TEXT` | One of the platform kinds: `container` (R76 of slice 3). The kind that the worker picked before it took the task |
| `started_at` | frontmatter | integer | `INTEGER` | Epoch milliseconds, at most 8640000000000000. Not before `ended_at` of the execution of the same task before this one |
| `heartbeat_at` | frontmatter | integer | `INTEGER` | Optional. Epoch milliseconds, the last heartbeat of the attempt (R103 of slice 3). Absent until the first heartbeat. Not before `started_at` (`error.execution.heartbeat_at.before_started_at`), and not after `ended_at` (`error.execution.heartbeat_at.after_ended_at`) |
| `ended_at` | frontmatter | integer | `INTEGER` | Optional. Epoch milliseconds, not before `started_at`. Absent while the attempt runs |
| `evidence` | frontmatter | array of string | `TEXT` with JSON | The id of each evidence of this execution, in the order of their creation, which is the order of the ids. An id appears once. It can be empty |
| `error` | section | text | `TEXT`, can be `NULL` | Why the attempt broke. It can hold a stack trace. Empty when the attempt did not break. An execution with an error has an `ended_at`. The client writes the error code on the first line, and the detail as one line of JSON on the second when it is not empty (R75 of slice 3), so no line reaches it that Markdown reads as a level 2 heading. A longer text goes into a file that an evidence links |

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
link: file:///task/task_01KBTW6R3YQ4N8Z5M2J7H9XCVA/execution/execution_01KBTWF0D9S6E3P1R8T4G5QWNB/file/verification/1.txt
verification:
  command: pnpm run check
  exit_code: 0
  duration_ms: 15012
  round: 0
---

## Content
```

The output of the command is in the linked file, `verification/<n>.txt`, where `<n>` is the place of the command in the task from 1 (R41, R84 of slice 3). The output of a command of round `r` from 1 is in `round/<r>/verification/<n>.txt` (R83). A command that printed nothing has no file.

A plain evidence holds data and no check:

```markdown
---
version: 1
id: evidence_01KBTWGF5N1D7S3K9M2X8C4VBA
execution_id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
name: Agent output
link: file:///task/task_01KBTW6R3YQ4N8Z5M2J7H9XCVA/execution/execution_01KBTWF0D9S6E3P1R8T4G5QWNB/file/output.md
---

## Content
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `evidence_<ulid>`, equal to the name of its record directory |
| `execution_id` | frontmatter | string | `TEXT` | The id of the execution whose directory holds the evidence (R81) |
| `name` | frontmatter | string | `TEXT` | 1 to 200 characters, one line, with no control character. Whitespace at both ends is removed |
| `link` | frontmatter | string | `TEXT` | Optional. A URL of one of three kinds (R79). A web link: an `http` or `https` URL with no user name and no password. An object in a store: an `s3://` or `r2://` URL with a bucket and a key, and no credential. A local file: a `file://` URL with no host, of a regular file that exists. The path starts with `/task/<task id>/execution/<execution id>/file/` of the execution of the evidence, from the root. Each part of the path is percent-encoded as `encodeURIComponent` writes it. No part of the path is a symbolic link, `.` or `..`. A web link can name an object of an external platform, for example the pull request that the worker made (R127 of slice 3) |
| `verification` | frontmatter | map | `TEXT` with JSON | Optional. `command`, `exit_code`, `duration_ms` and `round` of one command of the task. `exit_code` is from 0 to 255, and a command that a signal killed is recorded as 128 plus the number of the signal. `round` is an integer from 0: the run of the verification that the evidence belongs to (R83). An execution holds at most one verification evidence for each command in one round |
| `content` | section | text | `TEXT`, can be `NULL` | The text of the evidence. It can be empty. The output of a command goes to a file that the evidence links, because a line that Markdown reads as a level 2 heading cannot be in a section |

## The outcome of an execution

The package exports one function that computes the outcome, so that the client, the evaluation and the server decide the same way.

- A verification evidence passes when its `exit_code` is 0.
- The last round of an execution is the highest `round` of its verification evidence, and 0 when it has none (R83).
- The outcome is `completed` when `ended_at` is set, the `## Error` section is empty, and each command of the task has one verification evidence of the last round that passes.
- The outcome is `blocked` in every other case with `ended_at` set.
- An execution without `ended_at` has no outcome yet.
- The outcome of the last execution of a task and the status of the task form a pair. `validate` checks that the pair can be reached: see "The status of a task".
- Only the last execution of a task can have the outcome `completed`. `validate` refuses each execution that follows a completed one. The function computes the outcome of one execution and does not check this.
- With an empty verification list, the outcome is `completed` when `ended_at` is set and the `## Error` section is empty.
- The function reads only the evidence of the execution. It refuses an execution of another task. It checks its three inputs with their schemas, and refuses a row that a schema refuses.

## Left to the worker of slice 3

- **Two writers of one file.** `runtime.json` has no lock. When the giver and the worker write at the same moment, one write is lost. The ruled cases cover a pause against an execution that ended. They do not cover a discard against a worker that takes the task. Slice 1 builds no writer of a move, so the first writer decides: a lock, or one command that every writer calls.
- **The end of an execution after a pause.** With no error and an empty verification list, an execution that ended has the outcome `completed`, and the task then moves from `paused` to `completed`. A worker that stops for a pause ends its execution so that its outcome is `blocked`, for example with an error. A completion cannot be taken back.
- **A change of the task record once an execution exists.** The outcome of every execution is computed from the task record of today (R22). A command that the giver adds after the end turns a `completed` execution into `blocked`. This is not ruled.

## Label and selector

- A label is a key and a value on a task. A selector is a map of keys to values that a worker sends.
- A selector matches a task when the task holds every pair of the selector. An empty selector matches every task. A key counts only when the label holds it itself.
- The package exports the match as one function, so that the client and the server decide the same way.
- Kubernetes also has set-based selectors (`In`, `NotIn`, `Exists`). This slice leaves them out.

## Errors

- An error is an instance of the `Error` class. No function returns a second value that holds an error.
- `KanthordError` extends `Error`. It is the base of every error of KanthorD. Each kind of error extends it: `RecordFormatError`, `RecordValueError`, `RecordLinkError`, `DirectoryLayoutError`, `ConventionError`, `StatusMoveError`.
- The message of an error is its code. A code is scoped: `error.<scope>.<name>.<reason>`, for example `error.task.id.malformed_pattern`. It has exactly these three parts after `error`. A client uses the code as the key of its translation.
- The data of one error is in its `detail`, for example the file and the path of the column. The detail is never part of the code.
- A reader that finds several errors throws one `AggregateError` that holds them. Its message is a code too.
- A code that does not have the scoped form is refused when the error is created.

## Commands

- `validate <root>` reads a root with one task or more. It checks every table directory that exists. It prints one line for each error, with the file and the error code, and exits with 1 when it finds an error. A line break and a control character in the name of a file, and in a value of the detail of the error, are printed as `\uXXXX`, so that an error stays on one line. For a root with no error it prints one line for each task, `task_<ulid>: <status>`, and after it one line for each execution of that task, with its outcome or `running`. A path that is not what the layout expects is an error with a code, and never a stack trace. A directory or a file that cannot be read is `error.directory.<task|execution|evidence|record|runtime|file>.unreadable`.
- `new task <root>` adds one task to the root. It creates `task/` when the root has none, and writes `task/task_<ulid>/record.md` with a new id and empty sections, and `runtime.json` with the status `pending`, so that a human or an agent does not write a ULID by hand. The root still follows the contract, because a pending task can have empty sections (R76). The giver fills the two sections before the task becomes `available`, or discards the task (R78). It prints the path of the new `record.md`. It accepts a root that already holds a task. It refuses a root that holds `task/` under another form of the name, for example `TASK/`. It writes the record directory under a name that starts with a dot and renames it, so a reader never sees a task without its runtime file.
- A command line that a command does not know gets the usage text and the exit code 2.

## Tests, written first

`e2e/contracts.test.ts` runs the real commands.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Each example root | accepted |
| 2 | `new task`, then `validate` | accepted, with the new task as `pending` |
| 3 | An id of the wrong form, or an id that differs from the name of its record directory | refused |
| 4 | An unknown column, a missing column, a column of the wrong type | refused |
| 5 | A missing section, an unknown section, a section out of order, a level 2 heading inside a section | refused |
| 6 | A status outside the enum in `runtime.json`, or a status in `record.md` | refused |
| 7 | A label key or value outside the syntax | refused |
| 8 | An unknown binding kind, or a repository binding without `#` and a position | refused |
| 9 | A task with an empty verification list | accepted |
| 9a | A task that holds the same command twice | refused |
| 10 | A root with several tasks | accepted, with one line for each task and one for each of its executions |
| 10a | A root with no `task/`, or with no task in it | refused |
| 11 | An execution whose `task_id` is not the task of its directory | refused |
| 12 | An execution that lists an evidence id with no record in its `evidence/`, or an evidence record that the execution does not list | refused |
| 13 | An evidence whose `execution_id` is not the execution of its directory | refused |
| 13a | Two executions of one task without `ended_at` | refused |
| 13e | One execution without `ended_at` for each of two tasks | accepted |
| 13b | An evidence that two executions list: the one that does not hold it misses a record | refused |
| 13c | Two ended executions, the first `blocked` and the last `completed` | accepted, outcome `completed` |
| 13d | An execution after one that ended as `completed`: the later one `blocked`, running or `completed` | refused |
| 14 | A verification evidence whose command is not a command of the task | refused |
| 15 | An evidence with no link and an empty content | refused |
| 16 | An evidence link to a file that does not exist, or to a path outside `file/` of its execution | refused |
| 17 | A level 2 heading inside a fenced code block of a section | accepted |
| 18 | An ended execution where each command has a verification evidence with exit code 0 | outcome `completed` |
| 19 | An ended execution where one command exited with 1, or one command has no evidence, or the `## Error` section is not empty | outcome `blocked` |
| 20 | An ended execution of a task with an empty verification list and an empty `## Error` section | outcome `completed` |
| 21 | Each ruling R35 to R47 of the DbC check: one accepted or refused case for each sentence that the ruling adds | as the ruling says |
| 22 | A name outside the layout in a table directory or in a record directory; a table directory, a record directory or `file/` that is a file or a symbolic link | refused |
| 23 | A name that starts with a dot in a table directory or in a record directory, and an unknown name in the root | ignored |
| 24 | A task without `runtime.json`; a `runtime.json` that is not a JSON map, or holds an unknown key, a key twice or another version | refused |
| 25 | Each of the 15 pairs of a status and the executions that the moves can reach | accepted |
| 26 | Each of the 13 other pairs | refused |
| 27 | `new task` in a root that holds a task, and two `new task` at the same time | one more task for each command |
| 28 | A table directory, a record file, a runtime file or `file/` under another case of its name; a link that differs from the name of its file in the case or in the Unicode form of a letter | refused |
| 29 | A named pipe under `file/` | refused |
| 30 | An error on a file whose name holds a line feed; an error whose detail holds a key or a text with U+0085 or U+2028 | one line, with `\u000a`, `\u0085` or `\u2028` in its place |
| 31 | An empty requirement or an empty criterion in a pending task, and in a discarded task | accepted |
| 32 | An empty requirement or an empty criterion in a task of each other status | refused |
| 33 | A link with `file://` to a file whose name needs an encoding, a link with `http://`, `s3://` or `r2://` | accepted |
| 34 | A link with no scheme, with another scheme, with a host after `file://`, in another encoding of the same name, or with `s3://` and no key | refused |

A unit test covers the match of a selector against a label: every pair present, one pair absent, one value different, an empty selector.

A unit test covers the move function, because no program makes a move before the worker of slice 3:

- Each refusal: a move outside the table, a move of the other mover, a move of a task with an empty section, a move from or to a pair that cannot be reached.
- Every move out of `completed` and out of `discarded` is refused, for each row of what the executions say.
- The walk. It starts at a pending task with two empty sections and no execution. A step is a move that the function accepts, the giver who fills the two sections, or one of three steps of an execution: the worker starts one when the status is `executing`, none runs and the last one did not end as `completed`; a running one ends as `completed`; a running one ends as `blocked`. The walk reaches the 15 pairs that `validate` accepts and no other, the task with empty sections is only discarded until its sections are filled, and it starts no execution after a completed one. The case 25 and the case 26 check the same 15 pairs with the real command.

A second test enforces the plan rulings on every record schema of the package, and on the schema of the runtime columns:

- Every name is in snake_case (ruling 26).
- Every `id` and every `<name>_id` has the form `<entity>_<ulid>` (ruling 27).
- Every `status` is an integer enum. No column is a boolean. Every column that ends with `_at` is an integer (ruling 28).

Ruling 32 (singular names) is not part of this test. The singular name lint enforces it for the whole repository.

## Steps

1. The human rules every decision. Done.
2. Write `e2e/contracts.test.ts`, the selector test and the ruling test. They fail.
3. Add the package, the schemas, the reader, the writer and the commands until all cases pass.
4. Add the example roots.
5. Report in the shape of `AGENTS.md` rule 7 and open the pull request.

## Done when

- `pnpm run check` passes with the new tests.
- The pull request passes the GitHub Actions workflow.
- The human approved the contract.
