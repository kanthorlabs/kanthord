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
- The check of a model and its login when a worker claims a task: epic 3. `project bind` does the same check when the binding is made.
- A project name that stays unique when two processes create it in the same instant: epic 8, with the store that machines share. `project create` refuses a name that a record has.
- The S3 store: epic 8

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| An option without its value ends with `error.cli.option.value_missing`, with `option` in its detail and the exit code 2. That is an option that nothing follows, and one with an empty value such as `--config=`. A next word that starts with `-` is the value. This error comes before the other errors of the command line. | `commander` 15.1.0 throws when nothing follows the option, and the program would report `error.cli.internal.unexpected`. It stops there, so no other error is known. `--retry -1` must work in epic 2. | `docs/reference/command.md` |
| The repository of a binding never changes. `project bind` can change every other property of a binding at any time. | `project unbind` refuses while an unfinished task uses the binding, so unbind and bind give what the old rule gave. A second check of the tasks adds nothing. | `docs/reference/entities/project.md` |
| `project bind` checks the form of a model, `<provider>/<model>:<thinking>`, and then asks pi whether the model is known and whether its provider has a login on this machine. It refuses when one of them is missing. The worker checks both again when it claims a task in epic 3. | An external resource is verified before it enters the system. The models and the logins are facts of a machine and can change after `bind`, so the claim checks again. pi 1.10.0 answers both without a call to the model, with `getModel` and `hasConfiguredAuth` of its `ModelRuntime`. It cannot tell whether a stored key is right or has credit. | `docs/reference/entities/project.md`, and "Open from earlier epics" of epic 3 |
| `project bind` does its whole work again when another process changed the project first: it reads, checks, applies and writes, up to 10 times. Only then it refuses with a conflict. | One command wins each round, so up to 10 commands at once all succeed. In a trial, 30 at once all succeeded in at most 5 rounds, and without a second try 16 to 20 of them had to be run again by hand. | `docs/reference/command.md` |
| There is no `--store` option. The config file is the only place that names the store, and `store` takes only a URL. This epic accepts `file://` and refuses every other scheme. | A test names its store with its own config file, so nothing needs a second way. A plain path would be a second form of the same value. | `docs/reference/config.md` |
| A config file is always required: the default file, or the one that `--config` names. It must exist, be readable and be valid, or the command is refused. | One instance is one config file. A command that runs without one would use a store that nobody named. | `docs/reference/config.md` |
| A record has a version, as a document of Elasticsearch or a row of EF Core has: a read gives the record and its version, and a write is refused with a conflict when the version is not the one that was read. No caller takes a lock. The version is the hash of the text of the file, so no field is added, and `state.json` stays the one file that holds the state. The file store makes the check and the write one step with a lock file next to the record: it takes the lock, compares the hash, renames the new file over the old one and removes the lock. A command waits up to one second for a lock. A lock whose holder died stays: every later write of that record is refused with the name of the lock file, and a person deletes it. | Two writers must never lose a change, and a file system has no write that depends on a version. The owner chose one `state.json` over one file for each version, which needs no lock, to keep a single source of truth. An S3 store compares the version with `If-Match` and has no lock file. Recovery from a dead holder cost `kanthord-2026-12` two late fixes of 787 lines, and `kanthord-2026` dropped its lock after eight defects, so there is none. The locked step takes about a millisecond. | `docs/reference/command.md`, with the error of a lock |
| An address is `git@github.com:<org>/<name>`, `ssh://git@github.com/<org>/<name>` or `https://github.com/<org>/<name>`, which give `github`, or `file://<path>/<name>`, which gives `local` and the name `local/<name>`. `.git` at the end is optional. Every other host and a plain path are refused. The refusals of `contracts/src/v1/repository.ts` of `kanthord-2026-12` apply. | The platform is known only for the exact host. `kanthord-2026` removed its reading of SSH aliases, 860 lines. | `docs/reference/entities/repository.md` |
| The name of a repository is in lower case, and each of its two parts has letters, digits, `-`, `_` and `.`. | macOS made two names collide in `kanthord-2026-12`, and GitHub compares names without case | `docs/reference/entities/repository.md` |
| `repository create` asks git whether the address answers, before it stores the record: it runs `git ls-remote --heads <address>` once, and refuses with its own error code when git does not end with 0. Git never asks a question, so a missing login is a refusal. A call that takes longer than 30 seconds is a refusal. An empty repository is valid. | An external resource is verified before it enters the system, so a wrong one fails at once and not at the first clone. On the machine of the owner the call took 2.7 seconds for GitHub and 0.05 seconds for a folder. | `docs/reference/entities/repository.md` |
| `project bind` verifies in the same way that the branch of `--ref-base` exists in the repository, and refuses one that does not. | A branch is an external resource too | `docs/reference/entities/project.md` |
| `list` prints every record and ends with 0. A record that is invalid is one line of the list, on stdout: with `--json` the object `{"error": {"code", "message", "detail"}}`, whose detail has `file` and `property`. A valid line has no key `error`. `get` and `project bind` refuse a broken record with the same error and the exit code 1. A command that looks for a name skips a broken record. | One broken record must not hide the others, and a person needs the file and the property to repair it | `docs/reference/command.md` |
| Only the JSON output of a command is a contract. The text for people can change. | `docs/reference/command.md` has this rule for the message of an error | `docs/reference/command.md` |
| The program depends on `yaml` 2.9.0 for the frontmatter and on `marked` 18.0.11 for the Markdown body of a record. | Node has no parser for either. Both are in the lock file through pi, and neither has a dependency of its own. They read the three kinds of record of epic 0, and `marked` did not take a heading inside a code fence for a section. | The story that reads the first record |
| The JSON output of a repository is its record. The JSON output of a project is its record with the keys `title`, `objective` and `key_results`, and its state under the key `state`. `list` prints one object on each line, and nothing for an empty list. `get` prints one object, and every command that writes prints the record as `get` does. | Scripts and the skills read it. Every key has the name that the stored file has. | `docs/reference/command.md` |
| `project bind` is an upsert. It creates a binding that does not exist. For one that exists, an option that is given replaces its whole property, and an option that is not given keeps the stored value: `--setup` replaces the whole list, and `--regression` the whole map. `--ref-base` is required only for a new binding. The repository is always named and must be the stored one. `--regression` is `<key>=<command>`, split at the first `=`, and a command is one line that is not empty. Two bindings may name the same repository. | The owner decided it. One command can remove a setup command by naming the others. A merge of `--regression` key by key would leave no way to remove a key. A list is emptied with `project unbind` and `project bind`, in epic 2. | `docs/reference/entities/project.md` |

