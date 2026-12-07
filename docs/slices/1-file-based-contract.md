# Slice 1: file-based contract

Status: proposal, waiting for the human's rulings.

## Result

The contract between server and client exists as record files. A command says whether a task directory follows the contract, and names each fault. Slice 3 (worker and client) reads and writes these files. The server later stores the same records in its database and carries them over its API.

## Scope

In scope:

- `contracts/`, the first workspace package: zod schemas, the reader and the writer of a record file.
- Two records: `task` and `outcome`.
- The layout of a task directory.
- Two commands: `validate` and `new task`.
- Example task directories.
- Tests that enforce plan rulings 26 to 28 on every schema.

Out of scope:

- Dependencies between tasks. They arrive with the server slice that decides eligibility.
- Files attached to a task.
- Handoff (plan ruling 10).
- A live event stream of a run. Slice 3 adds it.
- Everything that exists only with a server: API, MCP tools, tokens, leases, registration.

## The task directory

```
<directory>/
  input/
    task_<ulid>.md           one task record
  output/
    evidence/                files that prove the work
    outcome_<ulid>.md        one outcome record, written last
```

- The giver writes `input/` before the client starts. The client never writes there. The container mounts it read-only (plan ruling 22).
- The client writes `output/`. The outcome record is the last file it writes, so its presence means the work is finished.

## The record file

One Markdown file is one row of a table (plan ruling 29).

- The file name is `<id>.md`.
- The frontmatter is YAML. Each key is a column.
- Each long text column is a level 2 section of the body. The heading is the column name with a capital first letter: `## Requirement` is the column `requirement`.
- The body holds only the sections of the record, in a fixed order. A level 2 heading inside the text of a section is refused; the text uses level 3 and deeper. A line inside a fenced code block is never a heading.
- An unknown key and an unknown section are refused.

### Task

```markdown
---
contract_version: 1
id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
name: Add a health endpoint
worker_kind: coder
status: 0
external:
  github.issue: https://github.com/kanthorlabs/example/issues/12
repository:
  url: git@github.com:kanthorlabs/example.git
  branch: main
verifications:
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
| `worker_kind` | frontmatter | string | `TEXT` | The worker kind that takes the task, for example `coder` |
| `status` | frontmatter | integer | `INTEGER` | Enum, see below |
| `external` | frontmatter | map of string to URL | `TEXT` with JSON | Optional. A key names an outside system, for example `jira`, `github.issue`, `github.pr` |
| `repository` | frontmatter | map with `url` and `branch` | `TEXT` with JSON | The repository that the task changes |
| `verifications` | frontmatter | array of string | `TEXT` with JSON | At least one command |
| `requirement` | section | text | `TEXT` | Not empty |
| `criterion` | section | text | `TEXT` | Not empty |

A task carries no credential. It names the repository, and the client uses its own credential (plan ruling 6).

### Outcome

```markdown
---
contract_version: 1
id: outcome_01KBTWF0D9S6E3P1R8T4G5QWNB
task_id: task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
status: 1
started_at: 1765094400000
finished_at: 1765095240000
verifications:
  - command: pnpm run check
    exit_code: 0
    duration_ms: 15012
    output: evidence/verification_0.log
  - command: pnpm run test:health
    exit_code: 0
    duration_ms: 2140
    output: evidence/verification_1.log
evidence:
  - kind: file
    name: session
    path: evidence/session.jsonl
  - kind: git
    name: change
    branch: kanthord/task_01KBTW6R3YQ4N8Z5M2J7H9XCVA
    commit: 3f2a9c1d5e7b8a6f4c2d1e0f9a8b7c6d5e4f3a2b
---

## Summary

