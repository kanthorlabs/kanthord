# Command line

How `kanthord` answers: where its output goes, how it ends, and the errors of the command line itself.

```
Usage: kanthord [option]

Options:
  --help     Print this usage
  --version  Print the version
  --json     Print an error as one JSON object
```

| Call | Output | Exit code |
|---|---|---|
| `kanthord --version` | The version on stdout | 0 |
| `kanthord --help` | The usage on stdout | 0 |
| `kanthord` | The usage on stderr | 2 |

## Exit code

| Exit code | Meaning |
|---|---|
| 0 | Done |
| 1 | Refused or failed |
| 2 | Wrong usage |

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

### Errors of the command line

| Code | When | `detail` | Exit code |
|---|---|---|---|
| `error.cli.command.unknown` | The first word that is not an option is not a command | `command`: that word | 2 |
| `error.cli.option.unknown` | An option does not exist | `option`: the option as it was written, such as `--store` or `--config=config.json` | 2 |
| `error.cli.option.repeated` | An option is given more than once | `option`: the option, such as `--json` | 2 |
| `error.cli.internal.unexpected` | KanthorD failed in a way it did not expect. It never prints a stack trace. | `{}` | 1 |

A command line with more than one of these errors prints one: an unknown command, else an unknown option, else a repeated option. A word that follows an unknown option is not read as a command, because it can be the value of that option.

A probe line that is never merged.
