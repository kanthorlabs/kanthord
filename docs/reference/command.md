# Command line

How `kanthord` is called and how it answers: the commands, the output, the exit codes and the errors.

## Commands

| Command | Does |
|---|---|
| `repository create <address> [--name <org>/<name>] [--template-branch <template>] [--template-title <template>]` | Verifies the [address](entities/repository.md#address) with git and adds the repository |
| `repository list` | Lists the repositories |
| `repository get <repository>` | Shows one repository, given as `<org>/<name>` |
| `project create <file>` | Adds a project from [a Markdown file](entities/project.md#recordmd) |
| `project list` | Lists the projects |
| `project get <project>` | Shows one project, given by its id or its name |
| `project bind <project> repository <binding> <repository> [--ref-base <branch>] [--setup <command>]... [--regression <key>=<command>]...` | Adds or changes a [repository binding](entities/project.md#project-bind) |
| `project bind <project> llm <binding> <model>` | Adds or changes an [LLM binding](entities/project.md#project-bind) |

## Options

Every command takes them, and an option can stand anywhere on the command line.

| Option | Meaning |
|---|---|
| `--config <file>` | The [config file](config.md) of the instance, in place of the default one |
| `--json` | Print the result and an error as JSON |
| `--help` | Print the usage |
| `--version` | Print the version |

| Call | Output | Exit code |
|---|---|---|
| `kanthord --version` | The version on stdout | 0 |
| `kanthord --help` | The usage on stdout: every command and every option | 0 |
| `kanthord`, or the first word of a command without the second, such as `kanthord project` | The usage on stderr | 2 |

`--help` and `--version` come after an option without its value, an unknown command, an unknown option and a repeated option, and before every other error. So `kanthord repository get --help` prints the usage.

`--version`, `--help` and an error of the command line need no config file. Every other call [needs one](config.md#config-file).

## Output

A result goes to stdout, and the command ends with 0.

- **Without `--json`** the result is text for a person. Its words and its layout can change.
- **With `--json`** the result is JSON, and its keys are a contract. Every key has the name that the stored file has.
- **`get` and every command that writes** print one object on one line: the record as it is stored now.
- **`list`** prints one object on each line, and nothing when there is no record.

### A repository

```json
{"version":1,"name":"acme/api","address":"git@github.com:acme/api.git","platform":"github","template_branch":"{type}/{project}/{task}","template_title":"{type}: {title}"}
```

The keys are the properties of [`record.md`](entities/repository.md#recordmd).

### A project

```json
{"version":1,"id":"project_01a2a0a9-8db5-7000-8000-000000000001","name":"account-recovery","title":"Account recovery","objective":"A user can recover an account without contacting support.","key_results":["90% of password resets finish without a support ticket.","A reset takes less than 2 minutes, from the request to the new password."],"state":{"status":"stopped","bindings":{"repository":[{"name":"api","repository":"acme/api","ref_base":"main","setup":["pnpm install --frozen-lockfile"],"regression":{"check":"pnpm run check"}}],"llm":[{"name":"luna","model":"openrouter/openai/gpt-6-luna:max"}]},"updated_at":1798000000000}}
```

| Key | Holds |
|---|---|
| `version`, `id`, `name`, `title`, `objective`, `key_results` | The properties of [`record.md`](entities/project.md#recordmd). `objective` is the Markdown text below its heading, and `key_results` has one text for each item of the list. |
| `state` | [`state.json`](entities/project.md#statejson), as it is stored |

### A broken record

`list` prints every record. A record that cannot be read is one line of the list, and the command still ends with 0.

```json
{"error":{"code":"error.project.record.invalid","message":"The record is invalid.","detail":{"file":"/srv/kanthord/project/project_01a2a0a9-8db5-7000-8000-000000000001/record.md","property":"key_results"}}}
```

- **A valid line has no key `error`.**
- **`error`** is the [error](#error) that `get` gives for this record.
- **A command that looks for a project by its name** skips a broken record.

## Exit code

| Exit code | Meaning |
|---|---|
| 0 | Done |
| 1 | Refused or failed |
| 2 | Wrong usage |

A value with a wrong form is wrong usage. Everything that needs the store, a file, git or pi ends with 1.

## Error

An error is one line on stderr, and nothing goes to stdout:

```
error.cli.command.unknown: Unknown command "status".
```

With `--json` it is one JSON object on one line, wherever `--json` stands on the command line:

```json
{"code":"error.cli.command.unknown","message":"Unknown command \"status\".","detail":{"command":"status"}}
```

| Property | Type | Meaning |
|---|---|---|
| <a id="code"></a>`code` | `error.<scope>.<subject>.<reason>` | What went wrong. A program reads this. |
| <a id="message"></a>`message` | text | The same for a person. Its words can change. |
| <a id="detail"></a>`detail` | map of text to text | The properties of the code, `{}` when it has none |

A message never repeats the text of a file, and never an address that has a credential.

### Errors of the command line

They end with 2.

| Code | When | `detail` |
|---|---|---|
| `error.cli.option.value_missing` | Nothing follows an option that takes a value, or its value is empty, such as `--config=`. A next word that starts with `-` is the value. | `option`: the option, such as `--config` |
| `error.cli.command.unknown` | The first word that is not an option is not the first word of a command, or the second word is not a command with it | `command`: the word, or both words, such as `project frobnicate` |
| `error.cli.option.unknown` | An option does not exist | `option`: the option as it was written, such as `--store` or `--port=8080` |
| `error.cli.option.repeated` | An option is given more than once. `--setup` and `--regression` can repeat. | `option`: the option, such as `--json` |
| `error.cli.argument.missing` | A command lacks an argument | `argument`: its name in the table of commands, such as `address` |
| `error.cli.argument.unexpected` | A command got an argument too many | `argument`: the first word that is too many |
| `error.cli.argument.invalid` | An argument has a wrong form: an address, a name, the kind of a binding, a model | `argument`: its name, such as `model` |
| `error.cli.option.invalid` | The value of an option has a wrong form, or a key of `--regression` comes twice | `option`: the option, such as `--regression` |
| `error.cli.option.missing` | A required option is not given: `--ref-base` for a binding that is new. Only the store can tell that a binding is new, so this error needs a config file and comes after every other error of the command line. | `option`: the option, such as `--ref-base` |

A command line with more than one of these errors prints one: the first in the order of this table. A word that follows an unknown option is not read as a command, because it can be the value of that option.

### Errors of the config

They end with 1.

| Code | When | `detail` |
|---|---|---|
| `error.config.file.missing` | The [config file](config.md#config-file) does not exist | `file`: its path |
| `error.config.file.unreadable` | It cannot be read, or it is not a JSON object | `file` |
| `error.config.file.invalid` | A property breaks the format, also a `store` that is not a `file://` URL | `file`, and `property`: the property, such as `store` or `worker.name` |

### Errors of the store

They end with 1. `<entity>` is `repository` or `project`. A `file` is always an absolute path.

| Code | When | `detail` |
|---|---|---|
| `error.store.connection.failed` | The [store](store.md) cannot be read or written | `store`: its URL |
| `error.store.repository.unknown` | No repository has that name | `repository`: the name |
| `error.store.project.unknown` | No project has that id or name | `project`: the id or the name, as it was given |
| `error.store.project.conflict` | Another command changed the project first, [10 times](store.md#two-writers) | `file`: the path of `state.json` |
| `error.store.project.locked` | A [lock file](store.md#the-lock-file) stays longer than one second | `file`: the path of the file that is locked. Its lock is `<file>.lock`. |
| `error.<entity>.record.unreadable` | A file is not in the form of a record at all: it has no frontmatter, its YAML cannot be read, it is not a JSON object, or a repository record has text below its frontmatter. Also a project without its `state.json`, and the file that `project create` reads when it does not exist. | `file`: its path |
| `error.<entity>.record.invalid` | A property of a record breaks the format. Also for the file that `project create` reads. | `file`, and `property`: the property, such as `key_results` or `bindings.repository.0.name` |

### Errors of a repository, a project and a model

They end with 1.

| Code | When | `detail` |
|---|---|---|
| `error.repository.name.taken` | A repository with that name exists | `name` |
| `error.repository.platform.unsupported` | The host of the address is not a [supported platform](entities/repository.md#platform) | `host`: the host, such as `gitlab.com` |
| `error.repository.address.unreachable` | git cannot read the address: it does not end with 0 within 30 seconds | `address` |
| `error.repository.branch.unknown` | The repository does not have the branch of `--ref-base` | `repository`: its name, and `branch` |
| `error.project.name.taken` | A project with that name exists | `name` |
| `error.project.binding.immutable` | `project bind` names another repository for a binding that exists | `binding`: its name |
| `error.agent.model.unknown` | pi does not know the model on this machine | `model`: `<provider>/<model>`, without the thinking level |
| `error.agent.login.missing` | pi has no login for the provider on this machine | `provider`: the provider, such as `openrouter` |

### Errors of KanthorD

| Code | When | `detail` | Exit code |
|---|---|---|---|
| `error.cli.internal.unexpected` | KanthorD failed in a way it did not expect. It never prints a stack trace. | `{}` | 1 |
