# Slice 1: file-based contract

Status: proposal, second draft, waiting for the human's rulings.

## Result

The contract between server and client exists as record files. A command says whether a task directory follows the contract, and names each fault. Slice 3 (worker and client) reads and writes these files. The server later stores the same records in its database and carries them over its API.

## Scope

In scope:

- `contracts/`, the first workspace package: zod schemas, the reader and the writer of a record file, the match of a selector against a label.
- Three records: `task`, `execution` and `evidence`.
- The layout of a task directory.
- Two commands: `validate` and `new task`.
- Example task directories.
- Tests that enforce plan rulings 26 to 28 and 32 on every schema.

Out of scope:

- Dependencies between tasks. They arrive with the server slice that decides eligibility.
- The moves between task statuses. The server slices define them.
- Handoff (plan ruling 10).
- A live event stream of a run. Slice 3 adds it.
- Everything that exists only with a server: API, MCP tools, tokens, leases, registration.

## Ruled so far

| # | Ruling |
| - | ------ |
| R1 | The task is in `input/`. What the client writes is in `output/`. |
| R2 | A task matches a worker by label and selector, as in Kubernetes. No kind column exists. |
| R3 | A task has `bindings` for its mandatory resources and `externals` for outside objects that are optional or used at run time. The first binding is the repository. |
| R4 | An outcome belongs to one execution, because a task can be executed several times. An evidence holds arbitrary data: a link or a large text. |
| R5 | The task status values are `pending`, `available`, `executing`, `blocked`, `paused`, `completed`, `discarded`. |
| R6 | Every `_at` column is in epoch milliseconds. |
| R7 | The verification list of a task can be empty. |
| R8 | The key of the contract version is `version`. |
| R9 | The dependencies `yaml` 2.9.1 and `ulid` 3.0.2 are approved. |
| R10 | The delegation table gets the row `contracts/` at level 2. |

## The task directory

```
<directory>/
  input/
    task_<ulid>.md           one task record
  output/
    execution_<ulid>.md      one execution record
    evidence_<ulid>.md       one record for each evidence
    file/                    files that an evidence links to
```

- The giver writes `input/` before the client starts. The client never writes there. The container mounts it read-only (plan ruling 22).
- The client writes `output/`. It writes the execution record when the work starts and replaces it when the work ends. The work is finished when `finished_at` is set.

## The record file

One Markdown file is one row of a table (plan ruling 29).

- The file name is `<id>.md`.
- The frontmatter is YAML. Each key is a column, except `version`.
- Each long text column is a level 2 section of the body. The heading is the column name with a capital first letter: `## Requirement` is the column `requirement`.
- The body holds only the sections of the record, in a fixed order. A level 2 heading inside the text of a section is refused; the text uses level 3 and deeper. A line inside a fenced code block is never a heading.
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
  repository:
    url: git@github.com:kanthorlabs/example.git
    revision: main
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
| `label` | frontmatter | map of string to string | `TEXT` with JSON | Optional. Keys and values follow the label syntax of Kubernetes |
| `bindings` | frontmatter | map of binding kind to binding | `TEXT` with JSON | Optional. The only kind is `repository`, with `url` and `revision` |
| `externals` | frontmatter | map of string to URL | `TEXT` with JSON | Optional. A key names an outside object, for example `jira`, `github.issue`, `github.pr` |
| `verification` | frontmatter | array of string | `TEXT` with JSON | Each item is one command. The array can be empty |
| `requirement` | section | text | `TEXT` | Not empty |
| `criterion` | section | text | `TEXT` | Not empty |

- A task carries no credential. A binding names a resource, and the client uses its own credential for it (plan ruling 6).
- The `revision` of a repository binding is a Git revision: a branch, a tag or a commit.

### Execution

One execution is one attempt of one worker at one task. It carries the outcome of that attempt.

```markdown
---
version: 1
id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
task_id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
status: 1
started_at: 1765094400000
finished_at: 1765095240000
verification:
  - command: pnpm run check
    exit_code: 0
    duration_ms: 15012
    evidence_id: evidence_01KBTWG4M7A2C9X6V3B8N5K1ZD
  - command: pnpm run test:health
    exit_code: 0
    duration_ms: 2140
    evidence_id: evidence_01KBTWG9Q2F8H4J7L1P6R3T5WY
---

## Summary

Added the route and one test. Both verification commands pass.
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `execution_<ulid>`, equal to the file name |
| `task_id` | frontmatter | string | `TEXT` | The id of the task in `input/` |
| `status` | frontmatter | integer | `INTEGER` | Enum, see below |
| `started_at` | frontmatter | integer | `INTEGER` | Epoch milliseconds |
| `finished_at` | frontmatter | integer | `INTEGER` | Optional. Epoch milliseconds, not before `started_at`. Present when the status is not `executing` |
| `verification` | frontmatter | array of map | `TEXT` with JSON | One result for each command of the task, in the same order. Empty while the status is `executing` |
| `summary` | section | text | `TEXT` | Not empty when `finished_at` is set |

### Evidence

```markdown
---
version: 1
id: evidence_01KBTWG4M7A2C9X6V3B8N5K1ZD
execution_id: execution_01KBTWF0D9S6E3P1R8T4G5QWNB
name: Output of pnpm run check
---

## Content

Checked 12 files in 4ms. No fixes applied.
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `evidence_<ulid>`, equal to the file name |
| `execution_id` | frontmatter | string | `TEXT` | The id of the execution in `output/` |
| `name` | frontmatter | string | `TEXT` | 1 to 200 characters, one line |
| `link` | frontmatter | string | `TEXT` | Optional. A URL, or a path under `output/file/` of a file that exists |
| `content` | section | text | `TEXT` | Optional |