## Two-way decisions

| Decision | Reason |
|---|---|
| Key Result 1 is proven by one E2E test that reads a copy of the records of epic 0: the repository `kanthorlabs/kanthord`, and the record and the state of the project `skeleton`. The assistant also runs the commands on the store of the owner when the epic ends. | A test in CI cannot read the store of the owner |
| A project is written as `state.json` first and `record.md` last. A folder without `record.md` is no project. | A reader never sees half a project. Both earlier versions made a record of two files visible in one step. |
| Reading is strict: an unknown key, another `version`, an id that differs from its folder and a duplicate YAML key are refused. A command validates what it writes with the schema that reads it. | Both earlier versions did. An invalid record is never read as absent. |
| A file is synced before it becomes visible. | `kanthord-2026` did. A loss of power must not leave an empty record. |
| The helper of the tests gives each child its own `HOME`, `XDG_CONFIG_HOME` and `XDG_DATA_HOME`. | A test with a default path would write into the store of the developer |
| A test makes its own repository on the disk. For an address of GitHub, the git config of the home of the test points `git@github.com:` to a folder with `insteadOf`. | Real git runs, and no test needs a network or a login. It was tried: 0.4 seconds. |
| A test gives pi a provider of its own: a `models.json` in the agent folder of the test, which `PI_CODING_AGENT_DIR` names, with one provider that has a key and one that has none. | No test needs a network or a login of the developer. It was tried. |
| An error never repeats the text of a file, and stays one line. | `kanthord-2026-12` did |
| Not taken from the earlier versions: a BOM or CRLF that is read as valid, private file modes, a scan for secrets, a weekly probe by a model, a write that changes nothing and writes nothing, the variable `KANTHORD_CONFIG`, a path relative to the config file, and a test that calls the program without a child process. | Nobody needs the first one now. The store holds no credential. A scan is a guess, and a probe costs money every week. `bind` always writes. `--config` is the one way to name a config. `test-fake` forbids the last one. |
| `repository create` has the options `--template-branch` and `--template-title`. Without them a record gets the two defaults of `repository.md`. | `repository.md` says that they are given to `repository create`, and no other command can set them |
| `create.ts` gets a mode that prints the file of `project create` from a plan file. It no longer writes a project or a binding, and it adds tasks to a project that exists. | Nobody writes that file by hand. The steps for epic 2 are: print the file, `project create`, `project bind` twice, then add the tasks. |
| `store-files` has only unit tests, in `src/store/`. `checks/test-place.json` names them with the reason "the store operations, which no command reaches one by one". | Section 6 of `AGENTS.md` asks for these tests from the start, and no command exists before the next story. The owner accepted a story without a Criterion that a user could see. |
| The config is read only when a command needs the store. `--version`, `--help` and an error of usage need no config file. | The tests of epic 0 run without one |
| The error codes of this epic and the keys of their detail are the table below. | The owner decided that an error code and the keys of its detail are two-way |