Added the route and one test. Both verifications pass.
```

| Column | Place | Type in the file | Type in SQLite | Rule |
| ------ | ----- | ---------------- | -------------- | ---- |
| `id` | frontmatter | string | `TEXT` primary key | `outcome_<ulid>`, equal to the file name |
| `task_id` | frontmatter | string | `TEXT` | The id of the task in `input/` |
| `status` | frontmatter | integer | `INTEGER` | Enum, see below |
| `started_at` | frontmatter | integer | `INTEGER` | Epoch milliseconds |
| `finished_at` | frontmatter | integer | `INTEGER` | Epoch milliseconds, not before `started_at` |
| `verifications` | frontmatter | array of map | `TEXT` with JSON | One result for each command of the task, in the same order |
| `evidence` | frontmatter | array of map | `TEXT` with JSON | A `file` item names a file that exists under `output/evidence/`. A `git` item names a branch and a commit |
| `summary` | section | text | `TEXT` | Not empty |

A path in an outcome is relative to `output/` and stays inside it.

### Status values

| Record | Value | Name | Meaning |
| ------ | ----- | ---- | ------- |
| task | 0 | `open` | Nobody works on the task. The server slices add the later states. |
| outcome | 0 | `running` | The work is in progress. This value never appears in a file, because the outcome is written last. The database uses it. |
| outcome | 1 | `passed` | Every verification command exited with 0. |
| outcome | 2 | `failed` | A verification command exited with another code, or the work stopped before the verifications. |

## Commands

- `validate <directory>` reads a task directory. It checks `input/` always and `output/` when an outcome exists. It prints one line for each fault, with the file and the column, and exits with 1 when it finds a fault.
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
| 7 | No verification command | refused |
| 8 | Two task records in `input/` | refused |
| 9 | An outcome whose `task_id` is not the task of `input/` | refused |
| 10 | An outcome whose verification results do not match the commands of the task | refused |
| 11 | A `passed` outcome with a verification that exited with another code than 0 | refused |
| 12 | An evidence file that does not exist, or a path that leaves `output/` | refused |
| 13 | A level 2 heading inside a fenced code block of a section | accepted |

A second test enforces the plan rulings on every record schema of the package:

- Every column name is in snake_case (ruling 26).
- Every `id` and every `<name>_id` has the form `<entity>_<ulid>` (ruling 27).
- Every `status` is an integer enum. No column is a boolean. Every column that ends with `_at` is an integer (ruling 28).

## Decisions

| # | Decision | Door | Recommendation |
| - | -------- | ---- | -------------- |
| D1 | Records and layout | one-way | Two records, `task` and `outcome`, in `input/` and `output/` as shown. |
| D2 | Task columns | one-way | The table above. `worker_kind` and `repository` are additions to the human's example. |
| D3 | Outcome columns | one-way | The table above. Evidence is an array column of the outcome. The alternative is an `evidence` record of its own, with one file for each item; it is easier to query later and heavier to write now. |
| D4 | Status values | one-way | The table above. 0 is the first state of a record. |
| D5 | Unit of every `_at` column | one-way | Epoch milliseconds. A ULID and JavaScript both use milliseconds. |
| D6 | Kind columns | one-way | A kind is a name, not an integer: `worker_kind: coder`, `kind: file`. A kind is a type and not a state, so ruling 28 does not cover it, and the file stays readable. |
| D7 | Who decides that a task passed | one-way | Our code. After the agent stops, the worker runs every verification command in order in the repository root and writes the results. The agent may run the same commands while it works. A task has at least one command. |
| D8 | `contract_version` | one-way | A key in the frontmatter of every record file. A client refuses a version that it does not support. The key is not a database column. |
| D9 | Enum in the code | two-way | A constant object with a union type. The `enum` keyword of TypeScript is not available, because Node runs the files directly (slice 0, D8). |
| D10 | Dependencies | level 2 | The two in the table below. |
| D11 | Row for the delegation table in `AGENTS.md` | level 1 | `contracts/` at level 2. |

### D10 dependencies

| Package | Version | Built-in considered | Gap | Cost |
| ------- | ------- | ------------------- | --- | ---- |
| `yaml` | 2.9.1 | None exists | Reads and writes the frontmatter. | ISC licence, no dependency. |
| `ulid` | 3.0.2 | `crypto.randomUUID` gives no ULID | Creates the ids. Plan ruling 27. | MIT licence, no dependency. |

zod checks the form of an id with a pattern of its own. The built-in `z.ulid()` also accepts lowercase letters.

## Steps

1. The human rules D1 to D8, D10 and D11.
2. Write `e2e/contracts.test.ts` and the ruling test. They fail.
3. Add the package, the schemas, the reader, the writer and the commands until all cases pass.
4. Add the example directories.
5. Report in the shape of `AGENTS.md` rule 8 and open the pull request.

## Done when

- `pnpm run check` passes with the new tests.
- The pull request passes the GitHub Actions workflow.
- The human approved the contract.
