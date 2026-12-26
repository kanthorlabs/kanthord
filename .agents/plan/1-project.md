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
| `command` | The command line takes a command with arguments and options with values, and prints its result | No command of this epic can be called |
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
- `repository delete`, which must refuse while a project binds it: epic 2, with the other two
- `repository update` and `project update`, which no Key Result needs: epic 2, with `task update`
- Tasks in the output of `project list` and `project get`: epic 2
- Whether a model exists and has a login: epic 3, when a worker claims a task
- The S3 store: epic 8

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| An option without its value ends with `error.cli.option.value_missing`, with `option` in its detail and the exit code 2. That is an option that nothing follows, and one with an empty value such as `--config=`. A next word that starts with `-` is the value. This error comes before the other errors of the command line. | `commander` 15.1.0 throws when nothing follows the option, and the program would report `error.cli.internal.unexpected`. It stops there, so no other error is known. `--retry -1` must work in epic 2. | `docs/reference/command.md` |
| The repository of a binding never changes. `project bind` replaces every other property of a binding at any time. | `project unbind` refuses while an unfinished task uses the binding, so unbind and bind give what the old rule gave. A second check of the tasks adds nothing. | `docs/reference/entities/project.md` |
| `project bind` checks only the form of a model, `<provider>/<model>:<thinking>`. The worker refuses a model that its pi does not know, and a provider without a login, when it claims a task in epic 3. | The models and the logins are facts of a machine: with an empty home, pi 1.10.0 does not know `anthropic/claude-sonnet-5-6`, and with the home of the owner it does. `project bind` can run on a machine that is not the worker, and a login can be removed after it. | `docs/reference/entities/project.md`, and "Open from earlier epics" of epic 3 |
| There is no `--store` option. The config file is the only place that names the store, and `store` takes only a URL. This epic accepts `file://` and refuses every other scheme. | A test names its store with its own config file, so nothing needs a second way. A plain path would be a second form of the same value. | `docs/reference/config.md` |

## Two-way decisions

| Decision | Reason |
|---|---|
| Key Result 1 is proven by one E2E test that reads a copy of the records of epic 0: the repository `kanthorlabs/kanthord`, and the record and the state of the project `skeleton`. The assistant also runs the commands on the store of the owner when the epic ends. | A test in CI cannot read the store of the owner |

## Stories

Not planned yet.