### Error codes

A value with a wrong form is wrong usage and ends with 2. Everything that needs the store, a file, git or pi ends with 1. A command line with several errors of usage prints one: the three codes of today in their order, with `error.cli.option.value_missing` before them, then the others in the order of this table. `error.cli.command.unknown` holds both words in `command` for an unknown second word. An error never repeats an address that has a credential.

| Code | When | `detail` | Exit code |
|---|---|---|---|
| `error.cli.option.value_missing` | An option has no value | `option` | 2 |
| `error.cli.argument.missing` | A command lacks an argument | `argument`: its name | 2 |
| `error.cli.argument.unexpected` | A command got one argument too many | `argument`: the first extra word | 2 |
| `error.cli.option.missing` | A required option is not given: `--ref-base` for a binding that is new | `option` | 2 |
| `error.cli.argument.invalid` | An argument has a wrong form: an address, a name, a kind, a model | `argument`: its name | 2 |
| `error.cli.option.invalid` | The value of an option has a wrong form, or a `--regression` key comes twice | `option` | 2 |
| `error.config.file.missing` | The config file does not exist | `file` | 1 |
| `error.config.file.unreadable` | The config file cannot be read, or it is not JSON | `file` | 1 |
| `error.config.file.invalid` | A property of the config breaks the format, also a `store` that is not a `file://` URL | `file`, `property` | 1 |
| `error.store.connection.failed` | The store cannot be read or written | `store`: its URL | 1 |
| `error.store.repository.unknown` | No repository has that name | `repository` | 1 |
| `error.store.project.unknown` | No project has that id or name | `project` | 1 |
| `error.store.project.conflict` | `project bind` lost 10 rounds | `file`: the path of `state.json` | 1 |
| `error.store.project.locked` | A lock stays longer than one second | `file`: the path of the lock file | 1 |
| `error.repository.record.unreadable`, `error.project.record.unreadable` | A file of a record is missing, or it is not frontmatter or JSON at all. Also the file that `project create` reads. | `file` | 1 |
| `error.repository.record.invalid`, `error.project.record.invalid` | A property of a record breaks the format. Also in the file that `project create` reads. | `file`, `property` | 1 |
| `error.repository.name.taken` | A repository with that name exists | `name` | 1 |
| `error.repository.platform.unsupported` | The host of the address is not `github.com` | `host` | 1 |
| `error.repository.address.unreachable` | git does not end with 0 within 30 seconds | `address` | 1 |
| `error.repository.branch.unknown` | The branch of `--ref-base` is not in the repository | `repository`, `branch` | 1 |
| `error.project.name.taken` | A project with that name exists | `name` | 1 |
| `error.project.binding.immutable` | `project bind` names another repository for a binding that exists | `binding` | 1 |
| `error.agent.model.unknown` | pi does not know the model | `model` | 1 |
| `error.agent.login.missing` | pi has no login for the provider | `provider` | 1 |

## Stories

Not planned yet.
