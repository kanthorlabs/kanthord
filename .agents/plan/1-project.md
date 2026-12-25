# Project

## Objective

KanthorD knows what it works on, and nobody writes that by hand.

## Key Results

- The commands read the repository and project records that were written by hand for the layers before this one.
- The project of layer 2 is created with commands only.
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

## Not in this layer

- `project start` and `project stop`, which do nothing without tasks: layer 2
- `project delete` and `project unbind`, which must refuse while a task uses them: layer 2
- The S3 store: layer 8

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Tasks

Not planned yet.