An evidence has a link, a content, or both. For example, the transcript of the agent session is an evidence with the link `file/session.jsonl` and no content.

### Status values

| Record | Value | Name | Meaning as the plan reads it |
| ------ | ----- | ---- | ---------------------------- |
| task | 0 | `pending` | The task exists and no worker can take it yet. |
| task | 1 | `available` | A worker can take the task. |
| task | 2 | `executing` | One worker holds the task. |
| task | 3 | `blocked` | A blocker stops the task until someone resolves it. |
| task | 4 | `paused` | A human stopped the task for now. |
| task | 5 | `completed` | The task is done. |
| task | 6 | `discarded` | The task will not be done. |
| execution | 0 | `executing` | The attempt is in progress. |
| execution | 1 | `passed` | The agent stopped without an error and every verification command exited with 0. |
| execution | 2 | `failed` | A verification command exited with another code, or the attempt stopped before the verification. |

## Label and selector

- A label is a key and a value on a task. A selector is a map of keys to values that a worker sends.
- A selector matches a task when the task holds every pair of the selector. An empty selector matches every task.
- The package exports the match as one function, so that the client and the server decide the same way.
- Kubernetes also has set-based selectors (`In`, `NotIn`, `Exists`). This slice leaves them out.

## Commands

- `validate <directory>` reads a task directory. It checks `input/` always and `output/` when an execution exists. It prints one line for each fault, with the file and the column, and exits with 1 when it finds a fault.
- `new task <directory>` writes `input/task_<ulid>.md` with a new id and empty sections, so that a human or an agent does not write a ULID by hand.

## Tests, written first

`e2e/contracts.test.ts` runs the real commands.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Each example directory | accepted |
| 2 | `new task`, then `validate` after the sections are filled | accepted |
| 3 | An id of the wrong form, or an id that differs from the file name | refused |
| 4 | An unknown column, a missing column, a column of the wrong type | refused |
| 5 | A missing section, an unknown section, a level 2 heading inside a section | refused |
| 6 | A status outside the enum | refused |
| 7 | A label key or value outside the syntax | refused |
| 8 | An unknown binding kind, or a repository binding without `url` or `revision` | refused |
| 9 | A task with an empty verification list | accepted |
| 10 | Two task records in `input/` | refused |
| 11 | An execution whose `task_id` is not the task of `input/` | refused |
| 12 | A finished execution whose verification results do not match the commands of the task | refused |
| 13 | A `passed` execution with a verification that exited with another code than 0 | refused |
| 14 | A finished execution without a summary | refused |
| 15 | An evidence whose `execution_id` is not the execution of `output/` | refused |
| 16 | An evidence with no link and no content | refused |
| 17 | An evidence link to a file that does not exist, or to a path outside `output/file/` | refused |
| 18 | A level 2 heading inside a fenced code block of a section | accepted |

A unit test covers the match of a selector against a label: every pair present, one pair absent, one value different, an empty selector.

A second test enforces the plan rulings on every record schema of the package:

- Every name is in snake_case (ruling 26).
- Every `id` and every `<name>_id` has the form `<entity>_<ulid>` (ruling 27).
- Every `status` is an integer enum. No column is a boolean. Every column that ends with `_at` is an integer (ruling 28).
- No name ends with `s`, except the names on an allow-list: `bindings`, `externals`, `status`, `duration_ms` (ruling 32). A new name that ends with `s` fails the test until the human adds it to the list.

## Open decisions

| # | Decision | Door | Recommendation |
| - | -------- | ---- | -------------- |
| D12 | Reach of the singular rule | one-way | It covers the data design: a table, a column, a key inside a JSON column, a record name. It does not cover a code identifier or a directory. The only exceptions are `bindings` and `externals`, so the columns are `label`, `verification` and `evidence`. |
| D13 | Meaning of each task status | one-way | The table above. A failed execution moves the task back to `available`, so that another worker can take it. |
| D14 | Records of the output | one-way | `execution` holds the outcome: status, verification results and summary. `evidence` is a record of its own, because it holds a large text. No separate `outcome` record exists. |
| D15 | Execution status | one-way | `executing` 0, `passed` 1, `failed` 2. With an empty verification list, an execution passes when the agent stops without an error. |
| D16 | Shape of `bindings` | one-way | A map from the binding kind to the binding, so a task has at most one binding of each kind. The alternative is an array of bindings with a `kind` key, which allows two repositories and costs a longer form. |
| D17 | Label syntax and selector | one-way | The label syntax of Kubernetes for keys and values. The selector is equality-based only. |
| D18 | Use of `revision` | two-way | The Git revision of a repository binding. An execution gets no revision number; the order of its ULID gives the order of the attempts. |
| D19 | Who decides that an execution passed | one-way | Our code. After the agent stops, the worker runs every verification command in order in the repository root and writes the results. The agent may run the same commands while it works. |

## Steps

1. The human rules D12 to D19.
2. Write `e2e/contracts.test.ts`, the selector test and the ruling test. They fail.
3. Add the package, the schemas, the reader, the writer and the commands until all cases pass.
4. Add the example directories.
5. Report in the shape of `AGENTS.md` rule 8 and open the pull request.

## Done when

- `pnpm run check` passes with the new tests.
- The pull request passes the GitHub Actions workflow.
- The human approved the contract.
