# Project

## Objective

KanthorD knows what it works on without a record written by hand.

## Key Results

- The commands read the repository and project records that were written by hand for the epics before this one.
- The project of epic 2 is created with commands only.
- Two processes that write the same record at the same time never lose a change.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `config` | The config decides the store and the worker | Commands don't know where to read or write |
| `store` | The file store is safe when two processes write | Records get lost or overwritten |
| `repository` | Manage repositories | A project has nothing to bind |
| `project` | Manage projects | A task has nowhere to belong |
| `binding` | Manage repository and LLM bindings | A task doesn't know its code, checks or model |

## Skill changes

The repository and project parts of `task create` become commands.

## Not in this epic

- `project start` and `project stop`, which do nothing without tasks: epic 2
- `project delete` and `project unbind`, which must refuse while a task uses them: epic 2
- The S3 store: epic 8

## Open from earlier epics

| Problem | Why it waits for this epic |
|---|---|
| No option of `kanthord` takes a value yet. The first one that does needs its own error code for a missing value, or `commander` reports it as `error.cli.internal.unexpected`. | Epic 0 has no such option |

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
