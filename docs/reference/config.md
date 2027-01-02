# Config and directories

One config file is one instance of KanthorD, with at most one worker. A machine can have as many instances as it has config files.

KanthorD follows the [XDG Base Directory Specification](https://specifications.freedesktop.org/basedir-spec/latest/) on every system, macOS included.

## Config file

The default is `$XDG_CONFIG_HOME/kanthord/config.json`. `--config <file>` names another one.

A command that needs the store needs a config file: the default one, or the one that `--config` names. It is refused when that file does not exist, cannot be read or is invalid, each with its own error code. KanthorD never runs on defaults alone.

```json
{
  "version": 1,
  "store": "file:///srv/kanthord",
  "worker": {
    "name": "homelab",
    "labels": { "os": "macos" },
    "parallel": 3,
    "sandbox": {
      "kind": "seatbelt",
      "allow_fs_read": ["/srv/node/v26.15.1"]
    }
  }
}
```

| Property | Type | In your file | Meaning |
|---|---|---|---|
| <a id="version"></a>`version` | `1` | required | The version of this file's format |
| <a id="store"></a>`store` | `file://` URL with an absolute path | optional, `$XDG_DATA_HOME/kanthord` | Where the [records](store.md) are. It is always a URL: a plain path and every other scheme are refused. No option of the command line names a store. |
| <a id="worker"></a>`worker` | object | optional | The worker of this instance. Without it, the instance only runs commands. |
| <a id="worker.name"></a>`worker.name` | key | required | The [worker_id](entities/task.md#state.worker_id) of its tasks. Unique among the instances that share a store. |
| <a id="worker.labels"></a>`worker.labels` | map of text to text | optional, `{}` | Facts about the machine. Claiming compares them with the [labels](entities/task.md#labels) of a task. |
| <a id="worker.parallel"></a>`worker.parallel` | number, 1 or more | optional, `1` | How many tasks run at once |
| <a id="worker.sandbox"></a>`worker.sandbox` | object | required | The [sandbox](sandbox.md) of the commands of a task. It has no default: a worker never runs a command without a sandbox that its config did not name. |
| <a id="worker.sandbox.kind"></a>`worker.sandbox.kind` | `seatbelt` or `none` | required | `seatbelt` is the sandbox of macOS. `none` runs a command without one, for a machine that is a sandbox itself. |
| <a id="worker.sandbox.allow_fs_read"></a>`worker.sandbox.allow_fs_read` | list of absolute paths, each once | optional, `[]`. Refused with `none`. | Folders that a sandboxed command can read in addition, such as the folder of Node below your home. The name is the one of Node, `--allow-fs-read`. A path has no empty part, no `.` and no `..`. The home of the user, every folder above it, and a folder that is or holds the config file, the store or the state of a worker are refused. Outside the home a command reads everything already. Never name a folder that holds a login. |

- **An unknown property is refused.**
- **It never holds a credential.** The worker uses the logins of git, `gh` and pi on the machine.
- **A change needs a restart** of the daemon.

## Directories

| What | Directory | Default |
|---|---|---|
| Config | `$XDG_CONFIG_HOME/kanthord/` | `~/.config/kanthord/` |
| Store | `$XDG_DATA_HOME/kanthord/` | `~/.local/share/kanthord/` |
| State of a worker | `$XDG_STATE_HOME/kanthord/<worker.name>/` | `~/.local/state/kanthord/<worker.name>/` |

The state of a worker:

```
~/.local/state/kanthord/homelab/
  repository/<org>/<name>.git   the clone
  worktree/<task id>/           the files of a task
  temporary/<task id>/          the temporary folder of the commands of a task
  home/                         the home of the commands of every task
  session/<task id>/            the pi sessions of a task
  log/                          the logs of the daemon and its tasks
  daemon.lock                   held while the daemon runs
```

- **Nothing is in `$XDG_CACHE_HOME`.** A cache can be deleted at any time, and a clone or a worktree can hold work that is not pushed yet.
- **`daemon.lock`** refuses a second daemon with the same worker name on the machine. It is in the state directory because macOS does not set `$XDG_RUNTIME_DIR`.
